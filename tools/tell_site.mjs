#!/usr/bin/env node
// node tools/tell_site.mjs <data commit> [--print]   (from the data worktree)
// Gives the commit's listings to spirit-tracker-api, where the site looks for what is newer than its last build (viz/app/fresh.js), so the
// alert can go out before that build is done. Fails when there are too many for that; the alert then waits for the build.
import { createRequire } from "node:module";
import { postWorker } from "./lib/post_worker.mjs";

const require = createRequire(import.meta.url);
const { commitFiles } = require("./lib/email_commits");
const { changedRows } = require("./lib/index_rows");

const [sha, flag] = process.argv.slice(2);
if (sha === undefined) throw new Error("usage: node tools/tell_site.mjs <data commit> [--print]");
const files = commitFiles([sha]);
const rows = changedRows(files, (relPath) => files.find((f) => f.relPath === relPath).after);
const body = JSON.stringify({ at: Date.now(), rows });
if (flag === "--print") console.log(body);
else {
	await postWorker("/fresh", body);
	console.log(`the site can show ${rows.length} listings now`);
}
