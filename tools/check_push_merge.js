#!/usr/bin/env node
"use strict";

// Hand-run test of push_data_commit.js: two runs collide on a throwaway repository with its own local remote. Touches nothing else.

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { execFileSync, spawnSync } = require("child_process");

const TOOL = path.join(__dirname, "push_data_commit.js");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "push-merge-"));
const at = (...p) => path.join(root, ...p);
const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null" };
for (const who of ["AUTHOR", "COMMITTER"]) Object.assign(env, { [`GIT_${who}_NAME`]: "test", [`GIT_${who}_EMAIL`]: "test@example.com" });
const git = (dir, ...args) => execFileSync("git", ["-C", at(dir), ...args], { encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] }).trim();

const item = (name, price, removed = false) => ({ name, price, sku: `id:${name}`, url: `https://shop.test/products/${name}`, img: "", removed });
const db = (updatedAt, ...items) => ({ version: 6, createdAt: "2026-01-01T00:00:00Z", updatedAt, count: items.length, items });
const write = (dir, file, obj) => {
	fs.mkdirSync(path.dirname(at(dir, file)), { recursive: true });
	fs.writeFileSync(at(dir, file), typeof obj === "string" ? obj : JSON.stringify(obj, null, 2) + "\n");
};
const read = (dir, file) => JSON.parse(git(dir, "show", `origin/data:${file}`));
const commit = (dir, msg) => {
	git(dir, "add", "-A");
	git(dir, "commit", "-q", "-m", msg);
};
const push = (dir, expectFail = false) => {
	const out = at("out");
	fs.writeFileSync(out, "");
	const r = spawnSync("node", [TOOL], { cwd: at(dir), env: { ...env, GITHUB_OUTPUT: out }, encoding: "utf8" });
	if (expectFail) assert.notStrictEqual(r.status, 0);
	else assert.strictEqual(r.status, 0, r.stderr);
	return fs.readFileSync(out, "utf8").replace("data_sha=", "").trim();
};

execFileSync("git", ["init", "-q", "--bare", "-b", "main", at("remote.git")]);
execFileSync("git", ["clone", "-q", at("remote.git"), at("seed")], { stdio: "ignore" });
git("seed", "checkout", "-q", "-b", "main");
write("seed", "src/code.js", "v1\n");
commit("seed", "code v1");
git("seed", "push", "-q", "origin", "main");
git("seed", "checkout", "-q", "-b", "data");
write("seed", "data/db/craft__a.json", db("2026-12-29T17:00:00Z", item("a", "$10.00"), item("b", "$20.00"), item("c", "$30.00")));
write("seed", "data/db/kwm__a.json", db("2026-12-29T17:00:00Z", item("k", "$10.00")));
write("seed", "data/sku_links.json", JSON.stringify({ links: [{ fromSku: "1", toSku: "2" }], ignores: [] }) + "\n");
write("seed", "data/sku_links_auto.json", { generatedAt: "x", links: [{ fromSku: "5", toSku: "6" }] });
write("seed", "data/db_last_scraped.json", { "craft__a.json": "2026-12-29T17:00:00Z", "kwm__a.json": "2026-12-29T17:00:00Z" });
write("seed", "data/db_scrape_gaps.json", {});
write("seed", "data/liquor_connect.json", { "000001": ["2026-12-01", 0, []] });
commit("seed", "run: base");
git("seed", "push", "-q", "origin", "data");

const clone = (name) => execFileSync("git", ["clone", "-q", "-b", "data", at("remote.git"), at(name)], { stdio: "ignore" });
clone("full");

// main moves on, and only the fast run (started later) merges it.
git("seed", "checkout", "-q", "main");
write("seed", "src/code.js", "v2\n");
write("seed", "src/new.js", "new\n");
commit("seed", "code v2");
git("seed", "push", "-q", "origin", "main");
clone("fast");
git("fast", "merge", "-q", "--no-edit", "origin/main");

// The fast run sees Springbank 12 appear and b sell out.
write("fast", "data/db/craft__a.json", db("2026-12-29T18:22:30Z", item("a", "$10.00"), item("b", "$20.00", true), item("c", "$31.00"), item("sb12", "$189.99")));
write("fast", "data/liquor_connect.json", { "000001": ["2026-12-29", 3, ["kwm"]] });
write("fast", "data/db_last_scraped.json", { "craft__a.json": "2026-12-29T18:22:30Z", "kwm__a.json": "2026-12-29T17:00:00Z" });
write("fast", "data/sku_links.json", JSON.stringify({ links: [{ fromSku: "1", toSku: "2" }, { fromSku: "sb12", toSku: "127617" }], ignores: [] }) + "\n");
commit("fast", "run: fast | EMAIL: Craft Cellars");
const fastSha = push("fast");

// The full run never saw Springbank 12; it saw a and c change price, and k sell out. It writes last.
write("full", "data/db/craft__a.json", db("2026-12-29T18:40:00Z", item("a", "$9.00"), item("b", "$20.00"), item("c", "$29.00")));
write("full", "data/db/kwm__a.json", db("2026-12-29T18:40:00Z", item("k", "$10.00", true)));
write("full", "data/liquor_connect.json", { "000001": ["2026-12-01", 0, []], "000002": ["2026-12-29", 1, ["bsw"]] });
write("full", "data/db_last_scraped.json", { "craft__a.json": "2026-12-29T18:40:00Z", "kwm__a.json": "2026-12-29T18:40:00Z" });
write("full", "data/sku_links.json", JSON.stringify({ links: [{ fromSku: "1", toSku: "2" }, { fromSku: "3", toSku: "4" }], ignores: [{ skuA: "1", skuB: "3" }] }) + "\n");
write("full", "reports/full.txt", "report\n");
commit("full", "run: full\n\nbody line");
const fullSha = push("full");

git("seed", "fetch", "-q", "origin");
const craft = read("seed", "data/db/craft__a.json");
const row = (name) => craft.items.find((it) => it.name === name);
assert.strictEqual(row("sb12").price, "$189.99", "the full run lost the fast run's bottle");
assert.strictEqual(row("sb12").removed, false);
assert.strictEqual(row("a").price, "$9.00", "change made only by the full run");
assert.strictEqual(row("b").removed, true, "change made only by the fast run");
assert.strictEqual(row("c").price, "$29.00", "both changed it: the later scan wins");
assert.strictEqual(craft.count, 4);
assert.strictEqual(read("seed", "data/db/kwm__a.json").items[0].removed, true);
const links = read("seed", "data/sku_links.json");
assert.deepStrictEqual([links.links.length, links.ignores.length], [3, 1]);
assert.deepStrictEqual(read("seed", "data/liquor_connect.json"), { "000001": ["2026-12-29", 3, ["kwm"]], "000002": ["2026-12-29", 1, ["bsw"]] });
assert.strictEqual(read("seed", "data/db_last_scraped.json")["craft__a.json"], "2026-12-29T18:40:00Z");
assert.strictEqual(git("seed", "show", "origin/data:src/code.js"), "v2", "the newer main must win");
assert.strictEqual(git("seed", "show", "origin/data:src/new.js"), "new");
assert.strictEqual(git("seed", "rev-parse", "origin/data"), fullSha);
assert.strictEqual(git("seed", "rev-parse", "origin/data^1"), fastSha, "first parent must be the other run");
assert.strictEqual(git("seed", "log", "-1", "--format=%B", "origin/data"), "run: full\n\nbody line");
const firstParentDiff = git("seed", "diff", "origin/data^1", "origin/data", "--", "data/db/craft__a.json");
assert(!/^[-+].*sb12/m.test(firstParentDiff), "the full run's emails would repeat the fast run's bottle");
assert.strictEqual(git("full", "status", "--porcelain"), "", "worktree must match the pushed commit");

// Several runs pushing at the same moment: every one must land.
const names = ["r1", "r2", "r3", "r4"];
names.forEach(clone);
names.forEach((name, i) => {
	const now = read(name, "data/db/craft__a.json");
	write(name, "data/db/craft__a.json", { ...now, updatedAt: `2026-12-29T19:0${i}:00Z`, items: [...now.items, item(name, "$1.00")] });
	commit(name, `run: ${name}`);
});
execFileSync("bash", ["-c", names.map((n) => `(cd ${at(n)} && node ${TOOL}) & p${n}=$!`).join("\n") + "\n" + names.map((n) => `wait $p${n} || exit 1`).join("\n")], { env, stdio: "ignore" });
git("seed", "fetch", "-q", "origin");
const after = read("seed", "data/db/craft__a.json");
for (const name of names) assert(after.items.some((it) => it.name === name), `${name} was lost`);
assert.strictEqual(after.count, 8);

// A file nobody wrote a rule for must stop the run, not be guessed at.
for (const name of ["u1", "u2"]) {
	clone(name);
	write(name, "data/unknown.json", { by: name });
	commit(name, `run: ${name}`);
}
push("u1");
push("u2", true);

fs.rmSync(root, { recursive: true });
console.log("push_data_commit: all checks passed");
