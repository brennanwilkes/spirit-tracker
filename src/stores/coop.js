"use strict";

const { randomUUID } = require("crypto");
const { normalizeSkuKey } = require("../utils/sku");
const { parallelMapStaggered } = require("../utils/async");
const { avoidMassRemoval } = require("../tracker/merge");
const { bottleFacts } = require("../utils/bottle_facts");
const { finalizeCategoryScan } = require("../tracker/finalize");

const BASE = "https://shoponlinewhisky-wine.coopwinespiritsbeer.com";
const SHOP_ID = "16689540";
const ZONE_ID = "856";
const POSTAL_CODE = "T2P3B6";
// Calgary coordinates — matched to the T2P3B6 postal code used for pricing zone
const LATITUDE = 51.048341;
const LONGITUDE = -114.069908;

// World of Whisky (downtown) left the platform on 2026-12-31: its storefront page loads but no shop is behind it. Its
// categories stay below, failing, so its listings are kept: maybe an outage, re-check about 2027-01-08.
//
// The regular Co-op branches (retailer 12350) are the `chain-*` categories: the union of every branch's own stock.
// Prices are the same at all branches (470 shared products, 0 differences, 2027-01-01), so a bottle is read from the
// first branch that has it. Shop ids are the pickup shops, from the storefront's ShopCollectionUnscoped query.
const CHAIN_BASE = "https://onlineshopping.coopwinespiritsbeer.com";
const CHAIN_PATH = "co-op-wine-spirits-beer";
const WOW_SHOP = { name: "world-of-whisky", base: BASE, shopId: SHOP_ID, storePath: "world-of-whisky", postalCode: POSTAL_CODE };
const BRANCHES = [
	{ name: "midtown", locationId: "579162", shopId: "16695794", postalCode: "T2R0G4" },
	{ name: "auburn-bay", locationId: "579151", shopId: "16700217", postalCode: "T3M2G5" },
	{ name: "beddington", locationId: "579154", shopId: "16695896", postalCode: "T3K1J7" },
	{ name: "country-hills", locationId: "579150", shopId: "16696155", postalCode: "T3K5M6" },
	{ name: "creekside", locationId: "579166", shopId: "16695904", postalCode: "T3P0A3" },
	{ name: "crowchild-corner", locationId: "579141", shopId: "16712423", postalCode: "T3E1M4" },
	{ name: "crowfoot", locationId: "579157", shopId: "16711916", postalCode: "T3G2L4" },
	{ name: "dalhousie", locationId: "579165", shopId: "16712420", postalCode: "T3A1Z6" },
	{ name: "forest-lawn", locationId: "579156", shopId: "16696524", postalCode: "T2A0P9" },
	{ name: "greystone", locationId: "579244", shopId: "16695347", postalCode: "T4C2B8" },
	{ name: "high-river", locationId: "579158", shopId: "16718594", postalCode: "T1V0G8" },
	{ name: "kensington", locationId: "579144", shopId: "16712422", postalCode: "T2N3S3" },
	{ name: "kingsland", locationId: "579147", shopId: "16695624", postalCode: "T2H0L6" },
	{ name: "macleod-trail", locationId: "579142", shopId: "16712962", postalCode: "T2H0M4" },
	{ name: "mount-pleasant", locationId: "579163", shopId: "16697051", postalCode: "T2M0H6" },
	{ name: "mountain-ridge", locationId: "579245", shopId: "16696892", postalCode: "T4C0E3" },
	{ name: "oakridge", locationId: "579155", shopId: "16695334", postalCode: "T2V4J8" },
	{ name: "okotoks", locationId: "579152", shopId: "16698389", postalCode: "T0L1T5" },
	{ name: "quarry-park", locationId: "579145", shopId: "16696063", postalCode: "T2C5E1" },
	{ name: "railway-gate", locationId: "579148", shopId: "16695763", postalCode: "T4B4E7" },
	{ name: "richmond-road", locationId: "579161", shopId: "16698147", postalCode: "T3E6K4" },
	{ name: "rocky-ridge", locationId: "579153", shopId: "16696954", postalCode: "T3G5Y6" },
	{ name: "sage-hill", locationId: "579159", shopId: "16695560", postalCode: "T3R1T8" },
	{ name: "seton", locationId: "594621", shopId: "16721126", postalCode: "T3M2P3" },
	{ name: "shawnessy", locationId: "579146", shopId: "16711913", postalCode: "T2Y2Z7" },
	{ name: "sierra-springs", locationId: "579143", shopId: "16695256", postalCode: "T4B2Y1" },
	{ name: "strathmore", locationId: "579160", shopId: "16720977", postalCode: "T1P0E8" },
	{ name: "west-springs", locationId: "579164", shopId: "16695627", postalCode: "T3H4C8" },
].map((b) => ({ ...b, base: CHAIN_BASE, storePath: CHAIN_PATH }));

const HASH_COLLECTION = "5573f6ef85bfad81463b431985396705328c5ac3283c4e183aa36c6aad1afafe";
const HASH_ITEMS = "5116339819ff07f207fd38f949a8a7f58e52cc62223b535405b087e3076ebf2f";
// DefaultShop — returns retailerInventorySessionToken required for SubjectProductsQuery
const HASH_DEFAULT_SHOP = "607e5aea2e2f7b3d8bf89bb7f657ce5c13bc12f89f70a7f7e6b2f1c13ded18a8";
// SubjectProductsQuery — fetches item IDs for a whisky subcategory (subject)
const HASH_SUBJECT = "d08c45dbb44fa9bd673f20b59cd17e23451c992a1e1c1dec06f994025c61965c";

const HEADERS = {
	"x-client-identifier": "web",
	accept: "*/*",
	"content-type": "application/json",
};

// GET the store page with ?unauth-refresh=1 to receive __Host-instacart_sid in Set-Cookie.
// Then call DefaultShop to obtain the retailerInventorySessionToken for subject queries.
async function ensureCoopSession(ctx) {
	if (ctx.store.coop.sessionBooted) return;
	ctx.store.coop.sessionBooted = true; // set before await — host throttler serialises same-host reqs
	await ctx.http.fetchTextWithRetry(
		`${BASE}/store/world-of-whisky?unauth-refresh=1`,
		"coop:session",
		ctx.store.ua,
	);
	const r = await ctx.http.fetchJsonWithRetry(
		graphqlUrl("DefaultShop", {
			postalCode: POSTAL_CODE,
			coordinates: { latitude: LATITUDE, longitude: LONGITUDE },
			addressId: null,
		}, HASH_DEFAULT_SHOP),
		"coop:token",
		ctx.store.ua,
		{ headers: HEADERS },
	);
	ctx.store.coop.inventoryToken = r?.json?.data?.defaultShop?.retailerInventorySessionToken || "";
}

function graphqlUrl(operationName, vars, hash, base = BASE) {
	const variables = encodeURIComponent(JSON.stringify(vars));
	const extensions = encodeURIComponent(
		JSON.stringify({ persistedQuery: { version: 1, sha256Hash: hash } }),
	);
	return `${base}/graphql?operationName=${operationName}&variables=${variables}&extensions=${extensions}`;
}

async function fetchCollectionIds(ctx, slug, shop = WOW_SHOP) {
	const vars = {
		shopId: shop.shopId,
		postalCode: shop.postalCode,
		zoneId: ZONE_ID,
		slug,
		filters: [],
		pageViewId: randomUUID(),
		itemsDisplayType: "collections_items_grid",
		first: 1,
		pageSource: "browse",
	};
	const r = await ctx.http.fetchJsonWithRetry(
		graphqlUrl("CollectionProductsWithFeaturedProducts", vars, HASH_COLLECTION, shop.base),
		`coop:ids:${slug}`,
		ctx.store.ua,
		{ headers: HEADERS },
	);
	const products = r?.json?.data?.collectionProducts;
	// A shop or collection the platform no longer serves answers HTTP 200 with no ids and a nameless collection; a real
	// shop that is out of stock still names it.
	if (!Array.isArray(products?.itemIds) || !products.collection?.name) {
		throw new Error(`coop: ${slug} is not served at ${shop.name}: ${JSON.stringify(r?.json?.errors)}`);
	}
	return products.itemIds;
}

// Subject pages (whisky subcategories) use SubjectProductsQuery.
// The subject id is the "n{digits}" prefix of the subject slug.
async function fetchSubjectIds(ctx, subjectSlug) {
	const subjectId = subjectSlug.match(/^(n\d+)/)?.[1] || subjectSlug;
	const vars = {
		retailerInventorySessionToken: ctx.store.coop.inventoryToken,
		id: subjectId,
		filters: [],
		first: 1,
		pageViewId: randomUUID(),
		pageSource: "browse_subject_items_grid",
		shopId: SHOP_ID,
		postalCode: POSTAL_CODE,
		zoneId: ZONE_ID,
	};
	const r = await ctx.http.fetchJsonWithRetry(
		graphqlUrl("SubjectProductsQuery", vars, HASH_SUBJECT),
		`coop:subj:${subjectSlug}`,
		ctx.store.ua,
		{ headers: HEADERS },
	);
	return Array.isArray(r?.json?.data?.collectionSubjectProducts?.itemIds)
		? r.json.data.collectionSubjectProducts.itemIds
		: [];
}

async function fetchItemBatch(ctx, ids, shop = WOW_SHOP) {
	const vars = { ids, shopId: shop.shopId, zoneId: ZONE_ID, postalCode: shop.postalCode };
	const r = await ctx.http.fetchJsonWithRetry(
		graphqlUrl("Items", vars, HASH_ITEMS, shop.base),
		`coop:items:b${ids.length}`,
		ctx.store.ua,
		{ headers: HEADERS },
	);
	const items = r?.json?.data?.items;
	if (!Array.isArray(items)) throw new Error(`coop: bad item answer: ${JSON.stringify(r?.json?.errors)}`);
	return items;
}

// Co-op sends barcodes without their check digit, and UPC-A ones also without leading zeros: 8068682005 is 080686820055.
function fullBarcode(digits) {
	const body = digits.padStart(11, "0");
	let sum = 0;
	for (let i = 0; i < body.length; i++) sum += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
	return body + ((10 - (sum % 10)) % 10);
}

// Co-op sells every size under one title ("Crown Royal Whisky" is four bottles), and the linker and the site read the size
// from the title. A title without a size already means 700 / 750 ml.
function nameWithSize(name, size) {
	if (/\d\s*(?:ml|l|lt|litres?|liters?)\b/i.test(name)) return name;
	const m = String(size || "").match(/^([\d.]+) ?(ml|l)$/i);
	if (!m) return name;
	const ml = Number(m[1]) * (m[2].toLowerCase() === "l" ? 1000 : 1);
	// The feed has typos such as "750 L" and "1 ml"
	if (ml === 700 || ml === 750 || ml < 50 || ml > 5000) return name;
	return `${name} ${size}`;
}

function itemFromApi(raw, prevDb, shop = WOW_SHOP) {
	if (!raw?.name || !raw?.productId) return null;
	if (raw.availability?.available === false) return null;

	const baseName = String(raw.name).trim();
	if (!baseName) return null;
	const name = nameWithSize(baseName, raw.size);

	const url = `${shop.base}/store/${shop.storePath}/products/${raw.evergreenUrl || raw.productId}`;
	const price = raw.price?.viewSection?.itemCard?.priceString || "";

	const lookupStr = String(raw.viewSection?.retailerLookupCodeString || "");
	const upcMatch = lookupStr.match(/UPC:\s*(\d{10,13})\b/);
	// A bottle without a usable barcode is keyed by a hash of its url. Hash the World of Whisky url for every shop: product
	// ids are shared, so a bottle keeps its key (links, favourites) whichever shop lists it.
	const keyUrl = `${WOW_SHOP.base}/store/${WOW_SHOP.storePath}/products/${raw.evergreenUrl || raw.productId}`;
	// Listings from before 2027-01-02 keep the key they have (a cut-off barcode or a url hash): their links hang on it.
	let rawKey = lookupStr ? "" : `id:${raw.productId}`;
	if (upcMatch) rawKey = `upc:${fullBarcode(upcMatch[1])}`;
	const sku = prevDb.byUrl.get(url)?.sku || normalizeSkuKey(rawKey, { storeLabel: "Co-op World of Whisky", url: keyUrl });

	const img = raw.viewSection?.itemImage?.url || "";

	return { name, price, url, sku, img, ...bottleFacts({ size: raw.size, upc: upcMatch ? fullBarcode(upcMatch[1]) : "" }) };
}

async function ensureChainSession(ctx) {
	if (ctx.store.coop.chainBooted) return;
	ctx.store.coop.chainBooted = true;
	await ctx.http.fetchTextWithRetry(
		`${CHAIN_BASE}/store/${CHAIN_PATH}?unauth-refresh=1`,
		"coop:chain-session",
		ctx.store.ua,
	);
}

async function scanChainCategory(ctx, prevDb, report) {
	const t0 = Date.now();
	await ensureChainSession(ctx);

	const branchIds = await parallelMapStaggered(
		BRANCHES,
		ctx.config.concurrency,
		ctx.config.staggerMs,
		(branch) => fetchCollectionIds(ctx, ctx.cat.coopSlug, branch),
	);

	const branchesByProduct = new Map();
	for (let i = 0; i < BRANCHES.length; i++) {
		const productIds = new Set(ctx.cat.coopExtraProductIds || []);
		for (const id of branchIds[i]) productIds.add(id.slice(id.lastIndexOf("-") + 1));
		for (const productId of productIds) {
			if (!branchesByProduct.has(productId)) branchesByProduct.set(productId, []);
			branchesByProduct.get(productId).push(BRANCHES[i]);
		}
	}
	ctx.logger.ok(`${ctx.catPrefixOut} | ${branchesByProduct.size} products over ${BRANCHES.length} branches`);

	// Each round asks every unresolved product at its next branch; one that is not available there stays for the next.
	const discovered = new Map();
	let scannedPages = BRANCHES.length;
	while (branchesByProduct.size > 0) {
		const idsByBranch = new Map();
		for (const [productId, branches] of branchesByProduct) {
			const branch = branches.shift();
			if (!idsByBranch.has(branch)) idsByBranch.set(branch, []);
			idsByBranch.get(branch).push(`items_${branch.locationId}-${productId}`);
			if (branches.length === 0) branchesByProduct.delete(productId);
		}
		const batches = [];
		for (const [branch, ids] of idsByBranch) {
			for (let i = 0; i < ids.length; i += 24) batches.push({ branch, ids: ids.slice(i, i + 24) });
		}
		const batchResults = await parallelMapStaggered(
			batches,
			ctx.config.concurrency,
			ctx.config.staggerMs,
			({ branch, ids }) => fetchItemBatch(ctx, ids, branch),
		);
		scannedPages += batches.length;
		for (let i = 0; i < batches.length; i++) {
			for (const raw of batchResults[i]) {
				const it = itemFromApi(raw, prevDb, batches[i].branch);
				if (!it) continue;
				discovered.set(it.url, it);
				branchesByProduct.delete(String(raw.productId));
			}
		}
	}
	ctx.logger.ok(`${ctx.catPrefixOut} | Unique products: ${discovered.size}`);

	avoidMassRemoval(prevDb, discovered, ctx, "coop chain graphql", report);
	finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages });
}

async function scanCategoryCoop(ctx, prevDb, report) {
	if (ctx.cat.coopChain) return await scanChainCategory(ctx, prevDb, report);
	const t0 = Date.now();
	await ensureCoopSession(ctx);
	const discovered = new Map();

	let itemIds = ctx.cat.coopSubject
		? await fetchSubjectIds(ctx, ctx.cat.coopSubject)
		: await fetchCollectionIds(ctx, ctx.cat.coopSlug);
	if (itemIds.length === 0) throw new Error(`coop: World of Whisky returned no ids for ${ctx.cat.key}`);
	ctx.logger.ok(`${ctx.catPrefixOut} | IDs fetched: ${itemIds.length}`);

	if (ctx.cat.coopMinusSiblingSubjects) {
		const claimed = new Set();
		for (const sib of ctx.store.categories) {
			if (sib.coopSlug !== ctx.cat.coopSlug || !sib.coopSubject) continue;
			const subjectIds = await fetchSubjectIds(ctx, sib.coopSubject);
			if (subjectIds.length === 0) {
				throw new Error(`coop: subject ${sib.coopSubject} returned no ids; refusing to scan the remainder of ${ctx.cat.coopSlug}`);
			}
			for (const id of subjectIds) claimed.add(id);
		}
		const remainder = [];
		for (const id of itemIds) {
			if (!claimed.has(id)) remainder.push(id);
		}
		ctx.logger.ok(`${ctx.catPrefixOut} | minus sibling subjects (${claimed.size} ids): ${remainder.length} remain`);
		itemIds = remainder;
	}

	const batches = [];
	for (let i = 0; i < itemIds.length; i += 24) batches.push(itemIds.slice(i, i + 24));

	const batchResults = await parallelMapStaggered(
		batches,
		ctx.config.concurrency,
		ctx.config.staggerMs,
		(ids) => fetchItemBatch(ctx, ids),
	);

	for (const items of batchResults) {
		for (const raw of items) {
			const it = itemFromApi(raw, prevDb);
			if (it) discovered.set(it.url, it);
		}
	}

	avoidMassRemoval(prevDb, discovered, ctx, "coop graphql", report);
	ctx.logger.ok(`${ctx.catPrefixOut} | Unique products: ${discovered.size}`);
	finalizeCategoryScan(ctx, prevDb, discovered, report, { t0, scannedPages: batches.length });
}

function createStore(defaultUa) {
	return {
		key: "coop",
		region: "AB",
		name: "Co-op World of Whisky",
		host: "onlineshopping.coopwinespiritsbeer.com",
		hostIntervalMs: 500,
		ua: defaultUa,
		scanCategory: scanCategoryCoop,
		coop: { sessionBooted: false, chainBooted: false, inventoryToken: "" },
		categories: [
			{
				key: "chain-whisky",
				label: "Chain Whisky",
				coopChain: true,
				coopSlug: "n-whiskey-74633",
				startUrl: `${CHAIN_BASE}/store/${CHAIN_PATH}/collections/n-whiskey-74633`,
			},
			{
				key: "chain-rum",
				label: "Chain Rum",
				coopChain: true,
				coopSlug: "n-rum-91943",
				startUrl: `${CHAIN_BASE}/store/${CHAIN_PATH}/collections/n-rum-91943`,
			},
			{
				key: "chain-gin",
				label: "Chain Gin",
				coopChain: true,
				coopSlug: "n-gin-87957",
				// Sold at the branches but missing from their gin collection: Aviation, Drumshanbo Gunpowder, Eau Claire Parlour
				coopExtraProductIds: ["69320265", "18411346", "68916458"],
				startUrl: `${CHAIN_BASE}/store/${CHAIN_PATH}/collections/n-gin-87957`,
			},
			{
				key: "canadian-whisky",
				label: "Canadian Whisky",
				coopSlug: "n-whiskey-64174",
				coopSubject: "n19049482045000700-canadian-72112",
				startUrl: `${BASE}/store/world-of-whisky/collections/n-whiskey-64174/subjects/n19049482045000700-canadian-72112`,
			},
			{
				key: "bourbon-whiskey",
				label: "Bourbon Whiskey",
				coopSlug: "n-whiskey-64174",
				coopSubject: "n19049482149000724-bourbon-96052",
				startUrl: `${BASE}/store/world-of-whisky/collections/n-whiskey-64174/subjects/n19049482149000724-bourbon-96052`,
			},
			{
				key: "scottish-single-malts",
				label: "Scottish Single Malts",
				coopSlug: "n-whiskey-64174",
				coopSubject: "n19049482132000720-scotch-54519",
				startUrl: `${BASE}/store/world-of-whisky/collections/n-whiskey-64174/subjects/n19049482132000720-scotch-54519`,
			},
			{
				key: "american-whiskey",
				label: "American Whiskey",
				coopSlug: "n-whiskey-64174",
				coopSubject: "n19049482064000704-american-89138",
				startUrl: `${BASE}/store/world-of-whisky/collections/n-whiskey-64174/subjects/n19049482064000704-american-89138`,
			},
			{
				key: "other-whisky",
				label: "Other Whisky",
				coopSlug: "n-whiskey-64174",
				coopMinusSiblingSubjects: true,
				startUrl: `${BASE}/store/world-of-whisky/collections/n-whiskey-64174`,
			},
			{
				key: "rum",
				label: "Rum",
				coopSlug: "n-rum-66987",
				startUrl: `${BASE}/store/world-of-whisky/collections/n-rum-66987`,
			},
			{
				key: "gin",
				label: "Gin",
				coopSlug: "n-gin-88900",
				startUrl: `${BASE}/store/world-of-whisky/collections/n-gin-88900`,
			},
		],
	};
}

module.exports = { createStore };
