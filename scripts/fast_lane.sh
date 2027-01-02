#!/usr/bin/env bash
# The fast lane: saves what a store's newsletter led to, in minutes. Run by .github/workflows/fast_lane.yaml, started by the drop watcher.
#   fast_lane.sh sightings   bottles the watcher saw in stock: write and push them, no scraping
#   fast_lane.sh scan        scrape the whole store, no index rebuild, embeddings or linking (the next full run does those)
# Commits look like any run's, plus "| EMAIL: <store>". tools/lib/email_commits.js finds them by that mark.
set -euo pipefail

STEP="$1"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${DATA_WORKTREE_DIR:-$ROOT/.worktrees/data}"
out() { echo "$1" >> "${GITHUB_OUTPUT:-/dev/null}"; }

NAME="$(STORE="$STORE" node -e '
	const { createStores } = require(process.argv[1] + "/src/stores");
	const s = createStores({ defaultUa: "" }).find((s) => s.key === process.env.STORE);
	if (s === undefined) throw new Error("no store with key " + process.env.STORE);
	console.log(s.name);' "$ROOT")"

LOG="$(mktemp)"
HEALTH=""
set +e
if [[ "$STEP" == "sightings" ]]; then
	node "$ROOT/tools/apply_sightings.mjs" "$STORE" > "$LOG"
	rc=$?
	cat "$LOG"
else
	node "$ROOT/bin/tracker.js" --stores "$STORE" --skip-page-facts 2>&1 | tee "$LOG"
	rc=${PIPESTATUS[0]}
	HEALTH="$(grep -aoE '\[\[FAILED-CATEGORIES\]\] .+' "$LOG" | tail -n1 | sed -E 's/^\[\[FAILED-CATEGORIES\]\] //')"
	out "failed=$(grep -aoE '\[\[FAILED-STORES\]\] .+' "$LOG" | tail -n1 | sed -E 's/^\[\[FAILED-STORES\]\] //')"
fi
set -e
if [[ "$STEP" == "sightings" && $rc -eq 4 ]]; then
	echo "nothing this store's scraper keeps: no scan needed"
	out "not_ours=true"
	exit 0
fi
if [[ $rc -eq 3 ]]; then
	echo "nothing new"
	git reset -q --hard
	exit 0
fi
[[ $rc -eq 0 ]] || exit "$rc"

git add -A -- data/db data/db_last_scraped.json data/db_scrape_gaps.json reports
git add -A -- data/sku_links_auto.json 2>/dev/null || true
if git diff --cached --quiet; then
	echo "nothing new"
	exit 0
fi

LINE="run: $(date -u +'%Y-%m-%dT%H:%M:%SZ') | EMAIL: $NAME"
[[ -z "$HEALTH" ]] || LINE="$LINE | FAILED: $HEALTH"
{
	echo "$LINE"
	echo
	echo "runner: run_id=${GITHUB_RUN_ID:-local} fast lane: $STEP"
	if [[ -n "${VPN_DIAG_FILE:-}" && -f "$VPN_DIAG_FILE" ]]; then cat "$VPN_DIAG_FILE"; fi
	echo
	if [[ "$STEP" == "sightings" ]]; then
		cat "$LOG"
	else
		grep -aoE '\[\[FAILED-REASON\]\].*' "$LOG" | sed -E 's/^\[\[FAILED-REASON\]\] ?/failed: /' || true
		report="$(ls -1t reports/*.txt 2>/dev/null | head -n 1 || true)"
		[[ -z "$report" ]] || cat "$report"
	fi
} | git commit -q -F -
node "$ROOT/tools/push_data_commit.js"
