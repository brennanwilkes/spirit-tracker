"use strict";
const { createWixAdapter } = require("../platforms/wix");

// Maco Liquor (Okotoks, AB): Wix Stores (src/platforms/wix.js). Measured 2026-12-11: 2,333 products; the taxonomy is
// flat ("Spirits" 569 = whisky, rum, gin, vodka, tequila, liqueur together), so whisky / rum / gin are all
// name-classified from Spirits, GiftSpirits, On Sale and the no-collection products. The Liqueurs, Coolers and Beers
// collections are not scanned (Fireball, RTDs). Skus are mostly 6-digit CSPCs (~380 already tracked elsewhere).
// Hide candidates: Fireball variants, Black Fly / Tempo gin RTDs filed under Spirits. Price basis ambiguous (see the
// platform header): shown number.
const HOST = "www.macoliquor.com";
const CLASSIFY = ["Spirits", "GiftSpirits", "On Sale", ""];

function scan(kind) {
	return createWixAdapter({ host: HOST, kind, direct: [], classify: CLASSIFY });
}

function createStore(defaultUa) {
	return {
		key: "macoliquor",
		region: "AB",
		name: "Maco Liquor",
		host: HOST,
		ua: defaultUa,
		hostIntervalMs: 1000,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan("whisky") },
			{ key: "rum", label: "Rum", _scan: scan("rum") },
			{ key: "gin", label: "Gin", _scan: scan("gin") },
		],
	};
}

module.exports = { createStore };
