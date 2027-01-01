"use strict";

const { setTimeout: sleep } = require("timers/promises");
const { cleanText } = require("./html");
const { normalizeSkuKey } = require("./sku");
const { normalizeAbsUrl } = require("./url");
const { bottleFacts } = require("./bottle_facts");

const BARNET_IMG_BASE = "https://s.barnetnetwork.com/img/m/";

// The tracker records PRE-TAX prices (owner, 2026-10-21). `net_price` is the shop's pre-tax CURRENT price, sale
// included. At shops whose storefront shows tax-in prices, `sale_price` / `regular_price` are tax-in, at each
// product's own rate (Cheers: liquor x1.15, soda x1.12, water x1.05; Silver Springs x1.05 GST); elsewhere
// sale_price = net_price. So never substitute sale / regular: a missing net is an unknown price ("").
function barnetPickBestPrice(p) {
	const net = Number(String(p?.net_price ?? "").replace(/[^0-9.]/g, ""));
	return Number.isFinite(net) && net > 0 ? `$${net.toFixed(2)}` : "";
}

// Non-product rows (shipping, deposits, bag fees, tips, gift cards, donations, coupons, delivery)
// live in dedicated groups/categories, measured over ~200 shops (group|category): SERVICE|CHARGE FEE,
// SERVICE|LIQUOR RECYCLE, SERVICES|SERVICES, DELIVERY|DELIVERY FEE, UBER FEES|UBER FEES, CASH TIPS|CASH TIPS,
// DEPOSIT|DEPOSIT, DONATIONS|FUNDRAISER, GIFTCARD|GIFTCARD, COUPON|COUPON, and even SPIRITS|CHARGES
// (debit surcharge). Matched on those structured fields only, never the name (Depth Charge rum, Fee Brothers
// bitters, La Fee absinthe are real products).
const BARNET_NONPRODUCT_FIELD_RE = /\b(?:CHARGES?|FEES?|SERVICES?|DELIVERY|RECYCL\w*|ENVIRO\w*|DEPOSITS?|DONATIONS?|FUNDRAISER|GIFT ?CARDS?|COUPONS?|CASH TIPS|UBER|MEMBERSHIP|DISCOUNT)\b/i;

function barnetIsNonProduct(p) {
	return BARNET_NONPRODUCT_FIELD_RE.test(String(p?.group_name ?? "")) || BARNET_NONPRODUCT_FIELD_RE.test(String(p?.category_name ?? ""));
}

function barnetIsInStock(p, onHandOnly) {
	if (onHandOnly) {
		const n = Number(p?.on_hand);
		if (!Number.isFinite(n)) throw new Error(`barnet: onHandOnly row without on_hand (id ${p?.id})`);
		return n > 0;
	}
	if (p && p.available_for_sale === false) return false;
	const onHand = Number(p?.on_hand);
	if (Number.isFinite(onHand)) return onHand > 0;
	return Boolean(p?.available_for_sale);
}

/**
 * Normalize a Barnet API image path to a full CDN URL.
 * Already-absolute CDN URLs are returned as-is.
 * Relative paths are prepended with the Barnet CDN base.
 */
function barnetNormalizeImgUrl(raw) {
	const s = String(raw || "").trim();
	if (!s) return "";
	if (/^https?:\/\/s\.barnetnetwork\.com\/img\/m\//i.test(s)) return s;
	const noProto = s.replace(/^https?:\/\/[^/]+/i, "");
	const rel = noProto.replace(/^\/+/, "");
	if (rel && !/^data:/i.test(rel)) return `${BARNET_IMG_BASE}${rel}`;
	return "";
}

/**
 * Convert a Barnet API product object to a tracked item.
 * Returns null if the item is out of stock or missing required fields.
 */
function barnetItemToTracked(p, ctx, onHandOnly) {
	if (!p) return null;
	if (barnetIsNonProduct(p)) return null;
	if (!barnetIsInStock(p, onHandOnly)) return null;

	const url = normalizeAbsUrl(p.url, `https://${ctx.store.host}/`);
	if (!url) return null;

	const name = cleanText(p.description || p.name || "");
	if (!name) return null;

	const price = barnetPickBestPrice(p);

	const rawCspcId = String(p?.cspcid ?? "").trim();
	const hasCspcId = /^\d{1,11}$/.test(rawCspcId);
	const id = Number(p?.id);
	const rawSku = hasCspcId ? `id:${rawCspcId}` : Number.isFinite(id) ? `id:${id}` : "";
	const sku = normalizeSkuKey(rawSku, { storeLabel: ctx?.store?.name, url }) || rawSku || "";

	const img = barnetNormalizeImgUrl(p.image || p.image_url || p.img || "");

	// `alcohol` is "0.0000" when the shop has not filled it in
	return { name, price, url, sku, img, ...bottleFacts({ size: p.unit_name, abv: p.alcohol, text: p.more_info }) };
}

/**
 * Build a Barnet network API products request URL for a given page.
 * @param {string} host - store hostname (e.g. "shop.vintagespirits.ca")
 * @param {string} shopId - Barnet shop ID (e.g. "679-320")
 * @param {string} category - category name (e.g. "40 SPIRITS")
 * @param {string} subCategory - sub-category name (e.g. "RUM")
 * @param {number} page - 1-based page number
 * @param {string} [sortBy] - sort order (default "price_desc")
 */
function buildBarnetApiUrl(host, shopId, category, subCategory, page, sortBy = "price_desc") {
	const u = new URL(`https://${host}/api/shop/${shopId}/products`);
	u.searchParams.set("p", String(page));
	u.searchParams.set("show_on_web", "true");
	u.searchParams.set("sort_by", sortBy);
	u.searchParams.set("category", category);
	u.searchParams.set("sub_category", subCategory);
	u.searchParams.set("varital_name", "");
	u.searchParams.set("no_item_found", "No item found.");
	u.searchParams.set("avail_for_sale", "false");
	u.searchParams.set("_dc", String(Date.now()));
	return u.toString();
}

// Barnet's API intermittently answers a page with placeholder stock: every row `on_hand: 100` and
// `available_for_sale: true`, sold-out rows included (Sherbrooke 753, 2026-12-22: 28 of 145 pages, a third of
// those rows really at 0). The rows look valid, so they would read as restocks. Re-request the page; if it
// stays that way throw an error marked `fillerPage`, which callers must let fail the category (an aborted
// sweep that keeps going can drop up to 40% of the listings, see avoidMassRemoval).
const FILLER_MIN_ROWS = 3;
const FILLER_RETRY_DELAYS_MS = [1500, 4000, 10000];

async function fetchBarnetPage(ctx, url, tag, opts) {
	for (let attempt = 0; ; attempt++) {
		const r = await ctx.http.fetchJsonWithRetry(url, tag, ctx.store.ua, opts);
		const rows = Array.isArray(r?.json?.items) ? r.json.items : [];
		if (rows.length < FILLER_MIN_ROWS || !rows.every((p) => Number(p.on_hand) === 100)) return r;
		if (attempt === FILLER_RETRY_DELAYS_MS.length) {
			const err = new Error(`Barnet placeholder stock: all ${rows.length} rows at on_hand 100 after ${attempt} re-requests (${tag})`);
			err.fillerPage = true;
			throw err;
		}
		ctx.logger.warn(`${ctx.catPrefixOut} | Barnet placeholder stock (all ${rows.length} rows at 100) on ${tag}; re-requesting.`);
		await sleep(FILLER_RETRY_DELAYS_MS[attempt]);
	}
}

module.exports = { fetchBarnetPage, barnetPickBestPrice, barnetIsNonProduct, barnetIsInStock, barnetNormalizeImgUrl, barnetItemToTracked, buildBarnetApiUrl };
