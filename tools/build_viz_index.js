#!/usr/bin/env node
"use strict";

// node tools/build_viz_index.js
// node tools/build_viz_index.js --root <data worktree> --from <index.json> [--first-seen-now <new.json>] [--new <out.json>]
//   the fast lane's way: dates come from an earlier index instead of the git history. That index does not say which file a row is from, so where a shop
//   has an old and a new file for one shelf, the older date wins; --first-seen-now names the listings (tools/new_listings.js) that are new all the same.
//   --new writes the skus first seen now.

const fs = require("fs");
const path = require("path");
const { gitShowJson } = require("./lib/git");
const { ensureDir, listJsonFiles, readJson } = require("./lib/db");
const { keyCandidatesForItem } = require("./lib/listing_keys");
const { loadCollisionSplits, storeIdFromDbPath } = require("../src/utils/sku_collisions");
const { pickFacts } = require("../src/utils/bottle_facts");

let splits = null;

function readDbCommitsOrNull(repoRoot) {
	const p = path.join(repoRoot, "viz", "data", "db_commits.json");
	try {
		return JSON.parse(fs.readFileSync(p, "utf8"));
	} catch {
		return null;
	}
}

function minIsoFromMapForKeys(map, keys) {
	let best = null;
	for (const k of keys) {
		const v = map.get(k);
		if (!v) continue;
		const ms = Date.parse(String(v));
		if (!Number.isFinite(ms)) continue;
		if (best === null || ms < best.ms) best = { ms, iso: String(v) };
	}
	return best ? best.iso : "";
}

function maxIsoFromMapForKeys(map, keys) {
	let best = null;
	for (const k of keys) {
		const v = map.get(k);
		if (!v) continue;
		const ms = Date.parse(String(v));
		if (!Number.isFinite(ms)) continue;
		if (best === null || ms > best.ms) best = { ms, iso: String(v) };
	}
	return best ? best.iso : "";
}

// Returns Map(key -> firstSeenAtISO) for this dbFile, based on when it first existed LIVE.
// NOTE: does NOT fill missing keys with nowIso.
function computeFirstSeenForDbFile({ relDbFile, storeId, wantKeys, commitsArr }) {
	const out = new Map();
	const want = new Set(wantKeys);

	if (!Array.isArray(commitsArr) || !commitsArr.length || !want.size) return out;

	// commitsArr is oldest -> newest
	for (const c of commitsArr) {
		const sha = String(c?.sha || "");
		const ts = String(c?.ts || "");
		if (!sha || !ts) continue;

		const obj = gitShowJson(sha, relDbFile);
		const items = Array.isArray(obj?.items) ? obj.items : [];

		for (const it of items) {
			if (!it) continue;
			if (Boolean(it.removed)) continue;

			for (const k of keyCandidatesForItem(it, storeId, splits)) {
				if (!k) continue;
				if (!want.has(k)) continue;
				if (out.has(k)) continue;
				out.set(k, ts);
			}

			if (out.size >= want.size) break;
		}

		if (out.size >= want.size) break;
	}

	return out;
}

// Returns Map(key -> lastLiveAtISO) for this dbFile, based on latest commit where it existed LIVE.
function computeLastLiveForDbFile({ relDbFile, storeId, wantKeys, commitsArr }) {
	const out = new Map();
	const want = new Set(wantKeys);

	if (!Array.isArray(commitsArr) || !commitsArr.length || !want.size) return out;

	// scan newest -> oldest; first hit is last live
	for (let i = commitsArr.length - 1; i >= 0; i--) {
		const c = commitsArr[i];
		const sha = String(c?.sha || "");
		const ts = String(c?.ts || "");
		if (!sha || !ts) continue;

		const obj = gitShowJson(sha, relDbFile);
		const items = Array.isArray(obj?.items) ? obj.items : [];

		for (const it of items) {
			if (!it) continue;
			if (Boolean(it.removed)) continue;

			for (const k of keyCandidatesForItem(it, storeId, splits)) {
				if (!k) continue;
				if (!want.has(k)) continue;
				if (out.has(k)) continue;
				out.set(k, ts);
			}

			if (out.size >= want.size) break;
		}

		if (out.size >= want.size) break;
	}

	return out;
}

/** The same two maps as from the git history, per store shelf, out of an earlier index.json. */
function datesFromIndex(items) {
	// Not row.store: that is the web address, which a dozen Barnet shops share.
	const shelfOf = (x) => `${x.storeLabel}\0${x.store}\0${x.category}\0${x.categoryLabel}`;
	const byShelf = new Map();
	for (const row of items) {
		const shelf = shelfOf(row);
		if (!byShelf.has(shelf)) byShelf.set(shelf, []);
		byShelf.get(shelf).push(row);
	}
	return (shelf, storeId) => {
		const firstSeen = new Map();
		const lastLive = new Map();
		for (const row of byShelf.get(shelfOf(shelf)) ?? []) {
			for (const k of keyCandidatesForItem({ sku: row.rawSku ?? row.sku, url: row.url }, storeId, splits)) {
				if (row.firstSeenAt && !(firstSeen.get(k) <= row.firstSeenAt)) firstSeen.set(k, row.firstSeenAt);
				if (row.updatedAt && !(lastLive.get(k) >= row.updatedAt)) lastLive.set(k, row.updatedAt);
			}
		}
		return { firstSeen, lastLive };
	};
}

function main() {
	const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
	const repoRoot = path.resolve(arg("--root") ?? path.join(__dirname, ".."));
	const fromFile = arg("--from");
	const newFile = arg("--new");
	const nowFile = arg("--first-seen-now");
	const isNew = new Set();
	if (nowFile !== null) for (const { relPath, sku } of JSON.parse(fs.readFileSync(nowFile, "utf8")).listings) isNew.add(`${relPath}\0${sku}`);
	if (newFile !== null && fromFile === null) throw new Error("--new needs --from");
	const dbDir = path.join(repoRoot, "data", "db");
	const outDir = path.join(repoRoot, "viz", "data");
	const outFile = path.join(outDir, "index.json");

	ensureDir(outDir);

	const nowIso = new Date().toISOString();
	const commitsManifest = fromFile === null ? readDbCommitsOrNull(repoRoot) : null;
	splits = loadCollisionSplits(path.join(repoRoot, "data"));
	const rekeyedBySplit = new Map([...splits.splitKeys].map((k) => [k, 0]));

	const datesOf = fromFile === null ? null : datesFromIndex(JSON.parse(fs.readFileSync(fromFile, "utf8")).items);
	const newSkus = new Set();

	const items = [];
	let liveCount = 0;

	for (const file of listJsonFiles(dbDir)) {
		const obj = readJson(file);
		if (!obj) continue;

		const store = String(obj.store || "");
		const storeLabel = String(obj.storeLabel || store || "");
		const category = String(obj.category || "");
		const categoryLabel = String(obj.categoryLabel || "");
		const fileUpdatedAt = String(obj.updatedAt || "");

		const dbFile = path.relative(repoRoot, file).replace(/\\/g, "/");
		const storeId = storeIdFromDbPath(file);
		const arr = Array.isArray(obj.items) ? obj.items : [];

		// Keys we want to resolve for this file (union of candidate keys for all rows)
		const wantKeys = [];
		const wantRemovedKeys = [];
		for (const it of arr) {
			if (!it) continue;
			const ks = keyCandidatesForItem(it, storeId, splits);
			for (const k of ks) {
				wantKeys.push(k);
				if (Boolean(it.removed)) wantRemovedKeys.push(k);
			}
		}

		const commitsArr = commitsManifest?.files?.[dbFile] || null;

		const dates = datesOf === null ? null : datesOf({ storeLabel, store, category, categoryLabel }, storeId);
		const firstSeenByKey = dates !== null ? dates.firstSeen : computeFirstSeenForDbFile({
			relDbFile: dbFile,
			storeId,
			wantKeys,
			commitsArr,
		});

		const lastLiveByKey = dates !== null ? dates.lastLive : computeLastLiveForDbFile({
			relDbFile: dbFile,
			storeId,
			wantKeys: wantRemovedKeys,
			commitsArr,
		});

		for (const it of arr) {
			if (!it) continue;

			const removed = Boolean(it.removed);
			if (!removed) liveCount++;

			const rawSku = String(it.sku || "").trim();
			const sku = splits.resolve(storeId, rawSku, it.url);
			if (sku !== rawSku) rekeyedBySplit.set(sku, rekeyedBySplit.get(sku) + 1);
			const name = String(it.name || "").trim();
			const price = String(it.price || "").trim();
			const url = String(it.url || "").trim();
			const { pageRead, ...facts } = pickFacts(it);
			const img = String(it.img || it.image || it.thumb || "").trim();

			const keys = keyCandidatesForItem(it, storeId, splits);

			const firstSeenAtFound = isNew.has(`${dbFile}\0${sku}`) ? "" : minIsoFromMapForKeys(firstSeenByKey, keys);
			const lastLiveAt = maxIsoFromMapForKeys(lastLiveByKey, keys);

			// CRITICAL FIX:
			// - removed rows never get "now" for firstSeenAt
			// - live rows can fall back to now if genuinely unseen
			const firstSeenAt = removed ? firstSeenAtFound : (firstSeenAtFound || nowIso);

			if (!removed && firstSeenAtFound === "") newSkus.add(sku);

			// removed rows must not inherit file-level updatedAt
			const updatedAt = removed ? (lastLiveAt || "") : fileUpdatedAt;

			items.push({
				sku,
				...(sku !== rawSku ? { rawSku } : {}),
				name,
				price,
				url,
				img,
				...facts,
				removed,
				store,
				storeLabel,
				category,
				categoryLabel,
				updatedAt,
				firstSeenAt, // "" if removed+unknown
			});
		}
	}

	items.sort((a, b) => {
		const ak = `${a.sku}|${a.storeLabel}|${a.removed ? 1 : 0}|${a.name}|${a.url}`;
		const bk = `${b.sku}|${b.storeLabel}|${b.removed ? 1 : 0}|${b.name}|${b.url}`;
		return ak.localeCompare(bk);
	});

	const outObj = {
		generatedAt: nowIso,
		includesRemoved: true,
		count: items.length,
		countLive: liveCount,
		items,
	};

	fs.writeFileSync(outFile, JSON.stringify(outObj) + "\n", "utf8");
	process.stdout.write(`Wrote ${path.relative(repoRoot, outFile)} (${items.length} rows)\n`);
	if (newFile !== null) fs.writeFileSync(newFile, JSON.stringify([...newSkus]));
	let rekeyed = 0;
	for (const [key, n] of rekeyedBySplit) {
		rekeyed += n;
		if (n === 0) {
			process.stdout.write(
				`WARN: sku_collisions: split ${key} matched no listing (store renamed its url? run tools/validate_sku_collisions.js)\n`,
			);
		}
	}
	process.stdout.write(`re-keyed ${rekeyed} collision listings\n`);
}

module.exports = { main };

if (require.main === module) {
	main();
}