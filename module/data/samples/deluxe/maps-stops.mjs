// SPDX-License-Identifier: GPL-3.0-only
// Geometry and start centers are in scene pixels. Only solids get native
// Walls. Leave the bunker notches open to pedestrians and the drains open
// to the ditch contact rules.
function stop(key, name, width, height) {
  return {
    key, name, category: "stop", ruleset: "deluxe-1985",
    background: `systems/ballistic-asphalt/assets/samples/deluxe/maps/${key}.jpg`,
    width, height, padding: 0, grid: {type: 1, size: 100, distance: 15, units: "ft"},
    unmarkedGround: "road", walls: [], regions: []
  };
}

function box(x, y, w, h) {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

function region(map, name, points, terrain, color) {
  map.regions.push({
    name, color, shapes: [{type: "polygon", points: points.flat(), hole: false}],
    elevation: {bottom: 0, top: terrain.heightFeet ?? null},
    flags: {"ballistic-asphalt": {terrain}}
  });
  if (terrain.kind === "fixedObstacle") {
    for (const [i, start] of points.entries()) {
      map.walls.push({
        c: [...start, ...points[(i + 1) % points.length]],
        dir: 0, door: 0, ds: 0, move: 20, sight: 20, light: 20, sound: 20
      });
    }
  }
}

const fort = {kind: "fixedObstacle", wall: "heavy", dp: 80, heightFeet: 18};
const mesa = stop("m-stop-iron-mesa", "Iron Mesa Fuel & Rig Plaza", 4800, 3200);
for (const north of [true, false]) {
  const side = north ? "North" : "South";
  const place = points => north ? points : points.map(([x, y]) => [4800 - x, 3200 - y]);
  region(mesa, side + " parapet", place(box(0, 100, 4800, 80)), fort, "#a3543e");
  for (const x of [0, 4700]) {
    region(mesa, side + (x === 0 ? " entry" : " exit") + " buttress",
      place(box(x, 180, 100, 760)), fort, "#a3543e");
  }
  region(mesa, side + " heavy bay", place(box(100, 180, 1350, 550)),
    {...fort, heightFeet: 32}, "#bd5235");
  region(mesa, side + " compressor house", place(box(3350, 180, 1350, 550)),
    {...fort, heightFeet: 24}, "#797373");
  for (const y of [1000, 1400]) {
    const island = [[1750, y - 30], [1780, y - 60], [3020, y - 60], [3050, y - 30],
      [3050, y + 30], [3020, y + 60], [1780, y + 60], [1750, y + 30]];
    region(mesa, side + (y === 1000 ? " outer" : " inner") + " fuel island",
      place(island), {kind: "fixedObstacle", dp: 30, heightFeet: 12}, "#e9a92c");
  }
}

const oasis = stop("m-stop-crossroads-oasis", "Crossroads Oasis Compound", 4200, 4200);
for (const [i, corner] of ["NW", "NE", "SE", "SW"].entries()) {
  function place(points) {
    for (let n = 0; n < i; n++) points = points.map(([x, y]) => [4200 - y, x]);
    return points;
  }
  region(oasis, corner + " salt bed", place([[0, 0], [1400, 0], [1400, 500],
    [900, 500], [500, 900], [500, 1400], [0, 1400]]), {kind: "offroad"}, "#897467");
  for (const [part, points] of [
    ["head", box(900, 500, 500, 80)],
    ["elbow", [[500, 900], [900, 500], [900, 580], [580, 900]]],
    ["return", box(500, 900, 80, 500)]
  ]) region(oasis, corner + " " + part + " wall", place(points), fort, "#416775");
  for (const [part, points] of [["inlet", box(300, 300, 1100, 80)], ["outlet", box(300, 380, 80, 1020)]]) {
    region(oasis, corner + " " + part + " ditch", place(points),
      {kind: "ditch", widthFeet: 12, hasRamp: false}, "#835c38");
  }
  region(oasis, corner + " service bunker", place([[800, 1000], [1000, 800], [1360, 800],
    [1360, 1000], [1230, 1000], [1230, 1160], [1360, 1160], [1360, 1360], [800, 1360]]),
    fort, "#517179");
  region(oasis, corner + " pedestrian refuge", place(box(1230, 1000, 130, 160)), {kind: "bunker"}, "#49deb1");
}
region(oasis, "Wellhead", [[1980, 1810], [2220, 1810], [2390, 1980], [2390, 2220],
  [2220, 2390], [1980, 2390], [1810, 2220], [1810, 1980]], {...fort, heightFeet: 26}, "#188589");

const wallNotes = "The GM corrects collision positions as needed and cuts native Walls at breaches. The background stays fixed.";

export const STOPS = [
  {
    ...mesa,
    spawns: [
      {id: "west", x: 200, y: 2000, rotation: 90},
      {id: "east", x: 4600, y: 1200, rotation: 270}
    ],
    summary: "The pumps are dry. Two haulers bid for the last fuel vouchers, and the only pump paying double puts them nose to nose.",
    scenario: {
      brief: "Start two matching armed ten-wheelers at 40 mph in the white brackets, West facing east and East facing west. The clerk in the heavy bay can read one pump ticket per truck. Weapons are live.",
      objectives: [
        "Take a ticket when your center first reaches a painted pump stripe at x 2400. Either amber stripe pays one voucher. The cyan stripe between the two inner islands pays two. Each truck gets one ticket and cannot trade it in.",
        "Bank the ticket by crossing the opposite white checkered stripe outward with your center, West at x 4400 and East at x 400. Finish the phase, record front cab armor and retire that truck from play. Leaving the map without banking forfeits the ticket.",
        "End at turn 14 or when neither truck remains in play and able to drive. The truck with more banked vouchers wins. If tied, favor the first to bank. For same-phase deposits compare front cab armor at banking, then split the load. If neither banks, neither gets fuel."
      ],
      tacticalNotes: [
        "The straight lanes pay less but keep steel between the cabs. To contest the double ticket, start moving left just past your gate and straighten before the island noses. There is room to pass side by side even in the middle lane.",
        "The GM tracks tickets and finishes by hand. The fuel islands block sight and have 30 DP each. No explosions or refueling. If one breaks, check that its terrain tag is gone and remove its eight Walls. Painted stripes still count. " + wallNotes
      ]
    }
  },
  {
    ...oasis,
    spawns: [
      {id: "north", x: 2600, y: 500, rotation: 180},
      {id: "east", x: 3700, y: 2600, rotation: 270},
      {id: "south", x: 1600, y: 3700, rotation: 0},
      {id: "west", x: 500, y: 1600, rotation: 90}
    ],
    summary: "Salt has fouled the well. Run two pressure checks around the sealed wellhead and carry the readings out through crossing traffic.",
    scenario: {
      brief: "The first complete test wins the water haul. Put two to four matched armed ten-wheelers in the white brackets at 30 mph facing inward. For a duel, start at north and east for a running chase. Fire is legal from the start.",
      objectives: [
        "Take two mint stripes clockwise around the wellhead, then cross your gold exit stripe outward. North takes east then south and exits west. East takes south then west and exits north. South takes west then north and exits east. West takes north then east and exits south.",
        "The GM counts center crossings by hand. Take east going south, south going west, west going north and north going east. Ignore out-of-order checks. Exit stripes are 45 ft from the board edges. Leaving the board before finishing retires you without a score.",
        "First finish wins after resolving the entire phase. Break same-phase ties by most remaining front cab armor, then share the contract. If nobody finishes by the end of turn 16, the well locks out and nobody wins."
      ],
      tacticalNotes: [
        "Begin the right turn just beyond the first stripe. Leave a gap for the rear wheels at the wellhead. The service bunkers screen shots from the side lanes. The green recesses shelter pedestrians. Each ends at a solid wall.",
        "Outside the walls the salt beds are off-road. The dark trenches are 12 ft wide with no ramps. Use the paved gates or resolve a fall with the GM ditch control. " + wallNotes
      ]
    }
  }
];
