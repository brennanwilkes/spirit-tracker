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
 *   untracked  ids of stores we stopped reading: listings on file, none in stock, no shelf read for 48 h
 *   doubts   store id -> why it may not have what it lists, the "?" on the site. Worked out afresh at every deploy, one of
 *            { kind: "still", changed, live, days }       next to nothing changed: no arrival, sell-out or new price
 *            { kind: "unconfirmed", confirmed, checked, rareConfirmed, rareChecked }
 *                                                         lists hundreds of bottles, most of the rare ones included, that
 *                                                         Liquor Connect does not show it carrying
 *            Evidence: <site-dir>/data/skus/ and data/liquor_connect.json. Reasons for the numbers:
 *            docs/handoffs/store-status-flags.md.
 */
import fs from "node:fs";
import path from "node:path";
import { normalizeStoreId, storeById } from "../viz/app/stores.js";
import { listingKey } from "../viz/app/hidden.js";

const STALE_MS = 48 * 36e5;
const MARK_SHARE = 0.25;

const DAY = 864e5;
const LARGE_STORE = 300;
const STILL_DAYS = 45;
const STILL_SHARE = 0.03; // CLB 0.1%; the lowest any other store ever reached is 6.6%
const ANSWER_MAX_DAYS = 60;
const ASKED_MIN = 40;
const UNCONFIRMED_MIN = 600; // estimated listings: Borderline 2,400, CLB 2,200, Lime 1,200, Crown 840, BSW 730, next store 410
const RARE_OUTLETS = 5;
const RARE_MIN = 20;
const RARE_SHARE = 0.5; // rare bottles confirmed: Borderline and CLB 0%, Lime 10%, Crown 36%; BSW 59%, KWM 90%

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
const readLately = new Map(); // store id -> has any shelf been read in the last 48 h
const liveSkus = new Map();
for (const name of fs.readdirSync(dbDir).filter((f) => f.endsWith(".json"))) {
	const db = readJson(path.join(dbDir, name));
	const id = normalizeStoreId(db.storeLabel);
	const stale = lastRead[name] === undefined || now - Date.parse(lastRead[name]) >= STALE_MS;
	if (db.items.length > 0) readLately.set(id, readLately.get(id) === true || !stale);
	const live = db.items.filter((it) => !it.removed && !hidden.has(listingKey(id, it.sku))).length;
	if (live === 0) continue; // a dropped store, or a file left behind by a changed category address
	if (storeById(id) === null) throw new Error(`${name}: unknown store "${db.storeLabel}"`);
	if (lastRead[name] === undefined) throw new Error(`${name} is not in db_last_scraped.json`);
	for (const it of db.items) {
		if (it.removed || hidden.has(listingKey(id, it.sku))) continue;
		if (!liveSkus.has(id)) liveSkus.set(id, new Set());
		liveSkus.get(id).add(it.sku);
	}
	const s = (stores[id] ??= { since: null, frozen: 0, live: 0 });
	s.live += live;
	if (!stale) continue;
	s.frozen += live;
	if (s.since === null || lastRead[name] < s.since) s.since = lastRead[name];
	shelves[`${id}|${db.category}`] = lastRead[name];
	(gaps[name] ??= []).push([lastRead[name], null]);
}
const untracked = [...readLately].filter(([id, lately]) => !lately && !liveSkus.has(id)).map(([id]) => id);
for (const [id, s] of Object.entries(stores)) {
	if (s.frozen === 0) delete stores[id];
	else s.marked = s.frozen >= MARK_SHARE * s.live;
}

// ── "?" ─────────────────────────────────────────────────────────────────────

const changedAt = new Map(); // store id -> times a listing arrived, sold out, came back or changed price
const skusDir = path.join(root, "data", "skus");
for (const f of fs.readdirSync(skusDir).filter((n) => n.endsWith(".json") && !n.startsWith("_"))) {
	for (const entry of Object.values(readJson(path.join(skusDir, f)).stores)) {
		const id = normalizeStoreId(entry.label);
		if (!changedAt.has(id)) changedAt.set(id, []);
		for (const e of entry.events) changedAt.get(id).push(Date.parse(e.ts));
	}
}

const readAgain = new Map(); // store id -> end of its last gap: a store we could not read stands still in our data
for (const [name, spans] of Object.entries(gaps)) {
	const file = path.join(dbDir, name);
	if (!fs.existsSync(file)) continue;
	const id = normalizeStoreId(readJson(file).storeLabel);
	for (const [, to] of spans) readAgain.set(id, Math.max(readAgain.get(id) ?? 0, to === null ? now : Date.parse(to)));
}

const answersFile = path.join(dbDir, "..", "liquor_connect.json");
const answers = Object.entries(readJson(fs.existsSync(answersFile) ? answersFile : new URL("./lib/liquor_connect_seed.json", import.meta.url)))
	.filter(([, [day]]) => now - Date.parse(day) < ANSWER_MAX_DAYS * DAY);

const doubts = {};
for (const [id, skus] of liveSkus) {
	const live = skus.size;
	if (live < LARGE_STORE) continue;

	const from = now - STILL_DAYS * DAY;
	const times = changedAt.get(id);
	if (times !== undefined && times.some((t) => t < from) && (readAgain.get(id) ?? 0) < from) {
		const changed = times.filter((t) => t > from).length;
		if (changed < STILL_SHARE * live) {
			doubts[id] = { kind: "still", changed, live, days: STILL_DAYS };
			continue;
		}
	}

	if (storeById(id).region !== "ab") continue; // Liquor Connect covers Alberta only
	const asked = answers.filter(([code]) => skus.has(code));
	const rare = asked.filter(([, [, outlets]]) => outlets >= 1 && outlets <= RARE_OUTLETS);
	if (asked.length < ASKED_MIN || rare.length < RARE_MIN) continue;
	const carries = ([, [, , ids]]) => ids.includes(id);
	const confirmed = asked.filter(carries).length;
	const rareConfirmed = rare.filter(carries).length;
	const unconfirmed = live * (1 - confirmed / asked.length);
	if (unconfirmed >= UNCONFIRMED_MIN && rareConfirmed < RARE_SHARE * rare.length) {
		doubts[id] = { kind: "unconfirmed", confirmed, checked: asked.length, rareConfirmed, rareChecked: rare.length };
	}
}

fs.writeFileSync(path.join(root, "data", "store_status.json"), JSON.stringify({ stores, shelves, gaps, untracked, doubts }));
if (untracked.length > 0) console.log(`not tracked: ${untracked.join(", ")}`);
for (const [id, d] of Object.entries(doubts)) console.log(`in doubt: ${id} ${JSON.stringify(d)}`);
for (const [id, s] of Object.entries(stores)) console.log(`not read since ${s.since}: ${id}, ${s.frozen} of ${s.live} listings${s.marked ? "" : " (store not marked)"}`);
console.log(`store_status: ${Object.keys(stores).length} stores, ${Object.keys(gaps).length} shelves with gaps`);
