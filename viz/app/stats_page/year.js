// viz/app/stats_page/year.js
//
// Folds every tracked year onto one January to December of 52 weekly slots, for the Sales and Rare calendars.
// Pure functions; tested by tools/check_stats.mjs.

export const DAY = 864e5;
export const ms = (iso) => Date.parse(`${iso}T00:00:00Z`);

/** Day of a 365-day year, so a date keeps its slot in leap years (29 Feb counts as the 28th). */
export function yearDay(t) {
	const d = new Date(t);
	const m = d.getUTCMonth();
	const day = m === 1 ? Math.min(28, d.getUTCDate()) : d.getUTCDate();
	return (Date.UTC(2025, m, day) - Date.UTC(2025, 0, 1)) / DAY;
}
export const slot = (t) => Math.min(51, Math.floor(yearDay(t) / 7));

/**
 * 52 strengths from 0 to 1, or null where no year has watched that week yet. Each slot is the mean over the years that did, so a
 * sale that lands a week later than last year shows at half strength in both weeks.
 * events: [{ from, to, strength }] · pending: dates of cuts not settled yet, unknown rather than "no sale".
 */
export function foldYears(events, pending, first, asof) {
	const key = (t) => new Date(t).getUTCFullYear() * 52 + slot(t);
	const end = ms(asof);
	const watched = new Map();
	for (let t = ms(first); t <= end; t += DAY) watched.set(key(t), (watched.get(key(t)) || 0) + 1);
	const weeks = new Map();
	for (const [k, n] of watched) if (n >= 7) weeks.set(k, 0); // a week counts only once watched in full
	for (const p of pending) for (let t = ms(p); t <= end; t += DAY) weeks.delete(key(t));
	for (const e of events) {
		for (let t = ms(e.from); t <= ms(e.to); t += DAY) weeks.set(key(t), Math.max(weeks.get(key(t)) || 0, e.strength));
	}
	return Array.from({ length: 52 }, (_, s) => {
		const years = [...weeks].filter(([k]) => k % 52 === s).map(([, v]) => v);
		return years.length === 0 ? null : years.reduce((a, b) => a + b, 0) / years.length;
	});
}
