// viz/app/stats_page.js
//
// #/stats: seven tabs, one chart each, drawn from one prebuilt file (data/stats.json, tools/build_viz_stats.mjs).
// Tab and choices live in the URL (#/stats?tab=stores&type=a12) so a view can be shared and survives a reload.
// Design rules: docs/stats-rework-plan.md §1. No hover, and nothing important behind a tap.

import { esc } from "./dom.js";
import { fetchJson } from "./api.js";
import { storeById, FAVOURITE_STORE_IDS } from "./stores.js";
import { goBack, peekBack } from "./nav.js";
import { MONTHS, num, lineChart, percentTick, percentEnd, textWidth, provinceBars, costDots, brandMap, storeScatter } from "./stats_page/charts.js";
import { calendar } from "./stats_page/calendar.js";

const TABS = [["prices", "Price trends"], ["gap", "BC vs AB"], ["cost", "Cost"], ["brands", "Brands"], ["stores", "Stores"], ["sales", "Sales"], ["rare", "Sell-outs"]];
const LINES = {
	spirits: ["Spirits", ["whisky", "gin", "rum"]],
	age: ["Whisky by age", ["a10", "a12", "a15", "a18", "a21", "a25"]],
	islay: ["Islay", ["Bowmore", "Laphroaig", "Ardbeg", "Bruichladdich", "Kilchoman", "Bunnahabhain"]],
	other: ["Other Scotch", ["Macallan", "Benromach", "Glenfarclas", "GlenAllachie", "Highland Park", "Arran", "Compass Box"]],
	rum: ["Rum", ["Appleton", "El Dorado", "Worthy Park", "Bira", "Planteray", "Mount Gay", "Black Tot"]],
	gin: ["Gin", ["Tanqueray", "Bombay", "Hendrick's", "Botanist", "Roku", "Empress", "Sheringham"]],
};
const SHORT = { a10: "10 yr", a12: "12 yr", a15: "15/16 yr", a18: "18 yr", a21: "21 - 24 yr", a25: "25 - 30 yr" };
const MAPS = ["whisky", "gin", "rum", "nas", "a10", "a12", "a15", "a18", "a21", "a25", "cs", "ib", "smws"];
const COST_ROWS = ["gin", "rum", "nas", "a10", "a12", "cs", "a15", "a18", "a21"];
const STORE_TYPES = ["all", "whisky", "gin", "rum", "nas", "a10", "a12", "a15", "a18", "a21", "a25", "cs", "ib"];
// the stores named on the scatter; the rest are dots
const NAMED_STORES = new Set([...FAVOURITE_STORE_IDS, "bsw", "craftcellars", "coop", "liberty", "sierrasprings", "vintage", "arc", "whiskydrop"]);


// every choice and its allowed values, first = default
const CHOICES = {
	tab: TABS.map((t) => t[0]),
	line: Object.keys(LINES),
	by: ["index", "brand"],
	map: ["a12", ...MAPS.filter((m) => m !== "a12")],
	type: STORE_TYPES,
	sell: ["Core Scotch", "Limited Scotch", "World", "Allocated bourbon", "Classic bourbon", "Craft bourbon", "Bottlers"],
};
// which choices each tab puts in the URL
const TAB_CHOICES = { prices: ["line"], gap: ["by"], cost: [], brands: ["map"], stores: ["type"], sales: [], rare: ["sell"] };

let teardown = null;
export function destroyStats() {
	if (teardown !== null) teardown.abort();
	teardown = null;
}

function readChoices() {
	const params = new URLSearchParams(location.hash.split("?")[1] ?? "");
	return Object.fromEntries(Object.entries(CHOICES).map(([k, allowed]) => [k, allowed.includes(params.get(k)) ? params.get(k) : allowed[0]]));
}

function writeChoices(s) {
	const q = new URLSearchParams({ tab: s.tab });
	for (const k of TAB_CHOICES[s.tab]) if (s[k] !== CHOICES[k][0]) q.set(k, s[k]);
	// replaceState fires no hashchange, so main.js does not re-render; its entry key lives in history.state
	history.replaceState(history.state, "", `#/stats?${q}`);
}

const day = (iso) => `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const span = (from, to) => `${from === to ? day(from) : `${day(from)} to ${day(to)}`} ${from.slice(0, 4)}`;
const color = (i) => `var(--line-${i})`;

export async function renderStats($app) {
	destroyStats();
	teardown = new AbortController();
	const { signal } = teardown;
	const s = readChoices();

	$app.innerHTML = `
		<div class="container statsPage">
			<div class="topbar tabDup">
				<a id="back" class="btn" href="${peekBack()}"><span class="backArrow">← </span>Back</a>
				<div class="h1">Stats</div>
				<span class="statsAsof" id="statsAsof"></span>
			</div>
			<div class="statsTabs statsMain" id="statsTabs" role="group" aria-label="Charts"></div>
			<div id="statsBody"><div class="small statsNote">Loading…</div></div>
			<div id="statsTip" class="statsTip" role="status" hidden></div>
		</div>`;
	document.getElementById("back").addEventListener("click", (e) => {
		if (e.ctrlKey || e.metaKey || e.shiftKey) return;
		e.preventDefault();
		goBack();
	});
	const $page = $app.querySelector(".statsPage");
	const $tabs = $page.querySelector("#statsTabs");
	const $body = $page.querySelector("#statsBody");
	const $tip = $page.querySelector("#statsTip");

	const buttons = (k, options) => options.map(([v, label]) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${s[k] === v}">${esc(label)}</button>`).join("");
	/** As few rows as fit, with the options spread evenly over them. */
	const picker = (k, options) => {
		const need = options.map(([, label]) => textWidth(label, 13, true) + 18);
		for (let n = 1; ; n++) {
			const rows = Array.from({ length: n }, (_, i) => [Math.round((i * options.length) / n), Math.round(((i + 1) * options.length) / n)]);
			if (n < options.length && rows.some(([a, b]) => need.slice(a, b).reduce((x, y) => x + y, 0) > width())) continue;
			return `<div class="statsTabs">${rows.map(([a, b]) => `<div>${buttons(k, options.slice(a, b))}</div>`).join("")}</div>`;
		}
	};
	const drawTabs = () => {
		$tabs.innerHTML = buttons("tab", TABS);
	};
	drawTabs();

	let D;
	try {
		D = await fetchJson("./data/stats.json");
	} catch (e) {
		if (signal.aborted) return;
		$body.innerHTML = `<div class="card">Stats could not be loaded. <span class="small">${esc(e.message)}</span></div>`;
		return;
	}
	if (signal.aborted) return;

	$page.querySelector("#statsAsof").textContent = `Updated ${day(D.asof)}`;
	const index = new Map(D.indexes.map((x) => [x.id, x]));
	const brand = new Map(D.brands.map((x) => [x.id, x]));
	const series = (id) => index.get(id) ?? brand.get(id);
	const label = (id) => index.get(id)?.label ?? id;
	const short = (id) => SHORT[id] ?? label(id);

	const narrow = () => window.matchMedia("(max-width: 540px)").matches;
	const width = () => $body.clientWidth - 26; // card padding and border
	const card = (html) => `<section class="card">${html}</section>`;
	// a view is its fixed part plus plot(width, height left on the screen)
	const view = (before, plot, above = "", legend = "") => ({ html: `${above}${card(`${before}<div class="statsPlot"></div>${legend}`)}`, plot });
	const between = (lo, v, hi) => Math.max(lo, Math.min(hi, v));
	const key = '<div class="statsKey"><span><i style="background:var(--chart-bc)"></i>BC</span><span><i style="background:var(--chart-ab)"></i>Alberta</span></div>';

	const views = {
		prices() {
			const kinds = [["whisky", "Whisky", 0], ["rum", "Rum", 2], ["gin", "Gin", 1]];
			const total = kinds.reduce((q, [k]) => q + D.live[k], 0);
			const stock = `<h2>Bottles in stock</h2><div class="statsStock">${kinds.map(([k, l, c]) => `<div style="flex:${(100 * D.live[k]) / total}"><i style="background:${color(c)}"></i><b>${num(D.live[k])}</b><span>${l}</span></div>`).join("")}</div>`;
			const t = D.points.map((d) => Date.parse(d));
			const pos = (x) => (x - t[0]) / (t[t.length - 1] - t[0]);
			const months = [];
			for (let d = new Date(t[0]); ; ) {
				d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
				if (d.getTime() > t[t.length - 1]) break;
				months.push([pos(d.getTime()), MONTHS[d.getUTCMonth()] === "Jan" ? `${d.getUTCFullYear()}` : MONTHS[d.getUTCMonth()]]);
			}
			const start = new Date(t[0]).toLocaleDateString("en-CA", { timeZone: "UTC", month: "long", ...(D.points[0].slice(0, 4) === D.asof.slice(0, 4) ? {} : { year: "numeric" }) });
			const every = Math.ceil(months.length / (narrow() ? 4 : 9));
			return (
				view(picker("line", Object.entries(LINES).map(([k, v]) => [k, v[0]])), (w, h) =>
					lineChart(w, between(178, h, 480), {
						series: LINES[s.line][1].map((id, i) => ({ label: short(id), color: color(i), values: series(id).line })),
						xs: t.map(pos),
						xTicks: months.filter((_, i) => i % every === 0),
						format: percentEnd,
						tickFormat: percentTick,
						zero: `${start} prices`,
					}),
					card(stock),
				)
			);
		},
		gap() {
			const rows = (s.by === "index" ? D.indexes : D.brands).filter((x) => x.gap !== undefined).map((x) => ({ label: label(x.id), gap: x.gap, agree: x.agree }));
			return view(picker("by", [["index", "Indexes"], ["brand", "Brands"]]), (w, h) => provinceBars(w, h, rows, rows.some((r) => r.gap < 0)));
		},
		cost: () => view("", (w, h) => costDots(w, h, COST_ROWS.map((id) => index.get(id)).filter((x) => x.cost !== null))),
		brands: () => view(picker("map", MAPS.map((id) => [id, short(id)])), (w, h) => brandMap(w, between(244, h - 26, 620), D.maps[s.map], s.map === "smws", index.get(s.map)?.fair)),
		stores() {
			const fixed = !["all", "whisky", "gin", "rum"].includes(s.type);
			const rows = Object.entries(D.stores)
				.filter(([, v]) => v.type[s.type] !== undefined && v.type[s.type][1] !== null && v.type[s.type][0] >= (fixed ? 3 : 5))
				.map(([id, v]) => ({ id, label: storeById(id).label, region: storeById(id).region, bottles: v.type[s.type][0], price: v.type[s.type][1], only: v.only, picked: NAMED_STORES.has(id) }));
			return view(picker("type", STORE_TYPES.map((id) => [id, id === "all" ? "All" : short(id)])) + key, (w, h) => storeScatter(w, between(244, h, narrow() ? 1.2 * w : 640), rows));
		},
		sales() {
			// % off x share of the store: 12% off everything, or more, is full colour
			const heat = (part, off) => 0.12 + 0.88 * Math.min(1, (part * off) / 1200) ** 0.7;
			const by = new Map();
			for (const [id, from, to, part, off, n] of D.sales) {
				if (!by.has(id)) by.set(id, []);
				by.get(id).push({ from, to, strength: heat(part, off), tip: `${span(from, to)}<br>${off}% off ${num(n)} bottles (${part}% of the store)` });
			}
			const weight = (events) => Math.max(...events.map((e) => e.strength)) + events.reduce((q, e) => q + e.strength, 0) / 10;
			const rows = [...by].sort((a, b) => weight(b[1]) - weight(a[1])).map(([id, events]) => ({ label: storeById(id).label, events, pending: D.pending.filter((p) => p[0] === id).map((p) => p[1]), first: D.stores[id].since }));
			return view("", (w, h) => calendar(w, h, { rows, asof: D.asof, ends: ["Small sale", "Big sale"], faint: 0.15 }));
		},
		rare() {
			const rows = D.sell[s.sell];
			const low = Math.min(...rows.flatMap((r) => r.left));
			const floor = low === 0 ? 0 : Math.max(5, Math.floor((low - 2) / 5) * 5);
			// half an even axis, half stretched around the levels where lines end, so the crowded part of any tab gets the room
			// tanh, not a hard edge: a sudden change of scale puts a kink in every line that crosses it
			const reach = (100 - floor) / 6;
			const crowded = (v) => (v - floor) / (100 - floor) + rows.reduce((q, r) => q + Math.tanh((v - r.left.at(-1)) / reach) / 2, 0) / rows.length;
			// named on the chart: the rarest (rows come rarest first) and, of the rest, those seen on the most shelves; the legend has them all
			const each = narrow() ? 3 : 4;
			const unnamed = rows.slice(each, -1).sort((a, b) => b.n - a.n).slice(each);
			const lineColor = (i) => (i === rows.length - 1 ? "var(--muted)" : color(i));
			const value = (r) => (r.left.at(-1) === 0 ? `${r.gone}d` : `${Math.round(r.left.at(-1))}%`);
			const legend = `<div class="chartLegendList statsLegend">${rows.map((r, i) => `<span class="chartLegendItem"><span class="chartLegendSwatch" style="background:${lineColor(i)}"></span><span class="chartLegendLabel">${esc(r.label)} <b>${value(r)}</b></span></span>`).join("")}</div>`;
			const chart = (w, h) => lineChart(w, between(250, h, 520), {
				series: rows.map((r, i) => {
					const others = i === rows.length - 1;
					return { label: r.label, color: lineColor(i), values: r.left, gone: r.gone, dashed: others, quiet: unnamed.includes(r) };
				}),
				xs: rows[0].left.map((_, i, a) => i / (a.length - 1)),
				xTicks: [[0, "Day 0"], [1 / 3, "30"], [2 / 3, "60"], [1, "Day 90"]],
				format: (v, r) => (v === 0 ? `gone in ${r.gone}d` : `${Math.round(v)}% left`),
				nameFirst: true,
				notch: (v, r) => (v === 0 ? `${r.gone}d` : `${Math.round(v)}%`),
				tickFormat: (t) => `${t}%`,
				scale: crowded,
				at: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
				ceiling: "100% still in stock",
				range: [floor, 100],
			});
			return view(picker("sell", CHOICES.sell.map((x) => [x, x])), chart, "", legend);
		},
	};

	const hideTip = () => {
		$tip.hidden = true;
	};
	const showTip = (e, html) => {
		$tip.innerHTML = html;
		$tip.hidden = false;
		$tip.style.left = `${Math.max(6, Math.min(window.innerWidth - $tip.offsetWidth - 6, e.clientX + 12))}px`;
		$tip.style.top = `${Math.max(6, e.clientY - $tip.offsetHeight - 16)}px`;
	};
	const draw = () => {
		hideTip();
		drawTabs();
		const { html, plot } = views[s.tab]();
		$body.innerHTML = html;
		// the chart takes what the screen has left, so a page scrolls only when a chart cannot get that small
		const $plot = $body.querySelector(".statsPlot");
		const nav = parseFloat(getComputedStyle(document.body).paddingBottom);
		const above = $plot.getBoundingClientRect().top + window.scrollY;
		const $legend = $body.querySelector(".statsLegend");
		const below = $legend === null ? 0 : $legend.offsetHeight;
		$plot.innerHTML = plot($plot.clientWidth, window.innerHeight - nav - above - below - 25);
	};

	$page.addEventListener("click", (e) => {
		const $b = e.target.closest("[data-k]");
		if ($b !== null) {
			s[$b.dataset.k] = $b.dataset.v;
			writeChoices(s);
			draw();
			return;
		}
		const $find = e.target.closest("[data-find]");
		if ($find !== null) {
			location.hash = `#/?${new URLSearchParams({ find: $find.dataset.find })}`;
			return;
		}
		let $hit = e.target.closest("[data-tip]");
		const $scatter = e.target.closest(".statsScatter");
		if ($hit === null && $scatter !== null) {
			// dots are smaller than a fingertip: take the nearest within reach
			let best = 45;
			for (const $dot of $scatter.querySelectorAll("[data-tip]")) {
				const r = $dot.getBoundingClientRect();
				const d = Math.hypot(r.x + r.width / 2 - e.clientX, r.y + r.height / 2 - e.clientY) - r.width / 2;
				if (d < best) {
					best = d;
					$hit = $dot;
				}
			}
		}
		if ($hit !== null) showTip(e, $hit.dataset.tip);
		else hideTip();
	});
	window.addEventListener("scroll", hideTip, { passive: true, signal });
	let drawnAt = window.innerWidth;
	window.addEventListener("resize", () => {
		if (window.innerWidth === drawnAt) return; // iOS fires this when its toolbar slides
		drawnAt = window.innerWidth;
		draw();
	}, { signal });

	draw();
}
