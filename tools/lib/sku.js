"use strict";

function normalizeCspc(v) {
	const s = String(v ?? "");
	if (s.startsWith("c:")) return "";
	const m = s.match(/\b(\d{6})\b/);
	return m ? m[1] : "";
}

function fnv1a32(str) {
	let h = 0x811c9dc5;
	for (let i = 0; i < str.length; i++) {
		h ^= str.charCodeAt(i);
		h = Math.imul(h, 0x01000193);
	}
	return (h >>> 0).toString(16).padStart(8, "0");
}

function priceToNumber(v) {
	const s = String(v ?? "").replace(/[^0-9.]/g, "");
	const n = Number(s);
	// Number("") is 0: a blank scraped price must not become a $0 price.
	return Number.isFinite(n) && n > 0 ? n : null;
}

function dateOnly(iso) {
	const m = String(iso ?? "").match(/^(\d{4}-\d{2}-\d{2})/);
	return m ? m[1] : "";
}

module.exports = {
	normalizeCspc,
	fnv1a32,
	priceToNumber,
	dateOnly,
};
