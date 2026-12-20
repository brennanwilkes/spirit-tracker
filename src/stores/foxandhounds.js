"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// Fox & Hounds Liquor (Aldergrove, BC) — Barnet shop on its own host, `foxliquor.ca` (the host selects the
// shop). Every row carries a real cspcid. SPIRITS: WHISKY and SCOTCH are separate buckets (no umbrella), RUM
// and GIN clean. SHOT (shooters), READY TO SERVE, OTHER LIQUOR (absinthe) and a 1-row SPIRITS bucket are not tracked.
// Measured 2026-10-20: 239 live (148 whisky, 68 rum, 23 gin), 25 pages (the completeness re-sweep fired on
// Whisky and Rum, 1 row short each).
const HOST = "foxliquor.ca";
const GROUP = "SPIRITS";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "foxandhounds",
		region: "BC",
		name: "Fox & Hounds Liquor",
		host: HOST,
		shopId: "63",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [cat("scotch", "Scotch", "SCOTCH"), cat("whisky", "Whisky", "WHISKY"), cat("rum", "Rum", "RUM"), cat("gin", "Gin", "GIN")],
	};
}

module.exports = { createStore };
