// SPDX-License-Identifier: GPL-3.0-only
// Titan tier (128"×128", 6400×6400 px at grid.size 50) — 6 varied 8-spawn square mega-maps (#1005).
const W = 6400;
const H = 6400;

function base(key, name, category, unmarkedGround = "road") {
  return {
    key, name, category, sizeTier: "titan", ruleset: "deluxe-1985",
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

// 1. Metro Sector Nine (city, 6400×6400 = 128"×128", 8 spawns)
const sectorNine = base("m-city-metro-sector-nine", "Metro Sector Nine", "city", "road");
const bPos = [480, 2480, 4480];
for (let r = 0; r < 3; r++) {
  for (let c = 0; c < 3; c++) {
    const bx = bPos[c], by = bPos[r];
    if (r === 1 && c === 1) {
      rectRegion(sectorNine, "Sector Nine central plaza", bx, by, 1440, 1440, {kind: "paved"}, "#64748b");
      solidRect(sectorNine, "Central command spire", bx + 520, by + 520, 400, 400, {...heavy, heightFeet: 40}, "#475569", 20);
      solidRect(sectorNine, "West plaza rail", bx + 160, by + 695, 240, 50, rail, "#f59e0b", 0);
      solidRect(sectorNine, "East plaza rail", bx + 1040, by + 695, 240, 50, rail, "#f59e0b", 0);
      solidRect(sectorNine, "North plaza rail", bx + 695, by + 160, 50, 240, rail, "#f59e0b", 0);
      solidRect(sectorNine, "South plaza rail", bx + 695, by + 1040, 50, 240, rail, "#f59e0b", 0);
      continue;
    }
    const id = `S${r + 1}${c + 1}`;
    shop(sectorNine, `${id} NW hall`, bx + 70, by + 70, 590, 560, 4);
    shop(sectorNine, `${id} NE annex`, bx + 780, by + 70, 590, 560, 3);
    shop(sectorNine, `${id} SW shop`, bx + 70, by + 810, 590, 560, 3);
    shop(sectorNine, `${id} SE depot`, bx + 780, by + 810, 590, 560, 4);
    rectRegion(sectorNine, `${id} south curb W`, bx, by + 1420, 560, 14, {kind: "curb"}, "#d84e34");
    rectRegion(sectorNine, `${id} south curb E`, bx + 880, by + 1420, 560, 14, {kind: "curb"}, "#d84e34");
  }
}
sectorNine.spawns = [
  {id: "north-w", x: 2200, y: 260, rotation: 180},
  {id: "north-e", x: 4200, y: 260, rotation: 180},
  {id: "south-w", x: 2200, y: 6140, rotation: 0},
  {id: "south-e", x: 4200, y: 6140, rotation: 0},
  {id: "west-n", x: 260, y: 2200, rotation: 90},
  {id: "west-s", x: 260, y: 4200, rotation: 90},
  {id: "east-n", x: 6140, y: 2200, rotation: 270},
  {id: "east-s", x: 6140, y: 4200, rotation: 270}
];
sectorNine.summary = "Our largest urban grid spans 128 inches square with eight four-building commercial sectors ringing a monumental central plaza built for eight-vehicle task force battles.";
sectorNine.scenario = {
  brief: "Four rival squads converge on Sector Nine after citywide blackout to lock down the central spire before dawn. Start at 35 mph facing inward from each outer boulevard.",
  objectives: [
    "Hold a drivable command car inside Sector Nine central plaza (x 2480–3920, y 2480–3920) uncontested at end of turns 10, 12, and 14.",
    "All thirty-two surrounding commercial buildings are collapsible (3–4 breaches)."
  ],
  tacticalNotes: [
    "Wide 11-inch avenues comfortably fit convoy formations. Interior block cross-alleys break sight lines against heavy sniper builds."
  ]
};

// 2. Championship Octadome (arena, 6400×6400 = 128"×128", 8 spawns)
const octadome = base("m-arena-championship-dome", "Championship Octadome", "arena", "road");
const octPts = [
  [1480, 140], [4920, 140], [6260, 1480], [6260, 4920],
  [4920, 6260], [1480, 6260], [140, 4920], [140, 1480]
];
addWalls(octadome, octPts, 20);
polyRegion(octadome, "Octadome floor", octPts, {kind: "paved"}, "#31363d");
for (const [label, x, y] of [
  ["NW", 1420, 1420], ["NE", 4340, 1420],
  ["SW", 1420, 4340], ["SE", 4340, 4340]
]) {
  solidRect(octadome, `${label} grand pylon`, x, y, 640, 640, {...heavy, heightFeet: 34}, "#7c4a32", 20);
}
for (const [label, x, y, w, h] of [
  ["North", 2680, 1140, 1040, 56], ["South", 2680, 5204, 1040, 56],
  ["West", 1140, 2680, 56, 1040], ["East", 5204, 2680, 56, 1040]
]) {
  solidRect(octadome, `${label} crash rail`, x, y, w, h, rail, "#ffb134", 0);
}
rectRegion(octadome, "West ramp facing east", 2240, 3070, 320, 260, ramp, "#38bdd3");
rectRegion(octadome, "East ramp facing west", 3840, 3070, 320, 260, ramp, "#38bdd3");
rectRegion(octadome, "North ramp facing south", 3070, 2240, 260, 320, ramp, "#38bdd3");
rectRegion(octadome, "South ramp facing north", 3070, 3840, 260, 320, ramp, "#38bdd3");
polyRegion(octadome, "Grand slag caldera", arc(3200, 3200, 440, 0, 345, 23), {kind: "debris"}, "#ed5930");
octadome.spawns = [
  {id: "n", x: 3200, y: 480, rotation: 180},
  {id: "s", x: 3200, y: 5920, rotation: 0},
  {id: "w", x: 480, y: 3200, rotation: 90},
  {id: "e", x: 5920, y: 3200, rotation: 270},
  {id: "nw", x: 1840, y: 840, rotation: 135},
  {id: "ne", x: 4560, y: 840, rotation: 225},
  {id: "sw", x: 1840, y: 5560, rotation: 45},
  {id: "se", x: 4560, y: 5560, rotation: 315}
];
octadome.summary = "An octagonal 128-inch championship arena hosts full eight-car finals around four grand pylons, four outer crash rails, four jump ramps, and a massive molten slag caldera.";
octadome.scenario = {
  brief: "Eight finalists enter from cardinal and diagonal gates at 45 mph for the grand championship heat.",
  objectives: [
    "Last operational vehicle remaining inside the octagon takes the title."
  ],
  tacticalNotes: [
    "Long outer rings reward top speed while the four inward ramps create explosive cross-arena jumps directly past the slag caldera."
  ]
};

// 3. Crossroads Megahub (stop, 6400×6400 = 128"×128", 8 spawns)
const megahub = base("m-stop-crossroads-megahub", "Crossroads Megahub", "stop", "road");
for (const [label, qx, qy] of [["NW", 0, 0], ["NE", 4200, 0], ["SW", 0, 4200], ["SE", 4200, 4200]]) {
  rectRegion(megahub, `${label} salt yard`, qx, qy, 2200, 2200, {kind: "offroad"}, "#897467");
  const bx = qx === 0 ? 460 : 4640;
  const by = qy === 0 ? 460 : 5140;
  solidRect(megahub, `${label} rig hangar`, bx, by, 1300, 800, {...heavy, heightFeet: 30}, "#517179", 20);
  const ry = qy === 0 ? 1560 : 4720;
  solidRect(megahub, `${label} fuel canopy`, qx === 0 ? 860 : 4440, ry, 1100, 120, {kind: "fixedObstacle", dp: 30, heightFeet: 12}, "#e9a92c", 20);
  rectRegion(megahub, `${label} refuge`, qx === 0 ? 1760 : 4340, qy === 0 ? 1820 : 4380, 300, 200, {kind: "bunker"}, "#49deb1");
}
solidRect(megahub, "Central dispatch tower", 2820, 2820, 760, 760, {...heavy, heightFeet: 36}, "#188589", 20);
megahub.spawns = [
  {id: "north-w", x: 2740, y: 360, rotation: 180},
  {id: "north-e", x: 3660, y: 360, rotation: 180},
  {id: "south-w", x: 2740, y: 6040, rotation: 0},
  {id: "south-e", x: 3660, y: 6040, rotation: 0},
  {id: "west-n", x: 360, y: 2740, rotation: 90},
  {id: "west-s", x: 360, y: 3660, rotation: 90},
  {id: "east-n", x: 6040, y: 2740, rotation: 270},
  {id: "east-s", x: 6040, y: 3660, rotation: 270}
];
megahub.summary = "Four full rig terminals meet at a colossal four-way interstate exchange centered on a towering dispatch hub across 128 inches square.";
megahub.scenario = {
  brief: "Four freight pairs contest dispatch control from opposite highway lanes at 40 mph.",
  objectives: [
    "Circle the central dispatch tower clockwise and exit down the road immediately clockwise from your entry approach with an operational rig."
  ],
  tacticalNotes: [
    "Corner salt beds act as off-road traps for heavy rigs; keep big tractor-trailers on the wide concrete aprons and paved cross-axes."
  ]
};

// 4. Riverlands Frontier (offroad, 6400×6400 = 128"×128", 8 spawns)
const riverlands = base("m-off-riverlands-frontier", "Riverlands Frontier", "offroad", "offroad");
polyRegion(riverlands, "NW river deep channel", [
  [0, 1300], [1600, 1750], [2024, 2980], [1472, 2980], [1180, 2250], [0, 1950]
], {kind: "water", depthFeet: 4}, "#163f63");
polyRegion(riverlands, "SW river deep channel", [
  [1472, 3420], [2024, 3420], [1600, 4650], [0, 5100], [0, 4450], [1180, 4150]
], {kind: "water", depthFeet: 4}, "#163f63");
polyRegion(riverlands, "NE river deep channel", [
  [6400, 1300], [4800, 1750], [4376, 2980], [4928, 2980], [5220, 2250], [6400, 1950]
], {kind: "water", depthFeet: 4}, "#163f63");
polyRegion(riverlands, "SE river deep channel", [
  [4928, 3420], [4376, 3420], [4800, 4650], [6400, 5100], [6400, 4450], [5220, 4150]
], {kind: "water", depthFeet: 4}, "#163f63");
rectRegion(riverlands, "North gravel trail", 0, 720, W, 380, {kind: "gravel"}, "#a8a29e");
rectRegion(riverlands, "Center gravel ridge", 2160, 3000, 2080, 400, {kind: "gravel"}, "#a8a29e");
rectRegion(riverlands, "South gravel trail", 0, 5300, W, 380, {kind: "gravel"}, "#a8a29e");
rectRegion(riverlands, "West shallow ford", 1440, 2980, 720, 440, {kind: "water", depthFeet: 1}, "#38bdf8");
rectRegion(riverlands, "East shallow ford", 4240, 2980, 720, 440, {kind: "water", depthFeet: 1}, "#38bdf8");
solidRect(riverlands, "North outpost bunker", 2880, 2120, 640, 420, {...heavy, dp: 45, heightFeet: 18}, "#5c6066", 20);
solidRect(riverlands, "South outpost bunker", 2880, 3860, 640, 420, {...heavy, dp: 45, heightFeet: 18}, "#5c6066", 20);
rectRegion(riverlands, "NW boulder rubble", 2180, 1520, 580, 420, {kind: "rubble"}, "#78716c");
rectRegion(riverlands, "SE boulder rubble", 3640, 4460, 580, 420, {kind: "rubble"}, "#78716c");
riverlands.spawns = [
  {id: "nw", x: 320, y: 840, rotation: 90},
  {id: "ne", x: 6080, y: 840, rotation: 270},
  {id: "sw", x: 320, y: 5560, rotation: 90},
  {id: "se", x: 6080, y: 5560, rotation: 270},
  {id: "nw-2", x: 640, y: 980, rotation: 90},
  {id: "ne-2", x: 5760, y: 980, rotation: 270},
  {id: "sw-2", x: 640, y: 5420, rotation: 90},
  {id: "se-2", x: 5760, y: 5420, rotation: 270}
];
riverlands.summary = "Wide curved deep river oxbows flank a sprawling central frontier basin crossed by twin shallow cobblestone fords, dry north and south gravel trails, and fortified outpost bunkers.";
riverlands.scenario = {
  brief: "Eight off-road scouts and hovercraft fight over two concrete relay bunkers anchored in the central basin between the curved river channels.",
  objectives: [
    "Control the central gravel ridge (x 2160–4240, y 3000–3400) uncontested at end of turns 12, 14, and 16."
  ],
  tacticalNotes: [
    "Amphibious and hover vehicles cross the 4-ft deep oxbow channels freely; wheeled vehicles bypass along the open north/south gravel trails or push through the twin shallow flank fords."
  ]
};

// 5. Starfort Proving Citadel (military, 6400×6400 = 128"×128", 8 spawns)
const starfort = base("m-mil-starfort-citadel", "Starfort Proving Citadel", "military", "road");
rectRegion(starfort, "East-west runway", 0, 2760, W, 880, {kind: "paved"}, "#334155");
rectRegion(starfort, "North-south runway", 2760, 0, 880, H, {kind: "paved"}, "#334155");
for (const [label, x, y] of [
  ["NW hangar", 640, 640], ["NE hangar", 4560, 640],
  ["SW hangar", 640, 5080], ["SE hangar", 4560, 5080]
]) {
  solidRect(starfort, label, x, y, 1200, 680, {...heavy, heightFeet: 34}, "#657789", 20);
}
for (const [label, x, y] of [
  ["NW blockhouse", 1900, 1900], ["NE blockhouse", 4080, 1900],
  ["SW blockhouse", 1900, 4080], ["SE blockhouse", 4080, 4080]
]) {
  solidRect(starfort, label, x, y, 420, 420, {...heavy, heightFeet: 40}, "#475569", 20);
}
solidRect(starfort, "West runway rail", 880, 3176, 980, 48, rail, "#ecac39", 0);
solidRect(starfort, "East runway rail", 4540, 3176, 980, 48, rail, "#ecac39", 0);
solidRect(starfort, "North runway rail", 3176, 880, 48, 980, rail, "#ecac39", 0);
solidRect(starfort, "South runway rail", 3176, 4540, 48, 980, rail, "#ecac39", 0);
starfort.spawns = [
  {id: "west-n", x: 320, y: 2980, rotation: 90},
  {id: "west-s", x: 320, y: 3420, rotation: 90},
  {id: "east-n", x: 6080, y: 2980, rotation: 270},
  {id: "east-s", x: 6080, y: 3420, rotation: 270},
  {id: "north-w", x: 2980, y: 320, rotation: 180},
  {id: "north-e", x: 3420, y: 320, rotation: 180},
  {id: "south-w", x: 2980, y: 6080, rotation: 0},
  {id: "south-e", x: 3420, y: 6080, rotation: 0}
];
starfort.summary = "Two orthogonal concrete runways cross at the heart of a massive 128-inch fortified airbase ringed by four outer hangars, four armored radar blockhouses, and four centerline blast rails.";
starfort.scenario = {
  brief: "Four pairs rush down cardinal runway thresholds at 45 mph to hold the dead-center crossing pad.",
  objectives: [
    "Control the central intersection box (x 2760–3640, y 2760–3640) at the end of turns 8, 10, and 12."
  ],
  tacticalNotes: [
    "Four diagonal radar blockhouses shelter flanking approaches while long open runways expose rear armor early."
  ]
};

// 6. Metro Ringway Exchange (road, 6400×6400 = 128"×128", 8 spawns)
const ringway = base("m-road-ringway-exchange", "Metro Ringway Exchange", "road", "offroad");
rectRegion(ringway, "East-west expressway", 0, 2660, W, 1080, {kind: "paved"}, "#334155");
rectRegion(ringway, "North-south expressway", 2660, 0, 1080, H, {kind: "paved"}, "#334155");
for (const [label, x, y] of [
  ["NW", 1360, 1360], ["NE", 3740, 1360],
  ["SW", 1360, 3740], ["SE", 3740, 3740]
]) {
  rectRegion(ringway, `${label} loop apron`, x, y, 1300, 1300, {kind: "paved"}, "#3b4252");
  rectRegion(ringway, `${label} loop island`, x + 360, y + 360, 580, 580, {kind: "gravel"}, "#8c8273");
  solidRect(ringway, `${label} gantry pier`, x + 560, y + 560, 180, 180, {...heavy, dp: 50, heightFeet: 22}, "#64748b", 20);
}
solidRect(ringway, "West express median", 360, 3176, 1680, 48, rail, "#f59e0b", 0);
solidRect(ringway, "East express median", 4360, 3176, 1680, 48, rail, "#f59e0b", 0);
solidRect(ringway, "North express median", 3176, 360, 48, 1680, rail, "#f59e0b", 0);
solidRect(ringway, "South express median", 3176, 4360, 48, 1680, rail, "#f59e0b", 0);
ringway.spawns = [
  {id: "west-n", x: 320, y: 2900, rotation: 90},
  {id: "west-s", x: 320, y: 3480, rotation: 90},
  {id: "east-n", x: 6080, y: 2900, rotation: 270},
  {id: "east-s", x: 6080, y: 3480, rotation: 270},
  {id: "north-w", x: 2900, y: 320, rotation: 180},
  {id: "north-e", x: 3480, y: 320, rotation: 180},
  {id: "south-w", x: 2900, y: 6080, rotation: 0},
  {id: "south-e", x: 3480, y: 6080, rotation: 0}
];
ringway.summary = "Our largest highway interchange spans 128 inches square with twin six-lane expressways, four broad quadrant loop aprons around gravel islands and concrete sign piers, and long median crash rails.";
ringway.scenario = {
  brief: "Eight high-speed interceptors enter all four cardinal legs at 55 mph to intercept a cross-country armored convoy.",
  objectives: [
    "Complete one full loop around an assigned quadrant gantry pier and escape off the perpendicular highway exit."
  ],
  tacticalNotes: [
    "Hold tight to the paved loop aprons to avoid gravel drift hazards near the concrete gantry piers."
  ]
};

export const TITAN_MAPS = [sectorNine, octadome, megahub, riverlands, starfort, ringway];
