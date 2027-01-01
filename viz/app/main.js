/**
 * Hash routes:
 *   #/                search
 *   #/item/<sku>      detail
 *   #/store/<store>   store page (in-stock only)
 *   #/stats           statistics
 *   #/login           auth
 *   #/signup          auth
 *   #/forgot          password reset request
 *   #/reset?token=... password reset confirm
 *   #/settings        settings
 *   #/connect?state=  finish connecting an app such as Claude (sent here by the MCP worker)
 *   #/shortlist       my shortlist (login form when signed out)
 *   #/shortlist/<id>  one account's shortlist
 *   #/shortlists      public shortlists directory
 *   #/stores          stores directory
 */

import { notifyBrowserBack, notifyForwardNav } from "./nav.js";
import { destroyChart } from "./item_page.js";
import { renderSearch } from "./search_page.js";
import { renderItem } from "./item_page.js";
import { renderStore } from "./store_page.js";
import { renderStats, destroyStats } from "./stats_page.js";
import { renderLogin, renderSignup, renderOauth, renderForgot, renderReset } from "./auth_page.js";
import { renderShortlist } from "./shortlist_page.js";
import { getAuthStatus, getMyDetails, refreshTokenIfStale } from "./cloud.js";
import { renderConnect } from "./connect_page.js";
import { renderSettings } from "./settings_page.js";
import { renderPublicShortlists } from "./public_shortlists_page.js";
import { renderStores } from "./stores_page.js";
import { applyStoredColorScheme, applyColorScheme } from "./theme.js";
import { renderBottomNav } from "./components/bottom_nav.js";
import { installPullToRefresh } from "./components/pull_to_refresh.js";
import { installStoreMarkTips } from "./components/store_mark_tip.js";
import { installViewportHeal } from "./components/viewport_heal.js";
import * as pwa from "./pwa.js";

// Apply stored theme immediately to prevent FOUC
applyStoredColorScheme();
// Before the first route, so data responses are seen with the PWA active.
pwa.register();
pwa.offerInstall(getAuthStatus().ok);
refreshTokenIfStale();
installStoreMarkTips();
document.addEventListener("visibilitychange", () => {
	if (document.visibilityState === "visible") refreshTokenIfStale();
});
// iOS zooms the page when a sub-16px control is focused (the 12px score pill), and the installed
// app never zooms back out. maximum-scale stops that auto-zoom; iOS ignores it for pinch-zoom, so
// users can still zoom. Not set elsewhere: Android does honour it and would lose pinch-zoom.
if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)) {
	const vp = document.querySelector('meta[name="viewport"]');
	vp.setAttribute("content", `${vp.getAttribute("content")},maximum-scale=1`);
}
// style.css keys installed-app-only UI (.appOnly) off this class.
if (pwa.isStandalone()) {
	document.documentElement.classList.add("standalone");
	installPullToRefresh();
	// iOS-only WebKit bug; navigator.standalone exists only on iOS.
	if (navigator.standalone === true) installViewportHeal();
}

function parseHashRoute(fullHash) {
	const full = String(fullHash || "#/");

	// OAuth return looks like: "#/oauth#token=...&userId=..."
	// Split on the second '#'
	const secondHashIdx = full.indexOf("#", 1);
	if (secondHashIdx !== -1) {
		const routeHash = full.slice(0, secondHashIdx); // "#/oauth"
		const oauthHash = full.slice(secondHashIdx); // "#token=...&userId=..."
		return { special: { routeHash, paramHash: oauthHash } };
	}

	const frag = full.startsWith("#") ? full.slice(1) : full;
	const pathish = frag && frag !== "" ? frag : "/";

	// Make a fake URL so we can parse "/login?verified=1" inside the hash.
	const u = new URL(pathish.startsWith("/") ? `https://x${pathish}` : `https://x/${pathish}`);
	const parts = u.pathname.replace(/^\/+/, "").split("/").filter(Boolean);
	const params = {};
	for (const [k, v] of u.searchParams.entries()) params[k] = v;
	return { parts, params };
}

let routeSeq = 0;

/* List pages are KEPT ALIVE per history entry, like a native navigation stack: leaving one
 * detaches its DOM (listeners, observers and loaded rows intact), and back/forward to that
 * entry re-attaches it and its scroll position in the same task, with no re-render. A fresh
 * render could only rebuild the first page of rows, so a deep scroll came back blank or at
 * the top. Each kept page holds its whole DOM, hence the cap.
 *
 * Elements marked data-on-restore receive "st:restored" after re-attaching, to catch up on
 * account edits made meanwhile (a star or score changed on the item page). */
const KEEP_MAX = 6;
const kept = new Map(); // entry key -> { nodes, y }, oldest first
let shown = null; // { key, keep, y } of the page in #app
let entrySeq = 0;
history.scrollRestoration = "manual";

function keepable(parsed) {
	if (parsed.special) return false;
	const [first, id] = parsed.parts;
	return first === undefined || first === "stores" || first === "shortlists" || ((first === "store" || first === "shortlist") && id !== undefined);
}

function stashShown($app) {
	if (shown === null || !shown.keep) return;
	const nodes = document.createDocumentFragment();
	nodes.append(...$app.childNodes);
	kept.set(shown.key, { nodes, y: shown.y });
	if (kept.size > KEEP_MAX) kept.delete(kept.keys().next().value);
	shown = null;
}

function route() {
	const $app = document.getElementById("app");
	if (!$app) return;

	// always clean up chart when navigating
	destroyChart();
	destroyStats();

	renderBottomNav();

	// Hash routing puts every page in one document, so a history entry is told apart by its state.
	// Date.now() keeps keys unique across reloads, which keep the entries but not this map.
	if (typeof history.state?.stKey !== "string") {
		history.replaceState({ ...history.state, stKey: `${Date.now()}-${++entrySeq}` }, "");
	}
	const key = history.state.stKey;
	if (shown !== null && shown.key === key) {
		// Straight back to the page still on screen, before the next one rendered.
		++routeSeq;
		return;
	}
	if (shown !== null) shown.y = window.scrollY;

	const hit = kept.get(key);
	if (hit !== undefined) {
		++routeSeq; // drops a render still pending from an earlier navigation
		stashShown($app);
		kept.delete(key);
		$app.replaceChildren(hit.nodes);
		window.scrollTo(0, hit.y);
		shown = { key, keep: true, y: hit.y };
		for (const el of $app.querySelectorAll("[data-on-restore]")) el.dispatchEvent(new Event("st:restored"));
		return;
	}

	// Let the new tab highlight PAINT before the page renders. A page render can hold the main
	// thread for hundreds of ms on a phone, and the tap used to show nothing until it finished.
	// The sequence number drops a render overtaken by a newer navigation.
	const seq = ++routeSeq;
	requestAnimationFrame(() =>
		setTimeout(() => {
			if (seq !== routeSeq) return;
			stashShown($app);
			window.scrollTo(0, 0);
			shown = { key, keep: keepable(parseHashRoute(window.location.hash || "#/")), y: 0 };
			renderRoute($app);
		}, 0),
	);
}

function renderRoute($app) {
	const parsed = parseHashRoute(window.location.hash || "#/");

	// Special double-hash handling (OAuth)
	if (parsed.special) {
		const { routeHash, paramHash } = parsed.special;
		if (routeHash === "#/oauth" && paramHash.startsWith("#token=")) {
			// renderOauth expects window.location.hash to be "#token=..."
			window.location.hash = paramHash;
			return renderOauth($app);
		}
		// fallthrough: treat unknown special as search
		return renderSearch($app);
	}

	const parts = parsed.parts || [];
	const params = parsed.params || {};

	if (parts.length === 0) return renderSearch($app);
	if (parts[0] === "item" && parts[1]) return renderItem($app, decodeURIComponent(parts[1]));
	if (parts[0] === "store" && parts[1]) return renderStore($app, decodeURIComponent(parts[1]));
	if (parts[0] === "stats") return renderStats($app);
	if (parts[0] === "stores") return renderStores($app);

	if (parts[0] === "login") return renderLogin($app, { flash: params });
	if (parts[0] === "signup") return renderSignup($app, { flash: params });
	if (parts[0] === "forgot") return renderForgot($app, { flash: params });
	if (parts[0] === "reset") return renderReset($app, { token: params.token || "" });
	if (parts[0] === "oauth") return renderOauth($app);
	if (parts[0] === "settings") {
		const a = getAuthStatus();
		if (!a.ok || !a.token) {
			location.hash = "#/login";
			return;
		}
		return renderSettings($app);
	}
	if (parts[0] === "connect") return renderConnect($app, params.state);
	if (parts[0] === "shortlists") return renderPublicShortlists($app);

	if (parts[0] === "shortlist") {
		// Preferred: #/shortlist/<uuid>
		if (parts[1]) return renderShortlist($app, decodeURIComponent(parts[1]));

		// Back-compat: redirect #/shortlist -> #/shortlist/<my uuid>
		const a = getAuthStatus();
		if (a.ok && a.userId) {
			location.hash = `#/shortlist/${encodeURIComponent(a.userId)}`;
			return;
		}

		// Not a redirect to #/login: Back would land here again and bounce forward.
		return renderLogin($app, {
			flash: { ...params, prompt: "Log in or sign up to see your shortlist." },
			afterLogin: () => location.replace(`#/shortlist/${encodeURIComponent(getAuthStatus().userId)}`),
		});
	}

	return renderSearch($app);
}

// popstate fires on browser back/forward but NOT on programmatic location.hash changes.
// Use it to detect browser-initiated navigation and keep our sessionStorage nav stack in sync.
let _browserNav = false;
window.addEventListener("popstate", () => { _browserNav = true; });
window.addEventListener("hashchange", () => {
	if (_browserNav) {
		_browserNav = false;
		notifyBrowserBack();
	} else {
		notifyForwardNav();
	}
	route();
});
route();

// Sync color scheme from account in background
(async () => {
	const a = getAuthStatus();
	if (a.ok && a.token) {
		try {
			const d = await getMyDetails();
			if (d && typeof d === "object") applyColorScheme(d.colorScheme ?? null);
		} catch { /* ignore */ }
	}
})();
