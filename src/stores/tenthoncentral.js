"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// 10th On Central Liquor Store (Prince George, BC) — Barnet shop 717. No own host exists (DNS and
// web search 2026-10-20), so it scrapes through the shared barnetnetwork.com, where the path id
// selects the shop. Group LIQUOR: WHISKEY and SCOTCH are separate sub-categories, so both are
// scraped; MICKEYS AND SMALLER (375 / 200 / 50 ml of mainstream brands plus the odd Glenfiddich or
// Macallan half) is classified by barnetSpiritKind. SHOOTERS (50 ml shots, bullets) and OTHER
// SPIRITS (sake, soju, aperitifs) hold no whisky / rum / gin worth tracking and are not scraped.
// Measured 2026-10-20: 308 live (whiskey 119, scotch 47, rum 74, gin 38, mickeys 30), 34 pages. The
// API returns no sold-out rows here (every row has stock).
const HOST = "barnetnetwork.com";

function createStore(defaultUa) {
	const start = (sub) => `https://${HOST}/shop/717-356/products?category=LIQUOR&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub, allowItem) => ({
		key,
		label,
		startUrl: start(sub),
		_scan: createBarnetAdapter({ category: "LIQUOR", subCategory: sub, allowItem, sortBy: "name_asc" }),
	});

	return {
		key: "tenthoncentral",
		region: "BC",
		name: "10th On Central",
		host: HOST,
		shopId: "717",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("whiskey", "Whiskey", "WHISKEY"),
			cat("scotch", "Scotch", "SCOTCH"),
			cat("rum", "Rum", "RUM"),
			cat("gin", "Gin", "GIN"),
			cat("mickeys", "Mickeys and smaller", "MICKEYS AND SMALLER", (p) => barnetSpiritKind(p) !== null),
		],
	};
}

module.exports = { createStore };
