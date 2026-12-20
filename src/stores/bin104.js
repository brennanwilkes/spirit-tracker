"use strict";
const { parseWooStoreProductsJson } = require("../utils/woocommerce");
const { isNonSpiritName } = require("../utils/nonspirit_names");
const { finalizeCategoryScan } = require("../tracker/finalize");

// Bin 104 (Edmonton): WooCommerce, Store API. One flat SPIRITS category holds every spirit (408 rows: vodka,
// tequila, cognac, grappa ...), with no sub-categories; the split lives in the product attribute TYPES
// (pa_types: WHISKY / RUM / GIN / TEQUILA / ...). The platform adapter cannot see attributes, so this store walks
// the API itself and keeps a row when TYPES is WHISKY / RUM / GIN or when TYPES is missing (21 of 274 in-stock
// rows have none and 14 of those are whisky or rum: Glenmorangie 12, Michter's, Alberta Premium, Captain Morgan;
// the rest leak as hide candidates). Out-of-stock rows are listed (flagged) and dropped by the parser. Skus are 6-digit AGLC-style
// codes. Price = the shown number: JSON-LD says valueAddedTaxIncluded=true but the page shows no suffix or tax
// text, and every price ends in .85 / .75 (looks like a .75 list price + 0.10 deposit), so the tax basis is
// ambiguous and nothing is adjusted.
// Measured 2026-10-21: 103 whisky + 40 rum + 25 gin typed, 21 untyped.
const PER_PAGE = 100;
const KEEP_TYPES = new Set(["WHISKY", "RUM", "GIN"]);

function wantedByTypes(p) {
	const types = p.attributes.find((a) => a.taxonomy === "pa_types");
	if (!types) return true;
	for (const t of types.terms) if (KEEP_TYPES.has(t.name)) return true;
	return false;
}

async function scanSpirits(ctx, prevDb, report) {
	const t0 = Date.now();
	const wanted = [];
	let page = 1;
	for (;; page++) {
		const u = new URL(`https://${ctx.store.host}/wp-json/wc/store/v1/products`);
		u.searchParams.set("per_page", String(PER_PAGE));
		u.searchParams.set("page", String(page));
		u.searchParams.set("category", "spirits");
		const { text } = await ctx.http.fetchTextWithRetry(
			u.toString(),
			`${ctx.store.key}:storeapi:${ctx.cat.key}:p${page}`,
			ctx.store.ua,
			{ headers: { Accept: "application/json", Referer: ctx.cat.startUrl }, allowShortBody: true },
		);
		const rows = JSON.parse(text);
		for (const p of rows) if (wantedByTypes(p) && !isNonSpiritName(p.name)) wanted.push(p);
		if (rows.length < PER_PAGE) break;
	}

	const discovered = new Map();
	for (const it of parseWooStoreProductsJson(JSON.stringify(wanted), ctx, { skuFromPostId: false })) {
		discovered.set(it.url, it);
	}
	ctx.logger.ok(`${ctx.catPrefixOut} | woo mode=store-api pages=${page} kept=${discovered.size}`);
	finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: page });
}

function createStore(defaultUa) {
	return {
		key: "bin104",
		region: "AB",
		name: "Bin 104",
		host: "www.bin104.com",
		ua: defaultUa,
		scanCategory: scanSpirits,
		categories: [
			{
				key: "spirits",
				label: "Spirits (whisky / rum / gin by TYPES)",
				startUrl: "https://www.bin104.com/product-category/spirits/",
			},
		],
	};
}

module.exports = { createStore };
