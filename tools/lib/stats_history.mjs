/**
 * Loads every bottle's daily price at every store, for #/stats (docs/stats-rework-plan.md §4 has the reason for each rule).
 *
 * Returns { items, day0, days, dates, firstDay }: one item per canonical SKU, with item.st = Map(storeId -> Float32Array of
 * end-of-day prices, 0 = not in stock) over `days` Pacific days from DAY_ZERO. item.raw is the same before changes of two days
 * or less are smoothed out; only the sale finder wants it, since some storewide sales last a day. item.brief = Map(storeId -> Set of
 * days) the bottle came and sold out between two midnights, which neither array shows; the sell-out curves count them.
 * frozen: storeId -> Set of days the store could not be read, so its shelf stood still in our data.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { resolveItemSpiritTypes } from "../../viz/app/spirit_types.js";
import { storeById, normalizeStoreId } from "../../viz/app/stores.js";

const require = createRequire(import.meta.url);
const { loadSkuMap } = require("../../src/utils/sku_map");
const { loadHiddenSet, isHiddenListing } = require("../../src/utils/sku_hidden");
const { fold, classify } = require("../../src/utils/stats_classify");

export const DAY_ZERO = "2026-01-20"; // first day of usable price history
const DAY = 864e5;
const PACIFIC = 8 * 36e5;
const MAX_AGE_MS = 48 * 36e5;
const GLITCH = 40; // more bottles than this gone the day they came, at one store, is a catalogue blinking (137 at BSW on one day); a real drop is 10 to 15

/**
 * Times WE changed the price we record at a store, as opposed to the store repricing. Earlier prices are restated on today's
 * basis, so none of these reads as a market move or a sale. Add a row whenever `gstIncluded` or an adapter's price field changes.
 *
 * RESTATE: every price recorded in [from, until) is multiplied by `factor`.
 * STEP: only bottles that moved by one of `ratios` in the run at `from`..`until` are restated, by that ratio.
 */
const RELEASED = "2026-12-23T00:43:00Z"; // af77c7978a reached the data branch; each store switched on its next scrape
export const RESTATE = [
	{ store: "maltsandgrains", from: null, until: RELEASED, factor: 1 / 1.05 },
	{ store: "whiskydrop", from: null, until: RELEASED, factor: 1 / 1.05 },
	{ store: "mixtale", from: null, until: RELEASED, factor: 1 / 1.05 },
	{ store: "devine", from: null, until: RELEASED, factor: 1 / 1.05 },
	// found tax-in on 2027-01-01; both are read by the big runs only, first one on the new basis 2027-01-02 07:25Z
	{ store: "bin104", from: null, until: "2027-01-02T07:00:00Z", factor: 1 / 1.05 },
	{ store: "crestwood", from: null, until: "2027-01-02T07:00:00Z", factor: 1 / 1.05 },
	// pre-tax while it was being onboarded, tax-in from its launch run
	{ store: "silversprings", from: "2026-12-20T01:30:00Z", until: RELEASED, factor: 1 / 1.05 },
	// the new scraper (7d615164a5) read tax-in prices for four days
	{ store: "sierrasprings", from: "2026-02-10T00:45:00Z", until: "2026-02-14T21:00:00Z", factor: 1 / 1.05 },
];
export const STEP = [
	// 6eb67ce4ef: the Whisky Folk (member) price replaced the shelf price wherever a bottle has one
	{ store: "strath", from: "2026-02-23T20:14:00Z", until: "2026-02-23T21:00:00Z", ratios: [0.95, 0.9] },
	// its old Barnet feed gave about 100 bottles tax-in and the rest pre-tax; the launch scraper made them all tax-in
	{ store: "silversprings", from: "2026-12-20T01:30:00Z", until: "2026-12-20T04:00:00Z", ratios: [1 / 1.05] },
];

/** Stores that blocked the scraper before data/db_scrape_gaps.json began (2026-12-29): last clean scan, next one. From the commit history of data/db. */
const OLD_GAPS = {
	colordevino: [["2026-06-26", "2026-08-21"], ["2026-09-09", "2026-10-05"], ["2026-10-26", "2026-12-18"]],
	elbowliquor: [["2026-08-26", "2026-10-06"], ["2026-10-25", "2026-12-18"]],
	gull: [["2026-09-09", "2026-10-06"], ["2026-10-25", "2026-12-18"]],
	highlander: [["2026-07-05", "2026-07-09"], ["2026-08-20", "2026-08-23"], ["2026-08-24", "2026-08-31"], ["2026-09-25", "2026-10-05"], ["2026-10-28", "2026-12-18"]],
	rmwsb: [["2026-08-11", "2026-08-24"], ["2026-11-18", "2026-12-20"]],
};

/** gaps: store -> [[from, to]], both ends good days. */
export function frozenDays(gaps, dayOf) {
	const out = {};
	for (const [store, spans] of Object.entries(gaps)) {
		const set = (out[store] ??= new Set());
		for (const [from, to] of spans) for (let d = dayOf(from) + 1; d < dayOf(to); d++) set.add(d);
	}
	return out;
}

export function median(a) {
	if (a.length === 0) throw new Error("median of nothing");
	const s = [...a].sort((x, y) => x - y);
	const m = s.length >> 1;
	return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

const cents = (p) => Math.round(p * 100) / 100;

export function parseEvents(events, store) {
	const out = events
		.map((e) => {
			const t = Date.parse(e.ts);
			if (Number.isNaN(t)) throw new Error(`${store}: bad event time ${JSON.stringify(e.ts)}`);
			const p = e.p ? Number(String(e.p).replace(/[^0-9.]/g, "")) : 0;
			if (Number.isNaN(p)) throw new Error(`${store}: bad price ${JSON.stringify(e.p)}`);
			return [t, p];
		})
		.sort((a, b) => a[0] - b[0]);
	for (const c of RESTATE) {
		if (c.store !== store) continue;
		const from = c.from === null ? -Infinity : Date.parse(c.from);
		for (const e of out) if (e[0] >= from && e[0] < Date.parse(c.until)) e[1] = cents(e[1] * c.factor);
	}
	for (const c of STEP) {
		if (c.store !== store) continue;
		const i = out.findIndex((e, k) => k > 0 && e[0] >= Date.parse(c.from) && e[0] < Date.parse(c.until) && e[1] > 0 && out[k - 1][1] > 0);
		if (i < 0) continue;
		const ratio = c.ratios.find((r) => Math.abs(out[i][1] / out[i - 1][1] / r - 1) < 0.005);
		if (ratio !== undefined) for (let k = 0; k < i; k++) out[k][1] = cents(out[k][1] * ratio);
	}
	return out;
}

/** A change that reverts within two days is a flip-flop (site-wide 48 h rule). */
export function healBlips(a) {
	for (let i = 1; i < a.length; i++) {
		if (a[i] === a[i - 1] || !(a[i - 1] > 0)) continue;
		for (let w = 1; w <= 2 && i + w < a.length; w++) {
			if (a[i + w] !== a[i - 1]) continue;
			a.fill(a[i - 1], i, i + w);
			break;
		}
	}
}

/** Gin, rum or whisky by majority of the group's listings that name exactly one type. */
function kindOf(rows) {
	const votes = { whisky: 0, gin: 0, rum: 0 };
	for (const r of rows) {
		const types = resolveItemSpiritTypes(r.category, r.url, r.name);
		if (Array.isArray(types) && types.length === 1) votes[types[0]]++;
	}
	const [top, n] = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
	return n === 0 ? null : top;
}

export function firstDays(items) {
	const first = {};
	for (const it of items) {
		for (const [s, a] of it.st) {
			const i = a.findIndex((x) => x > 0);
			if (i >= 0 && !(first[s] <= i)) first[s] = i;
		}
	}
	return first;
}

/**
 * Safety net for a basis change nobody listed: half a store's shelf (50+ bottles) moving by one ratio in a day to a level not
 * seen in the 45 days before, and still there 35 days later. Earlier prices are rescaled, so it never reads as a market move.
 * The start of a sale fails the second test and the end of one fails the first.
 */
export function rescaleUnlistedBasisChanges(items, warn) {
	const byStore = new Map();
	const rawOf = new Map();
	for (const it of items) {
		for (const [s, a] of it.st) {
			(byStore.get(s) ?? byStore.set(s, []).get(s)).push(a);
			rawOf.set(a, it.raw.get(s));
		}
	}
	for (const [store, arrays] of byStore) {
		const days = arrays[0].length;
		const first = Math.min(...arrays.map((a) => a.findIndex((x) => x > 0)).filter((i) => i >= 0));
		for (let i = first + 45; i + 35 < days; i++) {
			const moved = arrays.filter((a) => a[i] > 0 && a[i - 1] > 0);
			const changed = moved.filter((a) => a[i] !== a[i - 1]);
			if (changed.length < 50 || changed.length < 0.5 * moved.length) continue;
			const ratio = median(changed.map((a) => a[i] / a[i - 1]));
			if (Math.abs(ratio - 1) < 0.005) continue;
			const same = changed.filter((a) => Math.abs(a[i] / a[i - 1] / ratio - 1) < 0.004);
			if (same.length < 0.5 * moved.length) continue;
			const still = same.filter((a) => a[i + 35] > 0);
			if (still.length < 10 || Math.abs(median(still.map((a) => a[i + 35] / a[i - 1])) / ratio - 1) > 0.01) continue;
			let returning = false;
			for (let k = 2; k <= 45 && !returning; k++) {
				const v = same.filter((a) => a[i - k] > 0).map((a) => a[i] / a[i - k]);
				returning = v.length >= 10 && Math.abs(median(v) - 1) < 0.005;
			}
			if (returning) continue;
			warn(`${store}: ${same.length} of ${moved.length} bottles moved by x${ratio.toFixed(3)} on day ${i} and stayed; treated as a price-basis change. If so, add it to RESTATE.`);
			for (const a of arrays) {
				const raw = rawOf.get(a);
				for (let k = 0; k < i; k++) {
					a[k] *= ratio;
					raw[k] *= ratio;
				}
			}
		}
	}
}

export function loadHistory({ root, now, warn }) {
	const dataDir = path.join(root, "data");
	const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
	const { canonicalSku } = loadSkuMap({ dbDir: path.join(dataDir, "db") });
	const hidden = loadHiddenSet(dataDir);
	const canon = (sku) => {
		const k = canonicalSku(sku);
		if (!k) throw new Error(`no canonical sku for ${JSON.stringify(sku)}`);
		return String(k);
	};

	const rows = new Map();
	for (const it of read("viz/data/index.json").items) {
		const k = canon(String(it.sku));
		if (!rows.has(k)) rows.set(k, []);
		rows.get(k).push(it);
	}

	const skuDir = path.join(root, "viz/data/skus");
	const parsed = [];
	let newest = 0;
	for (const f of fs.readdirSync(skuDir)) {
		if (!f.endsWith(".json")) continue;
		const o = JSON.parse(fs.readFileSync(path.join(skuDir, f), "utf8"));
		const key = canon(o.sku);
		for (const [file, entry] of Object.entries(o.stores)) {
			const store = normalizeStoreId(path.basename(file).split("__")[0]);
			if (storeById(store) === null) throw new Error(`${f}: no store in viz/app/stores.js for ${file}`);
			if (isHiddenListing(hidden, store, o.sku)) continue;
			const events = parseEvents(entry.events, store).filter((e) => e[0] <= now);
			if (events.length === 0) continue;
			newest = Math.max(newest, events[events.length - 1][0]);
			parsed.push([key, store, events]);
		}
	}
	if (now - newest > MAX_AGE_MS) throw new Error(`viz/data/skus is stale: newest event ${new Date(newest).toISOString()}`);

	const day0 = Date.parse(`${DAY_ZERO}T00:00:00Z`) / DAY;
	const days = Math.floor((now - PACIFIC) / DAY) - day0 + 1;
	const groups = new Map();
	const sameDay = [];
	for (const [key, store, events] of parsed) {
		const a = new Float32Array(days);
		let v = 0;
		let j = 0;
		for (let i = 0; i < days; i++) {
			const end = (day0 + i + 1) * DAY + PACIFIC;
			let on = false;
			while (j < events.length && events[j][0] < end) {
				v = events[j++][1];
				if (v > 0) on = true;
			}
			a[i] = v;
			if (on && !(v > 0)) sameDay.push([key, store, i]);
		}
		if (!groups.has(key)) groups.set(key, new Map());
		const st = groups.get(key);
		const seen = st.get(store);
		if (seen === undefined) st.set(store, a);
		else for (let i = 0; i < days; i++) if (a[i] > 0 && (!(seen[i] > 0) || a[i] < seen[i])) seen[i] = a[i];
	}

	const crowd = new Map();
	for (const [, s, i] of sameDay) crowd.set(`${s} ${i}`, (crowd.get(`${s} ${i}`) || 0) + 1);
	const brief = new Map();
	for (const [key, s, i] of sameDay) {
		if (crowd.get(`${s} ${i}`) > GLITCH) continue;
		if (!brief.has(key)) brief.set(key, new Map());
		const by = brief.get(key);
		by.set(s, (by.get(s) || new Set()).add(i));
	}

	const items = [];
	for (const [key, st] of groups) {
		const r = rows.get(key);
		if (r === undefined) continue; // history of a listing that has left the index
		const kind = kindOf(r);
		if (kind === null) continue;
		const raw = new Map([...st].map(([s, a]) => [s, Float32Array.from(a)]));
		for (const a of st.values()) healBlips(a);
		const names = r.map((x) => fold(x.name));
		items.push({ key, kind, names, ...classify(names, kind), st, raw, brief: brief.get(key) || new Map() });
	}
	rescaleUnlistedBasisChanges(items, warn);
	const dates = Array.from({ length: days }, (_, i) => new Date((day0 + i) * DAY).toISOString().slice(0, 10));

	const gaps = structuredClone(OLD_GAPS);
	for (const [s, spans] of Object.entries(read("data/db_scrape_gaps.json"))) {
		if (s.endsWith(".json")) continue; // one category's gaps, for the item chart
		(gaps[normalizeStoreId(s)] ??= []).push(...spans);
	}
	const last = {};
	for (const [f, iso] of Object.entries(read("data/db_last_scraped.json"))) {
		const s = normalizeStoreId(f.split("__")[0]);
		if (last[s] === undefined || iso > last[s]) last[s] = iso;
	}
	for (const [s, iso] of Object.entries(last)) if (now - Date.parse(iso) >= MAX_AGE_MS) (gaps[s] ??= []).push([iso, new Date(now + DAY).toISOString()]);
	const dayOf = (iso) => Math.floor((Date.parse(iso) - (iso.length > 10 ? PACIFIC : 0)) / DAY) - day0;
	return { items, days, dates, firstDay: firstDays(items), canon, frozen: frozenDays(gaps, dayOf) };
}
