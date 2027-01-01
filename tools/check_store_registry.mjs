#!/usr/bin/env node
// Every tracker adapter must have a viz/app/stores.js entry that its listings' store label resolves to:
// the label is the adapter's `name`, and item_chart.js::isBcStoreLabel throws on an unknown one, which
// kills the item chart for every product that store carries. Also catches alias collisions (stores.js
// builds its alias map by silent overwrite) and logos that are not saved locally.
//
//   node tools/check_store_registry.mjs
//
// Exits 1 on any ERROR.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { STORES, storeById, normalizeStoreId } from "../viz/app/stores.js";

const require = createRequire(import.meta.url);
const { createStores } = require("../src/stores/index.js");

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const errors = [];
const notes = [];

const adapters = createStores({ defaultUa: "check" });
const adapterKeys = new Set();
for (const a of adapters) {
	adapterKeys.add(a.key);
	if (!/^[a-z0-9]+$/.test(a.key)) errors.push(`${a.key}: key must match [a-z0-9]+`);
	const id = normalizeStoreId(a.name);
	const entry = storeById(id);
	if (entry === null) {
		errors.push(`${a.key}: name "${a.name}" normalizes to "${id}", which is not a stores.js id or alias`);
		continue;
	}
	if (id !== a.key) errors.push(`${a.key}: name "${a.name}" resolves to stores.js id "${id}", not to the adapter key`);
	if (entry.region !== String(a.region).toLowerCase()) errors.push(`${a.key}: adapter region ${a.region}, stores.js region ${entry.region}`);
}

const owner = new Map();
for (const s of STORES) {
	for (const raw of [s.id, ...s.aliases]) {
		const norm = String(raw).toLowerCase().replace(/[^a-z0-9]+/g, "");
		const prev = owner.get(norm);
		if (prev !== undefined && prev !== s.id) errors.push(`alias "${raw}" belongs to both ${prev} and ${s.id}`);
		owner.set(norm, s.id);
	}
	if (s.priceBasis !== undefined && s.priceBasis !== "pre-tax" && s.priceBasis !== "tax-in") errors.push(`${s.id}: priceBasis "${s.priceBasis}" is not pre-tax or tax-in`);
	if (s.region === "ab" && !Array.isArray(s.liquorConnect)) errors.push(`${s.id}: no liquorConnect names (see the top of stores.js)`);
	if (!adapterKeys.has(s.id)) notes.push(`${s.id}: stores.js entry with no adapter`);
	if (s.logo.startsWith("./")) {
		if (!fs.existsSync(path.join(root, "viz", s.logo))) errors.push(`${s.id}: logo ${s.logo} missing`);
	} else if (s.logo) {
		notes.push(`${s.id}: logo hotlinked (${s.logo})`);
	} else {
		notes.push(`${s.id}: no logo`);
	}
}

for (const n of notes) console.log(`note  ${n}`);
for (const e of errors) console.log(`ERROR ${e}`);
console.log(`${adapters.length} adapters, ${STORES.length} stores.js entries, ${errors.length} error(s)`);
process.exit(errors.length ? 1 : 0);
