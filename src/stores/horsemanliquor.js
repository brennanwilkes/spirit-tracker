"use strict";
const { createShopifyCollectionAdapter } = require("../platforms/shopify_collection");

/*
 * Airdrie. The POS sync (vendor "ALBERTA GAMING AND LIQUOR CONT") re-creates every item as a NEW
 * Shopify product every few days (talisker-10-yr-750-ml-289 ... -300 are 12 copies of one bottle,
 * ~10,000 created in October alone, 25,000+ products in total) and `/products.json` stops at its
 * 25,000 limit, so the full catalog cannot be walked. Only the curated `spirits` collection
 * (1,305 products, 783 available, 2026-10-21) holds the real, stable listings; the copies sit in
 * no collection and are deliberately not scraped. `updated_at` is bulk-stamped.
 *
 * The product_type is the AGLC category and is unreliable (a gin gift typed WHISKY, bourbon typed
 * SPIRITS), so the store's own tags drive the split. Liqueur-typed rows that carry a whisky tag
 * (Fireball) count as flavoured whisky.
 *
 * Price: Supply theme; no tax wording in the product page or cart HTML, so the shown number is
 * used unadjusted.
 */

const WHISKY_TAGS = new Set([
	"whisky", "whiskey", "rye", "single malt", "scotch", "bourbon", "irish whisky", "irish whiskey",
]);

function horsemanKind(p) {
	const tags = [];
	for (const t of p.tags) tags.push(String(t).trim().toLowerCase());
	if (tags.includes("gin")) return "gin";
	if (tags.includes("rum") || tags.includes("rum flavored")) return "rum";
	for (const t of tags) if (WHISKY_TAGS.has(t)) return "whisky";
	return null;
}

function createStore(defaultUa) {
	const scan = (kind) => createShopifyCollectionAdapter({
		collectionHandle: "spirits",
		skuFallback: "none",
		allowProduct: (p) => horsemanKind(p) === kind,
	});
	return {
		key: "horsemanliquor",
		region: "AB",
		name: "Horseman Liquor",
		host: "www.horsemanliquorstore.com",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan("whisky") },
			{ key: "rum",    label: "Rum",    _scan: scan("rum")    },
			{ key: "gin",    label: "Gin",    _scan: scan("gin")    },
		],
	};
}

module.exports = { createStore };
