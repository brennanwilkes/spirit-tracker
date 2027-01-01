"use strict";

const { execFileSync } = require("child_process");

/* Commits made by the fast lane (scripts/fast_lane.sh) carry this in their first line. They change data/db without rebuilding the site's
 * Release files, so the deploy and the next full run replay them: a bottle that came and went in between would otherwise leave no trace. */
const MARK = "| EMAIL: ";
const SINCE = "4 days ago";

const git = (args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "inherit"] });

/** Oldest first: [{ relPath, before, after }], the store files of every recent fast lane commit in the current directory's repository. */
function emailCommitFiles() {
	const shas = git(["log", "--reverse", `--since=${SINCE}`, "--fixed-strings", `--grep=${MARK}`, "--format=%H"]).split("\n").filter(Boolean);
	const out = [];
	for (const sha of shas) {
		const files = git(["diff", "--no-renames", "--name-status", `${sha}^1`, sha, "--", "data/db"]).split("\n").filter(Boolean);
		for (const line of files) {
			const [status, relPath] = line.split("\t");
			if (status !== "M") continue;
			out.push({ relPath, before: JSON.parse(git(["show", `${sha}^1:${relPath}`])), after: JSON.parse(git(["show", `${sha}:${relPath}`])) });
		}
	}
	return out;
}

module.exports = { emailCommitFiles, MARK };
