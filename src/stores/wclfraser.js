"use strict";

const { createGulpScanner } = require("../platforms/gulp");

// West Coast Liquor Fraser St (gulp.tech store FR). WCL moved off the production-storefront-api-<id> Cloud Run host to
// storefront-api-wcl.sameday.city (2026-12-11; the 2026-11 client id jphszuadlq now 404s). Prices are pre-tax; per-variant rows;
// stock = quantity > 0. Whisky is split over four tags; no `premium-spirits` tag at Fraser (checked 2026-12-11).
const SITE = "https://www.westcoastliquor.com/FR";

const scanCategoryWclFraser = createGulpScanner({
	apiUrl: "https://storefront-api-wcl.sameday.city/graphql",
	brandFromSlug: true,
	gulpStoreId: "FR",
	siteBase: `${SITE}/`,
	productUrl: (slug, v, tags) => `${SITE}/product/${tags.join("/")}/${encodeURIComponent(slug)}?variant=${encodeURIComponent(v.sku)}`,
	variantImage: false,
	perVariant: true,
});

function createStore(defaultUa) {
	return {
		key: "wclfraser",
		region: "BC",
		name: "West Coast Liquor Fraser",
		host: "www.westcoastliquor.com",
		ua: defaultUa,
		scanCategory: scanCategoryWclFraser,
		categories: [
			{ key: "scotch", label: "Scotch", startUrl: `${SITE}/category/spirits/scotch`, allTags: ["spirits", "scotch"] },
			{ key: "canadianwhisky", label: "Canadian Whisky", startUrl: `${SITE}/category/spirits/canadian-whisky`, allTags: ["spirits", "canadian-whisky"] },
			{ key: "whiskywhiskey", label: "Whisky / Whiskey", startUrl: `${SITE}/category/spirits/whisky-whiskey`, allTags: ["spirits", "whisky-whiskey"] },
			{ key: "bourbon", label: "American Bourbon", startUrl: `${SITE}/category/spirits/american-bourbon`, allTags: ["spirits", "american-bourbon"] },
			{ key: "rum", label: "Rum", startUrl: `${SITE}/category/spirits/rum`, allTags: ["spirits", "rum"] },
			{ key: "gin", label: "Gin", startUrl: `${SITE}/category/spirits/gin`, allTags: ["spirits", "gin"] },
		],
	};
}

module.exports = { createStore };
