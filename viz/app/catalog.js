import { normImg } from "./dom.js";
import { parsePriceToNumber, keySkuForRow } from "./sku.js";
import { resolveItemSpiritTypes } from "./spirit_types.js";
import { normalizeStoreId } from "./stores.js";
import { isHiddenListing } from "./hidden.js";
import { buildSearchText, storeNames, urlPath } from "./search_text.js";

// Display priority for name/photo selection across the site.
// Photo bumps a store up one tier (floored at 0) — so a BCL record with a photo
// can beat a Strath record without one, but not a Strath record with a photo.
const STORE_DISPLAY_TIER = Object.freeze({
	strath: 0,
	bcl: 1,
	kwm: 2,
	craftcellars: 3,
	vintage: 4,
	vessel: 5,
});

function storeDisplayTier(storeLabel) {
	return STORE_DISPLAY_TIER[normalizeStoreId(storeLabel)] ?? 7;
}

// A group can hold a combo listing linked to its allocated bottle (policy "Bundles"), and its
// longer name would otherwise win. A bare "&" is too often a brand ("Berry Bros & Rudd", "Old &
// Rare"), so it counts only right after an age ("5YR& Ledaig", "40 Year Old 2016 & Highland Park").
const BUNDLE_NAME_RE = /\b(duo|trio|bundle|combo)\b|\s\+\s|\d\s*(yrs?|yo|years?)(\s+old)?(\s+\d{4})?\s*&/i;

/**
 * Pick the best name and image for a canonical SKU group.
 *
 * Sort key per row: (nameRank, displayTier, hasPhoto, -nameLength)
 *   - nameRank: a single-bottle name, then a bundle name, then a name with no letters (a bare sku)
 *   - displayTier: photo bumps up one tier (max(0, tier-1))
 *   - hasPhoto: rows with a photo sort first (same-tier tiebreaker)
 *   - nameLength: longer names preferred (final tiebreaker)
 *
 * Name: first row in sorted order.
 * Image: first row in sorted order with a non-empty image.
 */
export function selectBestDisplayInfo(rows) {
	const scored = [];
	for (const r of rows) {
		const name = String(r?.name || "");
		const img = normImg(r?.img || r?.image || r?.thumb || "");
		const storeLabel = String(r?.storeLabel || r?.store || "");
		if (!name && !img) continue;
		const tier = storeDisplayTier(storeLabel);
		const hasPhoto = !!img;
		const displayTier = hasPhoto ? Math.max(0, tier - 1) : tier;
		const nameRank = !/\p{L}/u.test(name) ? 2 : BUNDLE_NAME_RE.test(name) ? 1 : 0;
		scored.push({ name, img, nameRank, displayTier, hasPhoto, nameLen: name.length });
	}

	scored.sort((a, b) => {
		if (a.nameRank !== b.nameRank) return a.nameRank - b.nameRank;
		if (a.displayTier !== b.displayTier) return a.displayTier - b.displayTier;
		if (a.hasPhoto !== b.hasPhoto) return a.hasPhoto ? -1 : 1;
		return b.nameLen - a.nameLen;
	});

	return {
		bestName: scored.find((s) => s.name)?.name || "",
		bestImg: scored.find((s) => s.img)?.img || "",
	};
}

// Build one row per *canonical* SKU (after applying sku map) + combined searchable text
export function aggregateBySku(listings, canonicalizeSkuFn, hiddenSet) {
	const canon = typeof canonicalizeSkuFn === "function" ? canonicalizeSkuFn : (x) => x;

	const bySku = new Map();

	for (const r of listings) {
		const rawSku = keySkuForRow(r);

		if (hiddenSet && hiddenSet.size > 0) {
			const sid = normalizeStoreId(r?.storeLabel || r?.store || "");
			if (isHiddenListing(hiddenSet, sid, rawSku)) continue;
		}

		const sku = canon(rawSku);

		const name = String(r?.name || "");
		const url = String(r?.url || "");
		const storeLabel = String(r?.storeLabel || r?.store || "");
		const removed = Boolean(r?.removed);

		const img = normImg(r?.img || r?.image || r?.thumb || "");

		const pNum = parsePriceToNumber(r?.price);
		const pStr = String(r?.price || "");

		let agg = bySku.get(sku);
		if (!agg) {
			agg = {
				sku, // canonical sku
				name: "",
				img: "",
				cheapestPriceStr: pStr || "",
				cheapestPriceNum: pNum,
				cheapestStoreLabel: storeLabel || "",
				listingPrices: [], // LIVE rows only, for the linker's group median
				stores: new Set(), // LIVE stores only
				storesEver: new Set(), // live + removed presence (history)
				sampleUrl: url || "",
				spiritTypes: new Set(), // normalized spirit type ids from all rows
				_searchParts: [],
				searchText: "",
				searchStores: new Set(), // see search_text.js::findItems
				_rows: [],
			};
			bySku.set(sku, agg);
		}

		// Collect spirit types from this row's category + URL (null = unclassifiable, skip)
		const sts = resolveItemSpiritTypes(r?.category || "", r?.url || "", r?.name || "");
		if (sts) for (const st of sts) agg.spiritTypes.add(st);

		if (storeLabel) {
			agg.storesEver.add(storeLabel);
			if (!removed) agg.stores.add(storeLabel);
		}
		if (!agg.sampleUrl && url) agg.sampleUrl = url;

		agg._rows.push({ name, img, storeLabel });

		// cheapest across LIVE rows only (so removed history doesn't "win")
		if (!removed && pNum !== null && pNum > 0) agg.listingPrices.push(pNum);
		if (!removed && pNum !== null) {
			if (agg.cheapestPriceNum === null || pNum < agg.cheapestPriceNum) {
				agg.cheapestPriceNum = pNum;
				agg.cheapestPriceStr = pStr || "";
				agg.cheapestStoreLabel = storeLabel || agg.cheapestStoreLabel;
			}
		}

		// search parts: include canonical + raw sku so searching either works
		agg._searchParts.push(sku);
		if (rawSku && rawSku !== sku) agg._searchParts.push(rawSku);
		if (name) agg._searchParts.push(name);
		if (url) agg._searchParts.push(urlPath(url));
		for (const x of storeNames(storeLabel, url)) agg.searchStores.add(x);
		if (removed) agg._searchParts.push("removed");
	}

	const out = [...bySku.values()];

	for (const it of out) {
		const { bestName, bestImg } = selectBestDisplayInfo(it._rows);
		it.name = bestName;
		it.img = bestImg;
		delete it._rows;

		it.searchStores = [...it.searchStores];
		it.storeCount = it.stores.size;
		it.storeCountEver = it.storesEver.size;
		it.removedEverywhere = it.storeCount === 0;

		it._searchParts.push(it.sku);
		it._searchParts.push(it.name || "");
		let parts = it._searchParts;
		delete it._searchParts;
		// Worked out on first read: it is the slowest part of a group, and only a typed search needs it.
		let text = null;
		Object.defineProperty(it, "searchText", {
			enumerable: true,
			configurable: true,
			get: () => {
				if (text === null) {
					text = buildSearchText(parts.join(" | "));
					parts = null;
				}
				return text;
			},
			set: (v) => (text = v),
		});
	}

	return sortByNameThenSku(out);
}

const collator = new Intl.Collator(); // same order as localeCompare, several times faster

/** In place, like Array.sort. */
export function sortByNameThenSku(items) {
	const keyed = items.map((it) => ({ it, key: String(it.name) + it.sku }));
	keyed.sort((a, b) => collator.compare(a.key, b.key));
	for (let i = 0; i < keyed.length; i++) items[i] = keyed[i].it;
	return items;
}

/**
 * Lets the browser handle a tap or a paint once the work since the last pause has held the thread for `ms`.
 * Use one per job: `const pause = pacer(); for (...) { ...; await pause(); }`.
 */
export function pacer(ms = 10) {
	let since = performance.now();
	return async () => {
		if (performance.now() - since < ms) return;
		// Not setTimeout: nested timers wait at least 4 ms each, a third of the build time.
		await new Promise((r) => {
			const { port1, port2 } = new MessageChannel();
			port1.onmessage = () => {
				port1.close();
				r();
			};
			port2.postMessage(0);
		});
		since = performance.now();
	};
}

/** Runs fn on every item without holding the thread. */
export async function forEachPaced(items, fn) {
	const pause = pacer();
	for (const it of items) {
		fn(it);
		await pause();
	}
}
