"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// Burrard Liquor Store (2401 Burrard St, Vancouver, BC) — Barnet shop 91 with NO own host, so it uses the
// shared barnetnetwork.com (the path shop id selects the shop; item urls are
// https://barnetnetwork.com/shop/91-95/products/<id>-<name>). Every row carries a real cspcid.
//
// SPIRITS carries one whisky bucket, named exactly `WHISK(E)Y` (scotch and bourbon included), plus RUM and GIN.
// The rest (TEQUILA, VODKA, LIQUEUR, BRANDY, COOLERS, SPIRITS ASIAN) is not tracked.
// Measured 2026-10-20: 207 live (148 whisky, 28 rum, 31 gin), 15 pages.
const HOST = "barnetnetwork.com";
const SHOP_ID = "91";
const GROUP = "SPIRITS";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/shop/${SHOP_ID}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "burrard",
		region: "BC",
		name: "Burrard Liquor Store",
		host: HOST,
		shopId: SHOP_ID,
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [cat("whisky", "Whisky", "WHISK(E)Y"), cat("rum", "Rum", "RUM"), cat("gin", "Gin", "GIN")],
	};
}

module.exports = { createStore };
