"use strict";
const { createWooStoreApiAdapter } = require("../platforms/woocommerce_store_api");

// Silver Springs Liquor Store (Calgary, AB). Moved off Barnet (shop.silverspringsls.com, API 404 since 2026-12-04) to
// WooCommerce on silverspringsls.com; the Store API is open and `sku` is the same Alberta code the Barnet feed carried
// (short ones unpadded, `984` → `000984` via the `id:` path). Categories are addressed by slug.
// Prices: the Store API gives only the shown price, GST included (cart 2026-12-22: tax $0), so the 5% is taken off. The
// shown price also seems to hold the bottle deposit (Alberta Premium $27.95 - $0.10, / 1.05 = the old Barnet net_price
// $26.52); that is left in.
// startUrls keep the Barnet-era values on purpose: the DB filename hashes them, so the existing files and their
// history carry over and merge's sku rematch migrates each listing to its new url.
const HOST = "silverspringsls.com";
const OLD_HOST = "shop.silverspringsls.com";

function createStore(defaultUa) {
	const start = (sub) => `https://${OLD_HOST}/?category=SPIRITS&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub, slug) => ({
		key,
		label,
		startUrl: start(sub),
		_scan: createWooStoreApiAdapter({ categorySlug: slug, skuFromPostId: false, gstIncluded: true }),
	});

	return {
		key: "silversprings",
		region: "AB",
		name: "Silver Springs Liquor",
		host: HOST,
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch-whisky", "Scotch Whisky", "SCOTCH WHISKY", "scotch-whisky"),
			cat("us-whiskey", "US Whiskey", "US WHISKEY", "us-whiskey"),
			cat("canadian-whiskey", "Canadian Whiskey", "CANADIAN WHISKEY", "canadian-whiskey"),
			cat("irish-whiskey", "Irish Whiskey", "IRISH WHISKEY", "irish-whiskey"),
			cat("world-whisky", "World Whisky", "WORLD WHISKY", "world-whisky"),
			cat("japanese-whisky", "Japanese Whisky", "JAPANESE WHISKY", "japanese-whisky"),
			cat("rum", "Rum", "RUM", "rum"),
			cat("gin", "Gin", "GIN", "gin"),
		],
	};
}

module.exports = { createStore };
