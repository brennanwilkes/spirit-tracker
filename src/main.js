#!/usr/bin/env node
"use strict";

// NOTE: store filtering is implemented here without touching utils/args.js
const fs = require("fs");
const path = require("path");

const { parseArgs, clampInt } = require("./utils/args");
const { isoTimestampFileSafe } = require("./utils/time");

const { createLogger } = require("./core/logger");
const { createHttpClient } = require("./core/http");

const { createStores, parseProductsSierra } = require("./stores");
const { runAllStores } = require("./tracker/run_all");
const { renderFinalReport } = require("./tracker/report");
const { ensureDir, writeJsonAtomic } = require("./tracker/db");
const { recordLastScraped } = require("./tracker/last_scraped");
const { readPageFacts } = require("./tracker/page_facts");
const { detectAndFlipOrphanDbs } = require("./tracker/orphan_dbs");
const { mergeUpgradesIntoAutoLinks } = require("./tracker/sku_auto_links");
const { loadCollisionSplits } = require("./utils/sku_collisions");

// Big runs are 12 h apart, so 20 h without a clean scan means three guarded big runs in a row, with slack for
// start-time drift. A run count would misfire: small runs, retries and hand-dispatched runs scan hours apart.
const GUARD_STUCK_MS = 20 * 60 * 60 * 1000;

const DEFAULT_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0 Safari/537.36";

function resolveDir(p, fallback) {
	const v = String(p || "").trim();
	if (!v) return fallback;
	return path.isAbsolute(v) ? v : path.join(process.cwd(), v);
}

function getFlagValue(argv, flag) {
	// Supports:
	//   --stores=a,b
	//   --stores a,b
	const idx = argv.indexOf(flag);
	if (idx >= 0) return argv[idx + 1] || "";
	const pref = `${flag}=`;
	for (const a of argv) {
		if (a.startsWith(pref)) return a.slice(pref.length);
	}
	return "";
}

function normToken(s) {
	return String(s || "")
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9]+/g, "");
}

function parseStoresFilter(raw) {
	const v = String(raw || "").trim();
	if (!v) return [];
	return v
		.split(",")
		.map((x) => x.trim())
		.filter(Boolean);
}

function filterStoresOrThrow(stores, wantedListRaw) {
	const wanted = parseStoresFilter(wantedListRaw);
	if (!wanted.length) return stores;

	const wantedNorm = wanted.map(normToken).filter(Boolean);

	const matched = [];
	const missing = [];

	for (let i = 0; i < wanted.length; i++) {
		const w = wanted[i];
		const wn = wantedNorm[i];
		if (!wn) continue;

		// match against key/name/host (normalized)
		const hit = stores.find((s) => {
			const candidates = [s.key, s.name, s.host].map(normToken).filter(Boolean);
			return candidates.includes(wn);
		});

		if (hit) matched.push(hit);
		else missing.push(w);
	}

	if (missing.length) {
		const avail = stores.map((s) => `${s.key}${s.name ? ` (${s.name})` : ""}`).join(", ");
		throw new Error(`Unknown store(s) in --stores: ${missing.join(", ")}\nAvailable: ${avail}`);
	}

	// de-dupe by key (in case name+key both matched)
	const uniq = [];
	const seen = new Set();
	for (const s of matched) {
		if (seen.has(s.key)) continue;
		seen.add(s.key);
		uniq.push(s);
	}
	return uniq;
}

async function main() {
	if (typeof fetch !== "function") {
		throw new Error("Global fetch() not found. Please use Node.js 18+ (or newer). ");
	}

	const argv = process.argv.slice(2);
	const args = parseArgs(argv);

	const logger = createLogger({ debug: args.debug, colorize: true });

	const config = {
		debug: args.debug,
		maxPages: args.maxPages,
		concurrency: args.concurrency ?? clampInt(process.env.CONCURRENCY, 6, 1, 64),
		staggerMs: args.staggerMs ?? clampInt(process.env.STAGGER_MS, 150, 0, 5000),
		maxRetries: clampInt(process.env.MAX_RETRIES, 6, 0, 20),
		timeoutMs: clampInt(process.env.TIMEOUT_MS, 25000, 1000, 120000),
		discoveryGuess: args.guess ?? clampInt(process.env.DISCOVERY_GUESS, 20, 1, 5000),
		discoveryStep: args.step ?? clampInt(process.env.DISCOVERY_STEP, 5, 1, 500),
		categoryConcurrency: clampInt(process.env.CATEGORY_CONCURRENCY, 5, 1, 64),
		defaultUa: DEFAULT_UA,
		defaultParseProducts: parseProductsSierra,
		dbDir: resolveDir(args.dataDir ?? process.env.DATA_DIR, path.join(process.cwd(), "data", "db")),
		reportDir: resolveDir(args.reportDir ?? process.env.REPORT_DIR, path.join(process.cwd(), "reports")),
	};

	ensureDir(config.dbDir);
	ensureDir(config.reportDir);
	// Loaded before scraping so a missing/malformed file fails in a second, not after an hour's scrape.
	const splits = loadCollisionSplits(path.join(config.dbDir, ".."));

	const http = createHttpClient({
		maxRetries: config.maxRetries,
		timeoutMs: config.timeoutMs,
		defaultUa: config.defaultUa,
		logger,
	});
	const stores = createStores({ defaultUa: config.defaultUa });

	const storesFilterRaw = getFlagValue(argv, "--stores") || String(process.env.STORES || "").trim();

	const storesExcludeRaw = getFlagValue(argv, "--exclude-stores") || String(process.env.STORES_EXCLUDE || "").trim();
	const excludedKeys = new Set(storesExcludeRaw ? filterStoresOrThrow(stores, storesExcludeRaw).map((s) => s.key) : []);
	const storesToRun = filterStoresOrThrow(stores, storesFilterRaw).filter((s) => !excludedKeys.has(s.key));
	if (storesFilterRaw || excludedKeys.size) {
		logger.info(`Stores filter: ${storesToRun.map((s) => s.key).join(", ")}`);
	}

	// A store may tighten the minimum request interval of its own host(s) via `hostIntervalMs`. The interval
	// is per host for the whole process, so two stores on one host must agree.
	const hostIntervals = new Map();
	for (const store of storesToRun) {
		if (store.hostIntervalMs === undefined) continue;
		if (!Number.isFinite(store.hostIntervalMs) || store.hostIntervalMs <= 0) {
			throw new Error(`${store.key}: hostIntervalMs must be a positive number, got ${store.hostIntervalMs}`);
		}
		const hosts = [store.host];
		for (const loc of store.locations || []) hosts.push(loc.host);
		for (const host of hosts) {
			const seen = hostIntervals.get(host);
			if (seen !== undefined && seen.ms !== store.hostIntervalMs) {
				throw new Error(`hostIntervalMs conflict on ${host}: ${seen.key}=${seen.ms} vs ${store.key}=${store.hostIntervalMs}`);
			}
			hostIntervals.set(host, { key: store.key, ms: store.hostIntervalMs });
			http.setHostInterval(host, store.hostIntervalMs);
		}
	}

	const report = await runAllStores(storesToRun, { config, logger, http });

	recordLastScraped({ dbDir: config.dbDir, report });
	if (!argv.includes("--skip-page-facts")) await readPageFacts(storesToRun, { config, logger, http, report });

	const orphanResult = detectAndFlipOrphanDbs({ stores: storesToRun, allStores: stores, report, config, logger });
	if (orphanResult.orphans > 0) {
		logger.ok(
			`Orphan DB sweep: flipped ${orphanResult.flippedItems} items across ${orphanResult.orphans} orphan db file(s)`,
		);
		report.totals.removedCount += orphanResult.flippedItems;
	}

	const autoLinkResult = mergeUpgradesIntoAutoLinks({
		dbDir: config.dbDir,
		upgrades: report.skuUpgrades || [],
		splits,
	});
	if (autoLinkResult.added > 0) {
		logger.ok(
			`Auto SKU links: +${autoLinkResult.added} new (total ${autoLinkResult.total}) → ${logger.dim(autoLinkResult.file)}`,
		);
	}
	if (autoLinkResult.repointed > 0) {
		logger.ok(`Auto SKU links: re-pointed ${autoLinkResult.repointed} onto collision splits`);
	}

	const meaningful =
		(report?.totals?.newCount || 0) +
			(report?.totals?.updatedCount || 0) +
			(report?.totals?.removedCount || 0) +
			(report?.totals?.restoredCount || 0) +
			(report?.totals?.metaChangedCount || 0) >
		0;

	const reportTextColor = renderFinalReport(report, {
		dbDir: config.dbDir,
		splits,
		colorize: logger.colorize,
	});
	process.stdout.write(reportTextColor);

	// Stable, parseable sentinels for run_daily.sh (always emitted, even on no-op
	// runs). FAILED-CATEGORIES → human-readable "Store | Label" list for the commit
	// first line. FAILED-STORES → unique store KEYS for a one-shot retry (run_daily
	// surfaces these to CI so a fresh runner re-scrapes just the failed stores on a
	// new egress IP). Both empty after the marker when nothing failed. FAILED-REASON →
	// one line per failure ("Store | Label: reason"), none when nothing failed;
	// run_daily writes them into the commit body.
	const failed = report.failedCategories || [];
	const failedList = failed.map((f) => `${f.store} | ${f.label}`).join("; ");
	const failedStoreKeys = [...new Set(failed.map((f) => f.key).filter(Boolean))].join(",");
	console.log(`[[FAILED-CATEGORIES]] ${failedList}`);
	console.log(`[[FAILED-STORES]] ${failedStoreKeys}`);
	for (const f of failed) console.log(`[[FAILED-REASON]] ${f.store} | ${f.label}: ${f.reason}`);

	// GUARDED-CATEGORIES → categories where the mass-removal guard preserved the DB.
	// Not a failure (the data is intact and the run continues), but it means a
	// scraper is quietly broken, so it gets the same commit-message visibility as
	// failures rather than living only in the runner's stdout.
	const guarded = report.massRemovalGuards || [];
	const guardedList = guarded.map((g) => `${g.store} | ${g.label} (${g.discovered}/${g.previous})`).join("; ");
	console.log(`[[GUARDED-CATEGORIES]] ${guardedList}`);

	// STUCK-CATEGORIES → guarded with no clean scan for GUARD_STUCK_MS: the store's catalog really changed or its
	// scraper broke, and the site keeps showing the old listings as live. It stays in the
	// commit subject on every run; ALARM-CATEGORIES holds only the ones not alarmed yet, so the owner hears once.
	const stuck = [];
	const alarms = [];
	for (const g of guarded) {
		const db = JSON.parse(fs.readFileSync(g.dbFile, "utf8"));
		const { guardedSince } = db;
		if (guardedSince === undefined) continue; // the scan threw after the guard, so it is in FAILED instead
		const sinceMs = Date.parse(guardedSince);
		if (!Number.isFinite(sinceMs)) throw new Error(`${g.dbFile}: bad guardedSince "${guardedSince}"`);
		if (Date.now() - sinceMs < GUARD_STUCK_MS) continue;
		const line = `${g.store} | ${g.label} (${g.discovered}/${g.previous} since ${guardedSince.slice(0, 10)})`;
		stuck.push(line);
		if (db.guardAlarmedAt !== undefined) continue;
		alarms.push(line);
		db.guardAlarmedAt = new Date().toISOString();
		writeJsonAtomic(g.dbFile, db);
	}
	console.log(`[[STUCK-CATEGORIES]] ${stuck.join("; ")}`);
	console.log(`[[ALARM-CATEGORIES]] ${alarms.join("; ")}`);

	if (!meaningful) {
		logger.ok("No meaningful changes; skipping report write.");
		process.exitCode = 3; // special "no-op" code
		return;
	}

	const reportTextPlain = renderFinalReport(report, {
		dbDir: config.dbDir,
		splits,
		colorize: false,
	});
	const file = path.join(config.reportDir, `${isoTimestampFileSafe(new Date())}.txt`);
	try {
		fs.writeFileSync(file, reportTextPlain, "utf8");
		logger.ok(`Report saved: ${logger.dim(file)}`);
	} catch (e) {
		logger.warn(`Report save failed: ${e?.message || e}`);
	}
}

module.exports = { main };

if (require.main === module) {
	main().catch((e) => {
		const msg = e && e.stack ? e.stack : String(e);
		// no logger here; keep simple
		console.error(msg);
		process.exitCode = 1;
	});
}
