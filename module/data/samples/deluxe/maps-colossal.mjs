// SPDX-License-Identifier: GPL-3.0-only
// Colossal tier (80"×64", 8000×6400 px) — 5 varied 6-spawn mega-battlemaps (#989).
const W = 8000;
const H = 6400;

function base(key, name, category, unmarkedGround = "road") {
  return {
    key, name, category, sizeTier: "colossal", ruleset: "deluxe-1985",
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

// 1. Metro Midtown Sector (city, 8000×6400, 6 spawns)
const midtown = base("m-city-metro-midtown", "Metro Midtown Sector", "city", "road");
const blockCols = [520, 3120, 5720];
const blockRows = [520, 2580, 4640];
for (let r = 0; r < 3; r++) {
  for (let c = 0; c < 3; c++) {
    const bx = blockCols[c];
    const by = blockRows[r];
    if (r === 1 && c === 1) {
      // Central transit hub plaza instead of solid block
      rectRegion(midtown, "Central transit hub apron", bx, by, 1760, 1240, {kind: "paved"}, "#64748b");
      solidRect(midtown, "Central transit station", bx + 620, by + 380, 520, 480, {...heavy, heightFeet: 32}, "#475569", 20);
      solidRect(midtown, "West transit barrier", bx + 180, by + 590, 300, 60, rail, "#f59e0b", 0);
      solidRect(midtown, "East transit barrier", bx + 1280, by + 590, 300, 60, rail, "#f59e0b", 0);
      continue;
    }
    const id = `B${r + 1}${c + 1}`;
    shop(midtown, `${id} north tower`, bx + 60, by + 60, 760, 480, 4);
    shop(midtown, `${id} corner shop`, bx + 980, by + 60, 720, 480, 3);
    shop(midtown, `${id} south hall`, bx + 60, by + 700, 1640, 460, 4);
    rectRegion(midtown, `${id} north curb`, bx, by + 1220, 640, 18, {kind: "curb"}, "#d84e34");
    rectRegion(midtown, `${id} east curb`, bx + 1120, by + 1220, 640, 18, {kind: "curb"}, "#d84e34");
  }
}
midtown.spawns = [
  {id: "west-n", x: 300, y: 2180, rotation: 90},
  {id: "west-s", x: 300, y: 4220, rotation: 90},
  {id: "east-n", x: 7700, y: 2180, rotation: 270},
  {id: "east-s", x: 7700, y: 4220, rotation: 270},
  {id: "north", x: 2700, y: 300, rotation: 180},
  {id: "south", x: 5300, y: 6100, rotation: 0}
];
midtown.summary = "Eight full city blocks frame a broad central transit hub across eighty by sixty-four inches of downtown asphalt. Ideal for multi-team convoys, pursuit packs, and urban ambushes.";
midtown.scenario = {
  brief: "Two three-vehicle task forces collide across a blacked-out midtown grid to secure the central transit terminal before dawn. Start at 30 mph facing inward on the outer avenues.",
  objectives: [
    "Escort a designated command car into the central transit hub apron (x 3120–4880, y 2580–3820) and exit out any street opposite its entry side.",
    "All twenty-four buildings across the eight surrounding commercial blocks are collapsible; mark openings in Region data after breaches."
  ],
  tacticalNotes: [
    "Every avenue measures at least 840 px wide — enough for twin big rigs side by side. Use curb-cut alleys inside each block to dodge long-range fire down the main corridors."
  ]
};

// 2. Grand Circuit Coliseum (arena, 8000×6400, 6 spawns)
const coliseum = base("m-arena-grand-coliseum", "Grand Circuit Coliseum", "arena", "road");
solidRect(coliseum, "North outer wall", 120, 120, 7760, 100, heavy, "#a86441", 20);
solidRect(coliseum, "South outer wall", 120, 6180, 7760, 100, heavy, "#a86441", 20);
solidRect(coliseum, "West outer wall", 120, 220, 100, 5960, heavy, "#a86441", 20);
solidRect(coliseum, "East outer wall", 7780, 220, 100, 5960, heavy, "#a86441", 20);
for (const [label, x, y] of [["NW", 1420, 1420], ["NE", 5580, 1420], ["SW", 1420, 4180], ["SE", 5580, 4180]]) {
  solidRect(coliseum, `${label} grand pylon`, x, y, 1000, 800, {...heavy, heightFeet: 32}, "#7c4a32", 20);
}
for (const [label, x, y, w, h] of [
  ["North", 3400, 1520, 1200, 60], ["South", 3400, 4820, 1200, 60],
  ["West", 1800, 2600, 60, 1200], ["East", 6140, 2600, 60, 1200]
]) {
  solidRect(coliseum, `${label} chicane rail`, x, y, w, h, rail, "#ffb134", 0);
}
rectRegion(coliseum, "West ramp facing east", 2820, 3040, 340, 280, ramp, "#38bdd3");
rectRegion(coliseum, "East ramp facing west", 4840, 3040, 340, 280, ramp, "#38bdd3");
rectRegion(coliseum, "North ramp facing south", 3860, 2080, 280, 340, ramp, "#38bdd3");
rectRegion(coliseum, "South ramp facing north", 3860, 3980, 280, 340, ramp, "#38bdd3");
polyRegion(coliseum, "Coliseum slag pit", arc(4000, 3200, 420, 0, 345, 23), {kind: "debris"}, "#ed5930");
coliseum.spawns = [
  {id: "nw", x: 1000, y: 760, rotation: 90},
  {id: "n", x: 4000, y: 760, rotation: 180},
  {id: "ne", x: 7000, y: 760, rotation: 270},
  {id: "sw", x: 1000, y: 5640, rotation: 90},
  {id: "s", x: 4000, y: 5640, rotation: 0},
  {id: "se", x: 7000, y: 5640, rotation: 270}
];
coliseum.summary = "Our largest enclosed stadium supports six-car championships or full two-team squad battles. Outer high-speed straights wrap four grand pylons and a four-ramp hazard pit.";
coliseum.scenario = {
  brief: "Six competitors or two trios launch simultaneously at 40 mph from north and south staging lines inside the concrete coliseum.",
  objectives: [
    "Last drivable team wins; for endurance racing, complete two outer-wall laps clockwise while dipping past any inner ramp apron once per lap."
  ],
  tacticalNotes: [
    "Long outer straights favor top-end speed while the inner cross-pit creates relentless four-way ambushes over the debris circle."
  ]
};

// 3. Continental Freight Hub (stop, 8000×6400, 6 spawns)
const hub = base("m-stop-continental-hub", "Continental Freight Hub", "stop", "road");
solidRect(hub, "North hub wall", 0, 100, W, 90, heavy, "#a3543e", 20);
solidRect(hub, "South hub wall", 0, 6210, W, 90, heavy, "#a3543e", 20);
for (const [label, x] of [["West", 400], ["Mid", 3200], ["East", 6000]]) {
  solidRect(hub, `${label} north rig bay`, x, 190, 1600, 740, {...heavy, heightFeet: 30}, "#bd5235", 20);
  solidRect(hub, `${label} south rig bay`, x, 5470, 1600, 740, {...heavy, heightFeet: 30}, "#797373", 20);
}
for (const [label, x, y] of [
  ["West N", 1500, 1780], ["Center N", 3400, 1780], ["East N", 5300, 1780],
  ["West S", 1500, 4480], ["Center S", 3400, 4480], ["East S", 5300, 4480]
]) {
  solidRect(hub, `${label} fuel island`, x, y, 1200, 140, {kind: "fixedObstacle", dp: 30, heightFeet: 12}, "#e9a92c", 20);
}
solidRect(hub, "Central scalehouse", 3580, 2900, 840, 600, {...heavy, heightFeet: 28}, "#517179", 20);
rectRegion(hub, "West pedestrian refuge", 3280, 3040, 300, 320, {kind: "bunker"}, "#49deb1");
rectRegion(hub, "East pedestrian refuge", 4420, 3040, 300, 320, {kind: "bunker"}, "#49deb1");
hub.spawns = [
  {id: "west-n", x: 350, y: 1500, rotation: 90},
  {id: "west-m", x: 350, y: 3200, rotation: 90},
  {id: "west-s", x: 350, y: 4900, rotation: 90},
  {id: "east-n", x: 7650, y: 1500, rotation: 270},
  {id: "east-m", x: 7650, y: 3200, rotation: 270},
  {id: "east-s", x: 7650, y: 4900, rotation: 270}
];
hub.summary = "Built for full forty-foot tractor-trailer convoys, this colossal terminal hosts six rig bays, six long fuel islands, and a fortified central scalehouse flanked by pedestrian refuges.";
hub.scenario = {
  brief: "Three-rig freight teams collide across the continent's largest transfer depot. Start at 30 mph heading inward from opposite yard gates.",
  objectives: [
    "Drive any two vehicles through opposite-lane fuel courts and off the far edge of the hub before turn 20, or force the rival convoy off the yard."
  ],
  tacticalNotes: [
    "Wide lanes give full tractor-trailer rigs generous swing arcs. Use the scalehouse corners to mask trailer flanks while escorts push the middle court."
  ]
};

// 4. Highline Badlands Valley (offroad, 8000×6400, 6 spawns)
const badlands = base("m-off-badlands-valley", "Highline Badlands Valley", "offroad", "offroad");
polyRegion(badlands, "Valley gravel floor", [
  [0, 2700], [1900, 2200], [3600, 3100], [5600, 1950], [8000, 2600],
  [8000, 3600], [5600, 2950], [3600, 4100], [1900, 3200], [0, 3700]
], {kind: "gravel"}, "#b4a38a");
polyRegion(badlands, "North spur loop", [
  [1900, 2200], [2900, 960], [5100, 920], [5600, 1950],
  [5200, 2150], [4850, 1340], [3150, 1380], [2300, 2380]
], {kind: "gravel"}, "#a8a29e");
// The seasonal creek stays 1 ft deep across both gravel routes. Neither crossing is a bridge.
polyRegion(badlands, "Dry creek bed", [
  [3600, 0], [4200, 0], [4400, 1900], [3900, 3600], [4300, 6400],
  [3800, 6400], [3400, 3600], [3900, 1900]
], {kind: "water", depthFeet: 1}, "#38bdf8");
// Dramatic mesa cliff drop-offs (edge: 3 = 45 ft drop) along north and south edges.
edgeWall(badlands, 400, 480, 2600, 480, 2, 3);
edgeWall(badlands, 5400, 480, 7600, 480, 2, 3);
edgeWall(badlands, 400, 5920, 2600, 5920, 1, 3);
edgeWall(badlands, 5400, 5920, 7600, 5920, 1, 3);
solidRect(badlands, "NW mesa spire", 760, 920, 1180, 760, {...heavy, dp: 120, heightFeet: 45}, "#9a3412", 20);
solidRect(badlands, "NE mesa spire", 6060, 920, 1180, 760, {...heavy, dp: 120, heightFeet: 45}, "#9a3412", 20);
solidRect(badlands, "SW mesa spire", 760, 4720, 1180, 760, {...heavy, dp: 120, heightFeet: 45}, "#9a3412", 20);
solidRect(badlands, "SE mesa spire", 6060, 4720, 1180, 760, {...heavy, dp: 120, heightFeet: 45}, "#9a3412", 20);
rectRegion(badlands, "Center rubble wash", 2600, 4600, 920, 620, {kind: "rubble"}, "#78716c");
rectRegion(badlands, "East boulder wash", 5000, 4150, 980, 640, {kind: "rubble"}, "#78716c");
badlands.spawns = [
  {id: "west-n", x: 350, y: 2950, rotation: 90},
  {id: "west-s", x: 350, y: 3450, rotation: 90},
  {id: "east-n", x: 7650, y: 2900, rotation: 270},
  {id: "east-s", x: 7650, y: 3350, rotation: 270},
  {id: "north-trail", x: 4700, y: 650, rotation: 180},
  {id: "south-trail", x: 3100, y: 5750, rotation: 0}
];
badlands.summary = "A sprawling high-desert basin framed by 45-foot mesa escarpments, tall sandstone spires, rubble washes, and a shallow seasonal creek winding straight across the center.";
badlands.scenario = {
  brief: "Six desert raiders clash over a water convoy passing through Highline Valley. Start at 40 mph from the outer trailheads.",
  objectives: [
    "Cross the creek and escape past the opposing trailhead edge with a majority of your surviving vehicles, or disable the rival pack."
  ],
  tacticalNotes: [
    "Striped yellow-red mesa lips mark 45-ft cliff drops. Unmarked dirt is off-road; use the gravel loops and shallow cyan creek crossing to keep speed high."
  ]
};

// 5. Crossroads Cloverleaf Exchange (road, 8000×6400, 6 spawns)
const cloverleaf = base("m-road-cloverleaf-exchange", "Crossroads Cloverleaf Exchange", "road", "offroad");
rectRegion(cloverleaf, "East–west expressway", 0, 2600, W, 1200, {kind: "paved"}, "#334155");
rectRegion(cloverleaf, "North–south expressway", 3400, 0, 1200, H, {kind: "paved"}, "#334155");
// Wide paved interchange aprons in each quadrant
for (const [label, x, y] of [["NW", 1900, 1100], ["NE", 4600, 1100], ["SW", 1900, 3800], ["SE", 4600, 3800]]) {
  rectRegion(cloverleaf, `${label} loop apron`, x, y, 1500, 1500, {kind: "paved"}, "#3b4252");
  rectRegion(cloverleaf, `${label} loop island`, x + 420, y + 420, 660, 660, {kind: "gravel"}, "#8c8273");
  solidRect(cloverleaf, `${label} island sign pier`, x + 660, y + 660, 180, 180, {...heavy, dp: 50, heightFeet: 20}, "#64748b", 20);
}
rectRegion(cloverleaf, "EW north shoulder", 0, 2480, W, 120, {kind: "shoulder"}, "#475569");
rectRegion(cloverleaf, "EW south shoulder", 0, 3800, W, 120, {kind: "shoulder"}, "#475569");
solidRect(cloverleaf, "West median rail", 400, 3170, 2200, 60, rail, "#f59e0b", 0);
solidRect(cloverleaf, "East median rail", 5400, 3170, 2200, 60, rail, "#f59e0b", 0);
solidRect(cloverleaf, "North median rail", 3970, 400, 60, 1600, rail, "#f59e0b", 0);
solidRect(cloverleaf, "South median rail", 3970, 4400, 60, 1600, rail, "#f59e0b", 0);
cloverleaf.spawns = [
  {id: "west", x: 400, y: 3500, rotation: 90},
  {id: "east", x: 7600, y: 2900, rotation: 270},
  {id: "north", x: 3700, y: 400, rotation: 180},
  {id: "south", x: 4300, y: 6000, rotation: 0},
  {id: "west-wing", x: 800, y: 3640, rotation: 90},
  {id: "east-wing", x: 7200, y: 2760, rotation: 270}
];
cloverleaf.summary = "Two six-lane interstates meet across four sweeping loop aprons surrounded by unpaved shoulders. Median rails split incoming traffic while sign piers anchor every loop island.";
cloverleaf.scenario = {
  brief: "Up to six interceptors and escort rigs converge on the interstate exchange at 50 mph to redirect a high-value convoy.",
  objectives: [
    "Complete one full loop around an assigned quadrant island and exit down the orthogonal expressway heading outward.",
    "First intact exit wins; break same-phase ties by remaining front armor."
  ],
  tacticalNotes: [
    "Stay on the wide paved aprons to maintain top-end cornering; cutting across gravel islands invites hazardous swerves near the sign piers."
  ]
};

export const COLOSSAL_MAPS = [midtown, coliseum, hub, badlands, cloverleaf];
