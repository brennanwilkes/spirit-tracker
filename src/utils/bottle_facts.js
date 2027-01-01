"use strict";

// Size (`ml`), strength (`abv`) and barcode (`upc`) as the STORE states them outside the title. A key is left out when the store
// does not say. Titles are parsed by whoever reads them, so a clash between title and field stays visible.

const { cleanText, decodeHtml, stripTags } = require("./html");

const FACT_KEYS = ["ml", "abv", "upc"];

// Barnet cuts the unit to 4 characters ("750M"). "0.75", ".375" and "1.14" are litres, "750" is millilitres.
const SIZE_RE = /^(?:1\s*[\/x]\s*)?(\d+(?:\.\d+)?|\.\d+)\s*(millilit(?:re|er)s?|ml|m|cl|lit(?:re|er)s?|ltr|lt|l)?\b\.?\s*(?:bottle|btl|pet|glass)?$/i;

/** Millilitres of ONE bottle, or null. Packs ("4 X 30ML", "4PK", "750ml+50ml") have no single size. */
function parseSizeField(raw) {
	const m = String(raw ?? "").trim().match(SIZE_RE);
	if (!m) return null;
	const n = Number(m[1]);
	const unit = (m[2] || "").toLowerCase();
	let ml;
	if (unit === "cl") ml = n * 10;
	else if (unit.startsWith("m")) ml = n;
	else if (unit) ml = n * 1000;
	else ml = n < 5 ? n * 1000 : n;
	ml = Math.round(ml);
	return ml >= 20 && ml <= 6000 ? ml : null;
}

/** Percent to one decimal, or null. Stores send 0 for "unknown", and wine strengths on the odd mistyped bottle. */
function parseAbvField(raw) {
	const m = String(raw ?? "").trim().match(/^(\d{1,2}(?:\.\d+)?)\s*%?\s*(?:abv|alc\.?(?:\s*\/?\s*vol\.?)?)?$/i);
	if (!m) return null;
	const abv = Math.round(Number(m[1]) * 10) / 10;
	return abv >= 20 && abv <= 80 ? abv : null;
}

/** A barcode whose check digit is right, in its shortest form of 12+ digits so that UPC-A, EAN-13 and GTIN-14 spellings are equal, or null. */
function parseUpcField(raw) {
	const digits = String(raw ?? "").trim();
	if (!/^\d{11,14}$/.test(digits)) return null;
	const core = digits.replace(/^0+/, "");
	if (core.length < 11) return null;
	let sum = 0;
	for (let i = 0; i < core.length; i++) sum += Number(core[core.length - 1 - i]) * (i % 2 === 1 ? 3 : 1);
	return sum % 10 === 0 ? core.padStart(12, "0") : null;
}

const ABV_TEXT_RE =
	/(?<![\d.])(\d{2}(?:\.\d{1,2})?)\s*%\s*(?:abv|alc|a\.b\.v|alcohol|vol)|(?:\babv|\balc(?:ohol)?\.?(?: by vol(?:ume)?|\s*\/\s*vol\.?| content| percentage)?|a\.b\.v\.?)\s*[:\-–]?\s*(\d{2}(?:\.\d{1,2})?)\s*%|\bbottled at (?:a |an )?(?:[a-z]+ ){0,3}(\d{2}(?:\.\d{1,2})?)\s*%/gi;

/**
 * The labelled strength in a description ("46% ABV", "bottled at 46%"), or null when it names none or several.
 * Checked against titles and tags on 2027-01-01: 504 of 513 agree; most of the others describe another batch.
 */
function abvFromText(html) {
	const found = new Set();
	for (const m of cleanText(decodeHtml(stripTags(String(html ?? "")))).matchAll(ABV_TEXT_RE)) {
		const abv = parseAbvField(m[1] ?? m[2] ?? m[3]);
		if (abv !== null) found.add(abv);
	}
	return found.size === 1 ? [...found][0] : null;
}

/** The facts that are known, ready to spread into a listing row. */
function bottleFacts({ size, abv, upc, text }) {
	const out = {};
	const ml = parseSizeField(size);
	const strength = parseAbvField(abv) ?? abvFromText(text);
	const code = parseUpcField(upc);
	if (ml !== null) out.ml = ml;
	if (strength !== null) out.abv = strength;
	if (code !== null) out.upc = code;
	return out;
}

/** The fact keys of a row and the day its page was read (tracker/page_facts.js), in a fixed order so that a file is not rewritten over key order. */
function pickFacts(row) {
	const out = {};
	for (const k of [...FACT_KEYS, "pageRead"]) if (row[k] !== undefined) out[k] = row[k];
	return out;
}

module.exports = { FACT_KEYS, parseSizeField, parseAbvField, parseUpcField, abvFromText, bottleFacts, pickFacts };
