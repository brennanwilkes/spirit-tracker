"use strict";

const { isNonSpiritName } = require("../utils/nonspirit_names");
const { normalizeSkuKey } = require("../utils/sku");
const { finalizeCategoryScan } = require("../tracker/finalize");

// Shop N Save Liquor (Calgary / Brooks): rebuilt in 2026-10 as a custom Next.js app (was WooCommerce). There is no
// product API: /shop?category=<slug>&sort=<sort>&page=N lists 20 cards per page, each embedded as {"product":{...}}
// in the RSC flight stream. The `RSC: 1` header returns just that stream (~42 KB) instead of the HTML page, and
// /api/categories gives the true per-category product count, which is the completeness check.
// `sku` is `WOO-<n>` (the migrated Woo post id), not a product code: never promoted, so every row is a `u:` url-hash
// key. Price = the number shown (no tax text; `bottleDeposit` is a separate field, ignored). `stock` is a placeholder
// (100 or 0), so only 0 vs > 0 is read. Price 0 = catalogue-only (Dalmore 25 / 30, Macallan ...), dropped.
// Rows with equal sort keys swap between pages, so a sweep that comes up short of the shop's count is repeated under
// another sort and unioned; still short throws. Mainstream whisky (Crown Royal, Canadian Club, Gibson's ...) is filed
// only under the generic `spirit` category beside vodka and liqueur, so that slug alone is name-filtered; whatever
// leaks (Smirnoff 50ML, Red Tassel vodka) is a hide candidate, not a filter entry.
// Only a quarter of the names state a size (the shop keeps it in `unit`, e.g. "750 ML", "1.75LT", bare "375"), and
// same-name rows differ only by size (FIREBALL x3). So when the repo's own size parser finds none in the name, the
// `unit` is appended as "750ML" / "1.75L"; a name that already states a size is never changed, even if `unit` differs.
const HOST = "shopnsaveliquor.ca";
const ORIGIN = `https://${HOST}`;
const PAGE_SIZE = 20;
const SORTS = ["latest", "price-desc", "price-asc"];
const SPIRIT_SLUG = "spirit";
const SPIRIT_DENY = /VODKA|CIROC|GREY GOOSE|\bPORT\b|BRISTOL CREAM|TEQUILA|LIQUEUR|SCHNAPPS|SAMBUCA/i;

function scanCategoryShopNSave(slugs) {
	return async function scanCategory(ctx, prevDb, report) {
		const t0 = Date.now();
		const tag = `${ctx.store.key}:${ctx.cat.key}`;
		const { parseSizesMlFromText } = await import("../../viz/app/linker_page/size.js");

		const categories = await ctx.http.fetchJsonWithRetry(`${ORIGIN}/api/categories`, `${tag}:counts`, ctx.store.ua);
		const wantBySlug = new Map();
		for (const c of categories.json.categories) wantBySlug.set(c.slug, c._count.products);

		const discovered = new Map();
		let requests = 1;
		let rawRows = 0;
		let resweeps = 0;

		for (const slug of slugs) {
			const want = wantBySlug.get(slug);
			if (want === undefined) throw new Error(`shopnsave: category ${slug} is no longer in /api/categories`);
			const pages = Math.ceil(want / PAGE_SIZE);

			const rows = new Map();
			for (const sort of SORTS) {
				for (let page = 1; page <= pages; page++) {
					const r = await ctx.http.fetchTextWithRetry(
						`${ORIGIN}/shop?category=${slug}&sort=${sort}&page=${page}`,
						`${tag}:${slug}:${sort}:p${page}`,
						ctx.store.ua,
						{ headers: { RSC: "1" } },
					);
					requests++;

					const marker = '{"product":{';
					let from = 0;
					for (;;) {
						const at = r.text.indexOf(marker, from);
						if (at === -1) break;
						const start = at + marker.length - 1;
						let depth = 0;
						let inString = false;
						let end = -1;
						for (let i = start; i < r.text.length; i++) {
							const c = r.text[i];
							if (inString) {
								if (c === "\\") i++;
								else if (c === '"') inString = false;
							} else if (c === '"') inString = true;
							else if (c === "{") depth++;
							else if (c === "}" && --depth === 0) {
								end = i;
								break;
							}
						}
						if (end === -1) throw new Error(`shopnsave: unterminated product object in ${slug} ${sort} p${page}`);
						const p = JSON.parse(r.text.slice(start, end + 1));
						rows.set(p.id, p);
						from = end + 1;
					}
				}
				if (rows.size >= want) break;
				resweeps++;
			}
			if (rows.size !== want) throw new Error(`shopnsave: category ${slug} gave ${rows.size} unique rows, the shop says ${want}`);
			rawRows += rows.size;

			for (const p of rows.values()) {
				if (typeof p.id !== "string" || typeof p.name !== "string" || typeof p.slug !== "string" || !p.name.trim() || !p.slug) {
					throw new Error(`shopnsave: malformed product in ${slug}: ${JSON.stringify(p).slice(0, 200)}`);
				}
				if (typeof p.price !== "number" || !Number.isFinite(p.price) || typeof p.stock !== "number") {
					throw new Error(`shopnsave: bad price/stock on ${p.slug}: ${p.price} / ${p.stock}`);
				}
				if (!(p.stock > 0) || !(p.price > 0)) continue;
				let name = p.name.trim();
				if (slug === SPIRIT_SLUG && SPIRIT_DENY.test(name)) continue;
				if (isNonSpiritName(name)) continue;

				if (p.unit !== null && !parseSizesMlFromText(name).length) {
					const unitSizes = parseSizesMlFromText(String(p.unit).trim().replace(/LT$/i, "L").replace(/^(\d+)$/, "$1ML"));
					if (unitSizes.length === 1) {
						const ml = unitSizes[0];
						name = `${name} ${ml < 1000 ? `${ml}ML` : `${ml / 1000}L`}`;
					}
				}

				const url = `${ORIGIN}/product/${p.slug}`;
				discovered.set(url, {
					name,
					price: `$${p.price.toFixed(2)}`,
					url,
					sku: normalizeSkuKey("", { storeLabel: ctx.store.name, url }),
					img: p.image ? `${ORIGIN}${p.image}` : "",
				});
			}
		}

		ctx.logger.ok(
			`${ctx.catPrefixOut} | shopnsave slugs=${slugs.join("+")} rows=${rawRows} kept=${discovered.size} requests=${requests} resweeps=${resweeps}`,
		);
		finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: requests });
	};
}

function createStore(defaultUa) {
	return {
		key: "shopnsave",
		region: "AB",
		name: "Shop N Save Liquor",
		host: HOST,
		ua: defaultUa,
		scanCategory: (ctx, prev, rep) => ctx.cat._scan(ctx, prev, rep),
		categories: [
			{
				key: "whisky",
				label: "Whisky",
				startUrl: `${ORIGIN}/shop?category=whisky`,
				_scan: scanCategoryShopNSave(["whisky", "scotch", "scotch-whisky", "bourbon", "rye", SPIRIT_SLUG]),
			},
			{ key: "rum", label: "Rum", startUrl: `${ORIGIN}/shop?category=rum`, _scan: scanCategoryShopNSave(["rum"]) },
			{ key: "gin", label: "Gin", startUrl: `${ORIGIN}/shop?category=gin`, _scan: scanCategoryShopNSave(["gin"]) },
		],
	};
}

module.exports = { createStore };
