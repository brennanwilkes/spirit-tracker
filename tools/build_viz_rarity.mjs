#!/usr/bin/env node
/* Builds viz/data/rarity.json: how hard each bottle is to get, 0 (everywhere) to 1. Reasons and measurements: docs/rarity-scoring.md.
 * Run from the data worktree after build_viz_sku_cache.js, build_viz_index.js and auto_link_classify.mjs.
 *
 *   node tools/build_viz_rarity.mjs [--root <dir>] [--now <iso>] [--explain <words in a name>]   (--explain prints and writes nothing)
 *
 * { version: 2, generatedAt, thresholds: { stapleMax, rareMin }, count, byCanon: { <canonical sku>: { r, q? } } }
 *   r  rarity. At or below stapleMax = widely available, at or above rareMin = rare.
 *   q  how reliably it sells out fast: speed times how often we saw it. Only for bottles that sell faster than average; ranks the
 *      pages worth checking for a restock (lib/hot_pages.mjs).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadHistory, median } from "./lib/stats_history.mjs";
import { arrivals, GAP, outages } from "./build_viz_stats.mjs";

export const RULES = {
	window: 60, // readable days per shop that decide how many shops have it on an average day
	sold: 30, // days: a bottle gone in a few days counts nearly 1, one gone in a month 0.37
	doubt: 12, // average arrivals mixed into every bottle's own, so one lucky sale weighs less than a habit
	speed: 0.5, // share of the score that is selling speed; the rest is how few shops have it
	settle: 3, // days off the shelf that count as sold: past the 48 h flip-flop rule
	dear: [1.25, 1.75], // times the usual price: full weight up to the first, `dearWeight` from the second on
	dearWeight: 0.6,
	sitting: 0.25, // taken off a bottle that stood on some shelf for `sold` days or more, at its usual price, all through the window
};
// Shares of all bottles. Rare stops just after the allocated bourbons (Weller Antique at 7.3%); by 10% it took in Compass Box and Hinch.
const RARE_SHARE = 0.075;
const STAPLE_SHARE = 0.1;

/** Last price of a stay. 0 when it came and went between two midnights. */
function priceOf(it, { store, start, days }) {
	const a = it.st.get(store);
	for (let d = start + days - 1; d >= start; d--) if (a[d] > 0) return a[d];
	return 0;
}

/** What the bottle sells for: the price it had when it sold out, or what shops ask when it has hardly ever sold. */
function usualPrice(it, stays) {
	const sold = [];
	for (const x of stays) if (x.gone && priceOf(it, x) > 0) sold.push(priceOf(it, x));
	if (sold.length >= 3) return median(sold);
	const asked = [];
	for (const a of it.st.values()) {
		const i = a.findLastIndex((x) => x > 0);
		if (i >= 0) asked.push(a[i]);
	}
	return asked.length > 0 ? median(asked) : null;
}

/** Stock far over the usual price is still stock, but it counts for less: Eagle Rare at $190 beside the usual $95. */
export function priceWeight(price, usual, rules = RULES) {
	if (!(price > 0) || usual === null) return 1;
	const [from, to] = rules.dear;
	const over = Math.min(1, Math.max(0, (price / usual - from) / (to - from)));
	return 1 - over * (1 - rules.dearWeight);
}

/** Share of the window in which anyone could have bought it: on a shelf for a month counts fully, the first days hardly, far over the usual price not at all. */
function sittingShare(it, usual, days, frozen, dropped, rules) {
	const from = days - rules.window;
	const best = new Float64Array(rules.window);
	for (const [s, a] of it.st) {
		if (dropped.has(s)) continue;
		let since = 0;
		let off = GAP + 1;
		for (let d = 0; d < days; d++) {
			if (frozen[s]?.has(d)) continue;
			if (!(a[d] > 0)) {
				off++;
				continue;
			}
			if (off > GAP) since = d;
			off = 0;
			if (d < from) continue;
			const x = priceWeight(a[d], usual, { ...rules, dearWeight: 0 }) * Math.min(1, (d - since + 1) / rules.sold);
			best[d - from] = Math.max(best[d - from], x);
		}
	}
	return best.reduce((x, y) => x + y, 0) / rules.window;
}

/** Takes what loadHistory returns. Map(key -> { r, q, shops, speed, sitting, seen, sold, usual }). */
export function scoreRarity({ items, days, firstDay, frozen }, rules = RULES) {
	const down = outages(items, days, firstDay);
	const readable = new Map();
	for (const [s, first] of Object.entries(firstDay)) {
		const list = [];
		for (let d = days - 1; d >= first && list.length < rules.window; d--) {
			if (frozen[s]?.has(d) || down[s]?.has(d)) continue;
			list.push(d);
		}
		readable.set(s, list);
	}
	// A store we stopped tracking is empty by our own doing: its past sales count, its empty shelf does not.
	const dropped = new Set(readable.keys());
	for (const it of items) for (const [s, a] of it.st) if (a[days - 1] > 0) dropped.delete(s);
	const tracked = readable.size - dropped.size;

	const evidence = new Map();
	let allFast = 0;
	let allSeen = 0;
	for (const it of items) {
		const stays = arrivals([it], days, firstDay, down, frozen, rules.settle);
		const usual = usualPrice(it, stays);
		let fast = 0;
		let seen = 0;
		let sold = 0;
		for (const x of stays) {
			const w = priceWeight(priceOf(it, x), usual, rules);
			if (x.gone) {
				sold++;
				seen += w;
				fast += w * Math.exp(-x.age / rules.sold);
			} else seen += w * Math.min(1, x.age / rules.sold); // one still on the shelf says little in its first days
		}
		evidence.set(it.key, { fast, seen, sold, usual });
		allFast += fast;
		allSeen += seen;
	}
	const average = allFast / allSeen;

	const out = new Map();
	for (const it of items) {
		const { fast, seen, sold, usual } = evidence.get(it.key);
		let shops = 0;
		for (const [s, a] of it.st) {
			if (dropped.has(s) || !readable.has(s)) continue; // the second: a store that never had anything overnight
			const list = readable.get(s);
			if (list.length === 0) throw new Error(`${s}: no readable day`);
			let sum = 0;
			for (const d of list) if (a[d] > 0) sum += priceWeight(a[d], usual, rules);
			shops += sum / list.length;
		}
		const few = Math.max(0, 1 - Math.log1p(shops) / Math.log1p(tracked));
		const speed = (fast + rules.doubt * average) / (seen + rules.doubt);
		const sitting = sittingShare(it, usual, days, frozen, dropped, rules);
		const r = few ** (1 - rules.speed) * speed ** rules.speed * (1 - rules.sitting * sitting);
		out.set(it.key, { r, q: speed > average ? speed * Math.log1p(seen) : 0, shops, speed, sitting, seen, sold, usual });
	}
	return out;
}

export function tierThresholds(scores) {
	const all = [];
	for (const x of scores.values()) all.push(x.r);
	if (all.length < 100) throw new Error(`only ${all.length} bottles to score`);
	all.sort((a, b) => a - b);
	return { stapleMax: all[Math.floor(all.length * STAPLE_SHARE) - 1], rareMin: all[Math.floor(all.length * (1 - RARE_SHARE))] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const arg = (name) => {
		const i = process.argv.indexOf(name);
		return i < 0 ? null : process.argv[i + 1];
	};
	const root = path.resolve(arg("--root") ?? process.cwd());
	const now = arg("--now") === null ? Date.now() : Date.parse(arg("--now"));
	const { items, ...rest } = loadHistory({ root, now, warn: (m) => console.error(`WARN: rarity: ${m}`) });
	const scores = scoreRarity({ items, ...rest });
	const t = tierThresholds(scores);
	const ranked = items.slice().sort((a, b) => scores.get(b.key).r - scores.get(a.key).r);
	const say = (i) => {
		const it = ranked[i];
		const x = scores.get(it.key);
		const tier = x.r >= t.rareMin ? "rare" : x.r <= t.stapleMax ? "staple" : "";
		return `${x.r.toFixed(3)} ${tier.padEnd(6)} rarer than ${String(Math.floor((100 * (ranked.length - 1 - i)) / ranked.length)).padStart(2)}%  shops ${x.shops.toFixed(1)}  speed ${x.speed.toFixed(2)}  sitting ${Math.round(100 * x.sitting)}%  sold out ${x.sold}x  usual ${x.usual === null ? "-" : `$${x.usual.toFixed(0)}`}  ${it.key}  ${it.names[0].slice(0, 50)}`;
	};
	if (arg("--explain") !== null) {
		const words = arg("--explain").toLowerCase().split(/\s+/);
		for (let i = 0; i < ranked.length; i++) {
			if (ranked[i].names.some((n) => words.every((w) => n.toLowerCase().includes(w)))) console.log(say(i));
		}
		process.exit(0);
	}

	const byCanon = {};
	for (const it of ranked) {
		const { r, q } = scores.get(it.key);
		byCanon[it.key] = { r: Number(r.toFixed(4)) };
		if (q > 0) byCanon[it.key].q = Number(q.toFixed(3));
	}
	const thresholds = { stapleMax: Number(t.stapleMax.toFixed(4)), rareMin: Number(t.rareMin.toFixed(4)) };
	const text = `${JSON.stringify({ version: 2, generatedAt: new Date(now).toISOString(), thresholds, count: ranked.length, byCanon })}\n`;
	const out = path.join(root, "viz/data/rarity.json");
	fs.writeFileSync(`${out}.tmp`, text);
	fs.renameSync(`${out}.tmp`, out);
	console.log("[rarity] rarest, then most common:");
	for (let i = 0; i < 8; i++) console.log(say(i));
	for (let i = ranked.length - 5; i < ranked.length; i++) console.log(say(i));
	console.log(`[rarity] wrote ${out}: ${ranked.length} bottles, ${Math.round(text.length / 1024)} KB, stapleMax ${thresholds.stapleMax}, rareMin ${thresholds.rareMin}`);
}
