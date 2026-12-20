"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// Sapperton Liquor Store (New Westminster, BC) — Barnet shop 452. No own host exists (DNS probes
// and web search 2026-10-20), so it scrapes through the shared barnetnetwork.com, where the path id
// selects the shop. Group SPIRITS: WHISKEY and SCOTCH are separate sub-categories, both scraped.
// SPIRITS OTHER (brandy, vermouth, absinthe) and ASIAN SPIRITS (soju) hold no whisky / rum / gin.
// The shop's POS names carry a trailing " skip" marker (8 rows, all real CSPCs, none duplicated), stripped via `itemName`.
// Measured 2026-10-20: 58 live (whiskey 23, scotch 8, rum 16, gin 11), 9 pages.
const HOST = "barnetnetwork.com";

function createStore(defaultUa) {
	const start = (sub) => `https://${HOST}/shop/452-142/products?category=SPIRITS&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({
		key,
		label,
		startUrl: start(sub),
		_scan: createBarnetAdapter({ category: "SPIRITS", subCategory: sub, sortBy: "name_asc", itemName: (n) => n.replace(/ skip$/i, "") }),
	});

	return {
		key: "sappertonliquor",
		region: "BC",
		name: "Sapperton Liquor",
		host: HOST,
		shopId: "452",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("whiskey", "Whiskey", "WHISKEY"),
			cat("scotch", "Scotch", "SCOTCH"),
			cat("rum", "Rum", "RUM"),
			cat("gin", "Gin", "GIN"),
		],
	};
}

module.exports = { createStore };
