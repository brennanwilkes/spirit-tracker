#!/usr/bin/env node
"use strict";

// node <main>/tools/new_listings.js <out.json>   (from the data worktree, before the commit)
// Which listings in the uncommitted data/db files are new, and which of those the linker must judge first.
// Writes { judge: [sku], known: [sku], listings: [{ relPath, sku }] }. known = its code is already linked to another listed bottle, so it joins that bottle by itself.

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { listDbFiles } = require("./lib/db");
const { newListings } = require("./lib/listing_keys");
const { loadCollisionSplits, storeIdFromDbPath } = require("../src/utils/sku_collisions");
const { normalizeImplicitSkuKey } = require("../src/utils/sku_canonical");
const { skuGroups } = require("../src/utils/sku_hidden");

const outFile = process.argv[2];
if (outFile === undefined) throw new Error("usage: node tools/new_listings.js <out.json>");
const git = (args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 30 });
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

git(["add", "-A", "--", "data/db"]);
const files = [];
for (const line of git(["diff", "--cached", "--no-renames", "--name-status", "HEAD", "--", "data/db"]).split("\n").filter(Boolean)) {
	const [status, relPath] = line.split("\t");
	if (status === "D") continue;
	files.push({ relPath, before: status === "A" ? null : JSON.parse(git(["show", `HEAD:${relPath}`])), after: read(relPath) });
}
const splits = loadCollisionSplits("data");
const found = newListings(files, splits);

const judge = new Set();
const known = new Set();
if (found.length > 0) {
	const listed = new Set();
	for (const file of listDbFiles(path.join("data", "db"))) {
		for (const it of read(file).items) listed.add(normalizeImplicitSkuKey(splits.resolve(storeIdFromDbPath(file), it.sku, it.url)));
	}
	const groupOf = skuGroups([...read("data/sku_links.json").links, ...read("data/sku_links_auto.json").links]);
	for (const { sku } of found) {
		const own = normalizeImplicitSkuKey(sku);
		([...groupOf(sku)].some((s) => s !== own && listed.has(s)) ? known : judge).add(sku);
	}
}
fs.writeFileSync(outFile, JSON.stringify({ judge: [...judge], known: [...known], listings: found.map(({ relPath, sku }) => ({ relPath, sku })) }));
for (const { sku, name } of found) console.log(`${judge.has(sku) ? "new, for the linker" : "new here, code already linked"}: ${name} (${sku})`);
