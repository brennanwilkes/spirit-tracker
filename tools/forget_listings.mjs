#!/usr/bin/env node
// For a dry run of the fast lane (.github/workflows/fast_lane.yaml, input dry_run): makes a store's known bottles look new, then checks the answer.
//   node tools/forget_listings.mjs forget <store key> <how many> <index.json> <memo.json>   (from the data worktree)
//   node tools/forget_listings.mjs check <memo.json> <sku_links.json of the full linker>    after the save; exit 1 = not as the full linker decides
// forget takes bottles in stock there that one single link ties to other listings, the newest links first, out of data/db, the links and the index,
// and commits that locally. Nothing here is ever pushed.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const require = createRequire(import.meta.url);
const { listDbFiles } = require("./lib/db");
const { storeIdFromDbPath } = require("../src/utils/sku_collisions");
const { normalizeImplicitSkuKey } = require("../src/utils/sku_canonical");
const { skuGroups } = require("../src/utils/sku_hidden");

const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const LINKS = "data/sku_links.json";
const AUTO = "data/sku_links_auto.json";
const norm = (s) => normalizeImplicitSkuKey(s);
const [mode, ...args] = process.argv.slice(2);

if (mode === "forget") {
	const [store, count, indexFile, memoFile] = args;
	const where = new Map(); // sku -> db files that have it
	const live = new Map(); // sku -> name, in stock at this store
	for (const file of listDbFiles(path.join("data", "db"))) {
		for (const it of read(file).items) {
			const k = norm(it.sku);
			if (!where.has(k)) where.set(k, new Set());
			where.get(k).add(file);
			if (!it.removed && storeIdFromDbPath(file) === store) live.set(k, it.name);
		}
	}
	const links = read(LINKS);
	const auto = read(AUTO).links;
	const edges = new Map();
	for (const l of [...links.links, ...auto]) for (const s of [norm(l.fromSku), norm(l.toSku)]) edges.set(s, [...(edges.get(s) ?? []), l]);
	const pool = [];
	for (const [k, name] of live) {
		const own = edges.get(k) ?? [];
		if (own.length !== 1 || auto.includes(own[0]) || where.get(k).size !== 1) continue;
		const other = norm(own[0].fromSku) === k ? norm(own[0].toSku) : norm(own[0].fromSku);
		if (where.has(other)) pool.push({ sku: k, name, other, source: own[0].source, ts: own[0].ts ?? "" });
	}
	pool.sort((a, b) => (b.source === "linker-v2") - (a.source === "linker-v2") || b.ts.localeCompare(a.ts));
	const chosen = pool.slice(0, Number(count));
	if (chosen.length === 0) throw new Error(`${store} has no bottle in stock with exactly one link`);
	const gone = new Set(chosen.map((c) => c.sku));
	for (const file of new Set(chosen.flatMap((c) => [...where.get(c.sku)]))) {
		const db = read(file);
		db.items = db.items.filter((it) => !gone.has(norm(it.sku)));
		db.count = db.items.length;
		fs.writeFileSync(file, JSON.stringify(db, null, 2) + "\n");
	}
	links.links = links.links.filter((l) => !gone.has(norm(l.fromSku)) && !gone.has(norm(l.toSku)));
	fs.writeFileSync(LINKS, JSON.stringify(links) + "\n");
	const index = read(indexFile);
	index.items = index.items.filter((r) => !gone.has(norm(r.sku)));
	fs.writeFileSync(indexFile, JSON.stringify(index));
	fs.writeFileSync(memoFile, JSON.stringify(chosen));
	execFileSync("git", ["commit", "-q", "-a", "-m", "dry run: pretend these were never seen"]);
	for (const c of chosen) console.log(`forgotten: ${c.name} (${c.sku}), was linked to ${c.other} by ${c.source}`);
} else if (mode === "check") {
	const auto = read(AUTO).links;
	const fast = skuGroups([...read(LINKS).links, ...auto]);
	const full = skuGroups([...read(args[1]).links, ...auto]);
	const listed = new Set();
	for (const file of listDbFiles(path.join("data", "db"))) for (const it of read(file).items) listed.add(norm(it.sku));
	let wrong = 0;
	for (const { sku, name, other, source } of read(args[0])) {
		const mates = (groupOf) => [...groupOf(sku)].filter((s) => s !== sku).sort().join(" ") || "no match";
		const [a, b] = [mates(fast), mates(full)];
		const ok = listed.has(sku) && a === b;
		if (!ok) wrong++;
		console.log(`${!listed.has(sku) ? "NOT FOUND AGAIN" : ok ? "as the full linker" : "DIFFERENT"}: ${name} (${sku}): ${a}${a === b ? "" : ` | full linker: ${b}`} | before: ${other}, by ${source}`);
	}
	if (wrong > 0) process.exitCode = 1;
} else throw new Error("usage: node tools/forget_listings.mjs forget|check ...");
