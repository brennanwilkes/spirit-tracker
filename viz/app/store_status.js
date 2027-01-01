// viz/app/store_status.js
//
// Stores and shelves the tracker has not read for 48 hours (data/store_status.json, tools/build_store_status.mjs).
// Their listings stand still, so they get a "!". A "?" is a store we can read but that may not have what it lists.
// Prices still count as usual (owner, 2027-01-01).
import { fetchJson } from "./api.js";
import { esc } from "./dom.js";
import { normalizeStoreId } from "./stores.js";
import { storeIdFromDbFile } from "./rarity.js";

let STATUS = null;

// A page must work without its marks, so a failed load is logged and leaves them out.
export function loadStoreStatus() {
	if (STATUS === null) {
		STATUS = fetchJson("./data/store_status.json").then((status) => {
			// An installed app can still hold the copy of an older deploy.
			if (status.untracked === undefined) throw new Error("store_status.json has no untracked");
			return status;
		}).catch((err) => {
			console.error("store status did not load", err);
			STATUS = null;
			return { stores: {}, shelves: {}, gaps: {}, untracked: [], doubts: {} };
		});
	}
	return STATUS;
}

export const shortDay = (iso) => new Date(iso).toLocaleDateString("en-CA", { month: "short", day: "numeric" });
const unreadText = (since) => `Not updated since ${shortDay(since)}`;

// The empty title keeps the browser from showing the title of the link around the mark.
function markHtml(mark, look, text) {
	return `<span class="storeMark${look}" role="img" aria-label="${esc(text)}" title="">${mark}</span>`;
}

export const storeMarkHtml = (since) => markHtml("!", "", unreadText(since));

const UNTRACKED = "Not currently tracked";
const DOUBT = "Stock not confirmed";

/** "?" for a store that may not have what it lists, else "". */
export function doubtMarkHtml(status, storeId) {
	if (status.doubts[storeId] === undefined) return "";
	return markHtml("?", " storeMarkDoubt", DOUBT);
}

/** What a store is marked with and why, or null. "!" wins: it is the more urgent one. */
export function storeNote(status, storeId) {
	if (status.untracked.includes(storeId)) return { mark: "!", text: UNTRACKED };
	const s = status.stores[storeId];
	if (s !== undefined && s.marked) return { mark: "!", text: unreadText(s.since) };
	return status.doubts[storeId] === undefined ? null : { mark: "?", text: DOUBT };
}

/** The mark beside a store's name, "" when the store is fine. */
export function storeMark(status, storeId) {
	const note = storeNote(status, storeId);
	if (note === null) return "";
	return markHtml(note.mark, note.mark === "?" ? " storeMarkDoubt" : "", note.text);
}

export function doubtText(status, storeId) {
	const d = status.doubts[storeId];
	if (d === undefined) return null;
	if (d.kind === "still") return "Listings may be out of date";
	if (d.kind === "unconfirmed") return `Alberta wholesale records can only confirm ${d.rareConfirmed} of ${d.rareChecked} rare bottles`;
	throw new Error(`unknown doubt "${d.kind}"`);
}

/** When an index.json row's shelf was last read, or null when it is up to date. */
export function rowFrozenSince(status, row) {
	if (row.removed) return null;
	const since = status.shelves[`${normalizeStoreId(row.storeLabel)}|${row.category}`];
	return since === undefined ? null : since;
}

export function storeBannerText(status, storeId) {
	if (status.untracked.includes(storeId)) return UNTRACKED;
	const s = status.stores[storeId];
	if (s === undefined) return null;
	if (s.frozen === s.live) return unreadText(s.since);
	const pct = (100 * s.frozen) / s.live;
	const share = pct < 1 ? "Under 1%" : `${Math.min(99, Math.round(pct))}%`;
	return `${share} of listings not updated since ${shortDay(s.since)}`;
}

/**
 * Store id -> the days (YYYY-MM-DD) on which the store's line is only a guess. `stores` = a product's history by db file, before
 * the files of one store are merged. A day counts when every file that has the bottle in stock was unread.
 */
export function unreadDays(stores, gaps, days) {
	const byStore = new Map();
	for (const [dbFile, entry] of Object.entries(stores)) {
		const id = storeIdFromDbFile(dbFile);
		if (!byStore.has(id)) byStore.set(id, []);
		byStore.get(id).push({
			events: [...entry.events].sort((a, b) => a.ts.localeCompare(b.ts)),
			spans: gaps[dbFile.slice(dbFile.lastIndexOf("/") + 1)] ?? [],
		});
	}
	const out = new Map();
	for (const [id, files] of byStore) {
		if (files.every((f) => f.spans.length === 0)) continue;
		const set = new Set();
		for (const day of days) {
			let inStock = 0;
			let unread = 0;
			for (const f of files) {
				const last = f.events.filter((e) => e.ts.slice(0, 10) <= day).pop();
				if (last === undefined || !("p" in last)) continue;
				inStock++;
				// Both ends of a gap were read.
				if (f.spans.some(([from, to]) => day > from.slice(0, 10) && (to === null || day < to.slice(0, 10)))) unread++;
			}
			if (inStock > 0 && inStock === unread) set.add(day);
		}
		if (set.size > 0) out.set(id, set);
	}
	return out;
}
