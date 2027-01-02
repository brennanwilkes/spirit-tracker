/* Sold-out pages worth checking directly for a restock: bottles that keep arriving at our stores and keep selling out within days.
 * Recomputed at every deploy from the price history, so bottles join and leave by themselves; no names here. Read by
 * tools/check_hot_pages.mjs, for the shops that are not on Shopify. Backtest and reasons: docs/handoffs/email-triggered-scrapes.md "Hot pages". */

const MAX_PAGES = 600;

/** products: { rarity: its entry in rarity.json, pages: [{ store, url, name }] } -> [[store, url, name, score]], best first.
 * The score is the entry's q, how reliably the bottle sells out fast (tools/build_viz_rarity.mjs). */
export function hotPages(products, stapleMax) {
	const out = [];
	for (const { rarity, pages } of products) {
		if (rarity.q === undefined || rarity.r <= stapleMax) continue;
		for (const p of pages) if (!p.url.includes("#/")) out.push([p.store, p.url, p.name, rarity.q]);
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
