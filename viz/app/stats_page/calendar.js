// viz/app/stats_page/calendar.js
//
// January to December heat calendar: one line per store, one cell per week. On phones the store name sits above its line.

import { esc } from "../dom.js";
import { MONTHS } from "./charts.js";
import { DAY, ms, slot, yearDay, foldYears } from "./year.js";

/**
 * rows: [{ label, events: [{ from, to, strength, tip }], pending: [dates], first }], drawn in the order given.
 * ends: [text at the pale end of the colour scale, text at the strong end]; faint: strength of the palest square.
 */
export function calendar(w, room, { rows, asof, ends, faint }) {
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
	// "Today" needs an end line too: without one its area runs to the end of the year, and left:% is measured on that
	const edge = now > 44 ? " late" : now < 3 ? " early" : ""; // the "Today" tag would run off the side
	const ramp = `<div class="statsRamp">${ends[0]}<i style="background:linear-gradient(90deg,rgba(var(--heat),${faint}),rgb(var(--heat)))"></i>${ends[1]}</div>`;

	if (w >= 570) {
		const label = Math.min(w < 850 ? 178 : 215, Math.max(...lines.map((r) => r.label.length)) * 8 + 10);
		return `${ramp}<div class="statsCal wide" style="grid-template-columns:${label}px repeat(52,minmax(0,1fr))"><span class="l"></span>${month.map((m) => `<span class="m">${m}</span>`).join("")}${lines
			.map((r) => `<span class="l">${esc(r.label)}</span>${month.map((_, i) => cell(r, i)).join("")}`)
			.join("")}<span class="now${edge}" style="grid-column:${now + 2} / ${now + 3};left:${intoWeek}%"><b>Today</b></span></div>`;
	}
	// a line is its name (18px) plus cells; the ramp, the months and "Today" take 66px
	const cellH = Math.max(10, Math.min(24, (room - 66) / lines.length - 25));
	return `${ramp}<div class="statsCal slim" style="--cell-h:${cellH.toFixed(1)}px">${month.map((m) => `<span class="m">${m}</span>`).join("")}${lines
		.map((r) => `<span class="l">${esc(r.label)}</span>${month.map((_, i) => cell(r, i)).join("")}`)
		.join("")}<span class="now${edge}" style="grid-column:${now + 1} / ${now + 2};left:${intoWeek}%"><b>Today</b></span></div>`;
}
