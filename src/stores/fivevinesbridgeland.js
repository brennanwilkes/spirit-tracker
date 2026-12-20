"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// 5 Vines Bridgeland (Calgary, AB) — Barnet shop 608 on its own host (the host selects the shop). One of five
// 5 Vines shops tracked as SEPARATE stores because they price a product differently (see fivevinesvicpark.js);
// Bridgeland is the outlier (11-17% identical to the others). Same SPIRITS taxonomy as the sibling shops: one
// sub-category per whisky origin, plus Rum and Gin. Agave Spirits, Liqueur, Vodka and Cognac & Brandy are not
// tracked. Whisky Asia holds a Nakano UmeShu plum liqueur and Gin a Sheringham gin liqueur (hide candidates).
// Price: sale_price == net_price on every row, so the shown price is the pre-tax net_price we record.
// Measured 2026-10-21: 190 live (114 whisky, 38 rum, 38 gin), 19 pages.
const HOST = "bridgeland.5vines.com";
const GROUP = "Spirits";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "fivevinesbridgeland",
		region: "AB",
		name: "5 Vines Bridgeland",
		host: HOST,
		shopId: "608",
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
