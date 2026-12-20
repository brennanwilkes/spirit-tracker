"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Logan's Liquor (Victoria, BC) — Barnet shop 492 on its own host (the host selects the shop, the
// path id is ignored). Group SPIRITS (269 rows) has no WHISKEY umbrella: whisky is split across
// RYE / SCOTCH / BOURBON and rum across RUM / AMBER RUM / DARK RUM, so the group is fetched once
// per run and classified with barnetSpiritKind (category tokens first), which picks up every one
// of those sub-categories without a per-sub list that a new one could slip past.
// Measured 2026-10-20: 105 live (whisky 62, rum 25, gin 18), 18 pages; the API also returns 74
// sold-out rows of 269.
const HOST = "shop.logansliquorstore.com";

function createStore(defaultUa) {
	const scan = (kind) =>
		createBarnetAdapter({ category: "SPIRITS", allowItem: (p) => barnetSpiritKind(p) === kind, sortBy: "name_asc" });
	const start = `https://${HOST}/products?category=SPIRITS`;

	return {
		key: "logansliquor",
		region: "BC",
		name: "Logan's Liquor",
		host: HOST,
		shopId: "492",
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
