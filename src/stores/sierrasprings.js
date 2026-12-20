"use strict";

const { setTimeout: sleep } = require("timers/promises");
const { decodeHtml, cleanText, extractFirstImgUrl } = require("../utils/html");
const { normalizeSkuKey } = require("../utils/sku");
const {
	extractPriceFromTmbBlock,
	formatWooStorePrice,
	parseWooStoreProductsJson,
	getWooCategoryId,
} = require("../utils/woocommerce");
const { parallelMapStaggered } = require("../utils/async");

const SS_SHIPPABLE_CONCURRENCY = 4;
const SS_SHIPPABLE_STAGGER_MS = 150;

// Tracker internals (store-only override; no global changes)
const { finalizeCategoryScan } = require("../tracker/finalize");
const { avoidMassRemoval } = require("../tracker/merge");

function allowSierraUrlRumWhisky(item) {
	const u = item && item.url ? String(item.url) : "";
	const s = u.toLowerCase();
	if (!/^https?:\/\/sierraspringsliquor\.ca\//.test(s)) return false;
	return /\b(rum|whisk(?:e)?y)\b/.test(s);
}

// Keep old name referenced historically in this store config
const allowSierraSpiritsLiquorUrlRumWhisky = allowSierraUrlRumWhisky;

function allowSierraOtherWhiskyRescue(item) {
	const u = item && item.url ? String(item.url) : "";
	const n = item && item.name ? String(item.name) : "";
	const s = `${u} ${n}`.toLowerCase();
	if (!/^https?:\/\/sierraspringsliquor\.ca\//.test(s)) return false;

	if (/\b(whisk(?:e)?y|scotch|single\s*malt|bourbon|rye|campbeltown|islay|speyside|highland|lowland|irish|port\s*charlotte)\b/.test(s)) return true;

	if (/\b(springbank|hazelburn|longrow|kilkerran|ardbeg|laphroaig|lagavulin|bruichladdich|octomore|bunnahabhain|kilchoman|bowmore|caol\s*ila|kavalan|yamazaki|hakushu|hibiki|nikka|yoichi|miyagikyo|chichibu|mars\s*komagatake|glenfarclas|glenfiddich|glenlivet|glenmorangie|glendronach|glenallachie|glengoyne|glenrothes|glenburgie|glenlossie|glentauchers|glen\s*garioch|glen\s*grant|glen\s*keith|glen\s*spey|glen\s*scotia|benriach|benromach|ben\s*nevis|balvenie|balblair|blair\s*athol|clynelish|cragganmore|cardhu|dalmore|dalwhinnie|deanston|dailuaine|edradour|fettercairn|glen\s*elgin|glen\s*ord|inchgower|knockando|longmorn|linkwood|ledaig|tobermory|mannochmore|miltonduff|mortlach|oban|old\s*pulteney|an\s*cnoc|royal\s*brackla|royal\s*lochnagar|strathisla|strathmill|speyburn|talisker|teaninich|tamdhu|tomatin|tomintoul|tormore|tullibardine|auchroisk|aultmore|ardmore|ardnamurchan|arran|loch\s*lomond|lochlea|bladnoch|macallan|jura|highland\s*park|scapa|torabhaig|connemara|bushmills|redbreast|green\s*spot|yellow\s*spot|blue\s*spot|midleton|powers|teeling|roe\s*&?\s*co|jack\s*daniel'?s|woodford|maker'?s\s*mark|wild\s*turkey|buffalo\s*trace|eagle\s*rare|blanton'?s|elijah\s*craig|old\s*forester|four\s*roses|heaven\s*hill|knob\s*creek|basil\s*hayden|pike\s*creek|lot\s*40|lot40|forty\s*creek|crown\s*royal|alberta\s*premium|bearface|canadian\s*club|caribou\s*crossing|pendleton|orphan\s*barrel|cadenhead'?s|signatory(?:\s*vintage)?|gordon\s*&\s*macphail|connoisseurs?\s*choice|douglas\s*laing|old\s*particular|hunter\s*laing|old\s*malt\s*cask|adelphi|single\s*malts?\s*of\s*scotland|s\.?m\.?o\.?s\.?|scotch\s*malt\s*whisk(?:e)?y\s*society|s\.?m\.?w\.?s\.?|berry'?s(?:\s*own)?|berry\s*bros\.?\s*&\s*rudd|rest\s*&\s*be\s*thankful|wemyss|that\s*boutique-y\s*whisky\s*company|tbwc|elements\s*of\s*islay|blackadder|duncan\s*taylor|north\s*star|north\s*star\s*spirits|elixir\s*distillers|creative\s*whisky\s*company|chapter\s*7|single\s*cask\s*nation|whisky\s*agency|scotch\s*universe|hidden\s*spirits|liquid\s*treasures|archives|the\s*ultimate\s*whisky\s*company|brora|port\s*ellen|rosebank|littlemill|st\.?\s*magdalene|caperdonich|imperial|convalmore|coleburn|banff|dallas\s*dhu|pittyvaich|glenury\s*royal|port\s*dundas|cambus|carsebridge)\b/.test(s)) return true;

	if (/\b(vodka|gin|tequila|mezcal|pisco|ouzo|soju|beer|lager|ale|ipa|stout|porter|pilsner|cider|seltzer|cooler|radler|wine|cabernet|sauvignon|pinot|merlot|chardonnay|prosecco|rose|rosato|moscato|shiraz|grenache|malbec|rioja|chianti|amarone|cava|champagne|vermouth|liqueur|schnapps|bitters|syrup|mix(?:er|ology)?|cocktail|margarita|mojito|martini|caesar|lemonade|tea|mule|paloma|smash|4pk|6pk|8pk|12pk|15pk|18pk|24pk|30pk|36pk|355ml|330ml|341ml|458ml|473ml|500ml|710ml|king\s*can|tall\s*can)\b/.test(s)) return false;

	return false;
}

/*
 * Sierra files a batch of NZ/BC wine under world-whisky (Kim Crawford, Oyster Bay,
 * Whitehaven, Matua, Bask …) and keeps adding to it. This DENIES grape varietals
 * rather than allow-listing whisky brands the way allowSierraOtherWhiskyRescue does:
 * world whisky routinely carries no recognizable brand token, so an allow-list drops
 * real bottles (TOKI, Pokeno Totara Cask, Millstone Trios Three Grain).
 *
 * A varietal only disqualifies an item when the name carries NO whisky marker, so
 * cask finishes survive — "Kavalan Moscatel", "Millstone Oak Moscatel", "Basil Hayden
 * Red Wine Cask Finish". Note the store misspells Viognier as "VOIGNIER".
 */
const SIERRA_WINE_VARIETAL =
	/\b(pinot|grigio|sauvignon|sauv\s*blanc|sav\s*blanc|cabernet|merlot|chardonnay|shiraz|syrah|malbec|zinfandel|tempranillo|riesling|prosecco|champagne|chianti|rioja|v[io]{1,2}gnier|moscato|sangiovese|nebbiolo|grenache|pinotage)\b/i;

const SIERRA_WHISKY_MARKER =
	/\b(whisk(?:e)?y|scotch|bourbon|rye|single\s*malt|malt|cask|\d{1,2}\s*(?:yo|yr|year))\b/i;

function allowSierraWorldWhiskyNotWine(item) {
	const u = item && item.url ? String(item.url) : "";
	if (!/^https?:\/\/sierraspringsliquor\.ca\//i.test(u)) return false;
	// Some wine keeps its own shop path even when filed under world-whisky
	// ("Q&A RED CUVEE 750ML 14%ALC" → /shop/wine/red-wine/…, 2026-10-17).
	if (/^https?:\/\/sierraspringsliquor\.ca\/shop\/wine\//i.test(u)) return false;

	// NAME only, never the URL: most products in this category have "world-whisky" in
	// their path, which would satisfy the whisky marker for wine and pass everything.
	const name = item && item.name ? String(item.name) : "";
	if (SIERRA_WINE_VARIETAL.test(name) && !SIERRA_WHISKY_MARKER.test(name)) return false;
	// A stated strength under 20% is wine; no whisky is bottled that low.
	const abv = name.match(/(\d{1,2}(?:\.\d+)?)\s*%/);
	if (abv && Number(abv[1]) < 20) return false;

	return true;
}



function parseWooProductsHtml(html, ctx) {
	const s = String(html || "");
	const items = [];

	const base = `https://${(ctx && ctx.store && ctx.store.host) || "sierraspringsliquor.ca"}/`;
	const parts = s.split(/<li\b/i);

	for (let i = 1; i < parts.length; i++) {
		const chunk = "<li" + parts[i];

		if (!/class=["'][^"']*\bproduct\b/i.test(chunk)) continue;
		if (/class=["'][^"']*\bproduct-category\b/i.test(chunk)) continue;

		const endIdx = chunk.search(/<\/li>/i);
		const block = endIdx >= 0 ? chunk.slice(0, endIdx + 5) : chunk;

		const hrefs = [...block.matchAll(/<a\b[^>]*href=["']([^"']+)["']/gi)].map((m) => m[1]);
		const href = hrefs.find((h) => !/add-to-cart=|\/cart\/|\/checkout\//i.test(h)) || "";
		if (!href) continue;

		const url = new URL(decodeHtml(href), base).toString();

		const nameHtml =
			block.match(
				/<h2\b[^>]*class=["'][^"']*woocommerce-loop-product__title[^"']*["'][^>]*>([\s\S]*?)<\/h2>/i,
			)?.[1] ||
			block.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i)?.[1] ||
			"";
		const name = cleanText(decodeHtml(nameHtml));
		if (!name) continue;

		const price = extractPriceFromTmbBlock(block);

		const rawSku =
			block.match(/\bdata-product_sku=["']([^"']+)["']/i)?.[1] ||
			block.match(/\bdata-product_id=["']([^"']+)["']/i)?.[1] ||
			"";

		const taggedSku = /^\d{1,11}$/.test(String(rawSku).trim())
			? `id:${String(rawSku).trim()}`
			: String(rawSku || "").trim();

		const sku = normalizeSkuKey(taggedSku, { storeLabel: ctx?.store?.name, url });
		const img = extractFirstImgUrl(block, base);

		const item = { name, price, url, sku, img };

		const allowUrl = ctx?.cat?.allowUrl;
		if (typeof allowUrl === "function" && !allowUrl(item)) continue;

		items.push(item);
	}

	const uniq = new Map();
	for (const it of items) uniq.set(it.url, it);
	return [...uniq.values()];
}

function parseProductsSierra(body, ctx) {
	const s = String(body || "");
	const t = s.trimStart();

	if (t.startsWith("[") || t.startsWith("{")) {
		const jsonItems = parseWooStoreProductsJson(s, ctx, { skuFromPostId: false });
		ctx.logger?.dbg?.(`parseProductsSierra: storeApiItems=${jsonItems.length} bytes=${s.length}`);
		return jsonItems;
	}

	const blocks = s.split(/<div class="tmb\b/i);
	ctx.logger?.dbg?.(`parseProductsSierra: tmbBlocks=${Math.max(0, blocks.length - 1)} bytes=${s.length}`);

	const base = `https://${(ctx && ctx.store && ctx.store.host) || "sierraspringsliquor.ca"}/`;

	if (blocks.length > 1) {
		const items = [];
		for (let i = 1; i < blocks.length; i++) {
			const block = '<div class="tmb' + blocks[i];

			const titleMatch = block.match(
				/<h3\b[^>]*class=["'][^"']*t-entry-title[^"']*["'][^>]*>\s*<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>\s*<\/h3>/i,
			);
			if (!titleMatch) continue;

			const url = new URL(decodeHtml(titleMatch[1]), base).toString();
			const name = cleanText(decodeHtml(titleMatch[2]));
			if (!name) continue;

			const price = extractPriceFromTmbBlock(block);

			const rawSku =
				block.match(/\bdata-product_sku=["']([^"']+)["']/i)?.[1] ||
				block.match(/\bSKU[:\s]*([0-9]{6})\b/i)?.[1] ||
				"";

			const taggedSku = /^\d{1,11}$/.test(String(rawSku).trim()) ? `id:${String(rawSku).trim()}` : rawSku;

			const sku = normalizeSkuKey(taggedSku, { storeLabel: ctx?.store?.name, url });
			const img = extractFirstImgUrl(block, base);

			const item = { name, price, url, sku, img };

			const allowUrl = ctx?.cat?.allowUrl;
			if (typeof allowUrl === "function" && !allowUrl(item)) continue;

			items.push(item);
		}

		const uniq = new Map();
		for (const it of items) uniq.set(it.url, it);
		return [...uniq.values()];
	}

	const woo = parseWooProductsHtml(s, ctx);
	ctx.logger?.dbg?.(`parseProductsSierra: wooItems=${woo.length} bytes=${s.length}`);
	return woo;
}



/* ─────────────────────────────────────────────────────────────────────────
 * Sierra Springs: per-product shipping availability check — DISABLED 2026-08-07
 *
 * Uses classic WooCommerce update_order_review AJAX to determine whether
 * a product has non-local-pickup shipping options for an AB address.
 * Historically this was a useful *phantom stock* signal: items listed as
 * in-stock but with no shipping option turned out to be items the store did
 * not actually have (confirmed with them by email).
 *
 * WHY IT'S OFF: the store appears to have turned off delivery entirely.
 * A survey of 73 in-stock products on 2026-08-07 — spread across all seven
 * tracked categories, $15 to $2300, including known-rare listings — returned
 * `local_pickup:1` ("In Store pickup") as the ONLY shipping method for 73/73.
 * The check therefore no longer discriminates; it just drops the whole
 * catalog. It did exactly that on the 14:05 UTC run: 1049 listings removed.
 * (Verified independently of the stale wfacp_id below — all four
 * wfacp_id/override combinations return the identical pickup-only result.)
 *
 * The code is kept intact so this can be re-checked later: flip
 * SS_SHIPPABLE_CHECK_ENABLED back to true and watch the "Shippable checks"
 * log line. If non-pickup methods reappear, the filter is meaningful again.
 * ───────────────────────────────────────────────────────────────────────── */

const SS_SHIPPABLE_CHECK_ENABLED = false;

// WooFunnels checkout page ID. Drifts when they rebuild the checkout page
// (141983 → 144512 as of 2026-08); re-read it from the `wfacp_id` value in
// /checkouts/checkout/ if the check is ever re-enabled.
const SS_WFACP_ID = "144512";

function ssCookieJar() {
	const jar = new Map();
	function ingest(res) {
		const lines =
			typeof res.headers.getSetCookie === "function"
				? res.headers.getSetCookie()
				: res.headers.get("set-cookie")
				? [res.headers.get("set-cookie")]
				: [];
		for (const line of lines) {
			const pair = line.split(";")[0].trim();
			const eq = pair.indexOf("=");
			if (eq > 0) jar.set(pair.slice(0, eq), pair);
		}
	}
	function header() {
		return [...jar.values()].join("; ");
	}
	return { ingest, header };
}

function ssParseShippingMethods(orderTableHtml) {
	const row = orderTableHtml.match(/<tr[^>]*woocommerce-shipping-totals[^>]*>([\s\S]*?)<\/tr>/i)?.[0] || "";
	const methods = [];
	for (const m of row.matchAll(/<input[^>]+value=["']([^"']+)["'][^>]*>/gi)) {
		if (!methods.includes(m[1])) methods.push(m[1]);
	}
	return methods;
}

/**
 * Fetch the update_order_review security nonce once per category run.
 * WP nonces for guest users are time-based (12h window, user ID 0, no session
 * token), so the same nonce is valid for all per-product checks in a run.
 * Returns the nonce string or null on failure.
 */
async function ssGetNonce(base, ua, log) {
	try {
		// A bare fetch (no session cookie) is enough — guest nonce is session-independent
		log?.(`ssGetNonce: GET /checkouts/checkout/`);
		const t0 = Date.now();
		const res = await fetch(`${base}/checkouts/checkout/`, {
			headers: { "user-agent": ua, accept: "text/html" },
		});
		const nonce = (await res.text()).match(/nonce.*?["']([a-f0-9]{10})["']/i)?.[1];
		log?.(`ssGetNonce: HTTP ${res.status} (${Date.now() - t0}ms) nonce=${nonce ?? "NOT FOUND"}`);
		return nonce ?? null;
	} catch (e) {
		log?.(`ssGetNonce: ERROR ${e.message}`);
		return null;
	}
}

/**
 * Per-product shippability check using a fresh WC session each time.
 * Creates its own cookie jar → add_to_cart (establishes session) →
 * update_order_review with pre-fetched nonce → abandon session.
 * No cart cleanup needed; stale sessions expire server-side.
 */
async function ssCheckProductShippable(base, productId, nonce, ua, log, label) {
	const lbl = label ?? `id=${productId}`;
	const cookies = ssCookieJar();

	// Fresh session: add product to cart
	log?.(`ssCheck ${lbl}: add_to_cart`);
	const t0 = Date.now();
	const addRes = await fetch(`${base}/?wc-ajax=add_to_cart`, {
		method: "POST",
		headers: {
			"user-agent": ua,
			"content-type": "application/x-www-form-urlencoded",
			"x-requested-with": "XMLHttpRequest",
		},
		body: `product_id=${productId}&quantity=1`,
	});
	cookies.ingest(addRes);
	log?.(`ssCheck ${lbl}: add_to_cart HTTP ${addRes.status} (${Date.now() - t0}ms)`);
	if (!addRes.ok) {
		const err = new Error(`add_to_cart HTTP ${addRes.status}`);
		err.status = addRes.status;
		err.retryAfter = Number(addRes.headers.get("retry-after")) || null;
		throw err;
	}

	// Check shipping methods for AB address
	await sleep(150);
	const postData = [
		`security=${nonce}`,
		"payment_method=weeconnectpay",
		"country=CA", "state=AB", "postcode=T1X0L3", "city=Calgary",
		"s_country=CA", "s_state=AB", "s_postcode=T1X0L3", "s_city=Calgary",
		"has_full_address=true",
		"post_data=payment_method%3Dweeconnectpay",
		"shipping_method%5B0%5D=local_pickup%3A1",
	].join("&");

	log?.(`ssCheck ${lbl}: update_order_review`);
	const t2 = Date.now();
	const reviewRes = await fetch(
		`${base}/?wc-ajax=update_order_review&wfacp_id=${SS_WFACP_ID}&wfacp_is_checkout_override=yes`,
		{
			method: "POST",
			headers: {
				"user-agent": ua,
				"content-type": "application/x-www-form-urlencoded; charset=UTF-8",
				accept: "*/*",
				"x-requested-with": "XMLHttpRequest",
				origin: base,
				referer: `${base}/checkouts/checkout/`,
				cookie: cookies.header(),
			},
			body: postData,
		},
	);
	const reviewData = await reviewRes.json().catch(() => null);
	log?.(`ssCheck ${lbl}: update_order_review HTTP ${reviewRes.status} (${Date.now() - t2}ms)`);
	if (!reviewData) {
		const err = new Error(`update_order_review HTTP ${reviewRes.status}`);
		err.status = reviewRes.status;
		err.retryAfter = Number(reviewRes.headers.get("retry-after")) || null;
		throw err;
	}

	const orderTable = reviewData?.fragments?.[".woocommerce-checkout-review-order-table"] || "";
	const methods = ssParseShippingMethods(orderTable);
	const shippable = methods.length > 0 && methods.some((m) => !/^local.?pickup/i.test(m));
	log?.(`ssCheck ${lbl}: methods=[${methods.join(", ")}] shippable=${shippable}`);

	// Session abandoned — no cleanup needed; WC expires guest sessions server-side
	return { shippable, methods };
}

/**
 * Sierra Springs: override scan to use Woo Store API pagination
 * while keeping original startUrl (so DB hashes and "source" stay unchanged).
 */
async function scanCategoryWooStoreApi(ctx, prevDb, report) {
	const { logger } = ctx;
	const t0 = Date.now();

	const perPage = Number.isFinite(ctx.cat.perPage) ? ctx.cat.perPage : 100;
	const discovered = new Map();

	const catId = await getWooCategoryId(ctx);
	if (!catId) return;

	const apiBase = new URL(`https://${ctx.store.host}/wp-json/wc/store/v1/products`);
	apiBase.searchParams.set("per_page", String(perPage));
	apiBase.searchParams.set("category", String(catId));

	const hardCap = 500;
	let page = 1;

	while (page <= hardCap) {
		apiBase.searchParams.set("page", String(page));
		const pageUrl = apiBase.toString();

		const { text, status, bytes, ms, finalUrl } = await ctx.http.fetchTextWithRetry(
			pageUrl,
			`page:${ctx.store.key}:${ctx.cat.key}:${page}`,
			ctx.store.ua,
			// A category holding an exact multiple of perPage ends on a "[]" page; see woocommerce_store_api.js.
			{ allowShortBody: true },
		);

		// NEW: determine API page size BEFORE our parsing drops/normalizes items
		let apiCount = null;
		const trimmed = String(text || "").trimStart();
		if (trimmed.startsWith("[")) {
			try {
				const arr = JSON.parse(trimmed);
				if (Array.isArray(arr)) apiCount = arr.length;
			} catch (_) {
				// ignore; fall back to parsed length
			}
		}

		// IMPORTANT:
		// Parse WITHOUT allowUrl so pagination is based on real API page size
		const ctxNoFilter =
			typeof ctx?.cat?.allowUrl === "function" ? { ...ctx, cat: { ...ctx.cat, allowUrl: null } } : ctx;

		const itemsAll = (ctx.store.parseProducts || ctx.config.defaultParseProducts)(text, ctxNoFilter, finalUrl);

		// IMPORTANT:
		// Use API count for pagination; parsed count may be lower if we drop invalid items (e.g., missing name)
		const rawCount = Number.isFinite(apiCount) ? apiCount : itemsAll.length;

		// Now apply allowUrl AFTER pagination logic
		const items = [];
		const allow = ctx?.cat?.allowUrl;
		for (const it of itemsAll) {
			if (typeof allow === "function" && !allow(it)) continue;
			items.push(it);
		}

		logger.ok(
			`${ctx.catPrefixOut} | Page ${String(page).padStart(3, " ")} | ${String(status).padStart(3, " ")} | api=${String(
				rawCount,
			).padStart(3, " ")} parsed=${String(itemsAll.length).padStart(3, " ")} kept=${String(items.length).padStart(
				3,
				" ",
			)} | bytes=${String(bytes || 0).padStart(8, " ")} | ${(ms / 1000).toFixed(1).padStart(6, " ")}s`,
		);

		// Stop only when the API page itself is empty
		if (!rawCount) break;

		for (const it of items) discovered.set(it.url, it);

		// Last page if API returned fewer than perPage
		if (rawCount < perPage) break;

		page++;
	}

	logger.ok(`${ctx.catPrefixOut} | Unique products (this run): ${discovered.size}`);

	// ── Shipping availability check ────────────────────────────────────────────
	// Check every discovered item; if it isn't shippable, drop it from discovered
	// so it gets marked removed by finalizeCategoryScan.
	// Each check uses a fresh WC session — no shared cart state to manage.
	if (SS_SHIPPABLE_CHECK_ENABLED) {
		const base = `https://${ctx.store.host}`;
		const dbg = (msg) => logger.dbg(msg);

		const nonce = await ssGetNonce(base, ctx.store.ua, dbg);
		if (!nonce) {
			logger.warn(`${ctx.catPrefixOut} | Could not fetch nonce; shippable checks skipped`);
		} else {
			// Build worklist: every discovered item with a real product id.
			//
			// Do NOT skip items that are `removed` in prevDb. That optimization made the
			// filter's output depend on the previous run's DB state, which oscillates:
			// a run that drops everything leaves every record removed, so the NEXT run
			// checks almost nothing, keeps everything and restores the whole catalog —
			// and the run after that checks everything and drops it again. Observed
			// 2026-08-07: 14:05 removed 1049 listings, 16:31 restored 1076 having made
			// only 8 checks in total. Correctness over saved requests.
			const tasks = [];
			for (const [url, it] of discovered.entries()) {
				const productId = it._wooProductId
					?? (/^id:(\d+)$/.test(String(it.sku || "")) ? Number(it.sku.slice(3)) : null);
				if (!productId) continue; // synthetic u: SKU — skip

				tasks.push({ url, it, productId });
			}

			// Adaptive backoff: each 429 (or 503) doubles the pre-request delay (cap 8s).
			// Successive successes decay it back toward 0. All workers honor the same
			// shared delay, so transient store stress slows the whole pool, not just
			// the worker that saw the 429.
			const backoff = {
				delayMs: 0,
				successesSinceBump: 0,
				totalRateLimited: 0,
			};
			const BACKOFF_CAP_MS = 8000;
			const BACKOFF_BUMP_MIN_MS = 500;
			const SUCCESSES_TO_DECAY = 20;

			function noteRateLimit(retryAfterSec, sku, status) {
				backoff.totalRateLimited++;
				backoff.successesSinceBump = 0;
				const hinted = Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? retryAfterSec * 1000 : 0;
				const bumped = Math.max(backoff.delayMs * 2, BACKOFF_BUMP_MIN_MS, hinted);
				backoff.delayMs = Math.min(BACKOFF_CAP_MS, bumped);
				logger.warn(
					`${ctx.catPrefixOut} | RATE LIMITED (HTTP ${status}) on ${sku}; backing off to ${backoff.delayMs}ms between requests` +
						(hinted ? ` (server hinted Retry-After=${retryAfterSec}s)` : ""),
				);
			}

			function noteSuccess() {
				if (backoff.delayMs === 0) return;
				backoff.successesSinceBump++;
				if (backoff.successesSinceBump >= SUCCESSES_TO_DECAY) {
					backoff.successesSinceBump = 0;
					const prior = backoff.delayMs;
					backoff.delayMs = Math.floor(backoff.delayMs / 2);
					logger.ok(`${ctx.catPrefixOut} | Recovering: backoff ${prior}ms → ${backoff.delayMs}ms`);
				}
			}

			let checked = 0, dropped = 0, failed = 0;
			await parallelMapStaggered(tasks, SS_SHIPPABLE_CONCURRENCY, SS_SHIPPABLE_STAGGER_MS, async (task) => {
				if (backoff.delayMs > 0) await sleep(backoff.delayMs);
				try {
					const { shippable } = await ssCheckProductShippable(
						base, task.productId, nonce, ctx.store.ua, dbg, task.it.sku,
					);
					checked++;
					noteSuccess();
					if (!shippable) {
						discovered.delete(task.url);
						dropped++;
					}
				} catch (e) {
					failed++;
					if (e.status === 429 || e.status === 503) {
						noteRateLimit(e.retryAfter, task.it.sku, e.status);
					} else {
						logger.warn(`${ctx.catPrefixOut} | shippable check failed ${task.it.sku}: ${e.message}`);
					}
				}
			});
			logger.ok(
				`${ctx.catPrefixOut} | Shippable checks: ${checked} checked, ${dropped} in-store-only dropped` +
					(failed ? `, ${failed} failed` : "") +
					(backoff.totalRateLimited ? `, ${backoff.totalRateLimited} rate-limited` : ""),
			);
		}
	}

	avoidMassRemoval(prevDb, discovered, ctx, `storeapi pages=${Math.max(0, page)} cat=${ctx.cat.key}`, report);

	const { merged, metaChangedItems } = finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: Math.max(0, page) });
	logger.ok(`${ctx.catPrefixOut} | DB saved: ${logger.dim(ctx.dbFile)} (${merged.size} items)`);
	report.totals.metaChangedCount += metaChangedItems.length;
}

function createStore(defaultUa) {
	const ua = defaultUa;

	return {
		key: "sierrasprings",
		region: "AB",
		name: "Sierra Springs",
		host: "sierraspringsliquor.ca",
		ua,
		parseProducts: parseProductsSierra,

		// store-only override (no changes outside this file)
		scanCategory: scanCategoryWooStoreApi,

		// Site restructured 2026: old whisky-2 / fine-rare / spirits-liquor URLs now 404.
		// Whisky now lives under 5 top-level region parents; querying a parent via the
		// Woo Store API returns all child-category products (verified for scotch-whisky-single-malt).
		categories: [
			{
				key: "scotch-whisky-single-malt",
				label: "Scotch Whisky / Single Malt",
				startUrl: "https://sierraspringsliquor.ca/product-category/scotch-whisky-single-malt/",
				discoveryStartPage: 1,
				perPage: 100,
			},
			{
				key: "canadian-whiskey",
				label: "Canadian Whiskey",
				startUrl: "https://sierraspringsliquor.ca/product-category/canadian-whiskey/",
				discoveryStartPage: 1,
				perPage: 100,
			},
			{
				key: "irish-whiskey",
				label: "Irish Whiskey",
				startUrl: "https://sierraspringsliquor.ca/product-category/irish-whiskey/",
				discoveryStartPage: 1,
				perPage: 100,
			},
			{
				key: "american-whiskey",
				label: "American Whiskey",
				startUrl: "https://sierraspringsliquor.ca/product-category/american-whiskey/",
				discoveryStartPage: 1,
				perPage: 100,
			},
			{
				key: "world-whisky",
				label: "World Whisky",
				startUrl: "https://sierraspringsliquor.ca/product-category/world-whisky/",
				discoveryStartPage: 1,
				perPage: 100,
				allowUrl: allowSierraWorldWhiskyNotWine,
			},
			{
				key: "spirits",
				label: "Spirits",
				startUrl: "https://sierraspringsliquor.ca/product-category/spirits/",
				discoveryStartPage: 1,
				perPage: 100,
			},
			{
				key: "other",
				label: "Other",
				startUrl: "https://sierraspringsliquor.ca/product-category/other/",
				discoveryStartPage: 1,
				perPage: 100,
				allowUrl: allowSierraOtherWhiskyRescue,
			},
			{
				key: "gin",
				label: "Gin",
				startUrl: "https://sierraspringsliquor.ca/product-category/gin/",
				discoveryStartPage: 1,
				perPage: 100,
			},
		],
	};
}

module.exports = { createStore, parseProductsSierra };