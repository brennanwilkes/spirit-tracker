// viz/app/hidden.js
// Loads data/sku_hidden.json — the curated listings and whole products
// that should be hidden everywhere in the UI and in derived feeds.
import { fetchJson, isLocalWriteMode } from "./api.js";
import { loadSkuRules } from "./mapping.js";
import { normalizeStoreId } from "./stores.js";

const ANY_STORE = "*";

let CACHED = null; // a promise

export function clearHiddenSetCache() {
	CACHED = null;
}

export function listingKey(storeId, sku) {
	const s = String(storeId || "").trim();
	// Callers pass a numeric sku either raw ("id:123") or normalized ("000123"); both must match.
	const k = String(sku || "").trim().replace(/^id:(\d+)$/i, (_, d) => d.padStart(6, "0"));
	if (!s || !k) return "";
	return `${s}|${k}`;
}

export function isHiddenListing(set, storeId, sku) {
	if (!set || set.size === 0) return false;
	const k = listingKey(normalizeStoreId(storeId), sku);
	return Boolean(k && (set.has(k) || set.has(listingKey(ANY_STORE, sku))));
}

// "hidden" hides one store's listing. "products" hides a whole product: every sku linked to it, at every
// store, worked out at load time so a new link or store is covered at once. groupOf(sku) returns the linked skus.
// "products" is missing from files older than 2027-01-01, which the email pack can replay and a browser can hold in cache.
export function buildHiddenSet(obj, groupOf) {
	if (!Array.isArray(obj?.hidden)) throw new Error('sku_hidden.json: "hidden" is not an array');
	const set = new Set();
	for (const e of obj.hidden) {
		const k = listingKey(normalizeStoreId(e?.storeId), e?.sku);
		if (k) set.add(k);
	}
	if (obj.products !== undefined) {
		for (const p of obj.products) {
			for (const sku of groupOf(p.sku)) set.add(listingKey(ANY_STORE, sku));
		}
	}
	return set;
}

async function tryFetchHidden(path) {
	try {
		const j = await fetchJson(path);
		return Array.isArray(j?.hidden) ? j : null;
	} catch {
		return null;
	}
}

async function readFromLocalServer() {
	try {
		const r = await fetch("/__stviz/sku-hidden", { cache: "no-store" });
		if (!r.ok) return null;
		const j = await r.json();
		return Array.isArray(j?.hidden) ? j : null;
	} catch {
		return null;
	}
}

export function loadHiddenSet() {
	if (CACHED === null) CACHED = readHiddenSet();
	return CACHED;
}

async function readHiddenSet() {
	let obj =
		(await tryFetchHidden("./data/sku_hidden.json")) ||
		(await tryFetchHidden("/data/sku_hidden.json"));

	if (obj === null && isLocalWriteMode()) {
		obj = await readFromLocalServer();
	}
	if (obj === null) return new Set();

	const rules = await loadSkuRules();
	return buildHiddenSet(obj, rules.groupForCanonical);
}
