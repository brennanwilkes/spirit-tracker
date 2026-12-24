// Remembers a half-finished app connection across a Google or GitHub login, which leaves the site and comes back.
const KEY = "st:connect:pending";
const MAX_AGE_MS = 10 * 60 * 1000; // The MCP worker forgets the sign-in after about as long.

export function rememberConnect(state) {
	sessionStorage.setItem(KEY, JSON.stringify({ state, at: Date.now() }));
}

export function forgetConnect() {
	sessionStorage.removeItem(KEY);
}

export function pendingConnectState() {
	const raw = sessionStorage.getItem(KEY);
	if (raw === null) return null;
	const { state, at } = JSON.parse(raw);
	if (Date.now() - at < MAX_AGE_MS) return state;
	forgetConnect();
	return null;
}
