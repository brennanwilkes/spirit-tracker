"use strict";
const { isNonSpiritName } = require("../utils/nonspirit_names");
const { createShopifyCollectionAdapter } = require("../platforms/shopify_collection");

/*
 * Counterpoint POS catalog, 11,763 products (2026-10-21), of which 11,755 read "available" and stock
 * never moves, so `available` is the only in-stock signal and a weak one. The catalog itself is
 * maintained (re-created 2026-08-03).
 *
 * The structured taxonomy is the `ptype:` tag. The `wiskey-2` collection equals ptype:Whisky exactly
 * (1,093). The rum-* collections are empty and the `gin` collection (183) misses 9 minis / 375 mL
 * gins, so rum and gin read the `spirits` umbrella (2,442 products) filtered by tag.
 *
 * Price: Dawn theme; the cart prints "Taxes, discounts and shipping calculated at checkout", so
 * prices are pre-tax.
 *
 * Since 2026-12-26 the US market holds only 3 whisky products, so the scan asks as Canada.
 */

function createStore(defaultUa) {
	const scan = (collectionHandle, ptype) => createShopifyCollectionAdapter({
		collectionHandle,
		skuFallback: "none",
		country: "CA",
		allowProduct: (p) => p.tags.includes(ptype) && !isNonSpiritName(p.title),
	});
	return {
		key: "borderlinebottles",
		region: "AB",
		name: "Borderline Bottles",
		host: "borderlinebottles.ca",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan("wiskey-2", "ptype:Whisky") },
			{ key: "rum",    label: "Rum",    _scan: scan("spirits", "ptype:Rum")    },
			{ key: "gin",    label: "Gin",    _scan: scan("spirits", "ptype:Gin")    },
		],
	};
}

module.exports = { createStore };
