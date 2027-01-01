// viz/app/stores_page.js
import { esc } from "./dom.js";
import { storesByRegion, storeById, FAVOURITE_STORE_IDS, CITIES, cityLabel } from "./stores.js";
import { storeSearchKey, storeMatchesQuery } from "./store_set.js";
import { loadStoreStatus, storeMark } from "./store_status.js";
import { goBack, peekBack, openOrNavigateTo } from "./nav.js";

const REGIONS = [
	{ region: "bc", label: "BC" },
	{ region: "ab", label: "Alberta" },
];

function groupByCity(stores) {
	const byCity = new Map();
	for (const s of stores) {
		const key = s.cities.length ? s.cities[0] : "";
		if (!byCity.has(key)) byCity.set(key, []);
		byCity.get(key).push(s);
	}
	const order = CITIES.map((c) => c.id).filter((id) => byCity.has(id));
	order.sort((a, b) => byCity.get(b).length - byCity.get(a).length);
	if (byCity.has("")) order.push("");
	return order.map((id) => ({ title: id ? cityLabel(id) : "Other", stores: byCity.get(id) }));
}

function renderRegion({ region, label }) {
	const groups = groupByCity(storesByRegion(region))
		.map(
			(g) => `
				<div class="storesGroup">
					<div class="storesGroupTitle">${esc(g.title)} <span class="storesGroupCount">${g.stores.length}</span></div>
					<div class="list">${g.stores.map(renderStoreRow).join("")}</div>
				</div>`,
		)
		.join("");
	return `
		<div class="storesRegion">
			<div class="storesColTitle"><span class="badge">${esc(label)}</span></div>
			${groups}
		</div>`;
}

function renderFavourites() {
	const stores = [...FAVOURITE_STORE_IDS].map((id) => {
		const s = storeById(id);
		if (s === null) throw new Error(`FAVOURITE_STORE_IDS names unknown store ${id}`);
		return s;
	});
	return `
		<div class="storesGroup storesFavs">
			<div class="storesGroupTitle">Recommended</div>
			<div class="list">${stores.map(renderStoreRow).join("")}</div>
		</div>`;
}

/* CSS is in app/stores_page/stores_page.css, loaded via index.html */

/* ===============================
   Rendering
================================= */

function goToStore(e, label) {
	openOrNavigateTo(e, `#/store/${encodeURIComponent(label)}`);
}

function renderStoreRow(store) {
	const src = store.logo || "";

	const logoHtml = src
		? `
			<img loading="lazy" decoding="async"
				src="${esc(src)}" 
				alt=""
				onerror="this.style.display='none'; this.parentElement.querySelector('.logoPlaceholder').style.display='block';"
			/>
			<div class="logoPlaceholder" style="display:none;"></div>
		  `
		: `<div class="logoPlaceholder"></div>`;

	return `
		<div class="row${FAVOURITE_STORE_IDS.has(store.id) ? " favStore" : ""}" role="button" tabindex="0" data-id="${esc(store.id)}" data-label="${esc(store.label)}" data-search="${esc(storeSearchKey(store))}">
		  <div class="rowLeft">
		    <div class="logoBox">
		      ${logoHtml}
		    </div>
		    <div class="name">${esc(store.label)}</div>
		  </div>
		  <span class="openPill">Open →</span>
		</div>
	`;
}

export function renderStores($app) {
	$app.innerHTML = `
		<div class="container storesPage">
			<div class="topbar tabDup">
				<a id="back" class="btn" href="${peekBack()}"><span class="backArrow">← </span>Back</a>
				<div class="h1" style="margin:0;">Stores</div>
			</div>

			<input id="storesSearch" class="storesSearch" type="search" placeholder="Search stores or cities" aria-label="Search stores" autocomplete="off">

			<div class="card">
				${renderFavourites()}
				<div class="storesGrid">
					${REGIONS.map(renderRegion).join("")}
				</div>
				<div class="storesEmpty small" hidden>No stores match.</div>
			</div>
		</div>
	`;

	document.getElementById("back").addEventListener("click", (e) => {
		if (e.ctrlKey || e.metaKey || e.shiftKey) return;
		e.preventDefault();
		goBack();
	});

	const $search = document.getElementById("storesSearch");
	const $empty = $app.querySelector(".storesEmpty");
	$search.addEventListener("input", () => {
		const $favs = $app.querySelector(".storesFavs");
		let anyFav = false;
		for (const row of $favs.querySelectorAll(".row")) {
			const show = storeMatchesQuery(row.dataset.search, $search.value);
			row.hidden = !show;
			anyFav = anyFav || show;
		}
		$favs.hidden = !anyFav;
		let anyRegion = false;
		for (const region of $app.querySelectorAll(".storesRegion")) {
			let anyGroup = false;
			for (const group of region.querySelectorAll(".storesGroup")) {
				let shown = 0;
				for (const row of group.querySelectorAll(".row")) {
					const show = storeMatchesQuery(row.dataset.search, $search.value);
					row.hidden = !show;
					if (show) shown++;
				}
				group.querySelector(".storesGroupCount").textContent = String(shown);
				group.hidden = shown === 0;
				anyGroup = anyGroup || shown > 0;
			}
			region.hidden = !anyGroup;
			anyRegion = anyRegion || anyGroup;
		}
		$empty.hidden = anyRegion;
	});

	// on the page, not on #app, which outlives it: each visit would add another listener
	const $page = $app.querySelector(".storesPage");
	loadStoreStatus().then((status) => {
		for (const row of $page.querySelectorAll(".row")) {
			row.querySelector(".name").insertAdjacentHTML("afterend", storeMark(status, row.dataset.id));
		}
	});
	$page.addEventListener("click", (e) => {
		const row = e.target.closest(".row");
		if (!row) return;
		const label = row.getAttribute("data-label");
		if (!label) return;
		goToStore(e, label);
	});

	$page.addEventListener("keydown", (e) => {
		const row = e.target.closest(".row");
		if (!row) return;
		if (e.key === "Enter" || e.key === " ") {
			e.preventDefault();
			const label = row.getAttribute("data-label");
			if (!label) return;
			goToStore(e, label);
		}
	});
}
