// #/connect?state=…: the step between the MCP worker's consent page and the app. The person says which account to use, and goes
// back to the worker with a one-minute ticket. The worker refuses it in any browser but the one that saw the consent page.
import { esc } from "./dom.js";
import { AuthError, clearAuth, getAuthStatus, getConnectTicket, getMyDetails } from "./cloud.js";
import { renderLogin } from "./auth_page.js";
import { forgetConnect, rememberConnect } from "./connect_page/pending.js";
import { MCP_BASE_URL } from "./connect_page/mcp.js";

export async function renderConnect($app, state) {
	if (state === undefined || state === "") {
		$app.innerHTML = `
			<div class="authWrap"><div class="card authCard">
				<div class="authTitle">Nothing to connect</div>
				<div class="authSub">Start from the app you want to connect, for example Claude.</div>
			</div></div>`;
		return;
	}

	const askLogin = () => {
		rememberConnect(state);
		renderLogin($app, {
			flash: { prompt: "Log in to finish connecting the app." },
			afterLogin: () => renderConnect($app, state),
		});
	};
	const { ok, userId } = getAuthStatus();
	if (!ok) return askLogin();

	$app.innerHTML = `
		<div class="authWrap"><div class="card authCard">
			<div class="authTitle">Finish connecting</div>
			<div class="authSub">The app gets the access you just allowed, for this Spirit Tracker account:</div>
			<div id="connectWho" class="connectWho">…</div>
			<button id="connectGo" class="btn btnWide primaryBtn" type="button" disabled>Continue</button>
			<button id="connectOther" class="btn btnWide secondaryBtn" type="button" style="margin-top:10px;">Use another account</button>
			<div id="connectStatus" class="small" style="margin-top:10px;" aria-live="polite"></div>
		</div></div>`;
	const $go = document.getElementById("connectGo");
	const $status = document.getElementById("connectStatus");

	document.getElementById("connectOther").addEventListener("click", () => {
		clearAuth();
		askLogin();
	});
	$go.addEventListener("click", async () => {
		// Another tab may have switched accounts since this page named one.
		if (getAuthStatus().userId !== userId) return renderConnect($app, state);
		$go.disabled = true;
		$status.textContent = "";
		try {
			const ticket = await getConnectTicket("connect", state);
			forgetConnect();
			location.assign(`${MCP_BASE_URL}/connected?${new URLSearchParams({ state, ticket })}`);
		} catch (e) {
			if (e instanceof AuthError) return askLogin();
			$status.textContent = "Could not connect just now. Try again in a minute.";
			$go.disabled = false;
		}
	});

	try {
		const { email } = await getMyDetails();
		// Older accounts made with Google or GitHub may have no address stored.
		document.getElementById("connectWho").innerHTML = email === undefined ? "Your account" : `<strong>${esc(email)}</strong>`;
		$go.disabled = false;
	} catch (e) {
		if (e instanceof AuthError) return askLogin();
		document.getElementById("connectWho").textContent = "Could not load your account. Check your connection and reload.";
	}
}
