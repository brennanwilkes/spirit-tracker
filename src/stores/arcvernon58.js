"use strict";
const { createBarnetAdapter } = require("../platforms/barnet_network");
const { arcFinderItems } = require("../utils/arc_finder");

// ARC Liquor Vernon 58th Avenue (Vernon, BC): Barnet shop 631 on its own host (the host selects the shop). Its own
// store, like the other ARC branches, which price the same products differently. Upper-case groups, as at Vernon Square.
// The web shop hides bottles with fewer than 3 left, and looked near-100% mainstream (dropped 2026-10-16); most of the
// branch's whisky, and all of its rare bottles, only show on ARC's own stock list (utils/arc_finder.js).
// Measured 2026-12-23: 326 whisky / rum / gin on the stock list, about 140 of them on the web shop.
const HOST = "vernon58ave.armstrong.coop";
const GROUP = "SPIRITS";

function createStore(defaultUa) {
	const cat = (key, label, sub) => ({
		key,
		label,
		startUrl: `https://${HOST}/products?category=${GROUP}&sub_category=${sub}`,
		_scan: createBarnetAdapter({ category: GROUP, subCategory: sub, sortBy: "name_asc", extraItems: arcFinderItems("vernon", sub) }),
	});

	return {
		key: "arcvernon58",
		region: "BC",
		name: "ARC Liquor Vernon 58th Ave",
		host: HOST,
		shopId: "631",
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [cat("scotch", "Scotch", "SCOTCH"), cat("whisky", "Whisky", "WHISKY"), cat("rum", "Rum", "RUM"), cat("gin", "Gin", "GIN")],
	};
}

module.exports = { createStore };
