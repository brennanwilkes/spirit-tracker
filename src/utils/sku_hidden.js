"use strict";

// Parallel sibling of viz/app/hidden.js (ESM). Keep both in sync manually.
// Loads data/sku_hidden.json — curated listings and whole products to suppress
// from derived feeds (recent, common listings, email packs).

const fs = require("fs");
const path = require("path");
const { normalizeImplicitSkuKey, buildGroupsAndCanonicalMap } = require("./sku_canonical");

const ANY_STORE = "*";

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
	return Boolean(k && (set.has(k) || set.has(listingKey(ANY_STORE, sku))));
}

// "hidden" hides one store's listing. "products" hides a whole product: every sku linked to it, at every
// store, worked out at load time so a new link or store is covered at once. groupOf(sku) returns the linked skus.
// "products" is missing from files older than 2027-01-01, which the email pack can replay and a browser can hold in cache.
function buildHiddenSet(obj, groupOf) {
	if (!Array.isArray(obj?.hidden)) throw new Error('sku_hidden.json: "hidden" is not an array');
	const set = new Set();
	for (const e of obj.hidden) {
		const k = listingKey(e?.storeId, e?.sku);
		if (k) set.add(k);
	}
	if (obj.products !== undefined) {
		for (const p of obj.products) {
			for (const sku of groupOf(p.sku)) set.add(listingKey(ANY_STORE, sku));
		}
	}
	return set;
}

function skuGroups(links) {
	const { canonBySku, groupsByCanon } = buildGroupsAndCanonicalMap(links);
	return (sku) => {
		const s = normalizeImplicitSkuKey(sku);
		const canon = canonBySku.get(s);
		return canon === undefined ? [s] : groupsByCanon.get(canon);
	};
}

function loadHiddenSet(dataDir) {
	const dir = dataDir || path.join(process.cwd(), "data");
	const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
	return buildHiddenSet(read("sku_hidden.json"), skuGroups([...read("sku_links.json").links, ...read("sku_links_auto.json").links]));
}

module.exports = { loadHiddenSet, buildHiddenSet, skuGroups, isHiddenListing, listingKey };
