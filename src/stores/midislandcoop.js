"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Mid Island Co-op (Duncan / Parksville / Nanaimo, BC): ONE store over five Barnet shops, one HOST per
// location (`<loc>.midislandliquor.crs`; the shop id in the path is ignored there, the host selects the
// shop). Owner ruling: a chain whose locations price alike (96% of shared products identical) is one
// store; the platform merges by sku (in stock if any location has it, price = the lowest one).
// Config order is load-bearing: it breaks lowest-price ties and picks a never-seen sku's pinned url, so
// the biggest catalog is first. The 6th shop, ladysmith (506), answered 502 in the hunt and is left out:
// a chain location that fails mid-sweep fails the whole category rather than merge partially.
//
// Taxonomy: group SPIRITS everywhere, but its categories (MICKEYS, SINGLE MALT SCOTCH, CANADIAN WHISKY,
// SCOTCH, WHISKY, IRISH, BOURBON, RUM, GIN, SHOT, MINI MICKEYS, ...) are not a clean whisky/rum/gin
// split, so the whole group is fetched once per location per run and classified client-side.
const LOCATIONS = [
	{ host: "berkeys.midislandliquor.crs", shopId: "501" },
	{ host: "parksville.midislandliquor.crs", shopId: "398" },
	{ host: "crossroads.midislandliquor.crs", shopId: "481" },
	{ host: "departurebay.midislandliquor.crs", shopId: "402" },
	{ host: "nicol.midislandliquor.crs", shopId: "500" },
];

function createStore(defaultUa) {
	const scan = (kind) =>
		createBarnetAdapter({ category: "SPIRITS", allowItem: (p) => barnetSpiritKind(p) === kind, sortBy: "name_asc" });
	const start = `https://${LOCATIONS[0].host}/products?category=SPIRITS`;
	return {
		key: "midislandcoop",
		region: "BC",
		name: "Mid Island Co-op",
		host: LOCATIONS[0].host,
		shopId: LOCATIONS[0].shopId,
		locations: LOCATIONS,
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
