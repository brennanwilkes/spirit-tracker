"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { arcFinderItems } = require("../utils/arc_finder");

// ARC Liquor Revelstoke (BC) — Barnet shop 645 on its own host (the host selects the shop, the path
// id is ignored). A separate store from the tracked `arc` (Harvey Ave, Kelowna, 644): ARC shops
// price differently (10% of shared products match). Same taxonomy as `arc.js`: group "Spirits" with
// clean Whiskey / Scotch / Rum / Gin sub-categories (Liqueor [sic], Vodka, Tequila, Brandy, Cognac
// and 2 Other Spirits are not scraped). Measured 2026-10-20: 137 live (whiskey 48, scotch 26, rum 27,
// gin 36), 11 pages. Two Monashee rows carry a 12-digit UPC as cspcid, so their sku is the row id
// (`id:<rowid>`), not a cross-store CSPC. The web shop hides bottles with fewer than 3 left:
// utils/arc_finder.js adds them from ARC's own stock list.
const HOST = "revelstoke.armstrong.coop";

function createStore(defaultUa) {
	const start = (sub) => `https://${HOST}/products?category=Spirits&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub, finderCat) => ({
		key,
		label,
		startUrl: start(sub),
		_scan: createBarnetAdapter({ category: "Spirits", subCategory: sub, sortBy: "name_asc", extraItems: arcFinderItems("revelstoke", finderCat) }),
	});

	return {
		key: "arcrevelstoke",
		region: "BC",
		name: "ARC Revelstoke",
		host: HOST,
		shopId: "645",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("whiskey", "Whiskey", "Whiskey", "WHISKY"),
			cat("scotch", "Scotch", "Scotch", "SCOTCH"),
			cat("rum", "Rum", "Rum", "RUM"),
			cat("gin", "Gin", "Gin", "GIN"),
		],
	};
}

module.exports = { createStore };
