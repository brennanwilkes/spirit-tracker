// Tiers for the scores in viz/data/rarity.json (built by tools/build_viz_rarity.mjs), and merging of a store's own category files.

export function storeIdFromDbFile(key) {
	const base = String(key || "").split("/").pop() || "";
	const i = base.indexOf("__");
	return i > 0 ? base.slice(0, i) : base;
}

export function unifySameStoreEntries(eventsByStore) {
	const byStoreId = new Map();
	for (const [key, entry] of Object.entries(eventsByStore || {})) {
		const sid = storeIdFromDbFile(key);
		if (!byStoreId.has(sid)) byStoreId.set(sid, []);
		byStoreId.get(sid).push({ key, entry });
	}

	const out = {};
	for (const [, group] of byStoreId) {
		if (group.length === 1) {
			out[group[0].key] = group[0].entry;
			continue;
		}

		const events = [];
		for (let i = 0; i < group.length; i++) {
			for (const ev of group[i].entry.events || []) {
				const t = Date.parse(ev.ts);
				if (!Number.isFinite(t)) continue;
				events.push({ t, ts: ev.ts, p: ev.p, fi: i });
			}
		}
		events.sort((a, b) => {
			if (a.t !== b.t) return a.t - b.t;
			return (b.p != null ? 1 : 0) - (a.p != null ? 1 : 0);
		});

		const fileStates = new Array(group.length).fill(null);
		const merged = [];
		let lastEmittedState = null;
		let lastEmittedPrice = null;

		for (const ev of events) {
			fileStates[ev.fi] = ev.p != null ? { p: ev.p } : "OOS";

			let isPrice = null;
			let anyOos = false;
			for (const fs of fileStates) {
				if (fs === null) continue;
				if (fs === "OOS") anyOos = true;
				else if (isPrice === null) isPrice = fs.p;
			}
			const curState = isPrice !== null ? "IS" : anyOos ? "OOS" : null;
			if (curState === null) continue;

			if (curState === lastEmittedState && (curState !== "IS" || isPrice === lastEmittedPrice)) continue;

			if (curState === "IS") merged.push({ ts: ev.ts, p: isPrice });
			else merged.push({ ts: ev.ts });
			lastEmittedState = curState;
			lastEmittedPrice = isPrice;
		}

		const label = group.find((g) => g.entry && g.entry.label)?.entry.label || "";
		let groupEpoch = Infinity;
		for (const g of group) {
			const ep = g.entry && g.entry.epochMs;
			if (Number.isFinite(ep) && ep < groupEpoch) groupEpoch = ep;
		}
		const unified = { label, events: merged };
		if (Number.isFinite(groupEpoch)) unified.epochMs = groupEpoch;
		out[group[0].key] = unified;
	}
	return out;
}

// "staple" | "rare" | "common" (no special styling)
export function tierFor(r, thresholds) {
	if (r <= thresholds.stapleMax) return "staple";
	if (r >= thresholds.rareMin) return "rare";
	return "common";
}
