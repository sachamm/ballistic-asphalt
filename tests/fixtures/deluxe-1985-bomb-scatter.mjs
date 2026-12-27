// SPDX-License-Identifier: GPL-3.0-only
// Original numeric oracle cases for Deluxe 1985 bomb scatter (printed p. 52).

export const DELUXE_BOMB_SCATTER_ORACLE = Object.freeze({
  id: "deluxe-1985.bomb-scatter.1",
  profile: "deluxe-1985",
  printedPages: Object.freeze([52])
});

// [altitude, expectedFormula, expectedDice, expectedBonus]
export const SCATTER_BAND_CASES = Object.freeze([
  [1, "1d6", 1, 0],
  [5, "1d6", 1, 0],
  [10, "1d6", 1, 0],
  [11, "1d6+3", 1, 3],
  [15, "1d6+3", 1, 3],
  [16, "2d6+3", 2, 3],
  [20, "2d6+3", 2, 3],
  [21, "4d6", 4, 0],
  [30, "4d6", 4, 0]
].map(Object.freeze));

// [directionDie, options, expected]
export const SCATTER_DIRECTION_CASES = Object.freeze([
  [1, {}, { across: -1, along: 0, label: "L" }],
  [2, {}, { across: 1, along: 0, label: "R" }],
  [3, {}, { across: 0, along: 1, label: "Up" }],
  [4, {}, { across: 0, along: -1, label: "Down" }],
  [5, { sideDie: 1 }, { across: -1, along: 1, label: "L+Up" }],
  [5, { sideDie: 3 }, { across: -1, along: 1, label: "L+Up" }],
  [5, { sideDie: 4 }, { across: 1, along: 1, label: "R+Up" }],
  [5, { sideDie: 6 }, { across: 1, along: 1, label: "R+Up" }],
  [6, { sideDie: 2 }, { across: -1, along: -1, label: "L+Down" }],
  [6, { sideDie: 5 }, { across: 1, along: -1, label: "R+Down" }],
  [5, { side: "L" }, { across: -1, along: 1, label: "L+Up" }],
  [6, { side: "R" }, { across: 1, along: -1, label: "R+Down" }]
].map(Object.freeze));

// Full scatter resolution cases, including altitude capping.
export const SCATTER_RESOLUTION_CASES = Object.freeze([
  // Low drop capped by altitude: alt 3, 1d6 roll 6 -> capped to 3.
  [
    { altitude: 3, diceRoll: 6, directionDie: 1 },
    { rawDistance: 6, distance: 3, capped: true, offset: { across: -3, along: 0 }, label: "L" }
  ],
  // Band 1 boundary (alt 10): 1d6 roll 4 -> uncapped 4 Right.
  [
    { altitude: 10, diceRoll: 4, directionDie: 2 },
    { rawDistance: 4, distance: 4, capped: false, offset: { across: 4, along: 0 }, label: "R" }
  ],
  // Band 2 (alt 12): 1d6+3 roll 6 -> raw 9, uncapped 9 Up.
  [
    { altitude: 12, diceRoll: 6, directionDie: 3 },
    { rawDistance: 9, distance: 9, capped: false, offset: { across: 0, along: 9 }, label: "Up" }
  ],
  // Band 3 (alt 16): 2d6+3 roll 12 -> raw 15, uncapped 15 Down.
  [
    { altitude: 16, diceRoll: 12, directionDie: 4 },
    { rawDistance: 15, distance: 15, capped: false, offset: { across: 0, along: -15 }, label: "Down" }
  ],
  // Band 4 (alt 21): 4d6 roll 24 -> raw 24, capped to 21 diagonal L+Up.
  [
    { altitude: 21, diceRoll: 24, directionDie: 5, sideDie: 2 },
    { rawDistance: 24, distance: 21, capped: true, offset: { across: -21, along: 21 }, label: "L+Up" }
  ],
  // Band 4 (alt 30): 4d6 roll 14 -> raw 14, uncapped 14 diagonal R+Down.
  [
    { altitude: 30, diceRoll: 14, directionDie: 6, sideDie: 5 },
    { rawDistance: 14, distance: 14, capped: false, offset: { across: 14, along: -14 }, label: "R+Down" }
  ]
].map(Object.freeze));
