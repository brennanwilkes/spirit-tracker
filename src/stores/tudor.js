"use strict";

const { cleanText } = require("../utils/html");
const { normalizeCspc, normalizeSkuKey, pickBetterSku, needsSkuDetail } = require("../utils/sku");
const { padLeft, padRight, firstNonEmptyStr } = require("../utils/string");
const { kbStr, secStr, pageStr, cad: money } = require("../utils/format");
const { normalizeAbsUrl: _normUrl } = require("../utils/url");
const { shopifyGqlPost } = require("../utils/shopify");

const { bottleFacts } = require("../utils/bottle_facts");
const { finalizeCategoryScan } = require("../tracker/finalize");

/* ---------------- constants ---------------- */

const HOST = "www.tudorhouseliquorstore.com";
const BASE = `https://${HOST}`;
const STORE_ID = "TUDOR_HOUSE_0";
const GQL_URL = "https://production-storefront-api-mlwv4nj3rq-uc.a.run.app/graphql";

/* ---------------- helpers ---------------- */

const normalizeAbsUrl = (raw) => _normUrl(raw, `${BASE}/`);

const isSyntheticSku = needsSkuDetail;

// If SKU is <6 chars, namespace it (per your request) to reduce collisions.
// Also: DO NOT run numeric SKUs through normalizeCspc (some normalizers hash arbitrary strings).
function normalizeTudorSku(rawSku) {
	const s = String(rawSku || "").trim();
	if (!s) return "";

	if (/^id:/i.test(s)) return s;
	if (/^u:/i.test(s)) return s;

	// numeric SKU like 67433
	if (/^\d+$/.test(s)) {
		return s.length < 6 ? `id:${s}` : s;
	}

	// short alnum SKU -> namespace
	if (s.length < 6) return `id:${s}`;

	// for other formats, keep your existing normalization
	// (if normalizeCspc returns empty, fall back to the raw string)
	return normalizeCspc(s) || s;
}

function tudorProductUrl(ctx, slug) {
	// Site URLs look like: /TUDOR_HOUSE_0/product/spirits/<subcat>/<slug>
	const root = ctx?.cat?.tudorRootSlug || "spirits";
	const sub = ctx?.cat?.tudorSubSlug || "";
	const path = `/${STORE_ID}/product/${encodeURIComponent(root)}/${encodeURIComponent(sub)}/${encodeURIComponent(slug)}`;
	return new URL(path, BASE).toString();
}

// Strip any size token already baked into a product name so we can append the
// authoritative one from the variant (e.g. "BALLANTINES 750ML" -> "BALLANTINES").
function stripSizeTokens(name) {
	let s = String(name || "").replace(/\|/g, " ");
	s = s.replace(/\b\d+(?:\.\d+)?\s*(?:ML|L)\b/gi, " "); // 750ML, 1.75L, 1L
	s = s.replace(/(^|\s)\.\d{3,4}\b/g, " "); // .750 / .375
	return s.replace(/\s{2,}/g, " ").trim();
}

// Multi-size products share one product page; disambiguate listings by SKU in a
// query param so each size is a distinct, stable URL (the page ignores the param).
function tudorVariantUrl(productUrl, discriminator) {
	try {
		const u = new URL(productUrl);
		u.searchParams.set("variant", String(discriminator || "").trim());
		return u.toString();
	} catch {
		return productUrl;
	}
}

function variantImg(v, p) {
	return normalizeAbsUrl(firstNonEmptyStr(v?.image, p?.gulpImages, p?.posImages, p?.customImages, p?.imageIds));
}

function parseDisplayPriceFromHtml(html) {
	const s = String(html || "");

	// Narrow to the main price container first (avoid grabbing retail-price)
	const block =
		s.match(/<div[^>]*class=["'][^"']*price-container[^"']*["'][^>]*>([\s\S]{0,800})<\/div>/i) ||
		s.match(/<div[^>]*class=["'][^"']*\bprice\b[^"']*["'][^>]*>([\s\S]{0,800})<\/div>/i);

	const hay = block ? block[1] : s;

	// Remove retail-price spans so we pick the live price first
	const cleaned = hay.replace(/<span[^>]*class=["'][^"']*retail-price[^"']*["'][^>]*>[\s\S]*?<\/span>/gi, " ");

	const m = cleaned.match(/\$\s*([0-9]+(?:\.[0-9]{2})?)/);
	if (!m) return null;

	const n = Number(m[1]);
	return Number.isFinite(n) ? n : null;
}

function pickAnySkuFromProduct(p) {
	const vs = Array.isArray(p?.variants) ? p.variants : [];
	for (const v of vs) {
		const s = String(v?.sku || "").trim();
		if (s) return s;
	}
	return "";
}

function pickInStockVariantWithFallback(p) {
	const vs = Array.isArray(p?.variants) ? p.variants : [];
	const inStock = vs.find((v) => Number(v?.quantity) > 0);
	return inStock || vs[0] || null;
}

/* ---------------- GQL queries ---------------- */

const PRODUCTS_QUERY = `
  query(
    $allTags: [String],
    $anyTags: [String],
    $collectionSlug: String,
    $countries: [String],
    $isBestSeller: Boolean,
    $isNewArrival: Boolean,
    $isFeatured: Boolean,
    $isFeaturedOnHomepage: Boolean,
    $isOnSale: Boolean,
    $isStaffPick: Boolean,
    $pageCursor: String,
    $pageLimit: Int,
    $priceMin: Float,
    $priceMax: Float,
    $quantityMin: Float,
    $regions: [String],
    $brandValue: String,
    $searchValue: String,
    $sortOrder: String,
    $sortBy: String,
    $storeId: String!,
  ) {
    products(
      allTags: $allTags,
      anyTags: $anyTags,
      collectionSlug: $collectionSlug,
      countries: $countries,
      isBestSeller: $isBestSeller,
      isNewArrival: $isNewArrival,
      isFeatured: $isFeatured,
      isFeaturedOnHomepage: $isFeaturedOnHomepage,
      isOnSale: $isOnSale,
      isStaffPick: $isStaffPick,
      pageCursor: $pageCursor,
      pageLimit: $pageLimit,
      sortBy: $sortBy,
      sortOrder: $sortOrder,
      priceMin: $priceMin,
      priceMax: $priceMax,
      quantityMin: $quantityMin,
      regions: $regions,
      brandValue: $brandValue,
      searchValue: $searchValue,
      storeId: $storeId,
    ) {
      items {
        id
        name
        slug
        priceFrom
        priceTo
        isOnSale
        variants { id price retailPrice quantity sku volume shortName fullName image deposit }
        gulpImages
        posImages
        customImages
      }
      nextPageCursor
      totalCount
    }
  }
`;

// ONLY for limited image supplementation (within a small budget)
const PRODUCTS_BY_SKU_QUERY = `
  query(
    $sku: String!,
    $storeId: String
  ) {
    productsBySku(
      sku: $sku,
      storeId: $storeId
    ) {
      items {
        id
        slug
        imageIds
        posImages
        customImages
        gulpImages
        variants { id image price quantity sku deposit }
      }
      nextPageCursor
      totalCount
    }
  }
`;

async function fetchProductsPage(ctx, cursor) {
	const vars = {
		storeId: STORE_ID,
		allTags: ctx.cat.tudorAllTags || ["spirits", ctx.cat.tudorSubSlug],
		anyTags: null,
		pageCursor: cursor || null,
		pageLimit: 100,
		sortBy: "name",
		sortOrder: "asc",
		priceMin: null,
		priceMax: null,
		quantityMin: null,
	};

	const r = await shopifyGqlPost(ctx, GQL_URL, `tudor:gql:products:${ctx.cat.key}`, PRODUCTS_QUERY, vars);

	if (r?.status !== 200 || !r?.json?.data?.products) {
		const errs = Array.isArray(r?.json?.errors) ? r.json.errors : [];
		const msg = errs.length ? errs.map((e) => e?.message || String(e)).join(" | ") : `HTTP ${r?.status}`;
		throw new Error(`Tudor products query failed: ${msg}`);
	}

	return r.json.data.products;
}

/* ---------------- GQL bySku helper (image-only within budget) ---------------- */

async function fetchProductBySku(ctx, sku) {
	const s = String(sku || "").trim();
	if (!s) return null;

	if (!ctx._tudorSkuCache) ctx._tudorSkuCache = new Map();
	if (ctx._tudorSkuCache.has(s)) return ctx._tudorSkuCache.get(s);

	const r = await shopifyGqlPost(ctx, GQL_URL, `tudor:gql:bySku:${ctx.cat.key}:${s}`, PRODUCTS_BY_SKU_QUERY, {
		sku: s,
		storeId: STORE_ID,
	});

	let out = null;
	if (r?.status === 200 && r?.json?.data?.productsBySku?.items?.length) {
		out = r.json.data.productsBySku.items[0] || null;
	}

	ctx._tudorSkuCache.set(s, out);
	return out;
}

async function supplementImageFromSku(ctx, skuProbe) {
	const prod = await fetchProductBySku(ctx, skuProbe);
	if (!prod) return null;

	const v = pickInStockVariantWithFallback(prod);
	const img = normalizeAbsUrl(
		firstNonEmptyStr(v?.image, prod?.gulpImages, prod?.posImages, prod?.customImages, prod?.imageIds),
	);

	return img ? { img } : null;
}

/* ---------------- HTML product page fallback (SKU + optional image) ---------------- */

// Budgets (per category run). Override via ctx.config.tudorHtmlBudget / ctx.config.tudorGqlBudget.
const DETAIL_HTML_BUDGET_DEFAULT = 200;
const DETAIL_GQL_BUDGET_DEFAULT = 10;

function parseSkuFromHtml(html) {
	const s = String(html || "");

	// 1) Visible block: <div class="sku ...">SKU: 67433</div>
	const m1 = s.match(/>\s*SKU:\s*([A-Za-z0-9._-]+)\s*</i) || s.match(/\bSKU:\s*([A-Za-z0-9._-]+)\b/i);
	if (m1 && m1[1]) return String(m1[1]).trim();

	// 2) Embedded SAPPER preloaded JSON has variants with `"sku":"67433"`
	const m2 = s.match(/"sku"\s*:\s*"([^"]+)"/i);
	return m2 && m2[1] ? String(m2[1]).trim() : "";
}

function parseOgImageFromHtml(html) {
	const s = String(html || "");
	const m =
		s.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/i) ||
		s.match(/name=["']twitter:image["'][^>]*content=["']([^"']+)["']/i);
	return m ? String(m[1] || "").trim() : "";
}

async function tudorFetchHtml(ctx, label, url) {
	// Use ctx.http so pacing/throttle is respected.
	if (ctx?.http?.fetchTextWithRetry) {
		return await ctx.http.fetchTextWithRetry(url, label, ctx.store.ua, {
			method: "GET",
			headers: {
				Accept: "text/html,application/xhtml+xml",
				Referer: `${BASE}/`,
			},
		});
	}

	// Best-effort fallback if your wrapper has a generic fetchWithRetry.
	if (ctx?.http?.fetchWithRetry) {
		const r = await ctx.http.fetchWithRetry(url, label, ctx.store.ua, {
			method: "GET",
			headers: {
				Accept: "text/html,application/xhtml+xml",
				Referer: `${BASE}/`,
			},
		});

		const body = r?.text ?? r?.body ?? r?.data ?? "";
		const text =
			typeof body === "string"
				? body
				: Buffer.isBuffer(body)
					? body.toString("utf8")
					: body && typeof body === "object" && typeof body.toString === "function"
						? body.toString()
						: "";

		return { status: r?.status, text, bytes: r?.bytes, ms: r?.ms };
	}

	throw new Error("No HTML fetch method available on ctx.http (need fetchTextWithRetry or fetchWithRetry).");
}

async function tudorDetailFromProductPage(ctx, url) {
	if (!ctx._tudorHtmlCache) ctx._tudorHtmlCache = new Map();
	if (ctx._tudorHtmlCache.has(url)) return ctx._tudorHtmlCache.get(url);

	let out = null;
	try {
		const r = await tudorFetchHtml(ctx, `tudor:html:${ctx.cat.key}`, url);
		if (r?.status === 200 && typeof r?.text === "string" && r.text.length) {
			const rawSku = parseSkuFromHtml(r.text);
			const sku = normalizeTudorSku(rawSku);
			const img = normalizeAbsUrl(parseOgImageFromHtml(r.text));
			const priceNum = parseDisplayPriceFromHtml(r.text);

			out = { sku, img, priceNum };
		}
	} catch {
		out = null;
	}

	ctx._tudorHtmlCache.set(url, out);
	return out;
}

/* ---------------- item builder (fast, no extra calls) ---------------- */

// One product page can expose several sizes via a variant <select>, each with its
// own real CSPC SKU, price, and shortName ("375ML"). The GQL listing query carries
// all of that, so we emit ONE listing per in-stock variant — no detail fetch needed
// for price/size. Single-variant products keep their bare URL and name unchanged.
function tudorItemsFromProduct(p, ctx) {
	if (!p) return [];

	const name = cleanText(p?.name || "");
	const slug = String(p?.slug || "").trim();
	if (!name || !slug) return [];

	const productUrl = tudorProductUrl(ctx, slug);
	const variants = Array.isArray(p?.variants) ? p.variants : [];
	const isMulti = variants.length >= 2;

	const variantSnapshot = variants.map((x) => ({
		sku: String(x?.sku || "").trim(),
		price: x?.price,
		retailPrice: x?.retailPrice,
		quantity: x?.quantity,
	}));

	if (!isMulti) {
		const v = variants[0] || null;
		if (v && Number(v?.quantity) <= 0) return []; // only keep in-stock

		const skuRaw = String(v?.sku || "").trim() || pickAnySkuFromProduct(p);
		return [
			{
				name,
				price: money(v?.price ?? p?.priceFrom ?? p?.priceTo),
				url: productUrl,
				sku: normalizeTudorSku(skuRaw),
				img: variantImg(v, p),
				...bottleFacts({ size: v?.shortName }),
				_skuProbe: skuRaw,
				_variants: variantSnapshot,
				_multi: false,
			},
		];
	}

	const out = [];
	for (const v of variants) {
		if (Number(v?.quantity) <= 0) continue; // only keep in-stock sizes

		const skuRaw = String(v?.sku || "").trim();
		const size = cleanText(v?.shortName || "");
		const url = tudorVariantUrl(productUrl, skuRaw || v?.id || "");

		out.push({
			name: size ? `${stripSizeTokens(name)} ${size}`.trim() : name,
			price: money(v?.price ?? p?.priceFrom),
			url,
			sku: normalizeTudorSku(skuRaw),
			img: variantImg(v, p),
			...bottleFacts({ size: v?.shortName }),
			_skuProbe: skuRaw,
			_variants: variantSnapshot,
			_multi: true,
		});
	}
	return out;
}

/* ---------------- repair (second pass, budgeted) ---------------- */

async function tudorRepairItem(ctx, it) {
	// Multi-variant items already carry authoritative per-variant SKU/price/size from
	// GQL — never override those from the shared HTML page (it only shows one size).
	// Repair only fills a missing image via the budgeted bySku lookup.
	if (it._multi) {
		if (!it.img) {
			const skuProbe = String(it._skuProbe || "").trim();
			if (skuProbe) {
				const supp = await supplementImageFromSku(ctx, skuProbe);
				if (supp?.img) it.img = supp.img;
			}
		}
		if (isSyntheticSku(it.sku)) it.sku = normalizeCspc(it.url) || "";
		return it;
	}

	// Single-variant: HTML page unambiguously describes the one listing.
	if (isSyntheticSku(it.sku)) {
		const d = await tudorDetailFromProductPage(ctx, it.url);

		if (d?.sku && !isSyntheticSku(d.sku)) it.sku = d.sku;
		if (!it.img && d?.img) it.img = d.img;
		if (Number.isFinite(d?.priceNum)) it.price = money(d.priceNum);
	}

	// Missing image -> limited productsBySku (existing behavior)
	if (!it.img) {
		const skuProbe = String(it._skuProbe || "").trim();
		if (skuProbe) {
			const supp = await supplementImageFromSku(ctx, skuProbe);
			if (supp?.img) it.img = supp.img;
		}
	}

	// Final fallback ONLY after repair attempts (stability)
	if (isSyntheticSku(it.sku)) it.sku = normalizeCspc(it.url) || "";

	return it;
}

/* ---------------- scanner ---------------- */

async function scanCategoryTudor(ctx, prevDb, report) {
	const t0 = Date.now();
	const discovered = new Map();

	const maxPages = ctx.config.maxPages === null ? 500 : Math.min(ctx.config.maxPages, 500);
	let cursor = null;
	let done = 0;

	const needsDetail = [];

	for (let page = 1; page <= maxPages; page++) {
		const tPage = Date.now();

		const prod = await fetchProductsPage(ctx, cursor);
		const arr = Array.isArray(prod?.items) ? prod.items : [];

		let kept = 0;
		for (const p of arr) {
			for (const it of tudorItemsFromProduct(p, ctx)) {
				// If a single-size product was re-SKU'd at the same URL — its tracked CSPC
				// no longer matches any live variant (e.g. it dropped from two sizes to
				// one and the old size was delisted) — route the live listing through a
				// fresh variant-keyed URL. Otherwise merge's same-URL pickBetterSku keeps
				// the stale CSPC forever (CSPC-vs-CSPC tie favours the existing value).
				// Multi-size items are already variant-keyed, so this only touches singles.
				const skuKeyOf = (s) => normalizeSkuKey(s, { storeLabel: ctx.store.name, url: it.url });
				let prev = prevDb?.byUrl?.get(it.url) || null;
				if (!it._multi && prev && !isSyntheticSku(it.sku) && it._skuProbe) {
					const prevKey = skuKeyOf(prev.sku);
					const currentKeys = new Set((it._variants || []).map((v) => skuKeyOf(normalizeTudorSku(v.sku))));
					if (prevKey && !/^u:/i.test(prevKey) && !currentKeys.has(prevKey)) {
						it.url = tudorVariantUrl(it.url, it._skuProbe);
						prev = prevDb?.byUrl?.get(it.url) || null;
					}
				}

				// Seed image from cache, and recover a real SKU from history only when the
				// fresh one is synthetic (a real live CSPC always stands on its own).
				if (prev) {
					if (isSyntheticSku(it.sku)) it.sku = pickBetterSku(it.sku, prev.sku);
					if (!it.img && prev.img) it.img = prev.img;
				}

				// queue only; do not do detail calls inline. Multi-variant items already
				// have authoritative price/sku/size from GQL — only fetch for sku/image.
				if (isSyntheticSku(it.sku) || !it.img) needsDetail.push(it);

				discovered.set(it.url, it);
				kept++;
			}
		}

		done++;

		const ms = Date.now() - tPage;
		ctx.logger.ok(
			`${ctx.catPrefixOut} | Page ${pageStr(page, maxPages)} | 200 | items=${padLeft(
				kept,
				3,
			)} | bytes=${kbStr(0)} | ${padRight(ctx.http.inflightStr(), 11)} | ${secStr(ms)}`,
		);

		cursor = prod?.nextPageCursor || null;
		if (!cursor || !arr.length) break;
	}

	// second pass: repair with budgets
	const htmlBudget = Number.isFinite(ctx.config.tudorHtmlBudget)
		? ctx.config.tudorHtmlBudget
		: DETAIL_HTML_BUDGET_DEFAULT;

	const gqlBudget = Number.isFinite(ctx.config.tudorGqlBudget)
		? ctx.config.tudorGqlBudget
		: DETAIL_GQL_BUDGET_DEFAULT;

	let htmlUsed = 0;
	let gqlUsed = 0;

	for (const it of needsDetail) {
		const wantsHtml = !it._multi && isSyntheticSku(it.sku);
		const wantsGql = !it.img && String(it._skuProbe || "").trim();

		// enforce caps
		if (wantsHtml && htmlUsed >= htmlBudget && (!wantsGql || gqlUsed >= gqlBudget)) continue;
		if (wantsGql && gqlUsed >= gqlBudget && (!wantsHtml || htmlUsed >= htmlBudget)) continue;

		// count budgets pessimistically
		if (wantsHtml) htmlUsed++;
		if (wantsGql) gqlUsed++;

		await tudorRepairItem(ctx, it);
		discovered.set(it.url, it);
	}

	ctx.logger.ok(
		`${ctx.catPrefixOut} | Unique products: ${discovered.size} | detail(html=${htmlUsed}/${htmlBudget}, gql=${gqlUsed}/${gqlBudget})`,
	);

	finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: done });
}

/* ---------------- store ---------------- */

function createStore(defaultUa) {
	return {
		key: "tudor",
		region: "BC",
		name: "Tudor House",
		host: HOST,
		ua: defaultUa,
		scanCategory: scanCategoryTudor,
		categories: [
			{
				key: "rum",
				label: "Rum",
				startUrl: `${BASE}/${STORE_ID}/category/spirits/rum`,
				tudorRootSlug: "spirits",
				tudorSubSlug: "rum",
				tudorAllTags: ["spirits", "rum"],
			},
			{
				key: "whiskey-scotch",
				label: "Whiskey / Scotch",
				startUrl: `${BASE}/${STORE_ID}/category/spirits/whiskey-scotch`,
				tudorRootSlug: "spirits",
				tudorSubSlug: "whiskey-scotch",
				tudorAllTags: ["spirits", "whiskey-scotch"],
			},
			{
				key: "scotch-selections",
				label: "Scotch Selections",
				startUrl: `${BASE}/${STORE_ID}/category/spirits/scotch-selections`,
				tudorRootSlug: "spirits",
				tudorSubSlug: "scotch-selections",
				tudorAllTags: ["spirits", "scotch-selections"],
			},
			{
				key: "gin",
				label: "Gin",
				startUrl: `${BASE}/${STORE_ID}/category/spirits/gin`,
				tudorRootSlug: "spirits",
				tudorSubSlug: "gin",
				tudorAllTags: ["spirits", "gin"],
			},
		],
	};
}

module.exports = { createStore };
