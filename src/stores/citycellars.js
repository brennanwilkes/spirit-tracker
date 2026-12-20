"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// City Cellars Liquor Store (Edmonton, AB) — Barnet shop 540 with NO working own host: its feed's item urls
// point at shoponline.citycellarsedmonton.com, which resolves but answers 502 Bad Gateway (2026-10-21), so the
// adapter uses the shared barnetnetwork.com (path shop id selects the shop) and rewrites each url to
// https://barnetnetwork.com/shop/540/products/<id>-<slug>, which serves the same product page (checked
// 2026-10-21). Any other url form throws, so a fixed own domain shows up as a failed scrape. Every row carries
// a cspcid; short ones zero-pad to a CSPC like every other store.
//
// SPIRITS is cleanly split: SCOTCH, RYE, BOURBON, WHISKEY (Irish, Canadian and local craft), RUM, GIN. RTD (17
// rows, incl. Crown Royal whisky sours), LIQUEURS, VODKA, TEQUILA and BRANDY are not tracked.
// Price: sale_price == net_price on every row, so the shown price is the pre-tax net_price we record.
// hostIntervalMs: barnetnetwork.com is shared with the other no-host Barnet shops (same 0.5 s as Angry Otter).
// Measured 2026-10-21: 166 live (106 whisky, 31 rum, 29 gin), 15 pages.
const HOST = "barnetnetwork.com";
const SHOP_ID = "540";
const GROUP = "SPIRITS";
const DEAD_PREFIX = "https://shoponline.citycellarsedmonton.com/products/";

function liveUrl(url) {
	if (!url.startsWith(DEAD_PREFIX)) throw new Error(`citycellars: unexpected item url ${url}`);
	return `https://${HOST}/shop/${SHOP_ID}/products/${url.slice(DEAD_PREFIX.length)}`;
}

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc", itemUrl: liveUrl });
	const start = (sub) => `https://${HOST}/shop/${SHOP_ID}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "citycellars",
		region: "AB",
		name: "City Cellars Liquor Store",
		host: HOST,
		shopId: SHOP_ID,
		hostIntervalMs: 500,
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Scotch", "SCOTCH"),
			cat("rye", "Rye", "RYE"),
			cat("bourbon", "Bourbon", "BOURBON"),
			cat("whiskey", "Whiskey", "WHISKEY"),
			cat("rum", "Rum", "RUM"),
			cat("gin", "Gin", "GIN"),
		],
	};
}

module.exports = { createStore };
