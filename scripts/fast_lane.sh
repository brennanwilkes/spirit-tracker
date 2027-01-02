#!/usr/bin/env bash
# The fast lane: saves what a store's newsletter led to, in minutes. Run by .github/workflows/fast_lane.yaml, started by the drop watcher.
#   fast_lane.sh sightings   bottles the watcher saw in stock: write them, no scraping
#   fast_lane.sh scan        scrape the whole store
#   fast_lane.sh save        link and commit what one of those two left uncommitted
# The first two commit by themselves, unless a listing is new: nothing is saved or emailed before the linker has judged it, and the link goes into the
# same commit (owner, 2027-01-02). Then they commit nothing and write needs_linker=true to GITHUB_OUTPUT; set the linker up
# (.github/actions/linker) and run "save". With LINKER_READY=true they go on by themselves.
# Commits look like any run's, plus "| EMAIL: <store>". tools/lib/email_commits.js finds them by that mark.
# DRY_RUN=true: commit here, push nothing.
set -euo pipefail

STEP="$1"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${DATA_WORKTREE_DIR:-$ROOT/.worktrees/data}"
STATE="$(realpath "$(git rev-parse --git-dir)")/fast-lane"
out() { echo "$1" >> "${GITHUB_OUTPUT:-/dev/null}"; }

save() {
	local from name health
	[[ -f "$STATE/ready" ]] || { echo "::error::nothing waiting to be saved"; exit 1; }
	from="$(cat "$STATE/step")"
	health="$(cat "$STATE/health")"
	name="$(STORE="$STORE" node -e '
		const { createStores } = require(process.argv[1] + "/src/stores");
		const s = createStores({ defaultUa: "" }).find((s) => s.key === process.env.STORE);
		if (s === undefined) throw new Error("no store with key " + process.env.STORE);
		console.log(s.name);' "$ROOT")"
	if [[ "$(new_count judge)" != 0 ]]; then bash "$ROOT/scripts/link_new.sh" "$STATE/new.json"; fi

	git add -A -- data/db data/db_last_scraped.json data/db_scrape_gaps.json data/sku_links.json reports
	git add -A -- data/sku_links_auto.json 2>/dev/null || true
	local line
	line="run: $(date -u +'%Y-%m-%dT%H:%M:%SZ') | EMAIL: $name"
	[[ -z "$health" ]] || line="$line | FAILED: $health"
	{
		echo "$line"
		echo
		echo "runner: run_id=${GITHUB_RUN_ID:-local} fast lane: $from"
		if [[ -n "${VPN_DIAG_FILE:-}" && -f "$VPN_DIAG_FILE" ]]; then cat "$VPN_DIAG_FILE"; fi
		# tools/build_email_event_pack.js refuses a commit with a new listing that is not on this line.
		node -e '
			const { judge, known } = JSON.parse(require("fs").readFileSync(process.argv[1]));
			console.log(`linked-before-save: ${[...judge, ...known].join(" ")}`);' "$STATE/new.json"
		echo
		if [[ "$from" == "sightings" ]]; then
			cat "$STATE/log"
		else
			grep -aoE '\[\[FAILED-REASON\]\].*' "$STATE/log" | sed -E 's/^\[\[FAILED-REASON\]\] ?/failed: /' || true
			report="$(ls -1t reports/*.txt 2>/dev/null | head -n 1 || true)"
			[[ -z "$report" ]] || cat "$report"
		fi
	} | git commit -q -F -
	rm -rf "$STATE"
	if [[ -n "${DRY_RUN:-}" ]]; then
		echo "dry run: committed here, nothing pushed"
		git log -1 --stat --format=%B
		return
	fi
	node "$ROOT/tools/push_data_commit.js"
}
new_count() { node -p 'JSON.parse(require("fs").readFileSync(process.argv[1]))[process.argv[2]].length' "$STATE/new.json" "$1"; }

if [[ "$STEP" == "save" ]]; then
	save
	exit 0
fi

# What an earlier step could not link is not saved here either: its job starts again with the same bottles.
git reset -q --hard
rm -rf "$STATE"
mkdir -p "$STATE"
LOG="$STATE/log"
echo "$STEP" > "$STATE/step"
: > "$STATE/health"
set +e
if [[ "$STEP" == "sightings" ]]; then
	node "$ROOT/tools/apply_sightings.mjs" "$STORE" > "$LOG"
	rc=$?
	cat "$LOG"
else
	node "$ROOT/bin/tracker.js" --stores "$STORE" --skip-page-facts 2>&1 | tee "$LOG"
	rc=${PIPESTATUS[0]}
	grep -aoE '\[\[FAILED-CATEGORIES\]\] .+' "$LOG" | tail -n1 | sed -E 's/^\[\[FAILED-CATEGORIES\]\] //' > "$STATE/health"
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
node "$ROOT/tools/new_listings.js" "$STATE/new.json"
touch "$STATE/ready"
if [[ "$(new_count judge)" != 0 && "${LINKER_READY:-}" != "true" ]]; then
	echo "waiting for the linker, nothing is saved yet"
	out "needs_linker=true"
	exit 0
fi
save
