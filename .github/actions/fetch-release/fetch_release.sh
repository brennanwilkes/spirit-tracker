#!/usr/bin/env bash
# Same arguments as `gh release download`. Waits for a file that is being replaced (scripts/upload_release.sh).
for wait in 3 10 20 0; do
  gh release download "$@" && exit 0
  echo "download from $1 failed, next try in ${wait}s (0 = giving up)" >&2
  sleep "$wait"
done
exit 1
