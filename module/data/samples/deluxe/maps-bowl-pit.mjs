// SPDX-License-Identifier: GPL-3.0-only
// Scene pixels throughout. A perimeter segment and its contact Region share
// the same inside edge. The second outline gives the wall its thickness.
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

function enclosure(outline, sense) {
  return outline.map((point, i) => wall(point, outline[(i + 1) % outline.length], sense));
}

function arena(key, width, height, inner, outer) {
  return {
    key, category: "arena", ruleset: "deluxe-1985",
    background: `systems/ballistic-asphalt/assets/samples/deluxe/maps/${key}.jpg`,
    width, height, padding: 0, grid: { type: 1, size: 100, distance: 15, units: "ft" },
    unmarkedGround: "road",
    walls: enclosure(inner),
    regions: inner.map((a, i) => {
      const j = (i + 1) % inner.length;
      return region(`Retaining wall ${i + 1}`, [a, inner[j], outer[j], outer[i]],
        { kind: "fixedObstacle", wall: "heavy", dp: 80, heightFeet: 18 }, "#a86441");
    })
  };
}

function arc(x, y, radius, start, sweep, steps) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (start + sweep * i / steps) * Math.PI / 180;
    return [Math.round(x + radius * Math.cos(angle)), Math.round(y + radius * Math.sin(angle))];
  });
}

function oval(radius) {
  return [...arc(3200, 1400, radius, -90, 180, 18), ...arc(1400, 1400, radius, 90, 180, 18)];
}

const bowl = arena("m-arena-foundry-bowl", 4600, 2800, oval(1210), oval(1260));
for (const [corner, x, angle] of [["NE", 3200, -70], ["SE", 3200, 20], ["SW", 1400, 110], ["NW", 1400, 200]]) {
  const berm = [...arc(x, 1400, 665, angle, 50, 5), ...arc(x, 1400, 540, angle + 50, -50, 5)];
  bowl.regions.push(region(`${corner} crash barrier`, berm, { kind: "crashBarrier", heightFeet: 3 }, "#ffb134"));
  // Drivers can shoot across the low steel rails.
  bowl.walls.push(...enclosure(berm, 0));
}
bowl.regions.push(region("Slag pan", arc(2300, 1400, 330, 0, 345, 23), { kind: "debris" }, "#ed5930"));

function pitOutline(inset) {
  const far = 3200 - inset, bottom = 2400 - inset, cut = 360 + inset;
  return [[cut, inset], [3200 - cut, inset], [far, cut], [far, 2400 - cut],
    [3200 - cut, bottom], [cut, bottom], [inset, 2400 - cut], [inset, cut]];
}

function box(x, y, w, h) {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

const pit = arena("m-arena-crossfire-pit", 3200, 2400, pitOutline(200), pitOutline(150));
for (const [corner, x, y] of [["NW", 900, 640], ["NE", 2060, 640], ["SW", 900, 1520], ["SE", 2060, 1520]]) {
  const pillar = box(x, y, 240, 240);
  pit.regions.push(region(`${corner} breakaway pillar`, pillar,
    { kind: "fixedObstacle", dp: 12, heightFeet: 15 }, "#c92c58"));
  pit.walls.push(...enclosure(pillar));
}
pit.regions.push(
  region("West ramp facing east", box(850, 950, 300, 200), { kind: "ramp", angle: 20 }, "#38bdd3"),
  region("East ramp facing west", box(2050, 1250, 300, 200), { kind: "ramp", angle: 20 }, "#38bdd3")
);

export const BOWL_PIT = [
  {
    ...bowl,
    name: "Foundry Bowl",
    summary: "A steel mill's old casting floor hosts a pursuit race. Four curved rails protect the turns, but a shortcut through the slag pan can cost a driver every tire.",
    spawns: [
      { id: "north", x: 1450, y: 450, rotation: 90 },
      { id: "south", x: 3150, y: 2350, rotation: 270 }
    ],
    scenario: {
      brief: "The night shift has put up a week's overtime for the first car back to its stripe. Start two equal-division cars at 40 mph, centered on the pale lane brackets. North faces east and South faces west. Weapons go live at the start.",
      objectives: [
        "Race clockwise. North must cross the east timing stripe heading south, then the west stripe heading north, then its own start line heading east. South takes the west stripe heading north, the east stripe heading south and its own start line heading west. Cuts across the infield are legal.",
        "The GM counts each crossing when the car center passes over the painted stripe. Check at phase end. If just one car can still drive, it wins. Otherwise the first to finish wins. Break a simultaneous finish by remaining front armor, then call a draw.",
        "If both cars are disabled or turn 24 ends without a winner, compare stripes taken in order, then remaining front armor. If still tied, share the purse."
      ],
      tacticalNotes: [
        "Hold the outside lane for a clear run through each turn. A driver cutting inside the rails can line up a broadside across them. The rails stop movement but leave the shot open.",
        "The orange rim marks the debris boundary. The glowing scrap threatens tires but adds no fire damage. The rest of the infield is road. The GM positions cars at contact for fixed obstacle collisions and adjusts native Walls to match any breach in the perimeter. The background stays fixed."
      ]
    }
  },
  {
    ...pit,
    name: "Crossfire Pit",
    summary: "Inside a shuttered turbine hall, two launch decks feed the same floodlit circle. Each of the four hollow pillars can buy a driver cover once too often.",
    spawns: [
      { id: "west", x: 450, y: 1050, rotation: 90 },
      { id: "east", x: 2750, y: 1350, rotation: 270 }
    ],
    scenario: {
      brief: "The house cameras only pay for a clean pass through the light. Center two matched cars in the pale brackets at 40 mph, West facing east and East facing west. Both may fire from the opening phase.",
      objectives: [
        "Score one pass by driving through the central white circle and then crossing the far end stripe toward the wall. West aims for the east stripe first, East for the west. To score again, return through the circle and take the opposite stripe. A jump through the circle counts.",
        "The GM tracks the car centers and scores by hand. At phase end, a lone car still able to drive wins. Otherwise the first to two passes wins.",
        "If both finish together, both are disabled or turn 12 ends, compare completed passes, then total remaining armor. An exact tie is a draw."
      ],
      tacticalNotes: [
        "Use the outside aisles to swing back behind a pillar. The narrow seam between the ramps gives a straight ground route. The cyan chevrons point up each 20-degree ramp. At the bright lip with the car center still on the deck, the GM records takeoff and later resolves landing on level pavement. The ramp does not launch a car automatically.",
        "The pink steel squares have 12 DP each. Their striped aprons are flat paint. Position cars at contact for fixed obstacle collisions. When a pillar breaks, check that its terrain tag is gone, delete its four native Walls and mark the opening over the static art. Adjust perimeter Walls for any breaches too."
      ]
    }
  }
];
