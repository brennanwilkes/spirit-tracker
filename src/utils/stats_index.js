"use strict";

const { BOTTLERS } = require("./stats_classify");

/**
 * What #/stats tracks. The lists are curated by hand: any SKU of a bottle will do, links fold it to its group.
 * `node tools/check_stats_lists.mjs` (from the data worktree) reports new bottles worth adding; refresh about once a year.
 */

/** Per index: [bottle, its SKUs]. Yearly releases (A'bunadh, Octomore, Cairdeas) are one bottle with every edition;
 * another age, flavour, finish or size never is (a 12-pack, a $3 mini and a 30 year old were in here until 2026-12-29).
 * cs (owner 2027-01-01): the same product every batch or year, at about the same price, sold mainly on its strength; nothing over 18 years and no
 * Diageo Special Releases but Lagavulin 12. It is the only definition of cask strength on the page: every tab reads it. */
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
		["Aberlour A'bunadh", ["573352","u:d86ee58f"]],
		["A'bunadh Alba", ["108649"]],
		["Ardbeg 10 CS", ["142993"]],
		["Ardbeg Corryvreckan", ["021758"]],
		["Ardbeg Uigeadail", ["202028"]],
		["Ardnahoe CS", ["139996","150535"]],
		["Ardnamurchan CS", ["458161"]],
		["Arran Machrie Moor CS", ["405332"]],
		["Arran Quarter Cask Bothy", ["011364"]],
		["Arran Sherry Cask Bodega", ["039152"]],
		["BenRiach CS", ["811973"]],
		["Benromach CS", ["129028","223719","372593"]],
		["Bunnahabhain 12 CS", ["134183","152218"]],
		["Deanston Virgin Oak CS", ["898104"]],
		["Edradour 12 CS", ["136920","153032","335169","895454","142326","c:335169:edradour12csno5"]],
		["Glen Scotia Victoriana", ["015548"]],
		["GlenAllachie 10 CS", ["100486","150242","262179","309974","426265","869565","887131"]],
		["GlenDronach CS", ["447720"]],
		["Glenfarclas 105", ["125930"]],
		["Glengoyne CS", ["133240"]],
		["Highland Park CS", ["870842","463656","382625","112234","140588"]],
		["Ileach CS", ["730091"]],
		["Kilchoman Batch Strength", ["104956"]],
		["Kilchoman Machir Bay CS", ["427722","876320"]],
		["Kilchoman Sanaig CS", ["274627"]],
		["Kilkerran 8 CS", ["123236"]],
		["Kilkerran Heavily Peated", ["129090","137970","147422"]],
		["Kingsbarns Balcomie CS", ["888645"]],
		["Lagavulin 12 CS", ["871984","235427","111950","131336","826106","778143"]],
		["Laphroaig 10 CS", ["115676","895297","u:86e41c7f"]],
		["Laphroaig Cairdeas", ["105540","134013","153535","upc:501001900002","1049495"]],
		["Lindores Friar John Cor", ["102886","885007"]],
		["Lochlea CS", ["892326","111105","136426"]],
		["Longrow 100 Proof", ["122563"]],
		["Macallan 12 110 Proof", ["151483"]],
		["Macallan Classic Cut", ["1049451","367792","112237","132943","870826"]],
		["Ncnean CS", ["128388"]],
		["Octomore", ["076326","1049485","111168","139823","139826","139827","111166","111167","338614","338619","339022","837990","873555","873611","873612","1037816","154792","154793","154794","808376","837989","857695","808602"]],
		["Peat's Beast Batch Strength", ["480076"]],
		["Peat's Beast PX", ["480093"]],
		["Raasay CS", ["112009"]],
		["Smokehead High Voltage", ["110484"]],
		["Spey Fumare", ["485833"]],
		["Spey Tenne", ["487292"]],
		["Spey Trutina", ["485830"]],
		["Tamdhu Batch Strength", ["881520","140556","8289153","863129","845149"]],
		["Tomatin CS", ["203565"]],
		["Torabhaig Batch Strength", ["100134"]],
		["Tullibardine Murray", ["155307"]],
		["Wolfburn Langskip", ["152799"]],
	],
};

/** Seen and turned down, so the check stops suggesting them. */
const NOT_IN_INDEX = [
	...["111943", "131340", "235388", "111946", "131338", "235534", "1043417", "235526", "1054904", "131337", "1043420", "893565", "111944", "131339"], // Special Releases
	...["139860", "2337677", "8289170"], // A'bunadh Sherry Cask Collection; Octomore 3.1 and 7.1 at collector prices
];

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
 * Who makes what, for the tabs of the sell-outs. These decide the tab, never which bottles are drawn: that is a rule (sellOut in
 * tools/build_viz_stats.mjs). So they are broad on purpose, with houses that have nothing selling out today. A bourbon in neither list is not drawn.
 */
const CAMPBELTOWN = /springbank|longrow|hazelburn|kilkerran|glengyle|glen ?scotia|campbell?town|machrihanish|dal riata|witchburn|j\.? ?(&|and) ?a\.? mitchell/i;
/** Buffalo Trace and its brands, Michter's, Willett. */
const ALLOCATED_HOUSES =
	/buffalo trace|eagle rare|e\.? ?h\.? ?taylor|colonel taylor|blanton|weller|\bstagg\b|van winkle|rock hill farms|elmer t|hancock'?s president|thomas h\.? handy|old charter|sazerac rye|michter|bomberger|shenk|willett|rowan'?s creek|noah'?s mill|johnny drum|kentucky vintage|old bardstown/i;
/** The other big, old American distilleries: Jack Daniel's, Dickel, Brown-Forman, Heaven Hill, Beam, Maker's Mark, Wild Turkey, Four Roses, Barton, Diageo, Lux Row. */
const CLASSIC_HOUSES =
	/jack daniel|dickel|old forester|woodford|king of kentucky|cooper'?s craft|early times|heaven hill|elijah craig|larceny|bernheim|evan williams|old fitzgerald|henry mckenna|parker'?s heritage|rittenhouse|pikesville|mellow corn|jim beam|booker'?s|baker'?s|knob creek|basil hayden|little book|hardin'?s creek|old grand.?dad|old overholt|old crow|old tub|legent|maker'?s mark|wild turkey|russell'?s|four roses|\b1792\b|very old barton|bulleit|i\.? ?w\.? harper|blade (&|and) bow|orphan barrel|angel'?s envy|ezra brooks|old ezra|rebel (yell|100|kentucky|bourbon|cask|root)|yellowstone|jefferson'?s/i;
/** Chosen, not ranked: Berry Bros and Carn Mor arrive too rarely; the Laings, Elixir, Rattray and Boutique-y sell slowly. */
const SELL_BOTTLERS = [
	{ label: "SMWS", match: /smws|scotch malt whisky society/i },
	...["Signatory", "Cadenhead", "Gordon & MacPhail", "North Star", "Decadent Drinks", "Living Souls", "Bedford Park"].map((label) => ({
		label,
		match: BOTTLERS.find(([name]) => name === label)[1],
	})),
];

module.exports = { INDEXES, NOT_IN_INDEX, PRICE_BRANDS, GAP_BRANDS, CAMPBELTOWN, ALLOCATED_HOUSES, CLASSIC_HOUSES, SELL_BOTTLERS };
