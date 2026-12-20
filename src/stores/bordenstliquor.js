"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Borden St. Liquor (Saanich, BC) — Barnet shop 642 on its own host (the host selects the shop,
// the path id is ignored). Group SPIRITS (326 rows): Whiskey and Single Malt are separate
// sub-categories (and one stray "Liquor"), so the group is fetched once per run and classified
// with barnetSpiritKind (category tokens first), which covers both without a per-sub list.
// Measured 2026-10-20: 48 live (whisky 20, rum 16, gin 12), 26 pages (the completeness re-sweep fires
// under name_asc). 200 of the 326 rows are sold out (~80 distinct W/R/G products).
const HOST = "shop.bordenstliquor.com";

function createStore(defaultUa) {
	const scan = (kind) =>
		createBarnetAdapter({ category: "SPIRITS", allowItem: (p) => barnetSpiritKind(p) === kind, sortBy: "name_asc" });
	const start = `https://${HOST}/products?category=SPIRITS`;

	return {
		key: "bordenstliquor",
		region: "BC",
		name: "Borden St. Liquor",
		host: HOST,
		shopId: "642",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", startUrl: start, _scan: scan("whisky") },
			{ key: "rum", label: "Rum", startUrl: start, _scan: scan("rum") },
			{ key: "gin", label: "Gin", startUrl: start, _scan: scan("gin") },
		],
	};
}

module.exports = { createStore };
