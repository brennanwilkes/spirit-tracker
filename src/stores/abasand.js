"use strict";
const { sanitizeName } = require("../utils/text");
const { normalizeCspc, normalizeSkuKey } = require("../utils/sku");
const { barnetSpiritKind } = require("../utils/barnet_spirits");
const { bottleFacts } = require("../utils/bottle_facts");
const { finalizeCategoryScan } = require("../tracker/finalize");

// Abasand Liquor (abasandliquor.com, Fort McMurray AB): Ecwid store 136253514, storefront API on the us-vir4 cluster.
// `catalog/search` ignores every filter (categoryId, keyword; a bad sortBy is a 400), so ONE paged sweep of the whole
// catalog (1,954 products, 20 x ~700 KB, measured 2026-11-06) is memoised per process and shared by the three
// categories; each takes the products `barnetSpiritKind` classifies as its kind (the taxonomy is flat: 337 products
// are uncategorised, spirits included). The category's own leaf name is passed so LIQUEUR / COOLER / BEER / WINE
// leaves are rejected. Stock = `isSoldOut === false`. Price = `basePriceWithModifiersDiscount`; pre-tax (JSON-LD
// `valueAddedTaxIncluded:false`, `appliedTaxes:[]`). Names carry trailing dots as size disambiguators (stripped) and often no size, so the Size choice is appended. Only the default variation is read (the "Size" dropdown is the
// product's single size). Short skus (<6 digits) become `id:`; leaked liqueurs / RTDs are hide candidates.
const HOST = "abasandliquor.com";
const SIZE_IN_NAME = /\d(?:\.\d+)?\s*(?:ml|cl|l|litre|liter)\b/i;
const API = "https://us-vir4-storefront-api.ecwid.com/storefront/api/v1/136253514/catalog/search";
const PAGE = 100;

let sweep = null;

function fetchAll(ctx) {
	if (sweep) return sweep;
	sweep = (async () => {
		// Offset paging drifts now and then (2026-12-12: one sweep 1956 of 1976, the next complete), so sweeps are
		// unioned until every product is seen.
		const byId = new Map();
		let total = null;
		for (let attempt = 1; total === null || byId.size < total; attempt++) {
			if (attempt > 3) throw new Error(`${ctx.store.key}: swept ${byId.size} unique products of ${total} after 3 sweeps`);
			for (let offset = 0; total === null || offset < total; offset += PAGE) {
				const { json } = await ctx.http.fetchJsonWithRetry(API, `${ctx.store.key}:sweep${attempt}:${offset}`, ctx.store.ua, {
					method: "POST",
					headers: {
						Accept: "application/json",
						"content-type": "application/json",
						Origin: `https://${HOST}`,
						Referer: `https://${HOST}/`,
					},
					body: JSON.stringify({ pagination: { offset, limit: PAGE } }),
				});
				if (!json || !Array.isArray(json.products) || typeof json.totalProductsCount !== "number") {
					throw new Error(`${ctx.store.key}: bad catalog/search response at offset ${offset}`);
				}
				total = json.totalProductsCount;
				if (json.products.length === 0) break;
				for (const p of json.products) byId.set(String(p.identifier.productId), p);
			}
		}
		return { products: [...byId.values()], pages: Math.ceil(total / PAGE) };
	})();
	sweep.catch(() => {
		sweep = null;
	});
	return sweep;
}

function scan(kind) {
	return async function scanCategory(ctx, prevDb, report) {
		const t0 = Date.now();
		const { products, pages } = await fetchAll(ctx);
		const discovered = new Map();
		let ofKind = 0;
		for (const p of products) {
			if (p.flags.isGiftCard) continue;
			const paths = p.categoryPaths.find((c) => c.isDefault);
			const leaf = paths ? paths.categoryPath[paths.categoryPath.length - 1].name : "";
			if (barnetSpiritKind({ category_name: leaf, description: p.name }) !== kind) continue;
			ofKind++;
			const v = p.defaultOptionsOverrides.variationOverrides;
			if (v.isSoldOut !== false) continue;
			const url = `https://${HOST}/products/${p.slugs.forRouteWithoutId}`;
			const raw = String(v.sku ?? "").trim();
			const cspc = normalizeCspc(raw);
			const sku = cspc ? cspc : /^\d{1,11}$/.test(raw) ? `id:${raw}` : normalizeSkuKey("", { storeLabel: ctx.store.name, url });
			const sizeOpt = p.defaultOptionsOverrides.pricesOverrides.optionsChoicesWithModifiersAndTaxes.find((o) => o.optionId === "Size");
			const size = sizeOpt ? sizeOpt.choices[0].choiceName : "";
			const base = sanitizeName(p.name).replace(/\.+$/, "");
			const m = v.mediaItems.length ? v.mediaItems[0].image800pxUrl : "";
			discovered.set(url, {
				name: size === "" || SIZE_IN_NAME.test(base) ? base : `${base} ${size}`,
				price: `$${Number(p.defaultOptionsOverrides.pricesOverrides.basePriceWithModifiersDiscount).toFixed(2)}`,
				url,
				sku,
				img: m,
				...bottleFacts({ size, text: p.description }),
			});
		}
		ctx.logger.ok(`${ctx.catPrefixOut} | abasand swept=${products.length} ofKind=${ofKind} kept=${discovered.size}`);
		finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: pages });
	};
}

function createStore(defaultUa) {
	return {
		key: "abasand",
		region: "AB",
		name: "Abasand Liquor",
		host: HOST,
		ua: defaultUa,
		hostIntervalMs: 500,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan("whisky") },
			{ key: "rum", label: "Rum", _scan: scan("rum") },
			{ key: "gin", label: "Gin", _scan: scan("gin") },
		],
	};
}

module.exports = { createStore };
