// Linked groups whose live listings state different sizes, ages, batches or releases. Report only: a store title can be
// wrong, and one code can carry several products (that needs a collision split, not an unlink).
import { extractAgeFromText, extractEditionCodes } from "../../viz/app/linker_page/similarity.js";
import { canonSizeMl, parseSizesMlFromText } from "../../viz/app/linker_page/size.js";
import { normSearchText } from "../../viz/app/sku.js";

// "2021 Release 45.1 ABV 700ml" must not read as release 45.
const STRENGTH_SIZE_AGE_RE = /\b\d+(?:[.,]\d+)?\s*(?:%|(?:abv|ml|cl|lt?|proof|yo|yrs?|years?)\b)/gi;
const EDITION_KINDS = new Set(["release", "batch", "chapter", "recipe", "season"]);

// One group on purpose (owner, 2026-12-22): the code carries every yearly release.
const YEARLY_ON_PURPOSE = [/\bshenk/i, /\bbomberger/i, /\bmidleton\b.*\bvery rare\b/i, /\bmacallan\b.*\b(?:18|25)\b/i, /\bmidwinter\b/i];

function statedFacts(name) {
	const facts = new Map();
	const add = (kind, value) => {
		if (!facts.has(kind)) facts.set(kind, new Set());
		facts.get(kind).add(value);
	};
	for (const ml of parseSizesMlFromText(name)) add("size", String(canonSizeMl(ml)));
	const age = extractAgeFromText(normSearchText(name));
	if (age) add("age", age);
	for (const code of extractEditionCodes(name.replace(STRENGTH_SIZE_AGE_RE, " "))) {
		const [kind, value] = code.split(":");
		if (EDITION_KINDS.has(kind)) add(kind, value);
	}
	return facts;
}

const disjoint = (a, b) => {
	for (const v of a) if (b.has(v)) return false;
	return true;
};

/**
 * @param rows live index.json listings ({ sku, storeLabel, name })
 * @param canonicalSku sku -> group key
 * @param recentGroups Set of group keys linked recently; those come first in the result
 */
export function findConflictGroups(rows, canonicalSku, recentGroups) {
	const groups = new Map();
	for (const r of rows) {
		const g = canonicalSku(r.sku);
		if (!groups.has(g)) groups.set(g, []);
		groups.get(g).push(r);
	}
	const out = [];
	for (const [group, members] of groups) {
		if (members.length < 2 || members.some((r) => YEARLY_ON_PURPOSE.some((re) => re.test(r.name)))) continue;
		const byKind = new Map();
		for (const r of members) {
			for (const [kind, values] of statedFacts(r.name)) {
				if (!byKind.has(kind)) byKind.set(kind, []);
				byKind.get(kind).push({ values, r });
			}
		}
		const kinds = [];
		const listings = new Map();
		let crossSku = false;
		for (const [kind, stated] of byKind) {
			for (const x of stated) {
				for (const y of stated) {
					if (x === y || !disjoint(x.values, y.values)) continue;
					if (!kinds.includes(kind)) kinds.push(kind);
					if (x.r.sku !== y.r.sku) crossSku = true;
					listings.set(x.r, { sku: x.r.sku, store: x.r.storeLabel, name: x.r.name });
				}
			}
		}
		if (kinds.length) out.push({ group, kinds, recent: recentGroups.has(group), crossSku, size: members.length, listings: [...listings.values()] });
	}
	return out.sort((a, b) => Number(b.recent) - Number(a.recent) || Number(b.crossSku) - Number(a.crossSku));
}
