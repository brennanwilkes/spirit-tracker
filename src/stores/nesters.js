"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// Nesters Liquor (Whistler, BC) — Barnet shop on its own host (the host selects the shop). Every row carries a
// real cspcid. Whisky is split four ways inside SPIRITS (no umbrella sub-category); the other SPIRITS
// buckets (TEQUILA/MEZCAL, VODKA, COGNAC/ARMAGNAC, SHERRY/BRANDY) are not tracked, and liqueurs live in their
// own LIQUEURS group.
// Measured 2026-10-20: 215 live (138 whisky, 33 rum, 44 gin), 19 pages.
const HOST = "shop.nestersliquor.com";
const GROUP = "SPIRITS";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "nesters",
		region: "BC",
		name: "Nesters Liquor",
		host: HOST,
		shopId: "578",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Whiskey - Scotch", "WHISKEY - SCOTCH"),
			cat("canadaus", "Whisky Canada / US", "WHISKY CANADA/US"),
			cat("irish", "Whiskey - Irish", "WHISKEY - IRISH"),
			cat("japan", "Whiskey - Japan", "WHISKEY - JAPAN"),
			cat("rum", "Rum", "RUM"),
			cat("gin", "Gin", "GIN"),
		],
	};
}

module.exports = { createStore };
