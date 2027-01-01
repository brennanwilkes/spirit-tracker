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

/** Light 1-2-1 average, `passes` times. Both ends stay exact, and so does a flat tail, so the printed figure is always the real one. */
function smooth(values, passes) {
	const flat = values.indexOf(values[values.length - 1]);
	if (values.slice(flat).every((q) => q === values[flat])) return [...smoothAll(values.slice(0, flat + 1), passes), ...values.slice(flat + 1)];
	return smoothAll(values, passes);
}
function smoothAll(values, passes) {
	let v = values;
	for (let pass = 0; pass < passes; pass++) v = v.map((q, i) => (i === 0 || i === v.length - 1 ? q : (v[i - 1] + 2 * q + v[i + 1]) / 4));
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

/**
 * Places the line labels on the plot, each beside its own line and as near its right end as fits.
 * lines: [{ text, at: x -> y }]. Returns [{ x, y }] for left-aligned text.
 */
function floatLabels(lines, { left, right, top, bottom, size }) {
	const H = size + 3;
	const STEP = 6;
	const spots = Math.floor((right - left) / STEP);
	const heights = lines.map((l) => Array.from({ length: spots + 1 }, (_, k) => l.at(right - k * STEP))); // from the right end leftwards
	const choices = lines.map((line, i) => {
		const tw = textWidth(line.text, size, true) + 11; // with its colour dot
		const wide = Math.ceil(tw / STEP);
		const out = [{ x: left, x2: left + tw, y: top, cost: 1e6 }]; // only when nothing fits
		for (let k = 0; k + wide <= spots; k += 2) {
			for (let y = top; y + H <= bottom; y += 3) {
				const gap = (ys, n) => {
					let sum = 0;
					for (let q = k; q < k + n; q++) sum += Math.max(y - ys[q], ys[q] - y - H, 0);
					return sum / n;
				};
				const end = Math.ceil(wide * 0.4); // the eye follows a name to the line next to its right end
				const mine = gap(heights[i], end);
				let cost = k * STEP * 0.2 + mine * 1.5;
				heights.forEach((ys, j) => {
					for (let q = k; q <= k + wide; q++) if (ys[q] > y - 2 && ys[q] < y + H + 2) cost += j === i ? 4 : 6;
					if (j !== i && gap(ys, end) < mine) cost += 60; // reads as that line's name
				});
				out.push({ x: right - k * STEP - tw, x2: right - k * STEP, y, cost });
			}
		}
		return out;
	});
	const clash = (a, b) => a.x < b.x2 + 6 && a.x2 + 6 > b.x && a.y < b.y + H && a.y + H > b.y;
	// one label at a time gets stuck when two should swap, so several orders are tried and the best result kept
	const order = lines.map((_, i) => i).sort((a, b) => heights[a][0] - heights[b][0]);
	const tries = order.flatMap((_, n) => [[...order.slice(n), ...order.slice(0, n)], [...order.slice(n), ...order.slice(0, n)].reverse()]).map((turns) => {
		const at = [];
		for (let round = 0; round < 4; round++) {
			for (const i of turns) {
				const others = at.filter((p, j) => j !== i && p !== undefined);
				let best = Infinity;
				let spot;
				for (const q of choices[i]) {
					if (q.cost >= best) continue;
					const cost = q.cost + 4000 * others.filter((p) => clash(p, q)).length;
					if (cost < best) [best, spot] = [cost, q];
				}
				at[i] = spot;
			}
		}
		const cost = at.reduce((sum, p, i) => sum + p.cost + 4000 * at.filter((q, j) => j > i && clash(p, q)).length, 0);
		return { at, cost };
	});
	const picked = tries.reduce((a, b) => (b.cost < a.cost ? b : a)).at;
	return picked.map((p) => ({ x: p.x, y: p.y + size }));
}

/**
 * at: the gridlines. notches: a short upright mark where a line reaches its last value.
 * series: [{ label, color, values, dashed }], xs: position of each value from 0 to 1, xTicks: [[position, text]].
 * ceiling: the top gridline's label, written out above it in place of its tick.
 */
export function lineChart(w, h, { series, xs, xTicks, format, tickFormat, range = null, ceiling = null, at: gridAt = null, notches = false, nameFirst = false }) {
	const last = xs.length - 1;
	const endLabel = (s) => (nameFirst ? `${s.label} ${format(s.values[last], s)}` : `${format(s.values[last], s)} ${s.label}`);
	const T = ceiling === null ? 10 : 22;
	const B = 22;
	const R = 5;
	const all = series.flatMap((s) => s.values);
	let [lo, hi] = range ?? [Math.min(0, ...all), Math.max(0, ...all)];
	if (range === null) {
		if (hi - lo < 2) {
			lo -= 0.15;
			hi += 0.15;
		}
		const pad = (hi - lo) * 0.1;
		lo -= pad;
		hi += pad;
	}
	const yTicks = gridAt === null ? ticks(lo, hi) : gridAt.filter((t) => t >= lo && t <= hi);
	const decimals = yTicks.some((t) => t % 1) ? 1 : 0;
	const L = Math.ceil(Math.max(...yTicks.map((t) => textWidth(tickFormat(t, decimals), 11)))) + 7;
	const x = (p) => L + p * (w - L - R);
	const y = (v) => T + ((hi - v) * (h - T - B)) / (hi - lo);
	let g = yTicks
		.map((t) => `<line x1="${L}" x2="${w}" y1="${y(t)}" y2="${y(t)}" stroke="var(--${t ? "border" : "dot"})" stroke-width="${t ? 1 : 1.5}"/>${ceiling !== null && t === hi ? `<text class="m" x="0" y="${y(t) - 7}">${ceiling}</text>` : `<text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${tickFormat(t, decimals)}</text>`}`)
		.join("");
	g += xTicks
		.map(([p, text]) => {
			const half = textWidth(text, 11) / 2;
			const anchor = x(p) + half > w ? "end" : "middle";
			return `<text x="${anchor === "end" ? w : x(p)}" y="${h - 4}" text-anchor="${anchor}">${text}</text>`;
		})
		.join("");

	const lines = series.map((s) => {
		const pts = smooth(s.values.map(y), gridAt === null ? 2 : 5).map((v, i) => [x(xs[i]), v]);
		const at = (px) => {
			const i = Math.max(1, pts.findIndex((p) => p[0] >= px - 1e-6));
			const [a, b] = [pts[i - 1], pts[i]];
			return a[1] + ((b[1] - a[1]) * Math.max(0, px - a[0])) / (b[0] - a[0]);
		};
		return { pts, at, text: endLabel(s) };
	});
	series.forEach((s, i) => {
		g += `<path d="${curvePath(lines[i].pts)}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round"${s.dashed ? ' stroke-dasharray="6 5"' : ""}/><circle cx="${x(1)}" cy="${y(s.values[last])}" r="4" fill="${s.color}" stroke="var(--panel)" stroke-width="1.5"/>`;
	});
	if (notches) {
		for (const s of series) {
			const flat = s.values.indexOf(s.values[last]);
			if (flat > 0 && flat < last) g += `<line x1="${x(xs[flat])}" x2="${x(xs[flat])}" y1="${y(s.values[last]) - 5}" y2="${y(s.values[last]) + 5}" stroke="${s.color}" stroke-width="2"/>`;
		}
	}
	const size = 12.5;
	floatLabels(lines, { left: L, right: x(1), top: ceiling === null ? 0 : T, bottom: h - B, size }).forEach((p, i) => {
		g += `<circle cx="${p.x + 4}" cy="${p.y - 4}" r="4" fill="${series[i].color}" stroke="var(--panel)" stroke-width="3" paint-order="stroke"/><text class="v b halo" x="${p.x + 11}" y="${p.y}" style="font-size:${size}px">${esc(endLabel(series[i]))}</text>`;
	});
	return svg(w, h, g, series.map(endLabel).join(", "));
}

export const percentTick = (t, d) => signed(t, d);
export const percentEnd = (v) => signed(v, 1);

/** rows: [{ label, gap: BC over Alberta %, agree: % of bottles that agree }]. Brighter = more of them agree. */
export function provinceBars(w, room, rows, twoSided) {
	const r = rows
		.map((x) => ({ ...x, cheaper: x.gap >= 0 ? 100 * (1 - 1 / (1 + x.gap / 100)) : x.gap }))
		.sort((a, b) => b.cheaper - a.cheaper);
	const top = 24;
	const rowH = Math.max(22, Math.min(42, (room - top) / r.length));
	const gap = rowH < 32 ? 6 : 12;
	const h = r.length * rowH + top;
	const lo = Math.min(0, ...r.map((x) => x.cheaper));
	const hi = Math.max(...r.map((x) => x.cheaper));
	const left = Math.ceil(Math.max(...r.map((x) => textWidth(x.label, 14.5)))) + 12 + (lo < 0 ? 34 : 0);
	const k = (w - left - 44) / (hi - lo);
	const x0 = left - lo * k;
	let g = twoSided ? `<text x="${x0 - 6}" y="13" class="m" text-anchor="end">BC cheaper</text>` : "";
	g += `<text x="${x0 + (twoSided ? 6 : 0)}" y="13" class="m">Alberta cheaper</text><line x1="${x0}" x2="${x0}" y1="${top}" y2="${h}" stroke="var(--dot)" stroke-width="1.5"/>`;
	r.forEach((q, i) => {
		const y = top + i * rowH + gap / 3;
		const text = y + (rowH - gap) / 2 + 5;
		const len = Math.max(2, Math.abs(q.cheaper) * k);
		const bc = q.cheaper < 0;
		const strength = Math.round(30 + 70 * Math.max(0, Math.min(1, (q.agree - 50) / 50)));
		g += `<text class="v l" x="0" y="${text}">${esc(q.label)}</text><rect x="${bc ? x0 - len : x0}" y="${y}" width="${len}" height="${rowH - gap}" rx="4" fill="color-mix(in srgb,var(--${bc ? "chart-bc" : "chart-ab"}) ${strength}%,var(--panel))"/><text class="v l b" x="${bc ? x0 - len - 5 : x0 + len + 6}" y="${text}" text-anchor="${bc ? "end" : "start"}">${Math.abs(Math.round(q.cheaper))}%</text>`;
	});
	return svg(w, h, g, r.map((q) => `${q.label} ${Math.abs(Math.round(q.cheaper))}% cheaper in ${q.cheaper < 0 ? "BC" : "Alberta"}`).join(", "));
}

/** How far each dot (sorted x) sits off its line: only as far as it takes to clear its neighbours, never past `room`. */
function stackDots(xs, r, room) {
	const near = 1.75 * r;
	const steps = [0];
	for (let o = 0.5; o <= room; o += 0.5) steps.push(-o, o);
	const out = [];
	for (const x of xs) {
		const close = out.filter((q) => x - q.x < near);
		const gap = (o) => Math.min(near, ...close.map((q) => Math.hypot(x - q.x, o - q.y)));
		out.push({ x, y: steps.reduce((best, o) => (gap(o) > gap(best) + 0.01 ? o : best), 0) });
	}
	return out;
}

/**
 * rows: [{ label, cost: { bc: { mid, prices }, ab } }]. Per row every bottle is a dot on one log price scale, BC over Alberta;
 * a line through each side's dots carries a tag with the typical price.
 */
export function costDots(w, room, rows) {
	const narrow = w < 560;
	const top = 24;
	const axis = 22;
	const rowH = Math.max(106, Math.min(116, (room - top - axis) / rows.length)); // the page scrolls rather than squeeze these
	const h = top + rows.length * rowH + axis;
	const r = narrow ? 2.8 : 3.2;
	const tagW = 44;
	const tagH = 18;
	const half = narrow ? 24 : 26; // height of one side's dots
	const nameSize = narrow ? 14.5 : 15.5;
	const all = rows.flatMap(({ cost }) => [...cost.bc.prices, ...cost.ab.prices]);
	const lo = Math.log(Math.min(...all));
	const hi = Math.log(Math.max(...all));
	// each name only has to clear its own row's dots: the long names belong to the dear rows, which start further right
	const L = Math.ceil(
		Math.max(
			...rows.map(({ label, cost }) => {
				const at = (Math.log(Math.min(...cost.bc.prices, ...cost.ab.prices)) - lo) / (hi - lo);
				return (textWidth(label, nameSize, true) + (narrow ? 8 : 16) - at * (w - 2 * r)) / (1 - at);
			}),
		),
	);
	const x = (price) => L + r + ((Math.log(price) - lo) / (hi - lo)) * (w - L - 2 * r);
	let g = '<circle cx="5" cy="8" r="4.5" fill="var(--chart-bc)"/><text class="v b" x="14" y="12">BC</text><circle cx="47" cy="8" r="4.5" fill="var(--chart-ab)"/><text class="v b" x="56" y="12">Alberta</text>';
	for (const v of [50, 100, 200, 400, 800]) {
		g += `<line x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${h - axis + 4}" stroke="var(--border)"/><text class="m" x="${x(v)}" y="${h - 4}" text-anchor="middle">$${num(v)}</text>`;
	}
	rows.forEach(({ label, cost }, i) => {
		const y = top + i * rowH;
		const c = y + rowH / 2;
		if (i > 0) g += `<line x1="0" x2="${w}" y1="${y}" y2="${y}" stroke="var(--border)"/>`;
		for (const [k, s] of [["bc", -1], ["ab", 1]]) {
			const { mid, prices } = cost[k];
			const line = c + s * (half / 2 + 0.5);
			const end = c + s * (half + 1);
			const px = x(mid);
			const tag = Math.max(L + tagW / 2, Math.min(w - tagW / 2, px));
			const tagY = s < 0 ? end - tagH : end;
			const dots = stackDots(prices.map(x), r, half / 2 - r).map((q) => `<circle cx="${q.x.toFixed(1)}" cy="${(line + q.y).toFixed(1)}" r="${r}" opacity=".75"/>`);
			g += `<g fill="var(--chart-${k})">${dots.join("")}<rect x="${px - 1.5}" y="${Math.min(c + s * 0.5, end)}" width="3" height="${half + 0.5}" stroke="var(--panel)" stroke-width="1.5" paint-order="stroke"/>`;
			g += `<rect x="${tag - tagW / 2}" y="${tagY}" width="${tagW}" height="${tagH}" rx="4"/></g><text class="tag ${k}" x="${tag}" y="${tagY + tagH / 2 + 4.6}" text-anchor="middle">${nearPrice(mid)}</text>`;
		}
		g += `<text class="v b halo" x="0" y="${c}" dominant-baseline="central" style="font-size:${nameSize}px">${esc(label)}</text>`;
	});
	return svg(w, h, g, rows.map((q) => `${q.label}: BC ${nearPrice(q.cost.bc.mid)}, Alberta ${nearPrice(q.cost.ab.mid)}`).join("; "));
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

/**
 * rows: [name, size, bottles, typical price, % of shelf]. Green is cheap, grey is `fair` ($10 per year of age in the age groups), or the
 * group's middle price when there is none, and red is pricey. A tile carries data-find for the search page.
 */
export function brandMap(w, h, rows, byBottles, fair) {
	const narrow = w < 500;
	const tiles = rows.slice(0, byBottles ? (narrow ? 40 : 60) : narrow ? 18 : 32);
	const sorted = tiles.map((r) => r[3]).sort((a, b) => a - b);
	const mid = fair === undefined ? sorted[sorted.length >> 1] : fair;
	const lo = Math.min(mid * 0.75, sorted[Math.floor(sorted.length * 0.1)]);
	const hi = Math.max(mid * 1.33, sorted[Math.floor(sorted.length * 0.9)]);
	const shade = (p) => {
		const t = Math.min(1, Math.log(p / mid) / Math.log((p < mid ? lo : hi) / mid));
		return `color-mix(in oklab,var(--map-${p < mid ? "low" : "high"}) ${Math.round(t * 100)}%,var(--map-mid))`;
	};
	let g = "";
	for (const c of treemap(tiles.map((r) => ({ name: r[0], v: r[1], price: r[3], share: r[4], find: r[5] })), 0, 0, w, h)) {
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
		const figure = byBottles ? String(c.share) : `${c.share < 10 ? c.share.toFixed(1) : Math.round(c.share)}%${c.name === tiles[0][0] ? " of stock" : ""}`;
		const at = (i) => c.y + 4 + size * (1 + i * 1.15);
		g += `<g class="find" data-find="${esc(c.find)}"><rect x="${c.x}" y="${c.y}" width="${cw}" height="${ch}" rx="3" fill="${shade(c.price)}"/>`;
		if (chars < 4 || room < 1) {
			g += "</g>";
			continue;
		}
		g += lines.slice(0, shown).map((q, i) => `<text class="t" x="${c.x + 6}" y="${at(i)}" style="font-size:${size}px;font-weight:${size > 13 ? 600 : 400}">${esc(cut(q, chars))}</text>`).join("");
		if (room > shown) g += `<text class="t" x="${c.x + 6}" y="${at(shown)}" style="fill-opacity:.85;font-size:${Math.max(11, size * 0.85)}px">${figure}</text>`;
		g += "</g>";
	}
	const ramp = `<div class="statsRamp">${nearPrice(lo)}<i style="background:linear-gradient(90deg,var(--map-low),var(--map-mid),var(--map-high))"></i>${nearPrice(hi)}${byBottles ? '<span class="end">Bottles</span>' : ""}</div>`;
	return ramp + svg(w, h, g, tiles.slice(0, 12).map((r) => `${r[0]} ${r[4]}${byBottles ? "" : "%"}`).join(", "));
}

/** rows: [{ id, label, region, bottles, price: % against average, only: bottles of the shown kind sold nowhere else, picked }]. */
export function storeScatter(w, h, rows) {
	const narrow = w < 500;
	const L = 0;
	const R = 0;
	const T = 24;
	const B = 40;
	// the scale covers most stores; the few beyond it sit on the edge
	const far = rows.map((r) => Math.abs(r.price)).sort((a, b) => a - b);
	const reach = Math.max(5, Math.ceil(far[Math.floor((far.length - 1) * (narrow ? 0.82 : 0.95))]));
	const counts = rows.map((r) => r.bottles).sort((a, b) => a - b);
	const y0 = Math.log(counts[Math.floor(counts.length * 0.04)] * 0.8);
	const y1 = Math.log(counts[Math.ceil((counts.length - 1) * 0.98)] * 1.25);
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
	for (const [x, anchor, text] of [[L, "start", `${reach}%+ pricier`], [cx, "middle", "average price"], [right, "end", `${reach}%+ cheaper`]]) g += `<text x="${x}" y="${low + 33}" text-anchor="${anchor}">${text}</text>`;
	const marks = [];
	const taken = [];
	for (const t of [3000, 1000, 300, 100, 30, 20, 10, 5, 3]) {
		if ((t === 5 || t === 20) && y1 >= 4.5) continue;
		if (Math.log(t) <= y0 || Math.log(t) >= y1 || Y(t) < T + 16) continue;
		marks.push(t);
		g += `<line x1="${L}" x2="${right}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--dot)" stroke-opacity=".25"/><text x="${L + 22}" y="${Y(t) - 4}" class="halo">${num(t)}${marks.length === 1 ? " bottles" : ""}</text>`;
		taken.push([L + 20, Y(t) - 15, L + (marks.length === 1 ? 92 : 48), Y(t) - 2]);
	}

	// sized against the most any store has of this kind, by radius so that counts are told apart at a glance;
	// when no store has more than 2 they are all the same
	const most = Math.max(...rows.map((r) => r.only));
	const big = narrow ? 16 : 20;
	const radius = (r) => (most <= 2 ? (narrow ? 6 : 7) : 2.5 + (r.only / Math.max(most, 10)) * (big - 2.5));
	const within = (v, a, b) => Math.max(a, Math.min(b, v));
	const spot = (r) => [within(X(r.price), L + radius(r), right - radius(r)), within(Y(r.bottles), T + radius(r), low - radius(r))];
	const dots = [];
	let notes = ""; // "!" and "?" (app/store_status.js), over every circle
	for (const r of [...rows].sort((a, b) => radius(b) - radius(a))) {
		const q = radius(r);
		const [x, y] = spot(r);
		g += `<circle cx="${x}" cy="${y}" r="${q.toFixed(1)}" fill="var(--chart-${r.region})" fill-opacity="${r.picked ? 1 : 0.38}" stroke="var(--panel)" stroke-width="1.5" data-tip="${esc(`<b>${esc(r.label)}</b><br>${num(r.bottles)} bottles<br>${againstAverage(r.price)}<br>${num(r.only)} sold nowhere else${r.note === null ? "" : `<br>${r.note.text}`}`)}"/>`;
		if (r.note !== null) {
			// in the circle, or beside one too small to hold it
			const size = q >= 6 ? Math.min(14, 1.6 * q) : 11;
			const side = x + q + 8 > right ? -1 : 1;
			const mx = q >= 6 ? x : x + side * (q + 4);
			const look = q < 6 ? "mark halo" : r.picked ? `tag ${r.region}` : "mark";
			notes += `<text class="${look}" x="${mx}" y="${y + size * 0.36}" style="font-size:${size.toFixed(1)}px" text-anchor="middle" pointer-events="none">${r.note.mark}</text>`;
			if (q < 6) taken.push([mx - 4, y - 6, mx + 4, y + 6]);
		}
		const area = [x - q, y - q, x + q, y + q];
		dots.push([r.id, ...area]);
		if (r.picked) taken.push(area);
	}

	// Labels: every highlighted store, plus the extremes where there is room
	const by = (f) => [...rows].sort((a, b) => f(b) - f(a));
	const extremes = new Set([...by((r) => -r.price).slice(0, 3), ...by((r) => r.price).slice(0, 2), ...by((r) => r.bottles).slice(0, 3), ...by((r) => r.only).slice(0, 3)].map((r) => r.id));
	const labelled = by((r) => r.bottles).filter((r) => r.picked).concat(by((r) => r.bottles).filter((r) => !r.picked && extremes.has(r.id)));
	let names = ""; // over every leader line
	for (const r of labelled) {
		const text = cut(r.label, 22);
		const tw = textWidth(text, r.picked ? 12 : 11, r.picked) + 2;
		const [x, y] = spot(r);
		const q = radius(r) + 4;
		const tries = [[x + q, "start", 0], [x - q, "end", 0]];
		for (const d of [q + 6, q + 12, q + 20, q + 28, q + 36, q + 46, q + 58, q + 70, q + 84, q + 100]) {
			for (const e of [-d, d]) tries.push([x + 8, "start", e], [x - 8, "end", e], [x + tw / 2, "end", e]);
		}
		for (const [px, anchor, dy] of tries.slice(0, r.picked ? tries.length : 8)) {
			const a = anchor === "start" ? [px, y + dy - 7, px + tw, y + dy + 7] : [px - tw, y + dy - 7, px, y + dy + 7];
			if (a[0] < L || a[2] > w || a[1] < T || a[3] > low) continue;
			if (taken.some((z) => a[0] < z[2] && a[2] > z[0] && a[1] < z[3] && a[3] > z[1])) continue;
			if (!r.picked && dots.some((z) => z[0] !== r.id && a[0] < z[3] && a[2] > z[1] && a[1] + 3 < z[4] && a[3] - 3 > z[2])) continue;
			taken.push(a);
			if (Math.abs(dy) > q + 4) g += `<line x1="${x}" y1="${y}" x2="${px}" y2="${y + dy + (dy < 0 ? 5 : -5)}" stroke="var(--text)" stroke-opacity=".6"/>`;
			names += `<text class="halo${r.picked ? " v b picked" : ""}" x="${px}" y="${y + dy + 4}" text-anchor="${anchor}">${esc(text)}</text>`;
			break;
		}
	}
	return `<div class="statsScatter">${svg(w, h, g + notes + names, "Stores by price against average and number of bottles")}</div>`;
}
