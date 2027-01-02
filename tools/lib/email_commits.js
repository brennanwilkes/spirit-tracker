"use strict";

const { execFileSync } = require("child_process");

/* Commits made by the fast lane (scripts/fast_lane.sh) carry this in their first line. They change data/db without rebuilding the site's
 * Release files, so the deploy and the next full run replay them: a bottle that came and went in between would otherwise leave no trace. */
const MARK = "| EMAIL: ";
const SINCE = "4 days ago";

const git = (args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "inherit"] });

/** The site deploy has a clone without old file contents, where git downloads each one by itself when it is read. This gets them all at once. */
function download(ids) {
	const partial = git(["config", "--default", "false", "--get", "remote.origin.promisor"]).trim() === "true";
	if (!partial || ids.length === 0) return;
	execFileSync(
		"git",
		["-c", "fetch.negotiationAlgorithm=noop", "fetch", "origin", "--no-tags", "--no-write-fetch-head", "--recurse-submodules=no", "--filter=blob:none", "--stdin"],
		{ input: ids.join("\n") + "\n", stdio: ["pipe", "inherit", "inherit"] },
	);
}

/** Gets every data file that differs between two commits at once, for a clone without old file contents. */
function downloadChanged(from, to) {
	const ids = new Set();
	for (const line of git(["diff", "--no-renames", "--raw", "--no-abbrev", from, to, "--", "data"]).split("\n").filter(Boolean)) {
		for (const id of line.split(" ").slice(2, 4)) if (!/^0+$/.test(id)) ids.add(id);
	}
	download([...ids]);
}

/** Oldest first: [{ relPath, before, after }], the store files of every recent fast lane commit in the current directory's repository. */
function emailCommitFiles() {
	return commitFiles(git(["log", "--reverse", `--since=${SINCE}`, "--fixed-strings", `--grep=${MARK}`, "--format=%H"]).split("\n").filter(Boolean));
}

/** The same for the given commits. */
function commitFiles(shas) {
	const files = [];
	for (const sha of shas) {
		for (const line of git(["diff", "--no-renames", "--raw", "--no-abbrev", `${sha}^1`, sha, "--", "data/db"]).split("\n").filter(Boolean)) {
			const [meta, relPath] = line.split("\t");
			const [, , before, after, status] = meta.split(" ");
			if (status === "M") files.push({ relPath, before, after });
		}
	}
	download([...new Set(files.flatMap((f) => [f.before, f.after]))]);
	const read = (id) => JSON.parse(git(["cat-file", "blob", id]));
	return files.map((f) => ({ relPath: f.relPath, before: read(f.before), after: read(f.after) }));
}

module.exports = { emailCommitFiles, commitFiles, downloadChanged, MARK };
