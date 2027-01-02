#!/usr/bin/env node
/* Starts a fast lane scan (.github/workflows/fast_lane.yaml) for each shop with a new "hot restock" or "hot new" line.
 * The scan reads the shop with its own scraper, so a wrong find costs one scan and never a wrong alert.
 *
 *   node tools/hot_finds.mjs <log with the lines> <memory.json> [--dry-run]
 *
 * memory: { url: { scans, scannedAt, seenAt } }, kept between runs. A find that stays (the scan failed, or the scraper does not want the product)
 * gets a second scan after an hour and then no more, until it has been away for three hours. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const HOUR = 3600_000;
const AGAIN = HOUR;
const FORGET = 3 * HOUR; // small shops are only read once an hour
const MAX_SCANS = 2;

const [logFile, memoryFile, flag] = process.argv.slice(2);
if (memoryFile === undefined) throw new Error("usage: node tools/hot_finds.mjs <log> <memory.json> [--dry-run]");
const now = Date.now();
const finds = [...fs.readFileSync(logFile, "utf8").matchAll(/^hot (?:restock|new) (\{.*\})$/gm)].map((m) => JSON.parse(m[1]));
const before = fs.existsSync(memoryFile) ? JSON.parse(fs.readFileSync(memoryFile, "utf8")) : {};
const memory = Object.fromEntries(Object.entries(before).filter(([, m]) => now - m.seenAt < FORGET));

const due = new Map();
for (const f of finds) {
	const m = (memory[f.url] ??= { scans: 0, scannedAt: 0, seenAt: now });
	m.seenAt = now;
	if (m.scans >= MAX_SCANS || now - m.scannedAt < AGAIN) continue;
	if (!due.has(f.store)) due.set(f.store, []);
	due.get(f.store).push(f);
}
let failed = 0;
for (const [store, list] of due) {
	console.log(`scan ${store}: ${list.map((f) => f.name).join("; ")}`);
	if (flag === "--dry-run") continue;
	try {
		execFileSync("gh", ["workflow", "run", "fast_lane.yaml", "--repo", process.env.GITHUB_REPOSITORY, "--ref", "main", "-f", `store=${store}`, "-f", "vpn=true"], { stdio: "inherit" });
	} catch (e) {
		failed++;
		console.error(`${store}: ${e.message}`);
		continue;
	}
	for (const f of list) Object.assign(memory[f.url], { scans: memory[f.url].scans + 1, scannedAt: now });
}
fs.writeFileSync(memoryFile, JSON.stringify(memory));
console.log(`${finds.length} finds, ${due.size} shops to scan`);
if (failed > 0) throw new Error(`GitHub did not start ${failed} scans`);
