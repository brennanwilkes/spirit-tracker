"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Sutton Place Wine Merchant (Vancouver, BC) — Barnet shop on its own host (the host selects the shop). Every row
// carries a real cspcid. The group is `SPIRIT` (singular) and whisky is split by country: WHISKY SCOTCH,
// WHISKY CANADIAN, WHISKEY IRISH, WHISKY JAPANESE. Two country buckets are named SPIRIT_JAPAN (Hibiki, a
// whisky) and SPIRIT CANADA (Wayward gin / vodka), so each is fetched alone and filtered with barnetSpiritKind.
// Measured 2026-10-20: 77 live (50 whisky, 11 rum, 16 gin), 16 pages.
const HOST = "store.suttonplacewinemerchant.com";
const GROUP = "SPIRIT";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const sift = (subCategory) =>
		createBarnetAdapter({ category: GROUP, subCategory, allowItem: (p) => barnetSpiritKind(p) !== null, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });
	const mixed = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: sift(sub) });

	return {
		key: "suttonplace",
		region: "BC",
		name: "Sutton Place Wine Merchant",
		host: HOST,
		shopId: "124",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Whisky Scotch", "WHISKY SCOTCH"),
			cat("canadian", "Whisky Canadian", "WHISKY CANADIAN"),
			cat("irish", "Whiskey Irish", "WHISKEY IRISH"),
			cat("japanese", "Whisky Japanese", "WHISKY JAPANESE"),
			cat("rum", "Rum", "RUM"),
			cat("gin", "Gin", "GIN"),
			mixed("spiritjapan", "Spirit Japan (whisky)", "SPIRIT_JAPAN"),
			mixed("spiritcanada", "Spirit Canada (gin / whisky)", "SPIRIT CANADA"),
		],
	};
}

module.exports = { createStore };
