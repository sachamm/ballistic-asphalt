// SPDX-License-Identifier: GPL-3.0-only
function base(key, name, width, height) {
  return {
    key, name, width, height, category: "military", ruleset: "deluxe-1985",
    background: `systems/ballistic-asphalt/assets/samples/deluxe/maps/${key}.jpg`,
    grid: {type: 1, size: 100, distance: 15, units: "ft"},
    padding: 0, unmarkedGround: "road", regions: [], walls: []
  };
}

// The same footprint drives terrain contacts and native movement. The low
// rails leave sight open. Omit a shared edge where the curtain meets a roof.
function block(map, name, x, y, width, height, terrain, sharedEdge) {
  const rail = terrain.kind === "crashBarrier";
  const ramp = terrain.kind === "ramp";
  map.regions.push({
    name, color: rail ? "#ecac39" : ramp ? "#51edf5" : "#657789",
    elevation: {bottom: 0, top: terrain.heightFeet ?? null},
    shapes: [{type: "rectangle", x, y, width, height}],
    flags: {"ballistic-asphalt": {terrain: {...terrain}}}
  });
  if (ramp) return;
  const sense = rail ? 0 : 20;
  const corners = [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
  for (const [i, point] of corners.entries()) {
    if (i === sharedEdge) continue;
    map.walls.push({
      c: [...point, ...corners[(i + 1) % 4]], dir: 0, door: 0, ds: 0,
      move: 20, sight: sense, light: sense, sound: sense
    });
  }
}

const heavy = {kind: "fixedObstacle", wall: "heavy", dp: 80, heightFeet: 18};
const rail = {kind: "crashBarrier", heightFeet: 3};
const ramp = {kind: "ramp", angle: 20};

const fort = base("m-mil-fort-redoubt", "Fort Redoubt Checkpoint", 4600, 2800);
block(fort, "North curtain wall", 2160, 0, 280, 500, heavy, 2);
block(fort, "South curtain wall", 2160, 2300, 280, 500, heavy, 0);
block(fort, "North guardhouse", 1940, 500, 720, 450, heavy);
block(fort, "South guardhouse", 1940, 1850, 720, 450, heavy);
block(fort, "Armored scanner island", 2120, 1250, 360, 300, heavy);
for (const [side, west] of [["West", true], ["East", false]]) {
  block(fort, side + " median", west ? 1350 : 2760, 1370, 490, 60, rail);
  for (const [end, north] of [["north", true], ["south", false]]) {
    block(fort, side + " " + end + " bastion", west ? 0 : 3820, north ? 0 : 2360, 780, 440, heavy);
    block(fort, side + " " + end + " rail", west ? 720 : 3120, north ? 810 : 1930, 760, 60, rail);
  }
}

const depot = base("m-mil-heliport-depot", "Heliport Supply Depot", 4400, 3200);
// A hardened fuel store is solid cover. The bunker tag is a pedestrian refuge.
block(depot, "Fuel bunker", 1950, 1170, 500, 860, heavy);
for (const [side, y] of [["North", 560], ["South", 2380]]) {
  block(depot, side + " pump house", 1790, y, 820, 260, heavy);
  block(depot, side + " west blast rail", 750, y + 100, 840, 60, rail);
  block(depot, side + " east blast rail", 2810, y + 100, 840, 60, rail);
}

const pool = base("m-mil-proving-grounds", "Proving Grounds Motor Pool", 4800, 3000);
block(pool, "West warehouse", 450, 280, 950, 620, heavy);
block(pool, "East warehouse", 3400, 280, 950, 620, heavy);
block(pool, "Parts warehouse", 1800, 0, 1200, 460, heavy);
block(pool, "West range rail", 1650, 1550, 400, 60, rail);
block(pool, "East range rail", 2750, 1550, 400, 60, rail);
block(pool, "West ramp facing east", 1000, 1960, 300, 240, ramp);
block(pool, "East ramp facing west", 3500, 2400, 300, 240, ramp);

export const MILITARY = [
  {
    ...fort,
    spawns: [
      {id: "west", x: 300, y: 1100, rotation: 90},
      {id: "east", x: 4300, y: 1700, rotation: 270}
    ],
    summary: "Two patrols carry conflicting orders to lock the border. The scanner reads a seal in one lane and the receiving officer waits across the median.",
    scenario: {
      brief: "Beat the relief shift to the far post. Start two matching armed cars at 40 mph in the white brackets. West faces east in the north lane and East faces west in the south lane. Fire is live from the start.",
      objectives: [
        "West must cross the north cyan scanner stripe eastbound, then the east gold stripe in the south lane eastbound. East takes the south scanner westbound, then the west gold stripe in the north lane westbound. Count the center reaching or passing each stripe in order.",
        "The GM checks deliveries after all phase damage. A delivery stands even if the car is disabled that phase. First delivery wins. For deliveries in the same phase, compare remaining front armor, then draw.",
        "Leaving the board before delivery retires the car. If nobody delivers by the end of turn 13, a patrol wins only if it has a scan and is the last active car. Otherwise the gate locks and the rivals draw. A disabled or retired car is inactive."
      ],
      tacticalNotes: [
        "Vary your pace to open a firing window before the scanner island masks your rival. Keep straight between the guardhouse and scanner island. Wait until the rear clears the short median before cutting across. The striped rails stop cars but leave shots open.",
        "All roofs and the curtain walls are heavy cover. The GM tracks scans by hand, corrects collision positions if needed and adjusts native Walls at breaches. Mark openings over the static artwork."
      ]
    }
  },
  {
    ...depot,
    spawns: [
      {id: "west", x: 300, y: 1600, rotation: 90},
      {id: "east", x: 4100, y: 1600, rotation: 270}
    ],
    summary: "The last lift out has fuel for one pickup. Hold a beacon under fire or slip around the tank vault to steal the rival crew's landing slot.",
    scenario: {
      brief: "Two radio cars compete for a relief flight. Put matched armed cars at 30 mph in the white brackets on the perimeter road, West facing east and East facing west. The nearer pad is home. West has green and East has blue. Weapons are free.",
      objectives: [
        "At the end of each turn from 6 through 12, after damage, score one point for holding home or three for holding the other pad. Hold a pad with a drivable car's center on or inside its solid white ring, 300 pixels from the hub. Two eligible cars in the same ring score nothing.",
        "A car leaving the board retires. Keep points already earned. Stop after turn 12 or when neither can drive on the board. Most points wins. Break ties by turns holding the rival pad, then share the flight."
      ],
      tacticalNotes: [
        "At 30 mph a direct raid can take until turn 11. Accelerate early to contest more scoring turns. Cut between the fuel bunker and either pump house for a quick raid. The outer loop takes longer but offers a shot over the striped rails. The central vault and both pump houses block fire.",
        "The GM scores each turn by hand. Flight, fuel explosions and refueling are outside this ground duel. Treat all pad paint as pavement. Correct contact positions if needed and adjust native Walls for breaches. The roofs stay on the background."
      ]
    }
  },
  {
    ...pool,
    spawns: [
      {id: "west", x: 300, y: 2080, rotation: 90},
      {id: "east", x: 4500, y: 2520, rotation: 270}
    ],
    summary: "A procurement team wants telemetry from two prototypes. Take a jump on the live range or thread the empty fleet bays for a higher bid.",
    scenario: {
      brief: "Center two identical armed cars in the white brackets at 40 mph. West runs east and East runs west. Only the red rectangle between the ramp lips is a firing zone. Drivers and gunners may fire only with their own car center inside it, including in flight.",
      objectives: [
        "Bank two points by reaching the far white finish stripe in your starting direction. West finishes at x 4400 and East at x 400, between y 1800 and 2800. Add one for landing a jump from your near ramp or two for crossing the gold stripe at x 2400 between y 1000 and 1400 in the parking yard in your starting direction before finishing. Take only the higher bonus. A car that never finishes scores zero.",
        "The GM judges stripes by counter center, records the finish phase and retires finishers after phase damage. Leaving the board early retires a car without a finish. End after turn 16 or when both cars are finished, retired or disabled. Highest score wins. Break ties by earlier finish, then draw."
      ],
      tacticalNotes: [
        "For the yard bonus, turn north before your ramp, pass south of the warehouses and swing back beyond the second rail. Low striped rails leave sight open. Heavy warehouse roofs block fire. Parking lines are paint only.",
        "Cyan arrows climb the 20-degree ramps. With the center still on the bright lip the GM records takeoff, then resolves a level landing. Crossing alone does not launch a car. The GM enforces the firing zone and scores by hand, corrects collision positions if needed and adjusts native Walls for breaches over the static art."
      ]
    }
  }
];
