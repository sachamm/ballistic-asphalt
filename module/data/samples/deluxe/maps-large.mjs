// SPDX-License-Identifier: GPL-3.0-only
// Large tier (60"×44", 6000×4400 px) — 5 varied original tactical maps (#989).
const W = 6000;
const H = 4400;

function base(key, name, category, unmarkedGround = "road") {
  return {
    key, name, category, sizeTier: "large", ruleset: "deluxe-1985",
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

function shop(map, name, x, y, w, h, dp) {
  rectRegion(map, name, x, y, w, h, {
    kind: "fixedObstacle", wall: "heavy", dp, heightFeet: 18, collapseAt: dp, breaches: []
  }, "#467686");
}

function arc(cx, cy, r, startDeg, sweepDeg, steps) {
  return Array.from({length: steps + 1}, (_, i) => {
    const a = ((startDeg + (sweepDeg * i) / steps) * Math.PI) / 180;
    return [Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a))];
  });
}

const heavy = {kind: "fixedObstacle", wall: "heavy", dp: 80, heightFeet: 18};
const rail = {kind: "crashBarrier", heightFeet: 3};
const ramp = {kind: "ramp", angle: 20};

// 1. Foundry Market Grid (city, 6000×4400)
const market = base("m-city-market-grid", "Foundry Market Grid", "city", "road");
for (const [label, bx, by] of [
  ["NW", 300, 300], ["N", 2200, 300], ["NE", 4100, 300],
  ["SW", 300, 2900], ["S", 2200, 2900], ["SE", 4100, 2900]
]) {
  shop(market, `${label} produce hall`, bx + 80, by + 80, 620, 480, 4);
  shop(market, `${label} hardware annex`, bx + 880, by + 80, 560, 480, 3);
  shop(market, `${label} corner arcade`, bx + 80, by + 720, 1360, 380, 4);
  rectRegion(market, `${label} north curb`, bx, by + 1180, 560, 16, {kind: "curb"}, "#d84e34");
  rectRegion(market, `${label} east curb`, bx + 1040, by + 1180, 560, 16, {kind: "curb"}, "#d84e34");
}
// Central market plaza island with low stall barricades
rectRegion(market, "Central plaza apron", 2200, 1820, 1600, 760, {kind: "paved"}, "#64748b");
solidRect(market, "Clocktower plinth", 2860, 2060, 280, 280, {...heavy, heightFeet: 32}, "#64748b", 20);
solidRect(market, "West stall rail", 2320, 2170, 360, 60, rail, "#f59e0b", 0);
solidRect(market, "East stall rail", 3320, 2170, 360, 60, rail, "#f59e0b", 0);
market.spawns = [
  {id: "west", x: 350, y: 2350, rotation: 90},
  {id: "east", x: 5650, y: 2050, rotation: 270},
  {id: "north", x: 1900, y: 350, rotation: 180},
  {id: "south", x: 4100, y: 4050, rotation: 0}
];
market.summary = "Six shuttered market blocks ring a broad municipal square. Service alleys cut every block in half while the central clocktower splits east–west gunfire.";
market.scenario = {
  brief: "Four rival couriers converge on the weekend market after curfew to claim the master ledger locked beside the clocktower. Start at 30 mph in the painted street brackets with all weapons live.",
  objectives: [
    "Tag the clocktower drop box by passing your counter center inside the central plaza apron (between x 2200–3800 and y 1820–2580), then carry the packet off any map edge other than your entry side.",
    "Resolve phase damage before scoring. First valid exit with the packet wins. Ties go to highest remaining total armor, then draw.",
    "If no courier escapes by the end of turn 18, compare remaining active cars closest to the plaza apron."
  ],
  tacticalNotes: [
    "Outer avenues offer straight acceleration lanes; interior service alleys break line of sight between heavy storefronts. Enter curbs carefully to avoid hazard rolls.",
    "Every market shop uses collapsible structural regions (3–4 breaches). Static roof artwork stays intact after a breach; check the active Region data for open firing lanes."
  ]
};

// 2. Twin-Ring Foundry Bowl (arena, 6000×4400)
const twinRing = base("m-arena-twin-ring", "Twin-Ring Foundry Bowl", "arena", "road");
solidRect(twinRing, "North retaining wall", 120, 120, 5760, 90, heavy, "#a86441", 20);
solidRect(twinRing, "South retaining wall", 120, 4190, 5760, 90, heavy, "#a86441", 20);
solidRect(twinRing, "West retaining wall", 120, 210, 90, 3980, heavy, "#a86441", 20);
solidRect(twinRing, "East retaining wall", 5790, 210, 90, 3980, heavy, "#a86441", 20);
// Two opposing circular islands create a sweeping figure-8 bowl.
for (const [label, cx] of [["West", 1750], ["East", 4250]]) {
  const island = arc(cx, 2200, 620, 0, 345, 23);
  polyRegion(twinRing, `${label} hub berm`, island, {...heavy, heightFeet: 20}, "#7c4a32");
  addWalls(twinRing, island, 20);
  const northRail = [...arc(cx, 2200, 1280, -130, 80, 8), ...arc(cx, 2200, 1180, -50, -80, 8)];
  polyRegion(twinRing, `${label} north rail`, northRail, rail, "#ffb134");
  addWalls(twinRing, northRail, 0);
  const southRail = [...arc(cx, 2200, 1280, 50, 80, 8), ...arc(cx, 2200, 1180, 130, -80, 8)];
  polyRegion(twinRing, `${label} south rail`, southRail, rail, "#ffb134");
  addWalls(twinRing, southRail, 0);
}
polyRegion(twinRing, "Central slag crossover", arc(3000, 2200, 340, 0, 345, 23), {kind: "debris"}, "#ed5930");
rectRegion(twinRing, "West launch ramp facing east", 2520, 1420, 300, 200, ramp, "#38bdd3");
rectRegion(twinRing, "East launch ramp facing west", 3180, 2780, 300, 200, ramp, "#38bdd3");
twinRing.spawns = [
  {id: "nw", x: 1400, y: 600, rotation: 90},
  {id: "ne", x: 4600, y: 600, rotation: 90},
  {id: "sw", x: 1400, y: 3800, rotation: 270},
  {id: "se", x: 4600, y: 3800, rotation: 270}
];
twinRing.summary = "Two steel hub islands carve a wide foundry floor into a figure-eight circuit around a central slag crossover. Curved steel rails leave shots open while punishing late braking.";
twinRing.scenario = {
  brief: "Four equal-division cars run a figure-eight heat under stadium lights. Start at 40 mph on the four outer corners with weapons hot from phase one.",
  objectives: [
    "Complete two figure-eight loops passing through the central slag crossover between each outer hub sweep, or be the last drivable vehicle remaining.",
    "Track completed crossings manually at phase end. First car to finish two loops wins; if disabled simultaneously, break ties by front armor."
  ],
  tacticalNotes: [
    "Skipping through the central slag pan saves distance but risks tire hazards. The opposing cyan ramps reward fast crossover ambushes; GM records takeoff and landing.",
    "Low perimeter rails block movement without blocking fire. The two solid central hub berms break both movement and line of sight."
  ]
};

// 3. Redstone Freight Depot (stop, 6000×4400)
const redstone = base("m-stop-redstone-depot", "Redstone Freight Depot", "stop", "road");
solidRect(redstone, "North depot wall", 0, 100, 6000, 80, heavy, "#a3543e", 20);
solidRect(redstone, "South depot wall", 0, 4220, 6000, 80, heavy, "#a3543e", 20);
solidRect(redstone, "NW maintenance bay", 180, 180, 1500, 620, {...heavy, heightFeet: 28}, "#bd5235", 20);
solidRect(redstone, "NE freight office", 4320, 180, 1500, 620, {...heavy, heightFeet: 24}, "#797373", 20);
solidRect(redstone, "SW repair garage", 180, 3600, 1500, 620, {...heavy, heightFeet: 28}, "#bd5235", 20);
solidRect(redstone, "SE scale complex", 4320, 3600, 1500, 620, {...heavy, heightFeet: 24}, "#797373", 20);
for (const [label, x, y] of [
  ["West north", 1700, 1320], ["East north", 3100, 1320],
  ["West south", 1700, 2940], ["East south", 3100, 2940]
]) {
  solidRect(redstone, `${label} fuel island`, x, y, 1200, 140, {kind: "fixedObstacle", dp: 30, heightFeet: 12}, "#e9a92c", 20);
}
solidRect(redstone, "Central dispatch bunker", 2720, 1980, 560, 440, heavy, "#517179", 20);
rectRegion(redstone, "North pedestrian refuge", 2850, 1820, 300, 160, {kind: "bunker"}, "#49deb1");
rectRegion(redstone, "South pedestrian refuge", 2850, 2420, 300, 160, {kind: "bunker"}, "#49deb1");
solidRect(redstone, "West yard divider", 720, 2170, 680, 60, rail, "#f59e0b", 0);
solidRect(redstone, "East yard divider", 4600, 2170, 680, 60, rail, "#f59e0b", 0);
redstone.spawns = [
  {id: "west-n", x: 350, y: 1700, rotation: 90},
  {id: "west-s", x: 350, y: 2700, rotation: 90},
  {id: "east-n", x: 5650, y: 1700, rotation: 270},
  {id: "east-s", x: 5650, y: 2700, rotation: 270}
];
redstone.summary = "Two teams of freight rigs contest a four-island highway depot. Paired service bays frame wide passing lanes while pedestrian alcoves cling to the central dispatch bunker.";
redstone.scenario = {
  brief: "Fuel coupons clear only at the far yard gate. Start two haulers or escorts per side at 30 mph heading inward down the north and south approach corridors.",
  objectives: [
    "Cross between any opposite-side pair of fuel islands to stamp a manifest, then exit the opposite side edge of the depot.",
    "Each surviving vehicle that banks a manifest scores 1 point (2 points for the central dispatch lane). Highest score at turn 16 wins."
  ],
  tacticalNotes: [
    "Fuel islands carry 30 DP and block fire; do not run an open broadside through the central gap until escorts clear the opposite divider rail.",
    "The green alcoves north and south of the dispatch bunker protect on-foot crew and leave adjacent asphalt open."
  ]
};

// 4. Pinewood Logging Basin (offroad, 6000×4400)
const pinewood = base("m-off-pinewood-basin", "Pinewood Logging Basin", "offroad", "offroad");
polyRegion(pinewood, "Main timber haul road", [
  [0, 2000], [1600, 1800], [2900, 1100], [4400, 1500], [6000, 1850],
  [6000, 2250], [4400, 1900], [2900, 1500], [1600, 2200], [0, 2400]
], {kind: "gravel"}, "#a8a29e");
polyRegion(pinewood, "South spur track", [
  [1600, 2200], [2600, 3200], [4200, 3300], [5400, 2500], [6000, 2250],
  [6000, 2600], [5500, 2850], [4300, 3650], [2450, 3550], [1250, 2320]
], {kind: "gravel"}, "#a8a29e");
// Each shallow ford spans the full gravel crossing, including the angled road edges.
polyRegion(pinewood, "Upper Pinewood creek deep channel", [
  [2600, 0], [3150, 0], [3300, 800], [3384, 1080], [2942, 1080], [2850, 800]
], {kind: "water", depthFeet: 4}, "#1e3a5f");
polyRegion(pinewood, "Mid Pinewood creek deep channel", [
  [3147, 1700], [3570, 1700], [3600, 1800], [3200, 3000],
  [3173, 3150], [2755, 3150], [2780, 3000], [3180, 1800]
], {kind: "water", depthFeet: 4}, "#1e3a5f");
polyRegion(pinewood, "Lower Pinewood creek deep channel", [
  [2681, 3600], [3093, 3600], [2950, 4400], [2550, 4400]
], {kind: "water", depthFeet: 4}, "#1e3a5f");
rectRegion(pinewood, "North shallow ford", 2900, 1080, 700, 620, {kind: "water", depthFeet: 1}, "#38bdf8");
rectRegion(pinewood, "South shallow ford", 2520, 3150, 680, 450, {kind: "water", depthFeet: 1}, "#38bdf8");
solidRect(pinewood, "West sawmill shed", 620, 760, 780, 420, {...heavy, dp: 40, heightFeet: 16}, "#785a3a", 20);
solidRect(pinewood, "East ranger outpost", 4700, 620, 680, 420, {...heavy, dp: 40, heightFeet: 16}, "#785a3a", 20);
rectRegion(pinewood, "North logpile rubble", 1800, 680, 600, 380, {kind: "rubble"}, "#92400e");
rectRegion(pinewood, "South stump rubble", 3850, 2150, 640, 420, {kind: "rubble"}, "#92400e");
pinewood.spawns = [
  {id: "west", x: 350, y: 2200, rotation: 90},
  {id: "east-n", x: 5650, y: 2050, rotation: 270},
  {id: "nw", x: 800, y: 1550, rotation: 135},
  {id: "se", x: 5150, y: 3150, rotation: 315}
];
pinewood.summary = "A winding timber haul road splits around a cold mountain creek. Two shallow gravel fords offer the only reliable crossing between deep river banks and felled-timber rubble.";
pinewood.scenario = {
  brief: "Two scouting pairs fight for salvage crates stranded on the opposite ridge. Unmarked ground is uneven forest floor; stick to the gravel spurs or risk bogging down.",
  objectives: [
    "Cross the creek at either shallow ford and exit the opposite side of the basin with at least one operational vehicle.",
    "At turn 20, award victory to the team with more vehicles across the creek still able to move under their own power."
  ],
  tacticalNotes: [
    "Deep blue water channels reach 4 ft depth; shallow cyan ford boxes are 1 ft deep. Check vehicle clearance and water hazard rules before plunging off the road.",
    "Logpile rubble slows chases along both ridge flanks while the sawmill and outpost roofs grant hard sight-blocking cover."
  ]
};

// 5. Ironclad Motor Garrison (military, 6000×4400)
const ironclad = base("m-mil-ironclad-garrison", "Ironclad Motor Garrison", "military", "road");
solidRect(ironclad, "North perimeter wall", 0, 0, 6000, 120, heavy, "#657789", 20);
solidRect(ironclad, "South perimeter wall", 0, 4280, 6000, 120, heavy, "#657789", 20);
solidRect(ironclad, "North gatehouse", 2680, 120, 640, 560, heavy, "#657789", 20);
solidRect(ironclad, "South gatehouse", 2680, 3720, 640, 560, heavy, "#657789", 20);
solidRect(ironclad, "Central command block", 2620, 1840, 760, 720, {...heavy, heightFeet: 28}, "#475569", 20);
solidRect(ironclad, "West barracks", 780, 660, 960, 520, heavy, "#657789", 20);
solidRect(ironclad, "East barracks", 4260, 660, 960, 520, heavy, "#657789", 20);
solidRect(ironclad, "West motor bay", 780, 3220, 960, 520, heavy, "#657789", 20);
solidRect(ironclad, "East motor bay", 4260, 3220, 960, 520, heavy, "#657789", 20);
solidRect(ironclad, "West median rail", 1200, 2170, 920, 60, rail, "#ecac39", 0);
solidRect(ironclad, "East median rail", 3880, 2170, 920, 60, rail, "#ecac39", 0);
rectRegion(ironclad, "West ramp facing east", 1840, 1520, 300, 240, ramp, "#51edf5");
rectRegion(ironclad, "East ramp facing west", 3860, 2640, 300, 240, ramp, "#51edf5");
ironclad.spawns = [
  {id: "west-n", x: 350, y: 1640, rotation: 90},
  {id: "west-s", x: 350, y: 2760, rotation: 90},
  {id: "east-n", x: 5650, y: 1640, rotation: 270},
  {id: "east-s", x: 5650, y: 2760, rotation: 270}
];
ironclad.summary = "A walled vehicle garrison anchors a four-lane proving corridor. Twin barracks and motor bays frame wide firing lanes split by steel dividers and opposite-facing jump ramps.";
ironclad.scenario = {
  brief: "Two armored squads raid opposite halves of the garrison before reinforcements seal both gates. Start at 40 mph inside the west and east outer lanes.",
  objectives: [
    "Hold the central command perimeter (within 500 px of the block) at the end of turn 10, 12, and 14 for 2 points per turn, or knock out the rival squad.",
    "Uncontested occupation scores only if your side has at least one drivable vehicle in range and no rival car does."
  ],
  tacticalNotes: [
    "Steel median rails keep flanks separated without shielding hulls from cannons or missiles. Cut around the command block to contest opposite ramps.",
    "Perimeter concrete and command walls absorb 80 DP before breaching; treat all painted apron stripes as road."
  ]
};

export const LARGE_MAPS = [market, twinRing, redstone, pinewood, ironclad];
