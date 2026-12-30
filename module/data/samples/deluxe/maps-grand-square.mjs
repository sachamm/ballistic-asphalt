// SPDX-License-Identifier: GPL-3.0-only
// Grand Square tier (64"×64", 6400×6400 px) — 5 varied symmetric tactical maps (#989).
const W = 6400;
const H = 6400;

function base(key, name, category, unmarkedGround = "road") {
  return {
    key, name, category, sizeTier: "grandSquare", ruleset: "deluxe-1985",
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

// 1. Civic Plaza District (city, 6400×6400)
const civic = base("m-city-civic-plaza", "Civic Plaza District", "city", "road");
for (const [label, qx, qy] of [["NW", 400, 400], ["NE", 3800, 400], ["SW", 400, 3800], ["SE", 3800, 3800]]) {
  shop(civic, `${label} municipal hall`, qx + 120, qy + 120, 880, 740, 4);
  shop(civic, `${label} records vault`, qx + 1260, qy + 120, 800, 740, 4);
  shop(civic, `${label} arcade west`, qx + 120, qy + 1180, 880, 840, 3);
  shop(civic, `${label} arcade east`, qx + 1260, qy + 1180, 800, 840, 3);
  rectRegion(civic, `${label} north curb`, qx + 80, qy + 2140, 780, 18, {kind: "curb"}, "#d84e34");
  rectRegion(civic, `${label} south curb`, qx + 1320, qy + 2140, 780, 18, {kind: "curb"}, "#d84e34");
}
rectRegion(civic, "Central civic square", 2680, 2680, 1040, 1040, {kind: "paved"}, "#64748b");
solidRect(civic, "Monument obelisk", 3060, 3060, 280, 280, {...heavy, heightFeet: 36}, "#64748b", 20);
civic.spawns = [
  {id: "north", x: 3000, y: 400, rotation: 180},
  {id: "east", x: 6000, y: 3000, rotation: 270},
  {id: "south", x: 3400, y: 6000, rotation: 0},
  {id: "west", x: 400, y: 3400, rotation: 90}
];
civic.summary = "Four grand civic quadrants surround a monument square. Wide boulevards feed head-on intersections while sixteen collapsible storefronts hide cross-alley shortcuts.";
civic.scenario = {
  brief: "Four rival precinct teams race to secure the monument square after power fails downtown. Start at 35 mph facing inward from each cardinal boulevard.",
  objectives: [
    "Hold a drivable vehicle inside the central civic square (2680–3720 on both axes) uncontested at phase end of turns 8, 10, and 12.",
    "Most turns held wins; break ties by remaining exterior armor."
  ],
  tacticalNotes: [
    "Wide outer boulevards keep high speed alive between blocks. Breaching the corner arcades opens diagonal firing angles onto the monument."
  ]
};

// 2. Quad-Vault Megadome (arena, 6400×6400)
const megadome = base("m-arena-quad-vault", "Quad-Vault Megadome", "arena", "road");
const octOuter = [
  [1400, 160], [5000, 160], [6240, 1400], [6240, 5000],
  [5000, 6240], [1400, 6240], [160, 5000], [160, 1400]
];
addWalls(megadome, octOuter, 20);
polyRegion(megadome, "Arena floor", octOuter, {kind: "paved"}, "#31363d");
for (const [label, x, y] of [["NW", 1500, 1500], ["NE", 4260, 1500], ["SW", 1500, 4260], ["SE", 4260, 4260]]) {
  solidRect(megadome, `${label} vault pillar`, x, y, 640, 640, {...heavy, heightFeet: 30}, "#7c4a32", 20);
}
for (const [label, x, y, w, h] of [
  ["North", 2680, 1180, 1040, 60], ["South", 2680, 5160, 1040, 60],
  ["West", 1180, 2680, 60, 1040], ["East", 5160, 2680, 60, 1040]
]) {
  solidRect(megadome, `${label} crash rail`, x, y, w, h, rail, "#ffb134", 0);
}
rectRegion(megadome, "West ramp facing east", 2320, 3050, 320, 260, ramp, "#38bdd3");
rectRegion(megadome, "East ramp facing west", 3760, 3050, 320, 260, ramp, "#38bdd3");
rectRegion(megadome, "North ramp facing south", 3070, 2320, 260, 320, ramp, "#38bdd3");
rectRegion(megadome, "South ramp facing north", 3070, 3760, 260, 320, ramp, "#38bdd3");
polyRegion(megadome, "Central slag pit", arc(3200, 3200, 360, 0, 345, 23), {kind: "debris"}, "#ed5930");
megadome.spawns = [
  {id: "north", x: 3200, y: 600, rotation: 180},
  {id: "east", x: 5800, y: 3200, rotation: 270},
  {id: "south", x: 3200, y: 5800, rotation: 0},
  {id: "west", x: 600, y: 3200, rotation: 90}
];
megadome.summary = "An octagonal megadome frames four massive steel vault pillars and four inward-facing jump ramps converging over a glowing central slag pit.";
megadome.scenario = {
  brief: "Four gladiators or pairs enter a grand-scale free-for-all from opposite compass gates at 40 mph.",
  objectives: [
    "Last operational vehicle inside the octagon wins. Optional circuit rule: tag all four outer vault rails before knocking out rivals."
  ],
  tacticalNotes: [
    "The four inner pillars create safe reload pockets while the low outer steel rails leave long diagonal shots wide open across every ramp lip."
  ]
};

// 3. Four-Corners Rig Terminal (stop, 6400×6400)
const corners = base("m-stop-four-corners", "Four-Corners Rig Terminal", "stop", "road");
for (const [label, qx, qy] of [["NW", 0, 0], ["NE", 4400, 0], ["SW", 0, 4400], ["SE", 4400, 4400]]) {
  rectRegion(corners, `${label} salt bed`, qx, qy, 2000, 2000, {kind: "offroad"}, "#897467");
  const bx = qx === 0 ? 500 : 4700;
  const by = qy === 0 ? 500 : 5160;
  solidRect(corners, `${label} rig bay`, bx, by, 1200, 740, {...heavy, heightFeet: 28}, "#517179", 20);
  const ry = qy === 0 ? 1500 : 4780;
  solidRect(corners, `${label} fuel island`, qx === 0 ? 900 : 4500, ry, 1000, 120, {kind: "fixedObstacle", dp: 30, heightFeet: 12}, "#e9a92c", 20);
  rectRegion(corners, `${label} refuge`, qx === 0 ? 1680 : 4440, qy === 0 ? 1720 : 4480, 280, 200, {kind: "bunker"}, "#49deb1");
}
solidRect(corners, "Central dispatch tower", 2900, 2900, 600, 600, {...heavy, heightFeet: 34}, "#188589", 20);
corners.spawns = [
  {id: "north", x: 2900, y: 450, rotation: 180},
  {id: "east", x: 5950, y: 2900, rotation: 270},
  {id: "south", x: 3500, y: 5950, rotation: 0},
  {id: "west", x: 450, y: 3500, rotation: 90}
];
corners.summary = "Four separate rig terminals meet around one massive dispatch tower at a four-way desert highway crossing. Wide aprons accommodate full tractor-trailer convoys.";
corners.scenario = {
  brief: "Four freight crews dispute dispatch authority across a sixty-four-inch intersection. Start at 35 mph heading inward along the four paved highway approaches.",
  objectives: [
    "Circle the central dispatch tower clockwise and exit down the road immediately clockwise from your entry edge.",
    "First intact vehicle off the board completes the run; break ties by remaining cab armor."
  ],
  tacticalNotes: [
    "Each outer salt bed counts as off-road; stay on the concrete pads and paved approaches unless dodging a head-on salvo."
  ]
};

// 4. Marshwater Delta Flats (offroad, 6400×6400)
const delta = base("m-off-marshwater-delta", "Marshwater Delta Flats", "offroad", "offroad");
polyRegion(delta, "NW deep slough", [
  [0, 1400], [1800, 1900], [2045, 2960], [1433, 2960], [1250, 2300], [0, 2000]
], {kind: "water", depthFeet: 4}, "#163f63");
polyRegion(delta, "SW deep slough", [
  [1402, 3440], [2015, 3440], [1500, 4900], [0, 5200], [0, 4500], [1050, 4300]
], {kind: "water", depthFeet: 4}, "#163f63");
polyRegion(delta, "NE deep slough", [
  [6400, 1200], [4600, 1750], [4350, 2960], [4951, 2960], [5100, 2250], [6400, 1900]
], {kind: "water", depthFeet: 4}, "#163f63");
polyRegion(delta, "SE deep slough", [
  [5027, 3440], [4399, 3440], [4900, 4650], [6400, 5000], [6400, 4300], [5350, 4050]
], {kind: "water", depthFeet: 4}, "#163f63");
// Braided gravel causeways crossing north, center, and south without overlapping the deep sloughs
rectRegion(delta, "North gravel causeway", 0, 700, W, 420, {kind: "gravel"}, "#a8a29e");
rectRegion(delta, "Center gravel causeway", 2160, 2980, 2080, 440, {kind: "gravel"}, "#a8a29e");
rectRegion(delta, "South gravel causeway", 0, 5280, W, 420, {kind: "gravel"}, "#a8a29e");
rectRegion(delta, "Center island shallow ford W", 1400, 2960, 760, 480, {kind: "water", depthFeet: 1}, "#38bdf8");
rectRegion(delta, "Center island shallow ford E", 4240, 2960, 800, 480, {kind: "water", depthFeet: 1}, "#38bdf8");
rectRegion(delta, "NW dry rubble spit", 2300, 1650, 640, 460, {kind: "rubble"}, "#78716c");
rectRegion(delta, "SE dry rubble spit", 3460, 4290, 640, 460, {kind: "rubble"}, "#78716c");
solidRect(delta, "High-ground pump house", 2920, 2320, 560, 360, {...heavy, dp: 45, heightFeet: 18}, "#5c6066", 20);
solidRect(delta, "South levee bunker", 2920, 3720, 560, 360, {...heavy, dp: 45, heightFeet: 18}, "#5c6066", 20);
delta.spawns = [
  {id: "west-n", x: 420, y: 910, rotation: 90},
  {id: "east-n", x: 5980, y: 910, rotation: 270},
  {id: "west-s", x: 420, y: 5490, rotation: 90},
  {id: "east-s", x: 5980, y: 5490, rotation: 270}
];
delta.summary = "Twin dark sloughs bracket a raised marsh island crossed by gravel causeways and shallow water fords. Unmarked turf is damp marshland built for off-road rigs and hovercraft.";
delta.scenario = {
  brief: "Hovercraft and off-road scouts converge on two dry concrete stations perched in the middle of the delta. Start at 35 mph along the north and south gravel dikes.",
  objectives: [
    "Control the central island causeway (x 2160–4240, y 2980–3420) uncontested at turns 10, 12, and 14, or knock out the rival team."
  ],
  tacticalNotes: [
    "Conventional cars should stick to the gravel dikes and shallow cyan fords. Amphibious and hover units can flank straight across the deep blue sloughs."
  ]
};

// 5. Starpoint Airfield Base (military, 6400×6400)
const airfield = base("m-mil-starpoint-airfield", "Starpoint Airfield Base", "military", "road");
rectRegion(airfield, "East–west runway", 0, 2720, W, 960, {kind: "paved"}, "#334155");
rectRegion(airfield, "North–south runway", 2720, 0, 960, H, {kind: "paved"}, "#334155");
solidRect(airfield, "NW hangar", 720, 720, 1180, 680, {...heavy, heightFeet: 34}, "#657789", 20);
solidRect(airfield, "NE hangar", 4500, 720, 1180, 680, {...heavy, heightFeet: 34}, "#657789", 20);
solidRect(airfield, "SW hangar", 720, 5000, 1180, 680, {...heavy, heightFeet: 34}, "#657789", 20);
solidRect(airfield, "SE hangar", 4500, 5000, 1180, 680, {...heavy, heightFeet: 34}, "#657789", 20);
solidRect(airfield, "North radar tower", 1980, 1980, 420, 420, {...heavy, heightFeet: 42}, "#475569", 20);
solidRect(airfield, "South fuel tower", 4000, 4000, 420, 420, {...heavy, heightFeet: 28}, "#475569", 20);
solidRect(airfield, "NW blast rail", 1200, 2400, 880, 60, rail, "#ecac39", 0);
solidRect(airfield, "SE blast rail", 4320, 3940, 880, 60, rail, "#ecac39", 0);
airfield.spawns = [
  {id: "west", x: 450, y: 3200, rotation: 90},
  {id: "east", x: 5950, y: 3200, rotation: 270},
  {id: "north", x: 3200, y: 450, rotation: 180},
  {id: "south", x: 3200, y: 5950, rotation: 0}
];
airfield.summary = "Two wide concrete runways cross at the center of an abandoned desert airbase. Four massive hangars shelter outer flanks while long open tarmac favors helicopters and high-speed interceptors.";
airfield.scenario = {
  brief: "Four flights or motor squads race down orthogonal runways to capture the central crossing before extraction lifts off. Start at 40 mph on each runway threshold.",
  objectives: [
    "Hold a drivable ground car or hovering craft inside the runway intersection box (2720–3680 on both axes) at end of turns 6, 8, and 10.",
    "Most points wins; helicopter air units contest only while landed or hovering below 30 ft."
  ],
  tacticalNotes: [
    "Long open runways expose rear and side armor early; weave behind the hangars and corner towers to close distance safely."
  ]
};

export const GRAND_SQUARE_MAPS = [civic, megadome, corners, delta, airfield];
