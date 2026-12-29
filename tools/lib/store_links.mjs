/* What each store has behind each product link, for the drop watcher (spirit-tracker-api src/drops/links.ts).
 * linkKey must give the same answer there: a newsletter's link is looked up by it. scripts/check_drops.mjs in that repo compares the two. */

/** "/Collections/x/products/Foo-Bar/?variant=1" -> "/product/foo-bar"; "/product/153713/some-slug" -> "/product/153713" (KWM mails leave the slug out). */
export function linkKey(url) {
	const path = new URL(url).pathname.toLowerCase().replace(/\/+$/, "");
	return path
		.replace(/^\/collections\/[^/]+\/products\//, "/product/")
		.replace(/^\/products\//, "/product/")
		.replace(/^(\/product\/\d{4,})\/.*$/, "$1");
}

const host = (url) => new URL(url).hostname.replace(/^www\./, "");

/** rows: { store, url, name, price, state: 1 in stock | 0 gone | 2 hidden from the site, rarity } -> Map(store id -> { hosts, links: { key: [state, price, rarity, name] } }) */
export function storeLinkFiles(rows) {
	const out = new Map();
	for (const r of rows) {
		// Hash routes ("…/shop#/product/12") all share one path, so no mail link can be matched to them.
		if (r.url.includes("#/")) continue;
		let file = out.get(r.store);
		if (file === undefined) out.set(r.store, (file = { hosts: new Set(), links: {} }));
		file.hosts.add(host(r.url));
		const key = linkKey(r.url);
		// One page can be in two scraped categories, or gone under an old code: in stock wins.
		if (file.links[key] === undefined || r.state === 1) file.links[key] = [r.state, r.price, r.rarity, r.name];
	}
	for (const file of out.values()) file.hosts = [...file.hosts];
	return out;
}
