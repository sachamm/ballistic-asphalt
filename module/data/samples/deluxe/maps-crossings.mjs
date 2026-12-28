// SPDX-License-Identifier: GPL-3.0-only
// Both trails are bare earth. Only the gravel bars replace the off-road surface.
// Deluxe 1985 p. 58 differs from the shared builder's shallow-water treatment.
const waterNote = "Deluxe water adjustment for the GM: apply a total loss of 5 mph per turn in water, even with off-road suspension. Count any automatic loss toward that total. The Dusthound can spend 5 mph of acceleration to maintain speed. Do not allow shots targeting tires in water, even if the engine offers a modified shot.";

function crossing(key, name, width, height) {
  return {
    key, name, width, height, category: "offroad", ruleset: "deluxe-1985",
    background: `systems/ballistic-asphalt/assets/samples/deluxe/maps/${key}.jpg`,
    grid: { type: 1, size: 100, distance: 15, units: "ft" },
    padding: 0, unmarkedGround: "offroad"
  };
}

function region(name, points, terrain) {
  return {
    name, shapes: [{ type: "polygon", points: points.flat() }],
    flags: { "ballistic-asphalt": { terrain } }
  };
}

// Permanent bedrock blocks both travel and fire. Close each footprint, including
// the parts that meet the map border. No breakable structures or elevation changes.
function rock(points) {
  return points.map((point, i) => ({
    c: [...point, ...points[(i + 1) % points.length]],
    dir: 0, move: 20, sight: 20, light: 20, sound: 20, door: 0, ds: 0
  }));
}

const wash = {
  ...crossing("m-off-dry-wash", "Dry Wash Badlands", 4600, 2800),
  summary: "Two sets of fresh tracks split around a sandstone fin. Read a pump sensor on either flank, then beat the other scout through the last trickle of runoff.",
  spawns: [
    { id: "sun", x: 300, y: 1250, rotation: 90 },
    { id: "shade", x: 300, y: 1550, rotation: 90 }
  ],
  walls: [
    ...rock([[0, 0], [1140, 0], [1000, 175], [690, 265], [625, 475], [400, 630], [270, 570], [0, 680]]),
    ...rock([[1370, 0], [2500, 0], [2310, 160], [2240, 340], [1980, 470], [1730, 445], [1640, 300], [1430, 210]]),
    ...rock([[1380, 1360], [1540, 1170], [1760, 1090], [2060, 1130], [2150, 1260], [2380, 1340],
      [2310, 1490], [1970, 1680], [1760, 1710], [1670, 1580], [1510, 1550]]),
    ...rock([[0, 2210], [270, 2110], [510, 2200], [650, 2400], [1070, 2560], [1270, 2800], [0, 2800]]),
    ...rock([[1610, 2800], [1760, 2470], [2170, 2310], [2380, 2340], [2590, 2570], [2650, 2800]]),
    ...rock([[3370, 0], [4600, 0], [4600, 770], [4270, 840], [4010, 640], [3800, 580], [3710, 320], [3450, 215]]),
    ...rock([[3480, 2800], [3710, 2590], [3760, 2330], [4020, 2190], [4100, 2000], [4390, 1940], [4600, 2020], [4600, 2800]])
  ],
  regions: [
    region("Sunbleached bar", [[670, 825], [1010, 640], [1450, 600], [1640, 690], [1420, 815],
      [1180, 845], [1040, 940], [780, 925]], { kind: "gravel" }),
    region("Fan tail", [[2040, 1810], [2340, 1660], [2620, 1670], [2800, 1790], [2590, 1910],
      [2330, 1930]], { kind: "gravel" }),
    region("East bank shingle", [[3300, 1110], [3570, 1150], [3850, 1340], [3700, 1490],
      [3490, 1510], [3260, 1320]], { kind: "gravel" }),
    region("Pump overflow", [[2650, 0], [2700, 260], [2870, 515], [2810, 745], [2860, 930],
      [2780, 1090], [2840, 1290], [3010, 1450], [2980, 1660], [2860, 1920], [2900, 2080],
      [3110, 2340], [3040, 2530], [3110, 2800], [3260, 2800], [3190, 2560], [3270, 2280],
      [3050, 2020], [3010, 1920], [3150, 1700], [3190, 1390], [2980, 1180], [2940, 1090],
      [3010, 910], [2960, 770], [3060, 520], [2860, 220], [2810, 0]], { kind: "water", depthFeet: 1 })
  ],
  scenario: {
    brief: "Someone cut the south pump fence before dawn. The pumps still have the thief's axle print in memory, but the next truck through will erase it. The ranch will pay the first scout to bring a copy to the east uplink.",
    objectives: [
      "Start two matching Mesa Dusthound XRs at 40 mph facing east on the white brackets. Sun starts at (300, 1250) and Shade at (300, 1550). Measure counter centers in pixels from the upper left.",
      "Copy the print by crossing either amber strip eastbound at x 1900 (y 730 to 1030 or 1770 to 2070). Both scouts can use the same strip. Then reach or pass the cyan finish eastbound at x 4300 between y 1100 and 1700.",
      "First delivery wins. Resolve the whole phase before scoring. The scout must still be upright and able to drive. Break a same-phase tie by most remaining front armor, then split the fee. If neither delivers by the end of turn 14, the print expires and both lose."
    ],
    tacticalNotes: [
      waterNote,
      "Turn out early to clear the fin. Its shadow offers no protection once you pass the eastern tip. Cut back across the gravel for a shot at the other scout or hold a straight line through the one-foot stream before turning home.",
      "The red outcrops block sight and movement. The pale pebble bars are gravel. All other ground, including the tire tracks, is off-road. Paint, instruments and plants add no cover or hazards.",
      "The GM records scans and finishes, handles rock contacts and holds finishers at the line through phase end. A car leaving the map elsewhere retires without scoring."
    ]
  }
};

// Each section follows the two banks in opposite directions. The shared end
// segments leave neither overlapping water nor a dry seam between depths.
function channel(name, depthFeet, stations) {
  const north = stations.map(([x, y]) => [x, y]);
  const south = stations.map(([x, , y]) => [x, y]);
  return region(name, [...north, ...south.reverse()], { kind: "water", depthFeet });
}

function ditch(name, x, top, bottom) {
  // Three feet at 100 px per 15 ft.
  return region(name, [[x, top], [x + 20, top], [x + 20, bottom], [x, bottom]],
    { kind: "ditch", widthFeet: 3, hasRamp: false });
}

const westLip = [1450, 1570, 2040];
const eastLip = [2150, 1550, 2010];
const creek = {
  ...crossing("m-off-timberline-creek", "Timberline Creek Crossing", 3600, 3600),
  summary: "Four survey cars, two radio links and a single patch of shallow water. Match your partner's pace or lose the signal between the blue holes.",
  spawns: [
    { id: "copper-north", x: 1575, y: 300, rotation: 180 },
    { id: "ice-north", x: 1725, y: 300, rotation: 180 },
    { id: "copper-south", x: 1875, y: 3300, rotation: 0 },
    { id: "ice-south", x: 2025, y: 3300, rotation: 0 }
  ],
  walls: [
    ...rock([[0, 0], [900, 0], [1070, 260], [970, 515], [690, 630], [520, 880], [310, 840], [0, 1050]]),
    ...rock([[2650, 0], [3600, 0], [3600, 710], [3370, 810], [3240, 715], [2970, 690], [2800, 480], [2840, 300]]),
    ...rock([[0, 2600], [350, 2480], [610, 2650], [760, 2890], [1050, 3020], [1130, 3300], [960, 3600], [0, 3600]]),
    ...rock([[2640, 3600], [2540, 3350], [2680, 3130], [2890, 3070], [2960, 2860], [3280, 2730], [3600, 2840], [3600, 3600]])
  ],
  regions: [
    channel("West pool", 5, [[0, 1440, 2040], [180, 1370, 1970], [400, 1380, 2070],
      [590, 1480, 2250], [770, 1540, 2320], [900, 1640, 2330], [1110, 1660, 2260],
      [1260, 1590, 2110], westLip]),
    channel("Sounding ford", 1.5, [westLip, [1630, 1590, 2020], [1770, 1530, 2060],
      [1980, 1520, 1990], eastLip]),
    channel("East pool", 5, [eastLip, [2310, 1480, 1960], [2490, 1290, 1990],
      [2650, 1210, 1900], [2850, 1190, 1880], [3080, 1280, 1930], [3310, 1430, 2090],
      [3410, 1550, 2110], [3600, 1600, 2090]]),
    ditch("Northwest drain", 1320, 350, 1300), ditch("Northeast drain", 2260, 610, 1420),
    ditch("Southwest drain", 1320, 2180, 2990), ditch("Southeast drain", 2260, 2300, 3250)
  ],
  scenario: {
    brief: "A flood tore the cable between the two core sheds. Each survey company has half a bore log on each bank. The car radios can splice the halves only while both antennas are down in the ford. Bring the rebuilt logs back to dry land.",
    objectives: [
      "Use four matching Mesa Dusthound XRs at 30 mph. Copper starts at (1575, 300) facing south and (1875, 3300) facing north. Ice takes (1725, 300) southbound and (2025, 3300) northbound. Use the amber and blue brackets respectively. Coordinates are center pixels from the upper left.",
      "Link the two halves the first time both teammates end a phase upright, able to drive and centered inside the pale ford together. Score one point for the link. Each then carries a copy. Score one more per copy delivered across the far white line, southbound at y 3300 or northbound at y 300, between x 1500 and 2100. Count a center reaching or passing the line if the car remains upright and able to drive at phase end.",
      "End after turn 13 or when all cars retire. Highest score wins. Break ties by the earliest first delivery, then the earliest link, comparing turn and phase. If still tied, share the contract. With no link neither company gets paid."
    ],
    tacticalNotes: [
      waterNote,
      "Match speeds before the bank. A partner who rushes through can leave you waiting in the open. The pale water between the marker pairs is 1.5 ft deep. Both dark pools are 5 ft deep and stall even these cars.",
      "The four narrow drains beside the dirt trail are 3 ft wide and have no ramps. Only the corner rock shelves block sight and travel. All dry ground is off-road. The vegetation, instruments and lights are scenery.",
      "The GM tracks links and points, resolves stops and rock contacts, and holds deliveries at the line through phase end. Retire delivered cars after scoring. Cars that leave the map elsewhere retire without delivery. No towing, radio attacks or transfers between cars."
    ]
  }
};

export const CROSSINGS = [wash, creek];
