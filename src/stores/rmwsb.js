"use strict";
const { sanitizeName } = require("../utils/text");
const { decodeHtml } = require("../utils/html");
const { normalizeSkuKey } = require("../utils/sku");
const { isNonSpiritName } = require("../utils/nonspirit_names");
const { finalizeCategoryScan } = require("../tracker/finalize");

// Rocky Mountain Wine Spirits Beer (rockymountainwinespiritsbeer.com): custom PHP site since 2026-12 (was WooCommerce;
// the old host 301s here and wp-json is 404). Each category page `liquor/<slug>` embeds the category id list in its JS
// (`cid = '1,13,...'`) and its product count ("957 Products"); cards are paged by POST `ajax_request?action=render_product_only`
// (30 per page, sorted by `p.product_id-asc`, an immutable key, so appended products never shift earlier pages).
// The listing carries no product code: it comes from each product page's JSON-LD `"sku"` (6-digit CSPC), fetched only for
// urls whose sku the previous DB does not already hold. The listing INCLUDES sold-out products (38 of 64 sampled in
// scotch) with identical card markup, and the product page's JSON-LD `availability` says InStock for them too, so stock
// is read for every listed product from the compact quick-view endpoint (`ajax_request.php?action=quick_product`, ~5 KB,
// "N in stock"; the page itself shows "OUT OF STOCK"). Prices are PRE-TAX as shown (checkout adds 5% GST on the card
// price: 105.99 -> GST 5.30). Cards show the current price in `new-price` ("$22" or "$105.99").
// A product listed under several categories belongs to the first of CATEGORY_ORDER.
const ORIGIN = "https://www.rockymountainwinespiritsbeer.com";
const SORT = "p.product_id-asc";
const CATEGORY_ORDER = ["scotch", "american-whiskey", "world-whisky", "rum", "gin"];
const MAX_PAGES = 200;

let sweepPromise = null;

function parseCards(html) {
	const cards = [];
	const parts = html.split("wi-product-column").slice(1);
	for (const part of parts) {
		const a = part.match(/class="[^"]*product-name"[^>]*><a href="(liquor\/[^"]+\/(\d+))"[^>]*>([\s\S]*?)<\/a>/);
		if (!a) throw new Error(`rmwsb: card without a product link: ${part.slice(0, 200)}`);
		const p = part.match(/cu-product-price new-price">\s*\$([\d,]+(?:\.\d{1,2})?)\s*</);
		if (!p) throw new Error(`rmwsb: card without a price: ${a[1]}`);
		const img = part.match(/<img[^>]*class="lazyload img-product[^"]*"[^>]*src="([^"]+)"/);
		cards.push({
			id: a[2],
			url: `${ORIGIN}/${a[1]}`,
			name: sanitizeName(decodeHtml(a[3].replace(/<[^>]*>/g, "")).trim()),
			price: `$${Number(p[1].replace(/,/g, "")).toFixed(2)}`,
			img: img ? new URL(img[1], `${ORIGIN}/`).href : "",
		});
	}
	return cards;
}

async function sweepCategory(ctx, slug) {
	const tag = `${ctx.store.key}:${slug}`;
	const { text: page } = await ctx.http.fetchTextWithRetry(`${ORIGIN}/liquor/${slug}`, `${tag}:page`, ctx.store.ua);
	const cid = (page.match(/\bcid = '([\d,]+)'/) || [])[1];
	const total = Number(((page.match(/([\d,]+) Products/) || [])[1] || "").replace(/,/g, ""));
	if (!cid || !Number.isInteger(total) || total <= 0) throw new Error(`${tag}: no cid / product count on category page`);
	const byId = new Map();
	let pages = 0;
	for (let n = 1; n <= MAX_PAGES; n++) {
		const body = new URLSearchParams({
			cid, tp: "", br: "", gr: "", or: "", rg: "", sr: "", al: "", pr: "",
			sort_by: SORT, page: String(n), ctid: "0", is_gift: "",
		}).toString();
		const { text } = await ctx.http.fetchTextWithRetry(`${ORIGIN}/ajax_request?action=render_product_only`, `${tag}:p${n}`, ctx.store.ua, {
			method: "POST",
			headers: {
				"content-type": "application/x-www-form-urlencoded",
				"x-requested-with": "XMLHttpRequest",
				Origin: ORIGIN,
				Referer: `${ORIGIN}/liquor/${slug}`,
			},
			body,
		});
		const cards = parseCards(text);
		if (cards.length === 0) break;
		pages++;
		for (const c of cards) byId.set(c.id, c);
		if (!/Load More/.test(text)) break;
	}
	if (byId.size !== total) throw new Error(`${tag}: swept ${byId.size} unique products, page says ${total}`);
	return { cards: [...byId.values()], pages };
}

function sweepAll(ctx) {
	if (sweepPromise) return sweepPromise;
	sweepPromise = (async () => {
		const owner = new Map();
		const bySlug = new Map();
		for (const slug of CATEGORY_ORDER) {
			const { cards, pages } = await sweepCategory(ctx, slug);
			const mine = [];
			for (const c of cards) {
				if (owner.has(c.id)) continue;
				owner.set(c.id, slug);
				mine.push(c);
			}
			bySlug.set(slug, { cards: mine, pages, listed: cards.length });
		}
		return bySlug;
	})();
	sweepPromise.catch(() => {
		sweepPromise = null;
	});
	return sweepPromise;
}

const detailCache = new Map();

async function productDetail(ctx, url) {
	if (detailCache.has(url)) return detailCache.get(url);
	const { text } = await ctx.http.fetchTextWithRetry(url, `${ctx.store.key}:detail`, ctx.store.ua);
	const sk = text.match(/"sku"\s*:\s*"([^"]*)"/);
	if (!sk) throw new Error(`${ctx.store.key}: no JSON-LD sku on ${url}`);
	const raw = sk[1].trim();
	const input = /^\d{1,5}$/.test(raw) ? `id:${raw}` : /^\d{12,14}$/.test(raw) ? `upc:${raw}` : raw;
	const d = { sku: normalizeSkuKey(input, { storeLabel: ctx.store.name, url }) };
	detailCache.set(url, d);
	return d;
}

async function unitsInStock(ctx, id) {
	const { text } = await ctx.http.fetchTextWithRetry(`${ORIGIN}/ajax_request.php?action=quick_product`, `${ctx.store.key}:stock`, ctx.store.ua, {
		method: "POST",
		headers: {
			"content-type": "application/x-www-form-urlencoded",
			"x-requested-with": "XMLHttpRequest",
			Origin: ORIGIN,
			Referer: `${ORIGIN}/`,
		},
		body: `pid=${id}`,
	});
	const m = text.match(/(\d+)\s+in stock/i);
	if (!m) throw new Error(`${ctx.store.key}: no stock line in quick view of product ${id}`);
	return Number(m[1]);
}

function scan(slug) {
	return async function scanCategory(ctx, prevDb, report) {
		const t0 = Date.now();
		const bySlug = await sweepAll(ctx);
		const { cards, pages, listed } = bySlug.get(slug);
		const discovered = new Map();
		let fetched = 0;
		let outOfStock = 0;
		let filtered = 0;
		for (const c of cards) {
			if (isNonSpiritName(c.name)) {
				filtered++;
				continue;
			}
			if ((await unitsInStock(ctx, c.id)) === 0) {
				outOfStock++;
				continue;
			}
			const prev = prevDb.byUrl.get(c.url);
			let sku;
			if (prev && prev.sku !== "" && !prev.sku.startsWith("u:")) {
				sku = prev.sku;
			} else {
				const had = detailCache.has(c.url);
				const d = await productDetail(ctx, c.url);
				if (!had) fetched++;
				sku = d.sku;
			}
			discovered.set(c.url, { name: c.name, price: c.price, url: c.url, sku, img: c.img });
		}
		ctx.logger.ok(
			`${ctx.catPrefixOut} | rmwsb listed=${listed} owned=${cards.length} filtered=${filtered} oos=${outOfStock} detailFetches=${fetched} kept=${discovered.size}`,
		);
		finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: pages });
	};
}

function createStore(defaultUa) {
	const old = "https://rockymountainwinespiritsbeer.com/product-category";
	return {
		key: "rmwsb",
		region: "AB",
		name: "Rocky Mountain Wine Spirits Beer",
		host: "www.rockymountainwinespiritsbeer.com",
		ua: defaultUa,
		hostIntervalMs: 150,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			// The DB filename hashes startUrl: scotch / rum / gin keep their pre-2026-12 urls so their files persist. The old
			// whiskey category also held scotch, so its file got a new url: the narrower scan (28 of 52) would trip merge.js's
			// partial-scan guard forever; the old file is retired by the orphan sweep instead.
			{ key: "whiskey", label: "Whiskey", startUrl: `${ORIGIN}/liquor/american-whiskey`, _scan: scan("american-whiskey") },
			{ key: "scotch-whisky", label: "Scotch Whisky", startUrl: `${old}/liquor-spirits/scotch-whisky/`, _scan: scan("scotch") },
			{ key: "world-whisky", label: "World Whisky", startUrl: `${ORIGIN}/liquor/world-whisky`, _scan: scan("world-whisky") },
			{ key: "rum", label: "Rum", startUrl: `${old}/rum/`, _scan: scan("rum") },
			{ key: "gin", label: "Gin", startUrl: `${old}/gin/`, _scan: scan("gin") },
		],
	};
}

module.exports = { createStore };
