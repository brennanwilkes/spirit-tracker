#!/usr/bin/env node
"use strict";
// Hand-run: can this machine's IP read each candidate store? Goes through the tracker's own HTTP client,
// so a pass means an adapter would get through too. Run on CI by .github/workflows/source_access.yaml.
//   node tools/check_source_access.js [--only id,id] [--skip id,id] [--egress label]

const fs = require("fs");
const path = require("path");
const { createHttpClient } = require("../src/core/http");

const UA = fs
	.readFileSync(path.join(__dirname, "../src/main.js"), "utf8")
	.match(/^const DEFAULT_UA = "([^"]+)"/m)[1];

const http = createHttpClient({ maxRetries: 0, timeoutMs: 40000, defaultUa: UA, logger: null });
const text = async (url, opts) => (await http.fetchTextWithRetry(url, "access", UA, opts)).text;
const json = async (url, opts) => (await http.fetchJsonWithRetry(url, "access", UA, opts)).json;

function need(html, re, what) {
	const m = html.match(re);
	if (!m) throw new Error(`answered, but no ${what}; ${describe(html)}`);
	return m;
}

function describe(html) {
	const title = (html.match(/<title[^>]*>([^<]*)/i) || [0, "no title"])[1].trim().replace(/\s+/g, " ").slice(0, 80);
	const wall = html.match(/just a moment|cf-mitigated|datadome|_Incapsula_|px-captcha|perimeterx|are you a robot|access denied/i);
	return `${html.length} bytes, title "${title}"${wall ? `, wall marker "${wall[0]}"` : ""}`;
}

function count(html, re, what) {
	const n = (html.match(re) || []).length;
	if (!n) throw new Error(`answered, but no ${what}; ${describe(html)}`);
	return `${n} ${what}`;
}

const shopify = (base) => async () => {
	const first = (await json(`${base}/products.json?limit=250&page=1`)).products.length;
	if (!first) throw new Error("answered, but 0 products");
	const second = (await json(`${base}/products.json?limit=250&page=2`)).products.length;
	return `${first} + ${second} products on pages 1 and 2`;
};

const woo = (base) => async () => {
	const j = await json(`${base}/wp-json/wc/store/v1/products?per_page=20`);
	if (!Array.isArray(j) || !j.length) throw new Error("answered, but no product list");
	return `${j.length} products on page 1`;
};

// No known product markup to assert for these (most have refused every request so far):
// a person has to judge the title and size.
const unseen = (url) => async () => `READ THIS LINE: ${describe(await text(url))}`;

const CHECKS = {
	lcbo_list: async () => {
		const page = await text("https://www.lcbo.com/en/");
		const [, org, token] = need(
			page,
			/configureCloudV2Endpoint\(\s*["']([^"']+)["']\s*,\s*["']([^"']+)["']/,
			"search settings",
		);
		const q = new URLSearchParams({
			organizationId: org,
			access_token: token,
			numberOfResults: "10",
			aq: '@source==ProductsEN @ec_category=="Products|Spirits|Gin" @ec_visibility==(3,4)',
		});
		const j = await json(`https://platform.cloud.coveo.com/rest/search/v2?${q}`);
		if (!j.totalCount) throw new Error("search answered, but 0 gins");
		return `${j.totalCount} gins`;
	},
	lcbo_stock_page: async () =>
		// Benromach 10: in ~190 stores on 2026-12-23. A real page for a sold-out bottle has no rows at all.
		count(
			await text("https://www.lcbo.com/en/storeinventory/?sku=21976"),
			/class="storediv-inventory"/g,
			"stores with stock",
		),
	saq_list: async () => {
		const page = await text("https://www.saq.com/en/products/spirit/gin");
		const key = need(page, /apiKey: "([0-9a-f]{32})"/, "catalogue settings")[1];
		const env = need(page, /["']?environmentId["']?\s*[:=]\s*["']([^"']+)["']/, "environment id")[1];
		const group = page.match(/["']?customerGroup["']?\s*[:=]\s*["']([^"']+)["']/);
		const query =
			'{productSearch(phrase:"",page_size:5,current_page:1,filter:[{attribute:"categoryPath",eq:"products/spirit/gin"}]){total_count}}';
		const j = await json(`https://catalog-service.adobe.io/graphql?${new URLSearchParams({ query })}`, {
			headers: {
				"X-Api-Key": key,
				"Magento-Environment-Id": env,
				"Magento-Website-Code": "base",
				"Magento-Store-Code": "main_website_store",
				"Magento-Store-View-Code": "en",
				"Content-Type": "application/json",
				...(group ? { "Magento-Customer-Group": group[1] } : {}),
			},
		});
		const n = j.data?.productSearch?.total_count;
		if (!n) throw new Error(`catalogue answered without gins: ${JSON.stringify(j).slice(0, 160)}`);
		return `${n} gins`;
	},
	anbl_list: async () => count(await text("https://www.anbl.com/gin?page=1"), /class="ejs-productitem/g, "product cards"),
	anbl_stock_page: async () =>
		count(
			await text("https://www.anbl.com/canadian-whisky-1/canadian-club-whisky-50ml-10321"),
			/in stock|out of stock|store/gi,
			"store or stock words",
		),
	nlc_list: async () =>
		count(
			await text("https://nlliquor.com/product-category/spirits/category-gin/"),
			/<li class="[^"]*\btype-product\b/g,
			"product cards",
		),
	pei_list: async () =>
		count(
			await text("https://liquorpei.com/product-category/spirits/gin/"),
			/<a href="https:\/\/liquorpei\.com\/products\//g,
			"product links",
		),
	mb_liquormarts: unseen("https://www.liquormarts.ca/"),
	ns_nslc: unseen("https://www.mynslc.com/"),
	ns_harvest: unseen("https://harvestbeerwinespirits.com/"),
	ns_rockhead: unseen("https://rockhead.ca/"),
	ns_westside: unseen("https://www.westsidebeerwinespirits.com/"),
	ns_cristall: unseen("https://www.cristallwinemerchants.com/"),
	ns_liquidassets: shopify("https://lqans.com"),
	ns_highspirits: shopify("https://high-spirits.ca"),
	ns_waternwine: shopify("https://waternwine.ca"),
	ns_bishops: async () =>
		`${(await json("https://bishopscellar.com/wp-json/wc/store/v1/products?per_page=10&category=43")).length} spirits`,
	yt_bigbear: async () => {
		const j = await json(
			"https://bigbearliquor.ca/ht/api/objects/kiosk/products?on_hand=false&is_active=true&page_size=20&page=0",
			{ headers: { cookie: "store_id=4", "X-Requested-With": "XMLHttpRequest" } },
		);
		if (!Array.isArray(j) || !j.length) throw new Error(`answered without a product list: ${JSON.stringify(j).slice(0, 120)}`);
		return `${j.length} products on page 1`;
	},
	sk_willowpark: shopify("https://willowparkwines-sk.com"),
	sk_wineandbeyond: async () => {
		const j = await json("https://www.wineandbeyond.ca/collections/sk-taxliq-collection/products.json?limit=150");
		if (!j.products?.length) throw new Error("answered, but 0 products");
		return `${j.products.length} products in the Saskatchewan collection`;
	},
	sk_coop: shopify("https://shopliquoryxe.ca"),
	sk_sobeys: unseen("https://liquor.sobeys.com/"),
	sk_scarthstreet: shopify("https://www.scarthstreetliquor.com"),
	sk_happyhour: unseen("https://www.happyhourspirits.com/"),
	sk_moosejaw: woo("https://moosejawliquor.com"),
	sk_avalon: woo("https://avalonliquor.ca"),
	sk_yorkton: woo("https://yorktonliquor.ca"),
	sk_urbancellars: unseen("https://urbancellarsliquor.com/products"),
	sk_rayzrs: unseen("https://rayzrscellar.ca/Spirits-12/"),
	sk_fourseasons: async () => {
		const j = await json(
			"https://shop.4seasonspalace.com/api/shop/0/products?p=1&show_on_web=true&sort_by=name_asc&category=&sub_category=&varital_name=&no_item_found=No%20item%20found.&avail_for_sale=false",
			{ headers: { "X-Requested-With": "XMLHttpRequest", Referer: "https://shop.4seasonspalace.com/products" } },
		);
		if (!j.items?.length) throw new Error("answered, but 0 products");
		return `${j.items.length} products on page 1`;
	},
};

function listArg(name) {
	const i = process.argv.indexOf(name);
	if (i === -1) return null;
	const ids = process.argv[i + 1].split(",");
	const unknown = ids.filter((id) => !CHECKS[id]);
	if (unknown.length) throw new Error(`Unknown source: ${unknown.join(", ")}`);
	return ids;
}

async function main() {
	const only = listArg("--only");
	const skip = listArg("--skip") || [];
	const e = process.argv.indexOf("--egress");
	const egress = e === -1 ? "this machine" : process.argv[e + 1];
	const ids = Object.keys(CHECKS).filter((id) => (!only || only.includes(id)) && !skip.includes(id));

	const rows = await Promise.all(
		ids.map(async (id) => {
			try {
				const detail = await CHECKS[id]();
				return { id, result: detail.startsWith("READ THIS LINE") ? "ANSWERED" : "PASS", detail };
			} catch (err) {
				const cause = err.cause?.code ? ` (${err.cause.code})` : "";
				return { id, result: "FAIL", detail: `${err.message}${cause}`.replace(/\s+/g, " ").slice(0, 260) };
			}
		}),
	);

	console.log(`Egress: ${egress}`);
	for (const r of rows) console.log(`${r.result.padEnd(9)} ${r.id.padEnd(16)} ${r.detail}`);

	if (process.env.GITHUB_STEP_SUMMARY) {
		const clean = (s) => s.replace(/\|/g, "/").replace(/[<>`]/g, "");
		fs.appendFileSync(
			process.env.GITHUB_STEP_SUMMARY,
			[
				`### Source access: ${egress}`,
				"",
				"| Source | Result | Detail |",
				"|---|---|---|",
				...rows.map((r) => `| ${r.id} | ${r.result} | ${clean(r.detail)} |`),
				"",
			].join("\n"),
		);
	}
}

main();
