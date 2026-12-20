"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Cheers Liquor (Revelstoke, BC) — Barnet shop 132 on its own host (the host selects the shop, the
// path id is ignored). Every spirit sits in one SPIRITS|SPIRITS bucket (284 rows), so the group is
// fetched once per run and classified by name with barnetSpiritKind.
// Measured 2026-10-20: 116 live (whisky 60, rum 25, gin 31), 19 pages. barnetSpiritKind MISSES bottles
// named by distillery with no type word: 11 of the 97 strict W/R/G products (Bowmore 18, Dalmore 12,
// Dalwhinnie 15, Oban 14, Aberlour 12, Writers Tears, Flor de Cana 7/12/18, Old Monk).
// Shows sale_price = net_price x 1.15; the platform keeps net_price.
const HOST = "shop.cheersliquor.ca";

function createStore(defaultUa) {
	const scan = (kind) =>
		createBarnetAdapter({ category: "SPIRITS", allowItem: (p) => barnetSpiritKind(p) === kind, sortBy: "name_asc" });
	const start = `https://${HOST}/products?category=SPIRITS`;

	return {
		key: "cheersliquor",
		region: "BC",
		name: "Cheers Liquor",
		host: HOST,
		shopId: "132",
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
