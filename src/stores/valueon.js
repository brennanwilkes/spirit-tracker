"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// Value On Liquor (Vancouver, BC) — Barnet shop on its own host (the host selects the shop). Every row carries a
// real cspcid. The group is `Spirits` (mixed case); a second 2-row `SPIRITS` group (MINIS & MICKEYS: vermouth,
// a tequila gift pack) holds no whisky, rum or gin and is left out. Whisky is split five ways (no umbrella).
// Measured 2026-10-20: 289 live (184 whisky, 66 rum, 39 gin), 25 pages.
const HOST = "shop.valueonliquor.com";
const GROUP = "Spirits";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "valueon",
		region: "BC",
		name: "Value On Liquor",
		host: HOST,
		shopId: "11",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Scotch", "Scotch"),
			cat("rye", "Rye Whisky", "Rye Whisky"),
			cat("bourbon", "Bourbon", "Bourbon"),
			cat("irish", "Irish Whiskey", "Irish Whiskey"),
			cat("japanese", "Japanese Whiskey", "Japanese Whiskey"),
			cat("rum", "Rum", "Rum"),
			cat("gin", "Gin", "Gin"),
		],
	};
}

module.exports = { createStore };
