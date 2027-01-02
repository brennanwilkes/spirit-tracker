#!/usr/bin/env node
/**
 * tools/auto_link_classify.mjs — batch SKU auto-linker.
 *
 * Runs at the end of a scrape (run_daily.sh), AFTER the per-build embeddings are written and
 * BEFORE the email pack. For each recent anchor it asks the LIVE ranker (recommendSimilar with
 * the GBT blend) for cross-store matches and, for any candidate scoring at/above the monitored
 * 99%-precision operating point (autoLinkConfidenceBar), appends a link to data/sku_links.json:
 *
 *     { fromSku, toSku, confidence, source: "auto-classify", ts }
 *
 * Every consumer (src/utils/sku_map.js, viz/app/mapping.js, build_email_event_pack.js) reads only
 * fromSku/toSku, so the link is real everywhere immediately (catalog grouping, email alerts);
 * agent audits unlink/ignore wrong links later. This converges: the new link is a canonical group
 * on the next run, so recommendSimilar's same-group filter never re-scores it.
 *
 * Reuses the live scorer end-to-end via tools/linker_ml/featurize.mjs::buildEnv — never forks
 * scoring — exactly like tools/linker_eval.mjs and the trainer.
 *
 * SPEED: a confident match shares a distinctive token (or SMWS cask code) with the anchor, so we
 * only score candidates from a distinctive-token/SMWS blocking index instead of the full ~12.6k
 * catalog. Precision-preserving (the full scorer still runs on every candidate scored) — it can
 * only drop a few zero-shared-token semantic matches, which retrieve-then-rerank already misses.
 *
 * Usage:
 *   node tools/auto_link_classify.mjs                 # full scan, write
 *   node tools/auto_link_classify.mjs --dry-run       # print what it WOULD add, no write
 *   node tools/auto_link_classify.mjs --top 10        # candidates kept per anchor (default 10)
 *   node tools/auto_link_classify.mjs --since 14      # only anchors first-seen in last 14 days
 *   node tools/auto_link_classify.mjs --max-anchors 2000   # hard cap (newest first); 0 = no cap
 *   node tools/auto_link_classify.mjs --since 14 --relinked 1 --relinked-cap 2000
 *                                                     # also anchor older listings whose group got a link in the last day
 *   node tools/auto_link_classify.mjs --report r.json # near-misses, refused links and conflicting groups
 *   node tools/auto_link_classify.mjs --v2 d.json     # write the links linker v2 decided (tools/linker_v2/run.sh); the ranker
 *                                                     # below then only joins listings that already have links
 *   node tools/auto_link_classify.mjs --v2 d.json --v2-only   # write those links and nothing else (the fast lane, scripts/link_new.sh)
 *   DATA_WORKTREE=/path/to/.worktrees/data node tools/auto_link_classify.mjs
 */

import fs from "fs";
import path from "path";

import { buildEnv, WORKTREE, readJson } from "./linker_ml/featurize.mjs";
import { recommendSimilar } from "../viz/app/linker_page/suggestions.js";
import { buildGroupIndex } from "../viz/app/linker_page/group_features.js";
import { makeEmbedCosFn } from "../viz/app/linker_page/embeddings.js";
import { buildCanonStoreCache, makeSameStoreCanonFn } from "../viz/app/linker_page/store_cache.js";
import { autoLinkConfidenceBar } from "../viz/app/linker_page/strong_threshold.js";
import { BLEND_WEIGHTS_EMBED, BLEND_WEIGHTS_NOEMBED } from "../viz/app/linker_page/blend_weights.js";
import { smwsKeyFromName } from "../viz/app/linker_page/similarity.js";
import { buildGroupsAndCanonicalMap, normalizeImplicitSkuKey } from "../viz/app/sku_canonical.js";
import { parseSizesMlFromText, sizePenalty } from "../viz/app/linker_page/size.js";
import { findConflictGroups } from "./lib/group_conflicts.mjs";

/* ---------------- args ---------------- */

const argv = process.argv.slice(2);
// Without --dry-run this tool WRITES links, and a full scan is its default, so a typo'd or unknown
// flag (even --help) must not fall through to a full writing sweep.
const NUM_FLAGS = ["--top", "--since", "--max-anchors", "--relinked", "--relinked-cap"];
for (let i = 0; i < argv.length; i++) {
	if (argv[i] === "--dry-run" || argv[i] === "--v2-only") continue;
	if (NUM_FLAGS.includes(argv[i]) || (["--report", "--v2"].includes(argv[i]) && argv[i + 1])) {
		i++;
		continue;
	}
	console.error(`auto_link_classify: unknown argument ${argv[i]} (flags: --dry-run --v2-only ${NUM_FLAGS.map((f) => `${f} N`).join(" ")} --report FILE --v2 FILE)`);
	process.exit(2);
}
const DRY_RUN = argv.includes("--dry-run");
function argNum(flag, dflt) {
	const i = argv.indexOf(flag);
	if (i < 0) return dflt;
	const v = Number(argv[i + 1]);
	if (!Number.isFinite(v)) throw new Error(`auto_link_classify: ${flag} needs a number, got ${argv[i + 1]}`);
	return v;
}
const TOP = argNum("--top", 10);
const SINCE_DAYS = argNum("--since", 0); // 0 = no recency filter (full scan)
const MAX_ANCHORS = argNum("--max-anchors", 0); // 0 = no cap
const RELINKED_DAYS = argNum("--relinked", 0); // 0 = off
const RELINKED_CAP = argNum("--relinked-cap", 2000);
const REPORT_FILE = argv.includes("--report") ? argv[argv.indexOf("--report") + 1] : null;
const V2 = argv.includes("--v2") ? readJson(argv[argv.indexOf("--v2") + 1]) : null;
const V2_ONLY = argv.includes("--v2-only");
if (V2_ONLY && V2 === null) throw new Error("auto_link_classify: --v2-only needs --v2");
const NEAR_MISS_FLOOR = 0.9;

const LINKS_FILE = path.join(WORKTREE, "data/sku_links.json");
const EMB_PATH = process.env.LINKER_EMBEDDINGS || path.join(WORKTREE, "viz/data/sku_embeddings.json");
const GBT_PATH = process.env.LINKER_GBT_MODEL || path.join(WORKTREE, "viz/data/gbt_model.json");

/* ---------------- env + canonical map ---------------- */

const env = buildEnv();
const { allAgg, vocab, sizeFn, priceFn, allLinks, ignoreEntries } = env;

const { canonBySku } = buildGroupsAndCanonicalMap(allLinks);
const canonicalSku = (s) => {
	const k = normalizeImplicitSkuKey(s);
	return canonBySku.get(k) || k;
};
function canonicalPairKey(a, b) {
	const x = canonicalSku(a);
	const y = canonicalSku(b);
	if (!x || !y) return "";
	return x < y ? `${x}|${y}` : `${y}|${x}`;
}
const ignoreSet = new Set();
for (const ig of ignoreEntries) {
	const k = canonicalPairKey(ig?.skuA || ig?.a, ig?.skuB || ig?.b);
	if (k) ignoreSet.add(k);
}
const isIgnoredPair = (a, b) => {
	const k = canonicalPairKey(a, b);
	return k ? ignoreSet.has(k) : false;
};
// Links made during this run merge groups, so a later candidate can reach an ignored group
// through a hub listing (a size-less Co-op name linked to the 750 and then the 1.75L, 2026-12-20).
// Guard against the LIVE groups: never join two groups an ignore separates, and never join
// groups whose stated bottle sizes differ.
const liveParent = new Map();
const liveRoot = (s) => {
	let x = canonicalSku(s);
	while (liveParent.has(x)) x = liveParent.get(x);
	return x;
};
const ignoredRoots = new Map();
for (const k of ignoreSet) {
	const [x, y] = k.split("|");
	if (!ignoredRoots.has(x)) ignoredRoots.set(x, new Set());
	if (!ignoredRoots.has(y)) ignoredRoots.set(y, new Set());
	ignoredRoots.get(x).add(y);
	ignoredRoots.get(y).add(x);
}
const groupSizes = new Map();
for (const it of allAgg) {
	const sizes = parseSizesMlFromText(String(it?.name || ""));
	if (!sizes.length) continue;
	const r = canonicalSku(it.sku);
	if (!groupSizes.has(r)) groupSizes.set(r, new Set());
	for (const ml of sizes) groupSizes.get(r).add(ml);
}
function liveConflict(a, b) {
	const x = liveRoot(a);
	const y = liveRoot(b);
	if (x === y) return "same";
	const ig = ignoredRoots.get(x);
	if (ig && ig.has(y)) return "ignored";
	if (sizePenalty(groupSizes.get(x), groupSizes.get(y)) < 1) return "size";
	return "";
}
function liveUnion(a, b) {
	const x = liveRoot(a);
	const y = liveRoot(b);
	if (x === y) return;
	liveParent.set(y, x);
	const igY = ignoredRoots.get(y);
	if (igY) {
		if (!ignoredRoots.has(x)) ignoredRoots.set(x, new Set());
		const igX = ignoredRoots.get(x);
		for (const z of igY) {
			igX.add(z);
			const back = ignoredRoots.get(z);
			back.delete(y);
			back.add(x);
		}
	}
	const sY = groupSizes.get(y);
	if (sY) {
		if (!groupSizes.has(x)) groupSizes.set(x, new Set());
		for (const ml of sY) groupSizes.get(x).add(ml);
	}
}
const refused = { ignored: 0, size: 0 };
const sameGroup = (a, b) => liveRoot(a) === liveRoot(b);

const rules = { canonicalSku };
const sameStoreFn = makeSameStoreCanonFn(rules, buildCanonStoreCache(allAgg, rules));

const bySkuAgg = new Map();
for (const it of allAgg) bySkuAgg.set(String(it.sku), it);

/* ---------------- blend (GBT + embeddings + group features) ---------------- */

// Embeddings file is keyed by raw store SKU — the same key space buildEnv aggregates use (and
// the trainer's dump_features.mjs cos()), so makeEmbedCosFn over the raw file is correct. We do
// NOT re-key (that is the browser path in embeddings.js, which aggregates by keySkuForRow).
let embRaw = null;
try {
	embRaw = readJson(EMB_PATH);
} catch {
	/* no embeddings → GBT routes embedCos via its NaN branch; LR uses no-embed weights */
}
let gbt = null;
try {
	gbt = readJson(GBT_PATH);
} catch {
	/* no GBT model → fall back to the linear blend weights */
}
const blend = {
	weights: embRaw ? BLEND_WEIGHTS_EMBED : BLEND_WEIGHTS_NOEMBED,
	weightsNoEmbed: BLEND_WEIGHTS_NOEMBED,
	embedCosFn: embRaw ? makeEmbedCosFn(embRaw) : null,
	gbt,
	groupIndex: buildGroupIndex(allAgg, (s) => String(canonicalSku(s) || s)),
	embeddings: !!embRaw,
};

const BAR = autoLinkConfidenceBar(true); // blend active → PREC99_PROB (0.95)

console.log(
	`[auto-link] worktree=${WORKTREE}\n` +
		`[auto-link] ${allAgg.length} aggregates · gbt=${gbt ? "yes" : "no"} · embeddings=${
			embRaw ? Object.keys(embRaw).length + " vectors" : "no"
		} · bar=${BAR.toFixed(3)} · top=${TOP}${SINCE_DAYS ? ` · since=${SINCE_DAYS}d` : ""}`,
);

/* ---------------- anchor selection (recency-sorted; optional --since window) ---------------- */

// firstSeenAt recency per aggregate sku — drives BOTH the --since window and the processing order
// (newest first, so an interrupted/capped run does the freshest SKUs first).
const recency = new Map();
for (const r of env.rows) {
	const sku = String(r.sku || "");
	if (!sku) continue;
	const t = Date.parse(r?.firstSeenAt || r?.updatedAt || "") || 0;
	const cur = recency.get(sku);
	if (cur === undefined || t > cur) recency.set(sku, t);
}
const recencyOf = (it) => recency.get(String(it.sku)) || 0;

let anchors = allAgg;
if (SINCE_DAYS > 0) {
	const cutoff = Date.now() - SINCE_DAYS * 86400000;
	anchors = allAgg.filter((it) => recencyOf(it) >= cutoff);
}
anchors = anchors.slice().sort((a, b) => recencyOf(b) - recencyOf(a));
if (MAX_ANCHORS > 0 && anchors.length > MAX_ANCHORS) {
	console.log(`[auto-link] capping ${anchors.length} -> ${MAX_ANCHORS} newest anchors (rest picked up next run)`);
	anchors = anchors.slice(0, MAX_ANCHORS);
}
console.log(`[auto-link] ${anchors.length} anchors${SINCE_DAYS ? ` within ${SINCE_DAYS}d` : " (full)"}`);

const groupsLinkedSince = (days) => {
	const cutoff = Date.now() - days * 86400000;
	const out = new Set();
	for (const l of allLinks) if (Date.parse(l.ts) >= cutoff) out.add(canonicalSku(l.fromSku));
	return out;
};

// A new link changes its group's features and embeddings, so older members can now reach the bar.
// This looks at links made BEFORE this run: the embeddings were re-encoded with them just now.
if (SINCE_DAYS > 0 && RELINKED_DAYS > 0) {
	const relinked = groupsLinkedSince(RELINKED_DAYS);
	const chosen = new Set(anchors);
	const extra = allAgg
		.filter((it) => !chosen.has(it) && relinked.has(canonicalSku(it.sku)))
		.sort((a, b) => recencyOf(b) - recencyOf(a));
	anchors = [...anchors, ...extra.slice(0, RELINKED_CAP)];
	console.log(
		`[auto-link] + ${Math.min(extra.length, RELINKED_CAP)} older members of ${relinked.size} groups linked in the last ${RELINKED_DAYS}d${
			extra.length > RELINKED_CAP ? ` (${extra.length - RELINKED_CAP} over the cap, skipped)` : ""
		}`,
	);
}

// Linker v2 has compared these listings with all their candidates; the ranker must not add a link v2 turned down.
const judgedByV2 = new Set(V2 ? V2.anchors.map(String) : []);
if (V2) {
	const n = anchors.length;
	anchors = anchors.filter((it) => !judgedByV2.has(String(it.sku)));
	console.log(`[auto-link] linker v2 judged ${judgedByV2.size} listings; ${anchors.length} of ${n} anchors left for the ranker`);
}

if (V2_ONLY) anchors = [];

/* ---------------- candidate blocking index ---------------- */

// A confident (>=0.95) match almost always shares a DISTINCTIVE token (e.g. "edradour", "1494") or
// an SMWS cask code with the anchor. Scoring only those candidates turns a per-anchor full-catalog
// scan (~12.6k) into a handful of comparisons. PRECISION-PRESERVING: the full live scorer still
// runs on every candidate it does score; blocking only drops zero-shared-token semantic matches,
// which recommendSimilar's retrieve-then-rerank already misses. vocab/blend.groupIndex/sameGroup
// stay full-catalog, so the score for any candidate we DO consider is identical to the live ranker.
const distIndex = new Map(); // distinctive token -> Set(sku)
const smwsBucket = new Map(); // SMWS cask key -> Set(sku)
for (const it of allAgg) {
	const sku = String(it.sku || "");
	if (!sku) continue;
	for (const tok of vocab.distinctiveUnigramsForName(it.name || "") || []) {
		let s = distIndex.get(tok);
		if (!s) distIndex.set(tok, (s = new Set()));
		s.add(sku);
	}
	const k = smwsKeyFromName(it.name || "");
	if (k) {
		let s = smwsBucket.get(k);
		if (!s) smwsBucket.set(k, (s = new Set()));
		s.add(sku);
	}
}
function candidatesForAnchor(anchor) {
	const aSku = String(anchor.sku || "");
	const set = new Set();
	for (const tok of vocab.distinctiveUnigramsForName(anchor.name || "") || []) {
		const s = distIndex.get(tok);
		if (s) for (const x of s) set.add(x);
	}
	const k = smwsKeyFromName(anchor.name || "");
	if (k) {
		const s = smwsBucket.get(k);
		if (s) for (const x of s) set.add(x);
	}
	set.delete(aSku);
	const out = [anchor];
	for (const x of set) {
		if (judgedByV2.has(x)) continue;
		const it = bySkuAgg.get(x);
		if (it) out.push(it);
	}
	return out;
}

/* ---------------- scan ---------------- */

const pairKey = (a, b) => {
	const x = normalizeImplicitSkuKey(a);
	const y = normalizeImplicitSkuKey(b);
	return x < y ? `${x} ${y}` : `${y} ${x}`;
};

// Dedupe against links already on disk and against pairs emitted this run.
const existingPairs = new Set();
for (const l of allLinks) {
	if (l?.fromSku && l?.toSku) existingPairs.add(pairKey(l.fromSku, l.toSku));
}

// Read the current file once; flush() rewrites baseline + all links found so far. Flushing every
// FLUSH_EVERY anchors makes a long run (a big new-store batch) RESUMABLE: a cancel/timeout keeps the
// links found so far on disk, and a re-run skips them via existingPairs (fast no-op).
const baseline = readJson(LINKS_FILE);
const baseLinks = Array.isArray(baseline.links) ? baseline.links : [];
const baseIgnores = Array.isArray(baseline.ignores) ? baseline.ignores : [];
const FLUSH_EVERY = 400;
let lastFlushCount = 0;
function flush() {
	if (DRY_RUN || newLinks.length === lastFlushCount) return;
	fs.writeFileSync(
		LINKS_FILE,
		JSON.stringify({ links: [...baseLinks, ...newLinks], ignores: baseIgnores }) + "\n",
		"utf8",
	);
	lastFlushCount = newLinks.length;
}

const ts = new Date().toISOString();
const emitted = new Set();
const newLinks = [];
const belowBar = new Map(); // pair key -> best-scoring near-miss or refused link

const nameOf = (sku) => bySkuAgg.get(sku).name;
function noteBelowBar(f, t, score, why) {
	const pk = pairKey(f, t);
	const seen = belowBar.get(pk);
	if (seen && seen.score >= score) return;
	belowBar.set(pk, { a: f, b: t, score: Number(score.toFixed(4)), why, nameA: nameOf(f), nameB: nameOf(t) });
}

if (V2) {
	// v2 weighs stated sizes itself (a store's wrong size in one title stopped more right links than wrong ones), so the
	// size guard only applies once this run has added a listing to one of the two groups.
	const grown = new Set();
	const links = V2.links.slice().sort((a, b) => b.score - a.score);
	for (const { from, to, score, rule } of links) {
		if (!bySkuAgg.has(from) || !bySkuAgg.has(to)) throw new Error(`linker v2: unknown listing in ${from} -> ${to}`);
		if (existingPairs.has(pairKey(from, to))) continue;
		const roots = [liveRoot(from), liveRoot(to)];
		const why = liveConflict(from, to);
		if (why === "same") continue;
		if (why === "ignored" || (why === "size" && roots.some((r) => grown.has(r)))) {
			refused[why]++;
			noteBelowBar(from, to, score, `refused-${why}`);
			continue;
		}
		liveUnion(from, to);
		grown.add(liveRoot(from));
		emitted.add(pairKey(from, to));
		newLinks.push({ fromSku: from, toSku: to, confidence: score, source: "linker-v2", ...(rule ? { rule } : {}), ts });
	}
	for (const { from, to, score } of V2.near) if (score >= NEAR_MISS_FLOOR) noteBelowBar(from, to, score, "near-miss");
	console.log(`[auto-link] linker v2: ${newLinks.length} new links`);
}

let processed = 0;
let scoredCandidates = 0;
for (const anchor of anchors) {
	const candAgg = candidatesForAnchor(anchor);
	scoredCandidates += candAgg.length - 1;
	if (candAgg.length > 1) {
		const recs = recommendSimilar(
			candAgg,
			anchor,
			TOP,
			"",
			null,
			isIgnoredPair,
			sizeFn,
			priceFn,
			sameStoreFn,
			sameGroup,
			{ vocab, allowSameStore: true, withScores: true, blend },
		);
		for (const r of recs) {
			if (!r || !r.it || r.fallback || typeof r.score !== "number") continue;
			if (r.score < NEAR_MISS_FLOOR) continue;
			const f = String(anchor.sku);
			const t = String(r.it.sku);
			if (!f || !t || f === t) continue;
			if (sameGroup(f, t) || isIgnoredPair(f, t)) continue;
			const pk = pairKey(f, t);
			if (existingPairs.has(pk) || emitted.has(pk)) continue;
			if (r.score < BAR) {
				noteBelowBar(f, t, r.score, "near-miss");
				continue;
			}
			const why = liveConflict(f, t);
			if (why === "same") continue;
			if (why) {
				refused[why]++;
				noteBelowBar(f, t, r.score, `refused-${why}`);
				continue;
			}
			liveUnion(f, t);
			emitted.add(pk);
			newLinks.push({
				fromSku: f,
				toSku: t,
				confidence: Number(r.score.toFixed(4)),
				source: "auto-classify",
				ts,
			});
		}
	}
	if (++processed % 200 === 0) {
		console.log(
			`[auto-link] ${processed}/${anchors.length} (${((100 * processed) / anchors.length).toFixed(0)}%) · ${newLinks.length} found`,
		);
	}
	if (processed % FLUSH_EVERY === 0) flush();
}

console.log(
	`[auto-link] scanned ${anchors.length} anchors (${scoredCandidates} candidate comparisons) · found ${newLinks.length} new links (>= ${BAR.toFixed(3)}) · refused ${refused.ignored} joining an ignored group, ${refused.size} across sizes`,
);

/* ---------------- output ---------------- */

if (REPORT_FILE) {
	const pairs = [];
	const groupPairs = new Set();
	for (const p of [...belowBar.values()].sort((x, y) => y.score - x.score)) {
		const key = [liveRoot(p.a), liveRoot(p.b)].sort().join("|");
		if (sameGroup(p.a, p.b) || groupPairs.has(key)) continue;
		groupPairs.add(key);
		pairs.push(p);
	}
	const conflicts = findConflictGroups(
		env.rows.filter((r) => !r.removed),
		liveRoot,
		new Set([...groupsLinkedSince(25), ...newLinks.map((l) => l.fromSku)].map(liveRoot)),
	);
	const report = {
		generatedAt: ts,
		bar: BAR,
		sinceDays: SINCE_DAYS,
		anchors: anchors.length,
		newLinks: newLinks.length,
		nearMisses: pairs.filter((p) => p.why === "near-miss"),
		refused: pairs.filter((p) => p.why !== "near-miss"),
		conflictGroups: conflicts,
	};
	fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, "\t") + "\n", "utf8");
	console.log(
		`[auto-link] report: ${report.nearMisses.length} near-misses (${NEAR_MISS_FLOOR}-${BAR}), ${report.refused.length} refused, ${conflicts.length} groups stating different sizes / ages / batches (${conflicts.filter((g) => g.recent).length} linked in the last 25d) -> ${REPORT_FILE}`,
	);
}

if (!newLinks.length) {
	console.log("[auto-link] nothing to add — no inserts, no rewrite.");
	process.exit(0);
}

console.log("[auto-link] sample:");
for (const l of DRY_RUN ? newLinks : newLinks.slice(0, 20)) {
	const an = bySkuAgg.get(l.fromSku)?.name || l.fromSku;
	const bn = bySkuAgg.get(l.toSku)?.name || l.toSku;
	console.log(`  ${l.confidence.toFixed(4)}  ${l.fromSku} "${an}"  <->  ${l.toSku} "${bn}"`);
}

if (DRY_RUN) {
	console.log("[auto-link] --dry-run: not writing.");
	process.exit(0);
}

flush(); // final write — minified single-line + trailing newline (matches viz/serve.js's writeMeta)
console.log(`[auto-link] wrote ${newLinks.length} links -> ${LINKS_FILE}`);
