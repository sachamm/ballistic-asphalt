// SPDX-License-Identifier: GPL-3.0-only
// Scene pixels from the upper left. Classic p. 24 water under the entire
// basin, including under the anchored target. Compendium 2e pp. 23–24, 87.
const regions = [], walls = [];

function region(name, points, terrain, color) {
  regions.push({
    name, color, shapes: [{type: "polygon", points: points.flat(), hole: false}],
    elevation: {bottom: 0, top: terrain.heightFeet ?? null},
    flags: {"ballistic-asphalt": {terrain}}
  });
}

function wall(a, b, sight = 20) {
  walls.push({c: [...a, ...b], dir: 0, door: 0, ds: 0, move: 20, sight, light: sight, sound: sight});
}

function obstacle(name, points, dp, heightFeet) {
  region(name, points, {kind: "fixedObstacle", dp, heightFeet}, "#cd7736");
  points.forEach((a, i) => wall(a, points[(i + 1) % points.length]));
}

region("Tidal basin", [[1600, 0], [3600, 0], [3600, 3200], [1600, 3200]],
  {kind: "water", depthFeet: 15}, "#187a92");

obstacle("R17 target hulk", [
  [2010, 1460], [2160, 1420], [2810, 1420], [3000, 1470], [3210, 1590],
  [3210, 1610], [3000, 1730], [2810, 1780], [2160, 1780], [2010, 1740]
], 120, 36);

for (const side of ["West", "East"]) {
  const x = value => side === "West" ? value : 5200 - value;
  const mirror = points => points.map(([u, v]) => [x(u), v]);
  // The low quay edges block movement only. Two open, flush slips on each bank.
  for (const [start, end] of [[0, 700], [1300, 1900], [2500, 3200]]) {
    wall([x(1600), start], [x(1600), end], 0);
  }
  obstacle(`${side} range control`, mirror([
    [950, 1510], [1040, 1420], [1480, 1420], [1480, 1780], [1040, 1780], [950, 1690]
  ]), 80, 32);
  obstacle(`${side} drone hangar`, mirror([
    [160, 110], [1280, 110], [1400, 230], [1400, 480], [160, 480]
  ]), 60, 24);
  obstacle(`${side} shore power plant`, mirror([
    [480, 2750], [1420, 2750], [1420, 3070], [370, 3070], [370, 2860]
  ]), 60, 18);
}

export const DOCK = [{
  key: "cm-mil-dock", name: "Needle Sound Naval Station", category: "military", ruleset: "classic-2014",
  requiredPublications: ["compendium-2e-1990"],
  background: "systems/ballistic-asphalt/assets/samples/classic/maps/cm-mil-dock.jpg",
  width: 5200, height: 3200, padding: 0, grid: {type: 1, size: 100, distance: 15, units: "ft"},
  unmarkedGround: "road", regions, walls,
  spawns: [
    {id: "west", x: 300, y: 1600, rotation: 90},
    {id: "east", x: 4900, y: 1600, rotation: 270}
  ],
  summary: "The navy has wired a retired patrol ship for one last trial. Take a slow reading close alongside or race out to the offshore receiver.",
  scenario: {
    brief: "Needle Sound, 2034. Two naval crews have one live-fire trial to win the harbor patrol contract. Enable Compendium, second edition (1990). Use calm seas and two identical armed amphibious cars with working conversions and hulls retracted. Match the crews and give each driver both Driving and Boat Pilot. Start at 20 mph on the white brackets, West facing east and East facing west. Weapons go live for both cars at the start of turn 4.",
    objectives: [
      "Pick up either signal by crossing x 2600 afloat toward the opposite bank. The amber north gate (y 800–1200) reads at 20 mph or less. The mint south gate (y 2550–2950) reads at any speed. A miss can be retried. Use counter centers and include endpoints, in pixels from the upper left.",
      "Then deliver on wheels. Cross either double white stripe on the far bank toward its road exit, hull fully retracted. West finishes at x 4600, East at x 600. On both banks the stripes span y 700–1300 and 1900–2500.",
      "After damage each phase, retire any car that leaves the map, sinks, has an incapacitated driver or can no longer travel under power. Only surviving deliveries count. The first phase with a delivery decides the race. Two deliveries in that phase tie. A lone car must still deliver. If neither delivers by the end of turn 26, the station keeps its old fleet and the result is a draw."
    ],
    tacticalNotes: [
      "The GM tracks signals, speed at crossing, deliveries and retirements. The two ribbed slips on each quay open at the same y ranges as the finish stripes. The striped quay edges between and beyond them block movement but allow shots. All dry pavement plays as road. The slips are flush, with no jump or slope effect.",
      "Use Extend hull on the vehicle sheet a full turn before entering the 15 ft basin. Wait for dinghy handling before any part of the counter overlaps water. The basin exceeds both road and off-road wading limits. Entering in land mode stalls the car. Afloat, start bends at the stern and use base HC 1. The water Region does not switch modes.",
      "While afloat, the GM tracks movement, speed, handling and control manually. Move the token by hand and waive remaining movement for that phase in the encounter controls. Resolve any loss of control once on Boat Crash Table 5 (Compendium pp. 12, 26 and 87). Record the result before continuing. Resume road procedures only after the car is back on wheels.",
      "Engine limitation. Automated movement can queue a road skid and tire damage even with the hull deployed. A separate boat crash roll does not clear that pending skid. Avoid automated moves afloat. If a road crash is queued in error, continue on the tabletop from the last valid position with Table 5 alone. Do not apply a second crash.",
      "Line up early on the return slip. Use Retract hull so the five-phase change finishes once the entire counter is clear of the water. For this trial the GM allows a straight run onto the slip while retracting. Check hull timing manually at both shores. Submerged gate lights, paint and deck fittings add no obstacles.",
      "Practice run at a steady 20 mph from West. Go one inch straight, bend left 30 degrees then 15, go six inches straight, then bend right 15 and 30. Hold east through the north gate. Start extension before movement on turn 7 and retraction before movement on turn 18. Mirror the bends from East.",
      "The anchored R17 is an inert 120 DP obstacle. Each range control post has 80 DP, each hangar and power plant 60. The GM places cars at contact, adjudicates quay impacts and removes the corresponding Walls when an obstacle loses its terrain tag. Mark cleared areas over the artwork. Water remains under R17."
    ]
  }
}];
