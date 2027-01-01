"use strict";

const fs = require("fs");
const path = require("path");
const { listDbFiles, writeJsonAtomic } = require("./db");

const GAP_MS = 48 * 36e5;

/**
 * data/db_last_scraped.json: db file name -> time of its last clean scan. A failed or guarded category keeps
 * its old time. tools/build_public_api.mjs reads it.
 *
 * data/db_scrape_gaps.json: store -> [[last clean scan, next one]], when no category of the store was read for two days or more.
 * Its listings stood still meanwhile, so #/stats must not take them for bottles sitting on a shelf.
 * The same file also has db file name -> gaps of that one category, which the item chart draws dashed: a store can be half down
 * (Co-op's World of Whisky, 2026-12-31). Readers tell the two kinds of key apart by the ".json" ending.
 */
const storeTimes = (byFile) => {
	const out = {};
	for (const [name, iso] of Object.entries(byFile)) {
		const store = name.split("__")[0];
		if (out[store] === undefined || iso > out[store]) out[store] = iso;
	}
	return out;
};
function recordLastScraped({ dbDir, report }) {
	const file = path.join(dbDir, "..", "db_last_scraped.json");
	const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};

	const guarded = new Set(report.massRemovalGuards.map((g) => path.basename(g.dbFile)));
	const scanned = new Set(report.categories.map((c) => path.basename(c.dbFile)));
	const nowIso = new Date().toISOString();

	const next = {};
	for (const dbFile of listDbFiles(dbDir).sort()) {
		const name = path.basename(dbFile);
		if (scanned.has(name) && !guarded.has(name)) next[name] = nowIso;
		else if (prev[name] !== undefined) next[name] = prev[name];
		// Not recorded yet (first run with this file, or a store that is no longer scanned).
		else next[name] = JSON.parse(fs.readFileSync(dbFile, "utf8")).updatedAt;
	}
	writeJsonAtomic(file, next);

	const gapFile = path.join(dbDir, "..", "db_scrape_gaps.json");
	const gaps = fs.existsSync(gapFile) ? JSON.parse(fs.readFileSync(gapFile, "utf8")) : {};
	const before = storeTimes(prev);
	for (const [store, iso] of Object.entries(storeTimes(next))) {
		if (before[store] === undefined || Date.parse(iso) - Date.parse(before[store]) < GAP_MS) continue;
		(gaps[store] ??= []).push([before[store], iso]);
	}
	for (const [name, iso] of Object.entries(next)) {
		if (prev[name] === undefined || Date.parse(iso) - Date.parse(prev[name]) < GAP_MS) continue;
		(gaps[name] ??= []).push([prev[name], iso]);
	}
	writeJsonAtomic(gapFile, gaps);
}

module.exports = { recordLastScraped };
