"use strict";
const { sanitizeName } = require("../utils/text");
const { normalizeCspc, normalizeSkuKey } = require("../utils/sku");
const { bottleFacts } = require("../utils/bottle_facts");
const { finalizeCategoryScan } = require("../tracker/finalize");

// Liquor Bank (liquorbank.ca, AB): AllValue storefront (a Youzan clone). `searchGoods` is a POST whose `currentPage`
// is the COLLECTION id as a STRING (a number is a code-500). A failure is HTTP 200 with `code != 200`: throw.
// Collections (2026-11-06): `whisky` 2149135 + `scotch` 2149134 are disjoint (211 products, 179 in stock); rum
// 2148431 and gin 2148631 were empty then and are kept for restocks. Every product has one variant; stock =
// `quantity > 0`; price = `minPrice` in THOUSANDTHS of a dollar (74990 = the $74.99 on the product page) (no tax wording: the shown number). The sku is the first variant's;
// ~10 in-stock rows have none (-> `u:`). The product page is `/products/<handle>` (NOT the goods id).
const HOST = "liquorbank.ca";
const API = `https://${HOST}/gateway/api/soa/com.youzan.i18n.smartfilter.controller.web.SmartFilterController/searchGoods`;
const KDT_ID = 133982308;
const PAGE = 100;

function scan(collectionIds) {
	return async function scanCategory(ctx, prevDb, report) {
		const t0 = Date.now();
		const discovered = new Map();
		let listed = 0;
		let pages = 0;
		for (const collectionId of collectionIds) {
			let total = null;
			for (let page = 1; total === null || (page - 1) * PAGE < total; page++) {
				const { json } = await ctx.http.fetchJsonWithRetry(API, `${ctx.store.key}:${ctx.cat.key}:${collectionId}:p${page}`, ctx.store.ua, {
					method: "POST",
					headers: {
						Accept: "application/json",
						"content-type": "application/json",
						Origin: `https://${HOST}`,
						Referer: `https://${HOST}/`,
					},
					body: JSON.stringify({
						kdtId: KDT_ID,
						currentPage: String(collectionId),
						page,
						pageSize: PAGE,
						collectionQuery: [],
						vendorQuery: [],
						goodsTagsQuery: [],
						goodsTypeQuery: [],
					}),
				});
				if (!json || json.code !== 200 || !json.data || !json.data.paginator) {
					throw new Error(`${ctx.store.key} ${ctx.cat.key}: collection ${collectionId} page ${page}: code ${json && json.code} ${json && json.message}`);
				}
				const rows = json.data.simpleGoods;
				if (!Array.isArray(rows)) throw new Error(`${ctx.store.key} ${ctx.cat.key}: collection ${collectionId} page ${page}: no data.simpleGoods`);
				total = json.data.paginator.totalCount;
				pages++;
				for (const g of rows) {
					listed++;
					if (!(Number(g.quantity) > 0)) continue;
					const url = `https://${HOST}/products/${g.handle}`;
					const raw = String(g.variants[0].sku).trim();
					const cspc = normalizeCspc(raw);
					const sku = cspc ? cspc : /^\d{1,11}$/.test(raw) ? `id:${raw}` : normalizeSkuKey("", { storeLabel: ctx.store.name, url });
					discovered.set(url, {
						name: sanitizeName(g.title),
						price: `$${(Number(g.minPrice) / 1000).toFixed(2)}`,
						url,
						sku,
						img: g.media.length ? g.media[0].url : "",
						...bottleFacts({ upc: g.variants[0].barcode }),
					});
				}
				if (rows.length === 0) break;
			}
		}
		ctx.logger.ok(`${ctx.catPrefixOut} | liquorbank listed=${listed} kept=${discovered.size}`);
		finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: pages });
	};
}

function createStore(defaultUa) {
	return {
		key: "liquorbank",
		region: "AB",
		name: "Liquor Bank",
		host: HOST,
		ua: defaultUa,
		hostIntervalMs: 800,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan([2149135, 2149134]) },
			{ key: "rum", label: "Rum", _scan: scan([2148431]) },
			{ key: "gin", label: "Gin", _scan: scan([2148631]) },
		],
	};
}

module.exports = { createStore };
