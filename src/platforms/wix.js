"use strict";
const { sanitizeName } = require("../utils/text");
const { normalizeSkuKey } = require("../utils/sku");
const { barnetSpiritKind } = require("../utils/barnet_spirits");
const { removeGst } = require("../utils/price");
const { bottleFacts } = require("../utils/bottle_facts");
const { finalizeCategoryScan } = require("../tracker/finalize");

// Wix Stores storefronts. Every Wix site hands out a public app token at GET /_api/v1/access-tokens
// (`apps[<Wix Stores app id>].instance`), which authorises the stores-reader API
//   POST https://www.wixapis.com/stores-reader/v1/{collections|products}/query   header `Authorization: <instance>`
//   body {"query":{"paging":{"limit":100,"offset":N},"sort":"[{\"name\":\"asc\"}]"}}
// The token, the collection list and the WHOLE product list are fetched once per run (memoised on `ctx.store`) and
// shared by the categories: a full sweep is ~25 requests, and a server-side collection filter would not help because
// of the next point. Products carry no category name, only `collectionIds`, and `numberOfProducts` on a collection
// is stale (negative on Downtown), so only the product list is trusted.
//
// Collections are incomplete (measured 2026-12-11: Mixtale's whisky outside any spirit collection, Maco's flat
// "Spirits"), so a category is two scopes:
//   direct    collection names whose members are the category as the store files them (any product kept);
//   classify  collection names whose members are sorted into whisky / rum / gin by NAME with `barnetSpiritKind`
//             (recall-biased; leaks are hide candidates). The name "" is "in no collection but All Products".
// Only in-stock rows are kept (`stock.inStock`). The sort is by name, which can tie, so a sweep that does not return
// exactly `totalResults` distinct ids throws (a stock edit mid-sweep shifts pages).
//
// Price = `price.discountedPrice` (== `price.price` when not on sale). Wix exposes no tax-included flag per product;
// the product page carries `taxOnProduct:false` and a `showTaxDisclaimer` toggle whose meaning is not documented, so
// the basis is the caller's call: `gstIncluded` when the store's checkout adds no GST (the 5% is then taken off).
// Sku = the `sku` field typed in the store's admin: 6 digits = CSPC, 12-14 digits = UPC (`upc:`), 1-5 digits = a CSPC
// that lost its leading zeros (`id:`), anything else or empty = the synthetic `u:` url key.
const TOKEN_APP = "1380b703-ce81-ff05-f115-39571d94dfcd";
const PAGE_SIZE = 100;
const PAGE_HARD_CAP = 200;
const ALL_PRODUCTS = "All Products";

async function postQuery(ctx, host, kind, instance, offset, tag) {
	const body = JSON.stringify({ query: { sort: JSON.stringify([{ name: "asc" }]), paging: { limit: PAGE_SIZE, offset } } });
	const r = (await ctx.http.fetchJsonWithRetry(`https://www.wixapis.com/stores-reader/v1/${kind}/query`, tag, ctx.store.ua, {
		method: "POST",
		headers: { Authorization: instance, "Content-Type": "application/json" },
		body,
	})).json;
	if (!Array.isArray(r[kind])) throw new Error(`${ctx.store.key}: ${kind} query at offset ${offset} has no ${kind} array`);
	return r;
}

async function fetchCatalog(ctx, host) {
	const tok = (await ctx.http.fetchJsonWithRetry(`https://${host}/_api/v1/access-tokens`, `${ctx.store.key}:token`, ctx.store.ua)).json;
	const app = tok.apps[TOKEN_APP];
	if (app === undefined || typeof app.instance !== "string") throw new Error(`${ctx.store.key}: no Wix Stores token in access-tokens`);
	const instance = app.instance;

	const nameById = new Map();
	for (let offset = 0; ; offset += PAGE_SIZE) {
		const r = await postQuery(ctx, host, "collections", instance, offset, `${ctx.store.key}:collections:${offset}`);
		for (const c of r.collections) nameById.set(c.id, c.name);
		if (r.collections.length < PAGE_SIZE) break;
	}

	const products = new Map();
	let pages = 0;
	let total = null;
	for (let offset = 0; pages < PAGE_HARD_CAP; offset += PAGE_SIZE) {
		const r = await postQuery(ctx, host, "products", instance, offset, `${ctx.store.key}:products:${offset}`);
		pages++;
		total = r.totalResults;
		for (const p of r.products) products.set(p.id, p);
		if (r.products.length < PAGE_SIZE) break;
	}
	if (products.size !== total) {
		throw new Error(`${ctx.store.key}: product sweep returned ${products.size} distinct of ${total} (unstable paging)`);
	}
	return { nameById, products, pages };
}

function skuFor(ctx, raw, url) {
	const s = typeof raw === "string" ? raw.trim() : "";
	if (/^\d{6}$/.test(s)) return s;
	if (/^\d{12,14}$/.test(s)) return `upc:${s}`;
	if (/^\d{1,5}$/.test(s)) return normalizeSkuKey(`id:${s}`, { storeLabel: ctx.store.name, url });
	return normalizeSkuKey("", { storeLabel: ctx.store.name, url });
}

function createWixAdapter({ host, kind, direct, classify, allowName = null, gstIncluded = false }) {
	return async function scanCategory(ctx, prevDb, report) {
		const t0 = Date.now();
		if (!ctx.store._wixCatalog) ctx.store._wixCatalog = fetchCatalog(ctx, host);
		const { nameById, products, pages } = await ctx.store._wixCatalog;

		const known = new Set(nameById.values());
		for (const n of [...direct, ...classify]) {
			if (n !== "" && !known.has(n)) throw new Error(`${ctx.store.key}: no collection named ${JSON.stringify(n)}`);
		}

		const discovered = new Map();
		let soldOut = 0;
		let directKept = 0;
		for (const p of products.values()) {
			if (!p.visible) continue;
			const names = [];
			for (const id of p.collectionIds) {
				const n = nameById.get(id);
				if (n === undefined) throw new Error(`${ctx.store.key}: product ${p.id} is in unknown collection ${id}`);
				names.push(n);
			}
			let take = false;
			for (const n of names) if (direct.includes(n)) take = true;
			if (!take) {
				let scoped = false;
				const named = names.filter((n) => n !== ALL_PRODUCTS);
				if (named.length === 0 && classify.includes("")) scoped = true;
				for (const n of named) if (classify.includes(n)) scoped = true;
				take = scoped && barnetSpiritKind({ category_name: "", description: p.name }) === kind;
			} else {
				directKept++;
			}
			if (!take) continue;
			if (allowName !== null && !allowName(p.name)) continue;
			if (!p.stock.inStock) {
				soldOut++;
				continue;
			}
			const url = `${p.productPageUrl.base}${p.productPageUrl.path}`;
			const img = p.media && p.media.mainMedia && p.media.mainMedia.image ? p.media.mainMedia.image.url : "";
			const shown = `$${p.price.discountedPrice.toFixed(2)}`;
			discovered.set(url, {
				name: sanitizeName(p.name),
				price: gstIncluded ? removeGst(shown) : shown,
				url,
				sku: skuFor(ctx, p.sku, url),
				img,
				...bottleFacts({ text: p.description }),
			});
		}

		ctx.logger.ok(`${ctx.catPrefixOut} | wix sweepPages=${pages} products=${products.size} kept=${discovered.size} soldOut=${soldOut} direct=${directKept}`);
		finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: pages });
	};
}

module.exports = { createWixAdapter };
