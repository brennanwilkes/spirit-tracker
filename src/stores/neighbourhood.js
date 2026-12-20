"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Neighbourhood Liquor (Langley Liquor Warehouse, Port Moody, Kanaka Creek, Maple Ridge, 41st & Main
// Vancouver, Lougheed Pitt Meadows): ONE store over six Barnet shops, all on the shared barnetnetwork.com
// (no own host: the shops are not on the Barnet server under any name of the chain), so the path shop id
// selects the shop. Owner ruling: prices are 99% identical across the six, so a chain is one store, merged
// by sku. NOT the neighbourhoodliquor.com WooCommerce site: its stock view disagrees with the shops. Config
// order is load-bearing (lowest-price tie-break, pinned url of a never-seen sku): biggest catalog first.
//
// Taxonomy: one group `SPIRITS` holding one category (`SPIRITS` or `Spirits`) with EVERYTHING (whisky, rum,
// gin, vodka, tequila, liqueur, cream, 50 ml minis; 393-625 rows per shop), so there is nothing to narrow
// server-side and the whole group is fetched once per run, then classified client-side (RTD, wine and beer
// have their own groups).
//
// Cost: ~230 pages (15 rows per page is fixed). `hostIntervalMs` tightens the barnetnetwork.com pacing
// from 2.5 s to 0.5 s (see angryotter.js for the measurement).
const HOST = "barnetnetwork.com";
const LOCATIONS = [
	{ host: HOST, shopId: "90" },
	{ host: HOST, shopId: "53" },
	{ host: HOST, shopId: "354" },
	{ host: HOST, shopId: "673" },
	{ host: HOST, shopId: "366" },
	{ host: HOST, shopId: "518" },
];

function createStore(defaultUa) {
	const scan = (kind) =>
		createBarnetAdapter({ category: "SPIRITS", allowItem: (p) => barnetSpiritKind(p) === kind, sortBy: "name_asc" });
	const start = `https://${HOST}/shop/${LOCATIONS[0].shopId}/products?category=SPIRITS`;
	return {
		key: "neighbourhood",
		region: "BC",
		name: "Neighbourhood Liquor",
		host: HOST,
		shopId: LOCATIONS[0].shopId,
		locations: LOCATIONS,
		hostIntervalMs: 500,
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
