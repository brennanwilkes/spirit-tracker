/* market.bin: every tracked product and offer as plain number columns, for the spirit-tracker-mcp worker, which has 10 ms of
 * CPU per request and cannot parse the JSON files. Read by src/mcp/market.ts in spirit-tracker-api: change both together and
 * raise FORMAT, so that a worker meeting a layout it does not know fails with a clear error.
 *
 * Layout: uint32 length of the JSON header, the header, then the columns, each on a 4-byte boundary. header.cols gives
 * [type, byte offset, length] with offsets counted from the first column. A "row" is one product in one of the product files,
 * so a bottle that is live at some stores and sold out at others has two rows. */
const FORMAT = 1;

const TYPES = { u8: Uint8Array, u16: Uint16Array, u32: Uint32Array, i32: Int32Array, f32: Float32Array };

const hash = (s, seed) => {
	let h = seed >>> 0;
	for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	return h >>> 0;
};

/** Hashes with no two skus alike, so that the worker never has to compare the sku itself. */
function collisionFreeSeed(skus) {
	for (let seed = 2166136261; seed < 2166136261 + 1000; seed++) {
		const seen = new Set();
		for (const s of skus) seen.add(hash(s, seed));
		if (seen.size === skus.size) return seed;
	}
	throw new Error("market.bin: no collision-free hash seed in 1000 tries");
}

function typed(type, values) {
	const out = TYPES[type].from(values);
	if (type !== "f32") {
		values.forEach((v, i) => {
			if (out[i] !== v) throw new Error(`market.bin: ${v} does not fit ${type}`);
		});
	}
	return out;
}

const cents = (price) => Math.round(price * 100);

function textColumn(lines) {
	const chunks = lines.map((l) => Buffer.from(l));
	const at = [0];
	for (const c of chunks) at.push(at.at(-1) + c.length);
	return { at, bytes: Buffer.concat(chunks) };
}

/** files: [{ name, type, stock, list, lookup }] with `lookup` as written for the public API. */
export function encodeMarket({ generatedAt, stores, files, thresholds, queryRules }) {
	const row = { file: [], at: [], bytes: [], rarity: [], first: [], offers: [0] };
	const offer = { store: [], price: [], was: [], size: [], pack: [], drop: [], event: [] };
	const names = [];
	const ids = [];
	const texts = [];
	const entries = [];
	const skus = new Set();

	files.forEach(({ list, lookup }, f) => {
		const lines = list.length > 0 ? lookup.text.split("\n") : [];
		list.forEach((p, i) => {
			const r = names.length;
			row.file.push(f);
			row.at.push(lookup.offsets[i]);
			row.bytes.push(lookup.offsets[i + 1] - 2 - lookup.offsets[i]);
			row.rarity.push(p.rarity === null ? -1 : p.rarity);
			row.first.push(lookup.first[i]);
			row.offers.push(row.offers.at(-1) + p.offers.length);
			names.push(p.name);
			ids.push([p.id, ...p.aliases].join(" "));
			const text = lines[i].slice(lines[i].indexOf("\t") + 1);
			if (/[^\x20-\x7e]/.test(text)) throw new Error(`market.bin: search text of ${p.id} is not plain ASCII`);
			texts.push(` ${text} \n`);
			for (const sku of [p.id, ...p.aliases]) {
				skus.add(sku);
				entries.push([sku, r]);
			}
			for (const o of p.offers) {
				offer.price.push(o.price === null ? 0 : cents(o.price));
				offer.was.push(o.soldOutAt === undefined && o.previousPrice !== null ? cents(o.previousPrice) : 0);
			}
		});
		for (const k of ["store", "size", "pack", "drop", "event"]) for (const v of lookup[k]) offer[k].push(v);
	});

	const seed = collisionFreeSeed(skus);
	const hashed = entries.map(([sku, r]) => [hash(sku, seed), r]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	const name = textColumn(names);
	const id = textColumn(ids);
	const text = textColumn(texts);
	const columns = {
		skuHash: typed("u32", hashed.map((e) => e[0])),
		skuRow: typed("u16", hashed.map((e) => e[1])),
		file: typed("u8", row.file),
		at: typed("u32", row.at),
		bytes: typed("u32", row.bytes),
		rarity: typed("f32", row.rarity),
		first: typed("i32", row.first),
		offers: typed("u32", row.offers),
		store: typed("u8", offer.store),
		price: typed("u32", offer.price),
		was: typed("u32", offer.was),
		size: typed("u32", offer.size),
		pack: typed("u8", offer.pack),
		drop: typed("u16", offer.drop),
		event: typed("u16", offer.event),
		nameAt: typed("u32", name.at),
		name: name.bytes,
		idAt: typed("u32", id.at),
		id: id.bytes,
		textAt: typed("u32", text.at),
		text: text.bytes,
	};

	const cols = {};
	let size = 0;
	for (const [key, col] of Object.entries(columns)) {
		const type = Buffer.isBuffer(col) ? "u8" : Object.keys(TYPES).find((t) => col instanceof TYPES[t]);
		cols[key] = [type, size, col.length];
		size += (col.byteLength + 3) & ~3;
	}
	const header = Buffer.from(
		JSON.stringify({
			format: FORMAT,
			generatedAt,
			seed,
			thresholds,
			queryRules,
			stores: stores.map((s) => [s.id, s.label, s.region, s.cities, s.favourite]),
			files: files.map((f) => [f.name, f.type, f.stock, f.lookup.bytes]),
			cols,
		}),
	);
	const base = (4 + header.length + 3) & ~3;
	const out = Buffer.alloc(base + size);
	out.writeUInt32LE(header.length, 0);
	header.copy(out, 4);
	for (const [key, col] of Object.entries(columns)) {
		Buffer.from(col.buffer, col.byteOffset, col.byteLength).copy(out, base + cols[key][1]);
	}
	return out;
}

/** Reads the finished file back and compares every sku and offer with the products it was made from. */
export function checkMarket(buf, files) {
	const headerBytes = buf.readUInt32LE(0);
	const h = JSON.parse(buf.toString("utf8", 4, 4 + headerBytes));
	const base = (4 + headerBytes + 3) & ~3;
	const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
	const c = {};
	for (const [key, [type, at, length]] of Object.entries(h.cols)) c[key] = new TYPES[type](ab, base + at, length);
	const fail = (sku, what) => {
		throw new Error(`market.bin disagrees with the product files: ${sku} ${what}`);
	};
	const rowsOf = new Map();
	c.skuHash.forEach((x, i) => {
		if (!rowsOf.has(x)) rowsOf.set(x, []);
		rowsOf.get(x).push(c.skuRow[i]);
	});
	const slice = (col, at, r) => Buffer.from(col.buffer, col.byteOffset + at[r], at[r + 1] - at[r]).toString("utf8");
	let r = 0;
	files.forEach(({ list, lookup }, f) => {
		list.forEach((p, i) => {
			for (const sku of [p.id, ...p.aliases]) if (!rowsOf.get(hash(sku, h.seed))?.includes(r)) fail(sku, "is not found by its hash");
			if (c.file[r] !== f || c.at[r] !== lookup.offsets[i]) fail(p.id, "file position");
			if (slice(c.name, c.nameAt, r) !== p.name) fail(p.id, "name");
			if (slice(c.id, c.idAt, r) !== [p.id, ...p.aliases].join(" ")) fail(p.id, "skus");
			if (c.offers[r + 1] - c.offers[r] !== p.offers.length) fail(p.id, "offer count");
			p.offers.forEach((o, k) => {
				const x = c.offers[r] + k;
				if (h.stores[c.store[x]][0] !== o.store) fail(p.id, "store");
				if (c.price[x] !== (o.price === null ? 0 : cents(o.price))) fail(p.id, "price");
				if (c.size[x] !== (o.sizeMl === null ? 0 : o.sizeMl)) fail(p.id, "size");
			});
			r++;
		});
	});
	if (r !== c.file.length) fail("total", "row count");
}
