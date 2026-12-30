// The two sides of the search box: buildSearchText for what is searched, searchTokens for what was typed. Match them with
// sku.js::matchesAllTokens. The linker has its own tokenizer (sku.js::tokenizeQuery), so rules added here never move a link score.
import { matchesAllTokens, normSearchText } from "./sku.js";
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

const HOST = /(?:https?:\/\/)(?:www\.)?([^/\s|]+)/gi;
/** A url without its host: "willowpark.net" and "highlanderwine.com" made half the catalog match "highland park". */
export const urlPath = (url) => url.replace(HOST, "");
/** The names a store can be searched by: its label and its web address. */
export const storeNames = (label, url) => [label.replace(/^the /i, ""), ...[...url.matchAll(HOST)].map((m) => m[1])].map(normSearchText).filter((x) => x !== "");

/**
 * The items a query finds. The bottle's own text comes first. Words may also name a store that carries it ("willow park springbank"), but
 * only as the store's full name, or, when no bottle matches the query itself, as the first words of it ("kensington springbank").
 */
export function findItems(items, tokens, textOf = (it) => it.searchText) {
	const viaStore = (it, whole) => (it.searchStores ?? []).some((name) => {
		const w = name.split(" ");
		for (let n = whole ? w.length : 1; n <= Math.min(w.length, tokens.length); n++) {
			for (let i = 0; i + n <= tokens.length; i++) {
				if (tokens.slice(i, i + n).every((t, k) => t === w[k]) && matchesAllTokens(textOf(it), [...tokens.slice(0, i), ...tokens.slice(i + n)])) return true;
			}
		}
		return false;
	});
	const found = items.filter((it) => matchesAllTokens(textOf(it), tokens) || viaStore(it, true));
	return found.length > 0 ? found : items.filter((it) => viaStore(it, false));
}

/** A possessive is dropped ("gordon's" -> "gordon"): its lone "s" would have to be a whole word and miss "Gordons". */
export function searchTokens(query) {
	const plain = String(query ?? "").replace(/['’`]s\b/gi, "");
	const norm = normSearchText(applyQueryAliases(plain.replace(HOST, (all, host, at) => (plain.slice(at + all.length).length > 1 ? "" : host)))).replace(LETTER_RUN, squash);
	return norm === "" ? [] : norm.split(" ");
}
