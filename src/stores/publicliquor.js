"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// Public Liquor (Kelowna, BC) — Barnet shop on its own host (the host selects the shop). Every row carries a
// real cspcid. The spirits group is called `Liquor` here (not SPIRITS) and scotch shares a single
// `Whiskey/Scotch` bucket with every other whisky. `Misc Spirits` (soju, makgeolli, sake, Jagermeister,
// margaritas) holds no whisky, rum or gin.
// Measured 2026-10-20: 249 live (157 whisky, 49 rum, 43 gin), 22 pages.
const HOST = "store.publicliquor.com";
const GROUP = "Liquor";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "publicliquor",
		region: "BC",
		name: "Public Liquor",
		host: HOST,
		shopId: "385",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [cat("whiskey", "Whiskey / Scotch", "Whiskey/Scotch"), cat("rum", "Rum", "Rum"), cat("gin", "Gin", "Gin")],
	};
}

module.exports = { createStore };
