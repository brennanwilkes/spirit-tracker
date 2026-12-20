"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Select Liquor (Port Coquitlam, BC) — Barnet shop 129 on its own host (the host selects the shop,
// the path id is ignored). Group SPIRITS (333 rows): WHISKEY / SCOTCH / RUM / GIN are clean, but
// MICKIES (375 / 200 ml halves), MINNIES and a generic SPIRITS bucket carry whisky / rum / gin
// too, so the group is fetched once per run and classified with barnetSpiritKind.
// Measured 2026-10-20: 123 live (whisky 66, rum 37, gin 20), 23 pages; the API also returns 65
// sold-out rows of 333. Shows sale_price = net_price x 1.15; the platform keeps net_price.
const HOST = "shop.selectliquor.shop";

function createStore(defaultUa) {
	const scan = (kind) =>
		createBarnetAdapter({ category: "SPIRITS", allowItem: (p) => barnetSpiritKind(p) === kind, sortBy: "name_asc" });
	const start = `https://${HOST}/products?category=SPIRITS`;

	return {
		key: "selectliquor",
		region: "BC",
		name: "Select Liquor",
		host: HOST,
		shopId: "129",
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
