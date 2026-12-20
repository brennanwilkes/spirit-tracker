"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");

// Brentwood Liquor Peninsula Co-op (Brentwood Bay, BC) — Barnet shop 660. NOT Metro 502 in the
// same town (3% of shared products price alike, same LCRB licence): separate store. No own host
// exists (DNS probes and web search 2026-10-20), so it scrapes through the shared
// barnetnetwork.com, where the path id selects the shop. Group SPIRITS carries "SPIRITS - "
// prefixed sub-categories; WHISKY / RUM / GIN are clean. NON ALC | NON ALC - SPIRITS (0% spirits)
// is a different group and is not touched.
// Measured 2026-10-20: 132 live (whisky 73, rum 31, gin 28), 11 pages.
const HOST = "barnetnetwork.com";

function createStore(defaultUa) {
	const start = (sub) => `https://${HOST}/shop/660-303/products?category=SPIRITS&sub_category=${encodeURIComponent(sub)}`;
	const cat = (key, label, sub) => ({
		key,
		label,
		startUrl: start(sub),
		_scan: createBarnetAdapter({ category: "SPIRITS", subCategory: sub, sortBy: "name_asc" }),
	});

	return {
		key: "brentwoodcoop",
		region: "BC",
		name: "Brentwood Co-op",
		host: HOST,
		shopId: "660",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			cat("whisky", "Whisky", "SPIRITS - WHISKY"),
			cat("rum", "Rum", "SPIRITS - RUM"),
			cat("gin", "Gin", "SPIRITS - GIN"),
		],
	};
}

module.exports = { createStore };
