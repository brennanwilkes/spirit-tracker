"use strict";
const { decodeHtml, cleanText } = require("../utils/html");
const { sanitizeName } = require("../utils/text");
const { isNonSpiritName } = require("../utils/nonspirit_names");
const { normalizeSkuKey } = require("../utils/sku");
const { finalizeCategoryScan } = require("../tracker/finalize");

// Always Liquor (alwaysliquor.ca, Calgary AB): Laravel storefront. `/shopby_subcat/<id>` returns the WHOLE sub-category
// on one page (`?page=N` is ignored and repeats it; measured 2026-12-11: scotch 14 = 55 cards, whisky 24 = 82, rum 28 =
// 41, gin 30 = 26, 25+51+20+16 = 112 in stock). A page 2 with ids page 1 lacks means pagination was added: throw.
// Cards carry no sku: `u:` url key from `productdetails/<id>`. The size sits in its own "SIZE : 750ml" line and is
// appended to a name that lacks one. Out of stock = `<div class="outofstock">`. Price is the number shown (no tax
// wording on the site). The same store is also iOrders tenant 5644; this site is the one used.
const HOST = "alwaysliquor.ca";
const SIZE_IN_NAME = /\d(?:\.\d+)?\s*(?:ml|cl|l|litre|liter)\b/i;

function parseCards(html) {
	const cards = new Map();
	for (const chunk of html.split('class="wa-theme-design-block"').slice(1)) {
		const t = /productdetails\/(\d+)"\s*>\s*<h5>([^<]*)<\/h5>/.exec(chunk);
		if (!t) throw new Error(`alwaysliquor: card without title: ${chunk.slice(0, 200)}`);
		const price = /name="product_price" value="(\d+(?:\.\d+)?)"/.exec(chunk);
		if (!price) throw new Error(`alwaysliquor: card without price: id ${t[1]}`);
		const size = /SIZE :\s*<\/span>\s*<span[^>]*>\s*([^<]*?)\s*<\/span>/.exec(chunk);
		const img = /<img src="([^"]+)"/.exec(chunk);
		cards.set(t[1], {
			id: t[1],
			name: cleanText(decodeHtml(t[2])),
			price: price[1],
			size: size ? cleanText(decodeHtml(size[1])) : "",
			img: img ? img[1] : "",
			inStock: !chunk.includes('class="outofstock"'),
		});
	}
	return cards;
}

function scan(subcat) {
	return async function scanCategory(ctx, prevDb, report) {
		const t0 = Date.now();
		const url = (page) => `https://${HOST}/shopby_subcat/${subcat}?page=${page}`;
		const p1 = await ctx.http.fetchTextWithRetry(url(1), `${ctx.store.key}:${ctx.cat.key}:p1`, ctx.store.ua);
		const cards = parseCards(p1.text);
		if (cards.size === 0) throw new Error(`${ctx.store.key} ${ctx.cat.key}: no product cards`);
		const p2 = await ctx.http.fetchTextWithRetry(url(2), `${ctx.store.key}:${ctx.cat.key}:p2`, ctx.store.ua);
		for (const id of parseCards(p2.text).keys()) {
			if (!cards.has(id)) throw new Error(`${ctx.store.key} ${ctx.cat.key}: page 2 has a new product ${id}; pagination now works`);
		}
		const discovered = new Map();
		let soldOut = 0;
		for (const c of cards.values()) {
			if (!c.inStock) {
				soldOut++;
				continue;
			}
			if (isNonSpiritName(c.name)) continue;
			const itemUrl = `https://${HOST}/productdetails/${c.id}`;
			const name = sanitizeName(c.name);
			discovered.set(itemUrl, {
				name: c.size === "" || SIZE_IN_NAME.test(name) ? name : `${name} ${c.size}`,
				price: `$${Number(c.price).toFixed(2)}`,
				url: itemUrl,
				sku: normalizeSkuKey("", { storeLabel: ctx.store.name, url: itemUrl }),
				img: c.img,
			});
		}
		ctx.logger.ok(`${ctx.catPrefixOut} | always listed=${cards.size} soldOut=${soldOut} kept=${discovered.size}`);
		finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: 2 });
	};
}

function createStore(defaultUa) {
	return {
		key: "alwaysliquor",
		region: "AB",
		name: "Always Liquor",
		host: HOST,
		ua: defaultUa,
		hostIntervalMs: 500,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{ key: "scotch", label: "Scotch", _scan: scan(14) },
			{ key: "whisky", label: "Whisky", _scan: scan(24) },
			{ key: "rum", label: "Rum", _scan: scan(28) },
			{ key: "gin", label: "Gin", _scan: scan(30) },
		],
	};
}

module.exports = { createStore };
