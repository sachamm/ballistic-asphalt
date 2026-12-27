// SPDX-License-Identifier: GPL-3.0-only
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DELUXE_BOMB_SPEC,
  DELUXE_BOMB_SCATTER_BANDS,
  deluxeBombScatterBand,
  deluxeBombScatterDirection,
  deluxeBombScatter
} from "../module/rules/deluxe/combat.mjs";
import {
  DELUXE_BOMB_SCATTER_ORACLE,
  SCATTER_BAND_CASES,
  SCATTER_DIRECTION_CASES,
  SCATTER_RESOLUTION_CASES
} from "./fixtures/deluxe-1985-bomb-scatter.mjs";

test("Deluxe 1985 bomb spec and p. 52 altitude-banded scatter formulas", () => {
  assert.equal(DELUXE_BOMB_SCATTER_ORACLE.profile, "deluxe-1985");
  assert.deepEqual(DELUXE_BOMB_SPEC, { damage: "2d6", burstRadius: 2 });
  assert.equal(DELUXE_BOMB_SCATTER_BANDS.length, 4);

  for (const [altitude, formula, dice, bonus] of SCATTER_BAND_CASES) {
    const band = deluxeBombScatterBand(altitude);
    assert.equal(band.formula, formula, `altitude ${altitude}`);
    assert.equal(band.dice, dice, `altitude ${altitude} dice`);
    assert.equal(band.bonus, bonus, `altitude ${altitude} bonus`);
  }
  assert.throws(() => deluxeBombScatterBand(0), RangeError);
  assert.throws(() => deluxeBombScatterBand(-5), RangeError);
});

test("Deluxe 1985 bomb scatter directions 1..6 including diagonal L/R resolution", () => {
  for (const [directionDie, options, expected] of SCATTER_DIRECTION_CASES) {
    assert.deepEqual(deluxeBombScatterDirection(directionDie, options), expected);
  }
  assert.throws(() => deluxeBombScatterDirection(0), RangeError);
  assert.throws(() => deluxeBombScatterDirection(7), RangeError);
  assert.throws(() => deluxeBombScatterDirection(5), RangeError);
  assert.throws(() => deluxeBombScatterDirection(6, { side: "Up" }), RangeError);
});

test("Deluxe 1985 bomb scatter resolution caps distance at release altitude", () => {
  for (const [input, expected] of SCATTER_RESOLUTION_CASES) {
    const result = deluxeBombScatter(input);
    assert.equal(result.rawDistance, expected.rawDistance);
    assert.equal(result.distance, expected.distance);
    assert.equal(result.capped, expected.capped);
    assert.deepEqual(result.offset, expected.offset);
    assert.equal(result.label, expected.label);
  }

  // Dice roll outside band range throws RangeError.
  assert.throws(() => deluxeBombScatter({ altitude: 10, diceRoll: 7, directionDie: 1 }), RangeError);
  assert.throws(() => deluxeBombScatter({ altitude: 16, diceRoll: 1, directionDie: 1 }), RangeError);
  assert.throws(() => deluxeBombScatter({ altitude: 25, diceRoll: 25, directionDie: 1 }), RangeError);
});
