// #/connect?state=…: the step between the MCP worker's consent page and the app. It asks nothing: whoever is logged in here goes
// straight back to the worker with a one-minute ticket. That is safe only because the worker refuses the ticket in any browser but
// the one where Allow was pressed; if that check ever goes, this page needs its own confirm button back.
import { AuthError, getAuthStatus, getConnectTicket } from "./cloud.js";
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
	if (!getAuthStatus().ok) return askLogin();

	$app.innerHTML = `
		<div class="authWrap"><div class="card authCard">
			<div class="authTitle">Connecting…</div>
			<div id="connectStatus" class="authSub" aria-live="polite"></div>
		</div></div>`;
	try {
		const ticket = await getConnectTicket("connect", state);
		forgetConnect();
		location.replace(`${MCP_BASE_URL}/connected?${new URLSearchParams({ state, ticket })}`);
	} catch (e) {
		if (e instanceof AuthError) return askLogin();
		console.error(e);
		$app.querySelector(".authTitle").textContent = "Could not connect";
		const $status = document.getElementById("connectStatus");
		$status.innerHTML = `Try again in a minute.<button class="btn btnWide primaryBtn" type="button" style="margin-top:16px;">Try again</button>`;
		$status.querySelector("button").addEventListener("click", () => renderConnect($app, state));
	}
}
