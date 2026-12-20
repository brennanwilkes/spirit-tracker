"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Beacon Landing Liquor (Sidney, BC) — Barnet shop on its own host (the host selects the shop; the shop id
// only fills the path). Every row carries a real cspcid. The feed also returns out-of-stock rows
// (BOURBON/USA WHISKEY: 88 rows, 40 in stock), which barnetItemToTracked drops. Every row's sale_price is
// 1.15 x net_price; the tracker records net_price, in line with the other BC shops' shelf prices.
//
// SPIRITS has no umbrella whisky sub-category: whisky is split across SCOTCH, BOURBON/USA WHISKEY,
// CANADIAN WHISKEY, IRISH / INDIAN WHISKY, JAPANESE/ AUSTRALIAN WHISKY and a 1-row WHISKY. ISLAND SPIRITS
// is a Vancouver Island craft bucket (gin, vodka, liqueur, akvavit, a few whiskies): `island` fetches only
// it and keeps what barnetSpiritKind calls whisky / rum / gin (misses Empress 1908 gins, Shelter Point
// Montfort: 6 of 39 in stock).
// Measured 2026-10-20: 335 live (236 whisky, 45 rum, 54 gin), 35 pages.
const HOST = "shop.beaconlandingliquor.com";
const GROUP = "SPIRITS";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "beaconlanding",
		region: "BC",
		name: "Beacon Landing Liquor",
		host: HOST,
		shopId: "290",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Scotch", "SCOTCH"),
			cat("bourbon", "Bourbon / USA Whiskey", "BOURBON/USA WHISKEY"),
			cat("canadian", "Canadian Whiskey", "CANADIAN WHISKEY"),
			cat("irish", "Irish / Indian Whisky", "IRISH / INDIAN WHISKY"),
			cat("japanese", "Japanese / Australian Whisky", "JAPANESE/ AUSTRALIAN WHISKY"),
			cat("whisky", "Whisky", "WHISKY"),
			cat("rum", "Rum", "RUM"),
			cat("gin", "Gin", "GIN"),
			{
				key: "island",
				label: "Island spirits (whisky / rum / gin)",
				startUrl: start("ISLAND SPIRITS"),
				_scan: createBarnetAdapter({
					category: GROUP,
					subCategory: "ISLAND SPIRITS",
					allowItem: (p) => barnetSpiritKind(p) !== null,
					sortBy: "name_asc",
				}),
			},
		],
	};
}

module.exports = { createStore };
