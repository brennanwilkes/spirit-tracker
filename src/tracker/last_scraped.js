"use strict";

const fs = require("fs");
const path = require("path");
const { listDbFiles, writeJsonAtomic } = require("./db");

/**
 * data/db_last_scraped.json: db file name -> time of its last clean scan. A failed or guarded category keeps
 * its old time. tools/build_public_api.mjs reads it.
 */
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
}

module.exports = { recordLastScraped };
