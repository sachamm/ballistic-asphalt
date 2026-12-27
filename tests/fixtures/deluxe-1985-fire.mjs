// SPDX-License-Identifier: GPL-3.0-only
// Original numeric oracle cases for Deluxe 1985 reflective armor, fireproof
// filtering, default flat 1d6 fire checks, optional cumulative 2d6 fire table,
// and explosive weapons list.

export const DELUXE_FIRE_ORACLE = Object.freeze({
  id: "deluxe-1985.fire.1",
  profile: "deluxe-1985",
  printedPages: Object.freeze([19, 31])
});

// [input, expected] for deluxeReflectiveDamage
export const REFLECTIVE_DAMAGE_CASES = Object.freeze([
  // Odd laser damage against intact reflective armor rounds down (floor).
  [
    { amount: 7, plastic: 10, laser: true, armorType: "reflective" },
    { effective: 3, plastic: 7, plasticLoss: 3, remaining: 0, breached: false, reflected: true, absorbedByReflective: true, absorbedByFireproof: false }
  ],
  [
    { amount: 1, plastic: 5, laser: true, armorType: "reflective" },
    { effective: 0, plastic: 5, plasticLoss: 0, remaining: 0, breached: false, reflected: true, absorbedByReflective: true, absorbedByFireproof: false }
  ],
  [
    { amount: 11, plastic: 4, laser: true, armorType: "reflective" },
    { effective: 5, plastic: 0, plasticLoss: 4, remaining: 1, breached: true, reflected: true, absorbedByReflective: false, absorbedByFireproof: false }
  ],
  [
    { amount: 9, plastic: 10, laser: true, armorType: "reflectiveFireproof" },
    { effective: 4, plastic: 6, plasticLoss: 4, remaining: 0, breached: false, reflected: true, absorbedByReflective: true, absorbedByFireproof: true }
  ],
  // Absent reflective plastic does not halve laser damage.
  [
    { amount: 9, plastic: 0, laser: true, armorType: "reflective" },
    { effective: 9, plastic: 0, plasticLoss: 0, remaining: 9, breached: true, reflected: false, absorbedByReflective: false, absorbedByFireproof: false }
  ],
  // Non-laser hits are never halved by reflective armor.
  [
    { amount: 7, plastic: 10, laser: false, armorType: "reflective" },
    { effective: 7, plastic: 3, plasticLoss: 7, remaining: 0, breached: false, reflected: false, absorbedByReflective: false, absorbedByFireproof: false }
  ]
].map(Object.freeze));

// [hit, context, expected] for deluxeFireTakes
export const FIRE_TAKES_CASES = Object.freeze([
  // Plain plastic accepts laser and flame ignition.
  [{ laser: true }, { armorType: "plastic", breached: false, plasticBefore: 10 }, true],
  [{ flamethrower: true }, { armorType: "plastic", breached: false, plasticBefore: 10 }, true],
  // Intact reflective blocks laser fire, but not flamethrower.
  [{ laser: true }, { armorType: "reflective", breached: false, plasticBefore: 10 }, false],
  [{ flamethrower: true }, { armorType: "reflective", breached: false, plasticBefore: 10 }, true],
  // Intact fireproof blocks both laser and flamethrower.
  [{ laser: true }, { armorType: "fireproof", breached: false, plasticBefore: 10 }, false],
  [{ flamethrower: true }, { armorType: "fireproof", breached: false, plasticBefore: 10 }, false],
  // Intact reflectiveFireproof blocks both.
  [{ laser: true }, { armorType: "reflectiveFireproof", breached: false, plasticBefore: 10 }, false],
  [{ flamingOil: true }, { armorType: "reflectiveFireproof", breached: false, plasticBefore: 10 }, false],
  // Breached armor or zero remaining plastic allows ignition (e.g. internal plant/FT/FOJ hits).
  [{ laser: true }, { armorType: "reflective", breached: true, plasticBefore: 4 }, true],
  [{ laser: true }, { armorType: "reflectiveFireproof", breached: true, plasticBefore: 4 }, true],
  [{ flamethrower: true }, { armorType: "fireproof", breached: true, plasticBefore: 4 }, true],
  [{ laser: true }, { armorType: "reflective", breached: false, plasticBefore: 0 }, true],
  // Non-thermal hit never triggers fire.
  [{ laser: false, thermal: false }, { armorType: "plastic", breached: true, plasticBefore: 0 }, false]
].map(Object.freeze));

// [input, expectedChance] for default flat 1d6 deluxeFireChance
export const FLAT_FIRE_CHANCE_CASES = Object.freeze([
  [{ thermalDamage: 0 }, { chance: 0, thermalChance: 0, componentChance: 0 }],
  [{ thermalDamage: 9 }, { chance: 0, thermalChance: 0, componentChance: 0 }],
  [{ thermalDamage: 10 }, { chance: 2, thermalChance: 2, componentChance: 0 }],
  [{ thermalDamage: 24 }, { chance: 2, thermalChance: 2, componentChance: 0 }],
  [{ thermalDamage: 25 }, { chance: 3, thermalChance: 3, componentChance: 0 }],
  [{ thermalDamage: 40 }, { chance: 3, thermalChance: 3, componentChance: 0 }],
  [{ thermalDamage: 0, exposedComponentHit: true, exposedComponentThermal: false }, { chance: 2, thermalChance: 0, componentChance: 2 }],
  [{ thermalDamage: 0, exposedComponentHit: true, exposedComponentThermal: true }, { chance: 4, thermalChance: 0, componentChance: 4 }],
  // Max of thermal and component chance (roll once).
  [{ thermalDamage: 25, exposedComponentHit: true, exposedComponentThermal: false }, { chance: 3, thermalChance: 3, componentChance: 2 }],
  [{ thermalDamage: 25, exposedComponentHit: true, exposedComponentThermal: true }, { chance: 4, thermalChance: 3, componentChance: 4 }]
].map(Object.freeze));

export const EXPECTED_FIRE_TABLE = Object.freeze({
  FT: Object.freeze({ modifier: 4, duration: 3 }),
  HDFT: Object.freeze({ modifier: 5, duration: 3 }),
  LL: Object.freeze({ modifier: 0, duration: 0 }),
  L: Object.freeze({ modifier: 1, duration: 0 }),
  HL: Object.freeze({ modifier: 2, duration: 0 }),
  FOJ: Object.freeze({ modifier: 3, duration: 2 }),
  HDFOJ: Object.freeze({ modifier: 3, duration: 2 }),
  PFT: Object.freeze({ modifier: 3, duration: 2 })
});

export const EXPECTED_EXPLOSIVE_WEAPONS = Object.freeze([
  "FT",
  "HDFT",
  "FOJ",
  "HDFOJ",
  "HR",
  "MR",
  "LR",
  "MNR",
  "MFR",
  "RL",
  "MML",
  "RGM",
  "WGM",
  "AT",
  "TG"
]);
