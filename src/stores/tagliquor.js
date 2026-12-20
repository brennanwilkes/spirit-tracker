"use strict";
const { createShopifyCollectionAdapter } = require("../platforms/shopify_collection");
const { isNonSpiritName } = require("../utils/nonspirit_names");

/*
 * One storefront serves all TAG locations (Langley and others): one price list, so one store.
 * The `whiskey` collection (524 products) already contains scotch / rye / bourbon (those
 * collections are subsets of it). Only ~1/3 of the catalog is in stock (4,445 products, 1,426 available).
 * Container deposit is a tag (`deposit 0.10`), not a separate row.
 *
 * Price: Dawn theme; the cart prints "Taxes, discounts and shipping calculated at checkout", so
 * prices are pre-tax.
 */

function createStore(defaultUa) {
	const scan = (handle) => createShopifyCollectionAdapter({
		collectionHandle: handle,
		allowProduct: (p) => !isNonSpiritName(p.title),
		skuFallback: "none",
	});
	return {
		key: "tagliquor",
		region: "BC",
		name: "TAG Liquor",
		host: "tagliquorstores.com",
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
