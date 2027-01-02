#!/usr/bin/env node
"use strict";

// Generates viz/data/skus/{sku}.json — one file per raw SKU with a change-only event log.
//
// Run from within .worktrees/data/ (same as all other build_viz_*.js tools).
//
// Modes:
//   node tools/build_viz_sku_cache.js             — incremental: compare disk vs last cached event
//   node tools/build_viz_sku_cache.js --full-reindex — walk full git history per db file
//   node tools/build_viz_sku_cache.js --replay-only — only add what recent fast lane commits saw (pages.yaml)

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { listDbFiles } = require("./lib/db");
const { dateOnly } = require("./lib/sku");
const { normalizeImplicitSkuKey } = require("../src/utils/sku_canonical");
const { loadCollisionSplits, storeIdFromDbPath } = require("../src/utils/sku_collisions");
const { emailCommitFiles } = require("./lib/email_commits");

const FULL_REINDEX = process.argv.includes("--full-reindex");
const REPLAY_ONLY = process.argv.includes("--replay-only");
const splits = loadCollisionSplits(path.join(process.cwd(), "data"));
// Not *.json: build_viz_rarity.mjs and the orphan sweep treat every *.json here as a sku.
const STAMP_FILE = "_collisions.stamp";

// ---- git helpers ----

function gitShowJson(sha, relPath) {
	try {
		const txt = execFileSync("git", ["show", `${sha}:${relPath}`], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
			maxBuffer: 32 * 1024 * 1024,
		});
		if (txt.trimStart().startsWith("version https://git-lfs.github.com/spec/v1")) return null;
		return JSON.parse(txt);
	} catch {
		return null;
	}
}

function getCommitsForFile(relPath) {
	// Returns oldest-first array of { sha, ts }. First parents only: when two runs overlapped, the other side of their merge has not seen
	// this side's listings, and walking both would record them as sold out and back.
	try {
		const txt = execFileSync("git", ["log", "--first-parent", "--format=%H %cI", "--", relPath], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		}).trimEnd();
		if (!txt) return [];
		return txt
			.split(/\r?\n/)
			.filter(Boolean)
			.map((line) => {
				const m = line.match(/^([0-9a-f]{7,40})\s+(.+)$/i);
				return m ? { sha: m[1], ts: m[2].trim() } : null;
			})
			.filter(Boolean)
			.reverse(); // git log is newest-first; we want oldest-first
	} catch {
		return [];
	}
}

// ---- cache helpers ----

function loadCache(skuCacheDir, sku) {
	const fp = path.join(skuCacheDir, `${sku}.json`);
	try {
		return JSON.parse(fs.readFileSync(fp, "utf8"));
	} catch {
		return { sku, gen: "", stores: {} };
	}
}

function writeCache(skuCacheDir, sku, data) {
	// Drop store entries with no events (item only seen as removed, no history to show)
	for (const key of Object.keys(data.stores)) {
		if (!data.stores[key].events.length) delete data.stores[key];
	}
	if (!Object.keys(data.stores).length) return; // nothing to write
	data.sku = sku; // keep the embedded field in sync with the (normalized) filename
	data.gen = new Date().toISOString();
	const fp = path.join(skuCacheDir, `${sku}.json`);
	fs.writeFileSync(fp, JSON.stringify(data) + "\n", "utf8");
}

function getOrInitStore(cacheData, dbFile, storeLabel) {
	if (!cacheData.stores[dbFile]) {
		cacheData.stores[dbFile] = { label: storeLabel, events: [] };
	} else if (storeLabel && cacheData.stores[dbFile].label !== storeLabel) {
		cacheData.stores[dbFile].label = storeLabel;
	}
	return cacheData.stores[dbFile];
}

// Derives the last known state from the events array. Returns null if no events yet.
function getLastState(events) {
	if (!Array.isArray(events) || !events.length) return null;
	const last = events[events.length - 1];
	return {
		price: "p" in last ? last.p : null,
		removed: !("p" in last),
	};
}

// Appends an event if the state changed. Returns true if an event was added.
function addEventIfChanged(events, prevState, curPrice, curRemoved, ts) {
	if (prevState === null) {
		if (!curRemoved) {
			events.push({ ts, p: curPrice });
			return true;
		}
		return false;
	}
	if (!prevState.removed && curRemoved) {
		events.push({ ts });
		return true;
	}
	if (prevState.removed && !curRemoved) {
		events.push({ ts, p: curPrice });
		return true;
	}
	if (!prevState.removed && !curRemoved && prevState.price !== curPrice) {
		events.push({ ts, p: curPrice });
		return true;
	}
	return false;
}

// Collapses an items array from a db snapshot into a per-sku map of { price, removed }.
// When a sku appears multiple times: live wins over removed; among live entries, min price wins.
//
// SKU keys are normalized via normalizeImplicitSkuKey so cache filenames match the
// canonical form the viz uses to construct fetch URLs (see viz/app/sku_canonical.js).
// Without this, "id:1049995" would be filed as "id:1049995.json" but the viz looks for
// "1049995.json" (the canonical form). Bug introduced 2026-05-08, fixed by this normalization.
// Collision splits are applied after it; `onlyNorm` restricts the map to rows whose normalized sku is in it.
function itemsToSkuMap(items, storeId, onlyNorm) {
	const result = new Map();
	for (const item of Array.isArray(items) ? items : []) {
		if (!item?.sku) continue;
		const norm = normalizeImplicitSkuKey(String(item.sku));
		if (!norm) continue;
		if (onlyNorm !== undefined && !onlyNorm.has(norm)) continue;
		const sku = splits.resolve(storeId, norm, item.url);
		const isRemoved = Boolean(item.removed);
		const existing = result.get(sku);
		if (!existing) {
			result.set(sku, { price: item.price, removed: isRemoved });
		} else if (!isRemoved && existing.removed) {
			// live wins over removed
			result.set(sku, { price: item.price, removed: false });
		} else if (!isRemoved && !existing.removed) {
			// both live: keep whichever price comes first (db is stable per run)
			// (price comparison would require parsing; keep first entry for simplicity)
		}
	}
	return result;
}

// ---- Fast lane replay ----
// The incremental pass only sees the state at the end, so a bottle that came and went between two full runs would be missing.

// Puts an event at its place in time. Safe to repeat: nothing changes when the history already says so.
function insertEvent(events, ts, price, removed) {
	const ms = Date.parse(ts);
	let i = events.length;
	while (i > 0 && Date.parse(events[i - 1].ts) > ms) i--;
	const added = [];
	if (!addEventIfChanged(added, getLastState(events.slice(0, i)), price, removed, ts)) return false;
	const next = events[i];
	const repeats = next !== undefined && "p" in next === !removed && next.p === (removed ? undefined : price);
	events.splice(i, repeats ? 1 : 0, added[0]);
	return true;
}

function replayEmailCommits(skuCacheDir) {
	const caches = new Map();
	let added = 0;
	for (const { relPath, before, after } of emailCommitFiles()) {
		const storeId = storeIdFromDbPath(relPath);
		const was = itemsToSkuMap(before.items, storeId);
		for (const [sku, cur] of itemsToSkuMap(after.items, storeId)) {
			const old = was.get(sku);
			if (old !== undefined && old.price === cur.price && old.removed === cur.removed) continue;
			if (!caches.has(sku)) caches.set(sku, loadCache(skuCacheDir, sku));
			if (insertEvent(getOrInitStore(caches.get(sku), relPath, after.storeLabel).events, after.updatedAt, cur.price, cur.removed)) added++;
		}
	}
	for (const [sku, data] of caches) writeCache(skuCacheDir, sku, data);
	process.stdout.write(`Fast lane replay: ${added} events added across ${caches.size} SKUs\n`);
}

// ---- Incremental mode ----
// Compares current on-disk db files against the last event in each SKU's cache.

function runIncremental(skuCacheDir, dbFilePaths) {
	const caches = new Map(); // sku -> cache object (batched writes)
	const dirtySkus = new Set();
	let totalEvents = 0;

	for (const relPath of dbFilePaths) {
		const absPath = path.join(process.cwd(), relPath);
		let diskData;
		try {
			diskData = JSON.parse(fs.readFileSync(absPath, "utf8"));
		} catch {
			continue;
		}

		const storeLabel = diskData.storeLabel || diskData.store || "";
		const ts = diskData.updatedAt || new Date().toISOString();
		const skuMap = itemsToSkuMap(diskData.items, storeIdFromDbPath(relPath));

		for (const [sku, { price, removed }] of skuMap) {
			if (!caches.has(sku)) caches.set(sku, loadCache(skuCacheDir, sku));
			const cache = caches.get(sku);
			const store = getOrInitStore(cache, relPath, storeLabel);
			const prevState = getLastState(store.events);

			if (addEventIfChanged(store.events, prevState, price, removed, ts)) {
				totalEvents++;
				dirtySkus.add(sku);
			}
		}
	}

	for (const sku of dirtySkus) writeCache(skuCacheDir, sku, caches.get(sku));
	process.stdout.write(
		`Incremental: ${totalEvents} events across ${dirtySkus.size} SKUs updated (${caches.size} checked, ${dbFilePaths.length} store files)\n`,
	);
}

// ---- Full-reindex mode ----
// Walks git history per db file, then applies current disk state on top.

function runFullReindex(skuCacheDir, dbFilePaths, onlyNorm) {
	const caches = new Map(); // sku -> cache object

	const totalFiles = dbFilePaths.length;
	let totalEvents = 0;

	for (let fi = 0; fi < totalFiles; fi++) {
		const relPath = dbFilePaths[fi];
		const basename = path.basename(relPath);
		const absPath = path.join(process.cwd(), relPath);
		const storeId = storeIdFromDbPath(relPath);

		const commits = getCommitsForFile(relPath);
		process.stdout.write(`[${fi + 1}/${totalFiles}] ${basename} — ${commits.length} commits\n`);

		// Get storeLabel from disk file (fastest) or first commit
		let storeLabel = "";
		try {
			const diskData = JSON.parse(fs.readFileSync(absPath, "utf8"));
			storeLabel = diskData.storeLabel || diskData.store || "";
		} catch {
			if (commits.length) {
				const first = gitShowJson(commits[0].sha, relPath);
				storeLabel = first?.storeLabel || first?.store || "";
			}
		}

		// Walk commits oldest-to-newest, tracking state changes
		let prevSkuMap = new Map();

		for (let ci = 0; ci < commits.length; ci++) {
			const { sha, ts } = commits[ci];

			if ((ci + 1) % 25 === 0 || ci === commits.length - 1) {
				process.stdout.write(
					`  commit ${ci + 1}/${commits.length} (${totalEvents} events so far)\r`,
				);
			}

			const data = gitShowJson(sha, relPath);
			if (!data) continue;

			const curSkuMap = itemsToSkuMap(data.items, storeId, onlyNorm);
			const allSkus = new Set([...prevSkuMap.keys(), ...curSkuMap.keys()]);

			for (const sku of allSkus) {
				const prev = prevSkuMap.get(sku) || null;
				const cur = curSkuMap.get(sku);

				// sku absent from cur snapshot = treat as removed
				const curRemoved = cur === undefined ? true : cur.removed;
				const curPrice = cur ? cur.price : null;

				const prevState = prev ? { price: prev.price, removed: prev.removed } : null;

				if (!caches.has(sku)) caches.set(sku, { sku, gen: "", stores: {} });
				const store = getOrInitStore(caches.get(sku), relPath, storeLabel);

				if (addEventIfChanged(store.events, prevState, curPrice, curRemoved, ts)) totalEvents++;
			}

			prevSkuMap = curSkuMap;
		}

		if (commits.length) process.stdout.write("\n");

		// Apply current disk state against last-known git state
		try {
			const diskData = JSON.parse(fs.readFileSync(absPath, "utf8"));
			const diskTs = diskData.updatedAt || new Date().toISOString();
			const diskSkuMap = itemsToSkuMap(diskData.items, storeId, onlyNorm);
			const diskStoreLabel = diskData.storeLabel || diskData.store || storeLabel;

			const allDiskSkus = new Set([...prevSkuMap.keys(), ...diskSkuMap.keys()]);
			for (const sku of allDiskSkus) {
				const prev = prevSkuMap.get(sku) || null;
				const cur = diskSkuMap.get(sku);
				const curRemoved = cur === undefined ? true : cur.removed;
				const curPrice = cur ? cur.price : null;
				const prevState = prev ? { price: prev.price, removed: prev.removed } : null;

				if (!caches.has(sku)) caches.set(sku, { sku, gen: "", stores: {} });
				const store = getOrInitStore(caches.get(sku), relPath, diskStoreLabel);

				if (addEventIfChanged(store.events, prevState, curPrice, curRemoved, diskTs)) totalEvents++;
			}
		} catch {}
	}

	process.stdout.write(`Writing ${caches.size} SKU cache files...\n`);
	for (const [sku, data] of caches) writeCache(skuCacheDir, sku, data);
	process.stdout.write(
		`Full reindex complete: ${totalEvents} events across ${caches.size} SKUs\n`,
	);
}

// ---- Orphan sweep ----
//
// A SKU's identity can change at the same URL when a better SKU becomes available
// (see merge.js: pickBetterSku). When that happens, the per-SKU cache file under
// the OLD sku is never updated again — it looks like the item "vanished" forever.
// This sweep closes those out: any (cache-file, store-db-file) pair whose sku is
// no longer present in that store db gets a final removed-event appended.

function runOrphanSweep(skuCacheDir, dbFilePaths) {
	const liveByDbFile = new Map(); // dbFile -> Set(sku)
	for (const relPath of dbFilePaths) {
		let diskData;
		try {
			diskData = JSON.parse(fs.readFileSync(path.join(process.cwd(), relPath), "utf8"));
		} catch {
			continue;
		}
		const skus = new Set();
		for (const item of diskData.items || []) {
			if (!item?.sku) continue;
			// Cache files are named by NORMALIZED sku (e.g. "1046594.json"), not raw
			// ("id:1046594"). Without normalization here the membership check below
			// always misses for prefixed SKUs and the sweep emits a spurious removed
			// event each run — which then alternates with the incremental's restored
			// event next cron, producing fake IN/OOS flap.
			const norm = normalizeImplicitSkuKey(String(item.sku));
			if (norm) skus.add(splits.resolve(storeIdFromDbPath(relPath), norm, item.url));
		}
		liveByDbFile.set(relPath, skus);
	}

	const cacheFiles = fs.readdirSync(skuCacheDir).filter((f) => f.endsWith(".json"));
	const nowTs = new Date().toISOString();
	let closedPairs = 0;
	let touchedFiles = 0;

	for (const f of cacheFiles) {
		const fp = path.join(skuCacheDir, f);
		const sku = f.replace(/\.json$/, "");
		let data;
		try {
			data = JSON.parse(fs.readFileSync(fp, "utf8"));
		} catch {
			continue;
		}
		let changed = false;
		for (const [dbFile, info] of Object.entries(data.stores || {})) {
			const live = liveByDbFile.get(dbFile);
			if (live && live.has(sku)) continue;

			const events = info.events || [];
			const last = events[events.length - 1];
			if (last && "p" in last) {
				events.push({ ts: nowTs });
				closedPairs++;
				changed = true;
			}
		}
		if (changed) {
			data.gen = nowTs;
			fs.writeFileSync(fp, JSON.stringify(data) + "\n", "utf8");
			touchedFiles++;
		}
	}

	process.stdout.write(
		`Orphan sweep: closed ${closedPairs} (cache, dbFile) pairs across ${touchedFiles} cache files\n`,
	);
}

// ---- Collision reconcile ----
//
// When a data/sku_collisions.json split is added, changed or removed, the history recorded before the
// change sits in the wrong cache file (the split store's events live in the bare sku's file). The stamp
// records the split spec each cache was built with; any sku whose spec differs is rebuilt from git
// history, touching only the db files that carry it.

function readStamp(skuCacheDir) {
	const fp = path.join(skuCacheDir, STAMP_FILE);
	if (!fs.existsSync(fp)) return {};
	return JSON.parse(fs.readFileSync(fp, "utf8"));
}

function writeStamp(skuCacheDir) {
	const fp = path.join(skuCacheDir, STAMP_FILE);
	fs.writeFileSync(`${fp}.tmp`, JSON.stringify(Object.fromEntries(splits.specByNorm)) + "\n", "utf8");
	fs.renameSync(`${fp}.tmp`, fp);
}

function reconcileCollisionSplits(skuCacheDir, dbFilePaths) {
	const old = readStamp(skuCacheDir);
	const changed = new Set();
	for (const k of new Set([...Object.keys(old), ...splits.specByNorm.keys()])) {
		if (old[k] !== splits.specByNorm.get(k)) changed.add(k);
	}
	if (changed.size === 0) return;

	// Old and new split keys alike: this run's incremental pass may already have started a new key's file.
	const staleKeys = new Set(changed);
	for (const k of changed) {
		for (const spec of [old[k], splits.specByNorm.get(k)]) {
			if (spec !== undefined) for (const s of JSON.parse(spec)) staleKeys.add(s.key);
		}
	}

	const onDisk = new Set(dbFilePaths);
	const files = new Set();
	for (const key of staleKeys) {
		const fp = path.join(skuCacheDir, `${key}.json`);
		if (!fs.existsSync(fp)) continue;
		for (const dbFile of Object.keys(JSON.parse(fs.readFileSync(fp, "utf8")).stores)) {
			if (onDisk.has(dbFile)) files.add(dbFile);
		}
	}
	for (const relPath of dbFilePaths) {
		const diskData = JSON.parse(fs.readFileSync(path.join(process.cwd(), relPath), "utf8"));
		for (const item of diskData.items || []) {
			if (item?.sku && changed.has(normalizeImplicitSkuKey(String(item.sku)))) {
				files.add(relPath);
				break;
			}
		}
	}

	for (const key of staleKeys) fs.rmSync(path.join(skuCacheDir, `${key}.json`), { force: true });
	runFullReindex(skuCacheDir, [...files].sort(), changed);
	writeStamp(skuCacheDir);
	process.stdout.write(`collision reconcile: ${changed.size} skus rebuilt from ${files.size} db files\n`);
}

// ---- Main ----

function main() {
	const repoRoot = process.cwd();
	const skuCacheDir = path.join(repoRoot, "viz", "data", "skus");
	fs.mkdirSync(skuCacheDir, { recursive: true });

	const dbFilePaths = listDbFiles(path.join(repoRoot, "data", "db")).map((abs) =>
		path.posix.join("data/db", path.basename(abs)),
	);

	if (!dbFilePaths.length) {
		process.stderr.write("No db files found in data/db/\n");
		process.exit(1);
	}

	if (REPLAY_ONLY) {
		replayEmailCommits(skuCacheDir);
		return;
	}

	if (FULL_REINDEX) {
		process.stdout.write(`Full reindex: ${dbFilePaths.length} store files\n`);
		runFullReindex(skuCacheDir, dbFilePaths);
		writeStamp(skuCacheDir);
	} else {
		replayEmailCommits(skuCacheDir);
		runIncremental(skuCacheDir, dbFilePaths);
		reconcileCollisionSplits(skuCacheDir, dbFilePaths);
	}

	runOrphanSweep(skuCacheDir, dbFilePaths);
}

main();
