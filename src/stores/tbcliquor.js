"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { isNonSpiritName } = require("../utils/nonspirit_names");

// TBC Liquor Merchants (Lake Country, BC) — Barnet shop on its own host (the host selects the shop). Every row
// carries a real cspcid. SPIRITS: SCOTCH and WHISKEY are separate buckets (no umbrella), RUM and GIN clean.
// Measured 2026-10-20: 354 live (210 whisky, 75 rum, 69 gin), 27 pages.
const HOST = "shop.tbcliquor.ca";
const GROUP = "SPIRITS";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc", allowItem: (p) => !isNonSpiritName(p.description) });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "tbcliquor",
		region: "BC",
		name: "TBC Liquor Merchants",
		host: HOST,
		shopId: "421",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [cat("scotch", "Scotch", "SCOTCH"), cat("whiskey", "Whiskey", "WHISKEY"), cat("rum", "Rum", "RUM"), cat("gin", "Gin", "GIN")],
	};
}

module.exports = { createStore };
