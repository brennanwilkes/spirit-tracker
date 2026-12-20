"use strict";

const { cleanText } = require("./html");
const { normalizeSkuKey } = require("./sku");
const { normalizeAbsUrl } = require("./url");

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

	return { name, price, url, sku, img };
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

module.exports = { barnetPickBestPrice, barnetIsNonProduct, barnetIsInStock, barnetNormalizeImgUrl, barnetItemToTracked, buildBarnetApiUrl };
