"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Hope Liquor Store (Hope, BC) — Barnet shop 766. hopeliquor.com is a brochure site with no shop
// links and no Barnet host exists (DNS probes and web search 2026-10-20), so it scrapes through the
// shared barnetnetwork.com, where the path id selects the shop. Group "Liquor" (mixed case) splits
// whisky THREE ways: Whiskey, Scotch and Whisky are distinct sub-categories, all scraped. Mickeys
// (375 / 200 ml halves) is classified by barnetSpiritKind; Shooters (50 ml, flavoured whiskey,
// gift packs) is not scraped. Group "Single" holds single cans of beer / RTD.
// Measured 2026-10-20: 103 live (whiskey 22, scotch 33, whisky 15, rum 8, gin 12, mickeys 13), 23
// pages; the API also returns 311 sold-out rows of 594. Low movement: 10 of 587 rows changed stock
// in the 10.5 days before this measurement. Shows sale_price = net_price x 1.15; the platform keeps net_price.
const HOST = "barnetnetwork.com";

function createStore(defaultUa) {
	const start = (sub) => `https://${HOST}/shop/766-374/products?category=Liquor&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub, allowItem) => ({
		key,
		label,
		startUrl: start(sub),
		_scan: createBarnetAdapter({ category: "Liquor", subCategory: sub, allowItem, sortBy: "name_asc" }),
	});

	return {
		key: "hopeliquor",
		region: "BC",
		name: "Hope Liquor",
		host: HOST,
		shopId: "766",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("whiskey", "Whiskey", "Whiskey"),
			cat("scotch", "Scotch", "Scotch"),
			cat("whisky", "Whisky", "Whisky"),
			cat("rum", "Rum", "Rum"),
			cat("gin", "Gin", "Gin"),
			cat("mickeys", "Mickeys", "Mickeys", (p) => barnetSpiritKind(p) !== null),
		],
	};
}

module.exports = { createStore };
