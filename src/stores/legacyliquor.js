"use strict";

const { createGulpScanner } = require("../platforms/gulp");

function upgradeOldLegacyUrls(prevDb) {
	const hasOld = prevDb?.byUrl && [...prevDb.byUrl.keys()].some(
		u => /\/LL\/product\/spirits\//.test(u)
	);
	if (!hasOld) return prevDb;

	const newByUrl = new Map();
	for (const [url, item] of prevDb.byUrl.entries()) {
		const upgraded = url.replace(
			/^(https?:\/\/[^/]+)\/LL\/product\/spirits\/[^/]+\/(.+)$/,
			"$1/product/spirits/$2"
		);
		newByUrl.set(upgraded, upgraded !== url ? { ...item, url: upgraded } : item);
	}
	return { ...prevDb, byUrl: newByUrl };
}

const scanCategoryLegacyLiquor = createGulpScanner({
	apiId: "hagnfhf3sq",
	gulpStoreId: "LL",
	siteBase: "https://www.legacyliquorstore.com/",
	productUrl: (slug) => new URL(`/product/spirits/${encodeURIComponent(slug)}`, "https://www.legacyliquorstore.com").toString(),
	variantImage: true,
	perVariant: false,
	prepPrevDb: upgradeOldLegacyUrls,
});

function createStore(defaultUa) {
	return {
		key: "legacyliquor",
		region: "BC",
		name: "Legacy Liquor",
		host: "www.legacyliquorstore.com",
		ua: defaultUa,
		scanCategory: scanCategoryLegacyLiquor,
		categories: [
			{
				key: "whisky",
				label: "Whisky",
				startUrl: "https://www.legacyliquorstore.com/LL/category/spirits/whisky",
				allTags: ["spirits", "whisky"],
			},
			{
				key: "rum",
				label: "Rum",
				startUrl: "https://www.legacyliquorstore.com/LL/category/spirits/rum",
				allTags: ["spirits", "rum"],
			},
			{
				key: "gin",
				label: "Gin",
				startUrl: "https://www.legacyliquorstore.com/LL/category/spirits/gin",
				allTags: ["spirits", "gin"],
			},
		],
	};
}

module.exports = { createStore };
