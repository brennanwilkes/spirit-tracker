"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// Baseline Wine & Spirits (Sherwood Park, AB) — Barnet shop 429 on its own host (the host selects the shop).
// Every row carries a cspcid. SPIRITS has no whisky umbrella: Scotch, Bourbon, Rye, Whiskey and Irish are
// separate sub-categories, plus Rum and Gin. Leaks (hide candidates): Bridgeland Espresso Martini (Whiskey) and
// Old Fashioned (Bourbon) RTDs, a pisco (Gin).
// Price: sale_price == net_price on every row, so the shown price is the pre-tax net_price we record.
// Measured 2026-10-21: 128 live (90 whisky, 24 rum, 14 gin), 16 pages.
const HOST = "shop.baselinewine.com";
const GROUP = "Spirits";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "baseline",
		region: "AB",
		name: "Baseline Wine & Spirits",
		host: HOST,
		shopId: "429",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Scotch", "Scotch"),
			cat("bourbon", "Bourbon", "Bourbon"),
			cat("rye", "Rye", "Rye"),
			cat("whiskey", "Whiskey", "Whiskey"),
			cat("irish", "Irish", "Irish"),
			cat("rum", "Rum", "Rum"),
			cat("gin", "Gin", "Gin"),
		],
	};
}

module.exports = { createStore };
