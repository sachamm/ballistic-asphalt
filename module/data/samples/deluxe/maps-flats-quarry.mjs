// SPDX-License-Identifier: GPL-3.0-only
// Outlines, starts and scoring marks share the background's top-left origin.
function offroad(key, name, width, height) {
  return {
    key, name, width, height, category: "offroad", ruleset: "deluxe-1985",
    background: `systems/ballistic-asphalt/assets/samples/deluxe/maps/${key}.jpg`,
    grid: {type: 1, size: 100, distance: 15, units: "ft"},
    padding: 0, unmarkedGround: "offroad"
  };
}

function region(name, points, kind, options = {}) {
  return {
    name, shapes: [{type: "polygon", points: points.flat()}],
    flags: {"ballistic-asphalt": {terrain: {kind, ...options}}}
  };
}

function rock(name, points) {
  return region(name, points, "fixedObstacle", {dp: 150, heightFeet: 12});
}

// Rotate the pairs through the timing ring so the drivers have the same
// crossing, inside bypass and rock screen, even if they swap ends.
const opposite = points => points.map(([x, y]) => [5400 - x, 3000 - y]);
function basinHalf(end, transform) {
  return [
    region(end + " salt seam", transform([
      [1680, 1080], [1700, 1080], [1680, 1190], [1700, 1320], [1690, 1400],
      [1670, 1400], [1680, 1320], [1660, 1190]
    ]), "ditch", {widthFeet: 3}),
    region(end + " sinkhole", transform([
      [565, 715], [724, 554], [1010, 515], [1250, 645], [1280, 760],
      [984, 821], [811, 966], [608, 905]
    ]), "ditch", {widthFeet: 45}),
    region(end + " brine fissure", transform([
      [1840, 2330], [2100, 2110], [2470, 2050], [2390, 2180],
      [2220, 2210], [2185, 2310], [1920, 2480]
    ]), "ditch", {widthFeet: 21}),
    rock(end + " basalt prow", transform([
      [1250, 2010], [1380, 1850], [1540, 1890], [1600, 2080], [1450, 2210], [1240, 2150]
    ])),
    rock(end + " split tooth", transform([
      [1810, 850], [1905, 770], [2100, 815], [2190, 954], [2100, 1095], [1870, 1050]
    ])),
    region(end + " pump wreckage", transform([
      [0, 2090], [270, 2245], [590, 2250], [780, 2480], [690, 2800],
      [840, 3000], [0, 3000]
    ]), "rubble"),
    region(end + " shale fan", transform([
      [1960, 0], [3030, 0], [2860, 155], [2510, 275], [2330, 455],
      [2150, 375], [2180, 245]
    ]), "rubble")
  ];
}

// Use the same footprint for collision damage and native sight screening.
const basin = [...basinHalf("West", points => points), ...basinHalf("East", opposite)];
const rubbleNote = "Rubble screens ground-level sight. The GM checks elevated sight lines separately and may allow a shot over a pile by temporarily disabling its sight restriction, then restoring it.";
function screenWalls(obstacle) {
  const rubble = obstacle.flags["ballistic-asphalt"].terrain.kind === "rubble";
  const {points} = obstacle.shapes[0];
  const walls = [];
  for (let i = 0; i < points.length; i += 2) {
    const next = (i + 2) % points.length;
    walls.push({
      c: [points[i], points[i + 1], points[next], points[next + 1]],
      dir: 0, move: rubble ? 0 : 20, sight: 20, light: rubble ? 0 : 20, sound: rubble ? 0 : 20, door: 0, ds: 0
    });
  }
  return walls;
}

const flats = {
  ...offroad("m-off-alkali-flats", "Alkali Flats & Sinkholes", 5400, 3000),
  summary: "A timing loop lies between two ruptured brine pumps. Skim the cracked salt at full throttle or crowd the oncoming car into a seam.",
  spawns: [
    {id: "sunrise", x: 400, y: 1300, rotation: 90},
    {id: "sunset", x: 5000, y: 1700, rotation: 270}
  ],
  regions: basin,
  walls: basin.filter(r => r.flags["ballistic-asphalt"].terrain.kind !== "ditch").flatMap(screenWalls),
  scenario: {
    brief: "The basin closes for good at sundown. Two crews want the last land speed record, and each has a gunner to make it stick. The recorder only accepts a reading if the car makes it back to the pits on the far shore.",
    objectives: [
      "Use two matching armed off-road cars at 50 mph. Measure centers in pixels from the upper left. Start on the white brackets at (400, 1300) facing east and (5000, 1700) facing west.",
      "Record speed in mph the first time the car center enters the orange ring (center 2700, 1500, radius 320). Then cross the far checkered stripe heading out, eastbound at x 5100 or westbound at x 300, with center y between 1100 and 1900 inclusive. Resolve the whole phase. An upright car still able to drive banks its reading and retires.",
      "Play through turn 11 or until both cars retire. Highest banked speed wins. Break ties by earlier finish turn and phase, then call a draw. Leaving the map without banking retires the car without a score. No banked readings means no record and a draw."
    ],
    tacticalNotes: [
      rubbleNote,
      "The three-foot seams cross the straight runs. Each is a D1 hazard at 45 mph or more and D3 from 25 to under 45 mph. Below 25 mph the car falls in. Slip around the inner tip to miss the seam, but expect opposing traffic there.",
      "Treat the four wide depressions as unramped ditches. The dark basalt blocks are fixed obstacles that block sight. The shale fans and ruined pump fields are impassable rubble. Everything else is off-road, including the timing loop.",
      "Each basalt boulder starts at 150 DP. Compare collision damage with the DP left before impact. If damage exceeds that value, displace the boulder instead of destroying it. The GM marks its new position and moves its Region and six native Walls together. Ignore the old artwork.",
      "An exact match leaves the boulder in place at zero DP. Keep its six Walls and Region outline in place. The engine clears the obstacle tag and cannot store zero DP on a fixed obstacle. Mark the Region name with 0 DP, correct the car position if needed and resolve further impacts by hand without adding durability.",
      "The GM records speeds and finishes and resolves ditch recoveries. Ignore stains, tire tracks, small salt cracks and lights. The timing gear supplies no cover."
    ]
  }
};

// The two rim lines run west to east. Their drop sides point away from
// the playable crest. An edge must allow the wheels to travel over it.
function rim(points, dir, inches) {
  return points.slice(1).map((end, i) => ({
    c: [...points[i], ...end], dir, door: 0, ds: 0,
    move: 0, sight: 0, light: 0, sound: 0, flags: {"ballistic-asphalt": {edge: inches}}
  }));
}

const north = [
  [0, 1930], [520, 1930], [740, 2000], [1390, 2000], [1720, 1670],
  [1750, 1370], [2130, 1030], [2390, 1040], [3020, 410], [3670, 410],
  [3940, 270], [4340, 270], [4530, 370], [4800, 370]
];
const south = north.toReversed().map(([x, y]) => [4800 - x, 3200 - y]);
const spill = [[760, 2000], [1280, 2000], [1205, 2105], [995, 2180], [875, 2135]];

const spoil = [
  region("West spoil pile", spill, "rubble"),
  region("East spoil pile", spill.map(([x, y]) => [4800 - x, 3200 - y]), "rubble")
];

const quarry = {
  ...offroad("m-off-quarry-ridge", "Quarry Rim Ridge Trail", 4800, 3200),
  summary: "A dogleg of packed stone carries the quarry’s last working survey loop. Brake onto the wide central bench or shoot across it and risk the exposed rim.",
  spawns: [
    {id: "low-cut", x: 350, y: 2400, rotation: 90},
    {id: "high-cut", x: 4450, y: 800, rotation: 270}
  ],
  regions: spoil,
  walls: [...rim(north, 2, 2), ...rim(south, 1, 3), ...spoil.flatMap(screenWalls)],
  scenario: {
    brief: "The quarry’s autonomous cutters need three position fixes to renew a mining lease. Two rival surveyors have one shift change to lock in their claim. The old transponder cannot separate two signals in the loop.",
    objectives: [
      "Give each crew an identical armed off-road car at 40 mph. Start on the white brackets, west car facing east at (350, 2400), east car facing west at (4450, 800). All positions are counter centers in pixels from the upper left.",
      "At each turn end after damage, count upright cars still able to drive on or inside the yellow circle (center 2400, 1600, radius 300). A lone car there earns one fix, even at rest. A contested or empty circle earns none.",
      "First to three fixes wins. If neither gets three by the end of turn 12, most fixes wins. Break ties by most remaining front armor, then draw. Cars that leave the board or fall from the ridge retire, keeping their fixes but counting zero armor."
    ],
    tacticalNotes: [
      rubbleNote,
      "The dogleg bends 45 degrees each way. Enter wide past the spoil, then brake in the central turnout. A pass straight through the loop between turn ends scores nothing. Both approaches have a shot into the circle.",
      "Drive only on the off-road crest between the striped lips. The north edge drops 30 ft, the south edge 45 ft. The two loose piles block movement. The lower benches and machinery are scenery, with no return route, cover or change of grade.",
      "The GM tracks fixes, resolves landings and retires fallen cars. Tire ruts, paint, survey lights and inset sensors have no terrain effects."
    ]
  }
};

export const FLATS_QUARRY = [flats, quarry];
