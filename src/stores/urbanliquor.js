"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// Urban Liquor (Kelowna, BC) — Barnet shop on its own host (the host selects the shop). Every row carries a
// real cspcid. Group `Spirits` (mixed case; the shop also has `WINE` / `Wine` / `Wine (BC)` groups): Whiskey and
// Scotch are separate buckets, Rum and Gin clean. `Other Spirits` (bitters, shochu) holds none of the three.
// Measured 2026-10-20: 275 live (152 whisky, 56 rum, 67 gin), 20 pages.
const HOST = "shop.urbanliquor.ca";
const GROUP = "Spirits";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "urbanliquor",
		region: "BC",
		name: "Urban Liquor",
		host: HOST,
		shopId: "327",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [cat("scotch", "Scotch", "Scotch"), cat("whiskey", "Whiskey", "Whiskey"), cat("rum", "Rum", "Rum"), cat("gin", "Gin", "Gin")],
	};
}

module.exports = { createStore };
