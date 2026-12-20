"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// 5 Vines Vic Park (Calgary, AB; the storefront's own title is "5 Vines Keynote") — Barnet shop 392 on its own
// host (the host selects the shop). One of five 5 Vines shops tracked as SEPARATE stores because they price a
// product differently (store-hunt 2026-10-16: 37-49% identical between four of them, Bridgeland 11-17%).
// Every row carries a cspcid; short ones zero-pad to a CSPC like every other store.
//
// SPIRITS is cleanly split, so each whisky sub-category is its own scrape: Whisky Scotch / Bourbon / Canada /
// USA / Ireland / Asia / Europe, plus Rum and Gin. Agave Spirits, Liqueur, Vodka and Cognac & Brandy are not
// tracked. Gin holds two Sheringham gin liqueurs and a Bornholmer Akvavit (hide candidates).
// Price: `SHOP_CONFIG.net_prices` is false, yet sale_price == net_price on every row, so the shown price is
// the pre-tax net_price we record.
// Measured 2026-10-21: 243 live (166 whisky, 38 rum, 39 gin), 20 pages.
const HOST = "vicpark.5vines.com";
const GROUP = "Spirits";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "fivevinesvicpark",
		region: "AB",
		name: "5 Vines Vic Park",
		host: HOST,
		shopId: "392",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Whisky Scotch", "Whisky Scotch"),
			cat("bourbon", "Whisky Bourbon", "Whisky Bourbon"),
			cat("canada", "Whisky Canada", "Whisky Canada"),
			cat("usa", "Whisky USA", "Whisky USA"),
			cat("ireland", "Whisky Ireland", "Whisky Ireland"),
			cat("asia", "Whisky Asia", "Whisky Asia"),
			cat("europe", "Whisky Europe", "Whisky Europe"),
			cat("rum", "Rum", "Rum"),
			cat("gin", "Gin", "Gin"),
		],
	};
}

module.exports = { createStore };
