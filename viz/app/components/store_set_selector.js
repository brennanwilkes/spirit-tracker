// viz/app/components/store_set_selector.js
// Shared "store set" selector: preset chips (All / regions / cities / My Stores)
// plus an ad-hoc multi-select of individual stores. Mirrors the spirit-filter
// dropdown pattern. Used by the search page and the store page.

import { esc } from "../dom.js";
import { STORES, storesByRegion, FAVOURITE_STORE_IDS } from "../stores.js";
import { loadStoreStatus, storeMark } from "../store_status.js";
import {
	builtInPresets,
	storeSearchKey,
	storeMatchesQuery,
	resolveStoreSet,
	serializeStoreSet,
	storeSetLabel,
	sameStoreSet,
} from "../store_set.js";

const REGION_ORDER = [
	{ region: "bc", label: "BC" },
	{ region: "ab", label: "Alberta" },
];

// Single shared outside-click handler closes any open panel — so any number of
// selectors (e.g. one per email-alert rule) coexist without each leaking a
// document listener across re-renders.
let _docListenerAdded = false;
function ensureDocListener() {
	if (_docListenerAdded) return;
	_docListenerAdded = true;
	document.addEventListener("click", (e) => {
		for (const panel of document.querySelectorAll(".storeSetPanel:not([hidden])")) {
			const root = panel.closest(".storeSet");
			if (root && !root.contains(e.target)) {
				panel.hidden = true;
				const trig = root.querySelector(".storeSetTrigger");
				if (trig) {
					trig.classList.remove("is-open");
					trig.setAttribute("aria-expanded", "false");
				}
			}
		}
	});
}

export function storeSetSelectorHtml() {
	const groups = REGION_ORDER.map(({ region, label }) => {
		const rows = storesByRegion(region)
			.map(
				(s) => `
				<label class="storeSetOption${FAVOURITE_STORE_IDS.has(s.id) ? " favStore" : ""}" data-search="${esc(storeSearchKey(s))}">
					<input type="checkbox" value="${esc(s.id)}">
					<span class="storeSetCheck"></span>
					<span class="storeSetOptionLabel">${esc(s.label)}</span>
				</label>`,
			)
			.join("");
		return `
			<div class="storeSetGroup">
				<div class="storeSetGroupLabel">${esc(label)}</div>
				${rows}
			</div>`;
	}).join("");

	// Class-based (no ids) so multiple selectors can coexist on one page
	// (e.g. one per email-alert rule). Callers locate the root via `.storeSet`.
	return `
		<div class="storeSet">
			<button class="selectSmall storeSetTrigger"
			        type="button" aria-haspopup="dialog" aria-expanded="false">
				<i class="fa-solid fa-store" aria-hidden="true"></i>
				<span class="storeSetLabel">All stores</span>
			</button>
			<div class="storeSetPanel" hidden role="dialog" aria-label="Filter by store">
				<div class="storeSetPresets"></div>
				<input class="storeSetSearch" type="search" placeholder="Search stores or cities" aria-label="Search stores" autocomplete="off">
				<div class="storeSetListWrap">${groups}</div>
				<div class="storeSetActions">
					<span class="small storeSetCount"></span>
					<button class="btn btnSm storeSetClear" type="button">All stores</button>
				</div>
			</div>
		</div>`;
}

/**
 * Wire up the selector.
 *
 * @param {object}   params
 * @param {Element}  params.$container   - root .storeSet element
 * @param {object}   params.spec         - initial store-set spec (mutated? no — tracked internally)
 * @param {string[]} [params.myStores]   - signed-in user's saved store ids (enables "My Stores")
 * @param {boolean}  [params.authed]     - whether a user is signed in
 * @param {Function} params.onChange     - called with the new spec after any change
 * @returns {{ getSpec, setSpec }}
 */
export function installStoreSetSelector({ $container, spec, myStores = null, authed = false, onChange }) {
	let current = spec || { kind: "all" };

	const $trigger = $container.querySelector(".storeSetTrigger");
	const $label = $container.querySelector(".storeSetLabel");
	const $panel = $container.querySelector(".storeSetPanel");
	const $presets = $container.querySelector(".storeSetPresets");
	const $clear = $container.querySelector(".storeSetClear");
	const $count = $container.querySelector(".storeSetCount");
	const checkboxes = [...$panel.querySelectorAll('input[type="checkbox"]')];

	loadStoreStatus().then((status) => {
		for (const cb of checkboxes) {
			cb.closest(".storeSetOption").insertAdjacentHTML("beforeend", storeMark(status, cb.value));
		}
	});

	// Build preset chips. "My Stores" is a live reference editable in Settings, so
	// it's offered to any signed-in user even before they've defined the set
	// (selecting it then filters by whatever the set currently is).
	const presets = builtInPresets();
	if (authed) {
		presets.push({ spec: { kind: "mine" }, label: "My Stores" });
	}
	$presets.innerHTML = presets
		.map(
			(p, i) =>
				`<button class="pillBtn storeSetPreset" type="button" data-preset="${i}">${esc(p.label)}</button>`,
		)
		.join("");
	const presetBtns = [...$presets.querySelectorAll(".storeSetPreset")];

	function resolvedIds() {
		return resolveStoreSet(current, { myStores });
	}

	function syncUI() {
		const ids = resolvedIds(); // Set | null (null = all)

		// "My Stores" shows its live count so a staged edit to the set is visible
		// on the trigger (e.g. an email rule reading the in-progress set).
		$label.textContent = current.kind === "mine" ? `My Stores (${ids ? ids.size : 0})` : storeSetLabel(current);
		$trigger.classList.toggle("is-active", current.kind !== "all");

		for (const cb of checkboxes) {
			cb.checked = ids ? ids.has(cb.value) : false;
		}

		for (let i = 0; i < presetBtns.length; i++) {
			presetBtns[i].classList.toggle("isOn", sameStoreSet(current, presets[i].spec));
		}

		const n = ids ? ids.size : STORES.length;
		$count.textContent = current.kind === "all" ? `${STORES.length} stores` : `${n} selected`;
	}

	function commit(next) {
		current = next;
		syncUI();
		onChange?.(current);
	}

	function specFromCheckboxes() {
		const ids = checkboxes.filter((cb) => cb.checked).map((cb) => cb.value);
		if (!ids.length) return { kind: "all" };
		// Match a preset for a nicer label when the checked set equals one exactly.
		for (const p of presets) {
			const r = resolveStoreSet(p.spec, { myStores });
			if (r && r.size === ids.length && ids.every((id) => r.has(id))) return p.spec;
		}
		return { kind: "stores", ids };
	}

	function close() {
		$panel.hidden = true;
		$trigger.classList.remove("is-open");
		$trigger.setAttribute("aria-expanded", "false");
	}

	$trigger.addEventListener("click", (e) => {
		e.stopPropagation();
		const opening = $panel.hidden;
		$panel.hidden = !opening;
		$trigger.classList.toggle("is-open", opening);
		$trigger.setAttribute("aria-expanded", String(opening));
	});

	ensureDocListener();

	$panel.addEventListener("keydown", (e) => {
		if (e.key === "Escape") {
			close();
			$trigger.focus();
		}
	});

	$presets.addEventListener("click", (e) => {
		const btn = e.target.closest(".storeSetPreset");
		if (!btn) return;
		const i = Number(btn.getAttribute("data-preset"));
		if (!Number.isInteger(i) || !presets[i]) return;
		commit(presets[i].spec);
	});

	$panel.addEventListener("change", (e) => {
		if (e.target?.type !== "checkbox") return;
		commit(specFromCheckboxes());
	});

	const $search = $panel.querySelector(".storeSetSearch");
	const $groups = [...$panel.querySelectorAll(".storeSetGroup")];
	$search.addEventListener("input", () => {
		const q = $search.value.trim().toLowerCase();
		for (const g of $groups) {
			let any = false;
			for (const label of g.querySelectorAll(".storeSetOption")) {
				const show = storeMatchesQuery(label.dataset.search, q);
				label.hidden = !show;
				any = any || show;
			}
			g.hidden = !any;
		}
	});

	$clear.addEventListener("click", () => commit({ kind: "all" }));

	syncUI();

	return {
		getSpec: () => current,
		setSpec: (next) => commit(next || { kind: "all" }),
	};
}
