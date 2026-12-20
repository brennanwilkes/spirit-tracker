"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// King Edward Liquor Store (Port Alberni, BC) — Barnet shop 576. kingedwardliquor.com is behind a
// DataDome wall and no Barnet host exists (DNS probes and web search 2026-10-20), so it scrapes
// through the shared barnetnetwork.com, where the path id selects the shop. Group SPIRITS carries
// "SP "-prefixed sub-categories: SP WHISKEY / SP RUM / SP GIN are clean; SP MICKY (375 / 200 ml
// halves) is classified by barnetSpiritKind. SP MINI (50 ml shots) is not scraped.
// Measured 2026-10-20: 175 live (whiskey 91, rum 46, gin 21, micky 17), 19 pages.
const HOST = "barnetnetwork.com";

function createStore(defaultUa) {
	const start = (sub) => `https://${HOST}/shop/576-243/products?category=SPIRITS&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub, allowItem) => ({
		key,
		label,
		startUrl: start(sub),
		_scan: createBarnetAdapter({ category: "SPIRITS", subCategory: sub, allowItem, sortBy: "name_asc" }),
	});

	return {
		key: "kingedward",
		region: "BC",
		name: "King Edward Liquor",
		host: HOST,
		shopId: "576",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("whiskey", "Whiskey", "SP WHISKEY"),
			cat("rum", "Rum", "SP RUM"),
			cat("gin", "Gin", "SP GIN"),
			cat("micky", "Mickeys", "SP MICKY", (p) => barnetSpiritKind(p) !== null),
		],
	};
}

module.exports = { createStore };
