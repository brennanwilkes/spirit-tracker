#!/usr/bin/env node
"use strict";

// Deploy-time: index.json comes from the last full run, so bring the listings that fast lane commits changed since up to date with data/db.
// Run from a data checkout with viz/data/index.json staged.

const fs = require("fs");
const path = require("path");
const { emailCommitFiles } = require("./lib/email_commits");
const { changedRows } = require("./lib/index_rows");

const INDEX = path.join("viz", "data", "index.json");

(async () => {
	const { addRows } = await import("../viz/app/fresh.js");
	const rows = changedRows(emailCommitFiles(), (relPath) => JSON.parse(fs.readFileSync(relPath, "utf8")));
	if (rows.length === 0) return console.log("patch_index: no recent fast lane commits");
	const index = JSON.parse(fs.readFileSync(INDEX, "utf8"));
	const { patched, added } = addRows(index, rows);
	fs.writeFileSync(INDEX, JSON.stringify(index) + "\n");
	console.log(`patch_index: ${patched} listings updated, ${added} added`);
})();
