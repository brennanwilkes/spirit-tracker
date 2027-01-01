#!/usr/bin/env node
"use strict";

// Pushes the data worktree's HEAD to the data branch while other runs may be pushing too. Run from the data worktree, after the commit.
//
// Two runs are merged listing by listing, never as text: every scan rewrites `updatedAt`, so a text merge of one store's file always
// conflicts, and a conflict used to lose the whole scrape. The merge commit's FIRST parent is the other run's tip, because the email pack
// compares a commit with its first parent: that way it reports exactly this run's changes.
//
// Writes the pushed commit to $GITHUB_OUTPUT as data_sha: dispatch the emails with that, never with the branch tip.

const fs = require("fs");
const path = require("path");
const { execFileSync, spawnSync } = require("child_process");
const { dedupeLinks } = require("../src/utils/sku_links_file");

const REMOTE = process.env.REMOTE || "origin";
const BRANCH = process.env.DATA_BRANCH || "data";
const MAIN = process.env.MAIN_BRANCH || "main";
const MAX_TRIES = 10;
const NO_BLOB = /^0+$/;

const git = (args, opts = {}) =>
	execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 30, stdio: ["pipe", "pipe", "inherit"], ...opts });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** path -> { mode, before, after }: blob ids, all zeros where the file does not exist. */
function changes(from, to) {
	const fields = git(["diff-tree", "-r", "-z", "--no-renames", from, to]).split("\0");
	const out = new Map();
	for (let i = 0; i + 1 < fields.length; i += 2) {
		const [, mode, before, after] = fields[i].slice(1).split(" ");
		out.set(fields[i + 1], { mode, before, after });
	}
	return out;
}

/** Each listing keeps the side that changed it; if both did, the file that changed last wins. */
function mergeDb(base, ours, theirs) {
	const newer = Date.parse(ours.updatedAt) >= Date.parse(theirs.updatedAt) ? ours : theirs;
	const key = (it) => `${it.url}\0${it.sku}`;
	const index = (db) => new Map(db.items.map((it) => [key(it), it]));
	const was = index(base);
	const mine = index(ours);
	const other = index(theirs);
	const items = [];
	for (const k of new Set([...other.keys(), ...mine.keys()])) {
		let it;
		if (same(mine.get(k), was.get(k))) it = other.get(k);
		else if (same(other.get(k), was.get(k))) it = mine.get(k);
		else it = (newer === ours ? mine : other).get(k);
		if (it !== undefined) items.push(it);
	}
	items.sort((a, b) => a.name.localeCompare(b.name));
	const createdAt = ours.createdAt < theirs.createdAt ? ours.createdAt : theirs.createdAt;
	return { ...newer, createdAt, count: items.length, items };
}

/** Theirs, minus what we removed, plus what we added. */
function mergeList(base, ours, theirs) {
	const ids = (list) => new Set(list.map((x) => JSON.stringify(x)));
	const was = ids(base);
	const mine = ids(ours);
	const other = ids(theirs);
	return [
		...theirs.filter((x) => mine.has(JSON.stringify(x)) || !was.has(JSON.stringify(x))),
		...ours.filter((x) => !was.has(JSON.stringify(x)) && !other.has(JSON.stringify(x))),
	];
}

const pretty = (obj) => JSON.stringify(obj, null, 2) + "\n";

/** base/ours/theirs are file texts; base is null when both runs created the file. Returns the merged text. */
function mergeFile(file, base, ours, theirs) {
	const [b, o, t] = [base, ours, theirs].map((txt) => (txt === null ? null : JSON.parse(txt)));
	if (file.startsWith("data/db/")) return pretty(mergeDb(b ?? { items: [] }, o, t));
	if (file === "data/sku_links.json") {
		const was = b ?? { links: [], ignores: [] };
		return JSON.stringify(dedupeLinks(mergeList(was.links, o.links, t.links), mergeList(was.ignores, o.ignores, t.ignores))) + "\n";
	}
	if (file === "data/sku_links_auto.json") return pretty({ ...o, links: mergeList(b === null ? [] : b.links, o.links, t.links) });
	if (file === "data/db_last_scraped.json") {
		const out = { ...t };
		for (const [k, iso] of Object.entries(o)) if (out[k] === undefined || iso > out[k]) out[k] = iso;
		return pretty(out);
	}
	if (file === "data/db_scrape_gaps.json") {
		const was = b ?? {};
		const out = {};
		for (const k of Object.keys({ ...t, ...o })) out[k] = mergeList(was[k] ?? [], o[k] ?? [], t[k] ?? []);
		return pretty(out);
	}
	if (file === "data/liquor_connect.json") {
		const out = { ...t };
		for (const [code, answer] of Object.entries(o)) if (out[code] === undefined || answer[0] > out[code][0]) out[code] = answer;
		return pretty(out);
	}
	// The first copy of the month is kept.
	if (file.startsWith("data/stats_history/")) return theirs;
	throw new Error(`${file}: changed by two runs at once, and there is no rule to merge it`);
}

const isAncestor = (a, b) => spawnSync("git", ["merge-base", "--is-ancestor", a, b]).status === 0;
const isOutput = (file) => /^(data|reports|viz\/data)\//.test(file);

function mergeCommits(ours, theirs) {
	// Where this run left the data branch. Not `git merge-base`: two runs that merged different versions of main have two of them, and
	// the one on main knows none of the data.
	const own = git(["rev-list", "--first-parent", ours, `^${theirs}`]).trim().split("\n");
	const base = git(["rev-parse", `${own[own.length - 1]}^1`]).trim();

	const mine = changes(base, ours);
	const other = changes(base, theirs);
	const blob = (id) => (NO_BLOB.test(id) ? null : git(["cat-file", "blob", id]));
	let ourCodeIsNewer = null;

	const updates = [];
	const merged = [];
	for (const [file, c] of mine) {
		const o = other.get(file);
		if (o === undefined) {
			updates.push(NO_BLOB.test(c.after) ? `0 ${"0".repeat(40)}\t${file}` : `${c.mode} ${c.after}\t${file}`);
			continue;
		}
		if (o.after === c.after) continue;
		if (!isOutput(file)) {
			// Code comes only from main, so take it from the run that merged the newer main.
			if (ourCodeIsNewer === null) {
				const main = `refs/remotes/${REMOTE}/${MAIN}`;
				const [m, t] = [ours, theirs].map((sha) => git(["merge-base", sha, main]).trim());
				ourCodeIsNewer = m !== t && isAncestor(t, m);
			}
			if (ourCodeIsNewer) updates.push(NO_BLOB.test(c.after) ? `0 ${"0".repeat(40)}\t${file}` : `${c.mode} ${c.after}\t${file}`);
			continue;
		}
		// One run deleted it, the other changed it: keep the data.
		if (NO_BLOB.test(c.after)) continue;
		if (NO_BLOB.test(o.after)) {
			updates.push(`${c.mode} ${c.after}\t${file}`);
			continue;
		}
		const text = mergeFile(file, blob(c.before), blob(c.after), blob(o.after));
		const id = git(["hash-object", "-w", "--stdin"], { input: text }).trim();
		updates.push(`${c.mode} ${id}\t${file}`);
		merged.push(file);
	}

	const index = path.resolve(git(["rev-parse", "--git-dir"]).trim(), "push-merge-index");
	const env = { ...process.env, GIT_INDEX_FILE: index };
	git(["read-tree", theirs], { env });
	if (updates.length) git(["update-index", "--index-info"], { env, input: updates.join("\n") + "\n" });
	const tree = git(["write-tree"], { env }).trim();
	fs.unlinkSync(index);

	const message = git(["log", "-1", "--format=%B", ours]);
	const sha = git(["commit-tree", tree, "-p", theirs, "-p", ours, "-F", "-"], { input: message }).trim();
	console.error(`merged with ${theirs.slice(0, 10)}: ${updates.length} of our files, ${merged.length} changed by both (${merged.slice(0, 5).join(", ")})`);
	return sha;
}

async function main() {
	const ours = git(["rev-parse", "HEAD"]).trim();
	let sha = ours;
	for (let n = 1; ; n++) {
		// --no-thin: after a large main->data merge the remote may lack a delta base, which it rejects as "missing object" (2026-06-06).
		const push = spawnSync("git", ["push", "--no-thin", "-q", REMOTE, `${sha}:refs/heads/${BRANCH}`], { stdio: ["ignore", "inherit", "inherit"] });
		if (push.status === 0) break;
		if (n === MAX_TRIES) throw new Error(`push to ${BRANCH} refused ${MAX_TRIES} times`);
		if (n > 1) await new Promise((r) => setTimeout(r, 1000 * n + Math.random() * 2000));
		git(["fetch", "-q", REMOTE, `+refs/heads/${BRANCH}:refs/remotes/${REMOTE}/${BRANCH}`]);
		const theirs = git(["rev-parse", `refs/remotes/${REMOTE}/${BRANCH}`]).trim();
		// Already there: the push arrived but its answer did not.
		if (isAncestor(sha, theirs)) break;
		// Always from our own commit, so a second collision does not stack merges.
		if (!isAncestor(theirs, sha)) sha = mergeCommits(ours, theirs);
	}
	if (sha !== ours) git(["reset", "-q", "--hard", sha]);
	if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `data_sha=${sha}\n`);
	console.log(`pushed ${sha}`);
}

if (require.main === module)
	main().catch((e) => {
		console.error(e);
		process.exit(1);
	});

module.exports = { mergeDb, mergeList, mergeFile };
