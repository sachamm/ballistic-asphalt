// SPDX-License-Identifier: GPL-3.0-only
// Mega tier (100"×80", 5000×4000 px at grid.size 50) — 6 varied 6-spawn ultra-large maps (#1005).
const W = 5000;
const H = 4000;

function base(key, name, category, unmarkedGround = "road") {
  return {
    key, name, category, sizeTier: "mega", ruleset: "deluxe-1985",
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
    kind: "fixedObstacle", wall: "heavy", dp, heightFeet: 20, collapseAt: dp, breaches: []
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

// 1. Foundry Core District (city, 5000×4000 = 100"×80", 6 spawns)
const core = base("m-city-foundry-core", "Foundry Core District", "city", "road");
const cols = [260, 1940, 3620];
const rows = [260, 1580, 2900];
for (let r = 0; r < 3; r++) {
  for (let c = 0; c < 3; c++) {
    const bx = cols[c], by = rows[r];
    if (r === 1 && c === 1) {
      rectRegion(core, "Central foundry plaza", bx, by, 1120, 840, {kind: "paved"}, "#64748b");
      solidRect(core, "Central tower block", bx + 400, by + 260, 320, 320, {...heavy, heightFeet: 34}, "#475569", 20);
      solidRect(core, "West plaza rail", bx + 110, by + 400, 200, 40, rail, "#f59e0b", 0);
      solidRect(core, "East plaza rail", bx + 810, by + 400, 200, 40, rail, "#f59e0b", 0);
      continue;
    }
    const id = `C${r + 1}${c + 1}`;
    shop(core, `${id} west store`, bx + 50, by + 50, 470, 310, 4);
    shop(core, `${id} east store`, bx + 600, by + 50, 470, 310, 3);
    shop(core, `${id} south block`, bx + 50, by + 460, 1020, 310, 4);
    rectRegion(core, `${id} west curb`, bx, by + 820, 410, 12, {kind: "curb"}, "#d84e34");
    rectRegion(core, `${id} east curb`, bx + 710, by + 820, 410, 12, {kind: "curb"}, "#d84e34");
  }
}
core.spawns = [
  {id: "west-n", x: 140, y: 1340, rotation: 90},
  {id: "west-s", x: 140, y: 2660, rotation: 90},
  {id: "east-n", x: 4860, y: 1340, rotation: 270},
  {id: "east-s", x: 4860, y: 2660, rotation: 270},
  {id: "north", x: 1660, y: 140, rotation: 180},
  {id: "south", x: 3340, y: 3860, rotation: 0}
];
core.summary = "Eight dense commercial blocks surround an industrial plaza across a hundred by eighty inches of downtown asphalt, tuned for multi-squad pursuits and full convoy sweeps.";
core.scenario = {
  brief: "Two three-vehicle strike teams enter opposite sides of Foundry Core after dark to seize the locked dispatch box at the central tower. Start at 35 mph in the outer avenues.",
  objectives: [
    "Pass your courier's center inside the central foundry plaza (x 1940–3060, y 1580–2420) and exit past any map edge opposite your entry side.",
    "All twenty-four block buildings collapse after 3–4 structural breaches; track open lanes in Region data."
  ],
  tacticalNotes: [
    "Every main boulevard supports wide high-speed turns for full rigs. Split alleys inside each block break sight lines during reloads."
  ]
};

// 2. Ironworks Grand Circuit (arena, 5000×4000 = 100"×80", 6 spawns)
const circuit = base("m-arena-iron-circuit", "Ironworks Grand Circuit", "arena", "road");
solidRect(circuit, "North outer wall", 80, 80, 4840, 70, heavy, "#a86441", 20);
solidRect(circuit, "South outer wall", 80, 3850, 4840, 70, heavy, "#a86441", 20);
solidRect(circuit, "West outer wall", 80, 150, 70, 3700, heavy, "#a86441", 20);
solidRect(circuit, "East outer wall", 4850, 150, 70, 3700, heavy, "#a86441", 20);
for (const [label, cx, cy] of [["West", 1250, 2000], ["East", 3750, 2000]]) {
  const hub = arc(cx, cy, 420, 0, 345, 23);
  polyRegion(circuit, `${label} hub core`, hub, {...heavy, heightFeet: 28}, "#7c4a32");
  addWalls(circuit, hub, 20);
}
for (const [label, x, y, w, h] of [
  ["North", 2100, 960, 800, 45], ["South", 2100, 2995, 800, 45],
  ["West mid", 1220, 960, 460, 45], ["East mid", 3320, 2995, 460, 45]
]) {
  solidRect(circuit, `${label} steel rail`, x, y, w, h, rail, "#ffb134", 0);
}
rectRegion(circuit, "West launch ramp facing east", 1980, 1900, 220, 200, ramp, "#38bdd3");
rectRegion(circuit, "East launch ramp facing west", 2800, 1900, 220, 200, ramp, "#38bdd3");
polyRegion(circuit, "Central slag basin", arc(2500, 2000, 250, 0, 345, 23), {kind: "debris"}, "#ed5930");
polyRegion(circuit, "North debris pan", arc(2500, 1340, 180, 0, 345, 19), {kind: "debris"}, "#ed5930");
polyRegion(circuit, "South debris pan", arc(2500, 2660, 180, 0, 345, 19), {kind: "debris"}, "#ed5930");
circuit.spawns = [
  {id: "nw", x: 760, y: 480, rotation: 90},
  {id: "n", x: 2500, y: 480, rotation: 180},
  {id: "ne", x: 4240, y: 480, rotation: 270},
  {id: "sw", x: 760, y: 3520, rotation: 90},
  {id: "s", x: 2500, y: 3520, rotation: 0},
  {id: "se", x: 4240, y: 3520, rotation: 270}
];
circuit.summary = "A hundred-inch enclosed steel stadium loops around twin armored foundry hubs flanking three glowing slag pans and opposing high-speed jump ramps.";
circuit.scenario = {
  brief: "Six duelists or two trios launch from north and south starting strips at 45 mph across the circuit floor.",
  objectives: [
    "Last drivable vehicle inside the outer retaining walls wins. Optional endurance scoring: complete three clockwise loops around both outer hubs."
  ],
  tacticalNotes: [
    "The outer ring sustains triple-digit speed while the central ramp pair forces high-risk jumps directly over molten slag debris."
  ]
};

// 3. Milepost Convoy Depot (stop, 5000×4000 = 100"×80", 6 spawns)
const milepost = base("m-stop-milepost-depot", "Milepost Convoy Depot", "stop", "road");
solidRect(milepost, "North depot wall", 0, 70, W, 60, heavy, "#a3543e", 20);
solidRect(milepost, "South depot wall", 0, 3870, W, 60, heavy, "#a3543e", 20);
for (const [label, x] of [["West", 260], ["Mid", 1980], ["East", 3700]]) {
  solidRect(milepost, `${label} north bay`, x, 130, 1040, 420, {...heavy, heightFeet: 28}, "#bd5235", 20);
  solidRect(milepost, `${label} south bay`, x, 3450, 1040, 420, {...heavy, heightFeet: 28}, "#797373", 20);
}
for (const [label, x, y] of [
  ["West N", 900, 1080], ["Mid N", 2100, 1080], ["East N", 3300, 1080],
  ["West S", 900, 2820], ["Mid S", 2100, 2820], ["East S", 3300, 2820]
]) {
  solidRect(milepost, `${label} fuel island`, x, y, 800, 95, {kind: "fixedObstacle", dp: 30, heightFeet: 12}, "#e9a92c", 20);
}
solidRect(milepost, "Central customs house", 2240, 1780, 520, 440, {...heavy, heightFeet: 28}, "#517179", 20);
rectRegion(milepost, "North pedestrian refuge", 2340, 1620, 320, 160, {kind: "bunker"}, "#49deb1");
rectRegion(milepost, "South pedestrian refuge", 2340, 2220, 320, 160, {kind: "bunker"}, "#49deb1");
milepost.spawns = [
  {id: "west-n", x: 240, y: 860, rotation: 90},
  {id: "west-m", x: 240, y: 2000, rotation: 90},
  {id: "west-s", x: 240, y: 3140, rotation: 90},
  {id: "east-n", x: 4760, y: 860, rotation: 270},
  {id: "east-m", x: 4760, y: 2000, rotation: 270},
  {id: "east-s", x: 4760, y: 3140, rotation: 270}
];
milepost.summary = "Six long freight bays and six canopy fuel islands frame a vast highway transfer terminal anchored by a fortified central customs house and twin pedestrian refuges.";
milepost.scenario = {
  brief: "Escort rigs clash across three wide transfer lanes against raiders cutting in from the opposite interstate gate. Start at 35 mph heading inward.",
  objectives: [
    "Carry two operational vehicles cleanly past the opposing terminal edge before turn 20, or knock out the rival convoy."
  ],
  tacticalNotes: [
    "Wide concrete aprons accommodate full 40-ft tractor-trailers turning smoothly between fuel courts. Pedestrian refuges shield dismounted crew from crossfire."
  ]
};

// 4. Timberline Gorge Basin (offroad, 5000×4000 = 100"×80", 6 spawns)
const gorge = base("m-off-timber-gorge", "Timberline Gorge Basin", "offroad", "offroad");
polyRegion(gorge, "Main gravel haul road", [
  [0, 1750], [1300, 1500], [2500, 1950], [3700, 1400], [5000, 1700],
  [5000, 2250], [3700, 1950], [2500, 2500], [1300, 2050], [0, 2300]
], {kind: "gravel"}, "#a8a29e");
polyRegion(gorge, "North bypass track", [
  [1200, 1500], [2000, 680], [3200, 660], [3850, 1400],
  [3550, 1560], [3050, 960], [2180, 980], [1500, 1660]
], {kind: "gravel"}, "#a8a29e");
polyRegion(gorge, "Upper creek deep channel", [
  [2180, 0], [2620, 0], [2726, 660], [2317, 660]
], {kind: "water", depthFeet: 4}, "#1e3a5f");
polyRegion(gorge, "Mid creek deep channel", [
  [2388, 1000], [2780, 1000], [2820, 1250], [2693, 1820], [2313, 1820], [2440, 1250]
], {kind: "water", depthFeet: 4}, "#1e3a5f");
polyRegion(gorge, "Lower creek deep channel", [
  [2158, 2520], [2538, 2520], [2520, 2600], [2780, 4000], [2400, 4000], [2140, 2600]
], {kind: "water", depthFeet: 4}, "#1e3a5f");
rectRegion(gorge, "North shallow ford", 2280, 660, 540, 340, {kind: "water", depthFeet: 1}, "#38bdf8");
rectRegion(gorge, "Central shallow ford", 2120, 1820, 660, 700, {kind: "water", depthFeet: 1}, "#38bdf8");
solidRect(gorge, "West timber mill", 420, 520, 640, 360, {...heavy, dp: 40, heightFeet: 16}, "#785a3a", 20);
solidRect(gorge, "East logging cabin", 4020, 500, 580, 340, {...heavy, dp: 40, heightFeet: 16}, "#785a3a", 20);
rectRegion(gorge, "SW logpile rubble", 980, 2860, 620, 380, {kind: "rubble"}, "#92400e");
rectRegion(gorge, "SE boulder rubble", 3360, 2800, 620, 380, {kind: "rubble"}, "#78716c");
gorge.spawns = [
  {id: "west-n", x: 240, y: 1880, rotation: 90},
  {id: "west-s", x: 240, y: 2160, rotation: 90},
  {id: "east-n", x: 4760, y: 1840, rotation: 270},
  {id: "east-s", x: 4760, y: 2120, rotation: 270},
  {id: "nw-trail", x: 1660, y: 1120, rotation: 135},
  {id: "ne-trail", x: 3420, y: 1080, rotation: 225}
];
gorge.summary = "A cold mountain river cuts a hundred-inch conifer basin in two. Split gravel haul roads feed two shallow cobblestone fords framed by sawmills and timber rubble.";
gorge.scenario = {
  brief: "Two scouting packs race to control both shallow river fords before nightfall. Off-track turf is rough forest floor; stay on the gravel tracks for top traction.",
  objectives: [
    "Hold both shallow fords (or cross more surviving vehicles off the opposite trailhead edge) by the end of turn 22."
  ],
  tacticalNotes: [
    "Deep river sections reach 4 ft depth; conventional vehicles should funnel through the north or central shallow fords."
  ]
};

// 5. Blockhouse Proving Complex (military, 5000×4000 = 100"×80", 6 spawns)
const blockhouse = base("m-mil-blockhouse-proving", "Blockhouse Proving Complex", "military", "road");
solidRect(blockhouse, "North blast wall", 0, 0, W, 90, heavy, "#657789", 20);
solidRect(blockhouse, "South blast wall", 0, 3910, W, 90, heavy, "#657789", 20);
solidRect(blockhouse, "North gatehouse", 2240, 90, 520, 420, heavy, "#657789", 20);
solidRect(blockhouse, "South gatehouse", 2240, 3490, 520, 420, heavy, "#657789", 20);
solidRect(blockhouse, "Central command vault", 2140, 1680, 720, 640, {...heavy, heightFeet: 32}, "#475569", 20);
for (const [label, x, y] of [
  ["NW barracks", 540, 460], ["NE barracks", 3620, 460],
  ["SW motor bay", 540, 3140], ["SE motor bay", 3620, 3140]
]) {
  solidRect(blockhouse, label, x, y, 840, 400, heavy, "#657789", 20);
}
solidRect(blockhouse, "West divider rail", 980, 1975, 680, 50, rail, "#ecac39", 0);
solidRect(blockhouse, "East divider rail", 3340, 1975, 680, 50, rail, "#ecac39", 0);
rectRegion(blockhouse, "West ramp facing east", 1560, 1340, 240, 190, ramp, "#51edf5");
rectRegion(blockhouse, "East ramp facing west", 3200, 2470, 240, 190, ramp, "#51edf5");
blockhouse.spawns = [
  {id: "west-n", x: 240, y: 1200, rotation: 90},
  {id: "west-m", x: 240, y: 2000, rotation: 90},
  {id: "west-s", x: 240, y: 2800, rotation: 90},
  {id: "east-n", x: 4760, y: 1200, rotation: 270},
  {id: "east-m", x: 4760, y: 2000, rotation: 270},
  {id: "east-s", x: 4760, y: 2800, rotation: 270}
];
blockhouse.summary = "A walled military proving ground splits into wide armored lanes around a massive central command vault, four barracks blocks, divider rails, and paired jump ramps.";
blockhouse.scenario = {
  brief: "Two armored squads raid opposite halves of Blockhouse Complex at 40 mph to lock down the central vault before extraction.",
  objectives: [
    "Hold an operational vehicle within 8 inches of the central command vault uncontested at turns 10, 12, and 14 for 2 points per turn, or knock out all rivals."
  ],
  tacticalNotes: [
    "Low median rails block vehicles without blocking cannon fire. Use the four outer bays for armored reload cover."
  ]
};

// 6. Triway Skyway Interchange (road, 5000×4000 = 100"×80", 6 spawns, outward edge: 2 drops)
const triway = base("m-road-triway-interchange", "Triway Skyway Interchange", "road", "offroad");
rectRegion(triway, "Main east-west skyway", 0, 1520, W, 960, {kind: "paved"}, "#334155");
rectRegion(triway, "North skyway leg", 2060, 0, 880, 1520, {kind: "paved"}, "#334155");
rectRegion(triway, "South skyway leg", 2060, 2480, 880, 1520, {kind: "paved"}, "#334155");
// Outer elevated skyway drop edges (2" = 30 ft) pointing OUTWARD into the chasm around the T/cross arms.
edgeWall(triway, 0, 1520, 2060, 1520, 2, 2);     // north edge of west arm -> UP (-y)
edgeWall(triway, 2940, 1520, W, 1520, 2, 2);     // north edge of east arm -> UP (-y)
edgeWall(triway, 0, 2480, 2060, 2480, 1, 2);     // south edge of west arm -> DOWN (+y)
edgeWall(triway, 2940, 2480, W, 2480, 1, 2);     // south edge of east arm -> DOWN (+y)
edgeWall(triway, 2060, 0, 2060, 1520, 1, 2);     // west edge of north arm -> LEFT (-x)
edgeWall(triway, 2940, 0, 2940, 1520, 2, 2);     // east edge of north arm -> RIGHT (+x)
edgeWall(triway, 2060, 2480, 2060, H, 1, 2);     // west edge of south arm -> LEFT (-x)
edgeWall(triway, 2940, 2480, 2940, H, 2, 2);     // east edge of south arm -> RIGHT (+x)
solidRect(triway, "West skyway median", 360, 1978, 1260, 44, rail, "#f59e0b", 0);
solidRect(triway, "East skyway median", 3380, 1978, 1260, 44, rail, "#f59e0b", 0);
solidRect(triway, "North skyway median", 2478, 320, 44, 860, rail, "#f59e0b", 0);
solidRect(triway, "South skyway median", 2478, 2820, 44, 860, rail, "#f59e0b", 0);
triway.spawns = [
  {id: "west-n", x: 240, y: 1750, rotation: 90},
  {id: "west-s", x: 240, y: 2250, rotation: 90},
  {id: "east-n", x: 4760, y: 1750, rotation: 270},
  {id: "east-s", x: 4760, y: 2250, rotation: 270},
  {id: "north", x: 2280, y: 240, rotation: 180},
  {id: "south", x: 2720, y: 3760, rotation: 0}
];
triway.summary = "An elevated cross-shaped concrete skyway hangs thirty feet above a shadowed industrial ravine. Every exposed edge is a clean 2-inch drop with median rails splitting high-speed approaches.";
triway.scenario = {
  brief: "Six interceptors duel at 50 mph across an elevated highway junction where wide drifts mean an instant 30-ft plunge.",
  objectives: [
    "Force rival cars off the elevated deck or reach the far exit edge on any orthogonal arm with an intact vehicle."
  ],
  tacticalNotes: [
    "Keep room inside the yellow-red drop lips during high-speed cornering at the junction box; median rails divide lanes without blocking gunfire."
  ]
};

export const MEGA_MAPS = [core, circuit, milepost, gorge, blockhouse, triway];
