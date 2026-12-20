"use strict";

const { createGulpScanner } = require("../platforms/gulp");

// My Liquor Store, Vancouver (gulp.tech client cl6agu3gsq, store BR) on the OLD API generation. The only storefront host is
// the preview host (myliquorstore.ca orders via Uber Eats). Whisky tag is the odd slug `whisk-e-y`. Prices are pre-tax.
// Product pages live under the store-id path prefix (`/BR/product/spirits/<slug>`). Per-variant rows (`&variant=<sku>` discriminator); stock = quantity > 0 (owner 2026-12-11).
const SITE = "https://myliquorstore.preview.gulp.tech/BR";

const scanCategoryMylsBr = createGulpScanner({
	apiId: "cl6agu3gsq",
	gulpStoreId: "BR",
	siteBase: `${SITE}/`,
	productUrl: (slug, v) => `${SITE}/product/spirits/${encodeURIComponent(slug)}?variant=${encodeURIComponent(v.sku)}`,
	variantImage: false,
	perVariant: true,
});

function createStore(defaultUa) {
	return {
		key: "mylsbr",
		region: "BC",
		name: "My Liquor Store BR",
		host: "myliquorstore.preview.gulp.tech",
		ua: defaultUa,
		scanCategory: scanCategoryMylsBr,
		categories: [
			{ key: "whisky", label: "Whisky", startUrl: `${SITE}/category/spirits/whisk-e-y`, allTags: ["spirits", "whisk-e-y"] },
			{ key: "rum", label: "Rum", startUrl: `${SITE}/category/spirits/rum`, allTags: ["spirits", "rum"] },
			{ key: "gin", label: "Gin", startUrl: `${SITE}/category/spirits/gin`, allTags: ["spirits", "gin"] },
		],
	};
}

module.exports = { createStore };
