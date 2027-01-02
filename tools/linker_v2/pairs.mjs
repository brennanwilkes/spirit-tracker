// Linker v2, search step: which catalog listings could each new listing be? Same code for the scrape and for training data.
//
//   DATA_WORKTREE=<stage> node pairs.mjs texts <work> [--since 25]   anchors + the text of every listing (then encode full.txt / solo.txt)
//   DATA_WORKTREE=<stage> node pairs.mjs texts <work> --since 25 --only <skus.json>   the fast lane: judge only these
//   DATA_WORKTREE=<stage> node pairs.mjs pairs <work> <shard> <shards>
//
// With --since N the anchors are the listings first seen in the last N days that no link touches yet (the scrape). Without it every listing is
// replayed as if it had just arrived: its links are cut while it is searched, and each pair gets its label (p linked, i ignored, u undecided).
// With --only, the new listings among the candidates of those skus are judged too, and theirs in turn, up to MAX_ROUNDS away: score.py places every new
// listing in its likely product before it decides, and without the other new copies of a bottle it decided differently from the full run (2027-01-02).
// Candidates per anchor: the 40 best by the deterministic scorer among listings sharing a distinctive word or SMWS code, plus the 25 nearest by embedding.
import fs from "fs";
import path from "path";

import { buildEnv, featurizePair, skuToTextEnriched, WORKTREE } from "../linker_ml/featurize.mjs";
import { extractBlendFeatures } from "../../viz/app/linker_page/blend.js";
import { scorePairWithVocab } from "../../viz/app/linker_page/suggestions.js";
import { smwsKeyFromName } from "../../viz/app/linker_page/similarity.js";
import { normalizeImplicitSkuKey } from "../../viz/app/sku_canonical.js";

const TOP_WORDS = 40;
const TOP_EMBED = 25;
const DIM = 384;
const MAX_ROUNDS = 2;

const [mode, work, ...rest] = process.argv.slice(2);
if (!["texts", "pairs"].includes(mode) || !work) throw new Error("usage: pairs.mjs texts <work> [--since N] | pairs.mjs pairs <work> <shard> <shards>");

const env = buildEnv();
const { allAgg, vocab } = env;
const nk = (s) => normalizeImplicitSkuKey(String(s));
const nameless = (n) => !n || /^[\s\d:a-z]{0,3}\d+\s*$/i.test(n.trim());

const parent = new Map();
function find(x) {
	let r = x;
	while (parent.has(r)) r = parent.get(r);
	while (parent.has(x)) {
		const n = parent.get(x);
		parent.set(x, r);
		x = n;
	}
	return r;
}
for (const l of env.allLinks) {
	const a = find(nk(l.fromSku));
	const b = find(nk(l.toSku));
	if (a !== b) parent.set(a, b);
}
const canon = allAgg.map((it) => find(nk(it.sku)));
const groups = new Map();
canon.forEach((c, i) => {
	if (!groups.has(c)) groups.set(c, []);
	groups.get(c).push(i);
});

if (mode === "texts") {
	const k = rest.indexOf("--since");
	const days = k < 0 ? 0 : Number(rest[k + 1]);
	if (!Number.isFinite(days)) throw new Error("--since needs a number of days");
	const seen = new Map();
	for (const r of env.rows) {
		const t = Date.parse(r.firstSeenAt || r.updatedAt || "") || 0;
		if (t > (seen.get(String(r.sku)) || 0)) seen.set(String(r.sku), t);
	}
	const cutoff = Date.now() - days * 86400000;
	const isNew = (it, i) => !days || (groups.get(canon[i]).length === 1 && (seen.get(String(it.sku)) || 0) >= cutoff);
	const all = allAgg.map((it, i) => (!nameless(it.name) && isNew(it, i) ? i : -1)).filter((i) => i >= 0);
	const o = rest.indexOf("--only");
	const only = o < 0 ? null : new Set(JSON.parse(fs.readFileSync(rest[o + 1], "utf8")).map(nk));
	if (only !== null && !days) throw new Error("--only needs --since");
	const anchors = only === null ? all : all.filter((i) => only.has(nk(allAgg[i].sku)));

	const linkAdj = env.linkAdj;
	const out = allAgg.map((it, i) => {
		env.linkAdj = linkAdj;
		const full = skuToTextEnriched(it.sku, env);
		env.linkAdj = new Map();
		const solo = skuToTextEnriched(it.sku, env);
		return JSON.stringify({ sku: it.sku, name: it.name, solo, full, canon: nameless(it.name) ? "" : canon[i] });
	});
	fs.writeFileSync(path.join(work, "texts.jsonl"), out.join("\n") + "\n");
	fs.writeFileSync(path.join(work, "anchors.json"), JSON.stringify({ training: !days, anchors, ...(only === null ? {} : { asked: anchors, others: all.filter((i) => !anchors.includes(i)) }) }));
	console.log(`[linker-v2] ${allAgg.length} listings, ${anchors.length} anchors`);
	process.exit(0);
}

const [shard, shards] = rest.map(Number);
if (!(shard >= 0 && shard < shards)) throw new Error("pairs.mjs pairs needs <shard> <shards>");
const plan = JSON.parse(fs.readFileSync(path.join(work, "anchors.json"), "utf8"));
const { training, anchors } = plan;
if (plan.others !== undefined && shards !== 1) throw new Error("--only runs in one shard");
const others = new Set(plan.others);
const round = new Map(anchors.map((i) => [i, 0]));
const f32 = (n) => {
	const b = fs.readFileSync(path.join(work, n));
	if (b.byteLength !== allAgg.length * DIM * 4) throw new Error(`${n}: ${b.byteLength} bytes for ${allAgg.length} listings`);
	return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
};
const full = f32("full.f32");
const solo = training ? f32("solo.f32") : full; // an unlinked listing has one text

const pk = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
const ignored = new Set();
const noTrain = new Set();
for (const g of env.ignoreEntries) {
	const a = nk(g.skuA || g.fromSku);
	const b = nk(g.skuB || g.toSku);
	ignored.add(pk(find(a), find(b)));
	if (g.noTrain) noTrain.add(pk(a, b));
}
for (const l of env.manualLinks) if (l.noTrain) noTrain.add(pk(nk(l.fromSku), nk(l.toSku)));

const byWord = new Map();
const byCask = new Map();
const push = (m, k, i) => (m.has(k) ? m.get(k).push(i) : m.set(k, [i]));
const words = allAgg.map((it) => [...(vocab.distinctiveUnigramsForName(it.name || "") || [])]);
const cask = allAgg.map((it) => smwsKeyFromName(it.name || ""));
words.forEach((t, i) => t.forEach((w) => push(byWord, w, i)));
cask.forEach((k, i) => k && push(byCask, k, i));

const KEYS = JSON.parse(fs.readFileSync(path.join(WORKTREE, "viz/data/gbt_model.json"), "utf8")).keys;
let revKeys = null;
const feat = fs.openSync(path.join(work, `feat.${shard}.f32`), "w");
const pairs = fs.openSync(path.join(work, `pairs.${shard}.jsonl`), "w");
let rows = 0;
let fbuf = [];
let pbuf = [];
function flush() {
	if (!pbuf.length) return;
	fs.writeSync(feat, Buffer.from(new Float32Array(fbuf).buffer));
	fs.writeSync(pairs, pbuf.join("\n") + "\n");
	fbuf = [];
	pbuf = [];
}

const M = allAgg.length;
const sim = new Float32Array(M);
function nearestByEmbedding(i) {
	const o = i * DIM;
	for (let j = 0; j < M; j++) {
		let d = 0;
		const q = j * DIM;
		for (let k = 0; k < DIM; k++) d += solo[o + k] * full[q + k];
		sim[j] = d;
	}
	sim[i] = -2;
	const bySim = (x, y) => sim[y] - sim[x];
	let best = [];
	let bar = -2;
	for (let j = 0; j < M; j++) {
		if (sim[j] <= bar || nameless(allAgg[j].name)) continue;
		best.push(j);
		if (best.length >= 400) {
			best.sort(bySim);
			best.length = 200;
			bar = sim[best[199]];
		}
	}
	return best.sort(bySim).slice(0, 200);
}

const t0 = Date.now();
let done = 0;
for (let n = shard; n < anchors.length; n += shards) {
	const i = anchors[n];
	const A = allAgg[i];
	// cut the anchor's own links while it is searched (none in the scrape)
	const nb = env.linkAdj.get(A.sku);
	const saved = nb ? [...nb] : [];
	for (const x of saved) {
		env.linkAdj.get(x).delete(A.sku);
		nb.delete(x);
	}
	const ctx = env.ctxFor(A.sku);
	const shared = new Set();
	for (const w of words[i]) for (const x of byWord.get(w)) shared.add(x);
	if (cask[i]) for (const x of byCask.get(cask[i])) shared.add(x);
	shared.delete(i);
	const det = [];
	for (const j of shared) {
		const s = cask[i] && cask[i] === cask[j] ? 1e9 : scorePairWithVocab(ctx, allAgg[j]);
		if (s > 0) det.push([s, j]);
	}
	det.sort((x, y) => y[0] - x[0]);
	const detRank = new Map(det.map(([, j], r) => [j, r]));
	const best = nearestByEmbedding(i);
	const embRank = new Map(best.map((j, r) => [j, r]));
	for (const j of new Set([...det.slice(0, TOP_WORDS).map((x) => x[1]), ...best.slice(0, TOP_EMBED)])) {
		const B = allAgg[j];
		if (nameless(B.name)) continue;
		if (others.has(j) && round.get(i) < MAX_ROUNDS) {
			others.delete(j);
			round.set(j, round.get(i) + 1);
			anchors.push(j);
		}
		const f = featurizePair(A.sku, B.sku, env);
		const cb = env.ctxFor(B.sku);
		const rv = extractBlendFeatures(cb, A, { vocab, sizePenaltyFn: env.sizeFn, pricePenaltyFn: env.priceFn, detScore: scorePairWithVocab(cb, A) });
		if (!revKeys) {
			revKeys = Object.keys(rv).filter((k) => typeof rv[k] === "number");
			if (shard === 0) fs.writeFileSync(path.join(work, "keys.json"), JSON.stringify({ keys: KEYS, rev: revKeys }));
		}
		for (const k of KEYS) {
			const x = k === "embedCos" ? 0 : f[k]; // core.py fills in the cosine
			if (x === undefined) throw new Error("no feature " + k);
			fbuf.push(Number(x) || 0);
		}
		for (const k of revKeys) fbuf.push(Number(rv[k]) || 0);
		const r = { i, j, d: detRank.get(j) ?? -1, e: embRank.get(j) ?? -1 };
		const isIgnored = ignored.has(pk(canon[i], canon[j]));
		if (training) {
			r.l = canon[j] === canon[i] ? "p" : isIgnored ? "i" : "u";
			if (noTrain.has(pk(nk(A.sku), nk(B.sku)))) r.nt = 1;
			if (r.l === "p") r.t = skuToTextEnriched(B.sku, env);
		} else if (isIgnored) r.l = "i";
		pbuf.push(JSON.stringify(r));
		rows++;
	}
	for (const x of saved) {
		env.linkAdj.get(x).add(A.sku);
		nb.add(x);
	}
	if (++done % 100 === 0) flush();
}
flush();
if (plan.others !== undefined) fs.writeFileSync(path.join(work, "anchors.json"), JSON.stringify({ training, anchors, asked: plan.asked }));
console.log(`[linker-v2] shard ${shard}: ${done} anchors, ${rows} pairs, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
