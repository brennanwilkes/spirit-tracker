// viz/app/listing_rows.js
//
// The visible (not hidden) rows of index.json, grouped once per session. Pages look their rows up here: scanning all 64K
// rows on each visit froze a phone on every item, shortlist and store page.
import { loadIndex } from "./state.js";
import { loadSkuRules } from "./mapping.js";
import { loadHiddenSet, isHiddenListing } from "./hidden.js";
import { normalizeStoreId } from "./stores.js";
import { keySkuForRow } from "./sku.js";
import { pacer } from "./catalog.js";
import { listingsArrived } from "./components/status.js";

let CACHED = null; // { idx, rules, hiddenSet, rows }

/**
 * byCanon: canonical sku -> rows (live and removed); byStore: store id -> rows. Both keep index.json's order.
 * liveStoreLabels: every store label with a live row, hidden rows included.
 */
export async function loadListingRows() {
	const [idx, rules, hiddenSet] = await Promise.all([loadIndex(), loadSkuRules(), loadHiddenSet()]);
	// `rows` is a promise, so a page opened during the build joins it.
	if (CACHED === null || CACHED.idx !== idx || CACHED.rules !== rules || CACHED.hiddenSet !== hiddenSet) {
		CACHED = { idx, rules, hiddenSet, rows: groupRows(idx.items, rules.canonicalSku, hiddenSet) };
	}
	return CACHED.rows;
}

async function groupRows(items, canonicalSku, hiddenSet) {
	const pause = pacer();
	const byCanon = new Map();
	const byStore = new Map();
	const liveStoreLabels = new Set();
	for (let i = 0; i < items.length; i++) {
		if (i % 500 === 0) await pause();
		const r = items[i];
		const label = String(r.storeLabel || r.store || "").trim();
		if (!r.removed && label) liveStoreLabels.add(label);
		const storeId = normalizeStoreId(label);
		const key = keySkuForRow(r);
		if (isHiddenListing(hiddenSet, storeId, key)) continue;

		const canon = canonicalSku(key);
		const group = byCanon.get(canon);
		if (group === undefined) byCanon.set(canon, [r]);
		else group.push(r);
		const shelf = byStore.get(storeId);
		if (shelf === undefined) byStore.set(storeId, [r]);
		else shelf.push(r);
	}
	listingsArrived();
	return { byCanon, byStore, liveStoreLabels };
}
