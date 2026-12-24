// viz/app/shortlist_page.js
import { esc, renderThumbHtml } from "./dom.js";
import { goBack, peekBack, openOrNavigateTo } from "./nav.js";
import {
	matchesAllTokens,
	displaySku,
	keySkuForRow,
	parsePriceToNumber,
} from "./sku.js";
import { searchTokens } from "./search_text.js";
import { listingsLoadingHtml } from "./components/status.js";
import { loadRecent, loadRarity } from "./state.js";
import { loadListingRows } from "./listing_rows.js";
import { aggregateBySku, forEachPaced } from "./catalog.js";
import { loadSkuRules } from "./mapping.js";
import { normalizeStoreId, storesByRegion } from "./stores.js";
import { favStarHtml, loadMyFavouritesSet, installFavStars } from "./fav_star.js";
import {
	AuthError,
	getAuthStatus,
	getStoredToken,
	getDetails,
	getBottles,
	patchScore,
	patchSampled,
	getShortlists,
	getMyStores,
	lastAccountCopy,
} from "./cloud.js";
import { computeScore } from "./shortlist_page/shortlist_scoring.js";
import { storedKeysByCanon, canonicalScoreMap, canonicalPatch } from "./canon_keys.js";
import { spiritFilterHtml, installSpiritFilter } from "./components/spirit_filter.js";
import { filterToggleHtml, installFilterCollapse } from "./components/filter_collapse.js";
import { storeSetSelectorHtml, installStoreSetSelector } from "./components/store_set_selector.js";
import { parseStoreSet, serializeStoreSet, resolveStoreSet, storeSetLabel } from "./store_set.js";
import { decorateRarity } from "./rarity_decorate.js";
import { effectiveRarity } from "./rarity.js";
import { createPriceScale } from "./components/price_slider.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normStoreLabel(s) {
	return String(s || "")
		.trim()
		.toLowerCase();
}

// canonicalSku -> storeLabel -> url (LIVE rows only)
function buildUrlMap(listings, canonicalSkuFn) {
	const out = new Map();
	for (const r of Array.isArray(listings) ? listings : []) {
		if (!r || r.removed) continue;

		const skuKey = String(keySkuForRow(r) || "").trim();
		if (!skuKey) continue;

		const sku = String(canonicalSkuFn ? canonicalSkuFn(skuKey) : skuKey);
		if (!sku) continue;

		const storeLabel = String(r.storeLabel || r.store || "").trim();
		const url = String(r.url || "").trim();
		if (!storeLabel || !url) continue;

		let m = out.get(sku);
		if (!m) out.set(sku, (m = new Map()));
		if (!m.has(storeLabel)) m.set(storeLabel, url);
	}
	return out;
}

function tsValue(r) {
	const t = String(r?.ts || "");
	const ms = t ? Date.parse(t) : NaN;
	if (Number.isFinite(ms)) return ms;
	const d = String(r?.date || "");
	const ms2 = d ? Date.parse(d + "T00:00:00Z") : NaN;
	return Number.isFinite(ms2) ? ms2 : 0;
}

function normalizeKindForPrice(r) {
	let kind = String(r?.kind || "");
	if (kind === "price_change") {
		const o = parsePriceToNumber(r?.oldPrice || "");
		const n = parsePriceToNumber(r?.newPrice || "");
		if (Number.isFinite(o) && Number.isFinite(n)) {
			if (n < o) kind = "price_down";
			else if (n > o) kind = "price_up";
			else kind = "price_change";
		}
	}
	return kind;
}

function minFinite(vals) {
	let best = null;
	for (const v of vals) {
		if (!Number.isFinite(v)) continue;
		best = best === null ? v : Math.min(best, v);
	}
	return best;
}

// Same content in any order: this device's edits are merged into the copy at the end, the server may keep another order.
function sameBottles(a, b) {
	const flat = ({ favourites, sampled, score }) =>
		JSON.stringify([[...favourites].sort(), [...sampled].sort(), Object.entries(score).sort(([x], [y]) => (x < y ? -1 : 1))]);
	return flat(a) === flat(b);
}

export async function renderShortlist($app, accountUuidRaw) {
	const accountUuid = String(accountUuidRaw || "").trim();

	if (!UUID_RE.test(accountUuid)) {
		$app.innerHTML = `
			<div class="container shortlistPage">
				<div class="card">
					<div class="h1">Shortlist</div>
					<div class="small" style="margin-top:8px;">Invalid account UUID.</div>
				</div>
			</div>
		`;
		return;
	}

	// your own list is a tab; anyone else's is not, so it keeps Back and the owner's name
	const auth = getAuthStatus();
	const own = auth.ok && auth.userId === accountUuid;
	$app.innerHTML = `
        <div class="container shortlistPage">
            <div class="topbar${own ? " tabDup" : ""}">
                <a id="back" class="btn" href="${peekBack()}"><span class="backArrow">← </span>Back</a>

                <div style="display:flex; align-items:center; gap:10px; margin-left:10px; min-width:0;">
                    <div id="slTitle" class="h1" style="margin:0; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">Shortlist</div>
                </div>
                <a class="tabDup btn" href="#/shortlists" style="margin-left:auto; flex:0 0 auto; text-decoration:none; display:inline-flex; align-items:center; gap:8px;" aria-label="Public shortlists">
                    <i class="fa-solid fa-people-group" aria-hidden="true"></i><span>Public</span>
                </a>
            </div>

			<div class="card">
				<div style="display:flex; flex-direction:column; gap:10px;">
					${filterToggleHtml()}
					<div class="slFilters">
					<div class="slFilterGrid">
						<div class="slFilterCell slStoreCell">
							<span class="small slFilterLabel">Store</span>
							${storeSetSelectorHtml()}
						</div>

						<div class="slFilterCell">
							<span class="small slFilterLabel">Sort</span>
							<select id="sort" class="selectSmall" aria-label="Shortlist sort">
								<option value="weightedDesc">Weighted Score</option>
								<option value="scoreDesc">Score</option>
								<option value="priceAsc">Lowest Price</option>
								<option value="priceDesc">Highest Price</option>
								<option value="salePct">Sale %</option>
								<option value="saleAbs">Sale $</option>
								<option value="rarityDesc">Rarest</option>
								<option value="rarityAsc">Common</option>
							</select>
						</div>

						<div class="slFilterCell">
							<span class="small slFilterLabel">Availability</span>
							<select id="avail" class="selectSmall" aria-label="Availability filter">
								<option value="all">All</option>
								<option value="in">In stock only</option>
								<option value="out">Out of stock only</option>
							</select>
						</div>

						<div class="slFilterCell">
							<span class="small slFilterLabel">Type</span>
							${spiritFilterHtml({ containerId: "slSpiritFilter", triggerId: "slSpiritFilterTrigger", panelId: "slSpiritFilterPanel", labelId: "slSpiritFilterLabel" })}
						</div>
					</div>

					<div class="priceRow" id="priceWrap">
						<div class="priceRowLabel">Max price</div>
						<input id="maxPrice" type="range" min="0" max="1000" step="1" value="1000" class="priceSlider" />
						<div class="badge mono priceValue" id="maxPriceLabel">$120</div>
					</div>
					</div>

					<div style="display:flex; gap:10px; align-items:center; width:100%;">
						<input id="q" class="input" placeholder="Search shortlist..." autocomplete="off" style="flex: 1 1 auto;" />
						<button id="clearSearch" class="btn btnSm" type="button" style="flex: 0 0 auto;">Clear</button>
					</div>
				</div>

				<div class="small" id="status" style="margin-top:10px;"></div>
				<div id="results" class="list"></div>
				<div id="sentinel" class="small" style="text-align:center; padding:12px 0;"></div>
			</div>
		</div>
	`;

	document.getElementById("back").addEventListener("click", (e) => {
		if (e.ctrlKey || e.metaKey || e.shiftKey) return;
		e.preventDefault();
		goBack();
	});

	const $q = document.getElementById("q");
	const $clear = document.getElementById("clearSearch");
	const $results = document.getElementById("results");
	const $status = document.getElementById("status");
	const $sentinel = document.getElementById("sentinel");
	const $sort = document.getElementById("sort");

	const authed = getAuthStatus().ok;

	const $maxPrice = document.getElementById("maxPrice");
	const $maxPriceLabel = document.getElementById("maxPriceLabel");
	const $priceWrap = document.getElementById("priceWrap");
	const $avail = document.getElementById("avail");

	// Persist per-account
	const LS_Q = `viz:shortlistQuery:${accountUuid}`;
	const LS_SORT = `viz:shortlistSort:${accountUuid}`;
	const LS_STORESET = `viz:shortlistStoreSet:${accountUuid}`;
	// Absent key means "no cap". v1 wrote the clamped page max back on every
	// load, freezing the cap below later prices.
	localStorage.removeItem(`viz:shortlistMaxPrice:${accountUuid}`);
	const LS_MAX = `viz:shortlistMaxPrice:v2:${accountUuid}`;
	const LS_TYPE = `viz:shortlistType:${accountUuid}`;
	const LS_AVAIL = `viz:shortlistAvail:${accountUuid}`;

	const $slSpiritFilter  = document.getElementById("slSpiritFilter");
	const $slSpiritTrigger = document.getElementById("slSpiritFilterTrigger");
	const $slSpiritPanel   = document.getElementById("slSpiritFilterPanel");
	const $slSpiritLabel   = document.getElementById("slSpiritFilterLabel");
	let selectedTypeSet = new Set();
	try {
		const saved = JSON.parse(localStorage.getItem(LS_TYPE) || "[]");
		if (Array.isArray(saved)) selectedTypeSet = new Set(saved);
	} catch {}

	// Store-set filter (shared selector). `selectedNorms` bridges the resolved
	// canonical store ids → this page's label-based store norms.
	let storeSetSpec = parseStoreSet(localStorage.getItem(LS_STORESET) || "");
	let myStoresRef = null;
	let resolvedStoreIdSet = null; // Set<storeId> | null (null = all)
	let selectedNorms = null;      // Set<storeNorm> | null (null = all)
	let storeSetCtl = null;

	$q.value = String(localStorage.getItem(LS_Q) || "");
	if (localStorage.getItem(LS_SORT)) $sort.value = String(localStorage.getItem(LS_SORT) || "");
	$avail.value = (localStorage.getItem(LS_AVAIL) !== null
		? String(localStorage.getItem(LS_AVAIL))
		: "in");

	let savedMaxPrice = null;
	{
		const raw = localStorage.getItem(LS_MAX);
		const n = raw !== null ? Number(raw) : null;
		savedMaxPrice = Number.isFinite(n) ? n : null;
	}

	// favourites set for stars + shortlist content
	const favSet = new Set();
	installFavStars($results, favSet);

	$results.innerHTML = listingsLoadingHtml();

	// Draw from the stored copy when there is one; the network's answer redraws the page only if it differs (below).
	const bottlesCopy = lastAccountCopy(accountUuid, "bottles");
	const bottlesFetch = getBottles(accountUuid).catch((e) => e);
	const myStoresFetch = authed ? getMyStores().catch(() => []) : [];
	const [rows, rules, bottles, recent, rarity] = await Promise.all([
		loadListingRows(),
		loadSkuRules(),
		bottlesCopy !== null ? lastAccountCopy(accountUuid, "bottles") /* edited below, bottlesCopy is not */ : bottlesFetch,
		loadRecent().catch(() => null),
		loadRarity().catch(() => null),
	]);
	const _rarity = rarity;
	const _rules = rules;

	// The signed-in viewer's "My Stores" set (for the selector's My Stores preset).
	{
		const copy = authed ? lastAccountCopy(auth.userId, "stores") : null;
		const arr = copy !== null ? copy : await myStoresFetch;
		myStoresRef = Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
	}

	function isAuthErr(e) {
		return e && (e.name === "AuthError" || e instanceof AuthError);
	}

	// ---- Title: try authed details first; fallback to public /shortlists list ----
	(async () => {
		const $t = document.getElementById("slTitle");
		if (!$t) return;

		const setTitle = (name) => {
			const clean = String(name || "").trim();
			$t.textContent = clean || "Shortlist";
		};

		try {
			const a = getAuthStatus();
			if (a && a.ok && a.token) {
				const d = await getDetails(accountUuid, { token: a.token });
				setTitle(d?.shortlistName);
				return;
			}
			throw new Error("no auth");
		} catch {
			try {
				const list = await getShortlists({ cacheTtlMs: 6 * 60 * 60 * 1000 });
				const rec = Array.isArray(list)
					? list.find((x) => String(x?.uuid || "") === accountUuid)
					: null;
				setTitle(rec?.shortlistName);
			} catch {
				setTitle("");
			}
		}
	})();

	// backend decides if this page is public/private
	// (public pages will allow GET on favourites/score/sampled without auth)
	if (isAuthErr(bottles)) {
		location.hash = "#/login";
		return;
	}
	if (bottles instanceof Error) {
		$results.innerHTML = `<div class="small">Could not load this shortlist. Reload the page to try again.</div>`;
		return;
	}
	const { favourites: fav, score: scoreMap, sampled: sampledArr } = bottles;

	// normalize
	const scoreObj = scoreMap && typeof scoreMap === "object" ? scoreMap : {};
	const sampledList = Array.isArray(sampledArr) ? sampledArr : [];
	let scoreKeys = storedKeysByCanon(Object.keys(scoreObj), rules.canonicalSku);
	let sampledKeys = storedKeysByCanon(sampledList, rules.canonicalSku);
	const foldedScores = canonicalScoreMap(scoreObj, rules.canonicalSku);
	for (const k of Object.keys(scoreObj)) delete scoreObj[k];
	Object.assign(scoreObj, foldedScores);

	// Canonicalize favourites
	const favArr = Array.isArray(fav) ? fav : Array.isArray(fav?.set) ? fav.set : [];

	favSet.clear();
	for (const k of favArr) {
		const raw = String(k || "");
		favSet.add(String(rules.canonicalSku(raw) || raw));
	}

	const sampledSet = new Set(
		(Array.isArray(sampledArr) ? sampledArr : []).map((k) => String(rules.canonicalSku(k) || k)),
	);

	const storeDisplayByNorm = new Map(); // storeNorm -> display label, for the store selector: every live store
	for (const label of rows.liveStoreLabels) {
		const stNorm = normStoreLabel(label);
		if (!storeDisplayByNorm.has(stNorm)) storeDisplayByNorm.set(stNorm, label);
	}
	const listingsAll = []; // the favourites' rows only
	for (const sku of favSet) listingsAll.push(...(rows.byCanon.get(sku) ?? []));

	// URL map for store badge links
	const URL_BY_SKU_STORE = buildUrlMap(listingsAll, rules.canonicalSku);

	// Store presence and prices per sku
	const liveStoresBySku = new Map(); // sku -> Set(storeNorm)
	const everStoresBySku = new Map(); // sku -> Set(storeNorm)
	const liveMinPriceBySkuStore = new Map(); // sku -> Map(storeNorm -> minPrice)
	const lastPriceBySku = new Map(); // sku -> { price, ms } — most recent observed price across any row (live or removed). Used as fallback for OOS items.

	for (const r of listingsAll) {
		if (!r) continue;
		const storeLabel = String(r.storeLabel || r.store || "").trim();
		const stNorm = normStoreLabel(storeLabel);
		if (!stNorm) continue;

		const skuKey = String(keySkuForRow(r) || "").trim();
		const sku = String(rules.canonicalSku(skuKey) || skuKey);
		if (!sku) continue;

		// ever stores (includes removed)
		{
			let ss = everStoresBySku.get(sku);
			if (!ss) everStoresBySku.set(sku, (ss = new Set()));
			ss.add(stNorm);
		}

		// last-seen price (includes removed rows). Pick most recent ts; tie-break by lowest price.
		{
			const p = parsePriceToNumber(r.price);
			if (p !== null) {
				const ms = tsValue(r);
				const prev = lastPriceBySku.get(sku);
				if (!prev || ms > prev.ms || (ms === prev.ms && p < prev.price)) {
					lastPriceBySku.set(sku, { price: p, ms });
				}
			}
		}

		if (r.removed) continue;

		// live store presence
		{
			let ss = liveStoresBySku.get(sku);
			if (!ss) liveStoresBySku.set(sku, (ss = new Set()));
			ss.add(stNorm);
		}

		// per-store live min price
		const p = parsePriceToNumber(r.price);
		if (p !== null) {
			let m = liveMinPriceBySkuStore.get(sku);
			if (!m) liveMinPriceBySkuStore.set(sku, (m = new Map()));
			const prev = m.get(stNorm);
			if (prev === undefined || p < prev) m.set(stNorm, p);
		}
	}

	// Resolve the store-set spec to this page's store norms. The selector deals in
	// canonical store ids; map each known store-label-norm → id to find the matches.
	function computeSelectedNorms() {
		resolvedStoreIdSet = resolveStoreSet(storeSetSpec, { myStores: myStoresRef });
		if (!resolvedStoreIdSet) {
			selectedNorms = null;
			return;
		}
		const out = new Set();
		for (const [norm, label] of storeDisplayByNorm) {
			if (resolvedStoreIdSet.has(normalizeStoreId(label))) out.add(norm);
		}
		selectedNorms = out;
	}

	// Mount the shared store-set selector in place of the old single-store dropdown.
	{
		const $storeSet = document.querySelector(".slStoreCell .storeSet");
		if ($storeSet) {
			storeSetCtl = installStoreSetSelector({
				$container: $storeSet,
				spec: storeSetSpec,
				myStores: myStoresRef,
				authed,
				onChange: (next) => {
					storeSetSpec = next;
					try { localStorage.setItem(LS_STORESET, serializeStoreSet(next)); } catch {}
					computeSelectedNorms();
					applyFilter();
					filterCollapse.refresh();
				},
			});
		}
		computeSelectedNorms();
	}

	// Aggregates for name/img/searchText; includes removed (so out-of-stock still renders)
	const allAgg = aggregateBySku(listingsAll, rules.canonicalSku);
	const aggBySku = new Map(allAgg.map((x) => [String(x.sku || ""), x]));

	// --- Recent events (7d) for GLOBAL lowest-price change simulation ---
	const recentItems = Array.isArray(recent?.items) ? recent.items : [];

	const RECENT_DAYS = 7;
	const nowMs = Date.now();
	const cutoffMs = nowMs - RECENT_DAYS * 24 * 60 * 60 * 1000;

	// sku -> events[]
	const eventsBySku = new Map();

	for (const r of recentItems) {
		const ms = tsValue(r);
		if (!(ms >= cutoffMs && ms <= nowMs)) continue;

		const rawSku = String(r?.sku || "").trim();
		if (!rawSku) continue;

		const sku = String(rules.canonicalSku(rawSku) || rawSku);
		if (!sku) continue;

		// Only care about favourites (performance + relevance)
		if (!favSet.has(sku)) continue;

		const storeLabel = String(r?.storeLabel || r?.store || "").trim();
		const storeNorm = normStoreLabel(storeLabel);
		if (!storeNorm) continue;

		const kind = normalizeKindForPrice(r);

		const oldNum = parsePriceToNumber(r?.oldPrice || "");
		const newNum = parsePriceToNumber(r?.newPrice || "");
		const priceNum = parsePriceToNumber(r?.price || "");

		let arr = eventsBySku.get(sku);
		if (!arr) eventsBySku.set(sku, (arr = []));
		arr.push({ ms, storeNorm, kind, oldNum, newNum, priceNum });
	}

	function storeMinPrice(sku, storeNorm) {
		if (!storeNorm) return null;
		const m = liveMinPriceBySkuStore.get(sku);
		if (!m) return null;
		const p = m.get(storeNorm);
		return Number.isFinite(p) ? p : null;
	}

	function urlForSkuStore(sku, storeNorm) {
		const label = storeNorm ? storeDisplayByNorm.get(storeNorm) || "" : "";
		if (!label) return "";
		const u = URL_BY_SKU_STORE.get(sku)?.get(label) || "";
		return String(u || "");
	}

	function bestAllPrice(sku) {
		const m = liveMinPriceBySkuStore.get(sku);
		if (!m) return null;
		return minFinite(m.values());
	}
	function bestOtherPrice(sku, storeNorm) {
		if (!storeNorm) return null;
		const m = liveMinPriceBySkuStore.get(sku);
		if (!m) return null;
		let best = null;
		for (const [st, p] of m.entries()) {
			if (st === storeNorm) continue;
			if (!Number.isFinite(p)) continue;
			best = best === null ? p : Math.min(best, p);
		}
		return best;
	}

	// Cheapest live price among a set of store norms (and which store achieves it).
	function cheapestAmongNorms(sku, normSet) {
		const m = liveMinPriceBySkuStore.get(sku);
		if (!m || !normSet) return { storeNorm: "", price: null };
		let best = null;
		let bestStore = "";
		for (const [st, p] of m.entries()) {
			if (!normSet.has(st) || !Number.isFinite(p)) continue;
			if (best === null || p < best) { best = p; bestStore = st; }
		}
		return { storeNorm: bestStore, price: best };
	}

	// Cheapest live price at any store NOT in the given set (for diff-vs-others).
	function bestPriceExcludingNorms(sku, excludeSet) {
		const m = liveMinPriceBySkuStore.get(sku);
		if (!m) return null;
		let best = null;
		for (const [st, p] of m.entries()) {
			if (excludeSet && excludeSet.has(st)) continue;
			if (!Number.isFinite(p)) continue;
			best = best === null ? p : Math.min(best, p);
		}
		return best;
	}

	function bestStoreForSku(sku) {
		const m = liveMinPriceBySkuStore.get(sku);
		if (!m) return { storeNorm: "", price: null };
		const EPS = 0.01;
		let best = null;
		let bestStore = "";
		for (const [st, p] of m.entries()) {
			if (!Number.isFinite(p)) continue;
			if (best === null || p < best - EPS || (Math.abs(p - best) <= EPS && st < bestStore)) {
				best = p;
				bestStore = st;
			}
		}
		return { storeNorm: bestStore, price: best };
	}

	// Find most recent event that changed the GLOBAL min price (across stores)
	function computeGlobalSaleMeta(sku) {
		const m = liveMinPriceBySkuStore.get(sku);
		if (!m) return null;

		const evts = eventsBySku.get(sku);
		if (!Array.isArray(evts) || !evts.length) return null;

		// state = storeNorm -> current live min price for that store
		let state = new Map(m);

		const EPS = 0.01;

		function globalMin(st) {
			return minFinite(st.values());
		}

		const startAfter = globalMin(state);
		if (!Number.isFinite(startAfter)) return null;

		const sorted = evts.slice().sort((a, b) => {
			if (b.ms !== a.ms) return b.ms - a.ms;
			// stable-ish tie-break
			return String(a.storeNorm).localeCompare(String(b.storeNorm));
		});

		for (const e of sorted) {
			const afterMin = globalMin(state);
			if (!Number.isFinite(afterMin)) return null;

			// rollback e
			const next = new Map(state);

			if (e.kind === "removed") {
				if (Number.isFinite(e.priceNum)) next.set(e.storeNorm, e.priceNum);
			} else if (e.kind === "new" || e.kind === "restored") {
				next.delete(e.storeNorm);
			} else if (e.kind === "price_down" || e.kind === "price_up" || e.kind === "price_change") {
				if (Number.isFinite(e.oldNum)) next.set(e.storeNorm, e.oldNum);
			}

			const beforeMin = globalMin(next);

			if (Number.isFinite(beforeMin) && Math.abs(beforeMin - afterMin) > EPS) {
				const delta = afterMin - beforeMin; // negative = down
				const pct = beforeMin > 0 ? Math.round(((afterMin - beforeMin) / beforeMin) * 100) : 0;
				return { delta, pct, ms: e.ms };
			}

			state = next;
		}

		return null;
	}

	// Decorate favourite items (once)
	const decoratedBySku = new Map();

	for (const sku of favSet) {
		const base = aggBySku.get(sku) || {
			sku,
			name: `(SKU ${displaySku(sku)})`,
			img: "",
			searchText: String(sku || "").toLowerCase(),
			sampleUrl: "",
		};

		const liveStores = liveStoresBySku.get(sku) || new Set();
		const everStores = everStoresBySku.get(sku) || new Set();

		const storeCount = liveStores.size || 0;
		const outOfStock = storeCount === 0;

		const best = bestStoreForSku(sku);
		const bestStoreNorm = String(best.storeNorm || "");
		let bestPriceNum = bestAllPrice(sku);
		// For OOS items, fall back to the most recent observed price (the price they were last seen for)
		if (bestPriceNum === null && outOfStock) {
			const last = lastPriceBySku.get(sku);
			if (last && Number.isFinite(last.price)) bestPriceNum = last.price;
		}

		const bestStoreLabel = bestStoreNorm ? storeDisplayByNorm.get(bestStoreNorm) || "" : "";
		const bestUrl =
			bestStoreLabel && URL_BY_SKU_STORE.get(sku)?.get(bestStoreLabel)
				? URL_BY_SKU_STORE.get(sku).get(bestStoreLabel)
				: "";

		const soloLive = storeCount === 1;
		const lastStock = !outOfStock && soloLive && everStores.size > 1;
		const exclusive = !outOfStock && soloLive && !lastStock;

		const scoreRaw = scoreMap && typeof scoreMap === "object" ? Number(scoreMap[sku]) : NaN;
		const scoreNum = Number.isFinite(scoreRaw) ? scoreRaw : null;

		const sampled = sampledSet.has(sku);

		const saleMeta = computeGlobalSaleMeta(sku);
		const wScore = computeScore({ priceNum: bestPriceNum, scoreNum, sampled });

		// Inherits from base instead of copying it: a copy would read, and so build, every searchText.
		decoratedBySku.set(sku, Object.assign(Object.create(base), {
			_priceNum: Number.isFinite(bestPriceNum) ? bestPriceNum : null,
			_bestStoreLabel: bestStoreLabel,
			_bestUrl: bestUrl,
			_storeCount: storeCount,
			_liveStoreNorms: liveStores,

			_outOfStock: outOfStock,
			_exclusive: exclusive,
			_lastStock: lastStock,

			_bestStoreNorm: bestStoreNorm,

			_score: scoreNum,
			_sampled: sampled,
			_weighted: wScore,

			_hasSaleMeta: !!saleMeta,
			_saleDelta: saleMeta ? Number(saleMeta.delta || 0) : 0,
			_salePct: saleMeta ? Number(saleMeta.pct || 0) : 0,
		}));
	}

	// ---- Max price slider (same feel as store page) ----
	const MIN_PRICE = 25;

	function maxPriceOnPage() {
		let mx = null;
		for (const it of decoratedBySku.values()) {
			const p = it && Number.isFinite(it._priceNum) ? it._priceNum : null;
			if (p === null) continue;
			mx = mx === null ? p : Math.max(mx, p);
		}
		return mx;
	}

	const pageMax = maxPriceOnPage();
	const priceScale = createPriceScale(MIN_PRICE, pageMax !== null ? pageMax : MIN_PRICE);

	let selectedMaxPrice = priceScale.snap(savedMaxPrice !== null ? savedMaxPrice : priceScale.max);

	function updateMaxPriceLabel() {
		if (pageMax === null) {
			$maxPriceLabel.textContent = "No prices";
			return;
		}
		$maxPriceLabel.textContent = `$${selectedMaxPrice}`;
	}

	if (pageMax === null) {
		$maxPrice.disabled = true;
		$priceWrap.title = "No priced items in shortlist.";
	}
	$maxPrice.value = String(priceScale.valueFromPrice(selectedMaxPrice));
	updateMaxPriceLabel();

	function compareModeForShortlist() {
		// When store-filtered, reuse Sale % / Sale $ as the compare-mode selector.
		const mode = String($sort.value || "");
		if (mode === "salePct") return "percent";
		if (mode === "saleAbs") return "dollar";
		return "dollar";
	}

	function diffVsOtherBadgeHtml(it) {
		// Match store page behavior: no compare badge for Exclusive/Last Stock.
		if (it._exclusive || it._lastStock) return "";

		const mode = compareModeForShortlist();

		if (mode === "percent") {
			const d = it._diffVsOtherPct;
			if (d === null || !Number.isFinite(d)) return "";
			const abs = Math.abs(d);
			if (abs <= 5) return `<span class="badge badgeNeutral">within 5%</span>`;
			const pct = Math.round(abs);
			if (d < 0) return `<span class="badge badgeGood">${esc(pct)}% lower</span>`;
			return `<span class="badge badgeBad">${esc(pct)}% higher</span>`;
		}

		const d = it._diffVsOtherDollar;
		if (d === null || !Number.isFinite(d)) return "";
		const abs = Math.abs(d);
		if (abs <= 5) return `<span class="badge badgeNeutral">within $5</span>`;
		const dollars = Math.round(abs);
		if (d < 0) return `<span class="badge badgeGood">$${esc(dollars)} lower</span>`;
		return `<span class="badge badgeBad">$${esc(dollars)} higher</span>`;
	}

	function saleBadgeHtml(it) {
		if (!it._hasSaleMeta) return "";

		const mode = String($sort.value || "weightedDesc");
		const pct = Number.isFinite(it._salePct) ? it._salePct : 0;
		const delta = Number.isFinite(it._saleDelta) ? it._saleDelta : 0;

		// Only show $ badge if sorting by Sale $
		if (mode === "saleAbs") {
			const abs = Math.round(Math.abs(delta));
			if (!abs) return "";
			if (delta < 0) return `<span class="badge badgeGood">$${esc(abs)} off</span>`;
			return `<span class="badge badgeBad">+$${esc(abs)}</span>`;
		}

		// Otherwise show % (including non-sale sorts)
		const abs = Math.abs(pct);
		if (!abs) return "";
		if (pct < 0) return `<span class="badge badgeGood">${esc(abs)}% off</span>`;
		return `<span class="badge badgeBad">+${esc(abs)}%</span>`;
	}

	function priceStr(it) {
		const p = it && Number.isFinite(it._viewPriceNum) ? it._viewPriceNum : null;
		if (p === null) return "";
		return `$${p.toFixed(2)}`;
	}

	function renderCard(it) {
		const storeCount = it._storeCount || 0;
		const plus = storeCount > 1 ? ` +${storeCount - 1}` : "";
		const price = priceStr(it);
		const storeActive = !!selectedNorms;
		// When store-filtered: hide sale badges, show compare-vs-best badge instead.
		const saleBadge = storeActive ? diffVsOtherBadgeHtml(it) : saleBadgeHtml(it);
		const showWInline = !IS_MOBILE && String($sort.value || "") === "weightedDesc";
		const wDock =
			showWInline && Number.isFinite(it._viewWeighted)
				? `<span class="badge mono badgeNeutral">Weighted: ${esc(it._viewWeighted)}</span>`
				: "";

		const storeLabel = String(it._viewStoreLabel || it._bestStoreLabel || "").trim();
		const href =
			String(it._viewUrl || it._bestUrl || "").trim() || String(it.sampleUrl || "").trim();

		const storeHtml =
			storeLabel && !it._outOfStock
				? href
					? `<a class="itemStore" href="${esc(href)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">${esc(storeLabel)}${esc(plus)}</a>`
					: `<span class="itemStore">${esc(storeLabel)}${esc(plus)}</span>`
				: "";

		const skuDisp = displaySku(it.sku);

		const stockBadge = it._outOfStock ? `<span class="badge badgeBad">OUT OF STOCK</span>` : "";
		const specialBadge = it._lastStock
			? `<span class="badge badgeLastStock">Last Stock</span>`
			: it._exclusive
				? `<span class="badge badgeExclusive">Exclusive</span>`
				: "";

		const sampledPill = `<button
					class="pillBtn sampledBtn ${it._sampled ? "isOn" : ""}"
					type="button"
					data-sku="${esc(it.sku)}"
					aria-pressed="${it._sampled ? "true" : "false"}"
					title="Toggle sampled"
					style="flex:0 0 auto;"
				>
					<span class="pillMark pillMarkOff">×</span>
					<span class="pillMark pillMarkOn">✓</span>
					<span>Sampled</span>
				</button>`;

		const scoreVal = Number.isFinite(it._score) ? String(Math.round(it._score)) : "";
		const scorePill = `<div
					class="pillInput scoreWrap"
					role="button"
					tabindex="0"
					data-sku="${esc(it.sku)}"
					aria-label="Score"
					style="flex:0 0 auto; min-width:108px;"
				>
					<span class="pillMarkNum">#</span>
					<input
						class="pillNumber scoreInput"
						type="number"
						min="0"
						max="100"
						step="1"
						inputmode="numeric"
						placeholder="Score"
						value="${esc(scoreVal)}"
						data-sku="${esc(it.sku)}"
						style="width:64px;"
					/>
				</div>`;

		return `
			<div class="item itemHasStar" data-sku="${esc(it.sku)}">
				<div class="itemTitle">
					<div class="itemName">${esc(it.name || "(no name)")}</div>
					${sampledPill}
					${scorePill}
					${favStarHtml(it.sku, favSet.has(it.sku))}
					${wDock}
					<span class="badge mono skuLink"
						style="flex:0 0 9ch; width:9ch; min-width:9ch; max-width:9ch; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"
						title="${esc(skuDisp)}"
					>${esc(skuDisp)}</span>
				</div>
				<div class="itemRow">
					<div class="thumbBox">${renderThumbHtml(it.img)}</div>
					<div class="itemBody">
						<div class="itemLine1">${storeHtml}${price ? `<span class="price">${esc(price)}</span>` : ""}</div>
						<div class="metaRow">${stockBadge}${saleBadge}${specialBadge}</div>
					</div>
				</div>
			</div>
		`;
	}

	// ---- Paging ----
	// Cards are added only as the user nears the end. Adding all of them up front, one chunk per frame, kept a phone busy
	// after every visit and filter change, and iOS drops taps while a page is still growing.
	const IS_MOBILE = !!window.matchMedia?.("(max-width: 640px)")?.matches;
	const CHUNK_SIZE = IS_MOBILE ? 30 : 60;
	let filtered = [];
	let shown = 0;

	function setStatus() {
		const total = filtered.length;
		const storeActive = !!selectedNorms;
		const storeLabel = storeActive ? storeSetLabel(storeSetSpec) : "";
		const maxLabel = pageMax !== null ? `≤ $${selectedMaxPrice}` : "";

		$status.textContent = total
			? `Favourites: ${total} item(s) ${maxLabel}${storeActive ? ` (in stock at ${storeLabel})` : ""}`
			: `No matches.`;
	}

	function updateSentinel() {
		if (!filtered.length) {
			$sentinel.textContent = "";
		} else if (shown >= filtered.length) {
			$sentinel.textContent = `Showing ${shown} / ${filtered.length}`;
		} else {
			$sentinel.textContent = `Showing ${shown} / ${filtered.length}…`;
		}
	}

	function appendSlice(size) {
		const slice = filtered.slice(shown, shown + size);
		shown += slice.length;
		if (slice.length) {
			$results.insertAdjacentHTML("beforeend", slice.map(renderCard).join(""));
			decorateRarity($results);
		}
		updateSentinel();
	}

	function renderNext(reset) {
		if (reset) {
			$results.innerHTML = "";
			shown = 0;
		}
		appendSlice(CHUNK_SIZE);
		// The observer reports only changes. Observing again makes it report a sentinel that is still in range.
		io.unobserve($sentinel);
		io.observe($sentinel);
	}

	function sortInPlace(arr) {
		const mode = String($sort.value || "weightedDesc");
		const storeActive = !!selectedNorms;

		function nameKey(x) {
			return (String(x.name || "") + "|" + String(x.sku || "")).toLowerCase();
		}

		if (mode === "scoreDesc") {
			arr.sort((a, b) => {
				const av = Number.isFinite(a._score) ? a._score : null;
				const bv = Number.isFinite(b._score) ? b._score : null;
				if (av === null && bv === null) return nameKey(a).localeCompare(nameKey(b));
				if (av === null) return 1;
				if (bv === null) return -1;
				if (bv !== av) return bv - av;
				return nameKey(a).localeCompare(nameKey(b));
			});
			return;
		}

		if (mode === "weightedDesc") {
			arr.sort((a, b) => {
				const av = Number.isFinite(a._viewWeighted) ? a._viewWeighted : null;
				const bv = Number.isFinite(b._viewWeighted) ? b._viewWeighted : null;
				if (av === null && bv === null) return nameKey(a).localeCompare(nameKey(b));
				if (av === null) return 1;
				if (bv === null) return -1;
				if (bv !== av) return bv - av;
				return nameKey(a).localeCompare(nameKey(b));
			});
			return;
		}

		if (mode === "priceAsc" || mode === "priceDesc") {
			arr.sort((a, b) => {
				const ap = Number.isFinite(a._viewPriceNum) ? a._viewPriceNum : null;
				const bp = Number.isFinite(b._viewPriceNum) ? b._viewPriceNum : null;

				const aKey = ap === null ? (mode === "priceAsc" ? 9e15 : -9e15) : ap;
				const bKey = bp === null ? (mode === "priceAsc" ? 9e15 : -9e15) : bp;

				if (aKey !== bKey) return mode === "priceAsc" ? aKey - bKey : bKey - aKey;
				return nameKey(a).localeCompare(nameKey(b));
			});
			return;
		}

		if (mode === "rarityDesc" || mode === "rarityAsc") {
			const rarityForSku = (raw) => {
				if (!_rarity || !_rules) return null;
				const canon = _rules.canonicalSku(String(raw || ""));
				const entry = _rarity.byCanon?.[canon];
				if (!entry) return null;
				return effectiveRarity(entry.r, entry.c);
			};
			arr.sort((a, b) => {
				const ar = rarityForSku(a.sku);
				const br = rarityForSku(b.sku);
				if (ar === null && br === null) return nameKey(a).localeCompare(nameKey(b));
				if (ar === null) return 1;
				if (br === null) return -1;
				if (ar !== br) return mode === "rarityDesc" ? br - ar : ar - br;
				return nameKey(a).localeCompare(nameKey(b));
			});
			return;
		}

		if (mode === "salePct") {
			arr.sort((a, b) => {
				if (storeActive) {
					const ap = Number.isFinite(a._diffVsOtherPct) ? a._diffVsOtherPct : 999999;
					const bp = Number.isFinite(b._diffVsOtherPct) ? b._diffVsOtherPct : 999999;
					if (ap !== bp) return ap - bp; // smallest difference (best) first
					return nameKey(a).localeCompare(nameKey(b));
				}

				const ah = a._hasSaleMeta ? 0 : 1;
				const bh = b._hasSaleMeta ? 0 : 1;
				if (ah !== bh) return ah - bh;

				const ap = Number.isFinite(a._salePct) ? a._salePct : 999999;
				const bp = Number.isFinite(b._salePct) ? b._salePct : 999999;
				if (ap !== bp) return ap - bp; // most negative (best) first
				return nameKey(a).localeCompare(nameKey(b));
			});
			return;
		}

		if (mode === "saleAbs") {
			arr.sort((a, b) => {
				if (storeActive) {
					const ad = Number.isFinite(a._diffVsOtherDollar) ? a._diffVsOtherDollar : 999999;
					const bd = Number.isFinite(b._diffVsOtherDollar) ? b._diffVsOtherDollar : 999999;
					if (ad !== bd) return ad - bd; // smallest difference (best) first
					return nameKey(a).localeCompare(nameKey(b));
				}

				const ah = a._hasSaleMeta ? 0 : 1;
				const bh = b._hasSaleMeta ? 0 : 1;
				if (ah !== bh) return ah - bh;

				const ad = Number.isFinite(a._saleDelta) ? a._saleDelta : 999999;
				const bd = Number.isFinite(b._saleDelta) ? b._saleDelta : 999999;
				if (ad !== bd) return ad - bd; // most negative (best) first
				return nameKey(a).localeCompare(nameKey(b));
			});
			return;
		}
	}

	function applyFilter() {
		// Empty-state: no favourites at all (not just "no matches" after filtering)
		if (!favSet || favSet.size === 0) {
			$status.textContent = "No favourites yet.";
			$results.innerHTML = `
				<div class="small" style="padding:10px 0; opacity:.9;">
					You don't have any favourites yet — go click the <span class="favStarIcon">☆</span> on some bottle listings to add them here.
				</div>
			`;
			$sentinel.textContent = "";
			if ($priceWrap) $priceWrap.style.display = "none";
			return;
		} else {
			if ($priceWrap) $priceWrap.style.display = "";
		}

		localStorage.setItem(LS_Q, String($q.value || ""));
		localStorage.setItem(LS_SORT, String($sort.value || ""));
		localStorage.setItem(LS_AVAIL, String($avail.value || "all"));

		// Base = favourites (current favSet), from decorated map
		let base = [];
		for (const sku of favSet) {
			const it = decoratedBySku.get(sku);
			if (it) base.push(it);
		}

		// Store-set filter: only show items IN STOCK at any of the selected stores.
		const storeSet = selectedNorms; // Set<storeNorm> | null (null = all stores)
		const storeActive = !!storeSet;
		if (storeActive) {
			base = base.filter((it) => {
				const ls = it && it._liveStoreNorms;
				if (!ls) return false;
				for (const n of storeSet) if (ls.has(n)) return true;
				return false;
			});
		}

		// Availability filter (ignored when a store set is active — that already implies in-stock)
		const availMode = String($avail.value || "all");
		if (!storeActive && availMode === "in") {
			base = base.filter((it) => !it._outOfStock);
		} else if (!storeActive && availMode === "out") {
			base = base.filter((it) => !!it._outOfStock);
		}

		// Spirit type filter
		if (selectedTypeSet.size) {
			base = base.filter((it) => {
				const st = it?.spiritTypes;
				if (!st || !st.size) return true;
				for (const t of selectedTypeSet) { if (st.has(t)) return true; }
				return false;
			});
		}

		// Compute "view" fields based on the store set. When a set is active the view
		// reflects the CHEAPEST selected store (price/label/url), and the diff badge
		// compares it against the cheapest store outside the set.
		for (const it of base) {
			const sku = String(it.sku || "");

			const pick = storeActive ? cheapestAmongNorms(sku, storeSet) : { storeNorm: "", price: null };
			const activeStore = storeActive ? pick.storeNorm : String(it._bestStoreNorm || "");

			const viewPrice =
				storeActive && Number.isFinite(pick.price)
					? pick.price
					: Number.isFinite(it._priceNum)
						? it._priceNum
						: null;

			it._viewStoreNorm = activeStore;
			it._viewStoreLabel = activeStore
				? storeDisplayByNorm.get(activeStore) || it._bestStoreLabel || ""
				: it._bestStoreLabel || "";
			it._viewUrl = activeStore
				? urlForSkuStore(sku, activeStore) || it._bestUrl || it.sampleUrl || ""
				: it._bestUrl || it.sampleUrl || "";
			it._viewPriceNum = Number.isFinite(viewPrice) ? viewPrice : null;

			// When store-filtered, compare vs cheapest store OUTSIDE the selected set
			const vp = it._viewPriceNum;
			const other = storeActive ? bestPriceExcludingNorms(sku, storeSet) : null;
			it._diffVsOtherDollar = vp !== null && other !== null ? vp - other : null;
			it._diffVsOtherPct =
				vp !== null && other !== null && other > 0 ? ((vp - other) / other) * 100 : null;

			it._viewWeighted = computeScore({
				priceNum: it._viewPriceNum,
				scoreNum: it._score,
				sampled: it._sampled,
			});
		}

		// Search tokens
		const tokens = searchTokens($q.value);
		if (tokens.length) base = base.filter((it) => matchesAllTokens(it.searchText || "", tokens));

		// Max price (based on VIEW price: store price when filtered, else global lowest)
		if (pageMax !== null && Number.isFinite(selectedMaxPrice)) {
			const cap = selectedMaxPrice + 0.0001;
			base = base.filter((it) => {
				const p = it && Number.isFinite(it._viewPriceNum) ? it._viewPriceNum : null;
				return p === null ? true : p <= cap;
			});
		}

		sortInPlace(base);

		filtered = base;
		setStatus();
		renderNext(true);
	}

	// Infinite scroll
	const io = new IntersectionObserver(
		(entries) => {
			const hit = entries.some((x) => x.isIntersecting);
			if (!hit) return;
			if (shown >= filtered.length) return;
			renderNext(false);
		},
		{ root: null, rootMargin: "2500px 0px", threshold: 0.01 }, // about 3 phone screens, so a fast flick finds cards there
	);

	applyFilter();
	setTimeout(() => forEachPaced(allAgg, (it) => it.searchText), 300); // ready before the first search is typed

	let edited = false;
	if (bottlesCopy !== null) {
		bottlesFetch.then((fresh) => {
			if (!$results.isConnected || edited) return;
			if (isAuthErr(fresh)) location.hash = "#/login";
			else if (!(fresh instanceof Error) && !sameBottles(fresh, bottlesCopy)) {
				const y = window.scrollY;
				renderShortlist($app, accountUuidRaw).then(() => window.scrollTo(0, y));
			}
		});
	}

	function setSaving(el, on) {
		if (!el) return;
		el.classList.toggle("isSaving", !!on);
	}

	function flashSaved(el) {
		if (!el) return;
		el.classList.remove("isSaved");
		// restart animation
		void el.offsetWidth;
		el.classList.add("isSaved");
		setTimeout(() => el && el.classList.remove("isSaved"), 650);
	}

	let refreshAfterFlashT = null;
	function refreshAfterFlash() {
		if (refreshAfterFlashT) clearTimeout(refreshAfterFlashT);
		refreshAfterFlashT = setTimeout(refreshAfterEdit, 680);
	}

	async function refreshAfterEdit() {
		// re-decorate score/sample only and re-sort
		for (const sku of favSet) {
			const it = decoratedBySku.get(sku);
			if (!it) continue;

			const raw = scoreMap && typeof scoreMap === "object" ? Number(scoreMap[sku]) : NaN;
			it._score = Number.isFinite(raw) ? raw : null;
			it._sampled = sampledSet.has(sku);
			it._weighted = computeScore({
				priceNum: it._priceNum,
				scoreNum: it._score,
				sampled: it._sampled,
			});
		}
		applyFilter();
	}

	function setSampledUi(btn, isOn) {
		if (!btn) return;
		const on = !!isOn;
		btn.classList.toggle("isOn", on);
		btn.setAttribute("aria-pressed", on ? "true" : "false");
	}

	// Restored by back/forward (main.js keeps this page alive), so the item page may have changed
	// a score or sampled mark meanwhile. Rows update in place; re-sorting would move them under
	// the user's thumb. The next visit sorts.
	$results.dataset.onRestore = "";
	$results.addEventListener("st:restored", async () => {
		const { score: nextScore, sampled: nextSampled } = await getBottles(accountUuid);
		scoreKeys = storedKeysByCanon(Object.keys(nextScore), rules.canonicalSku);
		sampledKeys = storedKeysByCanon(nextSampled, rules.canonicalSku);
		for (const k of Object.keys(scoreMap)) delete scoreMap[k];
		Object.assign(scoreMap, canonicalScoreMap(nextScore, rules.canonicalSku));
		sampledSet.clear();
		for (const k of nextSampled) sampledSet.add(String(rules.canonicalSku(k) || k));
		for (const it of decoratedBySku.values()) {
			const raw = Number(scoreMap[it.sku]);
			it._score = Number.isFinite(raw) ? raw : null;
			it._sampled = sampledSet.has(it.sku);
			it._weighted = computeScore({ priceNum: it._priceNum, scoreNum: it._score, sampled: it._sampled });
		}
		for (const inp of $results.querySelectorAll(".scoreInput")) {
			if (inp === document.activeElement) continue;
			const it = decoratedBySku.get(inp.dataset.sku);
			inp.value = it !== undefined && it._score !== null ? String(Math.round(it._score)) : "";
		}
		for (const btn of $results.querySelectorAll(".sampledBtn")) setSampledUi(btn, sampledSet.has(btn.dataset.sku));
	});

	// Score pill: click focuses input (and MUST NOT trigger row navigation)
	$results.addEventListener("click", (e) => {
		const wrap = e.target.closest(".scoreWrap");
		if (!wrap) return;

		// Stop the row click handler (same element) from running
		e.stopImmediatePropagation();

		const inp = wrap.querySelector(".scoreInput");
		if (!inp) return;

		// Don't break normal input focusing/caret
		const isInput = e.target === inp;
		if (!isInput) {
			e.preventDefault();
			inp.focus();
		}
	});

	$results.addEventListener("keydown", (e) => {
		const wrap = e.target.closest(".scoreWrap");
		if (!wrap) return;
		if (e.key === "Enter" || e.key === " ") {
			e.preventDefault();
			e.stopImmediatePropagation();
			const inp = wrap.querySelector(".scoreInput");
			if (inp) inp.focus();
		}
	});

	// Auto-select score on focus (and keep selection after mouseup)
	$results.addEventListener("focusin", (e) => {
		const inp = e.target.closest(".scoreInput");
		if (!inp) return;
		setTimeout(() => {
			try {
				inp.select();
			} catch {}
		}, 0);
	});

	$results.addEventListener("mouseup", (e) => {
		const inp = e.target.closest(".scoreInput");
		if (!inp) return;
		e.preventDefault(); // prevents mouseup from clearing the selection
	});

	$results.addEventListener("input", () => (edited = true));

	async function saveScore(sku, wrap, inp) {
		const raw = String(inp?.value || "").trim();
		let toSend = null;

		if (raw !== "") {
			const n = Number(raw);
			if (Number.isFinite(n)) {
				toSend = Math.max(0, Math.min(100, Math.round(n)));
				inp.value = String(toSend);
			} else {
				inp.value = "";
				toSend = null;
			}
		}

		setSaving(wrap, true);
		try {
			await patchScore(accountUuid, canonicalPatch(sku, toSend, scoreKeys.get(sku) || [], null));
			scoreKeys.set(sku, new Set(toSend === null ? [] : [sku]));
			if (scoreMap && typeof scoreMap === "object") {
				if (toSend === null) delete scoreMap[sku];
				else scoreMap[sku] = toSend;
			}
			flashSaved(wrap);
			refreshAfterFlash();
		} catch (err) {
			if (isAuthErr(err)) location.hash = "#/login";
		} finally {
			setSaving(wrap, false);
		}
	}

	$results.addEventListener("change", (e) => {
		const inp = e.target.closest(".scoreInput");
		if (!inp) return;
		e.stopImmediatePropagation();

		const sku = String(inp.getAttribute("data-sku") || "");
		if (!sku) return;
		const wrap = inp.closest(".scoreWrap");
		if (!wrap) return;
		saveScore(sku, wrap, inp);
	});

	$results.addEventListener("keydown", (e) => {
		const inp = e.target.closest(".scoreInput");
		if (!inp) return;
		if (e.key === "Enter") {
			e.preventDefault();
			e.stopImmediatePropagation();
			inp.blur(); // triggers change
		}
	});

	// Sampled toggle (with saving + saved flash) and MUST NOT trigger row navigation
	$results.addEventListener("click", async (e) => {
		const btn = e.target.closest(".sampledBtn");
		if (!btn) return;
		e.preventDefault();
		e.stopImmediatePropagation();

		const sku = String(btn.getAttribute("data-sku") || "");
		if (!sku) return;

		edited = true;
		const next = !btn.classList.contains("isOn");
		setSampledUi(btn, next);

		setSaving(btn, true);
		try {
			await patchSampled(accountUuid, canonicalPatch(sku, next, sampledKeys.get(sku) || [], false));
			sampledKeys.set(sku, new Set(next ? [sku] : []));
			if (next) sampledSet.add(sku);
			else sampledSet.delete(sku);
			flashSaved(btn);
			refreshAfterFlash();
		} catch (err) {
			setSampledUi(btn, !next);
			if (isAuthErr(err)) location.hash = "#/login";
		} finally {
			setSaving(btn, false);
		}
	});

	// Click -> item page (ignore fav star / links)
	$results.addEventListener("click", (e) => {
		if (e.defaultPrevented) return;
		if (
			e.target.closest(".sampledBtn") ||
			e.target.closest(".scoreWrap") ||
			e.target.closest(".scoreInput")
		)
			return;
		if (e.target.closest(".favStarBtn")) {
			edited = true;
			// allow fav_star.js to update, then re-filter to remove unfavourited rows
			setTimeout(applyFilter, 550);
			return;
		}
		const el = e.target.closest(".item");
		if (!el) return;
		const sku = el.getAttribute("data-sku") || "";
		if (!sku) return;
		openOrNavigateTo(e, `#/item/${encodeURIComponent(sku)}`);
	});

	let t = null;
	$q.addEventListener("input", () => {
		if (t) clearTimeout(t);
		t = setTimeout(applyFilter, 60);
	});

	$sort.addEventListener("change", applyFilter);
	$avail.addEventListener("change", applyFilter);

	// Weighted Score is the shortlist's default sort, so it isn't worth reporting.
	const filterCollapse = installFilterCollapse({
		$toggle: document.querySelector(".filterToggle"),
		$panel: document.querySelector(".slFilters"),
		summarize: () => {
			const parts = [];

			if (storeSetSpec.kind !== "all") parts.push(storeSetLabel(storeSetSpec, { myStores: myStoresRef }));
			if ($sort.value !== "weightedDesc") {
				parts.push($sort.options[$sort.selectedIndex]?.text?.trim() || "");
			}
			if ($avail.value !== "all") {
				parts.push($avail.options[$avail.selectedIndex]?.text?.trim() || "");
			}
			if (selectedTypeSet.size) parts.push($slSpiritLabel?.textContent?.trim() || "");
			if (pageMax !== null && selectedMaxPrice < pageMax) {
				parts.push(`≤ ${$maxPriceLabel?.textContent?.trim() || ""}`);
			}

			return parts.filter(Boolean).join(" · ");
		},
	});

	$sort.addEventListener("change", () => filterCollapse.refresh());
	$avail.addEventListener("change", () => filterCollapse.refresh());
	$maxPrice.addEventListener("change", () => filterCollapse.refresh());

	$clear.addEventListener("click", () => {
		let changed = false;

		if ($q.value) {
			$q.value = "";
			localStorage.setItem(LS_Q, "");
			changed = true;
		}

		if (storeSetSpec.kind !== "all") {
			// setSpec fires the selector's onChange → persists + recomputes + applyFilter
			storeSetCtl?.setSpec({ kind: "all" });
		}

		if (pageMax !== null) {
			selectedMaxPrice = priceScale.max;
			localStorage.removeItem(LS_MAX);
			$maxPrice.value = String(priceScale.valueFromPrice(selectedMaxPrice));
			updateMaxPriceLabel();
			changed = true;
		}

		if (changed) applyFilter();
		$q.focus();
	});

	let tp = null;
	// The thumb is never moved back to the snapped price: re-positioning it under
	// the finger is what made the slider jitter.
	function setSelectedMaxPriceFromSlider() {
		selectedMaxPrice = priceScale.priceFromValue(Number($maxPrice.value));
		if (selectedMaxPrice >= priceScale.max) localStorage.removeItem(LS_MAX);
		else localStorage.setItem(LS_MAX, String(selectedMaxPrice));
		updateMaxPriceLabel();
	}

	$maxPrice.addEventListener("input", () => {
		if (pageMax === null) return;
		setSelectedMaxPriceFromSlider();
		if (tp) clearTimeout(tp);
		tp = setTimeout(applyFilter, 40);
	});

	$maxPrice.addEventListener("change", () => {
		if (pageMax === null) return;
		setSelectedMaxPriceFromSlider();
		applyFilter();
	});

	if ($slSpiritFilter) {
		installSpiritFilter({
			$container: $slSpiritFilter,
			$trigger:   $slSpiritTrigger,
			$panel:     $slSpiritPanel,
			$label:     $slSpiritLabel,
			selectedSet: selectedTypeSet,
			onChange: () => {
				try { localStorage.setItem(LS_TYPE, JSON.stringify([...selectedTypeSet])); } catch {}
				applyFilter();
				filterCollapse.refresh();
			},
		});
	}
}
