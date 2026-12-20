"use strict";
const { createShopifyCollectionAdapter } = require("../platforms/shopify_collection");

/*
 * St. Albert. The gin / rum collections are empty, so the split reads product_type from the whole
 * catalog (1,403 products, 6 pages): Whisky, Rye, Bourbon, Scotch, Irish, Whiskey; Rum; Gin.
 * The untyped products tagged LIQUOR (12 in stock, 2026-10-21) hold real bottles (Singleton of
 * Dufftown 12, Highland Park 25, Bakers 7, two rums) next to cognac and liqueurs, so they form
 * their own category rather than being dropped.
 *
 * Price: Refresh theme; the cart prints "Taxes, discounts and shipping calculated at checkout",
 * so prices are pre-tax.
 */

const WHISKY_TYPE_RE = /^(whisky|whiskey|rye|bourbon|scotch|irish|japanese)$/i;

function classify(p) {
	const type = String(p.product_type || "").trim();
	if (WHISKY_TYPE_RE.test(type)) return "whisky";
	if (/^rum$/i.test(type)) return "rum";
	if (/^gin$/i.test(type)) return "gin";
	if (type === "" && p.tags.includes("LIQUOR")) return "untyped";
	return "none";
}

function createStore(defaultUa) {
	const scan = createShopifyCollectionAdapter({
		useGlobalProductsJson: true,
		classify,
		skuFallback: "none",
	});
	return {
		key: "liquorexoutlet",
		region: "AB",
		name: "Liquor Ex Outlet",
		host: "liquorexoutlet.ca",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => scan(ctx, prev, rep),
		categories: [
			{ key: "whisky",  label: "Whisky",          kind: "whisky"  },
			{ key: "rum",     label: "Rum",             kind: "rum"     },
			{ key: "gin",     label: "Gin",             kind: "gin"     },
			{ key: "untyped", label: "Untyped spirits", kind: "untyped" },
		],
	};
}

module.exports = { createStore };
