"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// 5 Vines Wildwood (Calgary, AB) — Barnet shop 529 on its own host (the host selects the shop). One of five
// 5 Vines shops tracked as SEPARATE stores because they price a product differently (see fivevinesvicpark.js).
// Same SPIRITS taxonomy as the sibling shops: one sub-category per whisky origin, plus Rum and Gin. Agave
// Spirits, Liqueur, Vodka and Cognac & Brandy are not tracked. Whisky Bourbon holds a Doc Swinsons Cognac and Gin
// two Sheringham gin liqueurs (hide candidates).
// Price: sale_price == net_price on every row, so the shown price is the pre-tax net_price we record.
// Measured 2026-10-21: 246 live (154 whisky, 45 rum, 47 gin), 22 pages.
const HOST = "wildwood.5vines.com";
const GROUP = "Spirits";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "fivevineswildwood",
		region: "AB",
		name: "5 Vines Wildwood",
		host: HOST,
		shopId: "529",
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
