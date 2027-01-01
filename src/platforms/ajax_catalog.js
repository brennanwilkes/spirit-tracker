"use strict";
const { decodeHtml, cleanText } = require("../utils/html");
const { sanitizeName } = require("../utils/text");
const { normalizeSkuKey, skuQuality } = require("../utils/sku");
const { bottleFacts } = require("../utils/bottle_facts");
const { finalizeCategoryScan } = require("../tracker/finalize");

// "Ajax catalog" platform: PHP storefronts (Cloudflare-fronted, shared markup lineage; Liquorano's footer carries a
// commented-out "Designed By Thexim" credit) whose category pages are a shell and whose product cards come from
//   POST /ajax_request?action=render_product_only   form: cl=&pr=&cid=<ids>&ctid=<type id>&sort_by=product_id-desc&page=N
// Page 1 works through the same endpoint; a response without `load_more(` is the last page (20 cards per page).
// `cid` = a comma list of category ids (ORed; a parent id such as Crown's 21 lists its whole subtree), `ctid` = a
// product TYPE id (Liquorano: whisky 16 / scotch 17 / rum 10). Either may be empty / 0. A category here is
// `include` filters (union) minus `exclude` filters: Crown's catch-all "spirit" leaf has no filter of its own, so it
// is the parent subtree minus every child list (measured 2026-11-06: 4,042 parent rows, 3,880 in children).
//
// Skus are not in the listing. `POST /ajax_request?action=quick_product` form `pid=<id>` returns a ~2.5 KB fragment
// (the product page is ~200 KB) with the store's free-text "SKU" / "CODE" field, price, stock count and volume. The
// listing pid is store-internal and is never used as a sku. Only in-stock cards are hydrated, and a pid already in
// the previous DB (matched by the last url segment, so a renamed slug costs nothing) reuses its stored sku.
// The field is typed by hand in the store's admin: 6 digits = AGLC CSPC; 1-5 digits are real codes that lost their
// leading zeros (`12385` is Glenfiddich 12 = `012385` at every other store; Liquorano's 3-digit `893` = `000893`
// J.P. Wiser's Deluxe), so they take the `id:` zero-pad; anything else (`899003A`, a product name, 7+ digits)
// becomes the synthetic `u:` url key and is retried on every run. A fragment
// that is not a product page at all ("Product not found") throws.
//
// Flavours (card markup differs per site):
//   crown      `<!-- Single product Start -->` blocks, `<ins>CA$x</ins>` current price, `<del>` regular, an
//              `--badge out-of-stock` div for sold out. The quick view hides the sku in an HTML comment.
//   brandcard  `class="brand-card"` blocks with a `brand-size` line, `simple-price` (a sale card shows
//              `brand-sale-price` current + `brand-old-price` instead), "OUT OF STOCK" text; the quick view prints
//              `CODE: <b>797279</b>`.
// Names rarely carry a size (Crown ~6%); the volume (Crown: quick view "Volume: 750ML"; brandcard: the card's
// `brand-size`) is appended to a sizeless name, because a sizeless name blinds the linker's size screens. Crown's
// volume is recovered for later runs from the previous DB name (listing name + " " + volume), so it costs nothing
// once a pid is known. A product whose page has no volume label stays sizeless and is re-fetched every run.
const PAGE_HARD_CAP = 400;
const FORM_HEADERS = {
	"content-type": "application/x-www-form-urlencoded; charset=UTF-8",
	"x-requested-with": "XMLHttpRequest",
	accept: "*/*",
};
const SIZE_IN_NAME = /\d(?:\.\d+)?\s*(?:ml|cl|l|litre|liter)\b/i;

function priceString(raw, what) {
	const m = /^\s*(?:CA)?\$\s*([\d,]+\.\d{2})\s*$/.exec(raw);
	if (!m) throw new Error(`ajax_catalog: unparseable price ${JSON.stringify(raw)} (${what})`);
	return `$${m[1].replace(/,/g, "")}`;
}

function absoluteImg(src, host) {
	return new URL(decodeHtml(src), `https://${host}/`).href;
}

function pidFromUrl(url) {
	const m = /\/(\d+)$/.exec(url);
	if (!m) throw new Error(`ajax_catalog: url without a trailing pid: ${url}`);
	return m[1];
}

const FLAVOURS = {
	crown: {
		cardSplit: "<!-- Single product Start -->",
		parseCard(chunk, host) {
			const t = /single-product__info--title">\s*<a href="liquor\/([^"]+)\/(\d+)">([^<]*)<\/a>/.exec(chunk);
			if (!t) throw new Error(`ajax_catalog crown: card without title: ${chunk.slice(0, 200)}`);
			const price = /<ins>([^<]*)<\/ins>/.exec(chunk);
			if (!price) throw new Error(`ajax_catalog crown: card without price: pid ${t[2]}`);
			const img = /<img src="([^"]+)"/.exec(chunk);
			return {
				pid: t[2],
				slug: t[1],
				name: t[3],
				price: priceString(decodeHtml(price[1]), `pid ${t[2]}`),
				inStock: !/--badge out-of-stock/.test(chunk),
				img: img ? absoluteImg(img[1], host) : "",
				volume: "",
			};
		},
		parseQuickView(html) {
			const code = /<div class="label">SKU:<\/div>\s*<div class="content">([^<]*)<\/div>/.exec(html);
			const vol = /Volume:\s*([^<]+?)\s*<\/p>/i.exec(html);
			return {
				isProduct: html.includes("product-single-content__title"),
				code: code ? decodeHtml(code[1]).trim() : "",
				volume: vol ? cleanText(decodeHtml(vol[1])) : "",
			};
		},
	},
	brandcard: {
		cardSplit: 'class="brand-card',
		parseCard(chunk, host) {
			const t = /href="liquor\/([^"]+)\/(\d+)"[^>]*>\s*<h3 class="brand-title">([^<]*)<\/h3>/.exec(chunk);
			if (!t) throw new Error(`ajax_catalog brandcard: card without title: ${chunk.slice(0, 200)}`);
			const price = /(?:brand-sale-price|simple-price)"[^>]*>([^<]*)</.exec(chunk);
			if (!price) throw new Error(`ajax_catalog brandcard: card without price: pid ${t[2]}`);
			const size = /class="brand-size">([^<]*)</.exec(chunk);
			const img = /<img[^>]*\bsrc="([^"]+)"/.exec(chunk);
			return {
				pid: t[2],
				slug: t[1],
				name: t[3],
				price: priceString(decodeHtml(price[1]), `pid ${t[2]}`),
				inStock: !/OUT OF STOCK/.test(chunk),
				img: img ? absoluteImg(img[1], host) : "",
				volume: size ? cleanText(decodeHtml(size[1])) : "",
			};
		},
		parseQuickView(html) {
			const code = /CODE:\s*<b>([^<]*)<\/b>/.exec(html);
			const vol = /<th>Volume<\/th>\s*<td>\s*<p>([^<]*)<\/p>/i.exec(html);
			return {
				isProduct: html.includes("product-detail__wrapper"),
				code: code ? decodeHtml(code[1]).trim() : "",
				volume: vol ? cleanText(decodeHtml(vol[1])) : "",
			};
		},
	},
};

async function crawlFilter(ctx, flavour, host, filter, tagPrefix) {
	const maxPages = ctx.config.maxPages === null ? PAGE_HARD_CAP : Math.min(ctx.config.maxPages, PAGE_HARD_CAP);
	const cards = new Map();
	let page = 1;
	for (; page <= maxPages; page++) {
		const body = `cl=&pr=&cid=${filter.cid}&ctid=${filter.ctid}&sort_by=product_id-desc&page=${page}`;
		const { text } = await ctx.http.fetchTextWithRetry(
			`https://${host}/ajax_request?action=render_product_only`,
			`${ctx.store.key}:${ctx.cat.key}:${tagPrefix}:p${page}`,
			ctx.store.ua,
			{ method: "POST", headers: FORM_HEADERS, body, allowShortBody: true },
		);
		const chunks = text.split(flavour.cardSplit).slice(1);
		if (!chunks.length) {
			throw new Error(`${ctx.store.key} ${ctx.cat.key}: ${tagPrefix} page ${page} has no product cards (cid=${filter.cid} ctid=${filter.ctid})`);
		}
		for (const chunk of chunks) {
			const card = flavour.parseCard(chunk, host);
			cards.set(card.pid, card);
		}
		if (!text.includes("load_more(")) return { cards, pages: page };
	}
	if (ctx.config.maxPages !== null) return { cards, pages: maxPages };
	throw new Error(`${ctx.store.key} ${ctx.cat.key}: ${tagPrefix} more than ${PAGE_HARD_CAP} pages`);
}

async function fetchQuickView(ctx, flavour, host, pid) {
	const { text } = await ctx.http.fetchTextWithRetry(
		`https://${host}/ajax_request?action=quick_product`,
		`${ctx.store.key}:${ctx.cat.key}:quick:${pid}`,
		ctx.store.ua,
		{ method: "POST", headers: FORM_HEADERS, body: `pid=${pid}`, allowShortBody: true },
	);
	const qv = flavour.parseQuickView(text);
	if (!qv.isProduct) throw new Error(`${ctx.store.key}: quick view of pid ${pid} is not a product fragment: ${text.slice(0, 120)}`);
	return qv;
}

function skuFromCode(ctx, code, url) {
	if (/^\d{6}$/.test(code)) return code;
	if (/^\d{1,5}$/.test(code)) return normalizeSkuKey(`id:${code}`, { storeLabel: ctx.store.name, url });
	return normalizeSkuKey("", { storeLabel: ctx.store.name, url });
}

// `keepName(name)`: optional; a card whose name it rejects is skipped before any quick view (catch-all categories).
function createAjaxCatalogAdapter({ host, flavour: flavourKey, include, exclude = [], keepName = null }) {
	const flavour = FLAVOURS[flavourKey];
	if (!flavour) throw new Error(`ajax_catalog: unknown flavour ${flavourKey}`);
	return async function scanCategory(ctx, prevDb, report) {
		const t0 = Date.now();
		const cards = new Map();
		let pages = 0;
		for (const [i, filter] of include.entries()) {
			const r = await crawlFilter(ctx, flavour, host, filter, `inc${i}`);
			pages += r.pages;
			for (const [pid, card] of r.cards) cards.set(pid, card);
		}
		for (const [i, filter] of exclude.entries()) {
			const r = await crawlFilter(ctx, flavour, host, filter, `exc${i}`);
			pages += r.pages;
			for (const pid of r.cards.keys()) cards.delete(pid);
		}

		const prevByPid = new Map();
		for (const prev of prevDb.byUrl.values()) prevByPid.set(pidFromUrl(prev.url), prev);

		const discovered = new Map();
		let hydrated = 0;
		let soldOut = 0;
		let synthetic = 0;
		let offCategory = 0;
		for (const card of cards.values()) {
			if (!card.inStock) {
				soldOut++;
				continue;
			}
			const name = sanitizeName(card.name);
			if (keepName !== null && !keepName(name)) {
				offCategory++;
				continue;
			}
			const url = `https://${host}/liquor/${card.slug}/${card.pid}`;
			const prev = prevByPid.get(card.pid);
			const sized = SIZE_IN_NAME.test(name);

			let sku = prev !== undefined && skuQuality(prev.sku) === 3 ? prev.sku : "";
			let volume = card.volume;
			if (volume === "" && !sized && prev !== undefined && prev.name.startsWith(`${name} `)) {
				const suffix = prev.name.slice(name.length + 1);
				if (SIZE_IN_NAME.test(suffix)) volume = suffix;
			}
			if (sku === "" || (!sized && volume === "")) {
				const qv = await fetchQuickView(ctx, flavour, host, card.pid);
				hydrated++;
				sku = skuFromCode(ctx, qv.code, url);
				if (volume === "") volume = qv.volume;
			}
			if (sku.startsWith("u:")) synthetic++;

			const finalName = sized || volume === "" ? name : `${name} ${volume}`;
			discovered.set(url, { name: finalName, price: card.price, url, sku, img: card.img, ...bottleFacts({ size: volume }) });
		}

		ctx.logger.ok(
			`${ctx.catPrefixOut} | ajax-catalog pages=${pages} listed=${cards.size} soldOut=${soldOut} offCategory=${offCategory} kept=${discovered.size} quickViews=${hydrated} syntheticSku=${synthetic}`,
		);
		finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: pages + hydrated });
	};
}

module.exports = { createAjaxCatalogAdapter };
