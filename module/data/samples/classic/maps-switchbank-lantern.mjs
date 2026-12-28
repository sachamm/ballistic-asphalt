// SPDX-License-Identifier: GPL-3.0-only
// Scene pixels. The inner edge of each heavy wall is both the contact line
// and the native Wall. Keep the low Switchbank dividers open to fire.
function region(name, outline, terrain, color) {
  return {
    name, color,
    shapes: [{ type: "polygon", points: outline.flat(), hole: false }],
    elevation: { bottom: 0, top: terrain.heightFeet ?? null },
    flags: { "ballistic-asphalt": { terrain } }
  };
}

function wall(a, b, sense = 20) {
  return { c: [...a, ...b], dir: 0, door: 0, ds: 0, move: 20, sight: sense, light: sense, sound: sense };
}

function island(map, name, outline, terrain, color, sense) {
  map.regions.push(region(name, outline, terrain, color));
  // The last side of each trench already lies on the perimeter Wall.
  const count = terrain.kind === "crashBarrier" ? outline.length - 1 : outline.length;
  for (let i = 0; i < count; i++) map.walls.push(wall(outline[i], outline[(i + 1) % outline.length], sense));
}

function octagon(x, y, w, h, cut) {
  return [[x + cut, y], [x + w - cut, y], [x + w, y + cut], [x + w, y + h - cut],
    [x + w - cut, y + h], [x + cut, y + h], [x, y + h - cut], [x, y + cut]];
}

function arena(key, publication, width, height, margin, cut) {
  const inside = octagon(margin, margin, width - 2 * margin, height - 2 * margin, cut);
  const outer = margin - 50;
  const outside = octagon(outer, outer, width - 2 * outer, height - 2 * outer, cut + 29);
  return {
    key, category: "arena", ruleset: "classic-2014", requiredPublications: [publication],
    background: `systems/ballistic-asphalt/assets/samples/classic/maps/${key}.jpg`,
    width, height, padding: 0, grid: { type: 1, size: 100, distance: 15, units: "ft" },
    unmarkedGround: "road",
    walls: inside.map((a, i) => wall(a, inside[(i + 1) % inside.length])),
    regions: inside.map((a, i) => {
      const j = (i + 1) % inside.length;
      return region(`Perimeter ${i + 1}`, [a, inside[j], outside[j], outside[i]],
        { kind: "fixedObstacle", wall: "heavy", dp: 80, heightFeet: 18 }, "#b06747");
    })
  };
}

const hill = arena("cm-arena-switchbank", "dueltrack-1986", 4800, 3200, 200, 320);
const divider = [[200, 1000], [3650, 1000], [3710, 1020], [3750, 1070],
  [3750, 1130], [3710, 1180], [3650, 1200], [200, 1200]];
for (const [name, outline] of [["Upper", divider], ["Lower", divider.map(([x, y]) => [4800 - x, 3200 - y])]]) {
  island(hill, `${name} cooling trench rail`, outline, { kind: "crashBarrier", heightFeet: 3 }, "#f59328", 0);
}
// Dueltrack p. 35. Direction is downhill, opposite the race arrows.
for (const [name, y, direction] of [["A", 200, 270], ["B", 1200, 90], ["Finish", 2200, 270]]) {
  hill.regions.push(region(`${name} grade`, [[1500, y], [3300, y], [3300, y + 800], [1500, y + 800]],
    { kind: "slope", direction, mph: 5 }, "#28bfc5"));
}

const market = arena("cm-arena-lantern", "road-atlases", 4000, 3200, 360, 520);
for (const [side, x] of [["West", 850], ["East", 2890]]) {
  island(market, `${side} auction booth`, octagon(x, 1410, 260, 380, 50),
    { kind: "fixedObstacle", dp: 30, heightFeet: 15 }, "#48acca", 20);
}
// Atlas 4 p. 50. Keep the openings free of Walls for counter overlap checks.
for (const [side, x] of [["W", 1240], ["E", 2340]]) {
  for (const [end, y] of [["N", 940], ["S", 1850]]) {
    market.regions.push(region(`${end}${side} cargo pit`, octagon(x, y, 420, 410, 55), { kind: "pit" }, "#fb5847"));
  }
}

export const SWITCHBANK_LANTERN = [
  {
    ...hill,
    name: "Switchbank",
    summary: "Three climbs, two hairpins and a view straight across the cooling trenches. A trailing gunner can get a second shot as the leader doubles back.",
    spawns: [
      { id: "north", x: 700, y: 450, rotation: 90 },
      { id: "south", x: 700, y: 750, rotation: 90 }
    ],
    scenario: {
      brief: "The pump crew clocks its last uphill heat before the turbines come back on. Enable Dueltrack. Put two matched cars in the white brackets facing east at 40 mph. Draw lots for lanes. Weapons go live at the start.",
      objectives: [
        "Cross A eastbound, turn right around the first rail, cross B westbound, then turn left around the second rail and cross the checkered finish eastbound. Either lane counts. The GM records each gate once, in order, when the car center crosses the middle of its stripe in the race direction. The checkered stripe counts as the third gate.",
        "After damage each phase, eliminate any car whose center left the perimeter, whose driver is incapacitated or whose damage prevents powered travel. A sole survivor wins. If both remain, the first to finish wins. Finishes in the same phase are simultaneous.",
        "For a simultaneous finish, a double elimination or no winner by the end of turn 36, compare gates earned, then remaining front armor points. A tie stands."
      ],
      tacticalNotes: [
        "The teal outlines mark three 5 mph grades. White arrows point uphill. Check the moving car's center and travel direction at turn end. Climbing costs speed and descending adds it. The turns are level, with no banking or launch ramps.",
        "South has the inside of the first bend and the outside of the second if both cars hold their lanes. The low orange rails stop cars but allow shots across the fans. The GM checks contact positions and adjusts native Walls for breaches in the heavy perimeter. The artwork stays fixed."
      ]
    }
  },
  {
    ...market,
    name: "Lantern",
    summary: "The floating market ties up around a dry freight deck for the midnight auction. Bid from one of three gold seals while the cargo lifts are down.",
    spawns: [
      { id: "west", x: 750, y: 650, rotation: 90 },
      { id: "east", x: 3250, y: 2550, rotation: 270 }
    ],
    scenario: {
      brief: "The winning crew gets first pick of the salvage barges at dawn. Enable Road Atlases. Start two matched cars in the white brackets at 30 mph, West facing east and East facing west. Fire is open from the first phase. Use normal visibility under the deck lights.",
      objectives: [
        "At turn end the GM awards one bid for holding a gold circle alone. Count car centers inside or on the middle of the gold line. The dots identify the circles and have no point value. To score again, hold a different circle from the last one you scored. You can then return to the earlier circle. Passing through between turn ends earns nothing.",
        "After damage each phase, before scoring, eliminate any car that fell in a pit or whose center left the perimeter. An incapacitated driver or damage preventing powered travel also puts a car out. A sole survivor wins immediately. Otherwise the first to four bids wins.",
        "If both reach four together, both go out or turn 12 ends without a winner, compare bids, then distinct circles scored, then remaining front armor points. If still tied, split the haul."
      ],
      tacticalNotes: [
        "The straight channel connects all three seals but exposes both flanks. The two striped auction booths block movement and fire. Swing behind one to break contact. The GM checks collision positions and adjusts native Walls for perimeter breaches or removes a destroyed booth's Walls and terrain tag. Mark changes over the fixed art.",
        "The four dry pits start at the bright edge inside the hazard stripes. Overlap of up to half the counter calls for a control roll. Failure drops the car. More than half over the opening means a fall. The GM resolves the drop. The boats and water beyond the walls are scenery. Painted lights add no vision effects."
      ]
    }
  }
];
