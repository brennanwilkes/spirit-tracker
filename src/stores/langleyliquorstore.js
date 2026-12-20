"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Langley Liquor Store (Langley, BC) — Barnet shop 42 on its own host (the host selects the shop,
// the path id is ignored). NOT Neighbourhood's "Langley Liquor Warehouse" (shop 354). Every spirit
// sits in one SPIRITS|SPIRITS bucket (272 rows; liqueurs are a separate LIQUEURS group), so the
// group is fetched once per run and classified by name with barnetSpiritKind.
// Measured 2026-10-20: 123 live (whisky 67, rum 37, gin 19), 19 pages. barnetSpiritKind MISSES bottles
// named by distillery with no type word: 25 of the 104 strict W/R/G products (Balvenie 12, Bowmore 12,
// Oban 14, Dalmore 12, Benriach 21, Kilchoman Sanaig, Compass Box Juveniles, Tomatin 12 ...).
const HOST = "store.langleyliquorstore.com";

function createStore(defaultUa) {
	const scan = (kind) =>
		createBarnetAdapter({ category: "SPIRITS", allowItem: (p) => barnetSpiritKind(p) === kind, sortBy: "name_asc" });
	const start = `https://${HOST}/products?category=SPIRITS`;

	return {
		key: "langleyliquorstore",
		region: "BC",
		name: "Langley Liquor Store",
		host: HOST,
		shopId: "42",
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
