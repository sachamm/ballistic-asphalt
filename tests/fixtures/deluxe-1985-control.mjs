// SPDX-License-Identifier: GPL-3.0-only
// Necessary numeric outcomes for the Original (Deluxe 1985) Control Table,
// crash speed modifiers, starting HC bounds, aero reductions, off-road
// handling rules, and car-trailer tire loss.
// Columns run handling +3 through -6; 0 = safe, 7 = automatic loss.

export const DELUXE_CONTROL_ORACLE = Object.freeze({
  id: "deluxe-1985.control.1",
  profile: "deluxe-1985",
  profileVersion: 1,
  columns: Object.freeze([3, 2, 1, 0, -1, -2, -3, -4, -5, -6]),
  printedPages: Object.freeze([2, 9, 10, 12, 13, 28, 32, 41, 43, 57, 58])
});

// [lowerMph, upperMph, crashModifier, targetsForHC3ToMinus6]
export const DELUXE_CONTROL_ROWS = Object.freeze([
  Object.freeze([5, 10, -2, Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])]),
  Object.freeze([15, 20, -2, Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 2, 2])]),
  Object.freeze([25, 30, -2, Object.freeze([0, 0, 0, 0, 0, 0, 2, 3, 4, 4])]),
  Object.freeze([35, 40, 0, Object.freeze([0, 0, 0, 0, 0, 2, 2, 3, 4, 5])]),
  Object.freeze([45, 50, 1, Object.freeze([0, 0, 0, 0, 0, 2, 2, 3, 4, 6])]),
  Object.freeze([55, 60, 1, Object.freeze([0, 0, 0, 0, 0, 2, 3, 4, 5, 6])]),
  Object.freeze([65, 70, 2, Object.freeze([0, 0, 0, 0, 2, 2, 3, 4, 5, 7])]),
  Object.freeze([75, 80, 2, Object.freeze([0, 0, 0, 0, 2, 3, 4, 5, 6, 7])]),
  Object.freeze([85, 90, 3, Object.freeze([0, 0, 0, 0, 2, 3, 4, 5, 7, 7])]),
  Object.freeze([95, 100, 3, Object.freeze([0, 0, 0, 0, 3, 4, 5, 6, 7, 7])]),
  Object.freeze([105, 110, 4, Object.freeze([0, 0, 0, 2, 3, 4, 5, 6, 7, 7])]),
  Object.freeze([115, 120, 4, Object.freeze([0, 0, 0, 2, 3, 4, 5, 7, 7, 7])]),
  Object.freeze([125, 130, 5, Object.freeze([0, 0, 0, 3, 4, 5, 6, 7, 7, 7])]),
  Object.freeze([135, 140, 5, Object.freeze([0, 0, 2, 3, 4, 5, 7, 7, 7, 7])]),
  Object.freeze([145, 150, 6, Object.freeze([0, 0, 3, 4, 5, 6, 7, 7, 7, 7])]),
  Object.freeze([155, 160, 6, Object.freeze([0, 0, 3, 4, 5, 7, 7, 7, 7, 7])]),
  Object.freeze([165, 170, 7, Object.freeze([0, 2, 3, 4, 5, 7, 7, 7, 7, 7])]),
  Object.freeze([175, 180, 7, Object.freeze([0, 2, 3, 4, 7, 7, 7, 7, 7, 7])]),
  Object.freeze([185, 190, 8, Object.freeze([0, 2, 3, 4, 7, 7, 7, 7, 7, 7])]),
  Object.freeze([195, 200, 8, Object.freeze([2, 3, 4, 7, 7, 7, 7, 7, 7, 7])])
]);

// Speeds above 200 mph clamp to the 195-200 control row and add +1 crash modifier per 20 mph.
export const DELUXE_ABOVE_200_CASES = Object.freeze([
  Object.freeze({ speed: 205, crashModifier: 9, targets: DELUXE_CONTROL_ROWS[19][3] }),
  Object.freeze({ speed: 220, crashModifier: 9, targets: DELUXE_CONTROL_ROWS[19][3] }),
  Object.freeze({ speed: 225, crashModifier: 10, targets: DELUXE_CONTROL_ROWS[19][3] }),
  Object.freeze({ speed: 240, crashModifier: 10, targets: DELUXE_CONTROL_ROWS[19][3] }),
  Object.freeze({ speed: 260, crashModifier: 11, targets: DELUXE_CONTROL_ROWS[19][3] }),
  Object.freeze({ speed: 300, crashModifier: 13, targets: DELUXE_CONTROL_ROWS[19][3] })
]);

// [hc, reflex, expectedClamped]
export const DELUXE_STARTING_HC_CASES = Object.freeze([
  Object.freeze([-6, 0, -3]),
  Object.freeze([-4, 0, -3]),
  Object.freeze([-3, 0, -3]),
  Object.freeze([-3, 2, -1]),
  Object.freeze([0, 0, 0]),
  Object.freeze([3, 0, 3]),
  Object.freeze([3, 1, 4]),
  Object.freeze([3, 2, 5]),
  Object.freeze([4, 2, 5]),
  Object.freeze([5, 1, 5])
]);

// [speed, expectedWearChecks, expectedBailoutSpeed]
export const DELUXE_OFFROAD_CASES = Object.freeze([
  Object.freeze([0, 0, 0]),
  Object.freeze([5, 0, 0]),
  Object.freeze([10, 0, 0]),
  Object.freeze([15, 1, 0]),
  Object.freeze([30, 1, 0]),
  Object.freeze([35, 1, 5]),
  Object.freeze([50, 1, 20]),
  Object.freeze([55, 2, 25]),
  Object.freeze([80, 2, 50]),
  Object.freeze([100, 2, 70])
]);

// [input, expected]
export const DELUXE_TRAILER_TIRE_CASES = Object.freeze([
  Object.freeze([{ leftRemaining: 2, rightRemaining: 2 }, { hazard: 0, crashTable: null, handlingClass: null }]),
  Object.freeze([{ leftRemaining: 1, rightRemaining: 2, lostFirstOfPair: true }, { hazard: 1, crashTable: null, handlingClass: null }]),
  Object.freeze([{ leftRemaining: 1, rightRemaining: 2, pairLostCount: 1 }, { hazard: 1, crashTable: null, handlingClass: null }]),
  Object.freeze([{ leftRemaining: 2, rightRemaining: 1, lostSecondOfPair: true }, { hazard: 2, crashTable: null, handlingClass: null }]),
  Object.freeze([{ leftRemaining: 2, rightRemaining: 1, pairLostCount: 2 }, { hazard: 2, crashTable: null, handlingClass: null }]),
  Object.freeze([{ leftRemaining: 0, rightRemaining: 2, lostFirstOfPair: true }, { hazard: 0, crashTable: 3, handlingClass: -3 }]),
  Object.freeze([{ leftRemaining: 2, rightRemaining: 0, lostSecondOfPair: true }, { hazard: 0, crashTable: 3, handlingClass: -3 }])
]);
