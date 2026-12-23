"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { arcFinderItems } = require("../utils/arc_finder");

// ARC Liquor Vernon Square (Vernon, BC) — its OWN store, separate from the tracked `arc` (Harvey Ave,
// Kelowna): the ARC shops price the same products differently (10% identical with Harvey Ave), so they are not
// merged. Barnet shop on its own host (the host selects the shop). Every row carries a real cspcid.
// Group is upper-case `SPIRITS` here (Harvey Ave uses `Spirits`): SCOTCH and WHISKY are separate buckets,
// RUM and GIN clean. SPIRITS OTHER (coolers, premixes, pisco, bitters) holds none of the three.
// Measured 2026-10-20: 297 live (178 whisky, 72 rum, 47 gin), 23 pages.
// The web shop hides bottles with fewer than 3 left: utils/arc_finder.js adds them from ARC's own stock list.
const HOST = "vernonsquare.armstrong.coop";
const GROUP = "SPIRITS";

function createStore(defaultUa) {
	const scan = (subCategory, finderCat) =>
		createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc", extraItems: arcFinderItems("vernon-square-mall", finderCat) });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub, finderCat) => ({ key, label, startUrl: start(sub), _scan: scan(sub, finderCat) });

	return {
		key: "arcvernonsquare",
		region: "BC",
		name: "ARC Liquor Vernon Square",
		host: HOST,
		shopId: "754",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Scotch", "SCOTCH", "SCOTCH"),
			cat("whisky", "Whisky", "WHISKY", "WHISKY"),
			cat("rum", "Rum", "RUM", "RUM"),
			cat("gin", "Gin", "GIN", "GIN"),
		],
	};
}

module.exports = { createStore };
