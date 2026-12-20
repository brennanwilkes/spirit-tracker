"use strict";
const { createWooStoreApiAdapter } = require("../platforms/woocommerce_store_api");
const { isNonSpiritName } = require("../utils/nonspirit_names");

// Hinton Liquor Store (Hinton): WooCommerce, Store API by category slug (the slugs are truncated: whisky-ameri,
// whisky-sc-sm ...). Out-of-stock products are HIDDEN by the store (979 of 979 spirits rows in stock), so a sellout
// is a removal. Skus are 6-digit AGLC-style codes on every row. Price = the shown number (JSON-LD
// valueAddedTaxIncluded=false, no suffix). Whisky is split over six sibling categories under SPIRITS. Not scraped:
// GIFT PACKS (22 rows, about half whisky brand packs: Crown Royal, Maker's Mark, Gretzky) and ON SALE (a view of
// the same products plus wine).
// Measured 2026-10-21: 303 whisky, 195 rum, 53 gin live.
function createStore(defaultUa) {
	const scan = (categorySlug) => createWooStoreApiAdapter({
		categorySlug,
		skuFromPostId: false,
		allowProduct: (it) => !isNonSpiritName(it.name),
	});
	const base = "https://hintonliquorstore.ca/product-category/spirits";
	return {
		key: "hintonliquor",
		region: "AB",
		name: "Hinton Liquor Store",
		host: "hintonliquorstore.ca",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{
				key: "whisky",
				label: "Whisky",
				startUrl: `${base}/whisky-canad/`,
				_scan: scan("whisky-ameri,whisky-canad,whisky-irish,whisky-other,whisky-sc-bld,whisky-sc-sm"),
			},
			{ key: "rum", label: "Rum", startUrl: `${base}/rum-dark/`, _scan: scan("rum-dark,rum-flavoured,rum-light,rum-white") },
			{ key: "gin", label: "Gin", startUrl: `${base}/gin/`, _scan: scan("gin") },
		],
	};
}

module.exports = { createStore };
