"use strict";
const { createShopifyCollectionAdapter } = require("../platforms/shopify_collection");

/*
 * Custom "Parkside V1" theme. The whisky / rum / gin collections equal the product_type sets
 * (Spirits/Whiskey/*, Spirits/Rum/*, Spirits/Gin) except 2 out-of-stock gins (2026-10-21).
 * Not captured: the "Spirits/Mickeys" type (174 products: 50 / 200 / 375 mL bottles of every
 * spirit, e.g. Alberta Premium 200 mL, Jack Daniels 50 mL), which has no per-spirit taxonomy.
 *
 * Price: no tax wording in the product page or cart HTML, so the shown number is used unadjusted.
 */

function createStore(defaultUa) {
	const scan = (handle) => createShopifyCollectionAdapter({
		collectionHandle: handle,
		skuFallback: "none",
	});
	return {
		key: "parksideliquor",
		region: "AB",
		name: "Parkside Liquor",
		host: "www.parksideliquor.ca",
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
