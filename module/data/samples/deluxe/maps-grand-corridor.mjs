// SPDX-License-Identifier: GPL-3.0-only
// Grand Corridor tier (140"×70", 7000×3500 px at grid.size 50) — 6 varied 6-spawn wide maps (#1005).
const W = 7000;
const H = 3500;

function base(key, name, category, unmarkedGround = "road") {
  return {
    key, name, category, sizeTier: "grandCorridor", ruleset: "deluxe-1985",
    background: `systems/ballistic-asphalt/assets/samples/deluxe/maps/${key}.jpg`,
    width: W, height: H, padding: 0,
    grid: {type: 1, size: 50, distance: 15, units: "ft"},
    unmarkedGround, walls: [], regions: []
  };
}

function box(x, y, w, h) {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

function rectRegion(map, name, x, y, w, h, terrain, color) {
  map.regions.push({
    name, color,
    elevation: {bottom: 0, top: terrain.heightFeet ?? null},
    shapes: [{type: "rectangle", x, y, width: w, height: h}],
    flags: {"ballistic-asphalt": {terrain: {...terrain}}}
  });
}

function polyRegion(map, name, points, terrain, color) {
  map.regions.push({
    name, color,
    elevation: {bottom: 0, top: terrain.heightFeet ?? null},
    shapes: [{type: "polygon", points: points.flat(), hole: false}],
    flags: {"ballistic-asphalt": {terrain: {...terrain}}}
  });
}

function addWalls(map, points, sense = 20) {
  for (let i = 0; i < points.length; i++) {
    map.walls.push({
      c: [...points[i], ...points[(i + 1) % points.length]],
      dir: 0, door: 0, ds: 0, move: 20, sight: sense, light: sense, sound: sense
    });
  }
}

function solidRect(map, name, x, y, w, h, terrain, color, sense = 20) {
  rectRegion(map, name, x, y, w, h, terrain, color);
  addWalls(map, box(x, y, w, h), sense);
}

function edgeWall(map, x1, y1, x2, y2, dir, inches) {
  map.walls.push({
    c: [x1, y1, x2, y2], dir, door: 0, ds: 0,
    move: 0, sight: 0, light: 0, sound: 0,
    flags: {"ballistic-asphalt": {edge: inches}}
  });
}

function shop(map, name, x, y, w, h, dp) {
  rectRegion(map, name, x, y, w, h, {
    kind: "fixedObstacle", wall: "heavy", dp, heightFeet: 18, collapseAt: dp, breaches: []
  }, "#467686");
}

const heavy = {kind: "fixedObstacle", wall: "heavy", dp: 80, heightFeet: 18};
const rail = {kind: "crashBarrier", heightFeet: 3};
const ramp = {kind: "ramp", angle: 20};

// 1. Canalfront Boulevard (city, 7000×3500 = 140"×70", 6 spawns, outward edge: 2 drops)
const canal = base("m-city-canal-boulevard", "Canalfront Boulevard", "city", "road");
rectRegion(canal, "West canal cove", 0, 2820, 1000, 480, {kind: "water", depthFeet: 12}, "#163f63");
rectRegion(canal, "West-center canal basin", 1820, 2820, 1270, 480, {kind: "water", depthFeet: 12}, "#163f63");
rectRegion(canal, "East-center canal basin", 3910, 2820, 1270, 480, {kind: "water", depthFeet: 12}, "#163f63");
rectRegion(canal, "East canal cove", 6000, 2820, 1000, 480, {kind: "water", depthFeet: 12}, "#163f63");
rectRegion(canal, "South canal channel", 0, 3300, W, 200, {kind: "water", depthFeet: 12}, "#163f63");
rectRegion(canal, "Canal quayside shoulder", 0, 2640, W, 180, {kind: "shoulder"}, "#64748b");
// Three concrete loading piers jutting south into deep canal water
edgeWall(canal, 0, 2820, 1000, 2820, 1, 2);
edgeWall(canal, 1820, 2820, 3090, 2820, 1, 2);
edgeWall(canal, 3910, 2820, 5180, 2820, 1, 2);
edgeWall(canal, 6000, 2820, W, 2820, 1, 2);
for (const [label, x] of [["West", 1000], ["Center", 3090], ["East", 5180]]) {
  rectRegion(canal, `${label} canal pier`, x, 2820, 820, 480, {kind: "paved"}, "#64748b");
  edgeWall(canal, x, 3300, x + 820, 3300, 1, 2);
  edgeWall(canal, x, 2820, x, 3300, 1, 2);
  edgeWall(canal, x + 820, 2820, x + 820, 3300, 2, 2);
}
for (const [label, x] of [["B1", 260], ["B2", 1600], ["B3", 2940], ["B4", 4280], ["B5", 5620]]) {
  shop(canal, `${label} warehouse`, x, 200, 660, 520, 4);
  shop(canal, `${label} customs`, x + 740, 200, 440, 520, 3);
  rectRegion(canal, `${label} street curb`, x, 880, 1180, 14, {kind: "curb"}, "#d84e34");
}
for (const [label, x] of [["West", 1200], ["Mid W", 2600], ["Mid E", 4000], ["East", 5400]]) {
  solidRect(canal, `${label} crane rail`, x, 1980, 400, 44, rail, "#f59e0b", 0);
}
canal.spawns = [
  {id: "west-n", x: 240, y: 1220, rotation: 90},
  {id: "west-m", x: 240, y: 1700, rotation: 90},
  {id: "west-s", x: 240, y: 2340, rotation: 90},
  {id: "east-n", x: 6760, y: 1220, rotation: 270},
  {id: "east-m", x: 6760, y: 1700, rotation: 270},
  {id: "east-s", x: 6760, y: 2340, rotation: 270}
];
canal.summary = "One hundred forty inches of waterfront boulevard stretch past five collapsible warehouse blocks, four crane crash rails, and three exposed piers hanging over deep canal water.";
canal.scenario = {
  brief: "Smugglers run a three-car package gauntlet down the canal boulevard against intercepting dock patrols. Start at 45 mph from opposite ends.",
  objectives: [
    "Tag the center canal pier (x 3090–3910, y 2820–3300) and escape out the opposing highway exit, or eliminate the rival squad."
  ],
  tacticalNotes: [
    "Striped quay walls and pier sides mark 30-ft drops straight into deep canal water. Long north lanes favor ranged cannons and missiles."
  ]
};

// 2. Double-Length Gauntlet Bowl (arena, 7000×3500 = 140"×70", 6 spawns)
const gauntlet = base("m-arena-double-gauntlet", "Double-Length Gauntlet Bowl", "arena", "road");
solidRect(gauntlet, "North arena wall", 80, 80, 6840, 70, heavy, "#a86441", 20);
solidRect(gauntlet, "South arena wall", 80, 3350, 6840, 70, heavy, "#a86441", 20);
solidRect(gauntlet, "West arena wall", 80, 150, 70, 3200, heavy, "#a86441", 20);
solidRect(gauntlet, "East arena wall", 6850, 150, 70, 3200, heavy, "#a86441", 20);
for (const [label, x] of [["W1", 1280], ["W2", 2680], ["E1", 3980], ["E2", 5380]]) {
  solidRect(gauntlet, `${label} north rail`, x, 980, 340, 44, rail, "#ffb134", 0);
  solidRect(gauntlet, `${label} south rail`, x, 2476, 340, 44, rail, "#ffb134", 0);
}
solidRect(gauntlet, "West pylon tower", 1860, 1570, 360, 360, {...heavy, heightFeet: 30}, "#64748b", 20);
solidRect(gauntlet, "Center pylon tower", 3320, 1570, 360, 360, {...heavy, heightFeet: 34}, "#64748b", 20);
solidRect(gauntlet, "East pylon tower", 4780, 1570, 360, 360, {...heavy, heightFeet: 30}, "#64748b", 20);
rectRegion(gauntlet, "West ramp facing east", 2620, 1650, 220, 200, ramp, "#38bdd3");
rectRegion(gauntlet, "East ramp facing west", 4160, 1650, 220, 200, ramp, "#38bdd3");
rectRegion(gauntlet, "West slag debris", 880, 1590, 440, 320, {kind: "debris"}, "#ed5930");
rectRegion(gauntlet, "East slag debris", 5680, 1590, 440, 320, {kind: "debris"}, "#ed5930");
gauntlet.spawns = [
  {id: "west-n", x: 420, y: 660, rotation: 90},
  {id: "west-m", x: 420, y: 1750, rotation: 90},
  {id: "west-s", x: 420, y: 2840, rotation: 90},
  {id: "east-n", x: 6580, y: 660, rotation: 270},
  {id: "east-m", x: 6580, y: 1750, rotation: 270},
  {id: "east-s", x: 6580, y: 2840, rotation: 270}
];
gauntlet.summary = "Our longest enclosed drag bowl stretches 140 inches past three armored timing pylons, eight staggered steel chicanes, two slag debris pans, and opposing center jump ramps.";
gauntlet.scenario = {
  brief: "Teams race matched high-speed gladiators end-to-end at 50 mph inside the steel-walled gauntlet.",
  objectives: [
    "Cross the rival starting end line (x 6580 eastbound or x 420 westbound) with at least two intact vehicles, or disable the opposing squad."
  ],
  tacticalNotes: [
    "Centerline pylons break extreme-range laser duels into shorter ambush hops around the jump ramps."
  ]
};

// 3. Interstate Mile Strip (stop, 7000×3500 = 140"×70", 6 spawns)
const strip = base("m-stop-interstate-strip", "Interstate Mile Strip", "stop", "road");
solidRect(strip, "North strip wall", 0, 70, W, 60, heavy, "#a3543e", 20);
solidRect(strip, "South strip wall", 0, 3370, W, 60, heavy, "#a3543e", 20);
for (const [label, x] of [["West", 320], ["Mid W", 1980], ["Mid E", 3640], ["East", 5300]]) {
  solidRect(strip, `${label} north bay`, x, 130, 1280, 380, {...heavy, heightFeet: 26}, "#bd5235", 20);
  solidRect(strip, `${label} south bay`, x, 2990, 1280, 380, {...heavy, heightFeet: 26}, "#797373", 20);
}
for (const [label, x, y] of [
  ["West N", 900, 1020], ["Mid N", 3000, 1020], ["East N", 5100, 1020],
  ["West S", 900, 2385], ["Mid S", 3000, 2385], ["East S", 5100, 2385]
]) {
  solidRect(strip, `${label} fuel canopy`, x, y, 1000, 95, {kind: "fixedObstacle", dp: 30, heightFeet: 12}, "#e9a92c", 20);
}
solidRect(strip, "West scale bunker", 2920, 1580, 300, 340, heavy, "#517179", 20);
solidRect(strip, "East scale bunker", 3780, 1580, 300, 340, heavy, "#517179", 20);
rectRegion(strip, "Central pedestrian refuge", 3260, 1610, 480, 280, {kind: "bunker"}, "#49deb1");
strip.spawns = [
  {id: "west-n", x: 240, y: 800, rotation: 90},
  {id: "west-m", x: 240, y: 1750, rotation: 90},
  {id: "west-s", x: 240, y: 2700, rotation: 90},
  {id: "east-n", x: 6760, y: 800, rotation: 270},
  {id: "east-m", x: 6760, y: 1750, rotation: 270},
  {id: "east-s", x: 6760, y: 2700, rotation: 270}
];
strip.summary = "Four paired highway terminals line a mile-long service strip with six canopy fuel islands, twin scale bunkers, and a wide recessed pedestrian refuge.";
strip.scenario = {
  brief: "Convoy escorts clear a linear ambush stretching across 140 inches of service lanes. Start at 40 mph from opposite gates.",
  objectives: [
    "Push two surviving rigs past the opposite end gate (x 6760 or x 240) before turn 20."
  ],
  tacticalNotes: [
    "Fuel canopies break broadsides across the outer lanes while the central refuge keeps dismounted gunners alive."
  ]
};

// 4. Alkali Saltflat Run (offroad, 7000×3500 = 140"×70", 6 spawns)
const saltflat = base("m-off-saltflat-run", "Alkali Saltflat Run", "offroad", "offroad");
polyRegion(saltflat, "Main salt-crust trail", [
  [0, 1300], [1800, 1080], [3500, 1700], [5200, 1080], [7000, 1350],
  [7000, 2100], [5200, 1830], [3500, 2450], [1800, 1830], [0, 2050]
], {kind: "gravel"}, "#c7bcae");
solidRect(saltflat, "NW mesa spine", 780, 220, 1320, 480, {...heavy, dp: 120, heightFeet: 42}, "#9a3412", 20);
solidRect(saltflat, "NE mesa spine", 4900, 220, 1320, 480, {...heavy, dp: 120, heightFeet: 42}, "#9a3412", 20);
solidRect(saltflat, "SW mesa spine", 1420, 2760, 1360, 500, {...heavy, dp: 120, heightFeet: 42}, "#9a3412", 20);
solidRect(saltflat, "SE mesa spine", 4220, 2760, 1360, 500, {...heavy, dp: 120, heightFeet: 42}, "#9a3412", 20);
rectRegion(saltflat, "West dry sinkhole ditch", 1860, 2220, 740, 40, {kind: "ditch", widthFeet: 12, hasRamp: false}, "#835c38");
rectRegion(saltflat, "East dry sinkhole ditch", 4400, 2220, 740, 40, {kind: "ditch", widthFeet: 12, hasRamp: false}, "#835c38");
rectRegion(saltflat, "North scree rubble", 3120, 760, 760, 440, {kind: "rubble"}, "#78716c");
rectRegion(saltflat, "South scree rubble", 3120, 2720, 760, 440, {kind: "rubble"}, "#78716c");
saltflat.spawns = [
  {id: "west-n", x: 300, y: 1520, rotation: 90},
  {id: "west-s", x: 300, y: 1840, rotation: 90},
  {id: "west-wing", x: 640, y: 1680, rotation: 90},
  {id: "east-n", x: 6700, y: 1560, rotation: 270},
  {id: "east-s", x: 6700, y: 1880, rotation: 270},
  {id: "east-wing", x: 6360, y: 1720, rotation: 270}
];
saltflat.summary = "Blinding pale alkali flats funnel a desert pack down 140 inches of compacted gravel between tall sandstone mesa spines, erosion trenches, and angular boulder slides.";
saltflat.scenario = {
  brief: "Six desert raiders chase a courier across flat open saltpan at 50 mph. Unmarked ground counts as off-road.",
  objectives: [
    "Break cleanly across the far trailhead (x 6700 or x 300) with more surviving vehicles than the enemy pack."
  ],
  tacticalNotes: [
    "Extreme visibility favors long-range weapons. Use the four corner mesa spines to break missile locks and watch out for the 12-ft sinkhole ditches flanking the south wash."
  ]
};

// 5. Longbow Airstrip Corridor (military, 7000×3500 = 140"×70", 6 spawns)
const airstrip = base("m-mil-airstrip-corridor", "Longbow Airstrip Corridor", "military", "offroad");
rectRegion(airstrip, "Main concrete runway", 0, 1280, W, 940, {kind: "paved"}, "#334155");
rectRegion(airstrip, "North taxi shoulder", 0, 1140, W, 140, {kind: "shoulder"}, "#475569");
rectRegion(airstrip, "South taxi shoulder", 0, 2220, W, 140, {kind: "shoulder"}, "#475569");
for (const [label, x] of [["NW", 760], ["N Mid", 2960], ["NE", 5160]]) {
  solidRect(airstrip, `${label} hangar`, x, 260, 1080, 560, {...heavy, heightFeet: 34}, "#657789", 20);
}
for (const [label, x] of [["SW", 760], ["S Mid", 2960], ["SE", 5160]]) {
  solidRect(airstrip, `${label} bunker`, x, 2680, 1080, 560, {...heavy, heightFeet: 28}, "#657789", 20);
}
solidRect(airstrip, "West blast rail", 1840, 1728, 600, 44, rail, "#ecac39", 0);
solidRect(airstrip, "East blast rail", 4560, 1728, 600, 44, rail, "#ecac39", 0);
airstrip.spawns = [
  {id: "west-n", x: 300, y: 1520, rotation: 90},
  {id: "west-m", x: 300, y: 1750, rotation: 90},
  {id: "west-s", x: 300, y: 1980, rotation: 90},
  {id: "east-n", x: 6700, y: 1520, rotation: 270},
  {id: "east-m", x: 6700, y: 1750, rotation: 270},
  {id: "east-s", x: 6700, y: 1980, rotation: 270}
];
airstrip.summary = "A single 140-inch concrete runway cuts straight through desert hardpan flanked by six massive military hangars and hardened bunkers plus twin jet-blast deflector rails.";
airstrip.scenario = {
  brief: "Airbase defenders race interceptor squads down an unbroken runway strip at 50 mph to clear extraction craft before sunset.",
  objectives: [
    "Hold the central runway zone (x 2960–4040, y 1280–2220) uncontested at end of turns 8, 10, and 12, or exit the far threshold."
  ],
  tacticalNotes: [
    "Off-runway desert sand penalizes conventional tires. Helicopters and high-speed interceptors thrive down the open concrete centerline."
  ]
};

// 6. Redrock Canyon Causeway (road, 7000×3500 = 140"×70", 6 spawns, outward edge: 3 drops)
const causeway = base("m-road-canyon-causeway", "Redrock Canyon Causeway", "road", "offroad");
rectRegion(causeway, "North bridge deck", 0, 680, W, 820, {kind: "paved"}, "#334155");
rectRegion(causeway, "South bridge deck", 0, 2000, W, 820, {kind: "paved"}, "#334155");
for (const [label, x] of [["West", 1220], ["Mid W", 2680], ["Mid E", 4140], ["East", 5600]]) {
  rectRegion(causeway, `${label} crossover deck`, x, 1500, 640, 500, {kind: "paved"}, "#475569");
  solidRect(causeway, `${label} blast divider`, x + 160, 1720, 320, 60, heavy, "#64748b", 20);
  edgeWall(causeway, x, 1500, x, 2000, 1, 3);
  edgeWall(causeway, x + 640, 1500, x + 640, 2000, 2, 3);
}
rectRegion(causeway, "North outer shoulder", 0, 590, W, 90, {kind: "shoulder"}, "#475569");
rectRegion(causeway, "South outer shoulder", 0, 2820, W, 90, {kind: "shoulder"}, "#475569");
// 3" (45 ft) canyon chasm drop edges pointing OUTWARD from the paved bridge decks.
edgeWall(causeway, 0, 590, W, 590, 2, 3);
edgeWall(causeway, 0, 2910, W, 2910, 1, 3);
for (const [x1, x2] of [[0, 1220], [1860, 2680], [3320, 4140], [4780, 5600], [6240, W]]) {
  edgeWall(causeway, x1, 1500, x2, 1500, 1, 3);
  edgeWall(causeway, x1, 2000, x2, 2000, 2, 3);
}
causeway.spawns = [
  {id: "west-n", x: 320, y: 1090, rotation: 90},
  {id: "west-s", x: 320, y: 2410, rotation: 90},
  {id: "west-trail", x: 640, y: 1090, rotation: 90},
  {id: "east-n", x: 6680, y: 1090, rotation: 270},
  {id: "east-s", x: 6680, y: 2410, rotation: 270},
  {id: "east-trail", x: 6360, y: 2410, rotation: 270}
];
causeway.summary = "Twin 140-inch concrete bridge decks span a 45-foot redrock canyon chasm, joined by four narrow cross-deck spans anchored with concrete blast walls.";
causeway.scenario = {
  brief: "Strike trios sprint at 55 mph across twin high-altitude canyon decks. Every open lip marks a lethal 45-ft plunge into the ravine below.",
  objectives: [
    "Break through to the opposing highway exit (x 6680 eastbound or x 320 westbound) with at least one operational vehicle."
  ],
  tacticalNotes: [
    "Shift between decks behind the four blast walls to dodge long-range fire without sliding off the yellow-red canyon lips."
  ]
};

export const GRAND_CORRIDOR_MAPS = [canal, gauntlet, strip, saltflat, airstrip, causeway];
