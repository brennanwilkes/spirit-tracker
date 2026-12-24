"use strict";

// Find canonical SKU groups that span more than one spirit type
// (rum / whisky / gin). These usually indicate either a SKU collision (two
// unrelated products sharing the same numeric SKU at different stores) or an
// incorrect entry in sku_links.json.
//
// Usage:
//   node tools/find_cross_category_groups.js [--db <dir>] [--json]
//
// Default --db is `.worktrees/data/data/db` if present, else `data/db`.

const fs = require("fs");
const path = require("path");

const { loadSkuMap } = require("../src/utils/sku_map");
const { normalizeImplicitSkuKey } = require("../src/utils/sku_canonical");

/* ---------------- Args ---------------- */

const argv = process.argv.slice(2);
function argVal(name) {
	const i = argv.indexOf(name);
	return i >= 0 ? argv[i + 1] : "";
}
const asJson = argv.includes("--json");

function pickDbDir() {
	const explicit = argVal("--db");
	if (explicit) return explicit;
	const wt = path.resolve(process.cwd(), ".worktrees/data/data/db");
	if (fs.existsSync(wt)) return wt;
	return path.resolve(process.cwd(), "data/db");
}
const dbDir = pickDbDir();
const dataDir = path.resolve(dbDir, "..");

async function main() {
	const { resolveItemSpiritTypes } = await import("../viz/app/spirit_types.js");

	/* ---------------- Walk DBs ---------------- */
	const { canonicalSku } = loadSkuMap({ dbDir });

	// canonical sku -> { types: Set, members: [{store, sku, name, url, category, types:[]}] }
	const groups = new Map();

	const files = fs.readdirSync(dbDir).filter(f => f.endsWith(".json"));
	for (const fname of files) {
		const full = path.join(dbDir, fname);
		let parsed;
		try {
			parsed = JSON.parse(fs.readFileSync(full, "utf8"));
		} catch {
			continue;
		}
		const store = parsed.store || fname.split("__")[0];
		const category = parsed.category || fname.split("__")[1] || "";
		const items = Array.isArray(parsed.items) ? parsed.items : [];

		for (const it of items) {
			if (!it || it.removed) continue;
			const rawSku = String(it.sku || "").trim();
			if (!rawSku) continue;

			const types = resolveItemSpiritTypes(category, it.url, it.name);
			if (!types || types.length === 0) continue;

			const normalized = normalizeImplicitSkuKey(rawSku);
			const canon = canonicalSku(normalized);
			if (!canon) continue;

			let g = groups.get(canon);
			if (!g) {
				g = { types: new Set(), members: [] };
				groups.set(canon, g);
			}
			for (const t of types) g.types.add(t);
			g.members.push({
				store,
				category,
				sku: rawSku,
				name: it.name || "",
				url: it.url || "",
				types,
			});
		}
	}

	/* ---------------- Filter cross-category groups ---------------- */

	const crossCategory = [];
	for (const [canon, g] of groups.entries()) {
		if (g.types.size < 2) continue;
		// Per-member types must actually disagree — a single mixed-DB row that
		// itself contributes ["rum","whisky"] (e.g. one ambiguous sierrasprings
		// item) should not flag a group on its own.
		const seenSingleTypes = new Set();
		for (const m of g.members) {
			if (m.types.length === 1) seenSingleTypes.add(m.types[0]);
		}
		if (seenSingleTypes.size < 2) continue;

		crossCategory.push({ canon, types: [...g.types].sort(), members: g.members });
	}

	crossCategory.sort((a, b) => {
		if (a.types.length !== b.types.length) return b.types.length - a.types.length;
		if (b.members.length !== a.members.length) return b.members.length - a.members.length;
		return a.canon.localeCompare(b.canon);
	});

	/* ---------------- Output ---------------- */

	if (asJson) {
		process.stdout.write(JSON.stringify({ dbDir, dataDir, count: crossCategory.length, groups: crossCategory }, null, 2) + "\n");
	} else {
		console.log(`Scanned ${files.length} DB files in ${dbDir}`);
		console.log(`Found ${crossCategory.length} cross-category canonical groups\n`);
		for (const g of crossCategory) {
			console.log(`── canonical=${g.canon}   types=[${g.types.join(", ")}]   members=${g.members.length}`);
			for (const m of g.members) {
				const t = m.types.join("/");
				console.log(`   [${t.padEnd(11)}] ${m.store.padEnd(15)} sku=${m.sku.padEnd(12)} ${m.name}`);
			}
			console.log("");
		}
	}
}

main().catch((e) => {
	console.error(e);
	process.exitCode = 1;
});
