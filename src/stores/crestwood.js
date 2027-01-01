"use strict";
const { createWooStoreApiAdapter } = require("../platforms/woocommerce_store_api");

// Crestwood Fine Wines & Spirits (Edmonton): WooCommerce, Store API by category slug. The store HIDES out-of-stock
// products (444 of 444 spirits rows are in stock), so a sellout is a removal, never a flagged row. Skus are 6-digit
// AGLC-style codes (a few mini / set rows carry 4-7 digits). Shown prices are taken as GST-in, like Silver Springs:
// the cart adds $0 tax for an Alberta address (2027-01-01) and nearly every price ends in .85, as at Bin 104. Whisky is
// split over five sibling categories (scotch, American, Canadian, Irish, other); a sixth, LIQUEUR > WHISKY (Drambuie, Glayva, Old Pulteney Stroma), is liqueur and is left out.
// Measured 2026-10-21: 210 whisky, 57 rum, 43 gin live.
function createStore(defaultUa) {
	const scan = (categorySlug) => createWooStoreApiAdapter({
		categorySlug,
		skuFromPostId: false,
		gstIncluded: true,
	});
	const base = "https://crestwoodfinewines.com/product-category/spirits";
	return {
		key: "crestwood",
		region: "AB",
		name: "Crestwood Fine Wines & Spirits",
		host: "crestwoodfinewines.com",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{
				key: "whisky",
				label: "Whisky",
				startUrl: `${base}/whisky-scotch/`,
				_scan: scan("whisky-scotch,whiskey-american,whisky-canadian,whiskey-irish,whisky-other"),
			},
			{ key: "rum", label: "Rum", startUrl: `${base}/rum-amber-dark/`, _scan: scan("rum-amber-dark,rum-flavoured,rum-light,rum-white") },
			{ key: "gin", label: "Gin", startUrl: `${base}/gin/`, _scan: scan("gin") },
		],
	};
}

module.exports = { createStore };
