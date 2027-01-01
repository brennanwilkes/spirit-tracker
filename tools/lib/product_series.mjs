/**
 * Which bottles are editions of one product, worked out from store names alone, for the #/stats sell-outs. No bottle is named here:
 * a new series (the next Cairdeas) forms by itself once its second edition is on a shelf.
 *
 * 1. A series word: one that several products of a brand share and that is hardly used by other brands (sinteis, cairdeas, gorm, solist).
 *    A brand sold inside another brand's range counts as one (Bruichladdich Octomore).
 * 2. A brand's single casks are one collection.
 * 3. Otherwise products are the same when every describing word and the age agree, so only the batch or year differs.
 */
import { createRequire } from "node:module";
import { productLabel, productWords } from "./product_label.mjs";

const require = createRequire(import.meta.url);
const { BRANDS } = require("../../src/utils/brands");
const { fold, share } = require("../../src/utils/stats_classify");

const SHARED_BY = 2; // products of the brand that carry a series word
const OWN_SHARE = 0.7; // of all products with that word, the part that is the brand's

const set = (s) => new Set(s.split(/\s+/).filter(Boolean));
/** Words every distillery uses: never a series on their own. */
const COMMON = set(`
	sherry port wine cask casks barrel barrels oak px oloroso rum finish finished peated unpeated smoky smoke double single triple small_batch cask_strength barrel_proof barrel_strength batch_strength full_proof
	reserve select special collection series release blend blended rye wheated wheat corn old original classic black blue red white gold green silver dark highland island islands islay lowland speyside campbeltown yukon
	scottish american french virgin bourbon madeira sauternes cognac matured aged oz pack gift and of new first second third one two cs toasted bottled bond private selection exclusive store pick rare anniversary
	strength proof vintage dram hogshead butt quarter heavily lightly pedro ximenez amontillado fino manzanilla burgundy tawny ruby moscatel marsala bordeaux calvados mizunara chapter part bottling ltd ed coffey grain
	pot still peat world japan canada craft years hand filled inaugural distillery bottles sku tax per customer limit combo duo master masters
`);
/** Words that say nothing about which bottle it is. */
const EMPTY = set("yukon old gift pack american years series collection special oz and of new distillery bottles sku tax per customer limit");
/** Left over from longer names ("Sinteis Part 1", "Ode to the Dark"). */
const DANGLING = set("part to row act alc");
/** These make another bottle even inside a series: Michter's Toasted Sour Mash is not Michter's Sour Mash. */
const KIND = ["rye", "wheated", "toasted"];

/** One store in three is enough: many shops give only the cask number. */
const SINGLE_CASK = /single casks?\b(?! strength)|\b(ab|bc) ?cask|cask (no\.? ?|# ?)?[a-z]?\d{3,}/i;

const isNumber = (w) => /^(s?\d+\w{0,2}|[ivxlc]+|[a-z]|\d+[a-z]+)$/.test(w);
const plain = (names) => names.map((n) => fold(n).replace(/\bb\.?p\.?(?=\s|$)/gi, "barrel proof").replace(/\bc\.?s\.?(?=\s|$)/gi, "cask strength"));

const ownWords = new Map(BRANDS.map(([name, parts]) => [name, new Set([name, ...parts].flatMap((p) => productWords([fold(p)])).flatMap((w) => [w, `${w}s`]))]));
const oneWord = new Map(BRANDS.filter(([name]) => !/[^a-z]/i.test(name)).map(([name]) => [name.toLowerCase(), name]));

/** Items grouped into products: [{ items, editions }]. */
export function productSeries(items) {
	const all = items.map((it) => {
		const names = plain(it.names);
		const words = productWords(names);
		const own = ownWords.get(it.brand) ?? new Set();
		const batch = batchOf(names, it.age);
		const rest = words.filter((w) => !own.has(w) || isNumber(w));
		// a number that is no batch or year is part of the name: Old Forester 1910 and 1920, Maker's Mark 46 and 101
		const same = rest.filter((w) => !EMPTY.has(w) && !(w === "barrel" && words.includes("barrel_proof")) && w !== String(it.age) && !batch.split(" ").includes(w.replace(/(st|nd|rd|th)$/, "")) && !/^(199\d|20\d\d)$/.test(w));
		return { it, words, rest: rest.filter((w) => !isNumber(w)), same: same.sort().join(" "), batch };
	});
	const sizes = new Map();
	const carriers = new Map(); // word -> Map(brand -> products)
	for (const x of all) {
		if (!x.it.brand) continue;
		sizes.set(x.it.brand, (sizes.get(x.it.brand) || 0) + 1);
		for (const w of x.words) {
			if (!carriers.has(w)) carriers.set(w, new Map());
			const by = carriers.get(w);
			by.set(x.it.brand, (by.get(x.it.brand) || 0) + 1);
		}
	}
	const total = (w) => [...carriers.get(w).values()].reduce((q, n) => q + n, 0);
	const subBrands = new Set(
		[...oneWord].filter(([w, name]) => carriers.has(w) && [...carriers.get(w)].some(([b, n]) => b !== name && n >= 3 && sizes.get(b) > total(w))).map(([w]) => w),
	);

	const groups = new Map();
	for (const x of all) {
		const { brand } = x.it;
		const kind = KIND.filter((w) => x.words.includes(w)).join("+");
		const sub = x.words.find((w) => subBrands.has(w));
		const [word] = x.rest
			.filter((w) => brand && w.length > 2 && !COMMON.has(w) && !oneWord.has(w))
			.map((w) => [w, carriers.get(w).get(brand)])
			.filter(([w, n]) => n >= SHARED_BY && n / total(w) >= OWN_SHARE)
			.sort((a, b) => b[1] - a[1])
			.map(([w]) => w);
		let key;
		if (sub !== undefined) key = `sub|${sub}`;
		else if (word !== undefined) key = `word|${brand}|${word}|${kind}`;
		else if (brand && share(x.it.names, SINGLE_CASK) >= 0.3) key = `casks|${brand}`;
		else if (brand) key = `same|${brand}|${x.it.age}|${x.same}`;
		else key = `item|${x.it.key}`;
		if (!groups.has(key)) groups.set(key, []);
		groups.get(key).push(x);
	}

	const out = [];
	for (const [key, v] of groups) {
		// bottles of different ages are different bottles, unless hardly any of them states one (Family Casks)
		const aged = v.filter((x) => x.it.age !== null);
		const split = new Set(aged.map((x) => x.it.age)).size > 1 && aged.length >= 0.5 * v.length;
		const parts = new Map();
		for (const x of v) {
			const age = split ? x.it.age : null;
			if (!parts.has(age)) parts.set(age, []);
			parts.get(age).push(x);
		}
		// two unlinked listings of one bottle are not two editions, so without a series word the batch or year has to differ
		for (const m of parts.values()) {
			const editions = key.startsWith("same|") ? new Set(m.map((x) => x.batch)).size : m.length;
			out.push({ items: m.map((x) => x.it), editions, label: labelOf(m, editions, sub(key)) });
		}
	}
	return out;
}

const sub = (key) => (key.startsWith("sub|") ? oneWord.get(key.slice(4)) : key.startsWith("casks|") ? `${key.slice(6)} single casks` : null);

/** Brand first, then the words the editions share; the age last. */
function labelOf(products, editions, fixed) {
	if (fixed !== null) return fixed;
	const names = products.flatMap((x) => plain(x.it.names));
	const [{ it }] = products;
	if (!it.brand) return productLabel(names);
	const own = ownWords.get(it.brand);
	const age = String(it.age);
	const words = productWords(names).filter((w) => !own.has(w) && !EMPTY.has(w) && !DANGLING.has(w) && w !== age && !/^0\d+$/.test(w) && !/^(199\d|20\d\d|\d+(st|nd|rd|th))$/.test(w) && !(editions > 1 && /^\d{1,2}$/.test(w)));
	const text = [it.brand, ...words.filter((w) => !(w === "barrel" && words.includes("barrel_proof"))), ...(it.age !== null && products.every((x) => x.it.age === it.age) ? [age] : [])].join(" ");
	// shortened before productLabel cuts it, or Jack Daniel's Barrel Proof Rye loses its "Rye"
	const label = productLabel([(text.length > 26 ? text.replace("barrel_proof", "bp").replace("cask_strength", "cs") : text).replaceAll("_", " ")]);
	return label.toLowerCase().startsWith(it.brand.toLowerCase()) ? it.brand + label.slice(it.brand.length) : label;
}

/** The batch, year or number that most names give, or "". */
function batchOf(names, age) {
	const votes = new Map();
	for (const n of names) {
		const text = n.replace(/\b\d+(\.\d+)?\s*(ml|l|cl|%|abv|proof|years?|yrs?|yo)(?=\W|$)|\b\d+\.\d+\b/gi, " ");
		const found = [...text.matchAll(/\b(?:batch|release|edition|part|chapter|no\.?|#|b)\s*#?(\d+)\b|\b((?:199|20\d)\d)\b/gi)].map((m) => m[1] ?? m[2]).filter((x) => Number(x) !== age);
		const id = found.join(" ");
		votes.set(id, (votes.get(id) || 0) + 1);
	}
	return [...votes].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0];
}
