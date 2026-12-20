"use strict";
const { isNonSpiritName } = require("../utils/nonspirit_names");
const { createIordersAdapter } = require("../platforms/iorders");

// Evolution Liquor (Edmonton, AB): iOrders tenant 5014. Menu measured 2026-12-11: SCOTCH 97, WHISKEY 137, IRISH
// WHISKEY 16, RUM 108, GIN 55 (+ MINIATURES 33, not scraped). Every item reads `is_available` and the flag has
// never been seen to move, so it is a weak stock signal. Price is pre-tax (AB GST listed in `applicable_taxes`).
function scan(categoryTitles) {
	return createIordersAdapter({ slug: "evolution-liquor-edmonton-5014", categoryTitles, allowName: (n) => !isNonSpiritName(n) });
}

function createStore(defaultUa) {
	return {
		key: "evolutionliquor",
		region: "AB",
		name: "Evolution Liquor",
		host: "orders.iorders.online",
		ua: defaultUa,
		hostIntervalMs: 500,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan(["WHISKEY", "IRISH WHISKEY"]) },
			{ key: "scotch", label: "Scotch", _scan: scan(["SCOTCH"]) },
			{ key: "rum", label: "Rum", _scan: scan(["RUM"]) },
			{ key: "gin", label: "Gin", _scan: scan(["GIN"]) },
		],
	};
}

module.exports = { createStore };
