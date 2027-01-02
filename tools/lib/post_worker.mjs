// POST to spirit-tracker-api, signed like the email pack.
import crypto from "node:crypto";

export async function postWorker(path, body) {
	const secret = process.env.EMAIL_PACK_HMAC_SECRET;
	if (!secret) throw new Error("EMAIL_PACK_HMAC_SECRET is not set");
	const ts = Math.floor(Date.now() / 1000);
	const res = await fetch(`https://spirit-tracker-api.brennan-a53.workers.dev${path}`, {
		method: "POST",
		headers: { "content-type": "application/json", "x-spirit-timestamp": String(ts), "x-spirit-signature": `v1=${crypto.createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex")}` },
		body,
		signal: AbortSignal.timeout(15000),
	});
	if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
