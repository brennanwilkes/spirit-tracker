"use strict";
const { sanitizeName } = require("../utils/text");
const { normalizeCspc, normalizeSkuKey } = require("../utils/sku");
const { bottleFacts } = require("../utils/bottle_facts");
const { finalizeCategoryScan } = require("../tracker/finalize");
const { isNonSpiritName } = require("../utils/nonspirit_names");

// Alberta Beer Exchange (albertabeerexchange.ca, Calgary AB): Lightspeed C-series. Mostly craft beer; spirits live in
// `/spirits/{whiskey,rum,gin}/` (measured 2026-12-11: 41 / 8 / 9, all in stock). Pages are `/<path>/page<N>.html?
// format=json&limit=100` (`?page=N` is IGNORED and silently returns page 1); an unknown path returns 404. The apex
// host 301s to www. Stock: `available` is false exactly when the product's `stock.level` is 0 (checked on a sold-out
// beer). `price.price` equals `price_excl` (pre-tax; `price_incl` adds 5% GST), so the shown number is pre-tax.
// Leaked non-spirits (cocktail RTDs, mixers) are hide candidates. `sku` is empty on some rows (-> `u:`).
const HOST = "www.albertabeerexchange.ca";
const SHOP_ID = 626891;

function scan(path) {
	return async function scanCategory(ctx, prevDb, report) {
		const t0 = Date.now();
		const discovered = new Map();
		let total = 0;
		let pages = 1;
		for (let page = 1; page <= pages; page++) {
			const url = `https://${HOST}/spirits/${path}/page${page}.html?format=json&limit=100`;
			const { json } = await ctx.http.fetchJsonWithRetry(url, `${ctx.store.key}:${ctx.cat.key}:p${page}`, ctx.store.ua);
			const col = json?.collection;
			if (!col || !col.products) throw new Error(`${ctx.store.key} ${ctx.cat.key}: page ${page} has no collection.products`);
			if (col.page !== page) throw new Error(`${ctx.store.key} ${ctx.cat.key}: asked page ${page}, got ${col.page}`);
			pages = col.pages;
			const rows = Array.isArray(col.products) ? col.products : Object.values(col.products);
			for (const p of rows) {
				total++;
				if (p.available !== true) continue;
				if (isNonSpiritName(p.fulltitle)) continue;
				const itemUrl = `https://${HOST}/${p.url}`;
				const raw = String(p.sku).trim();
				const ean = String(p.ean ?? "").trim();
				if (raw === "" && ean === "") throw new Error(`${ctx.store.key}: ${p.fulltitle} has neither sku nor ean`);
				const cspc = normalizeCspc(raw);
				const sku = cspc ? cspc : raw !== "" ? `id:${raw}` : normalizeSkuKey(`upc:${ean}`);
				if (raw === "" && !sku.startsWith("upc:")) throw new Error(`${ctx.store.key}: ${p.fulltitle} has unusable ean ${JSON.stringify(ean)}`);
				discovered.set(itemUrl, {
					name: sanitizeName(p.fulltitle),
					price: `$${Number(p.price.price_excl).toFixed(2)}`,
					url: itemUrl,
					sku,
					img: p.image ? `https://cdn.shoplightspeed.com/shops/${SHOP_ID}/files/${p.image}/300x300x2/x.jpg` : "",
					...bottleFacts({ upc: ean, text: p.description }),
				});
			}
		}
		ctx.logger.ok(`${ctx.catPrefixOut} | abe listed=${total} kept=${discovered.size} pages=${pages}`);
		finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: pages });
	};
}

function createStore(defaultUa) {
	return {
		key: "albertabeerexchange",
		region: "AB",
		name: "Alberta Beer Exchange",
		host: HOST,
		ua: defaultUa,
		hostIntervalMs: 800,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "whisky", label: "Whisky", _scan: scan("whiskey") },
			{ key: "rum", label: "Rum", _scan: scan("rum") },
			{ key: "gin", label: "Gin", _scan: scan("gin") },
		],
	};
}

module.exports = { createStore };
