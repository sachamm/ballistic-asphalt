// SPDX-License-Identifier: GPL-3.0-only
// Pixel coordinates from the upper left. Use the neutral road default so neither
// hulls nor skirts inherit wheeled vehicles' off-road or straddling modifiers.
function wetland(key, name, width, height) {
  return {
    key, name, width, height, category: "offroad", ruleset: "classic-2014",
    requiredPublications: ["compendium-2e-1990"],
    background: `systems/ballistic-asphalt/assets/samples/classic/maps/${key}.jpg`,
    grid: {type: 1, size: 100, distance: 15, units: "ft"}, padding: 0, unmarkedGround: "road"
  };
}

function region(name, points, terrain, color) {
  return {
    name, color, shapes: [{type: "polygon", points: points.flat()}],
    flags: {"ballistic-asphalt": {terrain}}
  };
}

function walls(points) {
  return points.slice(1).map((end, i) => ({
    c: [...points[i], ...end], dir: 0, door: 0, ds: 0, move: 20, sight: 20, light: 20, sound: 20
  }));
}

const northBank = [
  [0, 780], [630, 780], [1080, 330], [3620, 330], [4070, 780], [4800, 780]
];
const northPlant = [
  [1550, 1080], [1760, 870], [3040, 870], [3250, 1080], [3250, 1160],
  [3055, 1355], [1745, 1355], [1550, 1160]
];
const reflect = points => points.map(([x, y]) => [x, 2800 - y]);
const close = points => [...points, points[0]];
const deep = (name, points) => region(name, points, {kind: "water", depthFeet: 15}, "#167e96");

// Partition the water at the ends of the two turbines. No water under a
// powerhouse and no competing depths under the sandbar.
const channel = [...northBank.slice(2, 4), ...northPlant.slice(0, 4).toReversed()];
const intake = [
  ...northBank.slice(0, 3), northPlant[0], ...northPlant.slice(6).toReversed(),
  ...reflect([northPlant[6], northPlant[7], northPlant[0], ...northBank.slice(0, 3).toReversed()])
];
const outlet = [
  ...northBank.slice(3), ...reflect(northBank.slice(3).toReversed()),
  ...reflect(northPlant.slice(3, 6)), ...northPlant.slice(3, 6).toReversed()
];
const tide = {
  ...wetland("cm-off-tide", "Tideglass Narrows", 4800, 2800),
  summary: "Two inspection launches race the restart horn at a tidal power station. The shortest passage has silted up to the depth of a speedboat hull.",
  spawns: [
    {id: "north", x: 300, y: 1250, rotation: 90},
    {id: "south", x: 300, y: 1550, rotation: 90}
  ],
  regions: [
    deep("Intake", intake), deep("North bypass", channel), deep("South bypass", reflect(channel)),
    deep("Outlet", outlet),
    region("Soft sill", [northPlant[6], northPlant[5], ...reflect([northPlant[5], northPlant[6]])],
      {kind: "water", depthFeet: 3.75}, "#c3b575")
  ],
  walls: [
    ...walls(northBank), ...walls(reflect(northBank)),
    ...walls(close(northPlant)), ...walls(close(reflect(northPlant)))
  ],
  scenario: {
    brief: "The 2034 inspection contract pays for the first complete survey of the outlet. The rotors are locked for sixteen seconds. Two crews have heard the same rumor about a cut between the powerhouses. Only one launch fits across it.",
    objectives: [
      "Enable Compendium 2e (1990). Use two Sounding Plover speedboats with equally skilled Boat Pilots, no passengers and no weapons. Start east at 40 mph in calm water with no current or optional wake hazards. Centers in pixels from the upper left are (300, 1250) and (300, 1550).",
      "Pass between the banks by any channel. To log the survey, cross the double white beam eastbound with the counter center at x 4400, y 1000 to 1800 inclusive. A missed beam can be tried again. Finish the phase and resolve damage. Only an upright boat with a conscious pilot and working propulsion qualifies.",
      "The first qualifying phase wins. If both qualify together, prefer the center farther east at phase end, then more underbody armor, then draw. Hold boats at the map edge until phase end, then retire any that reached it without qualifying. Retire sunk or permanently disabled boats. A lone survivor still needs the beam. End without a winner if neither qualifies by turn 16 or both retire."
    ],
    tacticalNotes: [
      "Compendium pp. 23 to 26. The blue channels are 15 ft deep (1 inch in boat controls). The pale sill between the amber marks is 3.75 ft deep (0.25 inch), exactly the launches' draft. Each turn a hull overlaps the sill, the GM checks soft bottom at 0.25 inch and applies the reported D2 scrape hazard once, without impact damage. Check the swept hull even on a fast pass.",
      "Drift in early to take the sill or bend out for clear water. The high sea walls and both powerhouses block travel and sight. Hitting a wall or the other launch is a D4 hazard. Lights, foam and the beam present no obstacle.",
      "The GM tracks crossings and helm orders, corrects speedboat previews to pivot at the stern before advancing on bends, and resolves contact, control, Crash Table 5 and scoring. Allow only bends, drifts and legal pivots as maneuvers. Allow 5 mph of natural slowing per turn plus up to half the boat's acceleration with reverse thrust. Track any anchor separately.",
      "Practice at 40 mph from North. Go one inch straight, bend left 30 degrees, go eleven straight, bend right 30, go seventeen straight, bend right 30, go eleven straight and bend left 30. Hold east to the beam. Mirror from South. For the shortcut instead, go two inches straight, drift a quarter inch toward the center on each of the next six moves, then run straight."
    ]
  }
};

const corner = [[0, 1240], [480, 1240], [1160, 560], [1160, 0]];
const filter = [[1120, 1510], [1260, 1370], [1400, 1510], [1400, 2090], [1260, 2230], [1120, 2090]];
const across = points => points.map(([x, y]) => [3600 - x, y]);
const below = points => points.map(([x, y]) => [x, 3600 - y]);

function plate(name, x, y) {
  const rim = [[-110, -190], [110, -190], [190, -110], [190, 110],
    [110, 190], [-110, 190], [-190, 110], [-190, -110]];
  return region(name, rim.map(([u, v]) => [x + u, y + v]), {kind: "paved"}, "#e7ac48");
}

const reed = {
  ...wetland("cm-off-reed", "Reedlight Census", 3600, 3600),
  summary: "Race a rival survey pilot across a drained reed farm. Swing the bow light onto five optical plates while the skirt carries you sideways past the filters.",
  spawns: [
    {id: "north", x: 1800, y: 250, rotation: 180},
    {id: "south", x: 1800, y: 3350, rotation: 0}
  ],
  regions: [
    plate("North", 1800, 850), plate("South", 1800, 2750),
    plate("West", 750, 1800), plate("East", 2850, 1800), plate("Hub", 1800, 1800)
  ],
  walls: [
    ...[corner, across(corner), below(corner), below(across(corner))].flatMap(walls),
    ...walls(close(filter)), ...walls(close(across(filter)))
  ],
  scenario: {
    brief: "The 2034 reed harvest is down by half. Two growers dispute the weigh tickets. Each buried scale has one flash left in its backup cell. The first crew to line up a bow lamp takes the only copy of that reading.",
    objectives: [
      "Enable Compendium 2e (1990). Use two Fen Skim hovercraft with equally skilled Hover Pilots and no passengers. Begin at 30 mph with facing and travel aligned. In pixels from the upper left, start at (1800, 250) heading south and (1800, 3350) heading north. Bow lamps serve only as readers. No attacks.",
      "At each phase end after damage, take one point for an unread octagon if your center is on or inside its white rim at 10 to 30 mph and your bow is within 15 degrees of a painted arrow. You need a working lamp, pilot, lift and propulsion. North points south, South points north, West points east and East points west. The hub accepts east or west. Mark each scanned plate spent. Two valid scans of the same plate in one phase give each pilot half a point.",
      "Retire a craft if it reaches the map edge or permanently loses the ability to scan. Keep its points. End when all five plates are spent, both craft retire, one pilot exceeds 2.5 points or turn 16 ends. Higher total wins. Break ties by more solo scans, then earlier first solo scan by turn and phase, otherwise draw."
    ],
    tacticalNotes: [
      "Compendium pp. 19 to 23. Track the vector arrow separately from facing. You can run straight down the middle and rotate the bow for the hub, or angle past a filter and claim a flank out of sight. A rotation of up to 90 degrees costs D2 on these craft. Use no other maneuver that phase and move the arrow straight for the inch.",
      "The GM tracks thrust, collisions, Crash Table 6 and scans. Check facing and arrow contact after each move. Allow only bends and drifts with the arrow. Keeping the bow flush through a bend requires a flush start and adds D1. Use thrust to hold speed or lose 5 mph per turn when coasting. Correct previews and speed manually as needed.",
      "Practice at 30 mph. Take your near plate in five straight inches. For a flank, make two flush 30-degree bends toward that side, run ten inches straight, then undo the bends with two opposite flush 30s. Rotate 90 degrees toward the hub while moving the next inch. Keep your vector for the scan.",
      "The bed is dry and level. Use neutral handling across cut reeds and flush paved plates alike. The high concrete walls around the flooded reed beds and both filters block movement and sight. The wet ground behind them is out of play. Stubble, service tracks and shadows are scenery."
    ]
  }
};

export const WETLANDS = [tide, reed];
