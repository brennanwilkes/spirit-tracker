"use strict";

const { normalizeCspc, fnv1a32 } = require("./sku");
const { storeIdFromDbPath } = require("../../src/utils/sku_collisions");

// Normalize URL to a stable key: host + path (no scheme/query/hash), no trailing slash
function normalizeUrlForKey(u) {
	const raw = String(u || "").trim();
	if (!raw) return "";
	try {
		const url = new URL(raw);
		const host = String(url.hostname || "").toLowerCase();
		let p = String(url.pathname || "");
		p = p.replace(/\/$/, ""); // strip trailing slash
		return host && p ? `${host}${p}` : "";
	} catch {
		return raw.replace(/\/$/, "");
	}
}

function makeSyntheticSkuFromUrl(url) {
	const k = normalizeUrlForKey(url);
	if (!k) return "";
	return `u:${fnv1a32(k)}`;
}

function looksLikeSyntheticSku(s) {
	return /^u:[0-9a-f]{8}$/i.test(String(s || "").trim());
}

// IMPORTANT: return *all* viable keys for this item so we can match across historical key schemes
// Real keys are collision-resolved so two products sharing one number in one db file (Highlander 111168)
// do not share a first-seen date.
function keyCandidatesForItem(it, storeId, splits) {
	const out = [];
	const real = normalizeCspc(it?.sku);
	if (real) return [splits.resolve(storeId, real, it?.url)];

	const sku = String(it?.sku || "").trim();
	if (looksLikeSyntheticSku(sku)) out.push(sku);
	// id:/upc: skus are as stable as a CSPC. Keying them by url alone made every listing look
	// first-seen "now" when a store renamed its urls (W&B, 2026-10-06), which turned ~1,600
	// old products into fresh auto-link anchors and "new" listings.
	else if (sku) out.push(splits.resolve(storeId, sku, it?.url));

	const urlKey = makeSyntheticSkuFromUrl(it?.url);
	if (urlKey) out.push(urlKey);

	// uniq preserving order
	return Array.from(new Set(out));
}

/** The listings in stock in `after` that `before` does not know, by the same keys that give a listing its first-seen date. This one rule decides
 * both when the fast lane must run the linker (tools/new_listings.js) and when the email pack refuses to send.
 * files: [{ relPath, before, after }], before = null for a new file. -> [{ relPath, sku, name, url }], sku = after collision splits */
function newListings(files, splits) {
	const out = [];
	for (const { relPath, before, after } of files) {
		const storeId = storeIdFromDbPath(relPath);
		const known = new Set();
		if (before !== null) for (const it of before.items) for (const k of keyCandidatesForItem(it, storeId, splits)) known.add(k);
		for (const it of after.items) {
			if (it.removed || keyCandidatesForItem(it, storeId, splits).some((k) => known.has(k))) continue;
			out.push({ relPath, sku: splits.resolve(storeId, it.sku, it.url), name: it.name, url: it.url });
		}
	}
	return out;
}

module.exports = { keyCandidatesForItem, newListings };
