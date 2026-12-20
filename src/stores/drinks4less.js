"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// Drinks 4 Less (Burnaby, BC) — Barnet shop 763. No own host exists (drinks4less.ca is a
// brochure site; DNS probes and web search 2026-10-20), so it scrapes through the shared
// barnetnetwork.com, where the path id selects the shop. Group SPIRITS has one WHISKEY
// sub-category that already holds scotch and world whisky (no SCOTCH sub-category).
// Measured 2026-10-20: 192 live (whiskey 118, rum 47, gin 27), 26 pages. The API also returns sold-out
// rows (244 of the 618 SPIRITS rows; ~130 distinct W/R/G products), which are never tracked as live.
const HOST = "barnetnetwork.com";

function createStore(defaultUa) {
	const start = (sub) => `https://${HOST}/shop/763-371/products?category=SPIRITS&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({
		key,
		label,
		startUrl: start(sub),
		_scan: createBarnetAdapter({ category: "SPIRITS", subCategory: sub, sortBy: "name_asc" }),
	});

	return {
		key: "drinks4less",
		region: "BC",
		name: "Drinks 4 Less",
		host: HOST,
		shopId: "763",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [cat("whiskey", "Whiskey", "WHISKEY"), cat("rum", "Rum", "RUM"), cat("gin", "Gin", "GIN")],
	};
}

module.exports = { createStore };
