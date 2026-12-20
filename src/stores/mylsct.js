"use strict";

const { createGulpScanner } = require("../platforms/gulp");

// My Liquor Store, Vancouver (gulp.tech client cl6agu3gsq, store CT), sister of mylsbr: same host and tags, own stock and
// prices. Preview host only; old API generation; pre-tax prices; per-variant rows; stock = quantity > 0 (owner 2026-12-11).
const SITE = "https://myliquorstore.preview.gulp.tech/CT";

const scanCategoryMylsCt = createGulpScanner({
	apiId: "cl6agu3gsq",
	gulpStoreId: "CT",
	siteBase: `${SITE}/`,
	productUrl: (slug, v) => `${SITE}/product/spirits/${encodeURIComponent(slug)}?variant=${encodeURIComponent(v.sku)}`,
	variantImage: false,
	perVariant: true,
});

function createStore(defaultUa) {
	return {
		key: "mylsct",
		region: "BC",
		name: "My Liquor Store CT",
		host: "myliquorstore.preview.gulp.tech",
		ua: defaultUa,
		scanCategory: scanCategoryMylsCt,
		categories: [
			{ key: "whisky", label: "Whisky", startUrl: `${SITE}/category/spirits/whisk-e-y`, allTags: ["spirits", "whisk-e-y"] },
			{ key: "rum", label: "Rum", startUrl: `${SITE}/category/spirits/rum`, allTags: ["spirits", "rum"] },
			{ key: "gin", label: "Gin", startUrl: `${SITE}/category/spirits/gin`, allTags: ["spirits", "gin"] },
		],
	};
}

module.exports = { createStore };
