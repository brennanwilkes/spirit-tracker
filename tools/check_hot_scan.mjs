#!/usr/bin/env node
/* What a test scrape found back in stock or new, second half of .github/workflows/hot_pages.yaml. The scrape itself is thrown away.
 * Hidden listings (sku_hidden.json, next to data/db) are left out: they must not start a scan.
 *
 *   node tools/check_hot_scan.mjs <data/db before> <data/db after> */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const { loadHiddenSet, isHiddenListing } = createRequire(import.meta.url)("../src/utils/sku_hidden.js");

const [beforeDir, afterDir] = process.argv.slice(2);
if (afterDir === undefined) throw new Error("usage: node tools/check_hot_scan.mjs <data/db before> <data/db after>");

const hidden = loadHiddenSet(path.dirname(path.resolve(afterDir)));
let found = 0;
let skipped = 0;
for (const file of fs.readdirSync(afterDir).filter((f) => f.endsWith(".json"))) {
	const was = fs.readFileSync(path.join(beforeDir, file), "utf8");
	const is = fs.readFileSync(path.join(afterDir, file), "utf8");
	if (was === is) continue;
	const before = new Map(JSON.parse(was).items.map((i) => [i.url, i]));
	for (const i of JSON.parse(is).items) {
		const old = before.get(i.url);
		if (i.removed || (old !== undefined && !old.removed)) continue;
		if (isHiddenListing(hidden, file.split("__")[0], i.sku)) {
			skipped++;
			continue;
		}
		found++;
		console.log(`hot ${old === undefined ? "new" : "restock"} ${JSON.stringify({ at: new Date().toISOString(), store: file.split("__")[0], name: i.name, price: i.price, url: i.url })}`);
	}
}
console.log(`${found} back or new, ${skipped} hidden ones left out`);
