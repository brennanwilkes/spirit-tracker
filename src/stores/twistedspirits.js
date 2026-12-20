"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Twisted Spirits (Kamloops, BC) — Barnet shop on its own host (the host selects the shop). Every row carries a
// real cspcid. SPIRITS: SCOTCH and WHISKEY are separate buckets, RUM and GIN clean. MICKEYS (375 ml halves of
// every spirit) and CRAFT DISTILLERYS (BC craft gin, vodka, a few whiskies) are mixed, so each is fetched alone
// and filtered with barnetSpiritKind. The 1-row SPIRITS bucket is a soju.
// Measured 2026-10-20: 266 live (139 whisky, 62 rum, 65 gin), 25 pages. Pimms No. 1 Cup sits in GIN.
const HOST = "shop.twistedliquor.com";
const GROUP = "SPIRITS";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const sift = (subCategory) =>
		createBarnetAdapter({ category: GROUP, subCategory, allowItem: (p) => barnetSpiritKind(p) !== null, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });
	const mixed = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: sift(sub) });

	return {
		key: "twistedspirits",
		region: "BC",
		name: "Twisted Spirits",
		host: HOST,
		shopId: "634",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Scotch", "SCOTCH"),
			cat("whiskey", "Whiskey", "WHISKEY"),
			cat("rum", "Rum", "RUM"),
			cat("gin", "Gin", "GIN"),
			mixed("mickeys", "Mickeys (whisky / rum / gin)", "MICKEYS"),
			mixed("craft", "Craft distilleries (whisky / rum / gin)", "CRAFT DISTILLERYS"),
		],
	};
}

module.exports = { createStore };
