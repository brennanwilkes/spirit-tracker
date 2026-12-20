"use strict";
const { isNonSpiritName } = require("../utils/nonspirit_names");
const { createWooStoreApiAdapter } = require("../platforms/woocommerce_store_api");

// Wow Liquor Discounter (Edmonton / Sherwood Park): ONE storefront serving both towns. WooCommerce, Store API by
// category slug. Whisky is four overlapping categories (note slug `whiskey` is labelled "Whisky" and slug `whisky`
// "WHISKY"): whiskey, whisky, scotch, bourbon-whiskey; the API dedups the union. Skus are UPC barcodes typed by
// hand: 11 digits (leading zero lost, 33% of rows), 12-14 digits (35%), spreadsheet-mangled `5.01E+12` (15%), or
// empty (17%). The platform keeps `id:<11 digits>` and turns every 12+ digit, mangled or empty one into a `u:`
// url-hash key (`skuFromPostId: false` stops empties becoming a fake CSPC); a `upc:` key needs a platform change.
// Two rows carry a short store code that zero-pads into a CSPC-shaped key (Crown Royal 750 `001487`). Price = the
// current (sale-aware) shown number; JSON-LD valueAddedTaxIncluded=false, no suffix. Not scraped: spirits filed
// only under LIQUEUR (Luxardo gin 50ml, Cachaca 51, Yukon Jack) and OTHER SPIRITS (soju, sake, RTD cocktails).
// Measured 2026-10-21: 236 whisky, 96 rum, 47 gin in stock.
function createStore(defaultUa) {
	const scan = (categorySlug) => createWooStoreApiAdapter({
		categorySlug,
		skuFromPostId: false,
		handTypedUpc: true,
		allowProduct: (it) => !isNonSpiritName(it.name),
	});
	const base = "https://wowliquordiscounter.ca/product-category";
	return {
		key: "wowliquor",
		region: "AB",
		name: "Wow Liquor Discounter",
		host: "wowliquordiscounter.ca",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", startUrl: `${base}/whiskey/`, _scan: scan("whiskey,whisky,scotch,bourbon-whiskey") },
			{ key: "rum", label: "Rum", startUrl: `${base}/rum/`, _scan: scan("rum") },
			{ key: "gin", label: "Gin", startUrl: `${base}/gin/`, _scan: scan("gin") },
		],
	};
}

module.exports = { createStore };
