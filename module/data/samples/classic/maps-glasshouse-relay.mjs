// SPDX-License-Identifier: GPL-3.0-only
// Coordinates are scene pixels from the upper left, including counter centers.
function arena(key, name, width, height, unmarkedGround) {
  return {
    key, name, width, height, category: "arena", ruleset: "classic-2014",
    requiredPublications: ["road-atlases"],
    background: `systems/ballistic-asphalt/assets/samples/classic/maps/${key}.jpg`,
    grid: {type: 1, size: 100, distance: 15, units: "ft"}, padding: 0,
    unmarkedGround, regions: [], walls: []
  };
}

function region(map, name, points, terrain, color) {
  map.regions.push({
    name, color, shapes: [{type: "polygon", points: points.flat(), hole: false}],
    elevation: {bottom: 0, top: terrain.heightFeet ?? null},
    flags: {"ballistic-asphalt": {terrain}}
  });
}

function wall(map, a, b) {
  map.walls.push({c: [...a, ...b], dir: 0, door: 0, ds: 0, move: 20, sight: 20, light: 20, sound: 20});
}

function island(map, name, points, dp, heightFeet) {
  region(map, name, points, {kind: "fixedObstacle", dp, heightFeet}, "#dd7e44");
  points.forEach((point, i) => wall(map, point, points[(i + 1) % points.length]));
}

const glasshouse = arena("cm-arena-glasshouse", "Glasshouse", 4000, 2800, "road");
const inside = [[780, 300], [3220, 300], [3700, 780], [3700, 2020],
  [3220, 2500], [780, 2500], [300, 2020], [300, 780]];
const outside = [[755, 240], [3245, 240], [3760, 755], [3760, 2045],
  [3245, 2560], [755, 2560], [240, 2045], [240, 755]];
inside.forEach((a, i) => {
  const j = (i + 1) % inside.length;
  wall(glasshouse, a, inside[j]);
  region(glasshouse, `Gallery wall ${i + 1}`, [a, inside[j], outside[j], outside[i]],
    {kind: "fixedObstacle", wall: "heavy", dp: 80, heightFeet: 18}, "#748696");
});
region(glasshouse, "Suspended propagation trays", [[1600, 1100], [2400, 1100], [2400, 1700], [1600, 1700]],
  {kind: "ceiling", dp: 5}, "#37eadc");

const relay = arena("cm-arena-relay", "Relay", 4400, 3200, "offroad");
island(relay, "Broadcast tower", [[2070, 1280], [2330, 1280], [2520, 1470], [2520, 1730],
  [2330, 1920], [2070, 1920], [1880, 1730], [1880, 1470]], 120, 90);

// Reflections keep both choices of first turn equally open on either side.
for (const corner of ["NW", "NE", "SW", "SE"]) {
  const reflect = (map, points) => points.map(([x, y]) =>
    [corner.endsWith("W") ? x : map.width - x, corner.startsWith("N") ? y : map.height - y]);
  island(glasshouse, `${corner} grow tank`, reflect(glasshouse, [
    [880, 940], [1080, 740], [1510, 740], [1660, 890], [1510, 1040], [980, 1040]
  ]), 40, 12);
  island(relay, `${corner} receiver`, reflect(relay, [
    [550, 480], [810, 480], [940, 610], [940, 740], [810, 870], [550, 870], [420, 740], [420, 610]
  ]), 60, 24);
  region(relay, `${corner} mesquite`, reflect(relay, [
    [1240, 930], [1380, 850], [1500, 905], [1610, 870], [1690, 990], [1740, 1140],
    [1850, 1250], [1770, 1400], [1580, 1350], [1510, 1220], [1320, 1160]
  ]), {kind: "brush"}, "#97ad53");
}

const repairs = "The GM corrects collision positions if needed. When a fixed obstacle loses its terrain tag, remove its native Walls and mark the opening over the static art.";

export const GLASSHOUSE_RELAY = [
  {
    ...glasshouse,
    summary: "Four grow tanks shield the side aisles of a converted hothouse. The best camera angle pays by the second, right under six tons of hanging seedlings.",
    spawns: [
      {id: "west", x: 550, y: 1300, rotation: 90},
      {id: "east", x: 3450, y: 1500, rotation: 270}
    ],
    scenario: {
      brief: "The 2034 flower show needs a closing act. Enable Road Atlases. Set two matching cars with direct-fire weapons in the white brackets at 30 mph, West facing east and East facing west. Fire is live from the opening phase.",
      objectives: [
        "At the end of each turn, the GM awards one point if just one car has its center inside the cyan rectangle, border included. Both in or both out scores nothing. A stopped car can hold the floor.",
        "After damage each phase, eliminate cars unable to drive and any car whose center left the gallery enclosure. A sole survivor wins before scoring. If both are eliminated, skip scoring and compare points.",
        "First to three points wins. At the end of turn 12 compare points after scoring. Break any final tie by remaining top armor, then call a draw."
      ],
      tacticalNotes: [
        "The cyan outline marks the ceiling over road, from (1600, 1100) to (2400, 1700) in pixels. Flank through the north or south aisle to fire down the gap between the tanks. Foliage inside the tanks adds no separate terrain.",
        "After movement, select the firing car and use this Foundry script macro with an active GM. Replace WEAPON_ID with the installed direct-fire weapon ID. The driver fires at the center by default.",
        "const t = canvas.tokens.controlled[0]?.document; if (!t) { ui.notifications.warn('Select the firing vehicle first.'); return; } const api = game.ballisticAsphalt, s = api.encounter(); await api.requestAction('shootCeiling', t.actor.uuid, {tokenUuid: t.uuid, itemId: 'WEAPON_ID', phase: [s.id, s.turn, s.phase].join(':'), x: 20, y: 14});",
        "Change x and y to target a different tray. Aim in tabletop inches, for example (20, 14) for the middle. The 1-inch square gets +5 to hit. A single hit for at least 5 damage queues 1d6 damage to the top armor of each car overlapping that square. Driving through alone does nothing. The trays stay targetable.",
        "The tanks are 40 DP each. " + repairs + " Adjust the matching native Wall for any breach in the 80 DP gallery wall."
      ]
    }
  },
  {
    ...relay,
    summary: "A desert broadcaster has one sponsor slot left. Get your call sign on all four channels before the other crew can cut the feed.",
    spawns: [
      {id: "west", x: 900, y: 1600, rotation: 90},
      {id: "east", x: 3500, y: 1600, rotation: 270}
    ],
    scenario: {
      brief: "The 2034 dawn transmission starts at the gun. Enable Road Atlases and declare an arena fight. Use two matched armed off-road cars at 30 mph. Before starting the encounter, confirm both cars have off-road surface conditions for the initial wear checks. Start on the white brackets in the home rings, West facing east and East facing west. Both may fire immediately.",
      objectives: [
        "Choose either the north or south ring first. Then take the rival's home ring, the unused north or south ring and finally your own home ring. Each car chooses independently. Ignore out-of-order visits.",
        "The GM logs entries in travel order when a car center crosses into a white ring. Each radius is 220 pixels. Centers from the upper left are West (900, 1600), North (2200, 600), East (3500, 1600) and South (2200, 2600).",
        "After damage each phase, retire any car unable to drive or whose center left the map. A sole survivor wins before checking finishes. Otherwise the first to complete the circuit wins. Finishes in the same phase are simultaneous, regardless of movement order. For simultaneous finishes, both cars out or time up after turn 24, compare rings taken in order, then remaining front armor, then declare a draw."
      ],
      tacticalNotes: [
        "All ground is off-road, including the tire paths and rings. Cut through the four olive patches to screen a turn or stay wide to keep a shot open. Light brush adds no movement cost. Each full inch of it gives direct fire -1 to hit. Working radar or infrared cancels the penalty. Brush still blocks lasers.",
        "The tower base (120 DP) and the four receiver pads (60 DP each) block travel and sight. Shadows, pebbles and paint give no cover. " + repairs
      ]
    }
  }
];
