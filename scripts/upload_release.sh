#!/usr/bin/env bash
# Replaces a file on a fixed Release tag without losing the old one on a failed upload: bash scripts/upload_release.sh <tag> <file>
#
# `gh release upload --clobber` deletes the old file and then uploads (cli/cli#8822), so one failed upload left no index.json and every site
# deploy failed (2027-01-02). Here the new file goes up as new-<name> and takes the name over once it is complete. The name is then missing
# for about a second, which .github/actions/fetch-release waits out.
set -euo pipefail
tag="$1" file="$2"
name="$(basename "$file")"
repo="${GITHUB_REPOSITORY:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"
size="$(stat -Lc %s "$file")"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
ln -s "$(realpath "$file")" "$tmp/new-$name"

# "<id> <size>" of a complete file on the release, empty if there is none
asset() { gh api "repos/$repo/releases/tags/$tag" --jq ".assets[] | select(.name == \"$1\" and .state == \"uploaded\") | \"\(.id) \(.size)\""; }

upload() {
  local found
  gh release upload "$tag" "$tmp/new-$name" --repo "$repo" --clobber || return 1
  found="$(asset "new-$name")" || return 1
  [[ "${found#* }" == "$size" ]] || { echo "new-$name on $tag is '$found', expected $size bytes" >&2; return 1; }
  new="${found%% *}"
}

# Safe to repeat from any point where the last try stopped.
take_over() {
  local old
  old="$(asset "$name")" || return 1
  old="${old%% *}"
  [[ "$old" == "$new" ]] && return 0
  if [[ -n "$old" ]]; then gh api -X DELETE "repos/$repo/releases/assets/$old" --silent || return 1; fi
  gh api -X PATCH "repos/$repo/releases/assets/$new" -f name="$name" --silent
}

retry() {
  local wait
  for wait in 5 15 45 0; do
    "$@" && return 0
    echo "$1 of $name to $tag failed, next try in ${wait}s (0 = giving up)" >&2
    sleep "$wait"
  done
  return 1
}

gh release view "$tag" --repo "$repo" --json id >/dev/null # no such release: the caller creates it
new=""
retry upload || { echo "::error::$name was not uploaded to $tag; the previous file stays" >&2; exit 1; }
retry take_over || { echo "::error::$name is on $tag only as new-$name; site deploys fail until the next upload" >&2; exit 1; }
