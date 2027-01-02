#!/usr/bin/env bash
# Brings the last full run's files up to date with this data commit, before its alerts are made (.github/workflows/send_email_pack.yaml; run from that
# checkout). A full run has just built them itself. The fast lane does not, so without this the 48 h repeat check missed what it saved since, and a bottle
# it had just linked had no rarity. Needs viz/data/skus and viz/data/index.json.
set -euo pipefail
git show -s --format=%s HEAD | grep -qF '| EMAIL: ' || { echo "a full run's commit: its files are up to date"; exit 0; }
node tools/build_viz_sku_cache.js --replay-only
mv viz/data/index.json /tmp/last_index.json
node tools/build_viz_index.js --from /tmp/last_index.json
node tools/build_viz_rarity.mjs
