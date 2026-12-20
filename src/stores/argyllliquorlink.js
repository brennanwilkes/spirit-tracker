"use strict";
const { createShopifyCollectionAdapter } = require("../platforms/shopify_collection");

/*
 * Edmonton. NON-STANDARD: this storefront reports EVERY product as unavailable to any request
 * that carries an Accept-Language header (any value: Shopify resolves the visitor to the US
 * market, Shopify.country "US"), while a request with no header, or an empty one, sees the
 * real stock (verified 2026-10-21: page 3 of /products.json, 8 vs 0 available). The tracker's
 * http client always sends `accept-language: en-US,en;q=0.9`, so the scan hands the platform
 * adapter an http wrapper that overrides it with an empty value.
 *
 * The whisky collection (114) already contains scotch / bourbon / rye / Irish / Japanese; rum (145)
 * contains the per-style rum collections. product_type is unreliable (RTDs and wine typed Rum /
 * Gin / Whisky), so collections are used.
 *
 * Price: Refresh theme; the cart prints "Taxes, discounts and shipping calculated at checkout",
 * so prices are pre-tax.
 */

function createStore(defaultUa) {
	const scan = (handle) => createShopifyCollectionAdapter({
		collectionHandle: handle,
		skuFallback: "none",
	});
	return {
		key: "argyllliquorlink",
		region: "AB",
		name: "Argyll Liquor Link",
		host: "liquorlink.ca",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => {
			const http = {
				...ctx.http,
				fetchJsonWithRetry: (url, tag, ua, opts) => ctx.http.fetchJsonWithRetry(url, tag, ua, {
					...opts,
					headers: { ...(opts ? opts.headers : undefined), "accept-language": "" },
				}),
			};
			return ctx.cat._scan({ ...ctx, http }, prev, rep);
		},
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan("whisky") },
			{ key: "rum",    label: "Rum",    _scan: scan("rum")    },
			{ key: "gin",    label: "Gin",    _scan: scan("gin")    },
		],
	};
}

module.exports = { createStore };
