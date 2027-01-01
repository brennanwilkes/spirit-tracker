/* Sold-out pages worth checking directly for a restock: bottles that keep arriving at our stores and keep selling out within days.
 * Recomputed at every deploy from the price history, so bottles join and leave by themselves; no names here. Read by the drop watcher
 * (spirit-tracker-api src/drops/hot.ts). Backtest and reasons: docs/handoffs/email-triggered-scrapes.md "Hot pages". */

const DAY = 24 * 3600 * 1000;
const WINDOW = 120 * DAY; // older sell-outs no longer count
const QUICK = 3 * DAY;
const AWAY = 7 * DAY; // gone for less is the same arrival: shops drop and relist bottles all the time
const MAX_PAGES = 600; // the watcher takes the first ones it is able to read

/** states: one store's [{ t, price }], price null = sold out. Returns { quick, known } over the arrivals whose outcome is clear. */
export function countArrivals(states, trackingStart, now) {
	let quick = 0;
	let known = 0;
	states.forEach((s, i) => {
		if (s.price === null || s.t < now - WINDOW) return;
		const before = states[i - 1];
		if (before === undefined ? trackingStart(s.t) : before.price !== null || s.t - before.t <= AWAY) return;
		const end = states.slice(i + 1).find((x) => x.price === null);
		const stayed = (end?.t ?? now) - s.t;
		if (stayed > QUICK) known++;
		else if (end !== undefined) {
			quick++;
			known++;
		}
	});
	return { quick, known };
}

/** products: { arrivals: [{ quick, known }], rarity, pages: [{ store, url, name }] } -> [[store, url, name, score]], best first. */
export function hotPages(products, stapleMax) {
	const out = [];
	for (const { arrivals, rarity, pages } of products) {
		if (rarity === null || rarity <= stapleMax) continue;
		const quick = arrivals.reduce((n, a) => n + a.quick, 0);
		const known = arrivals.reduce((n, a) => n + a.known, 0);
		if (quick === 0) continue;
		// Repeated quick sell-outs, times their share of all arrivals. The added 0.5 and 4 keep one lucky sell-out from topping the list.
		const score = (quick * (quick + 0.5)) / (known + 4);
		for (const p of pages) if (!p.url.includes("#/")) out.push([p.store, p.url, p.name, Number(score.toFixed(3))]);
	}
	return out.sort((a, b) => b[3] - a[3] || a[1].localeCompare(b[1])).slice(0, MAX_PAGES);
}

/** Per store on the list, a few pages known to be in stock and sold out, so a checker can learn what each looks like there (tools/check_hot_pages.mjs).
 * From the middle by age: the newest may have changed since the scan, the oldest may be dead pages. */
export function pickExamples(examples, hot) {
	const listed = new Set(hot.map((h) => h[1]));
	const middle = (rows, n) => {
		const free = rows.filter((r) => !listed.has(r.url)).sort((a, b) => a.t - b.t);
		const from = Math.max(0, Math.floor((free.length - n) / 2));
		return free.slice(from, from + n).map((r) => r.url);
	};
	const out = {};
	for (const store of new Set(hot.map((h) => h[0]))) {
		const known = examples.get(store);
		if (known !== undefined) out[store] = { in: middle(known.in, 2), out: middle(known.out, 3) };
	}
	return out;
}
