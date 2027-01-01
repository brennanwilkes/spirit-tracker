#!/usr/bin/env node
/* Which stores and shelves the tracker has not read lately: the "!" on the site, and the dashed stretches of the item chart.
 * Run by .github/workflows/pages.yaml from a data checkout.
 *
 *   node tools/build_store_status.mjs <site-dir> <db-dir>
 *
 * Writes <site-dir>/data/store_status.json:
 *   stores   store id -> { since, frozen, live, marked }: stores with in-stock listings on a shelf not read for 48 h.
 *            `marked` = at least a quarter of them, which puts the "!" on the store itself.
 *   shelves  "<store id>|<category>" -> last clean read, for the shelves not read for 48 h
 *   gaps     db file name -> [[last clean read, next one or null while it lasts]]
 */
import fs from "node:fs";
import path from "node:path";
import { normalizeStoreId, storeById } from "../viz/app/stores.js";
import { listingKey } from "../viz/app/hidden.js";

const STALE_MS = 48 * 36e5;
const MARK_SHARE = 0.25;

const [root, dbDir] = process.argv.slice(2);
if (root === undefined || dbDir === undefined) throw new Error("usage: node tools/build_store_status.mjs <site-dir> <db-dir>");

const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const lastRead = readJson(path.join(dbDir, "..", "db_last_scraped.json"));
const hidden = new Set(readJson(path.join(dbDir, "..", "sku_hidden.json")).hidden.map((e) => listingKey(normalizeStoreId(e.storeId), e.sku)));

// Against the newest read of any store, not the clock: when the whole tracker stops, no single store is to blame.
const now = Math.max(...Object.values(lastRead).map((iso) => Date.parse(iso)));
if (Number.isNaN(now)) throw new Error("db_last_scraped.json has a bad time");

const gaps = {};
for (const file of [readJson(new URL("./lib/old_scrape_gaps.json", import.meta.url)), readJson(path.join(dbDir, "..", "db_scrape_gaps.json"))]) {
	for (const [name, spans] of Object.entries(file)) {
		if (name.endsWith(".json")) (gaps[name] ??= []).push(...spans);
	}
}

const stores = {};
const shelves = {};
for (const name of fs.readdirSync(dbDir).filter((f) => f.endsWith(".json"))) {
	const db = readJson(path.join(dbDir, name));
	const id = normalizeStoreId(db.storeLabel);
	const live = db.items.filter((it) => !it.removed && !hidden.has(listingKey(id, it.sku))).length;
	if (live === 0) continue; // a dropped store, or a file left behind by a changed category address
	if (storeById(id) === null) throw new Error(`${name}: unknown store "${db.storeLabel}"`);
	if (lastRead[name] === undefined) throw new Error(`${name} is not in db_last_scraped.json`);
	const s = (stores[id] ??= { since: null, frozen: 0, live: 0 });
	s.live += live;
	if (now - Date.parse(lastRead[name]) < STALE_MS) continue;
	s.frozen += live;
	if (s.since === null || lastRead[name] < s.since) s.since = lastRead[name];
	shelves[`${id}|${db.category}`] = lastRead[name];
	(gaps[name] ??= []).push([lastRead[name], null]);
}
for (const [id, s] of Object.entries(stores)) {
	if (s.frozen === 0) delete stores[id];
	else s.marked = s.frozen >= MARK_SHARE * s.live;
}

fs.writeFileSync(path.join(root, "data", "store_status.json"), JSON.stringify({ stores, shelves, gaps }));
for (const [id, s] of Object.entries(stores)) console.log(`not read since ${s.since}: ${id}, ${s.frozen} of ${s.live} listings${s.marked ? "" : " (store not marked)"}`);
console.log(`store_status: ${Object.keys(stores).length} stores, ${Object.keys(gaps).length} shelves with gaps`);
