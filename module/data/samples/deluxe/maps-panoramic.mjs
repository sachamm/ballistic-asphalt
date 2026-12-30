// SPDX-License-Identifier: GPL-3.0-only
// Panoramic tier (80"×40", 8000×4000 px) — 5 varied wide-corridor tactical maps (#989).
const W = 8000;
const H = 4000;

function base(key, name, category, unmarkedGround = "road") {
  return {
    key, name, category, sizeTier: "panoramic", ruleset: "deluxe-1985",
    background: `systems/ballistic-asphalt/assets/samples/deluxe/maps/${key}.jpg`,
    width: W, height: H, padding: 0,
    grid: {type: 1, size: 100, distance: 15, units: "ft"},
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

// 1. Harborfront Avenue (city, 8000×4000)
const harbor = base("m-city-harborfront-ave", "Harborfront Avenue", "city", "road");
rectRegion(harbor, "West harbor cove", 0, 3260, 1200, 540, {kind: "water", depthFeet: 12}, "#163f63");
rectRegion(harbor, "West-center harbor basin", 2200, 3260, 1300, 540, {kind: "water", depthFeet: 12}, "#163f63");
rectRegion(harbor, "East-center harbor basin", 4500, 3260, 1300, 540, {kind: "water", depthFeet: 12}, "#163f63");
rectRegion(harbor, "East harbor cove", 6800, 3260, 1200, 540, {kind: "water", depthFeet: 12}, "#163f63");
rectRegion(harbor, "South harbor channel", 0, 3800, W, 200, {kind: "water", depthFeet: 12}, "#163f63");
rectRegion(harbor, "Quayside shoulder apron", 0, 3040, W, 220, {kind: "shoulder"}, "#64748b");
// Three concrete dock aprons extend out over the basin; gaps are 2" pier drops.
edgeWall(harbor, 0, 3260, 1200, 3260, 1, 2);
edgeWall(harbor, 2200, 3260, 3500, 3260, 1, 2);
edgeWall(harbor, 4500, 3260, 5800, 3260, 1, 2);
edgeWall(harbor, 6800, 3260, 8000, 3260, 1, 2);
for (const [label, x] of [["West", 1200], ["Center", 3500], ["East", 5800]]) {
  rectRegion(harbor, `${label} loading pier`, x, 3260, 1000, 540, {kind: "paved"}, "#64748b");
  edgeWall(harbor, x, 3800, x + 1000, 3800, 1, 2);
  edgeWall(harbor, x, 3260, x, 3800, 1, 2);
  edgeWall(harbor, x + 1000, 3260, x + 1000, 3800, 2, 2);
}
for (const [label, x] of [["Block 1", 320], ["Block 2", 2160], ["Block 3", 4000], ["Block 4", 5840]]) {
  shop(harbor, `${label} freight house`, x, 260, 820, 620, 4);
  shop(harbor, `${label} customs annex`, x + 920, 260, 560, 620, 3);
  rectRegion(harbor, `${label} front curb`, x, 1080, 1480, 18, {kind: "curb"}, "#d84e34");
}
solidRect(harbor, "West crane rail", 1700, 2280, 540, 60, rail, "#f59e0b", 0);
solidRect(harbor, "Mid crane rail", 3740, 2280, 520, 60, rail, "#f59e0b", 0);
solidRect(harbor, "East crane rail", 5760, 2280, 540, 60, rail, "#f59e0b", 0);
harbor.spawns = [
  {id: "west-fast", x: 350, y: 1580, rotation: 90},
  {id: "west-quay", x: 650, y: 2740, rotation: 90},
  {id: "east-fast", x: 7650, y: 1580, rotation: 270},
  {id: "east-quay", x: 7350, y: 2740, rotation: 270}
];
harbor.summary = "A long waterfront boulevard hugs three freight piers hanging over deep harbor water. Collapsible warehouse blocks line the inland curb while exposed pier edges punish wide drifts.";
harbor.scenario = {
  brief: "Smugglers race rival dock patrols across eighty inches of waterfront boulevard. Start at 40 mph heading inward from opposite highway ends.",
  objectives: [
    "Cross the center loading pier apron (between x 3500–4500, y 3260–3800) and escape out the far end of the avenue, or eliminate the opposing crew.",
    "Vehicles driven past the striped yellow-red quay lip plunge 30 ft into deep harbor water and leave play."
  ],
  tacticalNotes: [
    "The wide inland avenue favors high-speed broadsides; weaving behind warehouse blocks breaks missile locks once fronts are breached.",
    "Keep at least a car width inside the pier drop walls when braking toward a dock turn."
  ]
};

// 2. Mile-Long Thunder Strip (arena, 8000×4000)
const thunder = base("m-arena-thunder-strip", "Mile-Long Thunder Strip", "arena", "road");
solidRect(thunder, "North concrete barrier", 120, 120, 7760, 100, heavy, "#a86441", 20);
solidRect(thunder, "South concrete barrier", 120, 3780, 7760, 100, heavy, "#a86441", 20);
solidRect(thunder, "West end wall", 120, 220, 100, 3560, heavy, "#a86441", 20);
solidRect(thunder, "East end wall", 7780, 220, 100, 3560, heavy, "#a86441", 20);
for (const [label, x] of [["West chicane N", 1900], ["Mid chicane N", 3900], ["East chicane N", 5900]]) {
  solidRect(thunder, label, x, 1180, 420, 60, rail, "#ffb134", 0);
}
for (const [label, x] of [["West chicane S", 1900], ["Mid chicane S", 3900], ["East chicane S", 5900]]) {
  solidRect(thunder, label, x, 2760, 420, 60, rail, "#ffb134", 0);
}
solidRect(thunder, "Center tower block", 3760, 1800, 480, 400, {...heavy, heightFeet: 30}, "#64748b", 20);
rectRegion(thunder, "West jump ramp facing east", 2760, 1880, 320, 240, ramp, "#38bdd3");
rectRegion(thunder, "East jump ramp facing west", 4920, 1880, 320, 240, ramp, "#38bdd3");
rectRegion(thunder, "West pit debris", 1100, 1820, 560, 360, {kind: "debris"}, "#ed5930");
rectRegion(thunder, "East pit debris", 6340, 1820, 560, 360, {kind: "debris"}, "#ed5930");
thunder.spawns = [
  {id: "west-n", x: 520, y: 800, rotation: 90},
  {id: "west-s", x: 520, y: 3200, rotation: 90},
  {id: "east-n", x: 7480, y: 800, rotation: 270},
  {id: "east-s", x: 7480, y: 3200, rotation: 270}
];
thunder.summary = "Built for pure straight-line speed, this eighty-inch enclosed drag bowl adds staggered steel chicanes, debris islands, and opposing ramps aimed at the central timing tower.";
thunder.scenario = {
  brief: "Teams run matched high-speed interceptors from opposite ends of the strip at 50 mph. Engage at long range down the outer straightaways.",
  objectives: [
    "Score 1 point for each car crossing past the rival's starting longitude (x 7480 eastbound or x 520 westbound) still able to drive, plus 1 bonus for a clean ramp jump.",
    "Last drivable team wins automatically; otherwise compare points at turn 14."
  ],
  tacticalNotes: [
    "Laser and missile builds thrive on the outer straightaways. Use the center timing tower to force a closer engagement or protect an injured rear axle."
  ]
};

// 3. Interstate Corridor Plaza (stop, 8000×4000)
const corridor = base("m-stop-corridor-plaza", "Interstate Corridor Plaza", "stop", "road");
solidRect(corridor, "North service wall", 0, 80, W, 80, heavy, "#a3543e", 20);
solidRect(corridor, "South service wall", 0, 3840, W, 80, heavy, "#a3543e", 20);
for (const [label, x] of [["West", 600], ["Mid", 3200], ["East", 5800]]) {
  solidRect(corridor, `${label} north bay`, x, 160, 1600, 540, {...heavy, heightFeet: 26}, "#bd5235", 20);
  solidRect(corridor, `${label} south bay`, x, 3300, 1600, 540, {...heavy, heightFeet: 26}, "#797373", 20);
}
for (const [label, x, y] of [
  ["West N island", 1900, 1280], ["East N island", 4900, 1280],
  ["West S island", 1900, 2580], ["East S island", 4900, 2580]
]) {
  solidRect(corridor, label, x, y, 1200, 140, {kind: "fixedObstacle", dp: 30, heightFeet: 12}, "#e9a92c", 20);
}
solidRect(corridor, "Inspection bunker W", 3500, 1800, 360, 400, heavy, "#517179", 20);
solidRect(corridor, "Inspection bunker E", 4140, 1800, 360, 400, heavy, "#517179", 20);
rectRegion(corridor, "Center pedestrian refuge", 3860, 1840, 280, 320, {kind: "bunker"}, "#49deb1");
corridor.spawns = [
  {id: "west-n", x: 350, y: 1580, rotation: 90},
  {id: "west-s", x: 350, y: 2420, rotation: 90},
  {id: "east-n", x: 7650, y: 1580, rotation: 270},
  {id: "east-s", x: 7650, y: 2420, rotation: 270}
];
corridor.summary = "An interstate mega-plaza stretches three freight terminals end-to-end along one heavily fortified corridor. Twin inspection bunkers guard a central pedestrian refuge.";
corridor.scenario = {
  brief: "Convoy escorts clear an ambush stretched across all three service courts. Start at 40 mph from opposite apron gates.",
  objectives: [
    "Push one intact vehicle across the opposite end gate (x 7700 eastbound or x 300 westbound) before turn 16.",
    "Break ties by remaining undamaged fuel islands on your half of the plaza."
  ],
  tacticalNotes: [
    "The wide corridor between north and south bays gives big rigs room to turn around. Pedestrians caught in the center refuge survive crossfire from either lane."
  ]
};

// 4. Redrock Canyon Run (offroad, 8000×4000)
const redrock = base("m-off-redrock-canyon", "Redrock Canyon Run", "offroad", "offroad");
polyRegion(redrock, "Canyon floor gravel wash", [
  [0, 1550], [1800, 1300], [3600, 2000], [5400, 1250], [8000, 1650],
  [8000, 2400], [5400, 2000], [3600, 2750], [1800, 2050], [0, 2350]
], {kind: "gravel"}, "#b4a38a");
solidRect(redrock, "North mesa outcrop W", 900, 320, 1400, 620, {...heavy, dp: 120, heightFeet: 40}, "#9a3412", 20);
solidRect(redrock, "North mesa outcrop E", 4600, 260, 1600, 660, {...heavy, dp: 120, heightFeet: 40}, "#9a3412", 20);
solidRect(redrock, "South mesa outcrop W", 2100, 3080, 1500, 640, {...heavy, dp: 120, heightFeet: 40}, "#9a3412", 20);
solidRect(redrock, "South mesa outcrop E", 5600, 3000, 1500, 680, {...heavy, dp: 120, heightFeet: 40}, "#9a3412", 20);
rectRegion(redrock, "Central drainage ditch W", 1600, 2380, 900, 90, {kind: "ditch", widthFeet: 12, hasRamp: false}, "#835c38");
rectRegion(redrock, "Central drainage ditch E", 5100, 2300, 900, 90, {kind: "ditch", widthFeet: 12, hasRamp: false}, "#835c38");
rectRegion(redrock, "Rockslide rubble N", 3400, 920, 780, 560, {kind: "rubble"}, "#78716c");
rectRegion(redrock, "Rockslide rubble S", 4000, 2860, 760, 540, {kind: "rubble"}, "#78716c");
redrock.spawns = [
  {id: "west-lead", x: 550, y: 1850, rotation: 90},
  {id: "west-wing", x: 320, y: 2150, rotation: 90},
  {id: "east-lead", x: 7450, y: 1950, rotation: 270},
  {id: "east-wing", x: 7680, y: 2220, rotation: 270}
];
redrock.summary = "Eighty inches of red sandstone desert channel traffic along a dry gravel wash pinched between tall mesa outcrops, drainage trenches, and scree slides.";
redrock.scenario = {
  brief: "Outrunners try to slip a pair of desert interceptors through Redrock wash before nightfall. Start at 40 mph heading inward from opposite trailheads.",
  objectives: [
    "Reach the opposing trailhead edge (x 7800 or x 200) with at least one drivable vehicle, or disable all pursuers.",
    "At turn 22, the side whose furthest surviving car progressed farthest down the wash wins."
  ],
  tacticalNotes: [
    "Gravel traction beats the surrounding desert floor, but high-speed cuts around mesa walls open sneaky flanking shots. Watch out for the 12-ft dry ditches flanking the central wash."
  ]
};

// 5. Twin-Span Viaduct (road, 8000×4000)
const viaduct = base("m-road-twin-viaduct", "Twin-Span Viaduct", "road", "offroad");
rectRegion(viaduct, "North deck span", 0, 780, W, 940, {kind: "paved"}, "#334155");
rectRegion(viaduct, "South deck span", 0, 2280, W, 940, {kind: "paved"}, "#334155");
for (const [label, x] of [["West", 1300], ["Center", 3550], ["East", 5800]]) {
  rectRegion(viaduct, `${label} crossover deck`, x, 1720, 900, 560, {kind: "paved"}, "#475569");
  edgeWall(viaduct, x, 1720, x, 2280, 1, 2);
  edgeWall(viaduct, x + 900, 1720, x + 900, 2280, 2, 2);
}
rectRegion(viaduct, "North outer shoulder", 0, 680, W, 100, {kind: "shoulder"}, "#475569");
rectRegion(viaduct, "South outer shoulder", 0, 3220, W, 100, {kind: "shoulder"}, "#475569");
// Outer drop-off edges (2" drop = 30 ft) and gap drop-offs between the twin spans.
edgeWall(viaduct, 0, 680, W, 680, 2, 2);
edgeWall(viaduct, 0, 3320, W, 3320, 1, 2);
for (const [x1, x2] of [[0, 1300], [2200, 3550], [4450, 5800], [6700, W]]) {
  edgeWall(viaduct, x1, 1720, x2, 1720, 1, 2);
  edgeWall(viaduct, x1, 2280, x2, 2280, 2, 2);
}
solidRect(viaduct, "West median blast wall", 1500, 1960, 500, 80, heavy, "#64748b", 20);
solidRect(viaduct, "Center median blast wall", 3750, 1960, 500, 80, heavy, "#64748b", 20);
solidRect(viaduct, "East median blast wall", 6000, 1960, 500, 80, heavy, "#64748b", 20);
viaduct.spawns = [
  {id: "west-n", x: 450, y: 1250, rotation: 90},
  {id: "west-s", x: 450, y: 2750, rotation: 90},
  {id: "east-n", x: 7550, y: 1250, rotation: 270},
  {id: "east-s", x: 7550, y: 2750, rotation: 270}
];
viaduct.summary = "Two parallel highway decks hang above a shadowed industrial chasm, joined by only three narrow crossover bridges shielded by heavy concrete blast walls.";
viaduct.scenario = {
  brief: "Two strike pairs duel across twin elevated spans at 50 mph. Every gap between the crossovers is a clean 30-ft drop into the abyss.",
  objectives: [
    "Break through to the opposing highway exit (x 7800 eastbound or x 200 westbound) with at least one operational vehicle.",
    "Vehicles forced across any striped drop edge fall off the span and are immediately out of the fight."
  ],
  tacticalNotes: [
    "Use the three concrete crossover blast walls to block broadsides while shifting decks, or pin an opponent along the outer shoulder drop."
  ]
};

export const PANORAMIC_MAPS = [harbor, thunder, corridor, redrock, viaduct];
