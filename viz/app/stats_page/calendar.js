// viz/app/stats_page/calendar.js
//
// January to December heat calendar: one line per store or bottle, one square per week. Phones get it turned on its side.

import { esc } from "../dom.js";
import { MONTHS, cut } from "./charts.js";
import { DAY, ms, slot, yearDay, foldYears } from "./year.js";

/**
 * rows: [{ label, events: [{ from, to, strength, tip }], pending: [dates], first }], drawn in the order given.
 * ends: [text at the pale end of the colour scale, text at the strong end]; faint: strength of the palest square.
 */
export function calendar(w, { rows, asof, ends, faint }) {
	const now = slot(ms(asof));
	const intoWeek = 100 * Math.min(1, (yearDay(ms(asof)) - now * 7 + 0.5) / 7);
	const lines = rows.map((r) => ({ ...r, year: foldYears(r.events, r.pending, r.first, asof) }));
	const inSlot = (e, i) => {
		for (let t = ms(e.from); t <= ms(e.to); t += DAY) if (slot(t) === i) return true;
		return false;
	};
	const cell = (r, i) => {
		const v = r.year[i];
		if (v === null) return '<span class="none"></span>';
		if (v === 0) return "<span></span>";
		const tips = r.events.filter((e) => inSlot(e, i)).map((e) => `<br>${e.tip}`);
		return `<span style="background:rgba(var(--heat),${v.toFixed(2)})" data-tip="${esc(`<b>${esc(r.label)}</b>${tips.join("")}`)}"></span>`;
	};
	const month = Array(52).fill("");
	MONTHS.forEach((m, i) => {
		month[slot(Date.UTC(2025, i, 1))] = m;
	});
	const ramp = `<div class="statsRamp">${ends[0]}<i style="background:linear-gradient(90deg,rgba(var(--heat),${faint}),rgb(var(--heat)))"></i>${ends[1]}</div>`;

	if (w >= 570) {
		const label = Math.min(w < 850 ? 178 : 215, Math.max(...lines.map((r) => r.label.length)) * 8 + 10);
		return `${ramp}<div class="statsCal wide" style="grid-template-columns:${label}px repeat(52,minmax(0,1fr))"><span class="l"></span>${month.map((m) => `<span class="m">${m}</span>`).join("")}${lines
			.map((r) => `<span class="l">${esc(r.label)}</span>${month.map((_, i) => cell(r, i)).join("")}`)
			.join("")}<span class="now" style="grid-column:${now + 2};left:${intoWeek}%"><b>Today</b></span></div>`;
	}
	const size = Math.min(18, (w - 32) / lines.length - 2).toFixed(1);
	const short = (s) => cut(s.replace(/ (The )?Wine (Market|Spirits Beer)| Liquor( Store)?$/g, ""), 16);
	return `${ramp}<div class="statsCal tall" style="grid-template-columns:30px repeat(${lines.length},${size}px);grid-template-rows:128px repeat(52,${size}px)"><span class="h"></span>${lines
		.map((r) => `<span class="h"><em>${esc(short(r.label))}</em></span>`)
		.join("")}${month.map((m, i) => `<span class="m">${m}</span>${lines.map((r) => cell(r, i)).join("")}`).join("")}<span class="now" style="grid-row:${now + 2};top:${intoWeek}%"><b>Today</b></span></div>`;
}
