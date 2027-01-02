#!/usr/bin/env node
/* What a test scrape found back in stock or new, second half of .github/workflows/hot_pages.yaml. The scrape itself is thrown away.
 *
 *   node tools/check_hot_scan.mjs <data/db before> <data/db after> */
import fs from "node:fs";
import path from "node:path";

const [beforeDir, afterDir] = process.argv.slice(2);
if (afterDir === undefined) throw new Error("usage: node tools/check_hot_scan.mjs <data/db before> <data/db after>");

let found = 0;
for (const file of fs.readdirSync(afterDir).filter((f) => f.endsWith(".json"))) {
	const was = fs.readFileSync(path.join(beforeDir, file), "utf8");
	const is = fs.readFileSync(path.join(afterDir, file), "utf8");
	if (was === is) continue;
	const before = new Map(JSON.parse(was).items.map((i) => [i.url, i]));
	for (const i of JSON.parse(is).items) {
		const old = before.get(i.url);
		if (i.removed || (old !== undefined && !old.removed)) continue;
		found++;
		console.log(`hot ${old === undefined ? "new" : "restock"} ${JSON.stringify({ at: new Date().toISOString(), store: file.split("__")[0], name: i.name, price: i.price, url: i.url })}`);
	}
}
console.log(`${found} back or new`);
