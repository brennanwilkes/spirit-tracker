"use strict";
const { createShopifyCollectionAdapter } = require("../platforms/shopify_collection");

/*
 * Sun Peaks. The whiskey / rum / gin collections hold only in-stock products and equal the
 * in-stock WHISKEY / RUM / GIN product_type sets (91 / 43 / 36, 2026-10-21). The "liquor"
 * collection (type LIQUOR) is liqueurs and cream liquors only.
 *
 * Price: Debut theme; the cart prints "Taxes and shipping calculated at checkout", so prices are
 * pre-tax.
 */

function createStore(defaultUa) {
	const scan = (handle) => createShopifyCollectionAdapter({
		collectionHandle: handle,
		skuFallback: "none",
	});
	return {
		key: "sundanceliquor",
		region: "BC",
		name: "Sundance Liquor",
		host: "sundanceliquor.ca",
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
