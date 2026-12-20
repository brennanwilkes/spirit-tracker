// viz/app/canon_keys.js
//
// Account data (scores, sampled marks) is stored under whatever sku was canonical when it was saved.
// A later link can make a different sku canonical for the group, so every read folds the stored keys
// onto today's canonical, and every write clears the group's stale keys so they can't resurface.

// canon -> raw stored keys that fold onto it (including the canon itself when stored under it)
export function storedKeysByCanon(keys, canonicalSku) {
	const out = new Map();
	for (const raw of keys) {
		const k = String(raw);
		const canon = String(canonicalSku(k) || k);
		if (!out.has(canon)) out.set(canon, new Set());
		out.get(canon).add(k);
	}
	return out;
}

// { canon: score }: a key stored under the canonical itself wins over older aliases.
export function canonicalScoreMap(scoreMap, canonicalSku) {
	const out = {};
	for (const [canon, raws] of storedKeysByCanon(Object.keys(scoreMap), canonicalSku)) {
		const pick = raws.has(canon) ? canon : [...raws][0];
		const n = Number(scoreMap[pick]);
		if (Number.isFinite(n)) out[canon] = n;
	}
	return out;
}

// Patch that sets `value` under `canon` and clears every other stored key of the same group.
export function canonicalPatch(canon, value, storedKeys, clearValue) {
	const patch = {};
	for (const k of storedKeys) if (k !== canon) patch[k] = clearValue;
	patch[canon] = value;
	return patch;
}
