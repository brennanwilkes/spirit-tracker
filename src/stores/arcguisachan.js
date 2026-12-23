"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { arcFinderItems } = require("../utils/arc_finder");

// ARC Liquor Kelowna Guisachan (Kelowna, BC) — its OWN store, separate from the tracked `arc` (Harvey Ave,
// Kelowna): the ARC shops price the same products differently, so they are not merged. Barnet shop on its own host
// (the host selects the shop). Every row carries a real cspcid. Group `Spirits` (as at Harvey Ave): Scotch
// and Whiskey are separate buckets, Rum and Gin clean. `Other Spirits` (soju, grappa, armagnac, premixes) holds none of the three.
// Measured 2026-10-20: 257 live (148 whisky, 64 rum, 45 gin), 20 pages.
// The web shop hides bottles with fewer than 3 left: utils/arc_finder.js adds them from ARC's own stock list.
const HOST = "kelownaguisachanvillage.armstrong.coop";
const GROUP = "Spirits";

function createStore(defaultUa) {
	const scan = (subCategory, finderCat) =>
		createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc", extraItems: arcFinderItems("guisachan", finderCat) });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub, finderCat) => ({ key, label, startUrl: start(sub), _scan: scan(sub, finderCat) });

	return {
		key: "arcguisachan",
		region: "BC",
		name: "ARC Liquor Kelowna Guisachan",
		host: HOST,
		shopId: "630",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Scotch", "Scotch", "SCOTCH"),
			cat("whiskey", "Whiskey", "Whiskey", "WHISKY"),
			cat("rum", "Rum", "Rum", "RUM"),
			cat("gin", "Gin", "Gin", "GIN"),
		],
	};
}

module.exports = { createStore };
