"use strict";

const { BOTTLERS } = require("./stats_classify");

/**
 * What #/stats tracks. The lists are curated by hand: any SKU of a bottle will do, links fold it to its group.
 * `node tools/check_stats_lists.mjs` (from the data worktree) reports new bottles worth adding; refresh about once a year.
 */

/** Per index: [bottle, its SKUs]. Yearly releases (A'bunadh, Octomore, Cairdeas) are one bottle with every edition;
 * another age, flavour, finish or size never is (a 12-pack, a $3 mini and a 30 year old were in here until 2026-12-29). */
const BOTTLES = {
	gin: [
		["Tanqueray", ["002691"]],
		["Tanqueray No. Ten", ["005207"]],
		["Bombay Sapphire", ["001232"]],
		["Beefeater", ["000570"]],
		["Gordon's", ["001040"]],
		["Hendrick's", ["637504"]],
		["Empress 1908", ["006968"]],
		["Sheringham Seaside", ["776724"]],
		["The Botanist", ["368597","742631"]],
		["Aviation", ["756510"]],
		["Roku", ["211842"]],
		["Drumshanbo Gunpowder", ["083028"]],
		["Citadelle", ["232587"]],
		["Isle of Harris", ["056320"]],
		["Glendalough Wild", ["004677"]],
		["Nikka Coffey", ["187190"]],
		["Gin Mare", ["104458"]],
		["Sipsmith", ["411462"]],
		["Dillon's Dry 7", ["126194"]],
		["Boodles", ["091603"]],
		["Plymouth", ["540682"]],
		["Hayman's", ["168615"]],
		["Fords", ["610790"]],
		["No. 3", ["156737"]],
		["Ungava", ["096214"]],
		["Malfy Originale", ["189897"]],
		["Bulldog", ["115600"]],
		["Martin Miller's", ["473058"]],
		["Brockmans", ["084491"]],
		["Caorunn", ["219562"]],
		["Edinburgh", ["746650"]],
		["Broker's", ["359125"]],
		["Eau Claire Parlour", ["766512"]],
		["Wallflower", ["406579"]],
		["Tanqueray Rangpur", ["760609"]],
		["Citadelle Jardin", ["424245"]],
	],
	rum: [
		["Appleton Signature", ["177808"]],
		["Appleton 8", ["067424"]],
		["Appleton 12", ["067433"]],
		["Appleton 15", ["096953"]],
		["El Dorado 8", ["223790"]],
		["El Dorado 12", ["444711"]],
		["El Dorado 15", ["329797"]],
		["El Dorado 21", ["730868"]],
		["Flor de Caña 7", ["340745"]],
		["Flor de Caña 12", ["134692"]],
		["Flor de Caña 18", ["585836","715386"]],
		["Havana Club 7", ["002478"]],
		["Mount Gay Eclipse", ["123422"]],
		["Mount Gay Black Barrel", ["017465"]],
		["Mount Gay XO", ["557975"]],
		["Diplomático Exclusiva", ["017577"]],
		["Diplomático Mantuano", ["134712"]],
		["Zacapa 23", ["152645"]],
		["Planteray 3 Stars", ["070456"]],
		["Planteray 5", ["115458"]],
		["Planteray XO", ["088401"]],
		["Planteray OFTD", ["066025"]],
		["Smith & Cross", ["509596"]],
		["Black Tot", ["063102"]],
		["Bacardi 8", ["492520"]],
		["Matusalem 15", ["464222"]],
		["Angostura 7", ["060210"]],
		["Appleton 21", ["452938"]],
		["Bacardi 10", ["189542"]],
		["Ron Abuelo 7", ["743170"]],
		["Ron Abuelo 12", ["238584"]],
		["Barceló Imperial", ["241463"]],
		["Brugal 1888", ["113902"]],
		["Don Papa", ["177077"]],
		["Dictador 12", ["142994"]],
		["Santa Teresa 1796", ["820324"]],
		["Kirk & Sweeney 12", ["128880"]],
		["Pusser's Blue Label", ["727300"]],
		["Goslings Black Seal", ["367672"]],
		["Botran 18", ["129708"]],
	],
	nas: [
		["Laphroaig Quarter Cask", ["656546"]],
		["Laphroaig Select", ["254029"]],
		["Laphroaig Lore", ["301515"]],
		["Bruichladdich Classic Laddie", ["368456"]],
		["Kilchoman Machir Bay", ["749725"]],
		["Kilchoman Sanaig", ["238725"]],
		["Auchentoshan Three Wood", ["138495"]],
		["Talisker Storm", ["406496"]],
		["Oban Little Bay", ["569137"]],
		["Glenlivet Founder's Reserve", ["647834"]],
		["Glenlivet Caribbean", ["059077"]],
		["Tamnavulin Double Cask", ["109570"]],
		["Tamnavulin Sherry Cask", ["101844","109541"]],
		["Tomatin Legacy", ["757840"]],
		["Glenfiddich Fire & Cane", ["177562"]],
		["Deanston Virgin Oak", ["537589"]],
		["Glen Scotia Double Cask", ["012743"]],
		["Longrow Peated", ["753890"]],
		["Smokehead", ["052530"]],
		["Glen Garioch Founder's", ["041970"]],
		["Bunnahabhain Stiùireadair", ["135140"]],
		["Bunnahabhain Toiteach", ["086210"]],
		["Bruichladdich Organic", ["445665","802064"]],
		["Laphroaig Elements", ["134977","134979"]],
		["Talisker Port Ruighe", ["777458"]],
		["Talisker Distillers Ed.", ["411044"]],
		["Lagavulin Distillers Ed.", ["364356","411036"]],
		["Dalmore Cigar Malt", ["747216"]],
		["Dalmore Port Wood", ["243799"]],
		["Jura Seven Wood", ["169857"]],
		["Arran Robert Burns", ["190116"]],
		["Arran Barrel Reserve", ["039159"]],
		["Arran Sauternes", ["712323"]],
		["Arran Port Cask", ["715574"]],
		["Lagg Kilmory", ["100660"]],
		["Lagg Corriecravie", ["100661"]],
		["Glen Scotia Victoriana", ["015548"]],
		["Glenrothes Maker's Cut", ["201646"]],
		["Tullibardine Sovereign", ["681205"]],
		["Tullibardine 225", ["755778"]],
		["Tullibardine 228", ["755779"]],
		["Tullibardine 500", ["604058"]],
		["Glenglassaugh Sandend", ["103329"]],
		["Glenglassaugh Portsoy", ["103337"]],
		["Glenturret Triple Wood", ["123358"]],
		["Meikle Tòir Original", ["100501"]],
		["Smokehead Sherry Bomb", ["110463"]],
		["Lochlea Our Barley", ["730008"]],
		["Ardnahoe Infinite Loch", ["121006"]],
		["Ardnahoe Bholsa", ["126456"]],
		["Cù Bòcan Signature", ["064600"]],
		["Glasgow 1770 Original", ["132082"]],
		["Raasay Hebridean", ["124215"]],
		["Bladnoch Vinaya", ["502322"]],
		["Clydeside Stobcross", ["467215"]],
		["The Hearach", ["359343"]],
		["Torabhaig Allt Gleann", ["100133"]],
		["Torabhaig Cnoc na Mòine", ["105886"]],
		["Scapa Glansa", ["082628"]],
		["Ncnean Organic", ["893293"]],
		["Glenmorangie X", ["110282"]],
		["Old Pulteney Harbour", ["121691"]],
	],
	cs: [
		["Aberlour A'bunadh", ["573352","139860","u:d86ee58f"]],
		["A'bunadh Alba", ["108649"]],
		["Glenfarclas 105", ["125930"]],
		["Ardbeg Uigeadail", ["202028"]],
		["Ardbeg Corryvreckan", ["021758"]],
		["Lagavulin 12 CS", ["871984","235427","111950","131336"]],
		["Bunnahabhain 12 CS", ["134183","152218"]],
		["GlenAllachie 10 CS", ["100486","150242","262179","309974","426265","869565","887131"]],
		["GlenDronach CS", ["447720"]],
		["Highland Park CS", ["870842","463656","382625","112234","140588"]],
		["Kilchoman CS", ["427722","104956","274627","876320"]],
		["Arran CS", ["405332"]],
		["Octomore", ["076326","1049485","111168","139823","139826","139827","111166","111167","2337677","338614","338619","339022","8289170","837990","873555","873611","873612"]],
		["Ardnamurchan CS", ["458161"]],
		["Tamdhu Batch Strength", ["881520","140556","8289153","863129"]],
		["Glengoyne CS", ["133240"]],
		["Benromach CS", ["129028","223719","372593"]],
		["Deanston Virgin Oak CS", ["898104"]],
		["Edradour CS", ["136920","153032","335169","895454"]],
		["Macallan 12 110 Proof", ["151483"]],
		["Arran Bothy", ["011364"]],
		["Lochlea CS", ["892326","111105","136426"]],
		["Raasay CS", ["112009"]],
		["Ardnahoe CS", ["139996","150535"]],
		["Tomatin CS", ["203565"]],
		["Tullibardine Murray", ["155307"]],
		["Talisker Special Release", ["111943","131340","235388"]],
		["Roseisle Special Release", ["111946","131338","235534"]],
		["Oban Special Release", ["1043417","235526","1054904","131337"]],
		["Clynelish Special Release", ["1043420","893565"]],
		["Caol Ila Special Release", ["111944"]],
		["Glen Ord Special Release", ["131339"]],
	],
};

/** Seen and turned down, so the check stops suggesting them. */
const NOT_IN_INDEX = [];

const list = (id) => BOTTLES[id].map(([name, skus]) => ({ name, skus }));

/** `bottles` = fixed list, `age` = every official single malt Scotch of that age sold at 3+ stores, `cost` = has a row on the Cost tab. */
const INDEXES = [
	{ id: "whisky", label: "Whisky" },
	{ id: "gin", label: "Gin", bottles: list("gin"), cost: true },
	{ id: "rum", label: "Rum", bottles: list("rum"), cost: true },
	{ id: "nas", label: "NAS", bottles: list("nas"), cost: true },
	{ id: "a10", label: "10 year", age: [10, 10], cost: true },
	{ id: "a12", label: "12 year", age: [12, 12], cost: true },
	{ id: "a15", label: "15/16 year", age: [15, 16], cost: true },
	{ id: "a18", label: "18 year", age: [18, 18], cost: true },
	{ id: "a21", label: "21 - 24 year", age: [21, 24], cost: true },
	{ id: "a25", label: "25 - 30 year", age: [25, 30] },
	{ id: "cs", label: "Cask strength", bottles: list("cs"), cost: true },
	{ id: "ib", label: "Indie" },
	{ id: "smws", label: "SMWS" },
];

/** Brand names as in brands.js: lines on the Prices tab, bars on BC vs AB. */
const PRICE_BRANDS = [
	...["Bowmore", "Laphroaig", "Ardbeg", "Bruichladdich", "Kilchoman", "Bunnahabhain"],
	...["Macallan", "Benromach", "Glenfarclas", "GlenAllachie", "Highland Park", "Arran", "Compass Box"],
	...["Appleton", "El Dorado", "Worthy Park", "Bira", "Planteray", "Mount Gay", "Black Tot"],
	...["Tanqueray", "Bombay", "Hendrick's", "Botanist", "Roku", "Empress", "Sheringham"],
];
const GAP_BRANDS = [
	...["Bowmore", "Laphroaig", "Ardbeg", "Bruichladdich", "Kilchoman", "Bunnahabhain", "Macallan", "Benromach", "Glenfarclas", "GlenAllachie"],
	...["Highland Park", "Arran", "Compass Box", "Appleton", "El Dorado", "Worthy Park", "Bira", "Old Pulteney", "Glen Scotia", "Kavalan", "Craigellachie"],
];

/**
 * Sell-out curves, one line per product. Rows match store names, so a new year, batch or cask joins its line without an edit. Never put
 * two bottles that are sold side by side in one row (Springbank 10 and 15); in a tab the first matching row wins.
 *
 * SELL_PINS: picked by the owner, per tab, in order of importance: a tab draws at most 9 lines (SELL_LINES in tools/build_viz_stats.mjs), its first
 * rows first. A row is drawn once 3 arrivals have sold out or been watched for 60 days, so rows without that (Springbank 12 CS) are waiting, not
 * mistakes. A row is one product or one collection of editions (Cairdeas), never two bottles under one label (owner).
 * Products that qualify by themselves can take spots left over (SELL_OPEN there, 0 = off): see sellOut.
 */
const SELL_PINS = {
	Campbeltown: [
		["Springbank 5", /springbank.*\b5 ?y/i],
		["Springbank 10", /springbank.*\b10 ?y(?!.*(cask matured|local))/i],
		["Springbank 15", /springbank.*\b15 ?y/i],
		["Kilkerran 8 CS", /kilkerran 8\b/i],
		["Kilkerran Heavily Peated", /kilkerran.*(heavily peated|\bhp\b)/i],
		["Longrow 100 Proof", /longrow.*100 proof/i],
		["Springbank 12 CS", /springbank.*\b12\b.*(cask strength|\bcs\b)/i],
		["Springbank 18", /springbank.*\b18 ?y/i],
	],
	Scotch: [
		["Laphroaig Cairdeas", /cairdeas/i],
		["Octomore", /octomore/i],
		["Ardbeg 19", /traigh bhan|ardbeg.*\b19 ?y/i],
		["Loch Gorm", /loch gorm/i],
		["Glenfarclas Family Casks", /glenfarclas.*family cask/i],
		["GlenAllachie Sinteis", /sinteis/i],
		["Arran Barley", /arran.*\bbarley\b/i],
		["Bruichladdich 18", /bruichladdich\W*18\b/i],
		["Springbank Local Barley", /springbank.*local barley/i],
	],
	World: [
		["Chichibu single casks", /chichibu.*single cask/i],
		["Chichibu II", /chichibu ii\b(?!.*sherry)/i],
		["Ichiro's Malt & Grain", /ichiro.*(grain|world)/i],
		["Canadian Club 40s", /(canadian club|chronicles).*\b4\d\b/i],
		["SoV limited releases", /(sons of van|\bsov\b)(?!.*(liqu|coconut|wheated))/i],
		["Kavalan Solist", /solist/i],
	],
	"Allocated bourbon": [
		["Eagle Rare 10", /eagle rare(?!.*\b17\b)/i],
		["E.H. Taylor Small Batch", /taylor.*small batch/i],
		["Weller Antique 107", /weller.*(antique|107)/i],
		["Blanton's Gold", /blanton.*gold/i],
		["Blanton's Green", /blanton.*(green|special reserve)/i],
		["Blanton's Original", /blanton.*original(?!.*collector)/i],
		["Michter's 10", /michter.*\b10\b(?!.*rye)/i],
		["Michter's 10 Rye", /michter.*\b10\b.*rye/i],
		["Michter's BS Rye", /michter.*barrel strength.*rye/i],
		["E.H. Taylor Barrel Proof", /taylor.*barrel proof/i],
		["Weller 12", /weller.*\b12 ?y/i],
		["Stagg", /\bstagg\b/i],
		["Van Winkle", /van winkle/i],
		["Rock Hill Farms", /rock hill farms/i],
	],
	"Classic bourbon": [
		["Jack Daniel's 10", /jack daniel.*\b10 ?y/i],
		["Jack Daniel's BP Rye", /jack daniel.*((barrel (proof|strength)|\bbp\b).*rye|rye.*barrel (proof|strength))/i], // the plain Barrel Proof is a staple
		["Old Forester 1924", /old forester.*1924/i],
		["Elijah Craig Barrel Proof", /elijah craig.*barrel proof/i],
		["Old Grand-Dad 114", /old grand.?dad.*114/i],
		["Woodford Master's", /woodford.*master/i],
		["Woodford Double Oaked", /woodford(?!.*double double).*double o/i],
		["Jack Daniel's 12", /jack daniel.*\b12 ?y/i],
		["Jack Daniel's 14", /jack daniel.*\b14 ?y/i],
		["Maker's Mark Cellar Aged", /maker'?s mark.*cellar/i],
	],
	"Craft bourbon": [
		["Penelope Cooper Series", /penelope.*(cooper|\brio\b|valencia|riviera|\brose\b)/i],
		["Penelope Toasted", /penelope.*toasted/i],
		["Blood Oath", /blood oath/i],
		["Barrell Seagrass", /barrell.*seagrass/i],
		["Barrell Dovetail", /barrell.*dovetail/i],
		["Rare Character", /rare character/i],
	],
};
/** Other releases whose editions count as one product. They compete for the spots left over, and may be at two stores or often in stock, as long as an arrival goes faster than average. */
const SELL_EDITIONS = [
	["Indri Dru", /\bindri dru\b/i],
	["Alberta Premium CS", /alberta premium.*cask strength/i],
	["Angel's Envy CS", /angel'?s envy.*cask strength/i],
	["Bernheim Barrel Proof", /bernheim.*barrel proof/i],
	["Laphroaig 10 CS", /laphroaig.*\b10\b.*cask strength/i],
];
/** Taken off the page by the owner (2026-12-29) to keep every tab readable. They sell fast enough to come back by themselves, so they are named here. */
const SELL_DROPPED = [
	/royal brackla\W*25/i, /lochlea.*fallow/i, /glenallachie.*\b10\b.*(cask strength|batch)/i, /bunadh/i, /bunnahabhain.*\b12\b.*cask strength/i,
	/lagavulin.*offerman/i, /laphroaig.*elements/i, /special release/i, /macallan.*classic cut/i,
	/chichibu.*(peated|sherry)/i, /(sons of van|\bsov\b).*wheated/i, /two brewers/i, /yamazaki.*\b12\b/i, /hakushu.*\b12\b/i, /midleton.*very rare/i, /hinch/i,
	/michter.*(toasted|sour mash)/i, /bomberger/i, /shenk/i,
	/heaven hill.*bottled.in.bond/i, /old forester.*1897/i, /elijah craig.*toasted/i, /larceny.*barrel proof/i, /booker/i, /maker'?s mark.*(private select|community selection|wood finish)/i,
	/penelope.*wheated/i, /chicken cock/i,
];
/**
 * One-off releases, which will not be made again, and bottles the owner turned down: never drawn either. A one-off cannot be told from the data
 * (Kilchoman Maury came back at two stores; a rare bottle may not have come back yet), so a new one that takes a spot is added here.
 */
const SELL_EXCLUDED =
	/basil hayden|kilchoman.*(maury|\b11\b.*sherry)|diamonds are|glenfarclas.*1[789][05]th|harrison ford|mei?kle toir.*\bpx\b|glendronach.*\b(ode|hielan)|time\W*space|aberfeldy\W*45|launois|glencadam\W*10|highland park.*cask strength|benromach.*virgin oak|macallan.*(110|sherry oak)|royal brackla\W*12|tomatin\W*18|tomatin.*\b18 y|nine decades|barrell.*cigar|concertmaster/i;
const rows = (list) => list.map(([label, match]) => ({ label, match }));
for (const tab of Object.keys(SELL_PINS)) SELL_PINS[tab] = rows(SELL_PINS[tab]);
/** Chosen, not ranked: Berry Bros and Carn Mor arrive too rarely; the Laings, Elixir, Rattray and Boutique-y sell slowly. */
const SELL_BOTTLERS = [
	{ label: "SMWS", match: /smws|scotch malt whisky society/i },
	...["Signatory", "Cadenhead", "Gordon & MacPhail", "North Star", "Decadent Drinks", "Living Souls", "Bedford Park"].map((label) => ({
		label,
		match: BOTTLERS.find(([name]) => name === label)[1],
	})),
];

module.exports = { INDEXES, NOT_IN_INDEX, PRICE_BRANDS, GAP_BRANDS, SELL_PINS, SELL_EDITIONS: rows(SELL_EDITIONS), SELL_DROPPED, SELL_EXCLUDED, SELL_BOTTLERS };
