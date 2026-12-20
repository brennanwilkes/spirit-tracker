"use strict";
const { createShopifyCollectionAdapter } = require("../platforms/shopify_collection");

/*
 * The whiskey / rum / gin collections equal the product_type sets exactly (Scotch, Bourbon,
 * Canadian Whisky, Irish Whiskey, Japanese Whisky, Rye Whiskey, World Whisky; Rum; Gin),
 * checked 2026-10-21.
 *
 * Price: Hyper theme; the cart prints "Taxes and shipping calculated at checkout", so prices are
 * pre-tax.
 */

function createStore(defaultUa) {
	const scan = (handle) => createShopifyCollectionAdapter({
		collectionHandle: handle,
		skuFallback: "none",
	});
	return {
		key: "1933liquorco",
		region: "BC",
		name: "1933 Liquor Co",
		host: "1933liquorco.com",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan("whiskey") },
			{ key: "rum",    label: "Rum",    _scan: scan("rum")     },
			{ key: "gin",    label: "Gin",    _scan: scan("gin")     },
		],
	};
}

module.exports = { createStore };
