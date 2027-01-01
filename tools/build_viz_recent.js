#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { runGit, gitShowJson, gitFileExistsAtSha, gitListTreeFiles } = require("./lib/git");
const { readJson: readJsonFileOrNull } = require("./lib/db");
const { normalizeCspc, fnv1a32, priceToNumber, dateOnly } = require("./lib/sku");
const { normalizeImplicitSkuKey } = require("../src/utils/sku_canonical");
const { loadHiddenSet, isHiddenListing } = require("../src/utils/sku_hidden");
const { loadCollisionSplits } = require("../src/utils/sku_collisions");

let splits = null;

function storeIdFromDbFile(dbFile) {
	const base = path.basename(String(dbFile || ""), ".json");
	const m = base.match(/^([^_]+)__/);
	return m ? m[1] : "";
}

function normPriceStr(p) {
	return String(p ?? "").trim();
}

function makeSyntheticSku(storeLabel, url) {
	const store = String(storeLabel || "store");
	const u = String(url || "");
	if (!u) return "";
	return `u:${fnv1a32(`${store}|${u}`)}`;
}

  
  function keySkuForItem(it, storeLabel) {
	const real0 = String(it?.sku ?? "").trim();
	if (real0) return normalizeImplicitSkuKey(real0);
	return makeSyntheticSku(storeLabel, it?.url);
  }
  

function mapBySku(obj, { includeRemoved, storeId }) {
	const m = new Map();
	const items = Array.isArray(obj?.items) ? obj.items : [];
	const storeLabel = String(obj?.storeLabel || obj?.store || "");

	for (const it of items) {
		if (!it) continue;

		const sku0 = keySkuForItem(it, storeLabel);
		if (!sku0) continue;
		const sku = splits.resolve(storeId, sku0, it.url);

		const removed = Boolean(it.removed);
		if (!includeRemoved && removed) continue;

		const next = {
			sku,
			name: String(it.name || ""),
			price: String(it.price || ""),
			url: String(it.url || ""),
			removed,
		};

		const prev = m.get(sku);
		if (!prev) {
			m.set(sku, next);
			continue;
		}

		// Prefer the non-removed record if both exist.
		if (prev.removed && !next.removed) {
			m.set(sku, next);
			continue;
		}
		if (!prev.removed && next.removed) {
			continue; // keep the active one
		}

		// Otherwise keep the “better” one (more complete data), deterministic.
		const prevScore = (prev.name ? 1 : 0) + (prev.price ? 1 : 0) + (prev.url ? 1 : 0);
		const nextScore = (next.name ? 1 : 0) + (next.price ? 1 : 0) + (next.url ? 1 : 0);
		if (nextScore > prevScore) m.set(sku, next);
	}

	return m;
}

function diffDb(prevObj, nextObj, storeId) {
	const prevAll = mapBySku(prevObj, { includeRemoved: true, storeId });
	const nextAll = mapBySku(nextObj, { includeRemoved: true, storeId });

	const prevLive = mapBySku(prevObj, { includeRemoved: false, storeId });
	const nextLive = mapBySku(nextObj, { includeRemoved: false, storeId });

	const newItems = [];
	const restoredItems = [];
	const removedItems = [];
	const priceChanges = [];

	for (const [sku, now] of nextLive.entries()) {
		const had = prevAll.get(sku);
		if (!had) {
			newItems.push({ ...now });
			continue;
		}
		if (had.removed) {
			restoredItems.push({ ...now });
			continue;
		}
	}

	for (const [sku, was] of prevLive.entries()) {
		const nxt = nextAll.get(sku);
		if (!nxt || nxt.removed) {
			removedItems.push({ ...was });
		}
	}

	for (const [sku, now] of nextLive.entries()) {
		const was = prevLive.get(sku);
		if (!was) continue;

		const a = normPriceStr(was.price);
		const b = normPriceStr(now.price);
		if (a === b) continue;

		const aN = priceToNumber(a);
		const bN = priceToNumber(b);

		let kind = "price_change";
		if (aN !== null && bN !== null) {
			if (bN < aN) kind = "price_down";
			else if (bN > aN) kind = "price_up";
			else kind = "price_change";
		}

		priceChanges.push({
			kind,
			sku,
			name: now.name || was.name || "",
			oldPrice: a,
			newPrice: b,
			url: now.url || was.url || "",
		});
	}

	return { newItems, restoredItems, removedItems, priceChanges };
}

function getHeadShaOrEmpty() {
	try {
		return runGit(["rev-parse", "--verify", "HEAD"]);
	} catch {
		return "";
	}
}

function firstParentSha(sha) {
	try {
		const out = runGit(["rev-list", "--parents", "-n", "1", sha]);
		const parts = out.split(/\s+/).filter(Boolean);
		return parts.length >= 2 ? parts[1] : "";
	} catch {
		return "";
	}
}

function listChangedDbFiles(fromSha, toSha) {
	if (!fromSha && toSha && toSha !== "WORKTREE") {
		return gitListTreeFiles(toSha, "data/db");
	}

	if (!fromSha && toSha === "WORKTREE") {
		try {
			return fs
				.readdirSync(path.join(process.cwd(), "data", "db"), { withFileTypes: true })
				.filter((e) => e.isFile() && e.name.endsWith(".json"))
				.map((e) => path.posix.join("data/db", e.name));
		} catch {
			return [];
		}
	}

	try {
		if (toSha === "WORKTREE") {
			const out = runGit(["diff", "--name-only", fromSha, "--", "data/db"]);
			return out
				.split(/\r?\n/)
				.map((s) => s.trim())
				.filter(Boolean);
		}
		const out = runGit(["diff", "--name-only", fromSha, toSha, "--", "data/db"]);
		return out
			.split(/\r?\n/)
			.map((s) => s.trim())
			.filter(Boolean);
	} catch {
		return [];
	}
}

function logDbCommitsSince(sinceIso) {
	try {
		const out = runGit(["log", "--first-parent", `--since=${sinceIso}`, "--format=%H %cI", "--", "data/db"]);
		const lines = out
			.split(/\r?\n/)
			.map((s) => s.trim())
			.filter(Boolean);
		const arr = [];
		for (const line of lines) {
			const m = line.match(/^([0-9a-f]{7,40})\s+(.+)$/i);
			if (!m) continue;
			const sha = m[1];
			const ts = m[2];
			const d = dateOnly(ts);
			arr.push({ sha, ts, date: d });
		}
		arr.reverse();
		return arr;
	} catch {
		return [];
	}
}

function main() {
	const repoRoot = process.cwd();
	const outDir = path.join(repoRoot, "viz", "data");
	const outFile = path.join(outDir, "recent.json");
	fs.mkdirSync(outDir, { recursive: true });

	const windowDays = Math.max(1, Number(process.env.RECENT_DAYS || 7));
	const maxItems = Math.max(1, Number(process.env.RECENT_MAX_ITEMS || 5000));

	const now = new Date();
	const since = new Date(now.getTime() - windowDays * 24 * 3600 * 1000);
	const sinceIso = since.toISOString();

	const headSha = getHeadShaOrEmpty();
	const items = [];
	const hiddenSet = loadHiddenSet(path.join(repoRoot, "data"));
	splits = loadCollisionSplits(path.join(repoRoot, "data"));

	const commits = headSha ? logDbCommitsSince(sinceIso) : [];
	const pairs = [];

	if (commits.length) {
		const first = commits[0];
		const parent = firstParentSha(first.sha);
		pairs.push({
			fromSha: parent || "",
			toSha: first.sha,
			ts: first.ts,
			date: first.date,
		});

		for (let i = 1; i < commits.length; i++) {
			pairs.push({
				fromSha: commits[i - 1].sha,
				toSha: commits[i].sha,
				ts: commits[i].ts,
				date: commits[i].date,
			});
		}
	}

	if (headSha) {
		pairs.push({
			fromSha: headSha,
			toSha: "WORKTREE",
			ts: now.toISOString(),
			date: dateOnly(now.toISOString()),
		});
	}

	function isSmwsBottle(storeLabel, it) {
		const hay = [storeLabel, it?.name, it?.url]
			.map((x) => String(x || ""))
			.join(" | ")
			.toLowerCase();
		return hay.includes("smws") || hay.includes("scotch malt whisky society");
	}

	for (const p of pairs) {
		const fromSha = p.fromSha;
		const toSha = p.toSha;
		const ts = p.ts;
		const d = p.date;

		const files = listChangedDbFiles(fromSha, toSha);
		if (!files.length) continue;

		for (const file of files) {
			let prevObj = null;
			let nextObj = null;

			if (toSha === "WORKTREE") {
				prevObj = fromSha ? gitShowJson(fromSha, file) : null;
				nextObj = readJsonFileOrNull(path.join(repoRoot, file));
			} else {
				prevObj = fromSha ? gitShowJson(fromSha, file) : null;
				nextObj = gitShowJson(toSha, file);
			}

			const nextExists =
				toSha === "WORKTREE" ? fs.existsSync(path.join(repoRoot, file)) : gitFileExistsAtSha(toSha, file);
			if (!nextExists) continue;

			if (!prevObj && !nextObj) continue;

			const storeLabel = String(
				nextObj?.storeLabel || nextObj?.store || prevObj?.storeLabel || prevObj?.store || "",
			);
			const categoryLabel = String(
				nextObj?.categoryLabel || nextObj?.category || prevObj?.categoryLabel || prevObj?.category || "",
			);

			const isNewStoreFile =
				Boolean(fromSha) &&
				!gitFileExistsAtSha(fromSha, file) &&
				(toSha === "WORKTREE" ? fs.existsSync(path.join(repoRoot, file)) : gitFileExistsAtSha(toSha, file));

			let { newItems, restoredItems, removedItems, priceChanges } = diffDb(prevObj, nextObj, storeIdFromDbFile(file));

			if (isNewStoreFile) {
				newItems = [];
				restoredItems = [];
			}

			if (hiddenSet.size > 0) {
				const sid = storeIdFromDbFile(file);
				if (sid) {
					const dropHidden = (arr) => arr.filter((it) => !isHiddenListing(hiddenSet, sid, it.sku));
					newItems = dropHidden(newItems);
					restoredItems = dropHidden(restoredItems);
					removedItems = dropHidden(removedItems);
					priceChanges = dropHidden(priceChanges);
				}
			}

			for (const it of newItems) {
				if (isSmwsBottle(storeLabel, it)) continue;
				items.push({
					ts,
					date: d,
					fromSha: fromSha || "",
					toSha,
					kind: "new",
					sku: it.sku,
					name: it.name,
					storeLabel,
					categoryLabel,
					price: normPriceStr(it.price),
					url: it.url,
					dbFile: file,
				});
			}

			for (const it of restoredItems) {
				items.push({
					ts,
					date: d,
					fromSha: fromSha || "",
					toSha,
					kind: "restored",
					sku: it.sku,
					name: it.name,
					storeLabel,
					categoryLabel,
					price: normPriceStr(it.price),
					url: it.url,
					dbFile: file,
				});
			}

			for (const it of removedItems) {
				items.push({
					ts,
					date: d,
					fromSha: fromSha || "",
					toSha,
					kind: "removed",
					sku: it.sku,
					name: it.name,
					storeLabel,
					categoryLabel,
					price: normPriceStr(it.price),
					url: it.url,
					dbFile: file,
				});
			}

			for (const u of priceChanges) {
				items.push({
					ts,
					date: d,
					fromSha: fromSha || "",
					toSha,
					kind: u.kind,
					sku: u.sku,
					name: u.name,
					storeLabel,
					categoryLabel,
					oldPrice: normPriceStr(u.oldPrice),
					newPrice: normPriceStr(u.newPrice),
					url: u.url,
					dbFile: file,
				});
			}
		}
	}

	// Flip-flop coalesce. The first event of each kind at a given (store, sku)
	// always fires — that's a real change. Subsequent same-kind events within
	// 48h are flap and suppressed. Mirrors the email pack's isFlipFlop window
	// (tools/build_email_event_pack.js). Raw DB files are untouched; this only
	// filters the recent.json feed.
	//
	// For restored/removed: simple same-kind suppression.
	// For price_up/price_down: only suppress when the new target price is
	// repeat-to-same-or-tamer (e.g., another $48→$36 after $48→$36 is flap; a
	// $48→$30 after $48→$36 is a genuine deeper drop and fires). Mirrors how
	// Craft Cellars' session-state-dependent pricing oscillates between two
	// fixed values.
	// For bare "price_change": same-kind suppression (no direction available).
	const FLAP_WINDOW_MS = 48 * 60 * 60 * 1000;
	const FLAPPABLE_KINDS = new Set([
		"restored", "removed", "price_up", "price_down", "price_change",
	]);
	const lastFiredByKey = new Map(); // key -> { t, newNum }
	const ascending = items
		.map((it, i) => ({ it, i }))
		.sort((a, b) => String(a.it.ts).localeCompare(String(b.it.ts)));
	const suppressed = new Set();
	let suppressedCount = 0;
	for (const { it, i } of ascending) {
		if (!FLAPPABLE_KINDS.has(it.kind)) continue;
		const t = Date.parse(it.ts);
		if (!Number.isFinite(t)) continue;
		const key = `${it.dbFile}|${it.sku}|${it.kind}`;
		const prev = lastFiredByKey.get(key);

		if (prev && t - prev.t <= FLAP_WINDOW_MS) {
			// For prices: only suppress when we can prove repeat-to-same-or-tamer.
			// If either price is unparseable, fire (fail open) to avoid hiding
			// real movement on bad data.
			let isFlap;
			if (it.kind === "price_down") {
				const newNum = priceToNumber(it.newPrice);
				isFlap = Number.isFinite(newNum) && Number.isFinite(prev.newNum) && newNum >= prev.newNum;
			} else if (it.kind === "price_up") {
				const newNum = priceToNumber(it.newPrice);
				isFlap = Number.isFinite(newNum) && Number.isFinite(prev.newNum) && newNum <= prev.newNum;
			} else {
				isFlap = true;
			}
			if (isFlap) {
				suppressed.add(i);
				suppressedCount++;
				continue;
			}
		}
		const newNum = it.kind === "price_down" || it.kind === "price_up"
			? priceToNumber(it.newPrice)
			: NaN;
		lastFiredByKey.set(key, { t, newNum });
	}
	const kept = suppressed.size ? items.filter((_, i) => !suppressed.has(i)) : items;

	kept.sort((a, b) => String(b.ts).localeCompare(String(a.ts)));

	const trimmed = kept.slice(0, maxItems);

	const payload = {
		generatedAt: now.toISOString(),
		windowDays,
		since: sinceIso,
		headSha,
		count: trimmed.length,
		items: trimmed,
	};

	fs.writeFileSync(outFile, JSON.stringify(payload, null, 2) + "\n", "utf8");
	process.stdout.write(`Wrote ${outFile} (${trimmed.length} items, ${suppressedCount} flap-suppressed)\n`);
}

main();
