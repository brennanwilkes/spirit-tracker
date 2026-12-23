"use strict";
const { isNonSpiritName } = require("../utils/nonspirit_names");
const { createWixAdapter } = require("../platforms/wix");

// Mixtale Liquor (Edmonton, AB): Wix Stores (src/platforms/wix.js). Measured 2026-12-11: 2,293 products; collections
// Whisky 68 in stock, Gin 21, Rum 18 (+ Cellar Collection 9 whisky also filed under Whisky). Collections are
// incomplete: ~47 more whiskies / rums / gins (Glenlivet 18, Woodford Reserve, Alberta Reserve ...) sit in no
// collection but "All Products", so those are name-classified. Hide candidates: Molson Canadian (read as whisky),
// Kanonkop Cape Blend Magnum, Fireball 6-pack. Prices show GST in (checkout
// 2026-12-11: GST $0), so the 5% is taken off.
const HOST = "www.mixtaleliquor.com";
const CLASSIFY = ["", "Cellar Collection"];

function scan(kind, direct) {
	return createWixAdapter({ host: HOST, kind, direct, classify: CLASSIFY, allowName: (n) => !isNonSpiritName(n), gstIncluded: true });
}

function createStore(defaultUa) {
	return {
		key: "mixtale",
		region: "AB",
		name: "Mixtale Liquor",
		host: HOST,
		ua: defaultUa,
		hostIntervalMs: 1000,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan("whisky", ["Whisky"]) },
			{ key: "rum", label: "Rum", _scan: scan("rum", ["Rum"]) },
			{ key: "gin", label: "Gin", _scan: scan("gin", ["Gin"]) },
		],
	};
}

module.exports = { createStore };
