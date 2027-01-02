#!/usr/bin/env node
/**
 * Builds viz/data/stats.json, the one file behind #/stats. Run from the data worktree, after auto_link_classify.mjs:
 *
 *   node tools/build_viz_stats.mjs [--root <dir>] [--now <iso>] [--record]
 *
 * Everything is recomputed from the per-SKU price history on every run, so there is no stored state and a link fix also
 * corrects the past. --record also copies the file to data/stats_history/YYYY-MM.json, unless that month already has one.
 * Rules and the errors they fix: docs/stats-rework-plan.md §4. Tests: tools/check_stats.mjs.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { storeById } from "../viz/app/stores.js";
import { matchesAllTokens } from "../viz/app/sku.js";
import { buildSearchText, searchTokens } from "../viz/app/search_text.js";
import { smwsDistilleryName } from "../viz/app/smws.js";
import { productWords } from "./lib/product_label.mjs";
import { productSeries } from "./lib/product_series.mjs";
import { loadHistory, median, mean } from "./lib/stats_history.mjs";

const require = createRequire(import.meta.url);
const { INDEXES, PRICE_BRANDS, GAP_BRANDS, CAMPBELTOWN, ALLOCATED_HOUSES, CLASSIC_HOUSES, SELL_BOTTLERS } = require("../src/utils/stats_index");
const { SCOTCH_BRANDS } = require("../src/utils/brands");
const { fold, share, bottlerOf } = require("../src/utils/stats_classify");

const LINE_START = "2026-04-13"; // earlier data holds a Tudor sale, a Strath parser change and the arrival of gin
const HOLD_DAYS = 35; // a price move counts once it has lasted this long
const SETTLE_DAYS = 60; // a new store's changes count only after this much tracking
const FOUNDER_DAY = 22; // stores already tracked by then need no settling
const STORE_CAP = 20; // bottles one store can weigh in a week's average
const KINDS = ["whisky", "gin", "rum"];

const round = (v, d) => Number(v.toFixed(d));
const clampTo = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const clamp = (v, m) => Math.max(-m, Math.min(m, v));
const pct = (log) => 100 * (Math.exp(log) - 1);
const geomean = (v) => Math.exp(mean(v.map(Math.log)));

/** Live prices, province split and lasting-move series on every item. */
export function prepare(items, days, regionOf) {
	const last = days - 1;
	for (const it of items) {
		it.live = [...it.st].filter(([, a]) => a[last] > 0).map(([s, a]) => [s, a[last]]);
		it.mid = it.live.length === 0 ? null : median(it.live.map((x) => x[1]));
		it.bc = it.live.filter(([s]) => regionOf(s) === "bc").map((x) => x[1]);
		it.ab = it.live.filter(([s]) => regionOf(s) === "ab").map((x) => x[1]);
		it.lasting = new Map([...it.st].map(([s, a]) => [s, lastingMoves(a)]));
	}
}

/** A move counts once it has lasted HOLD_DAYS, back-dated to the day it began; until then the old price stands. */
export function lastingMoves(raw) {
	const a = Float32Array.from(raw);
	let ref = 0;
	let since = -1;
	for (let i = 0; i < raw.length; i++) {
		const v = raw[i];
		if (!(v > 0)) continue;
		if (ref === 0 || Math.abs(v / ref - 1) < 0.005) {
			ref = v;
			since = -1;
			continue;
		}
		if (since < 0) since = i;
		if (i - since >= HOLD_DAYS) {
			ref = v;
			for (let k = since; k <= i; k++) if (raw[k] > 0) a[k] = raw[k];
			since = -1;
		} else a[i] = ref;
	}
	return a;
}

/** Day indexes the lines are sampled on: weekly from LINE_START, plus today. */
export function samplePoints(dates) {
	const start = dates.indexOf(LINE_START);
	if (start < 0) throw new Error(`history does not reach ${LINE_START}`);
	const out = [];
	for (let i = start; i < dates.length; i += 7) out.push(i);
	if (out[out.length - 1] !== dates.length - 1) out.push(dates.length - 1);
	return out;
}

/**
 * Percent change since the first point. A bottle is only ever compared with its own last price at the same store, so new stores,
 * arrivals and sell-outs move nothing.
 */
export function priceLine(items, points, firstDay) {
	const prev = new Map();
	const out = [0];
	let level = 0;
	points.forEach((day, w) => {
		const moves = new Map();
		for (const it of items) {
			for (const [s, a] of it.lasting) {
				if (firstDay[s] > FOUNDER_DAY && day < firstDay[s] + SETTLE_DAYS) continue;
				if (!(a[day] > 0)) continue;
				const key = `${it.key}|${s}`;
				const before = prev.get(key);
				prev.set(key, a[day]);
				if (before === undefined) continue;
				if (!moves.has(s)) moves.set(s, []);
				moves.get(s).push(clamp(Math.log(a[day] / before), 0.4));
			}
		}
		if (w === 0) return;
		let pairs = 0;
		let weight = 0;
		let sum = 0;
		for (const v of moves.values()) {
			const g = Math.min(v.length, STORE_CAP);
			pairs += v.length;
			weight += g;
			sum += g * mean(v);
		}
		if (pairs >= 3) level += sum / weight;
		out.push(round(pct(level), 2));
	});
	return out;
}

const inBoth = (it) => it.bc.length > 0 && it.ab.length > 0 && it.bc.length + it.ab.length >= 3;

/** BC price over Alberta price in percent, and the share of bottles that agree on the direction. Null under 3 matched bottles. */
export function provinceGap(items, average) {
	const m = items.filter(inBoth).map((it) => Math.log(median(it.bc) / median(it.ab)));
	if (m.length < 3) return null;
	const g = average(m);
	return { gap: round(pct(g), 1), agree: Math.round((100 * m.filter((x) => (g >= 0 ? x > 0 : x < 0)).length) / m.length) };
}

/** Every bottle's middle price in each province, and the typical (geometric mean) one. */
function costRow(items) {
	const m = items.filter(inBoth);
	if (m.length < 3) return null;
	const side = (region) => {
		const prices = m.map((it) => median(it[region])).sort((a, b) => a - b);
		return { mid: round(geomean(prices), 1), prices: prices.map((p) => Math.round(p)) };
	};
	return { bc: side("bc"), ab: side("ab") };
}

/** A brand's regular range: no special editions, and nothing at under 15% of the shops its widest bottle reaches. */
const CORE_REACH = 0.15;
export const coreRange = (items, reach) => {
	const m = items.filter((it) => !it.special);
	const widest = Math.max(...m.map(reach));
	return m.filter((it) => reach(it) >= CORE_REACH * widest);
};

const indieWhisky = (it) => it.indie && !it.smws && !it.odd && it.kind === "whisky" && it.mid >= 50 && it.mid <= 1000;

/** Per store, full-size bottles only: bottles, % against each bottle's middle price, per kind and per index; of them, sold nowhere else. */
function storeLevels(items, indexes) {
	const out = {};
	const at = (s) => (out[s] ??= { type: {} });
	const add = (id, group, min) => {
		const acc = {};
		for (const { items: m } of group) {
			const seen = new Set();
			for (const it of m) {
				for (const [s, p] of it.live) {
					const q = (acc[s] ??= { n: 0, sum: 0, c: 0 });
					if (!seen.has(s)) q.n++;
					seen.add(s);
					if (it.live.length < 3) continue;
					q.sum += clamp(Math.log(p / it.mid), 0.6);
					q.c++;
				}
			}
		}
		for (const [s, q] of Object.entries(acc)) at(s).type[id] = [q.n, q.c >= min ? round(pct(q.sum / q.c), 1) : null];
	};
	const each = (m) => m.map((it) => ({ items: [it] }));
	const official = items.filter((it) => !it.indie);
	add("all", each(official), 5);
	for (const k of KINDS) add(k, each(official.filter((it) => it.kind === k)), 5);
	for (const x of indexes) if (x.byStore && !KINDS.includes(x.id)) add(x.id, x.groups, 3);
	add("ib", each(items.filter(indieWhisky)), 3);
	// exclusives count the whole category: a price group holds widely carried bottles, so none of them can be one
	const category = { all: (it) => !it.indie, ib: indieWhisky };
	for (const k of KINDS) category[k] = (it) => !it.indie && it.kind === k;
	for (const x of indexes) {
		if (!x.byStore || KINDS.includes(x.id)) continue;
		if (x.age) category[x.id] = (it) => !it.indie && it.scotch && !it.caskStrength && it.age >= x.age[0] && it.age <= x.age[1];
		else if (x.id === "nas") category[x.id] = (it) => !it.indie && it.scotch && SCOTCH_BRANDS.has(it.brand) && it.age === null && !it.caskStrength;
		else {
			const listed = new Set(x.items);
			category[x.id] = (it) => listed.has(it);
		}
	}
	const alone = items.filter((it) => it.live.length === 1 && it.st.size === 1);
	for (const [s, v] of Object.entries(out)) {
		const mine = alone.filter((it) => it.live[0][0] === s);
		for (const [id, row] of Object.entries(v.type)) row.push(mine.filter(category[id]).length);
	}
	return out;
}

/** Days a store's catalogue was missing (see plan rule 9): Set of day indexes per store. */
export function outages(items, days, firstDay) {
	const count = {};
	for (const it of items) for (const [s, a] of it.st) for (let i = 0; i < days; i++) if (a[i] > 0) (count[s] ??= new Int32Array(days))[i]++;
	const down = {};
	for (const [s, v] of Object.entries(count)) {
		const b = (down[s] = new Set());
		for (let i = 1; i < days; i++) {
			if (v[i - 1] < 30) continue;
			if (v[i] <= 0.6 * v[i - 1]) {
				const full = v[i - 1];
				let j = i;
				while (j < days && v[j] < 0.8 * full) j++;
				for (let k = i - 1; k <= Math.min(j, days - 1); k++) b.add(k);
				i = j;
			} else if (v[i] >= 1.6 * v[i - 1] && i > firstDay[s] + 14) b.add(i);
		}
	}
	return down;
}

/** Days off the shelf that still count as the same stay: many shops drop a bottle for a few days and relist it. */
export const GAP = 7;

/**
 * Every stay of a bottle on a store's shelf, restocks and same-day sell-outs (item.brief) included: { store, start, days, gone, age }.
 * age = days since it was first seen on that shelf, which is longer than `days` when it was there before the watch began.
 * Stock that was there before the store could be watched (or that came back from an outage) is followed from the first good day: with new
 * arrivals only, a shop that never runs out would never count, and Canadian Club 40s read 11% left with 11 shops holding one.
 * Days a store could not be read say nothing: a bottle there before and after never left, and one gone when the store came back sold, on the last day it was
 * seen as far as we know. Color de Vino's block once kept a Springbank 10 "in stock" for 71 days.
 * settle: days off the shelf before a bottle that has not come back counts as sold. Rarity waits less than the curves do.
 */
export function arrivals(items, days, firstDay, down, frozen, settle = 7) {
	const watchFrom = (s) => Math.max(35, firstDay[s] + 15);
	const settled = days - 1 - settle; // the last days cannot tell a sell-out from a short gap, so the watch ends before them
	const out = [];
	for (const it of items) {
		for (const [s, a] of it.st) {
			const brief = it.brief.get(s);
			const on = (d) => a[d] > 0 || (brief !== undefined && brief.has(d));
			const unread = (d) => frozen[s] !== undefined && frozen[s].has(d);
			let i = 0;
			while (i < days) {
				if (!on(i) || unread(i)) {
					i++;
					continue;
				}
				let end = i;
				let off = 0;
				for (let j = i; j < days && off <= GAP; j++) {
					if (unread(j)) continue;
					if (on(j)) {
						end = j;
						off = 0;
					} else off++;
				}
				const open = off <= settle || down[s].has(end) || down[s].has(end + 1);
				let start = Math.max(i, watchFrom(s));
				while (down[s].has(start) || unread(start)) start++;
				if (start <= end && start < settled) out.push({ store: s, start, days: Math.min(end, settled) - start + 1, gone: !open, age: Math.min(end, settled) - i + 1 });
				i = end + 1;
			}
		}
	}
	return out;
}

/** Kaplan-Meier: % still on the shelf every `step` days up to `n`. Stays that have not ended leave the count when last seen.
 * 0% means every single one sold: while any was still there when last seen, the last one watched cannot take the line to zero. */
export function shelfCurve(stays, n, step = 5) {
	const ends = new Map();
	const gone = new Map();
	for (const x of stays) {
		ends.set(x.days, (ends.get(x.days) || 0) + 1);
		if (x.gone) gone.set(x.days, (gone.get(x.days) || 0) + 1);
	}
	let left = 1;
	let atRisk = stays.length;
	const out = [100];
	const allGone = stays.every((x) => x.gone);
	for (let d = 1; d <= n; d++) {
		const sold = gone.get(d) || 0;
		if (atRisk > 0 && (allGone || sold < atRisk)) left *= 1 - sold / atRisk;
		atRisk -= ends.get(d) || 0;
		if (d % step === 0) out.push(round(100 * left, 1));
	}
	return out;
}

/** One sell-out line. gone: the day the last one sold, only when none was left at the end of the line. */
function sellLine(label, stays, [n, step] = [90, 5]) {
	const left = shelfCurve(stays, n, step);
	return { label, left, n: stays.length, ...(left.at(-1) === 0 ? { gone: Math.max(...stays.map((x) => x.days)) } : {}) };
}

/** Under this a bottler's sell-out curve is noise. */
export const enoughStays = (v) => v.length >= 10 && new Set(v.map((x) => x.store)).size >= 3;

/** Lines per tab: each carries its name on a phone. Bourbon is kept short (owner 2027-01-01), and World has few that really sell out. */
const SELL_LINES = { Campbeltown: 9, Scotch: 9, World: 5, "Allocated bourbon": 9, "Classic bourbon": 6 };
const SELL_SPAN = { Campbeltown: [30, 1] }; // [days, step]: nearly everything there is gone within a month. The page's axis follows from it
const SELL_FLOOR = 75; // dollars: a cheap everyday bottle slipping off a shelf is not news
const SERIES_ONLY = new Set(["Scotch", "World"]); // a single release there is mostly a one-off; in the other tabs the regular bottles are what sells out
const SERIES_EDITIONS = 3;
const QUICK = 90; // days
const WAVE_GAP = 21; // days between arrivals that make them separate deliveries
const MIN_RATE = 0.4; // of a single bottle's arrivals that sell out; lower lets in Woodford Reserve and other staples
const USUAL = [0.8, 4]; // the market's usual outcome (a fifth of arrivals gone), mixed into every rate so that three lucky sales cannot top a tab

const typicalPrice = (group) => median(group.flatMap((it) => [...it.st.values()].filter((a) => a.some((x) => x > 0)).map((a) => a[a.findLastIndex((x) => x > 0)])));

/** By who made it, or null for a bourbon from neither list, which has no tab (owner 2027-01-01). */
export const tabOf = ({ items }) => {
	const names = items.flatMap((it) => it.names);
	const [it] = items;
	if (share(names, CAMPBELTOWN) >= 0.5) return "Campbeltown";
	if (it.scotchBlend || SCOTCH_BRANDS.has(it.brand)) return "Scotch";
	if (share(names, ALLOCATED_HOUSES) >= 0.5) return "Allocated bourbon";
	if (share(names, CLASSIC_HOUSES) >= 0.5) return "Classic bourbon";
	return it.american ? null : "World";
};

/**
 * Per tab, the products that sell out most and fastest. No bottle is picked by hand, so the lines change with the market (owner 2027-01-01).
 * A product needs 3+ arrivals gone within QUICK days, at 2+ stores, from 2+ deliveries. Scotch and World take only series of 3+ editions
 * (lib/product_series.mjs); elsewhere a bottle of its own counts too, when MIN_RATE of its arrivals sell out.
 * Ranked by that rate times the log of how often it happened: speed alone picks lucky one-offs, counts alone pick staples.
 */
export function sellOut(items, ctx) {
	const stays = (m) => arrivals(m, ctx.days, ctx.firstDay, ctx.down, ctx.frozen);
	const shelf = items.filter((it) => it.kind === "whisky" && !it.indie && !it.odd && !it.flavoured);
	const others = stays(shelf);
	const tabs = Object.fromEntries(Object.keys(SELL_LINES).map((tab) => [tab, []]));
	for (const p of productSeries(shelf)) {
		const tab = tabOf(p);
		if (tab === null) continue;
		const v = stays(p.items);
		const sold = v.filter((x) => x.gone && x.days <= QUICK);
		if (sold.length < 3 || new Set(sold.map((x) => x.store)).size < 2 || typicalPrice(p.items) < SELL_FLOOR) continue;
		let waves = 0;
		let last = -Infinity;
		for (const start of v.map((x) => x.start).sort((a, b) => a - b)) {
			if (start - last < WAVE_GAP) continue;
			waves++;
			last = start;
		}
		if (waves < 2) continue;
		const rate = (sold.length + USUAL[0]) / (v.length + USUAL[1]);
		if (p.editions < SERIES_EDITIONS && (SERIES_ONLY.has(tab) || rate < MIN_RATE)) continue;
		tabs[tab].push({ ...sellLine(p.label, v, SELL_SPAN[tab]), sold: sold.length, editions: p.editions, score: rate * Math.log2(1 + sold.length) });
	}
	const out = {};
	for (const [tab, rows] of Object.entries(tabs)) {
		rows.sort((a, b) => b.score - a.score);
		const say = (r) => `${r.label} (${r.sold}/${r.n}${r.editions > 1 ? `, ${r.editions} editions` : ""})`;
		console.log(`sell-outs, ${tab}: ${rows.slice(0, SELL_LINES[tab]).map(say).join("; ") || "none"}\n  next: ${rows.slice(SELL_LINES[tab], SELL_LINES[tab] + 8).map(say).join("; ") || "none"}`);
		out[tab] = rows.slice(0, SELL_LINES[tab]).map(({ sold, editions, score, ...line }) => line);
	}
	out.Bottlers = SELL_BOTTLERS.map(({ label, match }) => ({ label, v: stays(items.filter((it) => !it.odd && share(it.names, match) >= 0.5)) }))
		.filter(({ v }) => enoughStays(v))
		.map(({ label, v }) => sellLine(label, v));
	for (const [tab, rows] of Object.entries(out)) {
		rows.sort((a, b) => mean(a.left) - mean(b.left));
		rows.push(sellLine("Market average", others, SELL_SPAN[tab]));
	}
	return out;
}

/**
 * Store sales. A cut belongs to a sale only once the price came back (98%+ of before) or the bottle sold out, within 60 days, so
 * a permanent cut is never a sale and a running sale stays in `pending` until it settles.
 */
export function findSales(items, { days, dates, firstDay, live }) {
	const sales = [];
	const pending = [];
	for (const s of live) {
		if (firstDay[s] > days - 30) continue;
		const shelf = new Int32Array(days);
		const cuts = [];
		for (const it of items) {
			const raw = it.raw.get(s);
			if (raw === undefined) continue;
			const a = Float32Array.from(raw);
			// a one or two day spike up is not the "before" price of a cut
			for (let i = 1; i < days; i++) {
				for (let w = 1; w <= 2 && i + w < days; w++) {
					if (!(a[i - 1] > 0 && a[i] > 1.03 * a[i - 1] && a[i + w] > 0 && a[i + w] <= 1.01 * a[i - 1])) continue;
					a.fill(a[i - 1], i, i + w);
					break;
				}
			}
			for (let i = 0; i < days; i++) if (a[i] > 0) shelf[i]++;
			for (let i = 1; i < days; i++) {
				if (!(a[i] > 0 && a[i - 1] > 0 && a[i] <= 0.97 * a[i - 1])) continue;
				const before = a[i - 1];
				let end = "permanent";
				let j = i;
				for (; j < i + 60; j++) {
					if (j >= days) end = "open";
					else if (a[j] === 0) end = "sold";
					else if (a[j] >= 0.98 * before) end = "back";
					else continue;
					break;
				}
				cuts.push({ start: i, stop: j, off: 1 - a[i] / before, end });
				if (end !== "permanent") i = j;
			}
		}
		const found = [];
		for (let i = Math.max(1, firstDay[s] + 2); i < days; i++) {
			if (shelf[i] < 50) continue;
			const batch = cuts.filter((c) => c.start >= i && c.start < i + 3);
			if (batch.length < 12 || batch.length / shelf[i] < 0.05) continue;
			const back = batch.filter((c) => c.end === "back");
			const settled = batch.filter((c) => c.end === "back" || c.end === "sold");
			const tally = new Map();
			for (const c of batch) tally.set(c.start, (tally.get(c.start) || 0) + 1);
			const start = [...tally].sort((x, y) => y[1] - x[1])[0][0];
			if (batch.filter((c) => c.end === "open").length >= 0.5 * batch.length) pending.push([s, dates[start]]);
			else if (settled.length >= 12 && settled.length / shelf[i] >= 0.05 && settled.length >= 0.6 * batch.length && back.length >= 0.25 * batch.length) {
				found.push({ start, stop: Math.round(median(back.map((c) => c.stop))), part: settled.length / shelf[i], off: median(settled.map((c) => c.off)), n: settled.length });
			}
			i += 3;
		}
		if (found.length === 0) continue;
		// a store on some sale most of the time shows only its unusually big batches
		const always = found.reduce((q, e) => q + e.stop - e.start, 0) > 0.5 * (days - firstDay[s]);
		const usual = median(found.map((e) => e.part));
		for (const e of found) {
			if (always && !(e.part > 1.3 * usual && e.part >= 0.15)) continue;
			sales.push([s, dates[e.start], dates[Math.max(e.start, e.stop - 1)], Math.round(100 * e.part), Math.round(100 * e.off), e.n]);
		}
	}
	return { sales, pending };
}

// the price that is neither cheap nor pricey on the brand map of an age group (owner's rule of thumb)
const FAIR_PER_YEAR = 10;
/** What a tap on a brand's tile searches for: the brand, plus every word its bottles on this map have in common. */
export function brandSearch(brand, items, byAge) {
	// some shops write a brand differently ("Spey" for Speyside Distillery): then only the plain brand is safe
	const finds = (query) => (items.every((it) => matchesAllTokens(buildSearchText(it.names.join(" | ")), searchTokens(query))) ? query : brand);
	if (byAge) return items.every((it) => it.age === items[0].age) ? finds(`${brand} ${items[0].age}`) : brand;
	const own = new Set(productWords([fold(brand)]));
	const [first, ...rest] = items.map((it) => productWords(it.names));
	return finds([brand, ...first.filter((w) => !own.has(w) && rest.every((r) => r.includes(w)))].join(" ").replaceAll("_", " "));
}

/** [name, size, bottles, typical price, % of shelf spots, search], biggest first. A $470 Highland Park 12 at one shop once made the $81 one at 72 shops read $195. */
export const corePrice = (all) => {
	const own = all.filter((it) => !it.indie);
	const items = own.length > 0 ? own : all;
	const regular = coreRange(items, (it) => it.live.length);
	const core = regular.length > 0 ? regular : items;
	return Math.round(median(core.flatMap((it) => it.live.map((x) => x[1]))));
};
function brandMap(items, nameOf, searchOf) {
	const by = new Map();
	let spots = 0;
	let unnamed = 0;
	for (const it of items) {
		spots += it.live.length;
		const k = nameOf(it);
		if (k === null) {
			unnamed += it.live.length;
			continue;
		}
		if (!by.has(k)) by.set(k, { spots: 0, n: 0, items: [] });
		const b = by.get(k);
		b.spots += it.live.length;
		b.n++;
		b.items.push(it);
	}
	const rows = [...by].map(([k, b]) => [k, b.spots, b.n, corePrice(b.items), round((100 * b.spots) / spots, 1), searchOf(k, b.items)]);
	return { rows: rows.sort((x, y) => y[1] - x[1]).slice(0, 40), unnamed: spots === 0 ? 0 : unnamed / spots };
}

const SMWS_CASKS = { G: "Grain", B: "Bourbon", R: "Rum", RW: "Rye", CW: "Corn", GN: "Gin" };
const SMWS_KINDS = new Set(Object.values(SMWS_CASKS));
export function smwsMaker(names) {
	for (const n of names) {
		const m = n.match(/(?:^|[^\d.$])((?:RW|CW|GN|[RGB])?\d{1,3})\.(\d{1,3})(?![\d%.])/i) || n.match(/smws (\d{1,3}) (?!ml|yo|year)/i);
		if (m === null) continue;
		const code = m[1].toUpperCase();
		return smwsDistilleryName(code) ?? SMWS_CASKS[code.replace(/\d+/, "")] ?? null;
	}
	return null;
}

function brandMaps(live, caskStrength) {
	const byBrand = (it) => it.brand;
	const age = (from, to) => (it) => it.scotch && !it.caskStrength && !it.odd && !it.special && it.age >= from && it.age <= to;
	const maps = {};
	const unnamed = {};
	const brandOnly = (brand) => brand;
	const add = (id, f, nameOf, searchOf = brandOnly) => {
		const m = brandMap(live.filter(f), nameOf, searchOf);
		maps[id] = m.rows;
		unnamed[id] = m.unnamed;
	};
	for (const k of KINDS) add(k, (it) => it.kind === k && !it.odd, byBrand);
	add("nas", (it) => it.scotch && SCOTCH_BRANDS.has(it.brand) && it.age === null && !it.caskStrength && !it.odd && !it.special, byBrand, (k, m) => brandSearch(k, m, false));
	for (const x of INDEXES) if (x.age) add(x.id, age(...x.age), byBrand, (k, m) => brandSearch(k, m, true));
	// one brand per listed bottle: half the Octomores are named "Bruichladdich Octomore" and would make a second tile
	const makers = new Map();
	for (const { items } of caskStrength.groups) {
		const votes = new Map();
		for (const it of items) votes.set(it.brand, (votes.get(it.brand) || 0) + it.st.size);
		const [maker] = [...votes].sort((a, b) => b[1] - a[1])[0];
		for (const it of items) makers.set(it, maker);
	}
	add("cs", (it) => makers.has(it), (it) => makers.get(it), (k, m) => brandSearch(k, m, false));
	add("ib", indieWhisky, (it) => bottlerOf(it.names));
	// one tile per distillery, sized by bottles: an SMWS bottle is a single cask, sold at one or two stores
	const smws = new Map();
	for (const it of live.filter((x) => x.smws)) {
		const k = smwsMaker(it.names);
		if (k !== null) (smws.get(k) ?? smws.set(k, []).get(k)).push(it.mid);
	}
	maps.smws = [...smws].map(([k, v]) => [k, v.length, v.length, Math.round(geomean(v)), v.length, SMWS_KINDS.has(k) ? "SMWS" : `SMWS ${k}`]).sort((a, b) => b[1] - a[1]);
	return { maps, unnamed };
}

/** The bottles behind each index: hand-picked lists by SKU, the rest by rule. An age group holds every brand's regular range at that age. */
function resolveIndexes(items, canon) {
	const byKey = new Map(items.map((it) => [it.key, it]));
	const rules = {
		whisky: (it) => it.kind === "whisky" && !it.indie && !it.odd && it.live.length >= 3 && it.mid >= 50 && it.mid <= 1000,
	};
	return INDEXES.map((x) => {
		let groups;
		if (x.bottles) groups = x.bottles.map((b) => ({ items: [...new Set(b.skus.map(canon))].map((k) => byKey.get(k)).filter((it) => it !== undefined) })).filter((g) => g.items.length > 0);
		else if (x.age) {
			const m = items.filter((it) => it.scotch && !it.caskStrength && !it.odd && it.age >= x.age[0] && it.age <= x.age[1] && it.st.size >= 3);
			const brands = new Set(m.map((it) => it.brand));
			groups = [...brands].flatMap((b) => coreRange(m.filter((it) => it.brand === b), (it) => it.st.size)).map((it) => ({ items: [it] }));
		}
		else if (rules[x.id]) groups = items.filter(rules[x.id]).map((it) => ({ items: [it] }));
		else groups = null; // brand map only
		return { id: x.id, label: x.label, age: x.age, byStore: Boolean(x.bottles || x.age), cost: x.cost === true, groups, items: groups === null ? [] : [...new Set(groups.flatMap((g) => g.items))] };
	});
}

export function buildStats({ items, days, dates, firstDay, frozen, canon, warn }) {
	const regionOf = (s) => storeById(s).region;
	prepare(items, days, regionOf);
	// many names leave the strength out (Uigeadail, Cairdeas): without this they would count as NAS or by age as well
	const listed = new Set(INDEXES.find((x) => x.id === "cs").bottles.flatMap((b) => b.skus.map(canon)));
	for (const it of items) if (listed.has(it.key)) it.caskStrength = true;
	const points = samplePoints(dates);
	const live = items.filter((it) => it.live.length > 0);
	const line = (m) => priceLine(m, points, firstDay);
	const indexes = resolveIndexes(items, canon);
	const brandItems = (b) => {
		const core = coreRange(items.filter((it) => it.brand === b && !it.indie && !it.odd && it.live.length >= 2), (it) => it.live.length);
		const spots = (kind) => core.filter((it) => it.kind === kind).reduce((q, it) => q + it.live.length, 0);
		const main = [...KINDS].sort((p, q) => spots(q) - spots(p))[0]; // Kavalan also makes a gin, Sheringham a whisky
		return core.filter((it) => it.kind === main);
	};
	const ctx = { days, firstDay, frozen, down: outages(items, days, firstDay) };

	const levels = storeLevels(items.filter((it) => !it.odd), indexes);
	const liveStores = Object.keys(levels);
	const { sales, pending } = findSales(items, { days, dates, firstDay, live: liveStores });
	const { maps, unnamed } = brandMaps(live, indexes.find((x) => x.id === "cs"));

	return {
		stats: {
			v: 1,
			asof: dates[days - 1],
			points: points.map((i) => dates[i]),
			live: Object.fromEntries(KINDS.map((k) => [k, live.filter((it) => it.kind === k).length])),
			indexes: indexes.map((x) => ({
				id: x.id,
				label: x.label,
				...(x.age ? { fair: FAIR_PER_YEAR * x.age[1] } : {}),
				...(x.groups === null ? {} : { line: line(x.items), ...provinceGap(x.items, mean) }),
				...(x.cost ? { cost: costRow(x.items) } : {}),
			})),
			brands: [...new Set([...PRICE_BRANDS, ...GAP_BRANDS])].map((b) => {
				const m = brandItems(b);
				if (m.length === 0) throw new Error(`brand ${b} has no live bottle: renamed in src/utils/brands.js?`);
				return { id: b, ...(PRICE_BRANDS.includes(b) ? { line: line(m) } : {}), ...(GAP_BRANDS.includes(b) ? provinceGap(m, median) : {}) };
			}),
			stores: Object.fromEntries(Object.entries(levels).map(([s, v]) => [s, { ...v, since: dates[firstDay[s]] }])),
			sales,
			pending,
			sell: sellOut(items, ctx),
			maps,
		},
		indexes,
		unnamed,
	};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const arg = (name) => {
		const i = process.argv.indexOf(name);
		return i < 0 ? null : process.argv[i + 1];
	};
	const root = path.resolve(arg("--root") ?? process.cwd());
	const now = arg("--now") === null ? Date.now() : Date.parse(arg("--now"));
	const warn = (m) => console.error(`WARN: stats: ${m}`);
	const t = Date.now();
	const { stats, indexes, unnamed } = buildStats({ ...loadHistory({ root, now, warn }), warn });
	for (const x of indexes) {
		if (x.groups === null) continue;
		const s = stats.indexes.find((q) => q.id === x.id);
		console.log(`${x.label.padEnd(16)} ${String(x.groups.length).padStart(5)} bottles  price ${s.line.at(-1)}%  BC over AB ${s.gap ?? "-"}%`);
	}
	console.log("shelf spots without a brand:", Object.entries(unnamed).map(([k, v]) => `${k} ${Math.round(100 * v)}%`).join(", "));
	const json = JSON.stringify(stats);
	const out = path.join(root, "viz/data/stats.json");
	fs.writeFileSync(`${out}.tmp`, json);
	fs.renameSync(`${out}.tmp`, out);
	if (process.argv.includes("--record")) {
		const file = path.join(root, "data/stats_history", `${stats.asof.slice(0, 7)}.json`);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		if (!fs.existsSync(file)) fs.writeFileSync(file, `${json}\n`);
	}
	console.log(`wrote ${out}: ${Math.round(json.length / 1024)} KB, ${stats.sales.length} sales, ${Object.keys(stats.stores).length} stores, ${Date.now() - t} ms`);
}
