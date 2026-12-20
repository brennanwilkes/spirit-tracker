"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// BKL Wine Merchants (Calgary, AB; the storefront's title is "BKL Wine Store") — Barnet shop 623 on its own host
// (the host selects the shop). A wine shop with a small, curated spirits shelf (indie bottlers: Whiskey Agency,
// Valinch & Mallet). Every row carries a cspcid.
//
// SPIRITS has no umbrella: whisky is split across WHISKY (Scotch and most others), WHISKEY and BOURBON, plus
// RUM and GIN. The generic SPIRITS | SPIRITS bucket (3 rows, no whisky / rum / gin on 2026-10-21) is scraped
// through barnetSpiritKind so a stray bottle is not missed. LIQUERS (its own spelling) is not tracked; it holds
// a Sheringham coffee liqueur that barnetSpiritKind would call gin.
// Price: sale_price == net_price on every row, so the shown price is the pre-tax net_price we record.
// Measured 2026-10-21: 50 live (31 whisky, 11 rum, 8 gin), 12 pages. Gin holds a Sheringham gin liqueur.
const HOST = "shop.bklwinemerchants.ca";
const GROUP = "SPIRITS";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "bklwinemerchants",
		region: "AB",
		name: "BKL Wine Merchants",
		host: HOST,
		shopId: "623",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("whisky", "Whisky", "WHISKY"),
			cat("whiskey", "Whiskey", "WHISKEY"),
			cat("bourbon", "Bourbon", "BOURBON"),
			cat("rum", "Rum", "RUM"),
			cat("gin", "Gin", "GIN"),
			{
				key: "other",
				label: "Other whisky / rum / gin",
				startUrl: start("SPIRITS"),
				_scan: createBarnetAdapter({
					category: GROUP,
					subCategory: "SPIRITS",
					allowItem: (p) => barnetSpiritKind(p) !== null,
					sortBy: "name_asc",
				}),
			},
		],
	};
}

module.exports = { createStore };
