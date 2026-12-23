"use strict";

const { createStore: createSierra, parseProductsSierra } = require("./sierrasprings");
const { createStore: createBSW } = require("./bsw");
const { createStore: createKWM } = require("./kwm");
const { createStore: createKegNCork } = require("./kegncork");
const { createStore: createMaltsAndGrains } = require("./maltsandgrains");
const { createStore: createCraftCellars } = require("./craftcellars");
const { createStore: createBCL } = require("./bcl");
const { createStore: createStrath } = require("./strath");
const { createStore: createTheCrownCellars } = require("./thecrowncellars");
const { createStore: createLiquorano } = require("./liquorano");
const { createStore: createLegacy } = require("./legacyliquor");
const { createStore: createClayton } = require("./clayton");
const { createStore: createMylsBr } = require("./mylsbr");
const { createStore: createMylsCt } = require("./mylsct");
const { createStore: createWclFraser } = require("./wclfraser");
const { createStore: createWclKerrisdale } = require("./wclkerrisdale");
const { createStore: createMarineGateway } = require("./marinegateway");
const { createStore: createGull } = require("./gull");
const { createStore: createCoop } = require("./coop");
const { createStore: createEvolutionLiquor } = require("./evolutionliquor");
const { createStore: createAlwaysLiquor } = require("./alwaysliquor");
const { createStore: createAlbertaBeerExchange } = require("./albertabeerexchange");
const { createStore: createAbasand } = require("./abasand");
const { createStore: createLiquorBank } = require("./liquorbank");
const { createStore: createDevine } = require("./devine");
const { createStore: createTudor } = require("./tudor");
const { createStore: createMixtale } = require("./mixtale");
const { createStore: createDowntownLiquor } = require("./downtownliquor");
const { createStore: createMacoLiquor } = require("./macoliquor");
const { createStore: createVintage } = require("./vintagespirits");
const { createStore: createVessel } = require("./vessel");
const { createStore: createWillowPark } = require("./willowpark");
const { createStore: createArc } = require("./arc");
const { createStore: createClbSpirits } = require("./clbspirits");
const { createStore: createWhiskyDrop } = require("./whiskydrop");
const { createStore: createLime } = require("./lime");
const { createStore: createVineArts } = require("./vinearts");
const { createStore: createCanadianLiquor } = require("./canadianliquor");
const { createStore: createLiquorWarehouse } = require("./liquorwarehouse");
const { createStore: createZyn } = require("./zyn");
const { createStore: createWineAndBeyond } = require("./wineandbeyond");
const { createStore: createHighlander } = require("./highlander");
const { createStore: createLiberty } = require("./liberty");
const { createStore: createRmwsb } = require("./rmwsb");
const { createStore: createColorDeVino } = require("./colordevino");
const { createStore: createNewDistrict } = require("./newdistrict");
const { createStore: createSilverSprings } = require("./silversprings");
const { createStore: createJohnB } = require("./johnb");
const { createStore: createMidIslandCoop } = require("./midislandcoop");
const { createStore: createAngryOtter } = require("./angryotter");
const { createStore: createNeighbourhood } = require("./neighbourhood");
const { createStore: createTenthOnCentral } = require("./tenthoncentral");
const { createStore: createDrinks4Less } = require("./drinks4less");
const { createStore: createKingEdward } = require("./kingedward");
const { createStore: createLangleyLiquorStore } = require("./langleyliquorstore");
const { createStore: createArcRevelstoke } = require("./arcrevelstoke");
const { createStore: createBrentwoodCoop } = require("./brentwoodcoop");
const { createStore: createCheersLiquor } = require("./cheersliquor");
const { createStore: createHopeLiquor } = require("./hopeliquor");
const { createStore: createLogansLiquor } = require("./logansliquor");
const { createStore: createSelectLiquor } = require("./selectliquor");
const { createStore: createLiquorMart } = require("./liquormart");
const { createStore: createSappertonLiquor } = require("./sappertonliquor");
const { createStore: createBordenStLiquor } = require("./bordenstliquor");
const { createStore: createBeaconLanding } = require("./beaconlanding");
const { createStore: createLightHouseBay } = require("./lighthousebay");
const { createStore: createBurrard } = require("./burrard");
const { createStore: createNesters } = require("./nesters");
const { createStore: createTheLanding } = require("./thelanding");
const { createStore: createNorthgate } = require("./northgate");
const { createStore: createValueOn } = require("./valueon");
const { createStore: createUrbanLiquor } = require("./urbanliquor");
const { createStore: createTwistedSpirits } = require("./twistedspirits");
const { createStore: createPublicLiquor } = require("./publicliquor");
const { createStore: createTbcLiquor } = require("./tbcliquor");
const { createStore: createCookStLiquor } = require("./cookstliquor");
const { createStore: createSuttonPlace } = require("./suttonplace");
const { createStore: createFoxAndHounds } = require("./foxandhounds");
const { createStore: createArcVernonSquare } = require("./arcvernonsquare");
const { createStore: createArcVernon58 } = require("./arcvernon58");
const { createStore: createArcGuisachan } = require("./arcguisachan");
const { createStore: createFiveVinesVicPark } = require("./fivevinesvicpark");
const { createStore: createFiveVinesWildwood } = require("./fivevineswildwood");
const { createStore: createFiveVinesWestMarket } = require("./fivevineswestmarket");
const { createStore: createFiveVinesMahogany } = require("./fivevinesmahogany");
const { createStore: createFiveVinesBridgeland } = require("./fivevinesbridgeland");
const { createStore: createBklWineMerchants } = require("./bklwinemerchants");
const { createStore: createBaseline } = require("./baseline");
const { createStore: createLiquorOnMcLeod } = require("./liquoronmcleod");
const { createStore: createPetris } = require("./petris");
const { createStore: createCityCellars } = require("./citycellars");
const { createStore: createLiquorama } = require("./liquorama");
const { createStore: createBorderlineBottles } = require("./borderlinebottles");
const { createStore: createLegacyLiquorAb } = require("./legacyliquorab");
const { createStore: createLiquorExOutlet } = require("./liquorexoutlet");
const { createStore: createHorsemanLiquor } = require("./horsemanliquor");
const { createStore: createSouthParkLiquor } = require("./southparkliquor");
const { createStore: createParksideLiquor } = require("./parksideliquor");
const { createStore: createTagLiquor } = require("./tagliquor");
const { createStore: createLiquor1933Co } = require("./1933liquorco");
const { createStore: createLiquorBarrel } = require("./liquorbarrel");
const { createStore: createMarketWines } = require("./marketwines");
const { createStore: createFrancosLiquor } = require("./francosliquor");
const { createStore: createArgyllLiquorLink } = require("./argyllliquorlink");
const { createStore: createSundanceLiquor } = require("./sundanceliquor");
const { createStore: createMarquis } = require("./marquis");
const { createStore: createCrestwood } = require("./crestwood");
const { createStore: createHintonLiquor } = require("./hintonliquor");
const { createStore: createWowLiquor } = require("./wowliquor");
const { createStore: createBin104 } = require("./bin104");
const { createStore: createShopNSave } = require("./shopnsave");
const { createStore: createEveryWineSpirits } = require("./everywinespirits");
const { createStore: createElbowLiquor } = require("./elbowliquor");

function getStoreRegions() {
	return Object.fromEntries(createStores().map((s) => [s.key, s.region || "unknown"]));
}

function createStores({ defaultUa } = {}) {
	// Order matters: the scheduler (src/tracker/run_all.js) builds its work
	// queue in this order and workers pick the earliest available item, so
	// slow stores should sit near the top to overlap with the fast tail
	// rather than straggle at the end of the run.
	return [
		// Slowest first — W&B paginates ~120 throttled HTML pages (~9 min);
		// gull is rate-limited to a 12s/request throttle.
		createWineAndBeyond(defaultUa),
		createGull(defaultUa),
		// Elbow Liquor: 15 items/page over ~90 HTML pages (whisky), 2.5s/req — slow.
		createElbowLiquor(defaultUa),
		// Existing session/API stores.
		createKWM(defaultUa),
		createCraftCellars(defaultUa),
		createSierra(defaultUa),
		createCoop(defaultUa),
		createEvolutionLiquor(defaultUa),
		createAlwaysLiquor(defaultUa),
		createAlbertaBeerExchange(defaultUa),
		createAbasand(defaultUa),
		createLiquorBank(defaultUa),
		createDevine(defaultUa),
		createStrath(defaultUa),
		createTheCrownCellars(defaultUa),
		createLiquorano(defaultUa),
		createBCL(defaultUa),
		createBSW(defaultUa),
		createWillowPark(defaultUa),
		createVessel(defaultUa),
		createMaltsAndGrains(defaultUa),
		createKegNCork(defaultUa),
		createTudor(defaultUa),
		createMixtale(defaultUa),
		createDowntownLiquor(defaultUa),
		createMacoLiquor(defaultUa),
		createVintage(defaultUa),
		createLegacy(defaultUa),
		createClayton(defaultUa),
		createMylsBr(defaultUa),
		createMylsCt(defaultUa),
		createWclFraser(defaultUa),
		createWclKerrisdale(defaultUa),
		createMarineGateway(defaultUa),
		createArc(defaultUa),
		// Magento; does a budgeted detail-fetch SKU repair pass (slow-ish) so sits high.
		// New Shopify stores, largest catalog first.
		createLime(defaultUa),
		createZyn(defaultUa),
		createCanadianLiquor(defaultUa),
		createLiquorWarehouse(defaultUa),
		createClbSpirits(defaultUa),
		createWhiskyDrop(defaultUa),
		createVineArts(defaultUa),
		createHighlander(defaultUa),
		createLiberty(defaultUa),
		createRmwsb(defaultUa),
		createColorDeVino(defaultUa),
		createNewDistrict(defaultUa),
		createSilverSprings(defaultUa),
		createJohnB(defaultUa),
		createMidIslandCoop(defaultUa),
		createAngryOtter(defaultUa),
		createNeighbourhood(defaultUa),
		createTenthOnCentral(defaultUa),
		createDrinks4Less(defaultUa),
		createKingEdward(defaultUa),
		createLangleyLiquorStore(defaultUa),
		createArcRevelstoke(defaultUa),
		createBrentwoodCoop(defaultUa),
		createCheersLiquor(defaultUa),
		createHopeLiquor(defaultUa),
		createLogansLiquor(defaultUa),
		createSelectLiquor(defaultUa),
		createLiquorMart(defaultUa),
		createSappertonLiquor(defaultUa),
		createBordenStLiquor(defaultUa),
		createBeaconLanding(defaultUa),
		createLightHouseBay(defaultUa),
		createBurrard(defaultUa),
		createNesters(defaultUa),
		createTheLanding(defaultUa),
		createNorthgate(defaultUa),
		createValueOn(defaultUa),
		createUrbanLiquor(defaultUa),
		createTwistedSpirits(defaultUa),
		createPublicLiquor(defaultUa),
		createTbcLiquor(defaultUa),
		createCookStLiquor(defaultUa),
		createSuttonPlace(defaultUa),
		createFoxAndHounds(defaultUa),
		createArcVernonSquare(defaultUa),
		createArcVernon58(defaultUa),
		createArcGuisachan(defaultUa),
		createFiveVinesVicPark(defaultUa),
		createFiveVinesWildwood(defaultUa),
		createFiveVinesWestMarket(defaultUa),
		createFiveVinesMahogany(defaultUa),
		createFiveVinesBridgeland(defaultUa),
		createBklWineMerchants(defaultUa),
		createBaseline(defaultUa),
		createLiquorOnMcLeod(defaultUa),
		createPetris(defaultUa),
		createCityCellars(defaultUa),
		createLiquorama(defaultUa),
		createBorderlineBottles(defaultUa),
		createLegacyLiquorAb(defaultUa),
		createLiquorExOutlet(defaultUa),
		createHorsemanLiquor(defaultUa),
		createSouthParkLiquor(defaultUa),
		createParksideLiquor(defaultUa),
		createTagLiquor(defaultUa),
		createLiquor1933Co(defaultUa),
		createLiquorBarrel(defaultUa),
		createMarketWines(defaultUa),
		createFrancosLiquor(defaultUa),
		createArgyllLiquorLink(defaultUa),
		createSundanceLiquor(defaultUa),
		createMarquis(defaultUa),
		createCrestwood(defaultUa),
		createHintonLiquor(defaultUa),
		createWowLiquor(defaultUa),
		createBin104(defaultUa),
		createShopNSave(defaultUa),
		createEveryWineSpirits(defaultUa),
	];
}

module.exports = { createStores, getStoreRegions, parseProductsSierra };
