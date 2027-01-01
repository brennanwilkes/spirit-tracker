"use strict";

// Elbow Liquor (Calgary, AB). Its 2026-09 vinox.ca storefront was replaced in 2026-12 by a new site back on
// elbowliquor.ca (`/catalog/<category>?page=N`, 24 cards per page, `/product/<slug>` pages); vinox.ca now
// redirects here and every old url 404s.
//
// Still a CASE-SALE shop: most product pages say "Sold By Case Only · Units Per Case: N" next to a per-unit
// price, which no one can pay for one bottle. Only single-bottle listings are tracked (rationale in
// src/CLAUDE.md §"Elbow Liquor"). The listing cards carry no case size and no code, so a product page is read
// for every card priced at least MIN_PRICE per unit; measured 2026-12-21 on all 1,557 whisky cards, the
// single-bottle listings under $150 were only 3-4.5 L party bottles (Canadian Club, Wiser's, Jack Daniel's,
// Highwood), and 52 of the 282 cards at $150+ were single-bottle (Bowmore 30/40, Glen Grant archive, Port
// Askaig 45 ...). The product page's JSON-LD `"sku"` is the real AGLC code.
//
// Only whisky has a category; rum and gin sit unlabelled in the 21K-row `/catalog`, so they are not tracked.

const { decodeHtml, cleanText, extractFirstImgUrl } = require("../utils/html");
const { normalizeSkuKey } = require("../utils/sku");
const { avoidMassRemoval } = require("../tracker/merge");
const { bottleFacts } = require("../utils/bottle_facts");
const { finalizeCategoryScan } = require("../tracker/finalize");

const HOST = "elbowliquor.ca";
const PAGE_HARD_CAP = 120;
const MIN_PRICE = 150;
const HOST_INTERVAL_MS = 500; // the 2.5 s default made a run of ~350 requests take 15 min

function priceNum(s) {
	const v = Number(String(s).replace(/[^0-9.]/g, ""));
	if (!Number.isFinite(v) || v <= 0) throw new Error(`elbow: unparseable price ${JSON.stringify(s)}`);
	return v;
}

function parseCatalogPage(html) {
	const out = [];
	for (const cell of String(html).split(/<div class="col">/i).slice(1)) {
		const url = /href="(https:\/\/elbowliquor\.ca\/product\/[^"]+)"/i.exec(cell)?.[1];
		if (!url) continue;
		const name = cleanText(decodeHtml(/class="card-title[^"]*">([\s\S]*?)<\/h5>/i.exec(cell)?.[1] || ""));
		const price = /class="h2">\s*\$([\d,.]+)/i.exec(cell)?.[1];
		if (!name || !price) throw new Error(`elbow: card without name or price at ${url}`);
		out.push({ name, url, unitPrice: priceNum(price), img: extractFirstImgUrl(cell, `https://${HOST}/`) });
	}
	return out;
}

function parseProductPage(html) {
	const s = String(html);
	const unit = /\$([\d,.]+)\s*\/\s*unit/i.exec(s)?.[1];
	if (!unit) throw new Error("elbow: product page without a per-unit price");
	return {
		caseOnly: /Sold By Case Only/i.test(s),
		sku: /"sku"\s*:\s*"(\d{4,7})"/.exec(s)?.[1] || "",
		unitPrice: priceNum(unit),
		facts: bottleFacts({
			size: /"name":"Size","value":"([^"]+)"/.exec(s)?.[1],
			abv: /"name":"ABV","value":"?([\d.]+)/.exec(s)?.[1],
			upc: /"gtin\d*":"(\d+)"/.exec(s)?.[1],
		}),
	};
}

async function scanCategoryElbow(ctx, prevDb, report) {
	const t0 = Date.now();
	const maxPages = ctx.config.maxPages === null ? PAGE_HARD_CAP : Math.min(ctx.config.maxPages, PAGE_HARD_CAP);

	const cards = new Map();
	let scanned = 0;
	let lastPage = 1;
	for (let page = 1; page <= Math.min(lastPage, maxPages); page++) {
		const url = `${ctx.cat.startUrl}${page > 1 ? `?page=${page}` : ""}`;
		const { text } = await ctx.http.fetchTextWithRetry(url, `elbow:${ctx.cat.key}:p${page}`, ctx.store.ua);
		scanned++;
		const rows = parseCatalogPage(text);
		if (!rows.length) throw new Error(`elbow: no product cards on ${url}`);
		for (const r of rows) cards.set(r.url, r);
		lastPage = Math.max(lastPage, ...[...text.matchAll(/[?&]page=(\d+)/gi)].map((m) => Number(m[1])));
	}
	if (lastPage > PAGE_HARD_CAP) throw new Error(`elbow: ${lastPage} pages exceeds the ${PAGE_HARD_CAP}-page cap`);

	const candidates = [...cards.values()].filter((c) => c.unitPrice >= MIN_PRICE);
	const details = [];
	for (const [i, c] of candidates.entries()) {
		const { text } = await ctx.http.fetchTextWithRetry(c.url, `elbow:${ctx.cat.key}:d${i}`, ctx.store.ua);
		details.push(parseProductPage(text));
	}

	const discovered = new Map();
	candidates.forEach((c, i) => {
		const d = details[i];
		if (d.caseOnly) return;
		discovered.set(c.url, {
			name: c.name,
			price: `$${d.unitPrice.toFixed(2)}`,
			url: c.url,
			sku: normalizeSkuKey(d.sku, { storeLabel: ctx.store.name, url: c.url }),
			img: c.img,
			...d.facts,
		});
	});

	ctx.logger.ok(
		`${ctx.catPrefixOut} | pages=${scanned} cards=${cards.size} >=$${MIN_PRICE}=${candidates.length} single-bottle=${discovered.size}`,
	);
	avoidMassRemoval(prevDb, discovered, ctx, `elbow pages=${scanned}`, report);
	finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: scanned });
}

function createStore(defaultUa) {
	return {
		key: "elbowliquor",
		region: "AB",
		name: "Elbow Liquor",
		host: HOST,
		hostIntervalMs: HOST_INTERVAL_MS,
		ua: defaultUa,
		scanCategory: scanCategoryElbow,
		categories: [{ key: "whisky", label: "Whisky", startUrl: `https://${HOST}/catalog/whisky` }],
	};
}

module.exports = { createStore, parseCatalogPage, parseProductPage };
