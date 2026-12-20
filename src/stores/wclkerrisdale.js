"use strict";

const { createGulpScanner } = require("../platforms/gulp");

// West Coast Liquor Kerrisdale (gulp.tech store WB); same API/host as wclfraser (sameday.city endpoint). Pre-tax prices; per-variant
// rows; stock = quantity > 0. No `canadian-whisky` / `american-bourbon` tag here (checked 2026-12-11). `premium-spirits` (28) mixes
// whisky with mezcal / tequila / port: scraped, leaks are hide candidates.
const SITE = "https://www.westcoastliquor.com/WB";

const scanCategoryWclKerrisdale = createGulpScanner({
	apiUrl: "https://storefront-api-wcl.sameday.city/graphql",
	brandFromSlug: true,
	gulpStoreId: "WB",
	siteBase: `${SITE}/`,
	productUrl: (slug, v, tags) => `${SITE}/product/${tags.join("/")}/${encodeURIComponent(slug)}?variant=${encodeURIComponent(v.sku)}`,
	variantImage: false,
	perVariant: true,
});

function createStore(defaultUa) {
	return {
		key: "wclkerrisdale",
		region: "BC",
		name: "West Coast Liquor Kerrisdale",
		host: "www.westcoastliquor.com",
		ua: defaultUa,
		scanCategory: scanCategoryWclKerrisdale,
		categories: [
			{ key: "scotch", label: "Scotch", startUrl: `${SITE}/category/spirits/scotch`, allTags: ["spirits", "scotch"] },
			{ key: "whiskywhiskey", label: "Whisky / Whiskey", startUrl: `${SITE}/category/spirits/whisky-whiskey`, allTags: ["spirits", "whisky-whiskey"] },
			{ key: "premium", label: "Premium Spirits", startUrl: `${SITE}/category/spirits/premium-spirits`, allTags: ["spirits", "premium-spirits"] },
			{ key: "rum", label: "Rum", startUrl: `${SITE}/category/spirits/rum`, allTags: ["spirits", "rum"] },
			{ key: "gin", label: "Gin", startUrl: `${SITE}/category/spirits/gin`, allTags: ["spirits", "gin"] },
		],
	};
}

module.exports = { createStore };
