"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Petris Liquor Store (Lethbridge, AB) — Barnet shop 716 with NO own host, so it uses the shared barnetnetwork.com
// (the path shop id selects the shop; item urls are https://barnetnetwork.com/shop/716-355/products/<id>-<name>).
// Every row carries a cspcid; short ones zero-pad to a CSPC like every other store.
//
// SPIRITS taxonomy: WHISKY SCOTCH / CAN / USA / IRISH (Benriach sits under USA), GIN, and rum split across RUM,
// RUM LIGHT / DARK / WHITE and RUM FLAVOURED (flavoured Bacardi, an Appleton taster pack: hide candidates), all
// fetched. ONE TIME ORDER (wine, beer, RTD, one Alberta Premium 375 ml) and SPIRITS OTHER (soju, moonshine, shots)
// are catch-all buckets, so each goes through barnetSpiritKind. LIQUEUR, VODKA, TEQUILA, BRANDY, COGNAC,
// READY TO DRINK and PREMIX are not tracked.
// Price: sale_price == net_price on every row, so the shown price is the pre-tax net_price we record.
// hostIntervalMs: barnetnetwork.com is shared with the other no-host Barnet shops (same 0.5 s as Angry Otter).
// Measured 2026-10-21: 588 live (328 whisky, 191 rum, 69 gin), 52 pages. Leaks (hide candidates): Ole Smoky
// moonshines and pickles under WHISKY USA, old-fashioned / sour RTDs under WHISKY CAN, coffee rums, a sloe gin.
const HOST = "barnetnetwork.com";
const SHOP_ID = "716";
const GROUP = "SPIRITS";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: GROUP, subCategory, sortBy: "name_asc" });
	const sift = (subCategory) =>
		createBarnetAdapter({
			category: GROUP,
			subCategory,
			allowItem: (p) => barnetSpiritKind(p) !== null,
			sortBy: "name_asc",
		});
	const start = (sub) => `https://${HOST}/shop/${SHOP_ID}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });
	const mixed = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: sift(sub) });

	return {
		key: "petris",
		region: "AB",
		name: "Petris Liquor Store",
		host: HOST,
		shopId: SHOP_ID,
		hostIntervalMs: 500,
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Whisky Scotch", "WHISKY SCOTCH"),
			cat("canadian", "Whisky Canadian", "WHISKY CAN"),
			cat("usa", "Whisky USA", "WHISKY USA"),
			cat("irish", "Whisky Irish", "WHISKY IRISH"),
			cat("rum", "Rum", "RUM"),
			cat("rum-light", "Rum Light", "RUM LIGHT"),
			cat("rum-dark", "Rum Dark", "RUM DARK"),
			cat("rum-white", "Rum White", "RUM WHITE"),
			cat("rum-flavoured", "Rum Flavoured", "RUM FLAVOURED"),
			cat("gin", "Gin", "GIN"),
			mixed("one-time-order", "One time order (whisky / rum / gin)", "ONE TIME ORDER"),
			mixed("spirits-other", "Spirits other (whisky / rum / gin)", "SPIRITS OTHER"),
		],
	};
}

module.exports = { createStore };
