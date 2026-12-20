"use strict";
const { createShopifyCollectionAdapter } = require("../platforms/shopify_collection");
const { isNonSpiritName } = require("../utils/nonspirit_names");

/*
 * Calgary wine shop with a small spirits shelf: the `spirits` collection (73 products, ~50 in
 * stock, 2026-10-21) has no product_type or tags, so one category carries every spirit and
 * vodka / tequila / liqueur / vermouth rows are hide candidates. 7 spirit-like products sit
 * outside the collection (liqueurs, cognac, one rum).
 *
 * Price: Stiletto theme; no tax wording in the product page or cart HTML, so the shown number
 * (prices end in .85) is used unadjusted.
 */

function createStore(defaultUa) {
	const scan = createShopifyCollectionAdapter({
		collectionHandle: "spirits",
		skuFallback: "none",
		allowProduct: (p) => !isNonSpiritName(p.title),
	});
	return {
		key: "marketwines",
		region: "AB",
		name: "Market Wines",
		host: "marketwines.ca",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => scan(ctx, prev, rep),
		categories: [
			{ key: "spirits", label: "Spirits" },
		],
	};
}

module.exports = { createStore };
