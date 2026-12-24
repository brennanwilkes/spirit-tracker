"use strict";
const { createWooStoreApiAdapter } = require("../platforms/woocommerce_store_api");

// Gull Liquor: WooCommerce Store API. Its HTML pages answer 429 unless read ~10 s apart, so do not go back to them.
// The bottle deposit is not in the API price. The DB filenames hash each startUrl, so keep those as they are.
function createStore(defaultUa) {
	const scan = (wooCategoryId) => createWooStoreApiAdapter({ wooCategoryId, skuFromPostId: false, thumbnailImages: true });
	const base = "https://gullliquorstore.com/product-category/spirits/";
	return {
		key: "gull",
		region: "BC",
		name: "Gull Liquor",
		host: "gullliquorstore.com",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", startUrl: `${base}?spirit_type=whisky`, _scan: scan(63) },
			{ key: "rum", label: "Rum", startUrl: `${base}?spirit_type=rum`, _scan: scan(103) },
			{ key: "gin", label: "Gin", startUrl: `${base}?spirit_type=gin`, _scan: scan(83) },
		],
	};
}

module.exports = { createStore };
