#!/usr/bin/env node
// node tools/check_fast_link.mjs <data clone> <index.json> <commit>[:<store id>] ...
// Does a fast lane save link new bottles as a regular scrape does? For a past scrape commit: go back to just before it, take over one store's files
// from it, run scripts/link_new.sh on them, and compare the links with the ones that scrape made. Without a store id: every store whose new
// listings that scrape linked. Changes only worktrees of its own in a temporary folder.
// A difference is not always a fault: the scrape also saw what other stores added at that moment.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { newListings } = require("./lib/listing_keys");
const { loadCollisionSplits, storeIdFromDbPath } = require("../src/utils/sku_collisions");
const { skuGroups } = require("../src/utils/sku_hidden");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const [clone, indexFile, ...asked] = process.argv.slice(2);
if (asked.length === 0) throw new Error("usage: node tools/check_fast_link.mjs <data clone> <index.json> <commit>[:<store id>] ...");
const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", maxBuffer: 1 << 30 });
const show = (ref) => JSON.parse(git(clone, "show", ref));
const index = JSON.parse(fs.readFileSync(indexFile, "utf8"));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fast-link-"));
let same = 0;
let total = 0;

for (const arg of asked) {
	const [commit, onlyStore] = arg.split(":");
	const wt = path.join(tmp, arg.replace(":", "-"));
	git(clone, "worktree", "add", "-q", "--detach", wt, `${commit}^1`);
	const files = [];
	for (const line of git(clone, "diff", "--no-renames", "--name-status", `${commit}^1`, commit, "--", "data/db").split("\n").filter(Boolean)) {
		const [status, relPath] = line.split("\t");
		if (status === "D") continue;
		files.push({ relPath, before: status === "A" ? null : show(`${commit}^1:${relPath}`), after: show(`${commit}:${relPath}`) });
	}
	const found = newListings(files, loadCollisionSplits(path.join(wt, "data")));
	const linksThen = show(`${commit}:data/sku_links.json`).links;
	const auto = show(`${commit}:data/sku_links_auto.json`).links;
	const was = new Set();
	for (const l of show(`${commit}^1:data/sku_links.json`).links) was.add(JSON.stringify(l));
	const linkedThen = new Set();
	for (const l of linksThen) if (!was.has(JSON.stringify(l))) linkedThen.add(l.fromSku).add(l.toSku);
	const stores = new Map(); // store id -> its new listings
	for (const n of found) {
		const id = storeIdFromDbPath(n.relPath);
		if (!stores.has(id)) stores.set(id, []);
		stores.get(id).push(n);
	}
	const time = new Date(git(clone, "show", "-s", "--format=%cI", `${commit}^1`).trim()).toISOString();
	const last = path.join(tmp, "last_index.json");
	fs.writeFileSync(last, JSON.stringify({ items: index.items.filter((r) => r.firstSeenAt !== "" && r.firstSeenAt <= time) }));

	for (const [store, list] of stores) {
		if (onlyStore !== undefined ? store !== onlyStore : !list.some((n) => linkedThen.has(n.sku))) continue;
		git(wt, "reset", "-q", "--hard");
		for (const { relPath, after } of files) if (storeIdFromDbPath(relPath) === store) fs.writeFileSync(path.join(wt, relPath), JSON.stringify(after, null, 2) + "\n");
		const newFile = path.join(tmp, "new.json");
		const run = (cmd, args) => execFileSync(cmd, args, { cwd: wt, encoding: "utf8", env: { ...process.env, LAST_INDEX: last }, stdio: ["ignore", process.env.VERBOSE ? "inherit" : "pipe", "inherit"] });
		run("node", [path.join(ROOT, "tools/new_listings.js"), newFile]);
		const { judge, known } = JSON.parse(fs.readFileSync(newFile, "utf8"));
		const started = Date.now();
		if (judge.length > 0) run("bash", [path.join(ROOT, "scripts/link_new.sh"), newFile]);
		// Compared on the bottles known before: a new one that another store added in the same scrape cannot be seen here.
		const groupFast = skuGroups([...JSON.parse(fs.readFileSync(path.join(wt, "data/sku_links.json"), "utf8")).links, ...auto]);
		const groupThen = skuGroups([...linksThen, ...auto]);
		const fresh = new Set(found.map((n) => n.sku));
		const text = (groupOf, sku) => [...groupOf(sku)].filter((s) => s !== sku && !fresh.has(s)).sort().join(" ");
		console.log(`${commit} ${store}: ${list.length} new, ${judge.length} for the linker, ${known.length} with a known code, ${((Date.now() - started) / 1000).toFixed(0)}s`);
		for (const { sku, name } of list) {
			const fast = text(groupFast, sku);
			const regular = text(groupThen, sku);
			total++;
			if (fast === regular) same++;
			const answer = fast === regular ? fast || "no match" : `fast [${fast || "no match"}] regular [${regular || "no match"}]`;
			console.log(`  ${fast === regular ? "same     " : "DIFFERENT"} ${name} (${sku}): ${answer}`.slice(0, 260));
		}
	}
	git(clone, "worktree", "remove", "--force", wt);
}
fs.rmSync(tmp, { recursive: true });
console.log(`${same} of ${total} new listings linked the same`);
if (same !== total) process.exitCode = 1;
