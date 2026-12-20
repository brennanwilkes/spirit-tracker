"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// Cook St. Liquor (Victoria, BC) — Barnet shop on its own host (the host selects the shop). Every row carries a
// real cspcid. SPIRITS uses title-case buckets and has no umbrella whisky one: Single Malt (scotch), Whisky,
// Bourbon, Irish Whiskey, Japanese Whisky.
// Measured 2026-10-20: 130 live (78 whisky, 25 rum, 27 gin), 16 pages.
const HOST = "shop.cookstliquor.com";
const GROUP = "SPIRITS";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "cookstliquor",
		region: "BC",
		name: "Cook St. Liquor",
		host: HOST,
		shopId: "404",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("singlemalt", "Single Malt", "Single Malt"),
			cat("whisky", "Whisky", "Whisky"),
			cat("bourbon", "Bourbon", "Bourbon"),
			cat("irish", "Irish Whiskey", "Irish Whiskey"),
			cat("japanese", "Japanese Whisky", "Japanese Whisky"),
			cat("rum", "Rum", "Rum"),
			cat("gin", "Gin", "Gin"),
		],
	};
}

module.exports = { createStore };
