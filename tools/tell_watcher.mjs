#!/usr/bin/env node
// node tools/tell_watcher.mjs <verdict.json>   (written by tools/apply_sightings.mjs)
// Tells the drop watcher which of the bottles it sent the store's scraper keeps, so it stops sending the others.
import fs from "node:fs";
import { postWorker } from "./lib/post_worker.mjs";

const body = fs.readFileSync(process.argv[2], "utf8");
await postWorker("/drops/verdict", body);
console.log(`told the watcher: ${body}`);
