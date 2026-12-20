"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// John B Liquor Store (Coquitlam, BC) — Barnet network shop, same API shape as ARC / High
// Point / New District / Silver Springs: /api/shop/<shopId>/products?category=&sub_category=.
// Every listing carries a real cspcid, so SKUs link cross-store for free.
//
// There is NO umbrella "WHISKEY" sub_category here (it returns 0) and the broad "LIQUOR"
// group covers every spirit — whisky is split across SCOTCH / RYE / BOURBON / IRISH, and a
// generic LIQUOR|LIQUOR bucket (267 rows, also beer / wine / vodka / liqueur leftovers named
// DNR / LDNR / SDNR / BDNR "do not reorder") holds the rest: Amrut x7, Caol Ila 30, Laphroaig
// Triplewood, Highland Park Magnus, Whistle Pig 10, Booker's, 375 ml halves of mainstream
// brands. The `other` category fetches only that bucket (sub_category=LIQUOR, 18 pages, not the
// 86-page group) and classifies it with barnetSpiritKind (category tokens, then type words, then
// distillery / bottler / brand names and bare age statements). GIFT PACKS is not fetched: its 13
// rows (Bowmore, JW Black, Macallan gift packs; Baileys, vodka, brandy sets) fall to NOT_CAT's GIFT
// like every Barnet gift category. Measured 2026-10-21: 613 live, 88 of them from the bucket.
//
// shopId is "0" — the host selects the shop (the store-hunt probe verified shop/0 works).
//
// sortBy is name_asc, NOT the adapter's price_desc default, for the Barnet LIMIT/OFFSET tie
// swap: rows tied on the sort key get skipped/duplicated across page boundaries, reading as
// phantom sellouts. Same fix as ARC / Silver Springs (see src/CLAUDE.md "ARC amendment").
const HOST = "shop.johnbpub.com";

function createStore(defaultUa) {
	const scan = (subCategory) => createBarnetAdapter({ category: "LIQUOR", subCategory, sortBy: "name_asc" });
	const start = (sub) => `https://${HOST}/products?category=LIQUOR&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({ key, label, startUrl: start(sub), _scan: scan(sub) });

	return {
		key: "johnb",
		region: "BC",
		name: "John B Liquor",
		host: HOST,
		shopId: "0",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("scotch", "Scotch", "SCOTCH"),
			cat("rye", "Rye", "RYE"),
			cat("bourbon", "Bourbon", "BOURBON"),
			cat("irish", "Irish", "IRISH"),
			cat("rum", "Rum", "RUM"),
			cat("gin", "Gin", "GIN"),
			{
				key: "other",
				label: "Other whisky / rum / gin",
				startUrl: start("LIQUOR"),
				_scan: createBarnetAdapter({
					category: "LIQUOR",
					subCategory: "LIQUOR",
					allowItem: (p) => barnetSpiritKind(p) !== null,
					sortBy: "name_asc",
				}),
			},
		],
	};
}

module.exports = { createStore };