// viz/app/store_set.js
//
// Shared "store set" model: a selection of stores that any list surface
// (search page, store page) can filter by. One spec, several shapes, and a
// compact URL-encodable form so a filtered view is shareable/bookmarkable.
//
// A spec is one of:
//   { kind: "all" }                                  — no filter
//   { kind: "region", region: "bc" | "ab" }          — built-in region preset
//   { kind: "city",   city: "<cityId>" }             — built-in metro preset
//   { kind: "stores", ids: ["bsw", "kwm", ...] }     — ad-hoc multi-select
//   { kind: "mine" }                                 — the signed-in user's saved set
//
// `resolveStoreSet` returns a Set<storeId> to filter by, or `null` meaning
// "no filter" (all stores). Consumers should treat `null` as a pass-through.

import { STORES, storesByRegion, storesByCity, allCities, storeById, cityLabel } from "./stores.js";

export const ALL_STORE_SET = { kind: "all" };

const REGION_LABELS = { bc: "British Columbia", ab: "Alberta" };

export function resolveStoreSet(spec, { myStores = null } = {}) {
	if (!spec || spec.kind === "all") return null;
	if (spec.kind === "region") return new Set(storesByRegion(spec.region).map((s) => s.id));
	if (spec.kind === "city") return new Set(storesByCity(spec.city).map((s) => s.id));
	if (spec.kind === "stores") return new Set((spec.ids || []).filter((id) => storeById(id)));
	if (spec.kind === "mine") {
		const ids = Array.isArray(myStores) ? myStores.filter((id) => storeById(id)) : [];
		return new Set(ids);
	}
	return null;
}

export function serializeStoreSet(spec) {
	if (!spec || spec.kind === "all") return "";
	if (spec.kind === "region") return `region:${spec.region}`;
	if (spec.kind === "city") return `city:${spec.city}`;
	if (spec.kind === "mine") return "mine";
	if (spec.kind === "stores") return `stores:${(spec.ids || []).join(",")}`;
	return "";
}

export function parseStoreSet(str) {
	const s = String(str || "").trim();
	if (!s) return { kind: "all" };
	if (s === "mine") return { kind: "mine" };

	const idx = s.indexOf(":");
	const k = idx === -1 ? s : s.slice(0, idx);
	const v = idx === -1 ? "" : s.slice(idx + 1);

	if (k === "region" && (v === "bc" || v === "ab")) return { kind: "region", region: v };
	if (k === "city" && v) return { kind: "city", city: v };
	if (k === "stores" && v) {
		const ids = v.split(",").map((x) => x.trim()).filter(Boolean);
		if (ids.length) return { kind: "stores", ids };
	}
	return { kind: "all" };
}

export function storeSetLabel(spec) {
	if (!spec || spec.kind === "all") return "All stores";
	if (spec.kind === "region") return REGION_LABELS[spec.region] || spec.region;
	if (spec.kind === "city") return cityLabel(spec.city);
	if (spec.kind === "mine") return "My Stores";
	if (spec.kind === "stores") {
		const ids = (spec.ids || []).filter((id) => storeById(id));
		if (!ids.length) return "All stores";
		if (ids.length === 1) return storeById(ids[0]).label;
		if (ids.length === 2) return ids.map((id) => storeById(id).label).join(" + ");
		return `${ids.length} stores`;
	}
	return "All stores";
}

// Built-in presets, in display order. `mine` is appended by the UI only when a
// user is signed in (it needs profile data the model layer doesn't have).
export function builtInPresets() {
	const presets = [
		{ spec: { kind: "all" }, label: "All" },
		{ spec: { kind: "region", region: "bc" }, label: "BC" },
		{ spec: { kind: "region", region: "ab" }, label: "Alberta" },
	];
	for (const c of allCities()) {
		presets.push({ spec: { kind: "city", city: c.id }, label: c.label });
	}
	return presets;
}

// True when two specs select the same thing (used to highlight the active preset).
export function sameStoreSet(a, b) {
	return serializeStoreSet(a) === serializeStoreSet(b);
}

const squash = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "");

// Words + punctuation-free forms ("co-op" → "coop") + the label's initials ("Kensington Wine Market" → "kwm").
export function storeSearchKey(store) {
	const words = [store.label, ...store.cities.map(cityLabel), store.id, ...(store.aliases || [])];
	const initials = store.label
		.split(/[\s&-]+/)
		.filter((w) => /^[a-z0-9]/i.test(w))
		.map((w) => w[0])
		.join("");
	return [...words.map(squash), ...words.join(" ").toLowerCase().split(/[^a-z0-9]+/), squash(initials)]
		.filter(Boolean)
		.join(" ");
}

function withinOneEdit(a, b) {
	if (Math.abs(a.length - b.length) > 1) return false;
	if (a.length === b.length) {
		const diff = [...a].flatMap((c, k) => (c === b[k] ? [] : [k]));
		if (diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]]) return true;
	}
	let i = 0;
	let j = 0;
	let edits = 0;
	while (i < a.length && j < b.length) {
		if (a[i] === b[j]) {
			i++;
			j++;
			continue;
		}
		if (++edits > 1) return false;
		if (a.length > b.length) i++;
		else if (b.length > a.length) j++;
		else {
			i++;
			j++;
		}
	}
	return edits + (a.length - i) + (b.length - j) <= 1;
}

// Every query word must appear in the key; words of 5+ letters may be one typo off a key word's prefix.
export function storeMatchesQuery(key, query) {
	const tokens = String(query || "")
		.toLowerCase()
		.split(/\s+/)
		.map(squash)
		.filter(Boolean);
	if (!tokens.length) return true;
	const words = key.split(" ");
	return tokens.every(
		(t) => key.includes(t) || (t.length >= 5 && words.some((w) => withinOneEdit(t, w.slice(0, t.length)) || withinOneEdit(t, w))),
	);
}

export { STORES };
