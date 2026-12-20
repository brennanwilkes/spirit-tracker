"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Liquor On McLeod (Spruce Grove, AB) — Barnet shop 520 on its own host (the host selects the shop). Rows carry a
// cspcid (3-5 digit ones zero-pad to a CSPC; 4 of 475 have none and fall to the shop's row id).
//
// SPIRITS taxonomy: SCOTCH, RYE WHISKEY, WHISKEY BOURBON, WHISKEY IRISH, WORLD WHISKY; rum is split into
// RUM FLAVORED/DARK and RUM WHITE/LIGHT; GIN. MICKEYS (375 ml halves) and MINIATURES (50 ml) mix every spirit,
// liqueur and cream, so each is fetched alone and filtered with barnetSpiritKind. CRAFT SPIRITS (4 rows: Bridgeland
// Distillery Taber Corn / Innisfail Single Pot whiskies, Rig Hand 50 ml) is scraped whole because the classifier
// cannot see those names. MOONSHINE (flavoured Ole Smoky / Fuhr Estates, 6 rows) and the 2-row GIFT PACK LIQUOR are
// not tracked. Minis hold a Johnnie Walker 5x50 ml gift pack (hide candidate).
// Price: the storefront shows sale_price, which is net_price x 1.05 (AB GST) on every row; we record the pre-tax
// net_price, so recorded prices sit 4.8% below the shelf tag.
// Measured 2026-10-21: 242 live (129 whisky, 88 rum, 24 gin, 1 unclassified craft row), 29 pages.
const HOST = "shop.liquoronmcleod.com";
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
	const start = (sub) => `https://${HOST}/products?category=${GROUP}&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });
	const mixed = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: sift(sub) });

	return {
		key: "liquoronmcleod",
		region: "AB",
		name: "Liquor On McLeod",
		host: HOST,
		shopId: "520",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Scotch", "SCOTCH"),
			cat("rye", "Rye Whiskey", "RYE WHISKEY"),
			cat("bourbon", "Whiskey Bourbon", "WHISKEY BOURBON"),
			cat("irish", "Whiskey Irish", "WHISKEY IRISH"),
			cat("world", "World Whisky", "WORLD WHISKY"),
			cat("rum-dark", "Rum Flavored / Dark", "RUM FLAVORED/DARK"),
			cat("rum-white", "Rum White / Light", "RUM WHITE/LIGHT"),
			cat("gin", "Gin", "GIN"),
			cat("craft", "Craft Spirits", "CRAFT SPIRITS"),
			mixed("mickeys", "Mickeys (whisky / rum / gin)", "MICKEYS"),
			mixed("minis", "Miniatures (whisky / rum / gin)", "MINIATURES"),
		],
	};
}

module.exports = { createStore };
