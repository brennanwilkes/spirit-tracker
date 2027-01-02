#!/usr/bin/env node
// node tools/apply_sightings.mjs <store key>   (sightings as JSON in $SIGHTINGS; run from the data worktree)
//
// Writes bottles the drop watcher (spirit-tracker-api src/drops/) saw in stock into the store's data/db files, before any scan of the store:
// a drop can be gone in three minutes. Only what the store's own scraper would keep is saved, as the scraper would save it (lib/kept_by_scraper.mjs):
// anything else the scan would take out again a moment later, and both would be emailed.
// Sightings: [{ url, title, price: "189.99", sku, at, product }]; product = the shop's Storefront API answer. Without it the bottle waits for the scan.
// $VERDICT names a file for { store, kept: [url], notKept: [url] }; a bottle that could not be decided is in neither.
// Prints one line per bottle for the commit message. Exit 3 = nothing to write, the scan may still find it. Exit 4 = the scraper keeps none of them.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fromStorefront, keptByScraper } from "./lib/kept_by_scraper.mjs";
import { linkKey } from "./lib/store_links.mjs";

const require = createRequire(import.meta.url);
const { createStores } = require("../src/stores");
const { listDbFiles, writeJsonAtomic } = require("../src/tracker/db");
const { storeIdFromDbPath } = require("../src/utils/sku_collisions");

const DB_DIR = path.join("data", "db");
const key = process.argv[2];
const store = createStores({ defaultUa: "" }).find((s) => s.key === key);
if (store === undefined) throw new Error(`no store with key ${JSON.stringify(key)}`);
const sightings = JSON.parse(process.env.SIGHTINGS);

const shelves = listDbFiles(DB_DIR)
	.filter((f) => storeIdFromDbPath(f) === key)
	.map((file) => ({ file, db: JSON.parse(fs.readFileSync(file, "utf8")), changed: false }));
if (shelves.length === 0) throw new Error(`no data/db files for ${key}`);

const bare = (host) => host.replace(/^www\./, "");
const waiting = [];
const verdict = { store: key, kept: [], notKept: [] };
let left = 0; // for the scan
for (const s of sightings) {
	for (const field of ["url", "title", "price", "at"]) if (typeof s[field] !== "string" || s[field] === "") throw new Error(`sighting without ${field}: ${JSON.stringify(s)}`);
	if (bare(new URL(s.url).hostname) !== bare(store.host)) throw new Error(`${s.url} is not on ${store.host}`);
	if (shelves.some(({ db }) => db.items.some((it) => !it.removed && linkKey(it.url) === linkKey(s.url)))) {
		console.error(`already in stock in our data: ${s.title}`);
		verdict.kept.push(s.url);
		left++;
	} else if (s.product === undefined) {
		console.error(`the shop did not say which collections it is in, left to the scan: ${s.title}`);
		left++;
	} else {
		const product = fromStorefront(s.product);
		if (!product.variants.some((v) => v.available)) {
			// Sold out between being seen and being asked about.
			const seen = product.variants.find((v) => v.sku === s.sku) ?? product.variants[0];
			Object.assign(seen, { available: true, price: s.price });
		}
		if (!waiting.some((w) => w.product.handle === product.handle)) waiting.push({ s, product });
	}
}

const { kept, unsure } = await keptByScraper(key, waiting.map((w) => w.product), DB_DIR);
for (const { s, product } of waiting) {
	if (!kept.has(product.handle)) {
		if (unsure.has(product.handle)) left++;
		else verdict.notKept.push(s.url);
		console.error(unsure.has(product.handle) ? `cannot tell whether the scraper keeps it, left to the scan: ${s.title}` : `the store's scraper does not keep it: ${s.title} (in ${product.collections.join(", ")})`);
		continue;
	}
	verdict.kept.push(s.url);
	for (const { dbFile, item } of kept.get(product.handle)) {
		const shelf = shelves.find(({ file }) => file === dbFile);
		if (shelf === undefined) throw new Error(`no data file ${dbFile}`);
		let it = shelf.db.items.find((x) => linkKey(x.url) === linkKey(item.url));
		if (it === undefined) shelf.db.items.push((it = { ...item, removed: false }));
		else Object.assign(it, { price: item.price, removed: false });
		shelf.changed = true;
		if (Date.parse(s.at) > Date.parse(shelf.db.updatedAt)) shelf.db.updatedAt = s.at;
		console.log(`seen: ${s.at} ${it.price} ${it.name} (${it.sku}) ${it.url}`);
	}
}

if (process.env.VERDICT) fs.writeFileSync(process.env.VERDICT, JSON.stringify(verdict));

const changed = shelves.filter((s) => s.changed);
for (const { file, db } of changed) {
	db.items.sort((a, b) => a.name.localeCompare(b.name));
	db.count = db.items.length;
	writeJsonAtomic(file, db);
}
if (changed.length === 0) process.exit(left > 0 ? 3 : 4);
