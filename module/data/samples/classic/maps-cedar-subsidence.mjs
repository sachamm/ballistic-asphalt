// SPDX-License-Identifier: GPL-3.0-only
// Coordinates are pixels from the upper left. Each map uses one optional publication.
function road(key, name, width, height) {
  return {
    key, name, width, height, category: "road", ruleset: "classic-2014",
    requiredPublications: ["road-atlases"],
    background: `systems/ballistic-asphalt/assets/samples/classic/maps/${key}.jpg`,
    grid: { type: 1, size: 100, distance: 15, units: "ft" },
    padding: 0, unmarkedGround: "offroad"
  };
}

function region(name, points, kind) {
  return {
    name, shapes: [{ type: "polygon", points: points.flat() }],
    flags: { "ballistic-asphalt": { terrain: { kind } } }
  };
}

// Permanent retaining walls, open only at the scene boundary.
function walls(points) {
  return points.slice(1).map((end, i) => ({
    c: [...points[i], ...end], dir: 0, door: 0, ds: 0,
    move: 20, sight: 20, light: 20, sound: 20
  }));
}

function opposite(points, width, height) {
  return points.map(([x, y]) => [width - x, height - y]);
}

const yard = [[0, 760], [1150, 760], [1400, 510], [1400, 0]];
const mill = opposite(yard, 5200, 2400);
const north = [
  [0, 1020], [850, 1020], [1050, 990], [2350, 640], [2500, 620],
  [2700, 620], [2850, 640], [4150, 990], [4350, 1020], [5200, 1020]
];
const grove = [[1600, 1200], [2350, 1000], [2500, 980], [2700, 980], [2850, 1000], [3600, 1200]];
// Split the pavement at the center line so the wooded island has no paved underlay.
const upperRoad = [...north, [5200, 1200], ...grove.toReversed(), [0, 1200]];
const treeLine = [...north, [5200, 0], ...yard.toReversed()];
const cedar = {
  ...road("cm-road-cedar-cut", "Cedar Cut", 5200, 2400),
  summary: "Twin logging roads part around an island of wet cedar. A pursuer can follow the tire spray or gamble on a clear run down the other fork.",
  spawns: [
    { id: "scaler", x: 800, y: 1200, rotation: 90 },
    { id: "tail", x: 300, y: 1200, rotation: 90 }
  ],
  regions: [
    region("North fork", upperRoad, "paved"),
    region("South fork", opposite(upperRoad, 5200, 2400), "paved"),
    region("Old growth", [...grove, ...opposite(grove.slice(1, -1), 5200, 2400)], "woods"),
    region("Log yard cedars", treeLine, "woods"),
    region("Mill cedars", opposite(treeLine, 5200, 2400), "woods")
  ],
  walls: [...walls(yard), ...walls(mill)],
  scenario: {
    brief: "The scaler weighed a load twice and found six tons missing. The mill wants the original ticket. Someone at the yard wants the car that carries it run off the road.",
    objectives: [
      "Use identical armed cars and equally skilled drivers. Set centers in pixels from the upper left, both facing east. Start the scaler at (800, 1200) at 40 mph and the tail at (300, 1200) at 50 mph. Play two heats, switching roles and restoring cars, crews and terrain.",
      "Take the ticket through either fork. The scaler's center must pass east through the white stripe on that fork (x 2600, y 620 to 980 or 1420 to 1780), then cross the eastern stripe of the double white finish eastbound (x 4800, y 1020 to 1380). Count the delivery only if the scaler is upright and able to drive after damage in the finish phase.",
      "End the heat on delivery, retirement or permanent disablement of the scaler, or at the end of turn 16. Retire a car if its center leaves the map before it finishes. Losing the tail leaves the scaler free to run. A delivery beats a failure. The earlier delivery wins by turn, then phase. For two failures, prefer a valid fork crossing, then the farthest east center reached while still in play. Break ties by remaining total exterior armor on the scaler, then draw."
    ],
    tacticalNotes: [
      "Enable Road Atlases for the wet woods (volume 3, p. 46). Slow to 20 mph or less before any part of a car enters the trees. The forest floor is off-road. Direct fire through the grove takes range penalties at the tree lines and inside the woods.",
      "Follow the ticket for a close shot or take the empty fork and aim across the merge. The striped retaining walls seal off both timber compounds and block sight. The woods cover individual trees. Ignore their trunks for collisions.",
      "The GM records crossings, exits, times and armor and resolves movement beyond the finish. The rain has passed. Reflections, tire marks and lights add no water, weather or visibility effects."
    ]
  }
};

const docks = [
  [0, 760], [850, 760], [1030, 580], [1890, 580], [2040, 730],
  [2560, 730], [2750, 540], [3600, 540], [3820, 760], [4600, 760]
];
const sheds = opposite(docks, 4600, 2200);

// Each broken slab spans 15 feet. These are road holes, not pit edges or Wall segments.
function hole(name, x, y) {
  const rim = [[-50, -20], [-34, -45], [6, -50], [38, -38], [50, -8],
    [44, 25], [15, 50], [-18, 43], [-45, 30]];
  return region(name, rim.map(([dx, dy]) => x < 2300 ? [x + dx, y + dy] : [x - dx, y - dy]), "hole");
}

const subsidence = {
  ...road("cm-road-subsidence", "Subsidence", 4600, 2200),
  summary: "A failed drain has pulled ten slabs of freight road into the tunnels below. One weighbridge still has power, and the freight exchange will honor just one claim.",
  spawns: [
    { id: "west", x: 300, y: 1250, rotation: 90 },
    { id: "east", x: 4300, y: 950, rotation: 270 }
  ],
  regions: [
    region("Freight avenue and loading aprons", [...docks, ...sheds], "paved"),
    hole("West approach", 1150, 1250), hole("East approach", 3450, 950),
    hole("West drain", 1250, 860), hole("East drain", 3350, 1340),
    hole("West trunk", 1700, 1020), hole("East trunk", 2900, 1180),
    hole("West spur", 1840, 1380), hole("East spur", 2760, 820),
    hole("North scale drain", 2160, 840), hole("South scale drain", 2440, 1360)
  ],
  walls: [...walls(docks), ...walls(sheds)],
  scenario: {
    brief: "Two salvage firms have the same serial number on their recovery orders. The scale reads a transponder only when the suspension settles. Hold the plate long enough to print a release while your rival tries to shove you off.",
    objectives: [
      "Use matching armed cars and drivers at 30 mph. Measure centers in pixels from the upper left. The west car starts at (300, 1250) facing east. The east car starts at (4300, 950) facing west.",
      "At each turn end after damage, score one print if your car is upright, able to drive and stopped with its entire counter on the brass plate (x 2100 to 2500, y 950 to 1250, edges included). Any interior overlap of the plate by the opposing car denies the print, even if wrecked.",
      "First to two prints wins. Retire a car if it falls through or its center leaves the scene. A retired car cannot score or contest. If play reaches the end of turn 12 or no car in play can drive, compare prints, then ability to drive in play, then remaining exterior armor (zero for a retired car), then draw."
    ],
    tacticalNotes: [
      "Enable Road Atlases for road holes (volume 1, p. 25). Use the dark openings inside the broken rims. Check after each full inch of ground movement and at the end of a move shorter than an inch. Count quarter-inch counter squares overlapping the opening at that point. A d6 roll below the count drops the car. The GM resolves the fall and tracks prints and retirements.",
      "Drift toward the center early to miss the first break, or use the wide loading bays for a flanking run. Brake before the plate. A moving car can spoil a print without stopping.",
      "The dock faces block sight and travel. The recessed aprons are paved. The plate is flush with the street. Cracks, debris flecks, paint and warning lights have no separate effect. There are no launch ramps or playable tunnels."
    ]
  }
};

export const CEDAR_SUBSIDENCE = [cedar, subsidence];
