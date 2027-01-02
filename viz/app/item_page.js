import { esc, renderThumbHtml, dateOnly } from "./dom.js";
import { goBack, peekBack } from "./nav.js";
import { parsePriceToNumber, keySkuForRow, displaySku } from "./sku.js";
import { loadIndex, loadRecent, loadRarity } from "./state.js";
import { listingsLoadingHtml, showListingsFailed } from "./components/status.js";
import { loadListingRows } from "./listing_rows.js";
import { fetchJson, isLocalWriteMode, apiWriteSkuHidden } from "./api.js";
import { loadSkuRules } from "./mapping.js";
import { loadHiddenSet, isHiddenListing, clearHiddenSetCache } from "./hidden.js";
import { normalizeStoreId, storeById, cityLabel, FAVOURITE_STORE_IDS } from "./stores.js";
import { buildStoreColorMap, storeColor, datasetStrokeWidth, lighten } from "./storeColors.js";
import { favStarHtml, loadFavouritesInto, installFavStars } from "./fav_star.js";
import { unifySameStoreEntries, tierFor } from "./rarity.js";
import { detectFlapSpans } from "./flip_flop.js";
import { doubtMarkHtml, loadStoreStatus, rowFrozenSince, shortDay, storeMarkHtml, unreadDays } from "./store_status.js";
import { selectBestDisplayInfo } from "./catalog.js";
import { getAuthStatus, getMyBottles, patchMySampled, patchMyScore, getMyStores, lastAccountCopy } from "./cloud.js";
import { storedKeysByCanon, canonicalScoreMap, canonicalPatch } from "./canon_keys.js";
import {
	isBcStoreLabel,
	weightedMeanByDuration,
	minFinite,
	medianFinite,
	lastFiniteFromEnd,
	computeSuggestedY,
	computeHighOutlierCap,
	niceStepAtLeast,
	StaticMarkerLinesPlugin,
	computeSummarySeries,
	monthYearXAxis,
} from "./item_page/item_chart.js";

/* ---------------- Chart lifecycle ---------------- */

let CHART = null;

// A store series spanning this many days or fewer is rendered as a dot rather
// than a line — at that length a line is a few pixels wide and reads as nothing.
const SPARSE_SERIES_MAX_DAYS = 2;

export function destroyChart() {
	if (CHART) {
		CHART.destroy();
		CHART = null;
	}
}

// Renders the off-canvas store legend (#chartLegend). A store can have several
// SKU variants (multiple datasets share one store label), so entries are grouped
// by label and clicking toggles the whole group's visibility — mirroring the old
// on-canvas legend's de-dup + group-toggle behavior.
function buildChartLegend(chart, title) {
	const panel = document.getElementById("chartLegend");
	const list = document.getElementById("chartLegendList");
	const countEl = document.getElementById("chartLegendCount");
	if (!panel || !list || !countEl) return;

	const groups = new Map(); // store label -> { color, idxs }
	chart.data.datasets.forEach((ds, i) => {
		const label = String(ds.label || "");
		if (!label) return;
		if (!groups.has(label)) groups.set(label, { color: ds.borderColor, idxs: [] });
		groups.get(label).idxs.push(i);
	});

	if (groups.size === 0) {
		panel.hidden = true;
		return;
	}

	panel.hidden = false;
	countEl.textContent = `${title} (${groups.size})`;

	const frag = document.createDocumentFragment();
	for (const [label, { color, idxs }] of groups) {
		const allHidden = idxs.every((j) => chart.getDatasetMeta(j).hidden === true);
		const item = document.createElement("button");
		item.type = "button";
		item.className = "chartLegendItem" + (allHidden ? " dimmed" : "");
		const swatch = typeof color === "string" ? color : "var(--muted)";
		item.innerHTML = `<span class="chartLegendSwatch" style="background:${esc(swatch)}"></span><span class="chartLegendLabel">${esc(label)}</span>`;
		item.addEventListener("click", () => {
			const anyVisible = idxs.some((j) => chart.getDatasetMeta(j).hidden !== true);
			for (const j of idxs) {
				if (typeof chart.setDatasetVisibility === "function") chart.setDatasetVisibility(j, !anyVisible);
				else chart.getDatasetMeta(j).hidden = anyVisible ? true : null;
			}
			chart.update();
			item.classList.toggle("dimmed", anyVisible);
		});
		frag.appendChild(item);
	}
	list.replaceChildren(frag);
}

/* ---------------- SKU history from pre-built cache files ---------------- */

function storeIdFromDbFile(dbFile) {
	const s = String(dbFile || "");
	const base = s.slice(s.lastIndexOf("/") + 1).replace(/\.json$/i, "");
	const m = base.match(/^([^_]+)__/);
	return m ? m[1] : "";
}

async function loadSkuHistory(skuGroup, today, hiddenSet, gaps) {
	const fetches = [...skuGroup].map((sku) =>
		fetchJson(`./data/skus/${encodeURIComponent(sku)}.json`).catch(() => null),
	);
	const results = await Promise.all(fetches);

	const allDatesSet = new Set();
	allDatesSet.add("2026-01-19"); // earliest data branch commit
	allDatesSet.add(today);

	// Merge multi-category-DB entries at the same physical store before walking
	// events — otherwise an item that migrated categories shows two confused
	// series on the chart, one IS-only, one OOS-only. See rarity.js notes.
	const filesBySku = new Map();
	for (const cache of results) {
		if (!cache?.stores) continue;
		filesBySku.set(cache.sku, cache.stores);
		cache.stores = unifySameStoreEntries(cache.stores);
		for (const store of Object.values(cache.stores)) {
			for (const ev of Array.isArray(store?.events) ? store.events : []) {
				const d = dateOnly(ev.ts);
				if (d) allDatesSet.add(d);
			}
		}
	}

	// Expand to every calendar day so the x-axis has proportional time spacing
	// and forward-fill produces a dot on every in-stock day.
	const allDatesArray = [...allDatesSet].sort();
	const minDate = allDatesArray[0];
	const maxDate = allDatesArray[allDatesArray.length - 1];
	const labels = [];
	const cursor = new Date(minDate + "T12:00:00Z");
	const endMs = new Date(maxDate + "T12:00:00Z").getTime();
	while (cursor.getTime() <= endMs) {
		labels.push(cursor.toISOString().slice(0, 10));
		cursor.setUTCDate(cursor.getUTCDate() + 1);
	}
	const series = [];

	for (const cache of results) {
		if (!cache?.sku || !cache.stores) continue;
		const sku = cache.sku;
		const unread = unreadDays(filesBySku.get(sku), gaps, labels);

		for (const [dbFile, store] of Object.entries(cache.stores)) {
			if (hiddenSet && hiddenSet.size > 0) {
				const sid = storeIdFromDbFile(dbFile);
				if (sid && isHiddenListing(hiddenSet, sid, sku)) continue;
			}

			const events = Array.isArray(store?.events) ? store.events : [];
			if (!events.length) continue;

			// Per day we track TWO things separately:
			//   - lastEventByDay: end-of-day state, governs forward-fill into subsequent days
			//   - lastPriceByDay: best in-stock observation on that day, governs the plotted point
			// Without this split, an item that appeared and was removed on the same day would
			// render zero points (the removed event would shadow the price event in the map).
			const lastEventByDay = new Map();
			const lastPriceByDay = new Map();
			for (const ev of events) {
				const d = dateOnly(ev.ts);
				if (!d) continue;
				lastEventByDay.set(d, ev);
				if ("p" in ev) lastPriceByDay.set(d, ev);
			}

			const points = new Map();
			const values = [];
			const dates = [];
			let currentPrice = null;
			let isActive = false;

			for (const date of labels) {
				const priceEv = lastPriceByDay.get(date);
				const lastEv = lastEventByDay.get(date);

				// If we observed a price today, plot it (even if a removal followed later that day).
				let v;
				if (priceEv) {
					v = parsePriceToNumber(priceEv.p);
				} else {
					v = isActive ? currentPrice : null;
				}
				points.set(date, v);
				if (v !== null) values.push(v);
				dates.push(date);

				// End-of-day state determines what next days' forward-fill looks like.
				if (lastEv) {
					if ("p" in lastEv) {
						currentPrice = parsePriceToNumber(lastEv.p);
						isActive = true;
					} else {
						currentPrice = null;
						isActive = false;
					}
				}
			}

			series.push({
				label: store.label || dbFile,
				variantKey: sku,
				points,
				values,
				dates,
				flapSpans: detectFlapSpans(events),
				unread: unread.get(storeIdFromDbFile(dbFile)) ?? null,
			});
		}
	}

	return { series, labels };
}

/* ---------------- Page ---------------- */

export async function renderItem($app, skuInput) {
	destroyChart();

	// Kick off independent fetches immediately — no dependency on rules/sku
	const idxPromise = loadIndex();
	const rowsPromise = loadListingRows();
	rowsPromise.catch(() => {}); // reported where it is awaited, below
	const recentPromise = loadRecent().catch(() => null);
	const rarityPromise = loadRarity();

	const auth = getAuthStatus();
	const myStoresFetch = auth.ok ? getMyStores().catch(() => []) : [];
	const rules = await loadSkuRules();

	const sku = rules.canonicalSku(String(skuInput || ""));
	let $page;
	const favSet = new Set();
	const favsReady = loadFavouritesInto(() => $page, favSet, rules.canonicalSku);
	favsReady.catch((err) => console.warn("favourites did not load:", err));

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

	$app.innerHTML = `
		<div class="container detailContainer">
			<div class="topbar itemTopbar">
				<a id="back" class="btn" href="${peekBack()}"><span class="backArrow">← </span>Back</a>
				<span class="itemTopbarSku mono">${esc(displaySku(sku))}</span>
				<div id="chartMode" class="chartModeToggle" role="group" aria-label="Chart view">
					<button type="button" class="chartModeBtn" data-mode="stores" aria-pressed="false" disabled>Stores</button>
					<button type="button" class="chartModeBtn" data-mode="summary" aria-pressed="false" disabled>Summary</button>
				</div>
				<button id="shareBtn" class="btn btnIcon shareBtn" type="button" aria-label="Share">
					<i class="fa-solid fa-arrow-up-from-bracket" aria-hidden="true"></i>
				</button>
			</div>

			<div class="card detailCard">
				<div class="detailHeader">
				<div id="thumbBox" class="detailThumbBox"></div>

				<div class="detailHeaderText">
					<div class="detailTopRow">
					<div class="detailLeft">
						<div class="detailTitleRow">
						<div id="title" class="h1">Loading…</div>
						</div>

						<!-- DESKTOP links stay here; status/loadingBar moved below the header -->
						<div id="links" class="links"></div>
					</div>

					<div class="detailRight">
						<button id="sampledBtn" class="pillBtn" type="button" aria-pressed="false">
						<span class="pillMark pillMarkOff">×</span>
						<span class="pillMark pillMarkOn">✓</span>
						<span>Sampled</span>
						</button>

						${favStarHtml(sku, favSet.has(sku), { cls: "favStarItem" })}

						<div id="scoreWrap" class="pillInput" role="button" tabindex="0" aria-label="Score">
						<span class="pillMarkNum">#</span>
						<input
							id="scoreInput"
							class="pillNumber"
							type="number"
							min="0"
							max="100"
							step="1"
							inputmode="numeric"
							placeholder="Score"
						/>
						</div>
					</div>
					</div>
				</div>
				</div>

				<!-- DESKTOP: store links dropdown on its own line below header -->
				<div id="linksDropdown" class="links linksDropdown"></div>

				<!-- DESKTOP debug/status below the whole header (both columns) -->
				<div class="small detailStatus" id="status"></div>
				<div class="loadingBar" id="loadingBar"><div class="loadingBarFill"></div></div>

				<!-- MOBILE full-width links/status (different ids, no collisions) -->
				<div class="detailMobileLinks">
				<div id="linksMobile" class="links"></div>
				<div class="small" id="statusMobile"></div>
				<div class="loadingBar" id="loadingBarMobile"><div class="loadingBarFill"></div></div>
				</div>

				<div class="chartBox">
				<canvas id="chart"></canvas>
				${listingsLoadingHtml()}
				</div>
				<details class="chartLegend" id="chartLegend" hidden>
				<summary><span id="chartLegendCount">Stores</span></summary>
				<div class="chartLegendList" id="chartLegendList"></div>
				</details>
			</div>
			</div>
		`;

	// The page root, not #app: #app outlives the page, so its listeners would pile up per visit.
	$page = $app.firstElementChild;
	// Again here: the load may have failed before this page, with its own spinner, was drawn.
	rowsPromise.catch(showListingsFailed);
	installFavStars($page, favSet);

	document.getElementById("back").addEventListener("click", (e) => {
		if (e.ctrlKey || e.metaKey || e.shiftKey) return;
		e.preventDefault();
		goBack();
	});

	const $title = document.getElementById("title");

	/* A deployed build shares the item's static page (tools/build_share_pages.mjs, same key), which
	 * previews with this bottle's name and photo; crawlers never see a #/ route. Unstamped (local
	 * dev) builds have no share pages. */
	const deployed = document.querySelector('meta[name="st-build"]').content !== "__BUILD__";
	const siteRoot = location.href.split("#")[0];
	const shareUrl =
		deployed
			? new URL(`i/${sku.replaceAll(":", "-")}/`, siteRoot).href
			: new URL(`#/item/${encodeURIComponent(sku)}`, siteRoot).href;
	const $shareBtn = document.getElementById("shareBtn");
	$shareBtn.addEventListener("click", async () => {
		if (navigator.share !== undefined) {
			try {
				await navigator.share({ title: $title.textContent, url: shareUrl });
			} catch (err) {
				if (err.name !== "AbortError") throw err;
			}
			return;
		}
		await navigator.clipboard.writeText(shareUrl);
		const $i = $shareBtn.querySelector("i");
		$i.className = "fa-solid fa-check";
		$shareBtn.setAttribute("aria-label", "Link copied");
		setTimeout(() => {
			$i.className = "fa-solid fa-arrow-up-from-bracket";
			$shareBtn.setAttribute("aria-label", "Share");
		}, 1500);
	});

	const $links = document.getElementById("links");
	const $status = document.getElementById("status");
	const $canvas = document.getElementById("chart");
	const $thumbBox = document.getElementById("thumbBox");
	const $chartMode = document.getElementById("chartMode");

	const $linksMobile = document.getElementById("linksMobile");
	const $linksDropdown = document.getElementById("linksDropdown");
	const $statusMobile = document.getElementById("statusMobile");
	const $loadingBar = document.getElementById("loadingBar");
	const $loadingBarMobile = document.getElementById("loadingBarMobile");

	function setProgress(done, total) {
		const pct = total > 0 ? Math.round((done / total) * 100) : 0;
		for (const $bar of [$loadingBar, $loadingBarMobile]) {
			if (!$bar) continue;
			const $fill = $bar.querySelector(".loadingBarFill");
			if ($fill) $fill.style.width = pct + "%";
			$bar.classList.toggle("loadingBarActive", pct > 0 && pct < 100);
		}
	}

	function clearProgress() {
		for (const $bar of [$loadingBar, $loadingBarMobile]) {
			if (!$bar) continue;
			$bar.classList.remove("loadingBarActive");
			const $fill = $bar.querySelector(".loadingBarFill");
			if ($fill) $fill.style.width = "0%";
		}
	}

	const setLinksHtml = (html) => {
		if ($links) $links.innerHTML = html;
		if ($linksMobile) $linksMobile.innerHTML = html;
	};

	const setStatusText = (txt) => {
		if ($status) $status.textContent = txt;
		if ($statusMobile) $statusMobile.textContent = txt;
	};

	function eventMsRecent(r) {
		const t = String(r?.ts || "");
		const ms = t ? Date.parse(t) : NaN;
		if (Number.isFinite(ms)) return ms;
		const d = String(r?.date || "");
		const ms2 = d ? Date.parse(d + "T00:00:00Z") : NaN;
		return Number.isFinite(ms2) ? ms2 : 0;
	}

	function buildStorePriceChangeMap(recent, rules, skuGroup) {
		const map = new Map();
		if (!recent?.items) return map;
		const nowMs = Date.now();
		const cutoffMs = nowMs - 7 * 24 * 60 * 60 * 1000;
		for (const ev of recent.items) {
			const ms = eventMsRecent(ev);
			if (!(ms >= cutoffMs && ms <= nowMs)) continue;
			const rawSku = String(ev?.sku || "").trim();
			if (!rawSku) continue;
			const canonSku = String(rules.canonicalSku(rawSku) || rawSku);
			if (!skuGroup.has(canonSku)) continue;
			const storeLabel = String(ev?.storeLabel || ev?.store || "").trim();
			const storeId = normalizeStoreId(storeLabel);
			if (!storeId) continue;
			const kind = String(ev?.kind || "");
			if (kind !== "price_down" && kind !== "price_up") continue;
			const oldNum = parsePriceToNumber(ev?.oldPrice || "");
			const newNum = parsePriceToNumber(ev?.newPrice || "");
			const delta = Number.isFinite(newNum) && Number.isFinite(oldNum) ? newNum - oldNum : 0;
			const pct = Number.isFinite(oldNum) && oldNum > 0 ? Math.round((delta / oldNum) * 100) : 0;
			const prev = map.get(storeId);
			if (!prev || ms > prev.ms) map.set(storeId, { direction: kind === "price_down" ? "down" : "up", pct, abs: Math.abs(delta), ms });
		}
		return map;
	}

	// Recent price-change indicator. Renders as a small dot on desktop (CSS
	// ::before) and an actual badge on mobile (this element, shown via CSS).
	function pcBadgeHtml(pc) {
		if (!pc) return "";
		const arrow = pc.direction === "down" ? "↓" : "↑";
		const amt = pc.pct ? `${Math.abs(pc.pct)}%` : (pc.abs ? `$${pc.abs.toFixed(0)}` : "");
		const cls = pc.direction === "down" ? "badgeGood" : "badgeBad";
		return `<span class="badge sqlPcBadge ${cls}">${arrow}${amt ? ` ${amt}` : ""}</span>`;
	}

	// ---- Cloud: sampled + score (per canonical SKU) ----
	const $sampledBtn = document.getElementById("sampledBtn");
	const $scoreWrap = document.getElementById("scoreWrap");
	const $score = document.getElementById("scoreInput");

	const loginUrl = "#/login";
	const openLogin = () => window.open(loginUrl, "_blank", "noopener,noreferrer");

	function setSampledUi(isOn) {
		const on = !!isOn;
		if (!$sampledBtn) return;
		$sampledBtn.classList.toggle("isOn", on);
		$sampledBtn.setAttribute("aria-pressed", on ? "true" : "false");
	}

	function setScoreUi(score) {
		if (!$score) return;
		if (score === null || score === undefined) $score.value = "";
		else if (Number.isFinite(Number(score))) $score.value = String(Math.round(Number(score)));
	}

	// Make the WHOLE score pill clickable -> focuses input
	if ($scoreWrap && $score) {
		const focusAndSelectScore = () => {
			$score.focus();
			// defer so selection sticks (esp. when focus came from a click)
			setTimeout(() => {
				try {
					$score.select();
				} catch {}
			}, 0);
		};

		$scoreWrap.addEventListener("click", (e) => {
			if (e.target !== $score) focusAndSelectScore();
		});
		$scoreWrap.addEventListener("keydown", (e) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				focusAndSelectScore();
			}
		});
		// Tab focus into the input -> select current value for quick replace
		$score.addEventListener("focus", () => {
			setTimeout(() => {
				try {
					$score.select();
				} catch {}
			}, 0);
		});
	}

	const cloudKey = sku;
	let storedSampledKeys = new Set();
	let storedScoreKeys = new Set();
	let bottleEdited = false;

	if (!auth.ok) {
		if ($sampledBtn) $sampledBtn.classList.add("isLoginGate");
		if ($scoreWrap) $scoreWrap.classList.add("isLoginGate");
		if ($score) $score.readOnly = true;

		if ($sampledBtn) {
			$sampledBtn.addEventListener("click", (e) => {
				e.preventDefault();
				openLogin();
			});
		}

		if ($scoreWrap) {
			$scoreWrap.addEventListener("click", (e) => {
				e.preventDefault();
				openLogin();
			});
		}

		if ($score) $score.addEventListener("focus", () => $score.blur());
	} else {
		const showBottle = ({ sampled: sampledArr, score: scoreMap }) => {
			storedSampledKeys = storedKeysByCanon(sampledArr, rules.canonicalSku).get(cloudKey) || new Set();
			storedScoreKeys = storedKeysByCanon(Object.keys(scoreMap), rules.canonicalSku).get(cloudKey) || new Set();
			const n = canonicalScoreMap(scoreMap, rules.canonicalSku)[cloudKey];
			setSampledUi(storedSampledKeys.size > 0);
			setScoreUi(n === undefined ? null : n);
		};
		// Auth ok: the stored copy at once, then the network's answer unless the user has edited meanwhile
		const copy = lastAccountCopy(auth.userId, "bottles");
		if (copy !== null) showBottle(copy);
		(async () => {
			try {
				const fresh = await getMyBottles();
				if (!bottleEdited) showBottle(fresh);
			} catch {
				if (copy !== null) return;
				setSampledUi(false);
				setScoreUi(null);
			}
		})();

		// Sampled toggle
		if ($sampledBtn) {
			$sampledBtn.addEventListener("click", async () => {
				bottleEdited = true;
				const next = !$sampledBtn.classList.contains("isOn");
				setSampledUi(next);

				setSaving($sampledBtn, true);
				try {
					await patchMySampled(canonicalPatch(cloudKey, next, storedSampledKeys, false));
					storedSampledKeys = new Set(next ? [cloudKey] : []);
					flashSaved($sampledBtn);
				} catch {
					setSampledUi(!next);
				} finally {
					setSaving($sampledBtn, false);
				}
			});
		}

		// Score save
		if ($score) {
			$score.addEventListener("input", () => (bottleEdited = true));
			const saveScore = async () => {
				const raw = String($score.value || "").trim();
				let toSend = null;

				if (raw !== "") {
					const n = Number(raw);
					if (Number.isFinite(n)) {
						toSend = Math.max(0, Math.min(100, Math.round(n)));
						$score.value = String(toSend);
					} else {
						$score.value = "";
						toSend = null;
					}
				}

				setSaving($scoreWrap, true);
				try {
					await patchMyScore(canonicalPatch(cloudKey, toSend, storedScoreKeys, null));
					storedScoreKeys = new Set(toSend === null ? [] : [cloudKey]);
					flashSaved($scoreWrap);
				} catch {
					// keep silent like now
				} finally {
					setSaving($scoreWrap, false);
				}
			};

			$score.addEventListener("change", saveScore);
			$score.addEventListener("keydown", (e) => {
				if (e.key === "Enter") {
					e.preventDefault();
					$score.blur();
				}
			});
		}
	}

	const [idx, rows, hiddenSet, storeStatus] = await Promise.all([idxPromise, rowsPromise, loadHiddenSet(), loadStoreStatus()]);
	$page.querySelector(".loadState").remove();

	// include toSku + all fromSkus mapped to it
	const skuGroup = rules.groupForCanonical(sku);

	const myStoresCopy = auth.ok ? lastAccountCopy(auth.userId, "stores") : null;
	const [recent, myStores] = await Promise.all([recentPromise, myStoresCopy !== null ? myStoresCopy : myStoresFetch]);
	const myStoresSet = new Set(Array.isArray(myStores) ? myStores.filter((id) => storeById(id)) : []);
	const storePriceChange = buildStorePriceChangeMap(recent, rules, skuGroup);

	// index.json includes removed rows too. Split live vs all.
	const allRows = rows.byCanon.get(sku) ?? [];
	const liveRows = allRows.filter((x) => !Boolean(x?.removed));

	if (!allRows.length) {
		// An app left open since before the bottle arrived, opened again from an alert.
		if (performance.now() > 60_000) return location.reload();
		$title.textContent = "Item not found";
		setStatusText("No matching SKU in index.");
		if ($thumbBox) $thumbBox.innerHTML = `<div class="thumbPlaceholder"></div>`;
		return;
	}

	const isRemovedEverywhere = liveRows.length === 0;

	// pick best name and image using shared priority logic (store hierarchy + photo + name length)
	const basis = liveRows.length ? liveRows : allRows;
	const { bestName, bestImg } = selectBestDisplayInfo(basis);
	$title.textContent = bestName || `(SKU ${displaySku(sku)})`;
	$thumbBox.innerHTML = bestImg
		? renderThumbHtml(bestImg, "detailThumb")
		: `<div class="thumbPlaceholder"></div>`;

	// Render store links:
	// - one link per store label (even if URL differs)
	// - pick most recent row for that store
	function rowMs(r) {
		const t = String(r?.ts || "");
		const ms = t ? Date.parse(t) : NaN;
		if (Number.isFinite(ms)) return ms;

		const d = String(r?.date || "");
		const ms2 = d ? Date.parse(d + "T23:59:59Z") : NaN;
		return Number.isFinite(ms2) ? ms2 : 0;
	}

	const bestByStore = new Map(); // storeLabel -> row
	for (const r of allRows) {
		const href = String(r?.url || "").trim();
		if (!href) continue;

		const store = String(r?.storeLabel || r?.store || "Store").trim() || "Store";
		const prev = bestByStore.get(store);

		if (!prev) {
			bestByStore.set(store, r);
			continue;
		}

		const a = rowMs(prev);
		const b = rowMs(r);
		if (b > a) bestByStore.set(store, r);
		else if (b === a) {
			// tie-break: prefer live over removed
			if (Boolean(prev?.removed) && !Boolean(r?.removed)) bestByStore.set(store, r);
		}
	}

	function rowMinPrice(r) {
		const p = parsePriceToNumber(r?.price);
		return p === null ? Infinity : p;
	}

	const linkRows = Array.from(bestByStore.entries())
		.map(([store, r]) => ({ store, r }))
		.sort((A, B) => {
			// 1) cheapest current price first (Infinity sorts to end)
			const ap = rowMinPrice(A.r);
			const bp = rowMinPrice(B.r);
			if (ap !== bp) return ap - bp;

			// 2) live before removed
			const ar = Boolean(A.r?.removed) ? 1 : 0;
			const br = Boolean(B.r?.removed) ? 1 : 0;
			if (ar !== br) return ar - br;

			// 3) stable fallback
			return A.store.localeCompare(B.store);
		});

	const canHide = isLocalWriteMode();

	function statusHtml(r) {
		const since = rowFrozenSince(storeStatus, r);
		if (since === null) return r.removed ? "" : doubtMarkHtml(storeStatus, normalizeStoreId(r.storeLabel));
		return `<span class="sqlFrozen">${storeMarkHtml(since)}<span class="sqlLoc">not updated since ${shortDay(since)}</span></span>`;
	}

	// Pinned quick-links: cheapest overall, then cheapest *distinct* store in
	// Vancouver / Victoria. If the cheapest overall is in a BC city, that city's
	// label replaces the province and its dedicated pin is skipped (no duplicate).
	// If the cheapest Vancouver and Victoria stores happen to be the same store
	// (e.g. BCL spans both), only one pin is shown with a combined label.
	// When 3 or fewer live stores carry the item, all are shown as featured pins.
	// The "All stores" dropdown is always shown separately below the header.
	// When EVERY store is out of stock (no live rows), we still feature a couple
	// of out-of-stock stores so the header isn't empty — the same pin logic runs
	// over removed rows instead, and those pins are likewise omitted from the
	// dropdown below.
	const liveLinkRows = linkRows.filter(({ r }) => rowMinPrice(r) < Infinity && !Boolean(r?.removed));
	const removedLinkRows = linkRows.filter(({ r }) => Boolean(r?.removed));
	const pinSourceRows = liveLinkRows.length ? liveLinkRows : removedLinkRows;
	const storeOf = (r) => storeById(normalizeStoreId(r?.storeLabel || r?.store || ""));
	const citiesOf = (r) => {
		const st = storeOf(r);
		return st && Array.isArray(st.cities) ? st.cities : [];
	};

	const pinned = [];
	const seenPin = new Set();
	const addPin = (row, extra) => {
		if (!row || seenPin.has(row.store)) return;
		seenPin.add(row.store);
		pinned.push({ ...row, ...extra });
	};

	const showAllAsFeatured = pinSourceRows.length <= 3 && pinSourceRows.length > 0;
	const allFeatured = showAllAsFeatured && linkRows.length === pinSourceRows.length;

	// Per-store state for subtle visual indicators (exclusive, lastStock)
	const storeState = new Map(); // store -> "exclusive" | "lastStock"
	for (const { store, r } of linkRows) {
		const isLive = !Boolean(r?.removed);
		if (!isLive) continue;
		if (linkRows.length === 1) {
			storeState.set(store, "exclusive");
		} else if (liveLinkRows.length === 1) {
			storeState.set(store, "lastStock");
		}
	}

	if (showAllAsFeatured) {
		for (const row of pinSourceRows) {
			addPin(row, {});
		}
	} else {
		const cheapestRow = pinSourceRows[0];
		if (cheapestRow) {
			const cheapestCities = citiesOf(cheapestRow.r);
			const servesVan = cheapestCities.includes("vancouver");
			const servesVic = cheapestCities.includes("victoria");

			if (servesVan && servesVic) {
				addPin(cheapestRow, { hint: "Cheapest overall", cities: ["vancouver", "victoria"] });
			} else if (servesVan) {
				addPin(cheapestRow, { hint: "Cheapest in Vancouver", city: "vancouver" });
			} else if (servesVic) {
				addPin(cheapestRow, { hint: "Cheapest in Victoria", city: "victoria" });
			} else {
				addPin(cheapestRow, { hint: "Cheapest overall" });
			}

			if (!servesVan && !servesVic) {
				// Neither city covered → find cheapest Van and Vic separately
				const vanRow = pinSourceRows.find(({ r, store }) => !seenPin.has(store) && citiesOf(r).includes("vancouver"));
				const vicRow = pinSourceRows.find(({ r, store }) => !seenPin.has(store) && citiesOf(r).includes("victoria"));
				if (vanRow && vicRow && vanRow.store === vicRow.store) {
					addPin(vanRow, { hint: "Cheapest in Vancouver & Victoria", cities: ["vancouver", "victoria"] });
				} else {
					addPin(vanRow, { hint: "Cheapest in Vancouver", city: "vancouver" });
					addPin(vicRow, { hint: "Cheapest in Victoria", city: "victoria" });
				}
			} else if (!servesVic) {
				// Only Vancouver covered → find cheapest Victoria store
				addPin(
					pinSourceRows.find(({ r, store }) => !seenPin.has(store) && citiesOf(r).includes("victoria")),
					{ hint: "Cheapest in Victoria", city: "victoria" },
				);
			}
			// If both covered → already done (cheapest overall has both city labels)
		}
	}

	const pinnedContent = pinned.length
		? `<div class="storeQuickLinks">${pinned
				.map(({ store, r, hint, city, cities }) => {
					const href = String(r.url || "").trim();
					const num = rowMinPrice(r);
					const priceStr = Number.isFinite(num) ? `$${num.toFixed(2)}` : "";
					const st = storeOf(r);
					const province = st?.region ? st.region.toUpperCase() : "";
					let loc;
					if (city) {
						loc = cityLabel(city);
					} else if (cities) {
						loc = cities.map(cityLabel).join(" and ");
					} else {
						loc = province;
					}
			const locHtml = loc ? `<span class="sqlLoc">${esc(loc)}</span>` : "";
			const stCls = storeState.get(store) || "";
			const stAttr = stCls ? ` storeState${stCls.charAt(0).toUpperCase() + stCls.slice(1)}` : "";
			const pc = storePriceChange.get(normalizeStoreId(store));
			const pcCls = pc ? (pc.direction === "down" ? "priceDown" : "priceUp") : "";
			const pcAttr = pcCls ? ` ${pcCls}` : "";
			const removedAttr = Boolean(r?.removed) ? " storeRemoved" : "";
			const favAttr = st !== null && FAVOURITE_STORE_IDS.has(st.id) ? " favStore" : "";
			const status = statusHtml(r);
			const anchor = `<a class="storeQuickLink${stAttr}${pcAttr}${removedAttr}${favAttr}" href="${esc(href)}" target="_blank" rel="noopener noreferrer" title="${esc(hint || "")}"><span class="sqlInfo${status ? " sqlInfoWrap" : ""}"><span class="sqlStore">${esc(store)}</span>${locHtml}${status}${pcBadgeHtml(pc)}</span><span class="sqlPrice">${esc(priceStr)}</span></a>`;
				if (canHide) {
					const sid = normalizeStoreId(r?.storeLabel || r?.store || "");
					const rawSku = String(keySkuForRow(r) || "");
					if (sid && rawSku) {
						const title = `Hide this listing at ${store} (storeId=${sid}, sku=${rawSku})`;
						return `<span class="storeQuickLinkRow">${anchor}<button type="button" class="hideListingBtn" data-storeid="${esc(sid)}" data-sku="${esc(rawSku)}" data-store-label="${esc(store)}" title="${esc(title)}" aria-label="${esc(title)}">✕</button></span>`;
					}
				}
				return anchor;
				})
				.join("")}</div>`
		: "";
	const pinnedHtml = allFeatured && pinnedContent
		? `<div class="pinnedCentered">${pinnedContent}</div>`
		: pinnedContent;

	// Stores already surfaced as featured quick-link pins above the dropdown are
	// omitted from the dropdown list (and its count) to avoid duplication.
	const liveListRows = linkRows.filter(({ r, store }) => !Boolean(r?.removed) && !seenPin.has(store));
	const removedListRows = linkRows.filter(({ r, store }) => Boolean(r?.removed) && !seenPin.has(store));

	function rowLinkHtml({ store, r }, isRemoved, hidden = false) {
		const href = String(r.url || "").trim();

		const num = rowMinPrice(r);
		const priceStr = Number.isFinite(num) ? `$${num.toFixed(2)}` : "";
		const priceHtml = priceStr ? `<span class="sqlPrice">${esc(priceStr)}</span>` : "";

		const st = storeOf(r);
		const province = st?.region ? st.region.toUpperCase() : "";
		let loc = province;
		const locHtml = loc ? `<span class="sqlLoc">${esc(loc)}</span>` : "";

		const cssClasses = [];
		if (isRemoved) cssClasses.push("storeRemoved");
		if (st !== null && FAVOURITE_STORE_IDS.has(st.id)) cssClasses.push("favStore");
		const stCls = storeState.get(store) || "";
		if (stCls) cssClasses.push("storeState" + stCls.charAt(0).toUpperCase() + stCls.slice(1));
		const pc = storePriceChange.get(normalizeStoreId(store));
		if (pc) cssClasses.push(pc.direction === "down" ? "priceDown" : "priceUp");
		const cls = cssClasses.length ? ` class="${cssClasses.join(" ")}"` : "";
		const status = statusHtml(r);
		const anchor = `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer"${cls}><span class="sqlInfo${status ? " sqlInfoWrap" : ""}"><span class="sqlStore">${esc(store)}</span>${locHtml}${status}${pcBadgeHtml(pc)}</span>${priceHtml}</a>`;
		let inner = anchor;
		if (canHide) {
			const sid = normalizeStoreId(r?.storeLabel || r?.store || "");
			const rawSku = String(keySkuForRow(r) || "");
			if (sid && rawSku) {
				const title = `Hide this listing at ${store} (storeId=${sid}, sku=${rawSku})`;
				inner = `${anchor}<button type="button" class="hideListingBtn" data-storeid="${esc(sid)}" data-sku="${esc(rawSku)}" data-store-label="${esc(store)}" title="${esc(title)}" aria-label="${esc(title)}">✕</button>`;
			}
		}
		return `<span class="storeLinkRow"${hidden ? " hidden" : ""}>${inner}</span>`;
	}

	const SHOW_MORE_STEP = 12;
	const showMoreLabel = (left) => `Show ${Math.min(SHOW_MORE_STEP, left)} more (${left} left)`;
	const myLiveRows = [];
	const otherLiveRows = [];
	for (const row of liveListRows) {
		(myStoresSet.has(normalizeStoreId(row.r?.storeLabel || row.r?.store || "")) ? myLiveRows : otherLiveRows).push(row);
	}
	const curatedRows = [];
	const curatedSet = new Set();
	const seenSpread = new Set();
	for (const row of otherLiveRows) {
		if (curatedRows.length >= SHOW_MORE_STEP) break;
		const st = storeOf(row.r);
		if (st === null) throw new Error(`item_page: no store entry for "${row.store}"`);
		const spreadKey = st.cities.length ? st.cities[0] : st.region;
		if (spreadKey === undefined) throw new Error(`item_page: store "${st.id}" has no region`);
		if (seenSpread.has(spreadKey)) continue;
		seenSpread.add(spreadKey);
		curatedRows.push(row);
		curatedSet.add(row);
	}
	for (const row of otherLiveRows) {
		if (curatedRows.length >= SHOW_MORE_STEP) break;
		if (!curatedSet.has(row)) {
			curatedRows.push(row);
			curatedSet.add(row);
		}
	}
	const orderedLiveRows = [
		...myLiveRows,
		...otherLiveRows.filter((row) => curatedSet.has(row)),
		...otherLiveRows.filter((row) => !curatedSet.has(row)),
	];
	const initialLiveCount = myLiveRows.length + curatedRows.length;

	let summaryBtnHtml = "";
	let listContentHtml = "";
	let listHtmlMobile = "";
	if (liveListRows.length > 0 || removedListRows.length > 0) {
		const liveHtml = orderedLiveRows.map((r, i) => rowLinkHtml(r, false, i >= initialLiveCount));
		const removedHtml = removedListRows.map((r) => rowLinkHtml(r, true, liveHtml.length > 0));
		let summary;
		if (removedHtml.length === 0) {
			summary = `In stock (${liveHtml.length})`;
		} else if (liveHtml.length === 0) {
			summary = `Out of stock (${removedHtml.length})`;
		} else {
			summary = `In stock (${liveHtml.length}) · Out of stock (${removedHtml.length})`;
		}
		const hiddenCount = liveHtml.length - initialLiveCount + (liveHtml.length > 0 ? removedHtml.length : 0);
		const moreBtnHtml = hiddenCount > 0
			? `<button type="button" class="btn btnSm storeLinksShowMore">${showMoreLabel(hiddenCount)}</button>`
			: "";
		const inner = liveHtml.join("") + removedHtml.join("") + moreBtnHtml;

		// Both desktop and mobile use a collapsible disclosure that starts
		// retracted. Mobile uses native <details>; desktop uses the toggle
		// button + #linksDropdown. The summary label ("In stock (N)" or the
		// two-category form) is always shown, regardless of how many categories
		// are present.
		listContentHtml = `<div class="storeLinksList">${inner}</div>`;
		listHtmlMobile = `<details class="storeLinksMore"><summary>${esc(summary)}</summary><div class="storeLinksList">${inner}</div></details>`;
		summaryBtnHtml = `<button class="storeLinksToggle" type="button">${esc(summary)} <span class="storeLinksChevron">▾</span></button>`;
	}

	if ($links) $links.innerHTML = pinnedHtml + summaryBtnHtml;
	if ($linksDropdown) $linksDropdown.innerHTML = listContentHtml;
	if ($linksMobile) $linksMobile.innerHTML = pinnedHtml + listHtmlMobile;

	const onShowMore = (ev) => {
		const btn = ev.target.closest(".storeLinksShowMore");
		if (!btn) return;
		ev.preventDefault();
		const hiddenRows = [...btn.parentElement.querySelectorAll(".storeLinkRow[hidden]")];
		for (const el of hiddenRows.slice(0, SHOW_MORE_STEP)) el.hidden = false;
		const left = hiddenRows.length - SHOW_MORE_STEP;
		if (left > 0) btn.textContent = showMoreLabel(left);
		else btn.remove();
	};
	for (const el of [$linksDropdown, $linksMobile]) {
		if (el) el.addEventListener("click", onShowMore);
	}

	// Toggle desktop dropdown
	if ($links) {
		$links.addEventListener("click", (ev) => {
			const btn = ev.target.closest(".storeLinksToggle");
			if (!btn || !$linksDropdown) return;
			ev.preventDefault();
			$linksDropdown.classList.toggle("linksDropdownOpen");
			btn.classList.toggle("storeLinksToggleOpen");
		});
	}

	if (canHide) {
		const onHideClick = async (ev) => {
			const btn = ev.target.closest(".hideListingBtn");
			if (!btn) return;
			ev.preventDefault();
			ev.stopPropagation();
			const sid = btn.getAttribute("data-storeid") || "";
			const rawSku = btn.getAttribute("data-sku") || "";
			if (!sid || !rawSku) return;
			btn.disabled = true;
			try {
				await apiWriteSkuHidden(sid, rawSku, "");
				clearHiddenSetCache();
				const h = location.hash || "";
				location.hash = "#/";
				setTimeout(() => { location.hash = h; }, 0);
			} catch (e) {
				btn.disabled = false;
				console.error("Failed to hide listing:", e);
			}
		};
		for (const el of [$links, $linksMobile, $linksDropdown]) {
			if (el) el.addEventListener("click", onHideClick);
		}
	}

	const today = dateOnly(idx.generatedAt || new Date().toISOString());

	setStatusText(isRemovedEverywhere ? "Removed everywhere — loading history…" : "Loading history…");

	const { series, labels } = await loadSkuHistory(skuGroup, today, hiddenSet, storeStatus.gaps);
	if (!$canvas.isConnected) return; // left meanwhile: building the chart would only freeze the page now on screen

	if (!labels.length || !series.length) {
		clearProgress();
		setStatusText("No historical points found.");
		return;
	}

	// Group variants by store
	const variantsByStore = new Map(); // storeLabel -> series[]
	for (const s of series) {
		const k = String(s.label || "Store");
		if (!variantsByStore.has(k)) variantsByStore.set(k, []);
		variantsByStore.get(k).push(s);
	}

	// Merge per-store (min across variants) for sorting + markers
	function mergeStorePoints(vars) {
		const points = new Map();
		const values = [];
		for (const d of labels) {
			let v = null;
			for (const s of vars) {
				const vv = s.points.has(d) ? s.points.get(d) : null;
				if (Number.isFinite(vv)) v = v === null ? vv : Math.min(v, vv);
			}
			points.set(d, v);
			if (v !== null) values.push(v);
		}
		return { points, values };
	}

	const todayKey = today;

	const storeSeries = Array.from(variantsByStore.entries()).map(([label, vars]) => {
		const merged = mergeStorePoints(vars);
		const todayVal = merged.points.has(todayKey) ? merged.points.get(todayKey) : null;
		const lastVal =
			todayVal !== null ? todayVal : lastFiniteFromEnd(labels.map((d) => merged.points.get(d)));
		return { label, vars, merged, sortVal: Number.isFinite(lastVal) ? lastVal : null };
	});

	const storeSeriesSorted = storeSeries.slice().sort((a, b) => {
		const av = a.sortVal,
			bv = b.sortVal;
		if (av === null && bv === null) return a.label.localeCompare(b.label);
		if (av === null) return 1;
		if (bv === null) return -1;
		if (av !== bv) return av - bv;
		return a.label.localeCompare(b.label);
	});

	const colorMap = buildStoreColorMap(storeSeriesSorted.map((x) => x.label));

	// --- If multiple points exist on a given date for the same store, only show the cheapest one ---
	const winnerByStoreDate = new Map(); // `${store}|${date}` -> variantKey
	for (const st of storeSeriesSorted) {
		const vars = st.vars
			.slice()
			.sort((a, b) => String(a.variantKey).localeCompare(String(b.variantKey)));
		for (const d of labels) {
			let bestKey = null;
			let bestVal = Infinity;
			for (const s of vars) {
				const v = s.points.has(d) ? s.points.get(d) : null;
				if (!Number.isFinite(v)) continue;
				if (v < bestVal) {
					bestVal = v;
					bestKey = s.variantKey;
				}
			}
			if (bestKey !== null) winnerByStoreDate.set(`${st.label}|${d}`, bestKey);
		}
	}
	const winKeyFor = (store, date) => winnerByStoreDate.get(`${store}|${date}`) ?? null;

	// Build datasets: multiple lines per store, same label, same color, same stroke
	const datasets = [];
	const suppressDots = winnerByStoreDate.size > 50;
	for (const st of storeSeriesSorted) {
		const base = storeColor(st.label, colorMap);
		const stroke = lighten(base, 0.25);

		// stable ordering within store so colors don't flicker
		const vars = st.vars
			.slice()
			.sort((a, b) => String(a.variantKey).localeCompare(String(b.variantKey)));

		for (const s of vars) {
			const data = labels.map((d) => (s.points.has(d) ? s.points.get(d) : null));

			// Mark days inside a transient flip-flop excursion (see flip_flop.js).
			// For OOS flaps the excursion days are null — hold-fill them at the
			// pre-excursion price so the dashed line bridges the gap rather than
			// breaking, signalling "out briefly then back" instead of vanishing.
			const flapSet = new Set();
			if (s.flapSpans && s.flapSpans.length) {
				for (let di = 0; di < labels.length; di++) {
					const dayMs = Date.parse(labels[di] + "T12:00:00Z");
					let inFlap = false;
					for (const sp of s.flapSpans) {
						if (dayMs >= sp.startMs && dayMs < sp.endMs) {
							inFlap = true;
							break;
						}
					}
					if (!inFlap) continue;
					flapSet.add(di);
					if (data[di] === null) {
						for (let k = di - 1; k >= 0; k--) {
							if (Number.isFinite(data[k])) {
								data[di] = data[k];
								break;
							}
						}
					}
				}
			}

			// Days on which the store could not be read: the line is its last known price, so it is dashed too.
			const unreadSet = new Set();
			if (s.unread !== null) {
				for (let di = 0; di < labels.length; di++) if (s.unread.has(labels[di])) unreadSet.add(di);
			}
			const dashed = new Set([...flapSet, ...unreadSet]);

			// A listing that only ever existed for a day or two — brand new, or it
			// sold out almost immediately — draws as a near-zero-length line. With
			// dots reserved for the winning variant it can render as nothing at all,
			// so the store looks absent from its own chart. Mark it and always dot it.
			// labels[] is one entry per DAY, so an index delta is a day delta.
			let firstIdx = -1;
			let lastIdx = -1;
			for (let i = 0; i < data.length; i++) {
				if (!Number.isFinite(data[i])) continue;
				if (firstIdx < 0) firstIdx = i;
				lastIdx = i;
			}
			const isSparse = firstIdx >= 0 && lastIdx - firstIdx <= SPARSE_SERIES_MAX_DAYS;
			const noDots = suppressDots && !isSparse;

			datasets.push({
				label: st.label, // IMPORTANT: no SKU in label
				variantKey: s.variantKey,
				data,
				_sparse: isSparse,
				_dashedSet: dashed.size ? dashed : null,
				_unreadSet: unreadSet,
				spanGaps: false,
				tension: 0.15,
				backgroundColor: base,
				borderColor: stroke,
				pointBackgroundColor: base,
				pointBorderColor: stroke,
				borderWidth: datasetStrokeWidth(base),
				// Dash any segment touching an unread day or a flap excursion (descent/ascent
				// + the excursion itself), matching the dashed "above chart" treatment.
				...(dashed.size
					? {
							segment: {
								borderDash: (ctx) =>
									dashed.has(ctx.p0DataIndex) || dashed.has(ctx.p1DataIndex) ? [5, 4] : undefined,
							},
						}
					: {}),
				// A constant (not a callback) lets Chart.js share one options object across
				// every point instead of resolving each point on every animation frame.
				pointRadius: noDots ? 0 : (ctx) => {
					if (outlierStores?.has(String(ctx.dataset.label))) return 0;
					if (ctx.dataset._dashedSet?.has(ctx.dataIndex)) return 0;
					const v = ctx.parsed?.y;
					if (!Number.isFinite(v)) return 0;
					// Too short to read as a line — the dot IS the series. Beats
					// suppressDots: hiding it would render the store invisible.
					if (ctx.dataset._sparse) return 4;
					if (suppressDots) return 0;
					const d = labels[ctx.dataIndex];
					return ctx.dataset.variantKey === winKeyFor(ctx.dataset.label, d) ? 3 : 0;
				},
				pointHoverRadius: noDots ? 0 : (ctx) => {
					if (outlierStores?.has(String(ctx.dataset.label))) return 0;
					if (ctx.dataset._dashedSet?.has(ctx.dataIndex)) return 0;
					const v = ctx.parsed?.y;
					if (!Number.isFinite(v)) return 0;
					if (ctx.dataset._sparse) return 6;
					if (suppressDots) return 0;
					const d = labels[ctx.dataIndex];
					return ctx.dataset.variantKey === winKeyFor(ctx.dataset.label, d) ? 5 : 0;
				},
			});
		}
	}

	// With many stores, one or two pricing way above the rest stretch the y-axis
	// and squash all the detail. Detect those and cap the axis; the min is never
	// capped so low prices always render as usual.
	const outlierInfo = computeHighOutlierCap(
		storeSeriesSorted.map((st) => ({
			label: st.label,
			rep: weightedMeanByDuration(st.merged.points, labels),
			values: st.merged.values,
		})),
	);
	const outlierCap = outlierInfo ? outlierInfo.cap : null;
	const outlierStores = outlierInfo ? outlierInfo.outliers : null;

	// A store drawn "above the chart" is left out of every province median (these markers and
	// Summary mode's lines): one premium shop shouldn't drag a province's normal price up.
	const inScaleStores = storeSeriesSorted.filter((st) => !outlierStores?.has(st.label));

	// --- Compute marker values (use merged per-store series) ---
	const storeMeans = inScaleStores
		.map((st) => ({ label: st.label, mean: weightedMeanByDuration(st.merged.points, labels) }))
		.filter((x) => Number.isFinite(x.mean));

	const bcMeans = storeMeans.filter((x) => isBcStoreLabel(x.label));
	const abMeans = storeMeans.filter((x) => !isBcStoreLabel(x.label));

	const markers = [];
	const isMobile = window.innerWidth <= 640;

	if (bcMeans.length >= 3) {
		const y = medianFinite(bcMeans.map((x) => x.mean));
		if (Number.isFinite(y)) markers.push({ y: Math.round(y), text: "BC" });
	}

	if (abMeans.length >= 3) {
		const y = medianFinite(abMeans.map((x) => x.mean));
		if (Number.isFinite(y)) markers.push({ y: Math.round(y), text: isMobile ? "AB" : "Alberta" });
	}

	// Collect all finite values across ALL lines for y-scale + uniqueness check
	const allVals = [];
	for (const ds of datasets) {
		for (const v of ds.data) if (Number.isFinite(v)) allVals.push(v);
	}

	// Mobile trades some headroom for plot area, but not all of it — at 0.01 the
	// extreme series sat flush against the frame and read as clipped.
	const ySug = computeSuggestedY(allVals, undefined, outlierCap, isMobile ? 0.05 : undefined);
	const ySugFinal = computeSuggestedY(allVals, undefined, outlierCap, isMobile ? 0.01 : undefined);

	// Rather than let outlier lines clip away (the data point vanishes), clamp them
	// into a reserved band at the top so they "sit at the top". The true price is
	// kept on each dataset (_rawData) for the tooltip, and the line is dashed to
	// signal it is out of scale. yHardMax is a HARD axis max (suggestedMax is only a
	// hint Chart.js would expand past).
	let yHardMax;
	if (Number.isFinite(outlierCap) && outlierStores) {
		const lo = ySug.suggestedMin ?? 0;
		const range = Math.max(1, outlierCap - lo);
		const clampY = outlierCap + range * 0.12;
		yHardMax = outlierCap + range * 0.18;

		for (const ds of datasets) {
			if (!outlierStores.has(String(ds.label))) continue;
			ds._rawData = ds.data.slice();
			ds.data = ds.data.map((v) => (Number.isFinite(v) && v > clampY ? clampY : v));
			ds.borderDash = [5, 4];
		}
	}

	const MIN_STEP = 10; // never denser than $10
	const MAX_TICKS = 12; // cap tick count when span is huge

	const span = (ySug.suggestedMax ?? 0) - (ySug.suggestedMin ?? 0);
	const step = niceStepAtLeast(MIN_STEP, span, MAX_TICKS);

	// Target price: pick 3 lowest per-store mins (distinct stores), then average (>=3 stores)
	// Only show if there are at least 6 total unique price points (finite) across the chart.
	const uniquePricePoints = new Set(
		allVals.filter((v) => Number.isFinite(v)).map((v) => Math.round(v * 100)),
	);
	const hasEnoughUniquePoints = uniquePricePoints.size >= 6;

	const storeMins = storeSeriesSorted
		.map((st) => ({ label: st.label, min: minFinite(st.merged.values) }))
		.filter((x) => Number.isFinite(x.min))
		.sort((a, b) => a.min - b.min);

	if (hasEnoughUniquePoints && storeMins.length >= 3) {
		const t = (storeMins[0].min + storeMins[1].min + storeMins[2].min) / 3;
		if (Number.isFinite(t)) markers.push({ y: Math.round(t), text: "Target" });
	}

	// ---- Chart mode: per-store lines vs Summary (province medians + bands + moving Target) ----
	const storesEver = storeSeriesSorted.length;
	const rarity = await rarityPromise;
	if (!$canvas.isConnected) return;
	const rarityEntry = rarity.byCanon[sku];
	const tier = rarityEntry ? tierFor(rarityEntry.r, rarity.thresholds) : null;

	// A rare bottle's story is which store had it when, so it gets the store view while the lines can still be told apart.
	let summaryBlockedReason = null;
	if (tier === "rare" && storesEver < 8) summaryBlockedReason = "Rare bottle: every store is shown";
	else if (storesEver < 3) summaryBlockedReason = "Summary needs 3 or more stores";

	const summary = summaryBlockedReason === null ? computeSummarySeries(inScaleStores, labels) : null;
	if (summary !== null && !summary.bc.median.some(Number.isFinite) && !summary.ab.median.some(Number.isFinite)) {
		summaryBlockedReason = "Not enough stores in one province to summarise";
	}

	function buildSummaryView() {
		const css = getComputedStyle(document.documentElement);
		const token = (name) => {
			const v = css.getPropertyValue(name).trim();
			if (!v) throw new Error(`item chart: CSS token ${name} is not defined`);
			return v;
		};
		const bandAlpha = Number(token("--chart-band-alpha"));
		const withAlpha = (hex) => {
			const m = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
			if (!m) throw new Error(`item chart: expected #rrggbb, got "${hex}"`);
			return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${bandAlpha})`;
		};

		// Monotone keeps the curve from overshooting past a real price between two days.
		const line = (label, data, color, extra) => ({
			label,
			data,
			borderColor: color,
			backgroundColor: color,
			borderWidth: 2.5,
			pointRadius: 0,
			pointHoverRadius: 4,
			spanGaps: false,
			cubicInterpolationMode: "monotone",
			fill: false,
			...extra,
		});
		// Same label + colour as its median, so the legend groups them into one toggle.
		const band = (label, data, color, fill) => ({
			label,
			data,
			_band: true,
			borderColor: color,
			borderWidth: 0,
			pointRadius: 0,
			pointHoverRadius: 0,
			backgroundColor: withAlpha(color),
			spanGaps: false,
			cubicInterpolationMode: "monotone",
			fill,
		});

		const bands = [];
		const lines = [];
		const regions = [
			{ name: "BC", data: summary.bc, color: token("--chart-bc") },
			{ name: "Alberta", data: summary.ab, color: token("--chart-ab") },
		];
		// Width = how many stores in the province carry it: 1px at one store rising linearly to
		// 4px at 10. An absolute count, not a share of tracked stores, so adding stores to the
		// tracker never thins existing lines.
		const widthForStores = (n) => 1 + (3 * (Math.min(n, 10) - 1)) / 9;
		for (const r of regions) {
			if (!r.data.median.some(Number.isFinite)) continue;
			const storeCounts = r.data.stores;
			bands.push(band(r.name, r.data.lo, r.color, false), band(r.name, r.data.hi, r.color, "-1"));
			lines.push(
				line(r.name, r.data.median, r.color, {
					borderWidth: widthForStores(lastFiniteFromEnd(storeCounts)),
					segment: { borderWidth: (seg) => widthForStores(storeCounts[seg.p1DataIndex] ?? storeCounts[seg.p0DataIndex]) },
				}),
			);
		}
		if (summary.target.some(Number.isFinite)) {
			const color = token("--chart-target");
			lines.push(line("Target", summary.target, color));
		}

		const vals = [];
		for (const ds of [...bands, ...lines]) for (const v of ds.data) if (Number.isFinite(v)) vals.push(v);
		const sug = computeSuggestedY(vals, undefined, undefined, isMobile ? 0.05 : undefined);
		const fin = computeSuggestedY(vals, undefined, undefined, isMobile ? 0.01 : undefined);
		return {
			// Bands first so the lines draw over them; "-1" fills p75 down to its p25.
			datasets: [...bands, ...lines],
			markers: [],
			legendTitle: "Lines",
			ySug: sug,
			yMin: Number.isFinite(fin.suggestedMin) ? Math.max(0, fin.suggestedMin) : undefined,
			yMax: fin.suggestedMax,
			step: niceStepAtLeast(MIN_STEP, (sug.suggestedMax ?? 0) - (sug.suggestedMin ?? 0), MAX_TICKS),
			interactionMode: "nearestLine",
			tooltip: {
				callbacks: {
					label: (tctx) => `${tctx.dataset.label}: $${tctx.parsed.y.toFixed(2)}`,
				},
			},
		};
	}

	const defaultsToSummary =
		summaryBlockedReason === null && (storesEver >= 10 || (tier === "staple" && storesEver >= 8));

	const storesView = {
		datasets,
		// Where Summary is the default, it carries the market context (province medians, Target),
		// so the Stores view stays just the stores.
		markers: defaultsToSummary ? [] : markers,
		legendTitle: "Stores",
		ySug,
		yMin: Number.isFinite(ySugFinal.suggestedMin) ? Math.max(0, ySugFinal.suggestedMin) : undefined,
		yMax: Number.isFinite(yHardMax) ? yHardMax : ySugFinal.suggestedMax,
		step,
		interactionMode: "nearest",
		tooltip: {
			filter: (tctx) => {
				const store = String(tctx.dataset?.label || "");
				const date = String(tctx.label || "");
				return tctx.dataset?.variantKey === winKeyFor(store, date);
			},
			callbacks: {
				label: (ctx) => {
					const ds = ctx.dataset;
					const raw = ds._rawData ? ds._rawData[ctx.dataIndex] : ctx.parsed?.y;
					const v = Number.isFinite(raw) ? raw : ctx.parsed?.y;
					if (!Number.isFinite(v)) return `${ds.label}: (no data)`;
					const suffix = (ds._rawData ? "  ↑ above chart" : "") + (ds._unreadSet.has(ctx.dataIndex) ? "  (not checked that day)" : "");
					return `${ds.label}: $${v.toFixed(2)}${suffix}`;
				},
			},
		},
	};
	let summaryView = null;

	function renderChart(mode) {
		if (mode === "summary" && summaryView === null) summaryView = buildSummaryView();
		const view = mode === "summary" ? summaryView : storesView;
		const markerOpts = {
			markers: view.markers,
			color: "#7f8da3",
			alpha: 0.38,
			lineWidth: 1.25,
			labelColor: "#556274",
			axisInset: 2,
		};

		// Like "nearest", but never a band edge: plain "nearest" would often land on an
		// invisible band dataset and show an empty tooltip.
		Chart.Interaction.modes.nearestLine = (chart, e, options, useFinalPosition) => {
			const atDay = Chart.Interaction.modes.index(chart, e, { ...options, intersect: false }, useFinalPosition);
			let best = null;
			for (const item of atDay) {
				if (chart.data.datasets[item.datasetIndex]._band) continue;
				if (best === null || Math.abs(item.element.y - e.y) < Math.abs(best.element.y - e.y)) best = item;
			}
			return best === null ? [] : [best];
		};

		destroyChart();
		const ctx = $canvas.getContext("2d");
		CHART = new Chart(ctx, {
			type: "line",
			data: { labels, datasets: view.datasets },
			plugins: [StaticMarkerLinesPlugin],
			options: {
				responsive: true,
				maintainAspectRatio: false,
				// The entrance animation re-resolves every point of every dataset per frame,
				// and would replay on each mode switch.
				animation: false,
				interaction: { mode: view.interactionMode, intersect: false },

				// v2 fallback (plugin reads this)
				staticMarkerLines: markerOpts,

				plugins: {
					// v3+ (plugin reads this too)
					staticMarkerLines: markerOpts,

					// On-canvas legend is replaced by a collapsible HTML panel below the
					// chart (#chartLegend) — see buildChartLegend() — so a 20-30 store
					// legend doesn't eat the plot height on mobile.
					legend: { display: false },

					tooltip: view.tooltip,
				},
				scales: {
					x: {
						...monthYearXAxis(),
						grid: { display: false },
					},
					y: {
						...view.ySug,
						// Set up front rather than via a second update() after construction, which
						// re-resolved every point of every dataset before the first frame.
						min: view.yMin,
						max: view.yMax,
						ticks: {
							stepSize: view.step,
							maxTicksLimit: MAX_TICKS,
							padding: 10,
							// Ticks that would touch a marker label are blanked by StaticMarkerLinesPlugin.
							callback: (v) => `$${Number(v).toFixed(0)}`,
						},
					},
				},
			},
		});

		buildChartLegend(CHART, view.legendTitle);

		for (const btn of $chartMode.querySelectorAll(".chartModeBtn")) {
			btn.setAttribute("aria-pressed", btn.dataset.mode === mode ? "true" : "false");
		}
	}

	let chartMode = defaultsToSummary ? "summary" : "stores";
	if (summaryBlockedReason === null) {
		for (const btn of $chartMode.querySelectorAll(".chartModeBtn")) btn.disabled = false;
		$chartMode.addEventListener("click", (ev) => {
			const btn = ev.target.closest(".chartModeBtn");
			if (!btn || btn.dataset.mode === chartMode) return;
			chartMode = btn.dataset.mode;
			renderChart(chartMode);
		});
	} else {
		$chartMode.title = summaryBlockedReason;
		$chartMode.classList.add("chartModeLocked");
	}
	renderChart(chartMode);

	clearProgress();
	// The chart is the confirmation; only the loading and failure states carry text.
	setStatusText("");
}
