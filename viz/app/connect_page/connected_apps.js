// "Connected apps" in Settings: how to connect Claude, and the list of apps that have access.
import { esc } from "../dom.js";
import { getConnectTicket } from "../cloud.js";
import { MCP_BASE_URL } from "./mcp.js";

const SCOPE_TEXT = { read: "can see your account", shortlist: "can change your shortlist", settings: "can change settings" };

async function connections(init = {}) {
	const ticket = await getConnectTicket("manage");
	const res = await fetch(`${MCP_BASE_URL}/connections`, {
		...init,
		headers: { authorization: `Bearer ${ticket}`, "content-type": "application/json" },
	});
	if (!res.ok) throw new Error(`connections: HTTP ${res.status}`);
	return await res.json();
}

function appHtml(a) {
	const what = a.scope.map((s) => SCOPE_TEXT[s]).join(", ");
	return `
		<div class="connectedApp">
			<div class="connectedAppText">
				<div class="connectedAppName">${esc(a.name)}</div>
				<div class="small">${a.domain === null ? "" : `${esc(a.domain)} · `}${esc(what)} · since ${new Date(a.connectedAt).toLocaleDateString()}</div>
			</div>
			<button class="btn" type="button" data-disconnect="${esc(a.id)}">Disconnect</button>
		</div>`;
}

export function installConnectedApps($el) {
	const address = `${MCP_BASE_URL}/mcp`;
	$el.innerHTML = `
		<div class="settingsSectionTitle">Connected apps</div>
		<div class="small" style="margin-bottom:10px;">
			Use your shortlist from Claude: in Claude, open Settings, then Connectors, add a custom connector and paste this address.
		</div>
		<div class="linkRow">
			<span class="badge mono badgeClick linkBadge" role="button" tabindex="0" title="Copy address" data-copy>${esc(address)}</span>
			<span class="small" data-copied></span>
		</div>
		<div class="connectedAppList" data-list>
			<button class="btn addRuleBtn" type="button" data-show>Show connected apps</button>
		</div>`;

	const $list = $el.querySelector("[data-list]");
	const $copy = $el.querySelector("[data-copy]");
	const $copied = $el.querySelector("[data-copied]");

	async function copy() {
		try {
			await navigator.clipboard.writeText(address);
			$copied.textContent = "Copied.";
		} catch {
			$copied.textContent = "Copy failed.";
		}
		setTimeout(() => ($copied.textContent = ""), 1200);
	}
	$copy.addEventListener("click", copy);
	$copy.addEventListener("keydown", (e) => {
		if (e.key !== "Enter" && e.key !== " ") return;
		e.preventDefault();
		copy();
	});

	async function show(init) {
		$list.innerHTML = `<div class="small">Loading…</div>`;
		try {
			if (init !== undefined) await connections(init);
			const { apps } = await connections();
			$list.innerHTML = apps.length === 0 ? `<div class="small">No apps are connected.</div>` : apps.map(appHtml).join("");
		} catch (e) {
			console.error(e);
			$list.innerHTML = `<div class="small">Could not load your connected apps.</div><button class="btn addRuleBtn" type="button" data-show>Try again</button>`;
		}
	}
	$list.addEventListener("click", (e) => {
		if (e.target.closest("[data-show]") !== null) return show();
		const $off = e.target.closest("[data-disconnect]");
		if ($off !== null) show({ method: "POST", body: JSON.stringify({ disconnect: $off.dataset.disconnect }) });
	});
}
