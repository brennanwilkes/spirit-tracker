import { fetchJson } from "./api.js";
import { addRows, fetchFreshRows } from "./fresh.js";
import { loadSkuRules } from "./mapping.js";
import { showListingsFailed } from "./components/status.js";

let INDEX = null;
let RECENT = null;
let RARITY = null;

// These hold promises, so a page opened while a file is still loading does not fetch and parse it again.
export function loadIndex() {
	if (INDEX === null) {
		INDEX = Promise.all([fetchJson("./data/index.json"), fetchFreshRows()]).then(([index, rows]) => {
			addRows(index, rows);
			return index;
		});
		INDEX.catch(() => {
			INDEX = null;
			showListingsFailed();
		});
	}
	return INDEX;
}

export function loadRecent() {
	if (RECENT === null) RECENT = fetchJson("./data/recent.json").catch(() => ({ count: 0, items: [] }));
	return RECENT;
}

// Precomputed rarity snapshot (viz/data/rarity.json, built by tools/build_viz_rarity.mjs).
// byCanon is keyed by canonical SKU, so callers must canonicalize their input first.
export function loadRarity() {
	if (RARITY === null) {
		RARITY = fetchJson("./data/rarity.json").catch(() => ({ count: 0, thresholds: { stapleMax: 0, rareMin: 1 }, byCanon: {} }));
	}
	return RARITY;
}

// persist search box value across navigation
const Q_LS_KEY = "stviz:v1:search:q";

export function loadSavedQuery() {
	try {
		return localStorage.getItem(Q_LS_KEY) || "";
	} catch {
		return "";
	}
}

export function saveQuery(v) {
	try {
		localStorage.setItem(Q_LS_KEY, String(v ?? ""));
	} catch {}
}
