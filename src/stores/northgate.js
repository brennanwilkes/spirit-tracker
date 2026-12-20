"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Northgate Liquor Store (Metral Dr, Nanaimo, BC) — Barnet shop 180 with NO working own host: its feed's
// item urls point at store.northgatelrs.ca, which no longer resolves (NXDOMAIN), so the adapter uses the
// shared barnetnetwork.com (path shop id selects the shop) and rewrites each url to
// https://barnetnetwork.com/shop/180/products/<id>-<slug>, which serves the same product page (checked
// 2026-10-21). Any other url form throws, so a fixed own domain shows up as a failed scrape. Every row
// carries a real cspcid.
//
// SPIRITS: SCOTCH, WHISKEY, RUM, GIN are clean. MICKEYS (375 ml halves) and MINI'S (50 / 200 ml) mix every
// spirit, liqueur and shooter, so each is fetched alone and filtered with barnetSpiritKind.
// Measured 2026-10-20: 242 live (130 whisky, 68 rum, 44 gin), of which 33 from MICKEYS / MINI'S; 26 pages.
const HOST = "barnetnetwork.com";
const SHOP_ID = "180";
const GROUP = "SPIRITS";
const DEAD_PREFIX = "https://store.northgatelrs.ca/products/";

function liveUrl(url) {
	if (!url.startsWith(DEAD_PREFIX)) throw new Error(`northgate: unexpected item url ${url}`);
	return `https://${HOST}/shop/${SHOP_ID}/products/${url.slice(DEAD_PREFIX.length)}`;
}

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc", itemUrl: liveUrl });
	const sift = (subCategory) =>
		createBarnetAdapter({
			category: GROUP,
			subCategory,
			allowItem: (p) => barnetSpiritKind(p) !== null,
			sortBy: "name_asc",
			itemUrl: liveUrl,
		});
	const start = (sub) => `https://${HOST}/shop/${SHOP_ID}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });
	const mixed = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: sift(sub) });

	return {
		key: "northgate",
		region: "BC",
		name: "Northgate Liquor Store",
		host: HOST,
		shopId: SHOP_ID,
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Scotch", "SCOTCH"),
			cat("whiskey", "Whiskey", "WHISKEY"),
			cat("rum", "Rum", "RUM"),
			cat("gin", "Gin", "GIN"),
			mixed("mickeys", "Mickeys (whisky / rum / gin)", "MICKEYS"),
			mixed("minis", "Minis (whisky / rum / gin)", "MINI'S"),
		],
	};
}

module.exports = { createStore };
