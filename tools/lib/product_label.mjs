/** Short names for products, from the words most of their store names agree on. */
const NOISE = new Set(
	"whisky whiskey scotch single malt bourbon kentucky straight tennessee canadian irish japanese islay speyside campbeltown the a an and with year years yr yrs yo y o x ml l lt litre abv vol proof pf bottle limited edition release batch volume no distillery distillers distilled matured style by w en in".split(" "),
);
const FILLER = ["series", "finish", "cask", "blended", "barrel"]; // the first to go when a label is too long
const LABEL_CHARS = 26;
const INITIALS = { "e h": "E.H.", px: "PX", cs: "CS", bp: "BP", ipa: "IPA", ichiros: "Ichiro's", michters: "Michter's" };

const words = (name) =>
	name
		.toLowerCase()
		.replace(/\be\.? ?h\.? (?=taylor)/g, "e_h ")
		.replace(/\b(\d+)[- ]?(yo|yrs?|years?|y)\b(\.?o\b)?( old\b)?/g, "$1 ")
		.replace(/\b\d+(\.\d+)?\s*(ml|l|lt|litres?|abv|proof|pf|cl)\b|\b\d+(\.\d+)?\s*%|\b\d+\.\d+\b|\b(700|750|1140|375)\b|\bhighland (?=single|malt|scotch)/g, " ")
		.replace(/\b(small) batch\b/g, "$1_batch")
		.replace(/\b(barrel|cask|batch|full) (proof|strength)\b/g, "$1_$2")
		.replace(/'s\b/g, "s")
		.replace(/[^a-z0-9_]+/g, " ")
		.trim()
		.split(" ");

/** The words at least half of the names carry, in reading order. */
export function productWords(names) {
	const count = new Map();
	const place = new Map();
	for (const w of names.map(words)) {
		for (const x of new Set(w)) {
			if (x === "" || NOISE.has(x)) continue;
			count.set(x, (count.get(x) || 0) + 1);
			place.set(x, (place.get(x) || 0) + w.indexOf(x));
		}
	}
	const at = (x) => place.get(x) / count.get(x);
	return [...count.keys()].filter((x) => count.get(x) >= 0.5 * names.length).sort((a, b) => at(a) - at(b));
}

export function productLabel(names) {
	const kept = productWords(names);
	if (kept.length === 0) return names[0];
	const show = (x) => {
		const plain = x.replaceAll("_", " ");
		if (INITIALS[plain] !== undefined) return INITIALS[plain];
		const owner = plain.length > 3 && plain.endsWith("s") && names.some((n) => n.toLowerCase().includes(`${plain.slice(0, -1)}'s`));
		return (owner ? `${plain.slice(0, -1)}'s` : plain).replace(/(^| )[a-z]/g, (c) => c.toUpperCase());
	};
	const text = () => kept.map(show).join(" ").replace(/ Of /g, " of ");
	for (const f of FILLER) if (text().length > LABEL_CHARS && kept.length > 2 && kept.includes(f)) kept.splice(kept.indexOf(f), 1);
	while ((text().length > LABEL_CHARS || kept.at(-1) === "of") && kept.length > 2) kept.pop();
	return text();
}
