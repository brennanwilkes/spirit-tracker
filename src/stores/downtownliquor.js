"use strict";
const { createWixAdapter } = require("../platforms/wix");

// Downtown Liquor (Edmonton, AB): Wix Stores (src/platforms/wix.js). Measured 2026-12-11: 928 products; whisky is
// filed by origin (Scotch / Canada / United States / Irish / Japan), plus Rum and Gin collections. A flat "Spirits"
// and "Gift Set" collection hold more of each, so those are name-classified. Collection `numberOfProducts` is
// stale (negative values), only product membership is used. Hide candidates: Malibu flavours, Fireball party
// bucket, Forty Creek old-fashioned kit. Price basis ambiguous (see the platform header): shown number.
// Skus are UPCs (`upc:`), no overlap with any tracked store at build time.
const HOST = "www.downtownliquor.ca";
const WHISKY = ["Whisky - Scotch", "Whisky - Canada", "Whisky - United States", "Whisky - Irish", "Whisky - Japan"];
const CLASSIFY = ["Spirits", "Gift Set"];

function scan(kind, direct) {
	return createWixAdapter({ host: HOST, kind, direct, classify: CLASSIFY });
}

function createStore(defaultUa) {
	return {
		key: "downtownliquor",
		region: "AB",
		name: "Downtown Liquor",
		host: HOST,
		ua: defaultUa,
		hostIntervalMs: 1000,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan("whisky", WHISKY) },
			{ key: "rum", label: "Rum", _scan: scan("rum", ["Rum"]) },
			{ key: "gin", label: "Gin", _scan: scan("gin", ["Gin"]) },
		],
	};
}

module.exports = { createStore };
