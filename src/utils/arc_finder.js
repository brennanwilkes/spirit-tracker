"use strict";

// ARC's branch web shops (Barnet 630, 631, 645, 754) hide every bottle with fewer than WEB_MIN_STOCK left, so the
// last one or two of anything read as a sellout; they leave out some better-stocked bottles too. Harvey Ave (644)
// has no such cut-off. ARC also publishes each branch's whole stock on its own site as a dated export (printed "as
// at <date>", refreshed by hand): same codes, names and pre-tax prices as the web shop. Its bottles that are absent
// from the web shop are added here. The web shop always wins for a bottle it lists.

const { cleanText } = require("./html");
const { isNonSpiritName } = require("./nonspirit_names");
const { normalizeSkuKey } = require("./sku");

const FINDER_BASE = "https://arcliquorstores.ca/arc-liquor-";
const WEB_MIN_STOCK = 3;
const MAX_AGE_DAYS = 45;

const _pages = new Map(); // url -> Promise<{ date, products }>, one fetch per branch per run

function parseFinderPage(html, url) {
	const date = html.match(/as at\s+([A-Z][a-z]+ \d{1,2}, 20\d\d)/);
	const data = html.match(/const PRODUCTS = (\[\{[\s\S]*?\}\]);/);
	if (!date || !data) throw new Error(`ARC finder: no ${date ? "product list" : "date"} on ${url}`);
	return { date: new Date(`${date[1]} UTC`), products: JSON.parse(data[1]) };
}

// The finder keeps the size in its own field; the name alone would file a 375 ml under the 750.
function finderName(p) {
	const name = cleanText(p.name);
	const size = String(p.size).match(/^(\d+(?:\.\d+)?) ?(?:ml|l)$/i);
	if (!size || size[1] === "750" || size[1] === "700" || name.includes(size[1])) return name;
	return `${name} ${size[0]}`;
}

function finderRowToItem(p, url, storeLabel) {
	if (!/^\d{1,14}$/.test(p.sku)) throw new Error(`ARC finder: unexpected code ${JSON.stringify(p.sku)} (${p.name}) on ${url}`);
	const itemUrl = `${url}?sku=${p.sku}`;
	return {
		name: finderName(p),
		price: p.price > 0 ? `$${p.price.toFixed(2)}` : "",
		url: itemUrl,
		sku: normalizeSkuKey(`${p.sku.length > 11 ? "upc" : "id"}:${p.sku}`, { storeLabel, url: itemUrl }),
		img: "",
	};
}

/**
 * `extraItems` hook for createBarnetAdapter.
 * @param {string} branch - finder page slug, e.g. "guisachan" (…/arc-liquor-guisachan-product-finder)
 * @param {string} category - the finder's own category: SCOTCH, WHISKY, RUM or GIN
 */
function arcFinderItems(branch, category) {
	const url = `${FINDER_BASE}${branch}-product-finder`;

	return async function extraItems(ctx, webRows, prevDb) {
		const webCodes = new Set();
		for (const r of webRows) webCodes.add(String(r.cspcid ?? "").trim().replace(/^0+/, ""));
		const webSkus = new Set(); // every sku this store has ever listed from its web shop
		for (const it of prevDb.byUrl.values()) {
			if (new URL(it.url).host === ctx.store.host) webSkus.add(it.sku);
		}

		try {
			let page = _pages.get(url);
			if (!page) {
				page = ctx.http
					.fetchTextWithRetry(url, `${ctx.store.key}:finder`, ctx.store.ua)
					.then((r) => parseFinderPage(r.text, url));
				_pages.set(url, page);
			}
			const { date, products } = await page;
			const day = date.toISOString().slice(0, 10);

			if (Date.now() - date.getTime() > MAX_AGE_DAYS * 86400000) {
				ctx.logger.warn(`${ctx.catPrefixOut} | ARC finder ignored: its stock list is from ${day}`);
				return { items: [], error: null };
			}
			const rows = products.filter((p) => p.group === "Spirits" && p.category === category);
			if (!rows.length) throw new Error(`ARC finder: no ${category} rows on ${url}`);

			const items = [];
			for (const p of rows) {
				if (!(p.onHand > 0) || isNonSpiritName(p.name)) continue;
				if (webCodes.has(p.sku.replace(/^0+/, ""))) continue;
				const it = finderRowToItem(p, url, ctx.store.name);
				// Well stocked on the export, once on the web shop and gone from it now: it sold down since.
				if (p.onHand >= WEB_MIN_STOCK && webSkus.has(it.sku)) continue;
				items.push(it);
			}
			ctx.logger.ok(`${ctx.catPrefixOut} | ARC finder (${day}): ${items.length} bottles the web shop hides`);
			return { items, error: null };
		} catch (error) {
			// Keep what the finder last gave us, so an unreadable page is not a mass sellout. The adapter
			// saves the web shop's data, then fails the category with this error.
			const items = [];
			for (const it of prevDb.byUrl.values()) {
				if (it.removed || !it.url.startsWith(url)) continue;
				if (webCodes.has(it.sku.replace(/^(?:id:|upc:)?0*/, ""))) continue;
				items.push(it);
			}
			return { items, error };
		}
	};
}

module.exports = { arcFinderItems, parseFinderPage };
