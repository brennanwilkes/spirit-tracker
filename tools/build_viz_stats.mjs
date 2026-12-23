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
import { smwsDistilleryName } from "../viz/app/smws.js";
import { loadHistory, median, mean } from "./lib/stats_history.mjs";

const require = createRequire(import.meta.url);
const { INDEXES, PRICE_BRANDS, GAP_BRANDS, SELL_OUT, RARE } = require("../src/utils/stats_index");
const { SCOTCH_BRANDS } = require("../src/utils/brands");
const { share, BOTTLERS } = require("../src/utils/stats_classify");

const LINE_START = "2026-04-13"; // earlier data holds a Tudor sale, a Strath parser change and the arrival of gin
const HOLD_DAYS = 35; // a price move counts once it has lasted this long
const SETTLE_DAYS = 60; // a new store's changes count only after this much tracking
const FOUNDER_DAY = 22; // stores already tracked by then need no settling
const STORE_CAP = 20; // bottles one store can weigh in a week's average
const KINDS = ["whisky", "gin", "rum"];

const round = (v, d) => Number(v.toFixed(d));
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

export const CURVE = { n: 72, from: 25, to: 1600 };
function priceCurve(prices) {
	const a = Math.log(CURVE.from);
	const step = (Math.log(CURVE.to) - a) / CURVE.n;
	return Array.from({ length: CURVE.n }, (_, i) => {
		const x = a + (i + 0.5) * step;
		return round((100 * prices.reduce((q, p) => q + Math.exp(-0.5 * ((x - Math.log(p)) / 0.15) ** 2), 0)) / prices.length, 1);
	});
}
function costRow(items) {
	const m = items.filter(inBoth);
	if (m.length < 3) return null;
	const bc = m.map((it) => median(it.bc));
	const ab = m.map((it) => median(it.ab));
	return { bc: priceCurve(bc), ab: priceCurve(ab), midBc: round(geomean(bc), 1), midAb: round(geomean(ab), 1) };
}

/** Per store: bottles, % against each bottle's middle price, per kind and per fixed index; plus bottles sold nowhere else. */
function storeLevels(items, indexes) {
	const out = {};
	const at = (s) => (out[s] ??= { type: {}, only: 0 });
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
	add("all", each(items), 5);
	for (const k of KINDS) add(k, each(items.filter((it) => it.kind === k)), 5);
	for (const x of indexes) if (x.fixed && !KINDS.includes(x.id)) add(x.id, x.groups, 3);
	for (const it of items) if (it.live.length === 1) out[it.live[0][0]].only++;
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

/** Every arrival of a bottle at a store, restocks included: { store, start, days, gone }. */
export function arrivals(items, days, firstDay, down) {
	const GAP = 3; // days off the shelf that still count as the same stay
	const out = [];
	for (const it of items) {
		for (const [s, a] of it.st) {
			let i = 0;
			while (i < days) {
				if (!(a[i] > 0)) {
					i++;
					continue;
				}
				let end = i;
				for (let j = i, off = 0; j < days && off <= GAP; j++) {
					if (a[j] > 0) {
						end = j;
						off = 0;
					} else off++;
				}
				const open = end >= days - 1 - GAP || down[s].has(end) || down[s].has(end + 1);
				if (i > firstDay[s] + 14 && i >= 35 && !down[s].has(i)) out.push({ store: s, start: i, days: end - i + 1, gone: !open });
				i = end + 1;
			}
		}
	}
	return out;
}

/** Kaplan-Meier: % still on the shelf every 5 days up to `n`. Stays that have not ended leave the count when last seen. */
export function shelfCurve(stays, n) {
	const ends = new Map();
	const gone = new Map();
	for (const x of stays) {
		ends.set(x.days, (ends.get(x.days) || 0) + 1);
		if (x.gone) gone.set(x.days, (gone.get(x.days) || 0) + 1);
	}
	let left = 1;
	let atRisk = stays.length;
	const out = [100];
	for (let d = 1; d <= n; d++) {
		if (atRisk > 0) left *= 1 - (gone.get(d) || 0) / atRisk;
		atRisk -= ends.get(d) || 0;
		if (d % 5 === 0) out.push(round(100 * left, 1));
	}
	return out;
}

const nameMatch = (re, wantIndie) => (it) => !it.odd && (wantIndie || !it.indie) && share(it.names, re) >= 0.5;

function sellOut(items, ctx) {
	const stays = (f) => arrivals(items.filter(f), ctx.days, ctx.firstDay, ctx.down);
	const others = stays((it) => it.kind === "whisky" && !it.indie && !it.odd);
	const out = {};
	for (const [tab, names] of Object.entries(SELL_OUT)) {
		out[tab] = [];
		for (const { label, match } of names) {
			const v = stays(nameMatch(match, tab === "Bottlers"));
			if (v.length < 15 || new Set(v.map((x) => x.store)).size < 5) {
				ctx.warn(`sell-out: ${label} has too few arrivals (${v.length}) and is left out`);
				continue;
			}
			out[tab].push({ label, left: shelfCurve(v, 90), n: v.length });
		}
		out[tab].push({ label: "All others", left: shelfCurve(others, 90), n: others.length });
	}
	return out;
}

/** Weeks a rare bottle landed, at the stores watched long enough to tell a rare landing from a new store. */
function rareLandings(items, ctx) {
	const long = new Set(Object.keys(ctx.firstDay).filter((s) => ctx.firstDay[s] <= FOUNDER_DAY || ctx.firstDay[s] <= ctx.days - 365));
	const out = [];
	for (const { label, match } of RARE) {
		const v = arrivals(items.filter(nameMatch(match, false)), ctx.days, ctx.firstDay, ctx.down);
		if (v.length < 8 || shelfCurve(v, 30)[6] > 55) continue;
		const weeks = new Map();
		for (const x of v) {
			if (!long.has(x.store) || x.days > 30) continue;
			const w = Math.floor(x.start / 7);
			if (!weeks.has(w)) weeks.set(w, { day: x.start, stores: new Set() });
			weeks.get(w).stores.add(x.store);
		}
		if (weeks.size >= 3) out.push({ label, weeks: [...weeks.values()].map((w) => [ctx.dates[w.day], [...w.stores]]) });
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

/** [name, size, bottles, typical price, % of shelf spots], biggest first. */
function brandMap(items, nameOf) {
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
		if (!by.has(k)) by.set(k, { spots: 0, n: 0, logs: [] });
		const b = by.get(k);
		b.spots += it.live.length;
		b.n++;
		b.logs.push(Math.log(it.mid));
	}
	const rows = [...by].map(([k, b]) => [k, b.spots, b.n, Math.round(Math.exp(mean(b.logs))), round((100 * b.spots) / spots, 1)]);
	return { rows: rows.sort((x, y) => y[1] - x[1]).slice(0, 40), unnamed: spots === 0 ? 0 : unnamed / spots };
}

const SMWS_CASKS = { G: "Grain", B: "Bourbon", R: "Rum", RW: "Rye", CW: "Corn", GN: "Gin" };
export function smwsMaker(names) {
	for (const n of names) {
		const m = n.match(/(?:^|[^\d.$])((?:RW|CW|GN|[RGB])?\d{1,3})\.(\d{1,3})(?![\d%.])/i) || n.match(/smws (\d{1,3}) (?!ml|yo|year)/i);
		if (m === null) continue;
		const code = m[1].toUpperCase();
		return smwsDistilleryName(code) ?? SMWS_CASKS[code.replace(/\d+/, "")] ?? null;
	}
	return null;
}

function brandMaps(live) {
	const byBrand = (it) => it.brand;
	const age = (from, to) => (it) => it.scotch && !it.caskStrength && !it.odd && it.age >= from && it.age <= to;
	const bottler = (it) => BOTTLERS.find(([, re]) => it.names.some((n) => re.test(n)))?.[0] ?? null;
	const maps = {};
	const unnamed = {};
	const add = (id, f, nameOf) => {
		const m = brandMap(live.filter(f), nameOf);
		maps[id] = m.rows;
		unnamed[id] = m.unnamed;
	};
	for (const k of KINDS) add(k, (it) => it.kind === k && !it.odd, byBrand);
	add("nas", (it) => it.scotch && SCOTCH_BRANDS.has(it.brand) && it.age === null && !it.caskStrength && !it.odd, byBrand);
	for (const x of INDEXES) if (x.age) add(x.id, age(...x.age), byBrand);
	add("cs", (it) => it.scotch && it.caskStrength && !it.odd, byBrand);
	add("ib", (it) => it.indie && !it.smws && it.kind === "whisky" && it.mid >= 50 && it.mid <= 1000, bottler);
	// one tile per distillery, sized by bottles: an SMWS bottle is a single cask, sold at one or two stores
	const smws = new Map();
	for (const it of live.filter((x) => x.smws)) {
		const k = smwsMaker(it.names);
		if (k !== null) (smws.get(k) ?? smws.set(k, []).get(k)).push(it.mid);
	}
	maps.smws = [...smws].map(([k, v]) => [k, v.length, v.length, Math.round(geomean(v)), v.length]).sort((a, b) => b[1] - a[1]);
	return { maps, unnamed };
}

/** The bottles behind each index: fixed lists by SKU, the rest by rule. */
function resolveIndexes(items, canon) {
	const byKey = new Map(items.map((it) => [it.key, it]));
	const rules = {
		whisky: (it) => it.kind === "whisky" && !it.odd && it.live.length >= 3 && it.mid >= 50 && it.mid <= 1000,
	};
	return INDEXES.map((x) => {
		let groups;
		if (x.bottles) groups = x.bottles.map((b) => ({ items: [...new Set(b.skus.map(canon))].map((k) => byKey.get(k)).filter((it) => it !== undefined) })).filter((g) => g.items.length > 0);
		else if (rules[x.id]) groups = items.filter(rules[x.id]).map((it) => ({ items: [it] }));
		else groups = null; // brand map only
		return { id: x.id, label: x.label, fixed: Boolean(x.bottles), cost: x.cost === true, groups, items: groups === null ? [] : [...new Set(groups.flatMap((g) => g.items))] };
	});
}

export function buildStats({ items, days, dates, firstDay, canon, warn }) {
	const regionOf = (s) => storeById(s).region;
	prepare(items, days, regionOf);
	const points = samplePoints(dates);
	const live = items.filter((it) => it.live.length > 0);
	const line = (m) => priceLine(m, points, firstDay);
	const indexes = resolveIndexes(items, canon);
	const brandItems = (b) => items.filter((it) => it.brand === b && !it.indie && !it.odd && it.live.length >= 2);
	const ctx = { days, dates, firstDay, warn, down: outages(items, days, firstDay) };

	const levels = storeLevels(items, indexes);
	const liveStores = Object.keys(levels);
	const { sales, pending } = findSales(items, { days, dates, firstDay, live: liveStores });
	const { maps, unnamed } = brandMaps(live);

	return {
		stats: {
			v: 1,
			asof: dates[days - 1],
			points: points.map((i) => dates[i]),
			live: Object.fromEntries(KINDS.map((k) => [k, live.filter((it) => it.kind === k).length])),
			indexes: indexes.map((x) => ({
				id: x.id,
				label: x.label,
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
			rare: rareLandings(items, ctx),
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
