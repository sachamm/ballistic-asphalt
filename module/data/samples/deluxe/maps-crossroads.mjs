// SPDX-License-Identifier: GPL-3.0-only
// Each block has two curb cuts into a service lane behind the corner shop.
// Only the garden screens are permanent Walls. The building Regions supply
// their own four wall runs so a breach or collapse can open a line of fire.
const size = 3600;
const regions = [];
const walls = [];

function block(corner, flipX, flipY, shops) {
  const point = ([x, y]) => [flipX ? size - x : x, flipY ? size - y : y];
  const add = (name, shape, terrain) => regions.push({
    name: `${corner} ${name}`,
    color: terrain.kind === "curb" ? "#d84e34" : "#467686",
    elevation: {bottom: 0, top: terrain.heightFeet ?? 0.5},
    shapes: [shape],
    flags: {"ballistic-asphalt": {terrain}}
  });

  for (const [name, u, v, width, height, dp] of shops) {
    const [x, y] = point([u + (flipX ? width : 0), v + (flipY ? height : 0)]);
    add(name, {type: "rectangle", x, y, width, height}, {
      kind: "fixedObstacle", wall: "heavy", dp, heightFeet: 15, collapseAt: dp, breaches: []
    });
  }

  const curb = (name, vertices) => add(name, {
    type: "polygon", points: vertices.flatMap(point)
  }, {kind: "curb"});
  curb("loading curb", [[0, 1468], [460, 1468], [460, 1480], [0, 1480]]);
  curb("side curb", [[1468, 0], [1480, 0], [1480, 400], [1468, 400]]);
  curb("corner curb", [
    [700, 1480], [1360, 1480], [1480, 1360], [1480, 700],
    [1468, 700], [1468, 1355], [1355, 1468], [700, 1468]
  ]);

  const garden = [[0, 365], [320, 365], [415, 270], [415, 0]].map(point);
  for (let i = 1; i < garden.length; i++) {
    walls.push({
      c: [...garden[i - 1], ...garden[i]],
      dir: 0, move: 20, sight: 20, light: 20, sound: 20, door: 0, ds: 0
    });
  }
}

block("NW", false, false, [
  ["night market", 705, 760, 630, 565, 4],
  ["parcel exchange", 50, 550, 390, 700, 3],
  ["cold store", 565, 50, 725, 320, 3]
]);
block("NE", true, false, [
  ["roller rink", 715, 720, 620, 620, 4],
  ["tire shop", 60, 595, 390, 550, 3],
  ["locksmith", 660, 40, 560, 325, 3]
]);
block("SE", true, true, [
  ["print works", 750, 755, 530, 570, 4],
  ["battery outlet", 40, 530, 410, 720, 3],
  ["sun room", 570, 50, 760, 335, 3]
]);
block("SW", false, true, [
  ["supper club", 710, 720, 620, 555, 4],
  ["laundry", 55, 570, 380, 610, 3],
  ["record shop", 630, 60, 600, 300, 3]
]);

export const CROSSROADS = [{
  key: "m-road-strip-crossroads",
  name: "Suburban Strip Crossroads",
  category: "road",
  ruleset: "deluxe-1985",
  background: "systems/ballistic-asphalt/assets/samples/deluxe/maps/m-road-strip-crossroads.jpg",
  width: size,
  height: size,
  grid: {type: 1, size: 100, distance: 15, units: "ft"},
  padding: 0,
  unmarkedGround: "road",
  spawns: [
    {id: "north", x: 1650, y: 200, rotation: 180},
    {id: "east", x: 3400, y: 1650, rotation: 270},
    {id: "south", x: 1950, y: 3400, rotation: 0},
    {id: "west", x: 200, y: 1950, rotation: 90}
  ],
  regions,
  walls,
  summary: "Four six-lane approaches feed one amber box. Take a fast left through crossing fire or slip behind the shuttered shops to line up a second run.",
  scenario: {
    brief: "At closing time the strip runs on battery power. A buried traffic recorder has eight seconds of charge left and the only footage of last night's payroll raid. Several couriers have the handshake code. Only the first upload earns a fee.",
    objectives: [
      "Use two to four matching armed cars at 40 mph. For a duel use north and west. Place each car facing inward on the middle inbound lane at the cyan stripe, 30 ft from its edge. Spawn coordinates are counter centers.",
      "Download the footage by passing your center inside the amber square in the junction. Then cross the cyan stripe on the road to your original left, heading out. North delivers east, east delivers south, south delivers west and west delivers north.",
      "First delivery wins. Resolve the whole phase before scoring. Break same-phase ties by most remaining front armor, then share the fee. Leaving the board before delivery retires the car. With no delivery by the end of turn eight the recording dies and nobody wins."
    ],
    tacticalNotes: [
      "Accelerate on the approach or you may run out of time on the exit. Leave room to swing across the oncoming lanes. A rival can hold the far crosswalk under fire from well outside the box.",
      "Use the two gaps in each block's striped curb to cut through the service lane. Entering a curb risks a D3 hazard. The garden screens at the outer corners block movement and sight.",
      "Corner shops collapse at four breaches, smaller shops at three. The GM corrects collision positions only if needed. The roofs are static artwork. Check the current Regions for openings, cover and rubble. The GM tracks downloads, finishes and ties by hand."
    ]
  }
}];
