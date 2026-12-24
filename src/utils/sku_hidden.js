"use strict";

// Parallel sibling of viz/app/hidden.js (ESM). Keep both in sync manually.
// Loads data/sku_hidden.json — curated (storeId, rawSku) listings to suppress
// from derived feeds (recent, common listings, email packs).

const fs = require("fs");
const path = require("path");

function listingKey(storeId, sku) {
	const s = String(storeId || "").trim();
	// Callers pass a numeric sku either raw ("id:123") or normalized ("000123"); both must match.
	const k = String(sku || "").trim().replace(/^id:(\d+)$/i, (_, d) => d.padStart(6, "0"));
	if (!s || !k) return "";
	return `${s}|${k}`;
}

function isHiddenListing(set, storeId, sku) {
	if (!set || set.size === 0) return false;
	const k = listingKey(storeId, sku);
	return Boolean(k && set.has(k));
}

function loadHiddenSet(dataDir) {
	const file = path.join(dataDir || path.join(process.cwd(), "data"), "sku_hidden.json");
	const obj = JSON.parse(fs.readFileSync(file, "utf8"));
	if (!Array.isArray(obj?.hidden)) throw new Error(`${file}: "hidden" is not an array`);
	const set = new Set();
	for (const e of obj.hidden) {
		const k = listingKey(e?.storeId, e?.sku);
		if (k) set.add(k);
	}
	return set;
}

module.exports = { loadHiddenSet, isHiddenListing, listingKey };
