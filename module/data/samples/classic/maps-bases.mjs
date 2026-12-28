// SPDX-License-Identifier: GPL-3.0-only
// Scene pixels from the upper left. Walls follow solid footprints only.
function base(key, name, width, height, unmarkedGround) {
  return {
    key, name, category: "military", ruleset: "classic-2014", requiredPublications: ["road-atlases"],
    background: `systems/ballistic-asphalt/assets/samples/classic/maps/${key}.jpg`,
    width, height, padding: 0, grid: {type: 1, size: 100, distance: 15, units: "ft"},
    unmarkedGround, regions: [], walls: []
  };
}

function region(map, name, points, terrain, color) {
  map.regions.push({
    name, color, shapes: [{type: "polygon", points: points.flat(), hole: false}],
    flags: {"ballistic-asphalt": {terrain}}
  });
}

function solid(map, name, points, dp, heightFeet) {
  region(map, name, points, {kind: "fixedObstacle", dp, heightFeet}, "#96a9b5");
  points.forEach((point, i) => map.walls.push({
    c: [...point, ...points[(i + 1) % points.length]], dir: 0, door: 0, ds: 0,
    move: 20, sight: 20, light: 20, sound: 20
  }));
}

function ring(x, y, radius, sides) {
  return Array.from({length: sides}, (_, i) => {
    const angle = 2 * Math.PI * i / sides;
    return [x + Math.round(radius * Math.cos(angle)), y + Math.round(radius * Math.sin(angle))];
  });
}

const vault = base("cm-mil-cinder-vault", "Cinder Vault", 4600, 3000, "road");
const pines = base("cm-mil-pineglass", "Pineglass Station", 3600, 3600, "offroad");

function reflect(map, corner, points) {
  return points.map(([x, y]) => [corner.includes("E") ? map.width - x : x, corner.includes("S") ? map.height - y : y]);
}

// Road Atlas 4 p. 50. Leave the full rims open to overlap checks.
for (const [name, x] of [["West", 1550], ["East", 3050]]) {
  region(vault, name + " launch shaft", ring(x, 1500, 320, 24), {kind: "pit"}, "#f56639");
}
for (const corner of ["NW", "NE", "SW", "SE"]) {
  solid(vault, corner + " power plant", reflect(vault, corner, [
    [530, 180], [1230, 180], [1340, 290], [1340, 550], [1180, 710], [530, 710], [430, 610], [430, 280]
  ]), 90, 24);
  region(pines, corner + " pine stand", reflect(pines, corner, [
    [0, 0], [1320, 0], [1200, 240], [1250, 440], [1100, 610], [880, 680], [810, 880],
    [950, 1050], [890, 1220], [640, 1190], [430, 1380], [230, 1310], [0, 1450]
  ]), {kind: "woods"}, "#397859");
}
for (const side of ["N", "S"]) {
  solid(vault, side + " command post", reflect(vault, side, [
    [1920, 120], [2680, 120], [2680, 450], [2530, 600], [2070, 600], [1920, 450]
  ]), 120, 30);
  region(pines, side + " windbreak", reflect(pines, side, [
    [1540, 1020], [1670, 930], [1800, 990], [1930, 930], [2060, 1020], [2120, 1220],
    [2010, 1320], [1800, 1260], [1590, 1320], [1480, 1220]
  ]), {kind: "woods"}, "#397859");
}
solid(pines, "Listening array", ring(1800, 1800, 355, 12), 100, 60);
for (const [side, x] of [["West", 300], ["East", 3300]]) {
  solid(pines, side + " repeater", ring(x, 1800, 185, 8), 50, 20);
}

const contact = "The GM positions counters at contact. If a fixed obstacle loses its terrain tag, remove its native Walls and mark the opening over the artwork.";
const retirement = "After damage each phase, retire any car whose center left the map, whose driver is incapacitated or whose damage prevents powered travel.";

export const BASES = [
  {
    ...vault,
    summary: "The silo crew pulled both launch tubes for inspection. Each security team has a recall order signed by the other.",
    spawns: [
      {id: "west", x: 400, y: 1500, rotation: 90},
      {id: "east", x: 4200, y: 1500, rotation: 270}
    ],
    scenario: {
      brief: "Cinder Vault, 2034. Carry the recall code to the other team's terminal before they lock you out. Enable Road Atlases. Use matched armed cars and equally skilled drivers. Start at 40 mph in the white brackets, West facing east and East facing west. Fire is live immediately.",
      objectives: [
        "Arm your code by crossing the cyan stripe toward the rival terminal. The GM records the first crossing by your center at x 2300, y 1100 to 1900 inclusive. Measure pixels from the upper left. Either side of either shaft is legal.",
        "After arming, finish a turn upright at 0 mph with your whole counter inside the opposite amber rectangle. West needs x 3800 to 4400, East needs x 200 to 800. Both span y 1250 to 1750. Borders count. A rival in the rectangle cannot jam the code.",
        retirement + " Also retire cars that fall into a shaft. A sole survivor wins before checking terminals. Otherwise the first valid stop wins. For simultaneous stops, both cars out or no winner after turn 16, compare armed codes, then remaining front armor, then call a draw."
      ],
      tacticalNotes: [
        "Cross diagonally to break a pursuit, or clip the end of the stripe to stay on the same side of both shafts. You can fire across the openings. Start braking before the terminal. The entire apron is paved, including the striped collars.",
        "The red inner rims mark open pits (Road Atlas 4, p. 50). Positive overlap up to half the counter triggers the engine's D1 control check. Failure drops the car. More than half in means an automatic fall. The GM resolves the drop and tracks codes and stops.",
        "The four power plants (90 DP) and two command posts (120 DP) block movement and sight. Lights and painted lines add no effects. " + contact
      ]
    }
  },
  {
    ...pines,
    summary: "An army listening post is broadcasting the names of its own scouts. Steal two seconds on a buried cable before the watch car can drown out your signal.",
    spawns: [
      {id: "tap", x: 1800, y: 400, rotation: 180},
      {id: "watch", x: 1800, y: 3200, rotation: 0}
    ],
    scenario: {
      brief: "Pineglass Station, 2034. Enable Road Atlases. Use matching armed cars with off-road suspension and off-road tires, and equally skilled drivers. Set both to off-road surface before the encounter. Tap starts facing south, Watch north, both at 20 mph on the white brackets. Fire is live from the start. Play twice with roles reversed and reset the cars, crews and scene.",
      objectives: [
        "At each turn end, Tap logs one second if upright with its center in either amber circle and Watch's center outside that circle. The GM checks centers against a 260-pixel radius around (900, 1800) or (2700, 1800) from the upper left. Include the line. Moving and stopped cars qualify.",
        "Tap needs two consecutive seconds on the same cable. A missed turn erases progress. Switching sides starts a new count at one. Watch can jam by entering the same circle, or round the dish to cover the other cable.",
        retirement + " Check retirements before scoring. Tap fails if retired, even if Watch also retires. A retired Watch cannot jam. End on success, failure or after scoring turn 16.",
        "A successful tap beats a failure. For two successes, the earlier finish turn wins. For two failures, count all seconds logged, even in broken streaks. Higher total wins. Break ties by remaining exterior armor on Tap, then draw."
      ],
      tacticalNotes: [
        "All ground is off-road. Follow the vehicle tracks between the stands to keep speed, or cut through the dark green windbreak to delay revealing your choice of cable. The six outlined stands are dense wet woods (Road Atlas 3, p. 46). Slow to 20 mph or less before any part of the car enters.",
        "For direct fire the engine counts -1 at each forest edge and restarts range there, counting -1 per full inch inside. Individual trees, shadows, tracks, flush grates and cable markings add no effects. The dish (100 DP) and both repeaters (50 DP each) block sight and travel.",
        "The GM keeps each run's clock, current streak and total seconds. " + contact
      ]
    }
  }
];
