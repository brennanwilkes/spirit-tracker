"use strict";

const { createGulpScanner } = require("../platforms/gulp");

// Clayton Liquor Store (Surrey BC), gulp.tech client RSCL on the OLD API generation (no variant image, product-level
// images). Prices are pre-tax (checkout adds GST/PST/deposit). Whisky = tag `whiskey-scotch` (186 products 2026-11-06),
// rum 65, gin 32. Multi-size products (155 of 2,089) carry one real CSPC + price per size, so each in-stock variant
// is its own row with a `&variant=<sku>` discriminator (the page ignores it). Stock = quantity > 0 (owner 2026-12-11).
const SITE = "https://www.claytonliquorstore.ca";

const scanCategoryClayton = createGulpScanner({
	apiId: "5o4vcrr3nq",
	gulpStoreId: "RSCL",
	siteBase: `${SITE}/`,
	productUrl: (slug, v) => `${SITE}/product?store=RSCL&slug=${encodeURIComponent(slug)}&variant=${encodeURIComponent(v.sku)}`,
	variantImage: false,
	perVariant: true,
});

function createStore(defaultUa) {
	return {
		key: "clayton",
		region: "BC",
		name: "Clayton Liquor Store",
		host: "www.claytonliquorstore.ca",
		ua: defaultUa,
		scanCategory: scanCategoryClayton,
		categories: [
			{ key: "whisky", label: "Whisky", startUrl: `${SITE}/category/spirits/whiskey-scotch`, allTags: ["spirits", "whiskey-scotch"] },
			{ key: "rum", label: "Rum", startUrl: `${SITE}/category/spirits/rum`, allTags: ["spirits", "rum"] },
			{ key: "gin", label: "Gin", startUrl: `${SITE}/category/spirits/gin`, allTags: ["spirits", "gin"] },
		],
	};
}

module.exports = { createStore };
