// The two sides of the search box: buildSearchText for what is searched, searchTokens for what was typed. Match them with
// sku.js::matchesAllTokens. The linker has its own tokenizer (sku.js::tokenizeQuery), so rules added here never move a link score.
import { normSearchText } from "./sku.js";
import { applyQueryAliases, searchAliasTokens, searchParents } from "./search_aliases.js";

const LETTER_RUN = /\b[a-z](?: [a-z]\b)+/g; // "a d rattray", from "A.D. Rattray"
const GLEN_BEN = /\b(?:glen|ben) [a-z]{3,}/g;
const squash = (s) => s.replace(/ /g, "");

/** `raw`: names, skus and urls joined with " | ". The plain text always stays, so aliases and joined forms only add matches. */
export function buildSearchText(raw) {
	const norm = normSearchText(raw);
	const joined = [...new Set([...(norm.match(LETTER_RUN) ?? []), ...(norm.match(GLEN_BEN) ?? [])].map(squash))].join(" ");
	const text = joined === "" ? norm : `${norm} ${joined}`;
	return [text, ...searchAliasTokens(raw), ...searchParents(text)].join(" ");
}

/** A possessive is dropped ("gordon's" -> "gordon"): its lone "s" would have to be a whole word and miss "Gordons". */
export function searchTokens(query) {
	const plain = String(query ?? "").replace(/['’`]s\b/gi, "");
	const norm = normSearchText(applyQueryAliases(plain)).replace(LETTER_RUN, squash);
	return norm === "" ? [] : norm.split(" ");
}
