// SPDX-License-Identifier: GPL-3.0-only
// Scene pixels. Enclose solid islands on the same edges as their contact
// Regions. Dividers stop ground movement but leave shots open across them.
const colors = {
  fixedObstacle: "#a85c3a", crashBarrier: "#b98b3d", ramp: "#ffac31",
  bunker: "#30c7ce", rubble: "#af9c84", debris: "#d96d24"
};

function region(name, points, terrain, walls) {
  if (walls) walls.push(...fence(points, terrain.kind === "crashBarrier" ? 0 : 20));
  return {
    name, color: colors[terrain.kind],
    shapes: [{type: "polygon", points: points.flat(), hole: false}],
    elevation: {bottom: 0, top: terrain.heightFeet ?? null},
    flags: {"ballistic-asphalt": {terrain}}
  };
}

function fence(path, sense = 20) {
  return path.map((start, i) => ({
    c: [...start, ...path[(i + 1) % path.length]],
    dir: 0, door: 0, ds: 0, move: 20, sight: sense, light: sense, sound: sense
  }));
}

function box(x, y, w, h) {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

function opposite(points, width, height) {
  return points.map(([x, y]) => [width - x, height - y]);
}

function arena(key, name, width, height) {
  return {
    key, name, width, height, category: "arena", ruleset: "deluxe-1985",
    background: `systems/ballistic-asphalt/assets/samples/deluxe/maps/${key}.jpg`,
    grid: {type: 1, size: 100, distance: 15, units: "ft"},
    padding: 0, unmarkedGround: "road"
  };
}

// The west bend, from the south straight to the north straight.
function bend(radius) {
  return Array.from({length: 25}, (_, i) => {
    const angle = Math.PI * i / 24;
    return [1600 - Math.round(radius * Math.sin(angle)), 1600 + Math.round(radius * Math.cos(angle))];
  });
}

function splitOval() {
  const map = arena("m-arena-split-oval", "Split-Deck Oval", 5600, 3200);
  const turn = points => opposite(points, map.width, map.height);
  const outside = bend(1500);
  const inside = bend(1440);
  const walls = fence([...inside, ...turn(inside)]);
  const regions = [];
  for (const west of [true, false]) {
    const end = west ? "West" : "East";
    const straight = west ? "North" : "South";
    const place = points => west ? points : turn(points);
    regions.push(
      region(`${end} catch rail`, place([...outside, ...inside.toReversed()]), {kind: "crashBarrier", heightFeet: 8}),
      region(`${straight} catch rail`, place(box(1600, 100, 2400, 60)), {kind: "crashBarrier", heightFeet: 8}),
      region(`${end} raised bunker`, place([
        ...bend(640), [2290, 960], [2440, 1110], [2440, 1490], [2300, 1490],
        [2300, 1710], [2440, 1710], [2440, 2090], [2290, 2240]
      ]), {kind: "fixedObstacle", wall: "heavy", dp: 80, heightFeet: 24}, walls),
      region(`${end} pedestrian refuge`, place(box(2300, 1490, 140, 220)), {kind: "bunker"}),
      region(`${straight} entry divider`, place(box(1610, 540, 740, 40)), {kind: "crashBarrier", heightFeet: 3}, walls),
      region(`${straight} exit divider`, place(box(3250, 540, 740, 40)), {kind: "crashBarrier", heightFeet: 3}, walls),
      region(`${straight} launch plate`, place(box(1810, 740, 210, 160)), {kind: "ramp", angle: 20})
    );
  }
  return {
    ...map, regions, walls,
    spawns: [
      {id: "north", x: 2800, y: 360, rotation: 90},
      {id: "south", x: 2800, y: 2840, rotation: 270}
    ],
    summary: "Two armored cooling stations split the floodlit oval. For a moment on each straight, the gap between them gives a gunner a shot across the entire circuit.",
    scenario: {
      brief: "The timing crew pays for a clean lane change at speed. Start matched cars at 50 mph in the middle of the outer lanes on the checkered lines, north facing east and south facing west. Weapons are live.",
      objectives: [
        "Race clockwise. The north car must pass the east bend, south line, west bend and north line in order. The south car starts with the west bend and finishes at the south line.",
        "Take the yellow bend marks southbound at the east end and northbound at the west end. Cross the opposite checkered line in the inside lane, then finish on your own line in the outside lane. The car center must cross on the correct side of the dashed divider in the race direction. A missed check still needs to be taken.",
        "First to finish wins. If both cars are disabled or turn 30 ends without a finish, compare checks completed. Break ties, including finishes in the same phase, by higher current forward speed, then declare a draw."
      ],
      tacticalNotes: [
        "The curves are flat. Set your lane before the short dividers. An inside pass saves distance but puts you in crossfire at the gap.",
        "The amber plates on the inner lanes mark 20-degree ramps. Leave space to land before the bend. The GM records takeoff at the lip with the center on the plate and resolves landing. Crossing alone does not launch a car.",
        "The raised shells are heavy walls, with ground-level pedestrian refuges in the facing recesses. Roofs are out of play. The GM tracks checks, corrects collision positions only if needed and adjusts the native Walls and static map markings for breaches."
      ]
    }
  };
}

function scrapyard() {
  const map = arena("m-arena-scrapyard-gauntlet", "Scrapyard Gauntlet", 4200, 3000);
  const walls = fence(box(150, 150, 3900, 2700));
  const regions = [
    region("Twin-roll crusher", [
      [1700, 1220], [1870, 1050], [2330, 1050], [2500, 1220],
      [2500, 1780], [2330, 1950], [1870, 1950], [1700, 1780]
    ], {kind: "fixedObstacle", wall: "heavy", dp: 80, heightFeet: 30}, walls)
  ];
  for (const west of [true, false]) {
    const end = west ? "West" : "East";
    const side = west ? "North" : "South";
    const place = points => west ? points : opposite(points, map.width, map.height);
    regions.push(
      region(`${end} boundary`, place(box(90, 90, 60, 2820)), {kind: "crashBarrier", heightFeet: 12}),
      region(`${side} boundary`, place(box(150, 90, 3900, 60)), {kind: "crashBarrier", heightFeet: 12}),
      region(`${end} sheet mill`, place([
        [660, 530], [1190, 530], [1190, 1120], [1050, 1120], [1050, 1350], [660, 1350]
      ]), {kind: "fixedObstacle", wall: "heavy", dp: 60, heightFeet: 22}, walls),
      region(`${end} bale stack`, place([
        [660, 1650], [1180, 1650], [1310, 1780], [1310, 2470], [660, 2470]
      ]), {kind: "fixedObstacle", wall: "heavy", dp: 50, heightFeet: 16}, walls),
      region(`${side} breaker shed`, place(box(1560, 460, 1080, 280)), {
        kind: "fixedObstacle", wall: "heavy", dp: 60, heightFeet: 20
      }, walls),
      region(`${end} collapsed loading bay`, place([
        [1050, 1120], [1190, 1120], [1330, 1190], [1400, 1310], [1220, 1390], [1050, 1350]
      ]), {kind: "rubble"}),
      region(`${side} fallen masonry`, place([
        [2640, 520], [2790, 560], [2820, 730], [2740, 860], [2600, 800], [2640, 740]
      ]), {kind: "rubble"}),
      region(`${end} sheared panels`, place([
        [700, 1450], [840, 1380], [960, 1460], [1100, 1440], [1020, 1540], [860, 1580], [720, 1560]
      ]), {kind: "debris"}),
      region(`${side} shredder spill`, place([
        [1790, 870], [1970, 790], [2120, 840], [2230, 810], [2330, 940], [2190, 1020], [1960, 980], [1850, 1010]
      ]), {kind: "debris"})
    );
  }
  return {
    ...map, regions, walls,
    spawns: [
      {id: "west", x: 400, y: 1500, rotation: 90},
      {id: "east", x: 3800, y: 1500, rotation: 270}
    ],
    summary: "The last load through the crusher paid for tonight’s purse. Sheets of torn metal still litter the short way across this city breaking yard.",
    scenario: {
      brief: "Two couriers have each been sold the same exit clearance. Place matched cars at rest on the striped gates, west facing east and east facing west. Each driver needs the other gate. Weapons are live from the start.",
      objectives: [
        "Cross the opposite striped gate going outward, eastbound for the west car and westbound for the east car. Use the car center and only the painted span from y = 1300 to 1700.",
        "First crossing wins. If neither has crossed after 15 turns, only cars still able to drive qualify. If neither qualifies, nobody wins. If both qualify, the car whose center is closer to its target gate midpoint wins, measured in a straight line. A sole qualifier wins outright.",
        "For a same-phase finish or equal distance, more remaining front armor wins. If still tied, split the purse."
      ],
      tacticalNotes: [
        "The loose metal in the gate alleys and along the crusher is debris. Brake before the narrow dogleg. Heaps of broken concrete at the mills and sheds are rubble.",
        "Turn early for a clear outer run. It costs distance but leaves room to line up a shot down the fence. The crusher blocks a direct shot between the starts.",
        "The GM judges crossings, corrects collision positions only if needed and opens native Walls to match any breaches. Mark changes over the static art. The crusher stays locked off. Its rollers, the roof machinery and the buried rails have no separate effects."
      ]
    }
  };
}

export const OVAL_YARD = [splitOval(), scrapyard()];
