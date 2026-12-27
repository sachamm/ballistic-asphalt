// SPDX-License-Identifier: GPL-3.0-only
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DELUXE_ARMOR_TYPES,
  DELUXE_FIRE_TABLE,
  DELUXE_EXPLOSIVE_WEAPONS,
  isReflectiveArmor,
  isFireproofArmor,
  isDeluxeExplosiveWeapon,
  deluxeReflectiveDamage,
  deluxeFireTakes,
  deluxeThermalDamageContribution,
  deluxeFireChance,
  deluxeFlatFireCheck,
  deluxeFireTableEntry,
  deluxeCumulativeFireCheck
} from "../module/rules/deluxe/combat.mjs";
import {
  DELUXE_FIRE_ORACLE,
  REFLECTIVE_DAMAGE_CASES,
  FIRE_TAKES_CASES,
  FLAT_FIRE_CHANCE_CASES,
  EXPECTED_FIRE_TABLE,
  EXPECTED_EXPLOSIVE_WEAPONS
} from "./fixtures/deluxe-1985-fire.mjs";

test("Deluxe 1985 reflective armor halves laser damage rounding down and tracks intact absorption", () => {
  assert.equal(DELUXE_FIRE_ORACLE.profile, "deluxe-1985");
  assert.deepEqual(DELUXE_ARMOR_TYPES, ["plastic", "fireproof", "reflective", "reflectiveFireproof"]);
  assert.equal(isReflectiveArmor("reflective"), true);
  assert.equal(isReflectiveArmor("reflectiveFireproof"), true);
  assert.equal(isReflectiveArmor("fireproof"), false);
  assert.equal(isFireproofArmor("fireproof"), true);
  assert.equal(isFireproofArmor("reflectiveFireproof"), true);
  assert.equal(isFireproofArmor("reflective"), false);

  for (const [input, expected] of REFLECTIVE_DAMAGE_CASES) {
    assert.deepEqual(deluxeReflectiveDamage(input), expected);
  }
  assert.throws(() => deluxeReflectiveDamage({ amount: 5, plastic: 5, armorType: "metal" }), RangeError);
});

test("Deluxe 1985 fireTakes and thermalDamageContribution exclude intact reflective/fireproof absorption", () => {
  for (const [hit, context, expected] of FIRE_TAKES_CASES) {
    assert.equal(deluxeFireTakes(hit, context), expected);
  }

  // Intact reflective armor absorbs laser -> 0 thermalDamage.
  assert.equal(
    deluxeThermalDamageContribution({ amount: 12, laser: true, armorType: "reflective", plasticBefore: 10, breached: false }),
    0
  );
  // Intact reflectiveFireproof absorbs laser and flame -> 0 thermalDamage.
  assert.equal(
    deluxeThermalDamageContribution({ amount: 12, laser: true, armorType: "reflectiveFireproof", plasticBefore: 10, breached: false }),
    0
  );
  assert.equal(
    deluxeThermalDamageContribution({ amount: 12, thermal: true, armorType: "fireproof", plasticBefore: 10, breached: false }),
    0
  );
  // Breached reflective armor contributes halved laser damage; unarmored contributes full.
  assert.equal(
    deluxeThermalDamageContribution({ amount: 11, laser: true, armorType: "reflective", plasticBefore: 4, breached: true }),
    5
  );
  assert.equal(
    deluxeThermalDamageContribution({ amount: 11, laser: true, armorType: "reflective", plasticBefore: 0, breached: true }),
    11
  );
  // Plain plastic contributes full laser/flame damage.
  assert.equal(
    deluxeThermalDamageContribution({ amount: 15, thermal: true, armorType: "plastic", plasticBefore: 20, breached: false }),
    15
  );
});

test("Deluxe 1985 default flat 1d6 fire chance and single roll", () => {
  for (const [input, expected] of FLAT_FIRE_CHANCE_CASES) {
    assert.deepEqual(deluxeFireChance(input), expected);
  }

  // 10-24 thermal -> 2/6
  assert.equal(deluxeFlatFireCheck({ thermalDamage: 10, roll: 2 }).ignited, true);
  assert.equal(deluxeFlatFireCheck({ thermalDamage: 10, roll: 3 }).ignited, false);
  // 25+ thermal -> 3/6
  assert.equal(deluxeFlatFireCheck({ thermalDamage: 25, roll: 3 }).ignited, true);
  assert.equal(deluxeFlatFireCheck({ thermalDamage: 25, roll: 4 }).ignited, false);
  // Breached internal hit to plant/FT/FOJ with thermal/laser -> 4/6
  assert.equal(deluxeFlatFireCheck({ thermalDamage: 5, exposedComponentHit: true, exposedComponentThermal: true, roll: 4 }).ignited, true);
  assert.equal(deluxeFlatFireCheck({ thermalDamage: 5, exposedComponentHit: true, exposedComponentThermal: true, roll: 5 }).ignited, false);
  // Below threshold never ignites even on 1
  assert.equal(deluxeFlatFireCheck({ thermalDamage: 9, roll: 1 }).ignited, false);
});

test("Deluxe 1985 optional cumulative 2d6 fire table and explosive weapon list including Tank Gun", () => {
  assert.deepEqual(DELUXE_FIRE_TABLE, EXPECTED_FIRE_TABLE);
  for (const [code, expected] of Object.entries(EXPECTED_FIRE_TABLE)) {
    assert.deepEqual(deluxeFireTableEntry(code), expected, `fire table ${code}`);
  }
  assert.throws(() => deluxeFireTableEntry("MG"), RangeError);

  // Cumulative 2d6 check excludes laser absorbed by intact reflective armor and flame absorbed by intact fireproof armor.
  const cum = deluxeCumulativeFireCheck({
    hits: [
      { code: "FT", armorType: "plastic", breached: false, plasticBefore: 10 }, // +4
      { code: "HL", armorType: "reflective", breached: false, plasticBefore: 10 }, // excluded (intact reflective)
      { code: "FOJ", armorType: "fireproof", breached: false, plasticBefore: 10 }, // excluded (intact fireproof)
      { code: "PFT", armorType: "fireproof", breached: true, plasticBefore: 2 } // +3 (breached)
    ],
    ongoingModifier: 1,
    roll: 8
  });
  assert.deepEqual(cum, { added: 7, totalModifier: 8, ignited: true });

  const miss = deluxeCumulativeFireCheck({
    hits: [{ code: "LL", armorType: "plastic", breached: false, plasticBefore: 10 }],
    ongoingModifier: 0,
    roll: 2
  });
  assert.deepEqual(miss, { added: 0, totalModifier: 0, ignited: false });

  // Explosive weapons include Tank Gun (TG).
  assert.deepEqual(DELUXE_EXPLOSIVE_WEAPONS, EXPECTED_EXPLOSIVE_WEAPONS);
  assert.equal(isDeluxeExplosiveWeapon("TG"), true);
  assert.equal(isDeluxeExplosiveWeapon("RGM"), true);
  assert.equal(isDeluxeExplosiveWeapon("WGM"), true);
  assert.equal(isDeluxeExplosiveWeapon("MG"), false);
});
