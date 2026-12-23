// viz/app/stats_page/charts.js
//
// The #/stats charts as SVG strings, drawn at the exact pixel width they are given (so text never scales).
// Phone first: everything that matters is printed on the chart; nothing depends on hover or a tap.

import { esc } from "../dom.js";

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const num = (v) => v.toLocaleString("en-CA");
export const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trim()}…` : s);
const signed = (v, d) => `${Number(v.toFixed(d)) > 0 ? "+" : Number(v.toFixed(d)) < 0 ? "-" : ""}${Math.abs(v).toFixed(d)}%`;
export const againstAverage = (v) => (Math.round(v) === 0 ? "Average price" : `${Math.abs(Math.round(v))}% ${v < 0 ? "cheaper" : "pricier"}`);
export function nearPrice(v) {
	const step = v < 200 ? 5 : v < 500 ? 10 : 25;
	return `$${num(Math.round(v / step) * step)}`;
}

const pen = document.createElement("canvas").getContext("2d");
export function textWidth(s, size, bold = false) {
	pen.font = `${bold ? "600 " : ""}${size}px ${getComputedStyle(document.body).fontFamily}`;
	return pen.measureText(s).width;
}

const svg = (w, h, body, label) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${body}</svg>`;

function ticks(lo, hi, most = 5) {
	const raw = (hi - lo) / most;
	const base = 10 ** Math.floor(Math.log10(raw));
	const step = [1, 2, 5, 10].map((x) => x * base).find((x) => (hi - lo) / x <= most);
	const out = [];
	for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(6)));
	return out;
}

/** Light 1-2-1 average, twice. Both ends stay exact, so the printed figure is always the real one. */
function smooth(values) {
	let v = values;
	for (let pass = 0; pass < 2; pass++) v = v.map((q, i) => (i === 0 || i === v.length - 1 ? q : (v[i - 1] + 2 * q + v[i + 1]) / 4));
	return v;
}

/** SVG path through the points as a curve that never overshoots them (monotone cubic). */
function curvePath(pts) {
	const slope = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0]));
	const tangent = pts.map((_, i) => {
		if (i === 0) return slope[0];
		if (i === pts.length - 1) return slope[i - 1];
		const [a, b] = [slope[i - 1], slope[i]];
		return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
	});
	let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
	for (let i = 1; i < pts.length; i++) {
		const [x0, y0] = pts[i - 1];
		const [x1, y1] = pts[i];
		const third = (x1 - x0) / 3;
		d += `C${(x0 + third).toFixed(1)} ${(y0 + third * tangent[i - 1]).toFixed(1)} ${(x1 - third).toFixed(1)} ${(y1 - third * tangent[i]).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
	}
	return d;
}

/** series: [{ label, color, values }], xs: position of each value from 0 to 1, xTicks: [[position, text]]. */
export function lineChart(w, h, { series, xs, xTicks, format, tickFormat, range = null }) {
	const last = xs.length - 1;
	const endLabel = (s) => `${format(s.values[last])} ${s.label}`;
	const L = 38;
	const R = Math.ceil(Math.max(...series.map((s) => textWidth(endLabel(s), 12)))) + 14;
	const T = 10;
	const B = 22;
	const all = series.flatMap((s) => s.values);
	let [lo, hi] = range ?? [Math.min(0, ...all), Math.max(0, ...all)];
	if (range === null) {
		if (hi - lo < 2) {
			lo -= 0.15;
			hi += 0.15;
		}
		const pad = (hi - lo) * 0.08;
		lo -= pad;
		hi += pad;
	}
	const x = (p) => L + p * (w - L - R);
	const y = (v) => T + ((hi - v) * (h - T - B)) / (hi - lo);
	const yTicks = ticks(lo, hi);
	const decimals = yTicks.some((t) => t % 1) ? 1 : 0;
	let g = yTicks
		.map((t) => `<line x1="${L}" x2="${w - R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--${t ? "border" : "dot"})" stroke-width="${t ? 1 : 1.5}"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${tickFormat(t, decimals)}</text>`)
		.join("");
	g += xTicks.map(([p, text]) => `<text x="${x(p)}" y="${h - 4}" text-anchor="middle">${text}</text>`).join("");

	// labels at the line ends, pushed apart to 16px
	const ends = series.map((s) => ({ s, at: y(s.values[last]) })).sort((a, b) => a.at - b.at);
	for (let i = 1; i < ends.length; i++) ends[i].at = Math.max(ends[i].at, ends[i - 1].at + 16);
	let floor = h - B;
	for (let i = ends.length - 1; i >= 0; i--) {
		ends[i].at = Math.min(ends[i].at, floor);
		floor = ends[i].at - 16;
	}
	for (const s of series) {
		const d = curvePath(smooth(s.values).map((v, i) => [x(xs[i]), y(v)]));
		g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round"/>`;
	}
	for (const { s, at } of ends) {
		const end = y(s.values[last]);
		g += `<path d="M${x(1)} ${end}L${w - R + 7} ${at}" stroke="${s.color}" stroke-width="1.25" fill="none"/><circle cx="${x(1)}" cy="${end}" r="4" fill="${s.color}" stroke="var(--panel)" stroke-width="1.5"/><text class="v" x="${w - R + 10}" y="${at + 4}">${esc(endLabel(s))}</text>`;
	}
	return svg(w, h, g, series.map(endLabel).join(", "));
}

export const percentTick = (t, d) => signed(t, d);
export const percentEnd = (v) => signed(v, 1);

/** rows: [{ label, gap: BC over Alberta %, agree: % of bottles that agree }]. Brighter = more of them agree. */
export function provinceBars(w, rows, twoSided) {
	const r = rows
		.map((x) => ({ ...x, cheaper: x.gap >= 0 ? 100 * (1 - 1 / (1 + x.gap / 100)) : x.gap }))
		.sort((a, b) => b.cheaper - a.cheaper);
	const top = 24;
	const rowH = 36;
	const h = r.length * rowH + top;
	const lo = Math.min(0, ...r.map((x) => x.cheaper));
	const hi = Math.max(...r.map((x) => x.cheaper));
	const left = Math.ceil(Math.max(...r.map((x) => textWidth(x.label, 14.5)))) + 12 + (lo < 0 ? 34 : 0);
	const k = (w - left - 44) / (hi - lo);
	const x0 = left - lo * k;
	let g = twoSided ? `<text x="${x0 - 6}" y="13" class="m" text-anchor="end">BC cheaper</text>` : "";
	g += `<text x="${x0 + (twoSided ? 6 : 0)}" y="13" class="m">Alberta cheaper</text><line x1="${x0}" x2="${x0}" y1="${top}" y2="${h}" stroke="var(--dot)" stroke-width="1.5"/>`;
	r.forEach((q, i) => {
		const y = top + i * rowH + 4;
		const len = Math.max(2, Math.abs(q.cheaper) * k);
		const bc = q.cheaper < 0;
		const strength = Math.round(30 + 70 * Math.max(0, Math.min(1, (q.agree - 50) / 50)));
		g += `<text class="v l" x="0" y="${y + 17}">${esc(q.label)}</text><rect x="${bc ? x0 - len : x0}" y="${y}" width="${len}" height="${rowH - 12}" rx="4" fill="color-mix(in srgb,var(--${bc ? "chart-bc" : "chart-ab"}) ${strength}%,var(--panel))"/><text class="v l b" x="${bc ? x0 - len - 5 : x0 + len + 6}" y="${y + 17}" text-anchor="${bc ? "end" : "start"}">${Math.abs(Math.round(q.cheaper))}%</text>`;
	});
	return svg(w, h, g, r.map((q) => `${q.label} ${Math.abs(Math.round(q.cheaper))}% cheaper in ${q.cheaper < 0 ? "BC" : "Alberta"}`).join(", "));
}

/** rows: [{ label, cost: { bc, ab, midBc, midAb } }]; curves run over a log price scale from $25 to $1,600. */
export function costCurves(w, rows) {
	const narrow = w < 500;
	const size = narrow ? 14 : 15;
	const L = Math.max(narrow ? 104 : 150, Math.ceil(Math.max(...rows.map((r) => textWidth(r.label, size, true)))) + 8);
	const R = 6;
	const amp = narrow ? 21 : 26;
	const rowH = 2 * amp + 44;
	const h = rows.length * rowH + 22;
	const A = Math.log(25);
	const span = Math.log(1600) - A;
	const n = rows[0].cost.bc.length;
	const x = (price) => L + ((Math.log(price) - A) / span) * (w - L - R);
	const xi = (i) => L + ((i + 0.5) / n) * (w - L - R);
	let g = [30, 100, 300, 1000]
		.map((v) => `<line x1="${x(v)}" x2="${x(v)}" y1="0" y2="${h - 20}" stroke="var(--border)"/><text class="m" x="${x(v)}" y="${h - 4}" text-anchor="middle">$${num(v)}</text>`)
		.join("");
	const notches = [];
	for (let v = 50; v <= 1000; v += v < 200 ? 25 : v < 500 ? 50 : 100) notches.push(v);
	rows.forEach(({ label, cost }, j) => {
		const y = j * rowH + 22 + amp;
		const peak = Math.max(...cost.ab, ...cost.bc);
		const area = (k, dir) => `M${xi(0)} ${y}${k.map((v, i) => `L${xi(i).toFixed(1)} ${(y - ((dir * v) / peak) * amp).toFixed(1)}`).join("")}L${xi(n - 1)} ${y}Z`;
		g += `<text class="v b" x="0" y="${y + 5}" style="font-size:${size}px">${esc(label)}</text><line x1="${Math.min(textWidth(label, size, true) + 10, L)}" x2="${w - R}" y1="${y}" y2="${y}" stroke="var(--dot)" stroke-opacity=".7"/><path d="${area(cost.bc, 1)}" fill="var(--chart-bc)" fill-opacity=".6"/><path d="${area(cost.ab, -1)}" fill="var(--chart-ab)" fill-opacity=".6"/>`;
		for (const v of notches) {
			const i = Math.floor(((Math.log(v) - A) / span) * n);
			if (Math.max(cost.ab[i], cost.bc[i]) <= peak * 0.03) continue;
			const q = v % 100 ? 3 : 6;
			g += `<line x1="${x(v).toFixed(1)}" x2="${x(v).toFixed(1)}" y1="${y - q}" y2="${y + q}" stroke="var(--text)" stroke-opacity="${v % 100 ? 0.55 : 0.85}"/>`;
		}
		for (const [v, color, up] of [[cost.midBc, "chart-bc", true], [cost.midAb, "chart-ab", false]]) {
			g += `<line x1="${x(v)}" x2="${x(v)}" y1="${y}" y2="${up ? y - amp - 2 : y + amp + 2}" stroke="var(--${color})" stroke-width="3"/><text class="v b halo" x="${x(v)}" y="${up ? y - amp - 6 : y + amp + 15}" text-anchor="middle" style="font-size:15px">${nearPrice(v)}</text>`;
		}
	});
	return svg(w, h, g, rows.map((r) => `${r.label}: BC ${nearPrice(r.cost.midBc)}, Alberta ${nearPrice(r.cost.midAb)}`).join("; "));
}

/** Squarified treemap: [{ v, ... }] -> the same rows with x, y, w, h. */
function treemap(items, x, y, w, h) {
	const out = [];
	const k = (w * h) / items.reduce((s, i) => s + i.v, 0);
	const left = items.map((i) => ({ ...i, a: i.v * k })).sort((p, q) => q.a - p.a);
	while (left.length) {
		const side = Math.min(w, h);
		let row = [];
		let best = Infinity;
		while (left.length) {
			const t = [...row, left[0]];
			const sum = t.reduce((q, i) => q + i.a, 0);
			const worst = Math.max(...t.map((i) => Math.max((side * side * i.a) / (sum * sum), (sum * sum) / (side * side * i.a))));
			if (worst > best) break;
			best = worst;
			row = t;
			left.shift();
		}
		const thick = row.reduce((q, i) => q + i.a, 0) / side;
		let o = 0;
		for (const i of row) {
			const len = i.a / thick;
			out.push(w >= h ? { ...i, x, y: y + o, w: thick, h: len } : { ...i, x: x + o, y, w: len, h: thick });
			o += len;
		}
		if (w >= h) {
			x += thick;
			w -= thick;
		} else {
			y += thick;
			h -= thick;
		}
	}
	return out;
}

/** rows: [name, size, bottles, typical price, % of shelf]. Green is cheap for this group, red pricey. */
export function brandMap(w, rows, byBottles) {
	const narrow = w < 500;
	const tiles = rows.slice(0, byBottles ? (narrow ? 40 : 60) : narrow ? 18 : 32);
	const h = byBottles ? 600 : narrow ? 420 : 500;
	const prices = rows.map((r) => r[3]).sort((a, b) => a - b);
	const lo = prices[Math.floor(prices.length * 0.1)];
	const hi = prices[Math.floor(prices.length * 0.9)];
	const mid = prices[prices.length >> 1];
	const shade = (p) => {
		const edge = p < mid ? lo : hi;
		const t = edge === mid ? 0 : Math.min(1, Math.log(p / mid) / Math.log(edge / mid));
		return `color-mix(in oklab,var(--map-${p < mid ? "low" : "high"}) ${Math.round(t * 100)}%,var(--map-mid))`;
	};
	let g = "";
	for (const c of treemap(tiles.map((r) => ({ name: r[0], v: r[1], price: r[3], share: r[4] })), 0, 0, w, h)) {
		const cw = Math.max(0, c.w - 2);
		const ch = Math.max(0, c.h - 2);
		const words = c.name.split(" ");
		const widest = (size) => Math.max(...words.map((q) => textWidth(q, size)));
		let size = Math.max(11, Math.min(14, Math.sqrt(cw * ch) / 8));
		while (size > 9.5 && widest(size) > cw - 9) size -= 0.5;
		const fitChars = Math.floor((cw - 10) / (size * 0.57));
		const chars = widest(size) <= cw - 9 ? Math.max(fitChars, ...words.map((q) => q.length)) : fitChars;
		const lines = [];
		for (const q of words) {
			if (lines.length && `${lines[lines.length - 1]} ${q}`.length <= chars) lines[lines.length - 1] += ` ${q}`;
			else lines.push(q);
		}
		const room = Math.floor((ch - 6) / (size * 1.15));
		const shown = Math.min(lines.length, Math.max(1, room - 1));
		const value = byBottles ? String(c.share) : `${c.share < 10 ? c.share.toFixed(1) : Math.round(c.share)}%`;
		const at = (i) => c.y + 4 + size * (1 + i * 1.15);
		g += `<rect x="${c.x}" y="${c.y}" width="${cw}" height="${ch}" rx="3" fill="${shade(c.price)}"/>`;
		if (chars < 4 || room < 1) continue;
		g += lines.slice(0, shown).map((q, i) => `<text class="t" x="${c.x + 6}" y="${at(i)}" style="font-size:${size}px;font-weight:${size > 13 ? 600 : 400}">${esc(cut(q, chars))}</text>`).join("");
		if (room > shown) g += `<text class="t" x="${c.x + 6}" y="${at(shown)}" style="fill-opacity:.85;font-size:${Math.max(11, size * 0.85)}px">${value}</text>`;
	}
	const ramp = `<div class="statsRamp">${nearPrice(lo)}<i style="background:linear-gradient(90deg,var(--map-low),var(--map-mid),var(--map-high))"></i>${nearPrice(hi)}${byBottles ? '<span class="end">Bottles in stock</span>' : ""}</div>`;
	return ramp + svg(w, h, g, tiles.slice(0, 12).map((r) => `${r[0]} ${r[4]}${byBottles ? "" : "%"}`).join(", "));
}

/** rows: [{ id, label, region, bottles, price: % against average, only: bottles sold nowhere else, picked }]. */
export function storeScatter(w, h, rows) {
	const narrow = w < 500;
	const L = 44;
	const R = 6;
	const T = 26;
	const B = 44;
	const reach = Math.min(22, Math.max(...rows.map((r) => Math.abs(r.price))) + 3);
	const counts = rows.map((r) => r.bottles).sort((a, b) => a - b);
	const y0 = Math.log(counts[0] * 0.8);
	const y1 = Math.log(counts[counts.length - 1] * 1.25);
	const X = (v) => L + ((reach - Math.max(-reach, Math.min(reach, v))) / (2 * reach)) * (w - L - R);
	const Y = (v) => T + ((y1 - Math.log(v)) / (y1 - y0)) * (h - T - B);
	const cx = X(0);
	const cy = Y(counts[counts.length >> 1]);
	const right = w - R;
	const low = h - B;
	const box = (x, y, x2, y2, color, o) => `<rect x="${x}" y="${y}" width="${x2 - x}" height="${y2 - y}" fill="var(--${color})" opacity="${o}"/>`;
	let g = box(L, T, cx, cy, "dot", 0.08) + box(cx, T, right, cy, "map-low", 0.22) + box(L, cy, cx, low, "map-high", 0.18) + box(cx, cy, right, low, "dot", 0.08);
	g += `<line x1="${cx}" x2="${cx}" y1="${T}" y2="${low}" stroke="var(--dot)" stroke-width="1.5"/><line x1="${L}" x2="${right}" y1="${cy}" y2="${cy}" stroke="var(--dot)" stroke-width="1.5"/>`;
	for (const [text, x, y, anchor] of [["Pricey, big selection", L, T - 9, "start"], ["Cheap, big selection", right, T - 9, "end"], ["Pricey, small selection", L, low + 16, "start"], ["Cheap, small selection", right, low + 16, "end"]]) {
		g += `<text class="v b" x="${x}" y="${y}" text-anchor="${anchor}">${text}</text>`;
	}
	for (const t of (narrow ? [-10, 10] : [-20, -10, 10, 20]).filter((v) => Math.abs(v) < reach - 1)) {
		g += `<line x1="${X(t)}" x2="${X(t)}" y1="${low}" y2="${low - 5}" stroke="var(--dot)"/><text x="${X(t)}" y="${low + 34}" text-anchor="middle">${Math.abs(t)}% ${t < 0 ? "cheaper" : "pricier"}</text>`;
	}
	g += `<text x="${cx}" y="${low + 34}" text-anchor="middle">average</text><text x="0" y="${T + 4}">Bottles</text>`;
	for (const t of [3, 5, 10, 20, 30, 100, 300, 1000, 3000]) {
		if ((t === 5 || t === 20) && y1 >= 4.5) continue;
		if (Math.log(t) <= y0 || Math.log(t) >= y1 || Y(t) < T + 16) continue;
		g += `<text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end">${num(t)}</text>`;
	}

	const radius = (r) => 3 + Math.sqrt(r.only) * (narrow ? 0.6 : 0.85);
	const taken = [];
	const dots = [];
	for (const r of [...rows].sort((a, b) => radius(b) - radius(a))) {
		const q = radius(r);
		const x = X(r.price);
		const y = Y(r.bottles);
		g += `<circle cx="${x}" cy="${y}" r="${q.toFixed(1)}" fill="var(--chart-${r.region})" fill-opacity="${r.picked ? 1 : 0.38}" stroke="var(--panel)" stroke-width="1.5" data-tip="${esc(`<b>${esc(r.label)}</b><br>${num(r.bottles)} bottles<br>${againstAverage(r.price)}<br>${num(r.only)} sold nowhere else`)}"/>`;
		const area = [x - q, y - q, x + q, y + q];
		dots.push([r.id, ...area]);
		if (r.picked) taken.push(area);
	}

	// Labels: every highlighted store, plus the extremes where there is room
	const by = (f) => [...rows].sort((a, b) => f(b) - f(a));
	const extremes = new Set([...by((r) => -r.price).slice(0, 3), ...by((r) => r.price).slice(0, 2), ...by((r) => r.bottles).slice(0, 3), ...by((r) => r.only).slice(0, 3)].map((r) => r.id));
	const labelled = by((r) => r.bottles).filter((r) => r.picked).concat(by((r) => r.bottles).filter((r) => !r.picked && extremes.has(r.id)));
	for (const r of labelled) {
		const text = cut(r.label, 22);
		const tw = textWidth(text, r.picked ? 12 : 11, r.picked) + 2;
		const x = X(r.price);
		const y = Y(r.bottles);
		const q = radius(r) + 4;
		const tries = [[x + q, "start", 0], [x - q, "end", 0]];
		for (const d of [q + 6, q + 12, q + 20, q + 28, q + 36, q + 46, q + 58, q + 70, q + 84, q + 100]) {
			for (const e of [-d, d]) tries.push([x + 8, "start", e], [x - 8, "end", e], [x + tw / 2, "end", e]);
		}
		for (const [px, anchor, dy] of tries.slice(0, r.picked ? tries.length : 8)) {
			const a = anchor === "start" ? [px, y + dy - 7, px + tw, y + dy + 7] : [px - tw, y + dy - 7, px, y + dy + 7];
			if (a[0] < L || a[2] > w + 2 || a[1] < T || a[3] > low) continue;
			if (taken.some((z) => a[0] < z[2] && a[2] > z[0] && a[1] < z[3] && a[3] > z[1])) continue;
			if (!r.picked && dots.some((z) => z[0] !== r.id && a[0] < z[3] && a[2] > z[1] && a[1] + 3 < z[4] && a[3] - 3 > z[2])) continue;
			taken.push(a);
			if (Math.abs(dy) > q + 4) g += `<line x1="${x}" y1="${y}" x2="${px}" y2="${y + dy + (dy < 0 ? 5 : -5)}" stroke="var(--text)" stroke-opacity=".6"/>`;
			g += `<text class="halo${r.picked ? " v b picked" : ""}" x="${px}" y="${y + dy + 4}" text-anchor="${anchor}">${esc(text)}</text>`;
			break;
		}
	}
	return `<div class="statsScatter">${svg(w, h, g, "Stores by price against average and number of bottles")}</div>`;
}
