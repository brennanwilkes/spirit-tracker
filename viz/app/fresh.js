// Listings saved in the minutes since the site was built. The deploy adds them to index.json (tools/patch_index.js); until it has run, the page
// gets them from spirit-tracker-api (src/fresh.ts), so the link in an alert works at once. No DOM here: the deploy tool imports addRows.

const FRESH_URL = "https://spirit-tracker-api.brennan-a53.workers.dev/fresh";
const WAIT_MS = 2500;

/** Rows by store, category and url: a known listing is updated, a new one added. A row's firstSeenAt only counts for a new listing. */
export function addRows(index, rows) {
	const keyOf = (r) => `${r.store}\0${r.category}\0${r.url}`;
	const waiting = new Map(rows.map((r) => [keyOf(r), r]));
	if (waiting.size === 0) return { patched: 0, added: 0 };
	let patched = 0;
	for (const old of index.items) {
		const row = waiting.get(keyOf(old));
		if (row === undefined) continue;
		waiting.delete(keyOf(old));
		if (row.rawSku === undefined) delete old.rawSku;
		const firstSeenAt = old.firstSeenAt || row.firstSeenAt;
		Object.assign(old, row, { firstSeenAt });
		patched++;
	}
	for (const row of waiting.values()) index.items.push({ updatedAt: "", ...row });
	index.count = index.items.length;
	index.countLive = index.items.filter((it) => !it.removed).length;
	return { patched, added: waiting.size };
}

/** [] when the API is slow or down: the page then shows what the site was built with. */
export async function fetchFreshRows() {
	const stop = new AbortController();
	const timer = setTimeout(() => stop.abort(), WAIT_MS);
	try {
		const res = await fetch(FRESH_URL, { cache: "no-store", signal: stop.signal });
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		return (await res.json()).rows;
	} catch (e) {
		console.warn(`[fresh] ${e.message}`);
		return [];
	} finally {
		clearTimeout(timer);
	}
}
