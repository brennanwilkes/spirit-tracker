"use strict";

const { createGulpScanner } = require("../platforms/gulp");

// Marine Gateway Liquor, Vancouver (gulp.tech client hcnrbmzlgq, store RSMG). Catalog frozen since early Sept 2026 (owner: build
// anyway). Urls exist only on the preview host. Whisky tag is `whiskey-scotch` (118 products 2026-12-11). Pre-tax; per-variant
// rows; stock = quantity > 0.
const SITE = "https://marinegateway.preview.gulp.tech";

const scanCategoryMarineGateway = createGulpScanner({
	apiId: "hcnrbmzlgq",
	gulpStoreId: "RSMG",
	siteBase: `${SITE}/`,
	productUrl: (slug, v) => `${SITE}/product?store=RSMG&slug=${encodeURIComponent(slug)}&variant=${encodeURIComponent(v.sku)}`,
	variantImage: false,
	perVariant: true,
});

function createStore(defaultUa) {
	return {
		key: "marinegateway",
		region: "BC",
		name: "Marine Gateway Liquor",
		host: "marinegateway.preview.gulp.tech",
		ua: defaultUa,
		scanCategory: scanCategoryMarineGateway,
		categories: [
			{ key: "whisky", label: "Whisky", startUrl: `${SITE}/category/spirits/whiskey-scotch`, allTags: ["spirits", "whiskey-scotch"] },
			{ key: "rum", label: "Rum", startUrl: `${SITE}/category/spirits/rum`, allTags: ["spirits", "rum"] },
			{ key: "gin", label: "Gin", startUrl: `${SITE}/category/spirits/gin`, allTags: ["spirits", "gin"] },
		],
	};
}

module.exports = { createStore };
