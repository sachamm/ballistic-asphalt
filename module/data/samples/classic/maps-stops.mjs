// SPDX-License-Identifier: GPL-3.0-only
// Scene pixels from the upper left. Scores and firing schedules are local contest rules.
function stop(key, name, width, height) {
  return {
    key, name, category: "stop", ruleset: "classic-2014", requiredPublications: ["truck-stop-1983"],
    background: `systems/ballistic-asphalt/assets/samples/classic/maps/${key}.jpg`,
    width, height, padding: 0, grid: {type: 1, size: 100, distance: 15, units: "ft"},
    unmarkedGround: "road", walls: [], regions: []
  };
}

function wall(map, start, end) {
  map.walls.push({c: [...start, ...end], dir: 0, door: 0, ds: 0, move: 20, sight: 20, light: 20, sound: 20});
}

// Classic pp. 22, 36. Rectangular buildings breach by wall. Equipment pads use a single DP pool.
function solid(map, name, x, y, width, height, dp, heightFeet, cut = 0) {
  const u = x + width, v = y + height;
  const points = cut ? [[x + cut, y], [u - cut, y], [u, y + cut], [u, v - cut],
    [u - cut, v], [x + cut, v], [x, v - cut], [x, y + cut]] : [[x, y], [u, y], [u, v], [x, v]];
  const terrain = {kind: "fixedObstacle", dp, heightFeet};
  if (!cut) Object.assign(terrain, {wall: "heavy", collapseAt: dp});
  map.regions.push({
    name, color: cut ? "#e18639" : "#498e9d", elevation: {bottom: 0, top: heightFeet},
    shapes: [cut ? {type: "polygon", points: points.flat(), hole: false}
      : {type: "rectangle", x, y, width, height, rotation: 0, hole: false}],
    flags: {"ballistic-asphalt": {terrain}}
  });
  points.forEach((point, i) => wall(map, point, points[(i + 1) % points.length]));
}

const ember = stop("cm-stop-emberline", "Emberline Truck Exchange", 5000, 3000);
for (const y of [180, 2820]) wall(ember, [0, y], [5000, y]);
solid(ember, "West sleeper lodge", 600, 240, 1000, 320, 10, 18);
solid(ember, "East truck workshop", 3400, 240, 1000, 320, 10, 24);
solid(ember, "West truck workshop", 600, 2440, 1000, 320, 10, 24);
solid(ember, "East sleeper lodge", 3400, 2440, 1000, 320, 10, 18);
solid(ember, "Emberline fixed artillery", 2300, 200, 400, 400, 50, 14, 105);
solid(ember, "Heat storage", 2300, 2400, 400, 400, 50, 14, 105);
for (const [side, x] of [["West", 1700], ["East", 2800]]) {
  solid(ember, side + " north charging island", x, 1020, 500, 160, 30, 10, 40);
  solid(ember, side + " south charging island", x, 1820, 500, 160, 30, 10, 40);
}

const rime = stop("cm-stop-rimehook", "Rimehook Overnight", 3600, 4200);
for (const x of [380, 3220]) wall(rime, [x, 0], [x, 4200]);
for (const [side, x] of [["West", 460], ["East", 2840]]) {
  solid(rime, side + " north cold store", x, 500, 300, 900, 12, 24);
  solid(rime, side + " south bunkhouse", x, 2800, 300, 900, 12, 20);
}
for (const [side, x] of [["West", 1160], ["East", 2160]]) {
  solid(rime, side + " north battery rack", x, 900, 280, 740, 35, 12, 65);
  solid(rime, side + " south battery rack", x, 2560, 280, 740, 35, 12, 65);
}
solid(rime, "Shore transformer", 400, 1940, 320, 320, 50, 14, 90);
solid(rime, "Rimehook fixed artillery", 2880, 1940, 320, 320, 50, 14, 90);

// Truck Stop (1983), PDF 12, section 10. Use Classic p. 27 ground and stationary
// modifiers for these test shots. The action label comes from the command Actor.
function battery(id, turns, origin, target, distance) {
  return [
    `The fixed artillery runs a scheduled proof test. In phase 5 of ${turns}, after movement and before advancing, fire from ${origin} at the red ground cross at ${target}. Cancel if the gun pad is gone. A range spotter watches the mark. Set spotted to false if the view is obscured. No other battery shots are allowed.`,
    "GM script macro for an active encounter. Select either participating vehicle as the command Actor. Ignore its name in the report. The target is always the pavement, even with a car over it. Wait for the report before advancing.",
    `await (canvas.tokens.controlled.length ? game.ballisticAsphalt.requestAction('fireArtillery', canvas.tokens.controlled[0].actor.uuid, {batteryId: '${id}', targetKey: '${id}-cross', targetSpeed: 0, spotted: true, rangeMiles: ${distance} * 15 / 5280, modifier: 6}) : ui.notifications.warn('Select a participating vehicle first.'));`,
    "These trials use Classic p. 27 with Truck Stop section 10. Start at 13 and apply +4 for ground and +1 each for stationary gun and mark. Ignore range modifiers. The first shot needs 7 on 2d6 under clear conditions. The service tracks the ten-turn reload and +1 for each prior consecutive spotted shot at the same mark. It rolls damage without applying it.",
    "If the gun does not fire, skip the blast and its scenario effect. The GM places the impact, using Classic pp. 34–35 scatter on a miss (25 pixels per quarter inch). The 8d6 direct hit is against pavement, even under a car. Resolve the 3d6 burst within 300 pixels of the actual impact under Classic p. 28. Vehicles, tires and walls take no damage from this burst. Resolve eligible damage with other phase-end hits before scoring.",
    "The GM records scores and places counters at contact. Cut native Walls at breaches, remove them around destroyed pads or collapsed buildings and mark changes over the static art. The gun pad has 50 DP. Power symbols, painted bays, tire marks and shadows have no terrain effects."
  ];
}

const retire = "After damage each phase retire cars unable to drive or touching a map edge. A sole survivor wins before scoring.";
export const STOPS = [
  {
    ...ember,
    summary: "The last eastbound freight slot goes to the first crew through inspection. The middle scanner comes online just as the range crew fires its noon round.",
    spawns: [
      {id: "north", x: 350, y: 1400, rotation: 90},
      {id: "south", x: 350, y: 1600, rotation: 90}
    ],
    scenario: {
      brief: "Emberline, 2034. Enable Truck Stop (1983). Start two identical armed cars with matched crews eastbound at 30 mph in the white brackets. Both may fire immediately. Use counter centers and pixel coordinates from the upper left.",
      objectives: [
        "The GM stamps each car on its first eastbound crossing of x 2500 inside any yellow scanner line. The three spans are y 640–960, 1340–1660 and 2040–2360, inclusive. The outer scanners start live. The middle scanner opens on turn 7, phase 5. Retry an early or missed scan by crossing again.",
        "Scenario rule. The blast interrupts inspection telemetry. After movement on turn 7, phase 5, check each car center against the actual impact. Within 300 pixels inclusive, even behind cover, the scanner rejects that car from this phase through the end of turn 8. Keep any earlier stamp. Check this before awarding a new stamp.",
        "With a stamp, cross the double white finish eastbound at x 4650, y 1200–1800 inclusive. First across wins after phase damage. Crossings in the same phase tie.",
        retire + " For a tied finish, both retired or time up after turn 20, a stamp beats none. Then compare remaining front armor, then draw."
      ],
      tacticalNotes: [
        "At a steady 30 mph you reach the dashed red circle just before the gun fires. Bend early for either outer scanner. The four charging islands (30 DP each) screen the detour. Cut back after the second island. The north and south retaining walls bound the paved yard. Heat storage has 50 DP. Each lodge and workshop has 10 DP walls.",
        ...battery("emberline", "turn 7", "(2500, 400)", "(2500, 1500)", 11)
      ]
    }
  },
  {
    ...rime,
    summary: "The ice fleet needs a new night crew. Light up the truck stop’s shore-power sockets while the quay gun tests its aim.",
    spawns: [
      {id: "north", x: 1800, y: 400, rotation: 180},
      {id: "south", x: 1800, y: 3800, rotation: 0}
    ],
    scenario: {
      brief: "Rimehook, 2034. Enable Truck Stop (1983). Place two matching armed cars with equal crews in the white brackets at 30 mph. North faces south and South faces north. Fire is live from the start. The quay is heated pavement between two solid seawalls.",
      objectives: [
        "At turn end score a socket if your car center is in its white ring and the other center is outside that ring. Include the rim. Each radius is 170 pixels. From the upper left the outer sockets at (950, 2100) and (2650, 2100) pay one point each. The middle at (1800, 2100) pays two.",
        "You must score a different socket before scoring the same one again. Leaving it empty or sharing it does not reset this restriction. Both cars may score in the same turn.",
        "Scenario rule. The blast interrupts shore power. On each firing turn a car whose center is within 300 pixels of the actual impact, rim included, cannot score that turn, even behind cover. It still contests its socket. Keep its points and last scored socket.",
        retire + " If both retire in the same phase, end play immediately without further scoring and use the comparison below. Otherwise score together and finish when either reaches six or turn 18 ends. Compare points, then the number of distinct sockets each crew scored, then draw."
      ],
      tacticalNotes: [
        "Aim for the middle for two points, or turn early into an outer lane behind the 35 DP battery racks to avoid the first shot. Cut across the center between the racks to change sockets. The dashed red circle shows the burst on a direct hit. The west transformer has 50 DP and the cold stores and bunkhouses have 12 DP walls. Water beyond the seawalls is out of play.",
        ...battery("rimehook", "turns 6 and 16", "(3040, 2100)", "(1800, 2100)", 12.4)
      ]
    }
  }
];
