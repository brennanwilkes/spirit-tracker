"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { barnetSpiritKind } = require("../utils/barnet_spirits");

// Angry Otter Liquor (Otter Co-op, BC Lower Mainland + Okanagan): ONE store over 25 Barnet shops, all on the
// shared barnetnetwork.com (no shop has its own host: reverse-IP of the Barnet server and DNS probes of the
// co-op's .crs names found none), so the path shop id selects the shop. Owner ruling: a chain is one store;
// merged by sku, price = the lowest in-stock price at any shop. Config order is load-bearing (lowest-price tie-break and
// the pinned url of a never-seen sku): biggest catalog first. The last 9 are small shops (6-92 in-stock W/R/G,
// 43 products the first 16 lack, e.g. a JD Single Barrel store pick): added 2026-10-21 by owner ruling, on watch
// for whole-chain failures from a tiny shop going empty (zero-row guard).
//
// Taxonomy (categories2, 2026-10-20) differs per shop. Every shop has group `SPIRIT` (SPIRIT WHSKY CANADA /
// IRE / OTHER, plus SCO / USA where present, GIN, RUM, MINIS, SMALL, LIQ CREAM, PRE MIX, SAKE, ...), and 12 of
// 16 also a group `Spirit` that is either one generic category `Spirit` (all scotch, bourbon, rum, gin, vodka,
// tequila, liqueur, listed by distillery name with no type word) or SCOTCH / GIN / RUM / VODKA / TEQUILA /
// LIQUEUR / BRANDY / COGNAC plus a small generic `Spirit` rest. The two groups are case-sensitive and exact;
// a shop without one answers an empty page, so both are requested everywhere (a shop that later adds one is
// not silently missed). Everything is fetched once per run and classified client-side: server-side
// sub_category narrowing would skip about 15% of the rows but misses any whisky category added later.
//
// Cost: ~380 pages (15 rows per page is fixed, no page-size parameter exists). `hostIntervalMs` tightens the
// barnetnetwork.com pacing from 2.5 s to 0.5 s (measured 2026-10-20: 565 sequential requests at ~1.7/s, no
// 429/5xx, median latency flat at 224 ms).
const HOST = "barnetnetwork.com";
const LOCATIONS = [
	{ host: HOST, shopId: "697" },
	{ host: HOST, shopId: "684" },
	{ host: HOST, shopId: "690" },
	{ host: HOST, shopId: "681" },
	{ host: HOST, shopId: "698" },
	{ host: HOST, shopId: "693" },
	{ host: HOST, shopId: "680" },
	{ host: HOST, shopId: "701" },
	{ host: HOST, shopId: "695" },
	{ host: HOST, shopId: "683" },
	{ host: HOST, shopId: "702" },
	{ host: HOST, shopId: "699" },
	{ host: HOST, shopId: "704" },
	{ host: HOST, shopId: "703" },
	{ host: HOST, shopId: "686" },
	{ host: HOST, shopId: "696" },
	{ host: HOST, shopId: "689" },
	{ host: HOST, shopId: "692" },
	{ host: HOST, shopId: "691" },
	{ host: HOST, shopId: "688" },
	{ host: HOST, shopId: "694" },
	{ host: HOST, shopId: "134" },
	{ host: HOST, shopId: "700" },
	{ host: HOST, shopId: "685" },
	{ host: HOST, shopId: "682" },
];

function createStore(defaultUa) {
	const scan = (kind) =>
		createBarnetAdapter({ category: ["Spirit", "SPIRIT"], allowItem: (p) => barnetSpiritKind(p) === kind, sortBy: "name_asc" });
	const start = `https://${HOST}/shop/${LOCATIONS[0].shopId}/products?category=Spirit`;
	return {
		key: "angryotter",
		region: "BC",
		name: "Angry Otter Liquor",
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
