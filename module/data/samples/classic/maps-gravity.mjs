// SPDX-License-Identifier: GPL-3.0-only
// Background pixels from the upper left. The two exits share a paved approach.
function region(name, kind, points, options = {}) {
  return {
    name, shapes: [{ type: "polygon", points: points.flat() }],
    flags: { "ballistic-asphalt": { terrain: { kind, ...options } } }
  };
}

function strip(x0, y0, x1, y1) {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

function retainingWalls(points) {
  return points.slice(1).map((end, i) => ({
    c: [...points[i], ...end], dir: 0, door: 0, ds: 0, move: 20, sight: 20, light: 20, sound: 20
  }));
}

const seaward = [[0, 1340], [2260, 1340], [3600, 1700], [5500, 1700]];
const lip = seaward.map(([x, y]) => [x, y + 50]);

export const GRAVITY = [{
  key: "cm-road-gravity-run", name: "Gravity Run", category: "road", ruleset: "classic-2014",
  requiredPublications: ["dueltrack-1986"],
  background: "systems/ballistic-asphalt/assets/samples/classic/maps/cm-road-gravity-run.jpg",
  width: 5500, height: 2400, grid: { type: 1, size: 100, distance: 15, units: "ft" },
  padding: 0, unmarkedGround: "offroad",
  summary: "Below the wind farm the freight road drops twice on its way to the docks. Follow the dogleg along the cliff or take the straight escape lane back uphill.",
  spawns: [
    { id: "pilot", x: 850, y: 1040, rotation: 90 },
    { id: "pursuer", x: 250, y: 1160, rotation: 90 }
  ],
  regions: [
    region("Freight road and escape approach", "paved", [
      [0, 860], [3600, 860], [3600, 1220], [5500, 1220], ...seaward.toReversed()
    ]),
    region("Cliff shoulder", "shoulder", [...seaward, ...lip.toReversed()]),
    region("Wind farm shoulder", "shoulder", strip(0, 810, 4950, 860)),
    region("Divider shoulder", "shoulder", strip(3600, 1170, 5500, 1220)),
    region("Escape bed", "gravel", strip(3600, 860, 4950, 1100)),
    // Dueltrack (1986) p. 35. Direction always points downhill, even in the escape lane.
    region("Upper descent", "slope", strip(1100, 810, 2260, 1390), { direction: 90, mph: 5 }),
    region("Dock descent", "slope", strip(3600, 1170, 4900, 1750), { direction: 90, mph: 5 }),
    region("Escape climb", "slope", strip(3600, 810, 4950, 1100), { direction: 270, mph: 5 })
  ],
  walls: [
    ...retainingWalls([[0, 810], [4950, 810], [4950, 1100], [3600, 1100], [3600, 1170], [5500, 1170]]),
    // West to east, so the left-direction Wall arrow points south, over the lip.
    ...lip.slice(1).map((end, i) => ({
      c: [...lip[i], ...end], dir: 1, door: 0, ds: 0, move: 0, sight: 0, light: 0, sound: 0,
      flags: { "ballistic-asphalt": { edge: 2 } }
    }))
  ],
  scenario: {
    brief: "The port has impounded a convoy on the hill. A pilot car carries the brake recorder that could clear the convoy. A rival hauler has dispatched a car to silence it. The dock reader needs a slow pass. If the road is lost, a recovery crew can still retrieve the recorder in the escape bed.",
    objectives: [
      "Run two heats with identical armed cars and matched crews. Start eastbound at 50 mph on the marked centers, in pixels from the upper left. Put the pilot at (850, 1040) and the pursuer at (250, 1160). Swap roles and restore cars, crews and road between heats.",
      "Deliver on the pilot's first eastbound center crossing of the double white line at x 5100, y 1220 to 1700, at 40 mph or less. A faster pass or a pass on the shoulder fails. Alternatively, recover by stopping with the pilot center inside the yellow gravel box (x 4200 to 4800, y 890 to 1070).",
      "Resolve damage before scoring at phase end. Eliminate the pilot if the car falls off the shelf, the driver is incapacitated or damage prevents powered travel. The pilot must still be upright, on the shelf and able to drive, and must remain stopped for recovery. End the heat on delivery, recovery, a missed pass, the pilot's elimination or exit, or completion of turn 14. All other outcomes are failures.",
      "Compare each player's heat as pilot. Delivery beats recovery, which beats failure. For equal successes the earlier turn and phase win. For two failures compare the furthest east the pilot center reached on the shelf, capped at x 5100. Break remaining ties by total surviving pilot car exterior armor, then draw."
    ],
    tacticalNotes: [
      "Enable Dueltrack (1986). Amber chevrons point downhill. Check the counter center at turn end. On either road grade, moving cars gain 5 mph per turn heading east and lose 5 heading west. The escape grade does the reverse. Brake before the split if you want to stop in the box. Gravel gives no free stop.",
      "Choose your route freely. Bend right at the end of the first grade and straighten by the divider, or hold the pilot lane for the gravel. The high retaining walls block movement and sight. Play the gray shoulders at +D1 to maneuvers and the gravel at +D1 to maneuvers and hazards. The striped seaward lip drops 30 ft to rock. The turbines, shadows, tire marks and surf are scenery.",
      "The GM tracks crossings, speeds, stops, time and ties, adjudicates wall contact and landings, and retires fallen cars with zero armor for scoring. If a car reaches a road end, hold it at the edge and retire it after that phase, with no return. A lost pursuer leaves the pilot free to finish."
    ]
  }
}];
