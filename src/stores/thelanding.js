"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// The Landing Liquor Store (Nanaimo, BC) — Barnet shop on its own host (the host selects the shop). Every row
// carries a real cspcid. Its whole spirits catalog is ONE `Spirits|Spirits` bucket (group = category, mixed case),
// so there is nothing to filter server-side: the group is fetched once per run and each category keeps
// one barnetSpiritKind. Names carry no size, so one product appears once per CSPC size under the same name.
// Measured 2026-10-20: 209 live (122 whisky, 53 rum, 34 gin); one shared sweep of 36 pages, plus the
// completeness re-sweep (528 of 531 rows seen, +14 pages) = 50 pages.
const HOST = "shop.landingliquorstore.com";

function createStore(defaultUa) {
	const scan = (kind) =>
		createBarnetAdapter({ category: "Spirits", allowItem: (p) => barnetSpiritKind(p) === kind, sortBy: "name_asc" });
	const start = `https://${HOST}/products?category=Spirits`;

	return {
		key: "thelanding",
		region: "BC",
		name: "The Landing Liquor Store",
		host: HOST,
		shopId: "304",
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
