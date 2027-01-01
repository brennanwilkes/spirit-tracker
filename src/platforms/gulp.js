"use strict";

const { normalizeSkuKey } = require("../utils/sku");
const { padLeft, padRight } = require("../utils/string");
const { kbStr, secStr, pageStr, pctStr, cad } = require("../utils/format");
const { normalizeAbsUrl } = require("../utils/url");
const { shopifyGqlPost } = require("../utils/shopify");

const { bottleFacts } = require("../utils/bottle_facts");
const { finalizeCategoryScan } = require("../tracker/finalize");

// gulp.tech storefront GraphQL (Cloud Run, one endpoint per client). `price` is PRE-TAX (taxes are added at
// checkout). Two API generations: the newer one (legacyliquor) exposes variant `image`; older clients (clayton,
// mls, wcl, berezan) reject it and expose product-level imageIds / posImages / customImages / gulpImages instead.
// The API only returns variants with quantity > 0 as sellable; stock rule is `quantity > 0` (owner 2026-12-11).

const IMGIX_ASSETS = "https://gulp-project-assets.imgix.net/";
const IMGIX_OLD_IDS = "https://gulp-public-assets-old.imgix.net/";

function buildQuery(variantImage) {
	return `
query(
  $allTags: [String],
  $pageCursor: String,
  $pageLimit: Int,
  $sortOrder: String,
  $sortBy: String,
  $storeId: String!,
) {
  products(
    allTags: $allTags,
    pageCursor: $pageCursor,
    pageLimit: $pageLimit,
    sortOrder: $sortOrder,
    sortBy: $sortBy,
    storeId: $storeId,
  ) {
    items {
      id
      name
      slug
      priceFrom
      priceTo
      ${variantImage ? "" : "imageIds\n      posImages\n      customImages\n      gulpImages"}
      tags { id name slug }
      variants {
        id
        fullName
        shortName
        ${variantImage ? "image" : ""}
        price
        quantity
        sku
      }
    }
    nextPageCursor
    totalCount
  }
}
`;
}

function normalizeGulpSku(rawSku, { storeLabel, url }) {
	const raw = String(rawSku ?? "").trim();
	if (/^\d{6}$/.test(raw)) return raw;
	if (/^\d{1,11}$/.test(raw)) return `id:${raw}`;
	return normalizeSkuKey("", { storeLabel, url });
}

function productImage(p, cfg) {
	const first = (arr) => (Array.isArray(arr) && arr.length ? String(arr[0] || "").trim() : "");
	const c = first(p.customImages);
	if (c) return normalizeAbsUrl(c, IMGIX_ASSETS);
	const g = first(p.gulpImages);
	if (g) return normalizeAbsUrl(g, IMGIX_ASSETS);
	const pos = first(p.posImages);
	if (pos) return normalizeAbsUrl(pos, IMGIX_ASSETS);
	const id = first(p.imageIds);
	if (id) return `${IMGIX_OLD_IDS}${id}.jpeg`;
	return "";
}

// West Coast Liquor product names omit the brand (`brand` is null) but its slug is `<brand>-<slug of name>`.
function slugBrandPrefix(p) {
	const nameSlug = String(p?.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
	const slug = String(p?.slug || "");
	if (!nameSlug || !slug.endsWith(`-${nameSlug}`)) return "";
	return slug
		.slice(0, slug.length - nameSlug.length - 1)
		.split("-")
		.map((w) => w.charAt(0).toUpperCase() + w.slice(1))
		.join(" ");
}

function variantName(cfg, p, v) {
	const nameRaw =
		String(v?.fullName || "").trim() ||
		[String(p?.name || "").trim(), String(v?.shortName || "").trim()].filter(Boolean).join(" | ");
	// shortName on the newer old-API clients is "750M" (millilitres): spell it "750ML" so size parsers see it.
	const name = String(nameRaw || "").trim().replace(/(\d)M$/, "$1ML");
	if (!cfg.brandFromSlug || !name) return name;
	const brand = slugBrandPrefix(p);
	return brand ? `${brand} ${name}` : name;
}

function makeItem(cfg, ctx, p, v, slug) {
	const url = cfg.productUrl(slug, v, ctx.cat.allTags);
	const name = variantName(cfg, p, v);
	if (!name) return null;

	const priceNum = Number(v?.price);
	if (!Number.isFinite(priceNum) || priceNum <= 0) {
		throw new Error(`${ctx.store.name}: bad variant price ${JSON.stringify(v?.price)} for ${url}`);
	}
	const price = cad(priceNum);

	const sku = normalizeGulpSku(v?.sku, { storeLabel: ctx.store.name, url });
	const img = cfg.variantImage ? normalizeAbsUrl(v?.image || "", cfg.siteBase) : productImage(p, cfg);

	return { name, price, url, sku, img, ...bottleFacts({ size: v.shortName, abv: p.abv, text: p.description }) };
}

function inStock(v) {
	const q = Number(v?.quantity);
	return Number.isFinite(q) && q > 0;
}

function productToItems(cfg, ctx, p) {
	const slug = String(p?.slug || "").trim();
	if (!slug) return [];
	const vars = Array.isArray(p?.variants) ? p.variants : [];

	if (!cfg.perVariant) {
		for (const v of vars) {
			if (!inStock(v)) continue;
			const it = makeItem(cfg, ctx, p, v, slug);
			return it ? [it] : [];
		}
		return [];
	}

	const out = [];
	for (const v of vars) {
		if (!inStock(v)) continue;
		const it = makeItem(cfg, ctx, p, v, slug);
		if (it) out.push(it);
	}
	return out;
}

function createGulpScanner(cfg) {
	const apiUrl = cfg.apiUrl || `https://production-storefront-api-${cfg.apiId}-uc.a.run.app/graphql`;
	const query = buildQuery(cfg.variantImage);

	async function fetchPage(ctx, pageCursor, pageLimit) {
		const variables = {
			allTags: ctx.cat.allTags,
			pageCursor: pageCursor || null,
			pageLimit,
			sortOrder: "asc",
			sortBy: "name",
			storeId: cfg.gulpStoreId,
		};
		return await shopifyGqlPost(ctx, apiUrl, `gulp:${cfg.gulpStoreId}:${ctx.cat.key}:${pageCursor || "first"}`, query, variables);
	}

	return async function scanCategory(ctx, prevDb, report) {
		const t0 = Date.now();
		const pageLimit = 100;
		const discovered = new Map();

		let cursor = null;
		let page = 0;
		let done = 0;
		const maxPagesCap = ctx.config.maxPages === null ? 5000 : ctx.config.maxPages;

		while (page < maxPagesCap) {
			page++;

			const r = await fetchPage(ctx, cursor, pageLimit);

			const items = r?.json?.data?.products?.items;
			const next = r?.json?.data?.products?.nextPageCursor;

			if (!Array.isArray(items)) {
				throw new Error(`${ctx.store.name} p${page}: no products.items in response: ${JSON.stringify(r?.json).slice(0, 200)}`);
			}
			const arr = items;
			let kept = 0;

			for (const p of arr) {
				for (const it of productToItems(cfg, ctx, p)) {
					discovered.set(it.url, it);
					kept++;
				}
			}

			done++;
			ctx.logger.ok(
				`${ctx.catPrefixOut} | Page ${pageStr(done, done)} | ${String(r.status || "").padEnd(3)} | ${pctStr(done, done)} | kept=${padLeft(
					kept,
					3,
				)} | bytes=${kbStr(r.bytes)} | ${padRight(ctx.http.inflightStr(), 11)} | ${secStr(r.ms)}`,
			);

			if (!next || !arr.length) break;
			if (next === cursor) break;
			cursor = next;
		}

		const prev = cfg.prepPrevDb ? cfg.prepPrevDb(prevDb) : prevDb;
		finalizeCategoryScan(ctx, prev, discovered, report, { t0, scannedPages: Math.max(1, page) });
	};
}

module.exports = { createGulpScanner };
