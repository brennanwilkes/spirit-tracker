"use strict";
const { createWooStoreApiAdapter } = require("../platforms/woocommerce_store_api");
const { isNonSpiritName } = require("../utils/nonspirit_names");

// Every Wine & Spirits (Banff / Canmore): ONE storefront serving both towns. WooCommerce, Store API by category
// slug. Skus are 6-digit AGLC-style codes on every row. The store lists out-of-stock products as flagged rows
// (47 of 266 spirits), which the parser drops. Price = the shown number (JSON-LD valueAddedTaxIncluded=false, no
// suffix, no tax text). Whisky is eight sibling categories under SPIRITS. Two extra categories are scraped on
// purpose: FINE & RARE holds whisky that sits in NO whisky category (Ardbeg 19, Nikka From the Barrel, Chichibu II,
// Yoichi 10) next to cognac and wine (hide candidates), and MICKYS (50-375 ml bottles of every spirit; Fireball,
// Bacardi, Hennessy, Grey Goose, Jager). Baijiu, tequila, vodka and cognac are not scraped.
// The default stock_status=instock filter also drops products on backorder (Louis XIII 2526 Horse reports
// is_in_stock true but is on backorder).
// Measured 2026-10-21: 138 whisky, 14 rum, 7 gin, 9 fine & rare, 7 mickys live.
function createStore(defaultUa) {
	const scan = (categorySlug) => createWooStoreApiAdapter({
		categorySlug,
		skuFromPostId: false,
		allowProduct: (it) => !isNonSpiritName(it.name),
	});
	const base = "https://everywine.ca/product-category";
	return {
		key: "everywinespirits",
		region: "AB",
		name: "Every Wine & Spirits",
		host: "everywine.ca",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{
				key: "whisky",
				label: "Whisky",
				startUrl: `${base}/spirits/whisky-sc-single-mal/`,
				_scan: scan("whisky-sc-single-mal,whisky-sc-blend,whisky-american,whisky-canadian,whisky-irish,whisky-japan,whisky-taiwan,whisky-india"),
			},
			{ key: "rum", label: "Rum", startUrl: `${base}/spirits/rum-dark-spirits/`, _scan: scan("rum-dark-spirits,rum-flavoured,rum-light,rum-white") },
			{ key: "gin", label: "Gin", startUrl: `${base}/spirits/gin-spirits/`, _scan: scan("gin-spirits") },
			{ key: "fine-rare", label: "Fine & Rare", startUrl: `${base}/fine-rare/`, _scan: scan("fine-rare") },
			{ key: "mickys", label: "Mickys", startUrl: `${base}/spirits/mickys/`, _scan: scan("mickys") },
		],
	};
}

module.exports = { createStore };
