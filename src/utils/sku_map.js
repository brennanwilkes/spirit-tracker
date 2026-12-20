"use strict";

const fs = require("fs");
const path = require("path");

const {
	normalizeImplicitSkuKey,
	buildGroupsAndCanonicalMap,
} = require("./sku_canonical");

/* ---------------- File discovery ---------------- */

function readJson(file) {
	return JSON.parse(fs.readFileSync(file, "utf8"));
}

function defaultSkuLinksCandidates(dbDir, filename) {
	const out = [];
	if (dbDir) out.push(path.join(dbDir, "..", filename));
	out.push(path.join(process.cwd(), "data", filename));
	out.push(path.join(process.cwd(), ".worktrees", "data", "data", filename));
	return out;
}

function findFile(candidates) {
	for (const f of candidates) {
		if (!f) continue;
		try {
			if (fs.existsSync(f)) return f;
		} catch {
			// ignore
		}
	}
	return "";
}

function findSkuLinksFile({ dbDir, mappingFile } = {}) {
	const env = String(process.env.SPIRIT_TRACKER_SKU_LINKS || "").trim();
	if (env) return env;
	if (mappingFile) return mappingFile;
	return findFile(defaultSkuLinksCandidates(dbDir, "sku_links.json"));
}

function findSkuLinksAutoFile({ dbDir } = {}) {
	const env = String(process.env.SPIRIT_TRACKER_SKU_LINKS_AUTO || "").trim();
	if (env) return env;
	return findFile(defaultSkuLinksCandidates(dbDir, "sku_links_auto.json"));
}

/* ---------------- Public API ---------------- */

function buildSkuMapFromLinksArray(links) {
	const { canonBySku } = buildGroupsAndCanonicalMap(links);

	function canonicalSku(sku) {
		const s = normalizeImplicitSkuKey(sku);
		if (!s) return s;
		return canonBySku.get(s) || s;
	}

	return { canonicalSku, _canonBySku: canonBySku };
}

// findFile() returns "" when no candidate exists. That is legitimate only for the auto file, which the
// tracker creates on its first in-place sku upgrade; a missing manual file means the data dir is wrong
// and an empty map would silently un-link every product. A file that exists but cannot be read or
// parsed always throws.
function readLinksFromFile(file, { optional }) {
	if (!file) {
		if (optional) return [];
		throw new Error("sku_links.json not found (checked SPIRIT_TRACKER_SKU_LINKS, <dbDir>/../, ./data/, ./.worktrees/data/data/)");
	}
	const obj = readJson(file);
	if (!obj || !Array.isArray(obj.links)) throw new Error(`${file}: expected {links:[]}`);
	return obj.links;
}

// Loads BOTH manually curated (data/sku_links.json) and auto-generated
// (data/sku_links_auto.json) link records and unions them. Every consumer
// downstream sees one canonical map regardless of link origin.
function loadSkuMap({ dbDir, mappingFile } = {}) {
	const manualFile = findSkuLinksFile({ dbDir, mappingFile });
	const autoFile = findSkuLinksAutoFile({ dbDir });

	const manualLinks = readLinksFromFile(manualFile, { optional: false });
	const autoLinks = readLinksFromFile(autoFile, { optional: true });

	return buildSkuMapFromLinksArray([...manualLinks, ...autoLinks]);
}

module.exports = { loadSkuMap };
