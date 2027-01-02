// SPDX-License-Identifier: GPL-3.0-only
// Native Region polygons, Wall chains and car centers use background pixels.
function upland(key, name, width, height) {
  return {
    key, name, width, height, category: "offroad", ruleset: "classic-2014",
    requiredPublications: ["road-atlases"],
    background: `systems/ballistic-asphalt/assets/samples/classic/maps/${key}.jpg`,
    grid: { type: 1, size: 100, distance: 15, units: "ft" },
    padding: 0, unmarkedGround: "offroad"
  };
}

function region(name, kind, points) {
  return {
    name, shapes: [{ type: "polygon", points: points.flat() }],
    flags: { "ballistic-asphalt": { terrain: { kind } } }
  };
}

function walls(points) {
  return points.slice(1).map((end, i) => ({
    c: [...points[i], ...end], dir: 0, door: 0, ds: 0,
    move: 20, sight: 20, light: 20, sound: 20
  }));
}

const east = points => points.map(([x, y]) => [3200 - x, y]);
const north = points => points.map(([x, y]) => [x, 4400 - y]);
const vents = [[0, 1060], [320, 1060], [600, 780], [600, 0]];
const basin = [
  [740, 2120], [820, 1950], [1020, 1870], [1200, 1940], [1320, 2100],
  [1320, 2290], [1220, 2440], [1020, 2530], [830, 2460], [740, 2300]
];
const eye = [
  [1390, 3380], [1440, 3170], [1600, 3070], [1760, 3170],
  [1810, 3380], [1730, 3520], [1600, 3570], [1470, 3520]
];

const cinder = {
  ...upland("cm-off-cinder", "Cinder Bloom", 3200, 4400),
  summary: "The ground has opened under a geothermal lease. Cut between the hot springs for a better assay or take the outside line and beat the other crew to the uplink.",
  spawns: [
    { id: "west", x: 1100, y: 4050, rotation: 0 },
    { id: "east", x: 2100, y: 4050, rotation: 0 }
  ],
  regions: [
    region("South vent", "pit", eye), region("North vent", "pit", north(eye)),
    region("West basin", "pit", basin), region("East basin", "pit", east(basin))
  ],
  walls: [...walls(vents), ...walls(east(vents)), ...walls(north(vents)), ...walls(east(north(vents)))],
  scenario: {
    brief: "The county buys heat by the acre. Two survey crews have one last satellite pass to sell their readings. The county pays extra for a slow reading on each side of the fault. The first upload leaves the rival just one second.",
    objectives: [
      "Draw lanes for identical armed cars with off-road suspension, off-road tires and matched drivers. Both start northbound at 30 mph. Place centers in pixels from the upper left at (1100, 4050) and (2100, 4050). Fire is live from the start.",
      "Drive north across a single white stripe at y 3150, then one at y 1250. At each row take the first northbound center crossing within either stripe, west (x 800 to 1300) or east (x 1900 to 2400), endpoints included. Earn premium grade by taking the readings on opposite sides at 30 mph or less on both crossings. Any other pair earns standard.",
      "After both readings, upload by crossing the north line of the double stripe northbound (center at y 400, x 700 to 2500 inclusive). After damage each phase, retire a car if it fell in, reached the map edge, overturned, has an incapacitated driver or can no longer drive. Only survivors can upload. Lock in each successful result. Finished and retired cars take no further part.",
      "After the first upload, allow a reply through the same phase of the next turn. Always close by the end of turn 18. Stop early if neither car remains. Premium upload beats standard upload, then earlier turn and phase win. Uploads in the same phase are simultaneous. Any upload beats none. If neither crew uploads, compare the number of readings taken. Break remaining ties by front armor at finish or close, zero if retired, then draw."
    ],
    tacticalNotes: [
      "Enable Road Atlases (volume 4, p. 50). The bright inner rims mark four open pits. Any positive counter overlap up to half calls for an immediate Control Roll. Failure or more than half over the rim means a fall. Use the system result for each pit check. The GM resolves the drop and retires the car. The brine is well below the lip and cannot be forded.",
      "Set both cars to Open country before starting the encounter. The whole field is off-road, including the tracks and sensors. The system adds D1 to maneuvers. Cross between the basins to earn the premium. Or accelerate around the outside to cut off a slower rival before the second upload.",
      "The permanent plant walls at the corners block travel and sight. The GM adjudicates contact, records crossing times and speeds, and closes the upload window. Treat reaching the scene boundary with any part of a car as leaving. Mineral streaks and reflections add no hazards."
    ]
  }
};

const south = points => points.map(([x, y]) => [x, 3000 - y]);
const ridge = points => points.map(([x, y]) => [4600 - x, y]);
const wood = [
  [810, 780], [1030, 520], [1410, 490], [1620, 620], [1730, 870],
  [1620, 1140], [1350, 1260], [1120, 1170], [920, 1180], [770, 990]
];
const fringe = [[0, 0], [1160, 0], [930, 240], [570, 320], [370, 350], [0, 370]];
const nursery = [[1720, 0], [1850, 190], [2750, 190], [2880, 0]];
const vault = [
  [2070, 1350], [2170, 1230], [2430, 1230], [2530, 1350], [2530, 1650],
  [2430, 1770], [2170, 1770], [2070, 1650], [2070, 1350]
];

const seedfall = {
  ...upland("cm-off-seedfall", "Seedfall", 4600, 3000),
  summary: "The last highland seed bank is about to erase its field trials. Linger for a complete copy or run with a fragment while the patrol is still behind the trees.",
  spawns: [
    { id: "collector", x: 400, y: 1500, rotation: 90 },
    { id: "patrol", x: 4200, y: 1500, rotation: 270 }
  ],
  regions: [
    region("West red maples", "woods", wood), region("West firs", "woods", south(wood)),
    region("East red maples", "woods", ridge(wood)), region("East firs", "woods", ridge(south(wood))),
    region("Northwest stand", "woods", fringe), region("Southwest stand", "woods", south(fringe)),
    region("Northeast stand", "woods", ridge(fringe)), region("Southeast stand", "woods", ridge(south(fringe)))
  ],
  walls: [...walls(vault), ...walls(nursery), ...walls(south(nursery))],
  scenario: {
    brief: "Three valleys are about to sow winter grain on the seed bank's word that the crop can stand a hard frost. The bank has kept quiet about a failed cold store and the badly calibrated chambers behind its frost trials. A lab technician has left two induction loops broadcasting the raw logs. The patrol knows about both.",
    objectives: [
      "Play two heats, swapping roles and restoring cars, crews and field. Use identical armed cars with off-road suspension, off-road tires and matched drivers. Both start at 30 mph. Measure centers in pixels from the upper left. Face the collector east at (400, 1500) and the patrol west at (4200, 1500). Both may fire immediately.",
      "At turn end the collector copies a fragment with its center in either white square, edges included (x 2050 to 2550, y 450 to 950 or 2050 to 2550). Two consecutive turn ends in the same square give a complete copy. Keep the best copy. The patrol can ram or fire but cannot jam the loop.",
      "Escape with a copy by crossing the eastern line of either double stripe eastbound (center at x 4150, y 400 to 1100 or 1900 to 2600 inclusive). Check after damage each phase. Retire a car if any part reached the map edge, the car overturned, its driver is incapacitated or it can no longer drive. Only a surviving collector can copy or escape. Losing the patrol leaves the collector free to run.",
      "End on escape, collector retirement or after turn 20. Compare escapes with a complete copy first, then escapes with a fragment, then failures. Earlier escape wins within a grade, by turn then phase. For two failures compare best copies made. Break remaining ties by collector front armor, zero if retired, then draw."
    ],
    tacticalNotes: [
      "Enable Road Atlases (volume 3, p. 46). Slow to 20 mph or less before any part enters the outlined wet woods. For direct fire apply -1 per full inch inside. At each tree line apply another -1 and restart range measurement. Count each stand as one terrain feature. Ignore individual trunks.",
      "Set both cars to Open country before starting. All ground is off-road, including the wheel tracks and loops. The system adds D1 to maneuvers. Follow the open center until the last fork for speed, or approach under the canopy to hide your choice. The vault cuts sight between the loops.",
      "The permanent vault and nursery walls block travel and sight. The GM handles wall contact and records copies, retirements and escapes. Retired cars take no further part. There is no active rain. Leaf litter, lights and dark soil have no separate effects."
    ]
  }
};

export const UPLANDS = [cinder, seedfall];
