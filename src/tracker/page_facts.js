"use strict";

// Reads the product pages of shops whose lists do not state size and strength, a few per run, each page once.
// Runs after every store has been scanned: a page that cannot be read is tried again next run and never fails a scan.
//
// A row whose page was read gets `pageRead` (a date). What the page said is kept for good. When it left the size or the strength
// out, the page is read again after RETRY_DAYS, in case the shop has filled it in since.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const { listDbFiles, writeJsonAtomic } = require("./db");
const { FACT_KEYS, parseSizeField, bottleFacts } = require("../utils/bottle_facts");
const { cleanText, decodeHtml, stripTags } = require("../utils/html");
const { shopifyFacts } = require("../utils/shopify");

const MAX_PER_STORE = 40;
const RETRY_DAYS = 90;
const RETRY_SPREAD_DAYS = 60;
const GIVE_UP_AFTER = 3;

/** The product's own part of the page: the rest shows other bottles, with their sizes and strengths. */
function between(html, start, end) {
	const i = html.indexOf(start);
	if (i < 0) throw new Error(`no ${JSON.stringify(start)} on the page`);
	const j = html.indexOf(end, i + start.length);
	if (j < 0) throw new Error(`no ${JSON.stringify(end)} on the page`);
	return html.slice(i, j);
}

/** The size named by a line of its own ("<i>750 ml</i>"), when there is only one. */
function sizeLine(block) {
	const sizes = new Set();
	for (const line of block.split(/<[^>]+>|[\r\n•|]/)) {
		const text = cleanText(decodeHtml(line));
		const ml = /[a-z]/i.test(text) ? parseSizeField(text) : null;
		if (ml !== null) sizes.add(ml);
	}
	return sizes.size === 1 ? [...sizes][0] : "";
}

/** A Shopify product as JSON: description, variant name and barcode, without the rest of the page. */
function shopifyProduct(text) {
	const p = JSON.parse(text);
	const variant = p.variants.find((v) => v.available) ?? p.variants[0];
	return shopifyFacts({ tags: p.tags, body_html: p.description }, variant);
}

const SHOPIFY_JSON = new Set(["vessel", "willowpark"]);

const READERS = {
	vessel: shopifyProduct,
	willowpark: shopifyProduct,
	kwm(html) {
		const block = between(html, "product-main-desc", "<!-- Add to Cart -->");
		return bottleFacts({ size: sizeLine(block), text: block });
	},
	kegncork(html) {
		const block = between(html, 'id="accordion--description"', "</div>");
		return bottleFacts({ size: sizeLine(block), text: block });
	},
	strath(html) {
		const line = /<p>([^<]*•[^<]*(?:In Stock|Sold Out|Remaining|Available|Left)[^<]*)<\/p>/i.exec(html);
		if (!line) throw new Error("no strength / size line on the page");
		return bottleFacts({ size: sizeLine(line[1]), text: line[1] });
	},
	rmwsb(html) {
		const field = (label) => cleanText(stripTags(new RegExp(`<h5>${label}:</h5>\\s*<span[^>]*>([^<]*)`, "i").exec(html)?.[1] ?? ""));
		if (field("SKU") === "") throw new Error("no SKU on the page");
		return bottleFacts({ size: field("Volume"), abv: field("ALCOHOL"), upc: /"gtin\d*"\s*:\s*"(\d+)"/.exec(html)?.[1] });
	},
};

function retryDue(row, now) {
	const spread = parseInt(crypto.createHash("sha1").update(row.url).digest("hex").slice(0, 8), 16) % RETRY_SPREAD_DAYS;
	return now - Date.parse(row.pageRead) > (RETRY_DAYS + spread) * 864e5;
}

function needsPage(row, now) {
	if (row.removed) return false;
	const sizeKnown = row.ml !== undefined || /\d\s*(?:ml|cl|l|lt|litres?|liters?)\b/i.test(row.name);
	const strengthKnown = row.abv !== undefined || /\d\s*%/.test(row.name);
	if (sizeKnown && strengthKnown) return false;
	return row.pageRead === undefined || retryDue(row, now);
}

async function readStorePages(store, { config, logger, http, report, maxPerStore }) {
	const read = READERS[store.key];
	const now = Date.now();
	const files = listDbFiles(config.dbDir)
		.filter((f) => path.basename(f).startsWith(`${store.key}__`))
		.map((file) => ({ file, db: JSON.parse(fs.readFileSync(file, "utf8")), changed: false }));

	// One bottle can stand on two shelves
	const byUrl = new Map();
	for (const f of files)
		for (const row of f.db.items) {
			if (!needsPage(row, now)) continue;
			if (!byUrl.has(row.url)) byUrl.set(row.url, []);
			byUrl.get(row.url).push({ f, row });
		}

	// This run's new listings first: the linker looks at them next.
	const fresh = new Set(report.newItems.map((it) => it.url));
	const queue = [...byUrl.keys()].sort((a, b) => fresh.has(b) - fresh.has(a)).slice(0, maxPerStore);

	let done = 0;
	let found = 0;
	let failedInARow = 0;
	for (const url of queue) {
		let facts;
		try {
			const pageUrl = SHOPIFY_JSON.has(store.key) ? `${url.split("?")[0]}.js` : url;
			const { text } = await http.fetchTextWithRetry(pageUrl, `${store.key}:page-facts`, store.ua, { retries: 1 });
			facts = read(text);
		} catch (e) {
			logger.warn(`${store.name} | page not read: ${url}: ${e.message}`);
			if (++failedInARow === GIVE_UP_AFTER) break;
			continue;
		}
		failedInARow = 0;
		done++;
		if (Object.keys(facts).length > 0) found++;
		for (const { f, row } of byUrl.get(url)) {
			for (const k of FACT_KEYS) if (facts[k] !== undefined) row[k] = facts[k];
			row.pageRead = new Date(now).toISOString().slice(0, 10);
			f.changed = true;
		}
	}
	for (const { file, db, changed } of files) if (changed) writeJsonAtomic(file, { ...db, items: db.items.map(orderKeys) });
	logger.ok(`${store.name} | product pages read=${done} with facts=${found} still to read=${byUrl.size - done}`);
}

/** The key order db.js writes, so that the next scan does not rewrite the file. */
function orderKeys({ removed, pageRead, ml, abv, upc, ...rest }) {
	return JSON.parse(JSON.stringify({ ...rest, ml, abv, upc, pageRead, removed }));
}

async function readPageFacts(stores, { config, logger, http, report, maxPerStore = MAX_PER_STORE }) {
	if (config.maxPages !== null) return;
	const failed = new Set(report.failedCategories.map((f) => f.key));
	const wanted = stores.filter((s) => READERS[s.key] !== undefined && !failed.has(s.key));
	await Promise.all(wanted.map((store) => readStorePages(store, { config, logger, http, report, maxPerStore })));
}

module.exports = { readPageFacts, READERS, needsPage };
