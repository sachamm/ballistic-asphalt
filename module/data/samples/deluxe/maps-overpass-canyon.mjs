// SPDX-License-Identifier: GPL-3.0-only
// All outlines and counter centers are in background pixels, with north at the top.
function road(key, name, width, height) {
  return {
    key, name, width, height, category: "road", ruleset: "deluxe-1985",
    background: `systems/ballistic-asphalt/assets/samples/deluxe/maps/${key}.jpg`,
    grid: { type: 1, size: 100, distance: 15, units: "ft" },
    padding: 0, unmarkedGround: "offroad"
  };
}

function region(name, points, kind, options = {}) {
  return {
    name, shapes: [{ type: "polygon", points: points.flat() }],
    flags: { "ballistic-asphalt": { terrain: { kind, ...options } } }
  };
}

function boundary(points, dir = 0, inches = 0) {
  return points.slice(1).map((end, i) => {
    const c = [...points[i], ...end];
    return inches
      ? { c, dir, door: 0, ds: 0, move: 0, sight: 0, light: 0, sound: 0, flags: { "ballistic-asphalt": { edge: inches } } }
      : { c, dir, door: 0, ds: 0, move: 20, sight: 20, light: 20, sound: 20 };
  });
}

function box(x0, y0, x1, y1) {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

// The ramp supports are permanent. The three separate median sections use
// breachable terrain alone so no invisible Wall survives a breach.
const northPier = [[2620, 550], [2700, 650], [3120, 650], [3200, 550]];
const southPier = [[3200, 1650], [3280, 1550], [3700, 1550], [3780, 1650]];
function median(name, start, end, heightFeet) {
  return region(name, box(start, 1060, end, 1140), "fixedObstacle", { wall: "heavy", dp: 80, heightFeet });
}

const overpass = {
  ...road("m-road-overpass-ambush", "Interstate Overpass Ambush", 6400, 2200),
  summary: "Six lanes hang over the tidal freight basin. Two service cuts in the blast wall give a fast car just enough room to turn a convoy run into an ambush.",
  spawns: [
    { id: "east-mail", x: 500, y: 1340, rotation: 90 },
    { id: "east-wing", x: 800, y: 1210, rotation: 90 },
    { id: "west-mail", x: 5900, y: 860, rotation: 270 },
    { id: "west-wing", x: 5600, y: 990, rotation: 270 }
  ],
  regions: [
    region("Express lanes and service cuts", box(0, 660, 6400, 1540), "paved"),
    region("North breakdown strip", [[0, 550], ...northPier, [6400, 550], [6400, 660], [0, 660]], "shoulder"),
    region("South breakdown strip", [[0, 1650], ...southPier, [6400, 1650], [6400, 1540], [0, 1540]], "shoulder"),
    median("West blast wall", 0, 1170, 10),
    median("Flyover spine", 2400, 4000, 24),
    median("East blast wall", 5230, 6400, 10)
  ],
  walls: [
    ...boundary(northPier), ...boundary(southPier),
    ...boundary([[0, 550], northPier[0]], 2, 2),
    ...boundary([northPier.at(-1), [6400, 550]], 2, 2),
    ...boundary([[0, 1650], southPier[0]], 1, 2),
    ...boundary([southPier.at(-1), [6400, 1650]], 1, 2)
  ],
  scenario: {
    brief: "The lockmaster sold tonight’s only freight slot twice. Two dispatchers have sent the original paper receipts to opposite ends of the port. The first receipt through a scanner gets its ship out before the tide turns.",
    objectives: [
      "Give each team a matching pair of armed cars. Measure centers in pixels from the upper left. Face east-mail (500, 1340) and east-wing (800, 1210) east. Face west-mail (5900, 860) and west-wing (5600, 990) west. Start together at 50 mph. Only the mail cars carry receipts.",
      "Scan as soon as the mail car center reaches or passes the far white bars on the deck in the delivery direction (eastbound x 6100, westbound x 300). Score at phase end if the car is upright, on the deck and still able to drive.",
      "First scan wins. For same-phase scans, compare remaining total exterior armor on the mail cars, then the wings. A wing retires safely when its front reaches either highway end. Record its exterior armor at exit for ties. It cannot return or fire. A car lost overboard counts as zero. If neither scans in 16 turns, the eligible mail car closest to its scanner wins. Equal results or two lost deliveries are a draw."
    ],
    tacticalNotes: [
      "Cross early with the wing to set a head-on trap, or stay behind the high median until the second opening and force a late swerve. The outer lane passes both supports, but the shoulder pinches almost shut there.",
      "Play only the lower highway. The cutaway ramp and its shadow give no overhead route or cover. The concrete abutments are solid. Use the heavy obstacle Regions for the median and mark any breaches over the printed art.",
      "The exposed deck lips drop 30 ft. The GM resolves landings, retires fallen cars, tracks scans and time, and handles any remaining mail car movement beyond a scanner. Paint, lights and surface stains are visual cues only."
    ]
  }
};

// Follow the road from the upper west entrance. Positive offsets are on
// the driver's right (the exposed side) throughout both changes of heading.
function hairpin(cx, cy, sign, offset) {
  const radius = 600 - sign * offset;
  return Array.from({ length: 25 }, (_, i) => {
    const angle = i * Math.PI / 24;
    return [Math.round(cx + sign * radius * Math.sin(angle)), Math.round(cy - radius * Math.cos(angle))];
  });
}

function passLine(offset) {
  return [
    [0, 500 + offset],
    ...hairpin(3600, 1100, 1, offset),
    ...hairpin(1000, 2300, -1, offset),
    [4600, 2900 + offset]
  ];
}

const rim = passLine(220);
const cut = passLine(-220);
// Two excavated pullouts on the rock side leave room to give way.
cut.splice(26, 0, [2860, 1920], [2650, 2050], [2100, 2050], [1890, 1920]);
cut.splice(1, 0, [950, 280], [1160, 150], [1710, 150], [1920, 280]);
const left = passLine(-170);
const right = passLine(170);
const canyon = {
  ...road("m-road-canyon-switchback", "Canyon Switchback Pass", 4600, 3400),
  summary: "The old survey road doubles back twice around a sandstone fin. There are two places to let a faster car through and forty-five feet of air for anyone who strays over the striped rim.",
  spawns: [
    { id: "relay", x: 1000, y: 585, rotation: 90 },
    { id: "chaser", x: 300, y: 585, rotation: 90 }
  ],
  regions: [
    region("Survey road", [...left, ...right.toReversed()], "paved"),
    region("Rock-cut pullouts", [...cut, ...left.toReversed()], "gravel"),
    region("Loose rim", [...right, ...rim.toReversed()], "gravel")
  ],
  walls: [...boundary(cut), ...boundary(rim, 1, 3)],
  scenario: {
    brief: "A survey crew found the fracture that will take out the district’s new dam. The only copy of the scan is in a relay car. Its pursuer has until the south transmitter to keep that evidence off the air.",
    objectives: [
      "Play two heats with identical armed cars. Start relay and chaser on the upper straight facing east at 40 mph. Put the relay center at (1000, 585) and the chaser at (300, 585), in pixels from the upper left. Swap roles and restore both cars and the road for the second heat.",
      "The relay must round the east bend, then the west bend, then cross the double white bars on the bottom straight (center past x 4300 eastbound). It must still be upright, on the road or verge and able to drive at phase end. Stop after 40 turns or a successful transmission.",
      "A transmission beats a failed run. If both succeed, the faster delivery wins, measured by turn and phase. If both fail, compare the furthest point reached along the route before leaving play. Break ties by remaining exterior armor on the relay, then call a draw."
    ],
    tacticalNotes: [
      "Brake before the first right turn. The inside line runs tight against the drop. The second bend wraps left around solid rock and hides the exit. A chaser can trade the inside line for a longer shot down the middle straight.",
      "The pale bays and verges are loose gravel. Keep a wheel’s margin inside the striped lip. The rock cut blocks movement and sight. A drop off the rim is 45 ft and ends that car’s run. A lost chaser leaves the relay free to finish.",
      "The GM tracks checkpoints, transmission time, distance and fall landings. Play only the road shelf. No shortcuts between tiers, automatic grade changes or effects from old skid marks, lights and survey equipment."
    ]
  }
};

export const OVERPASS_CANYON = [overpass, canyon];
