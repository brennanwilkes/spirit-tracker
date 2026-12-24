/**
 * Shared loading, empty, and spinner state helpers.
 * Use these instead of inline one-off div patterns.
 */

export function loadingHtml(msg = "Loading\u2026") {
	return `<div class="small muted">${msg}</div>`;
}

// Opening the app is one wait to the user, from the page load to the first listings. A spinner drawn by a page during that
// wait carries on from the one in index.html instead of fading in again.
const LAUNCH_MS = 5000;
let waitStart = null;
let listingsReady = false;

export function listingsArrived() {
	listingsReady = true;
}

/**
 * Spinner for pages that need the listings (index.json: tens of MB, seconds on a cold start). style.css keeps it invisible
 * for the first moments, so a quick load never flashes it, and adds the second line when the wait is long.
 */
export function listingsLoadingHtml() {
	const now = performance.now();
	if (!listingsReady && waitStart === null) waitStart = now < LAUNCH_MS ? 0 : now;
	const waited = listingsReady ? 0 : Math.round(now - waitStart);
	return `
		<div class="loadState" role="status" style="--waited:${waited}ms">
			<span class="loadRing" aria-hidden="true"></span>
			<span>Loading prices…</span>
			<span class="loadSlow">Still loading. The first load after opening takes the longest.</span>
		</div>`;
}

/** Replaces any spinner on screen, so a failed load does not spin forever. */
export function showListingsFailed() {
	waitStart = null;
	for (const el of document.querySelectorAll(".loadState")) {
		el.classList.add("loadFailed");
		el.innerHTML = `<span>Could not load prices. Check your connection.</span><button class="btn" type="button">Try again</button>`;
		el.querySelector("button").addEventListener("click", () => location.reload());
	}
}

export function emptyHtml(msg = "No results.") {
	return `<div class="small muted">${msg}</div>`;
}

/**
 * Animated spinner button (e.g. for auth flows).
 * Renders a <button> with a CSS spin icon while work is in progress.
 */
export function spinnerBtnHtml(label = "Working\u2026") {
	return `<button class="btn btnWide" disabled><i class="fa fa-spinner fa-spin"></i> ${label}</button>`;
}
