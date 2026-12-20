"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Liquor Mart (Surrey, BC) — Barnet shop 352 on its own host (the host selects the shop, the path
// id is ignored). Every spirit sits in one Spirits|Spirits bucket (419 rows; the group name is
// mixed case), so the group is fetched once per run and classified by name with barnetSpiritKind.
// Measured 2026-10-20: 57 live (whisky 34, rum 21, gin 2), 38 pages (the completeness re-sweep fires
// under name_asc). 288 of the 419 rows are sold out (~100 distinct W/R/G products). barnetSpiritKind
// MISSES distillery-named bottles with no type word (Cardhu 12, Dalmore 12, Dalwhinnie 15, Glenfarclas 17).
const HOST = "liquormart.barnetbc.com";

function createStore(defaultUa) {
	const scan = (kind) =>
		createBarnetAdapter({ category: "Spirits", allowItem: (p) => barnetSpiritKind(p) === kind, sortBy: "name_asc" });
	const start = `https://${HOST}/products?category=Spirits`;

	return {
		key: "liquormart",
		region: "BC",
		name: "Liquor Mart",
		host: HOST,
		shopId: "352",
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
