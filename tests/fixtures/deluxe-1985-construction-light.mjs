// SPDX-License-Identifier: GPL-3.0-only
// Oracle reference values for Original (Deluxe 1985) light construction,
// range table, tires, armor, cycles/sidecars/trikes, and accessories.

export const CAR_BODY_ORACLE = Object.freeze({
  allowed: Object.freeze(["subcompact", "compact", "midsize", "luxury", "wagon", "pickup", "van"]),
  disallowed: Object.freeze(["sedan", "camper", "formulaOne", "canAm", "sprint"]),
  sixWheelAllowed: Object.freeze(["pickup", "van"]),
  sixWheelDisallowed: Object.freeze(["subcompact", "compact", "midsize", "luxury", "wagon"])
});

export const LIGHT_PLANT_ORACLE = Object.freeze({
  powerUnits: 200,
  car: Object.freeze({
    car1: 80,
    car2: 90,
    car3: 100,
    car4: 100,
    car6: 120
  }),
  cycle: Object.freeze({
    cycle1: 90,
    cycle2: 100,
    cycle3: 100,
    cycle4: 100,
    cycle5: 100
  }),
  disallowedCarPlants: Object.freeze(["car5", "gas100", "cycle1"])
});

export const RANGE_TABLE_ORACLE = Object.freeze({
  anchors: Object.freeze([
    Object.freeze({ speed: 40, rate: 9 }),
    Object.freeze({ speed: 55, rate: 10 }),
    Object.freeze({ speed: 60, rate: 11 }),
    Object.freeze({ speed: 70, rate: 13 }),
    Object.freeze({ speed: 80, rate: 15 }),
    Object.freeze({ speed: 90, rate: 17 }),
    Object.freeze({ speed: 100, rate: 20 })
  ]),
  below40: Object.freeze([
    Object.freeze({ speed: 25, expected: 8 }),
    Object.freeze({ speed: 10, expected: 7 }),
    Object.freeze({ speed: 5, expected: 9 - 35 / 15 })
  ]),
  intermediate: Object.freeze([
    Object.freeze({ speed: 47.5, expected: 9.5 }),
    Object.freeze({ speed: 57.5, expected: 10.5 }),
    Object.freeze({ speed: 65, expected: 12 }),
    Object.freeze({ speed: 75, expected: 14 }),
    Object.freeze({ speed: 85, expected: 16 }),
    Object.freeze({ speed: 95, expected: 18.5 })
  ]),
  above100: Object.freeze([
    Object.freeze({ speed: 110, expected: 23 }),
    Object.freeze({ speed: 120, expected: 26 }),
    Object.freeze({ speed: 150, expected: 35 }),
    Object.freeze({ speed: 200, expected: 50 })
  ]),
  helicopter: Object.freeze([
    Object.freeze({ speed: 100, expected: 10 }),
    Object.freeze({ speed: 85, expected: 9 }),
    Object.freeze({ speed: 145, expected: 20 }),
    Object.freeze({ speed: 180, expected: 30.5 }),
    Object.freeze({ speed: 5, expected: 9 - 80 / 15 })
  ]),
  trips: Object.freeze([
    // Exact anchor multiples
    Object.freeze({ miles: 10, speed: 55, opts: {}, expectedPower: 10 }),
    Object.freeze({ miles: 100, speed: 55, opts: {}, expectedPower: 100 }),
    Object.freeze({ miles: 10, speed: 100, opts: { helicopter: true }, expectedPower: 10 }),
    // Fractional ceiling
    Object.freeze({ miles: 15, speed: 60, opts: {}, expectedPower: 17 }),
    // Minimum 1 PU for tiny trips
    Object.freeze({ miles: 0.1, speed: 40, opts: {}, expectedPower: 1 })
  ]),
  ranges: Object.freeze([
    Object.freeze({ powerUnits: 200, speed: 55, opts: {}, expectedMiles: 200 }),
    Object.freeze({ powerUnits: 200, speed: 100, opts: {}, expectedMiles: 100 }),
    Object.freeze({ powerUnits: 200, speed: 100, opts: { helicopter: true }, expectedMiles: 200 }),
    Object.freeze({ powerUnits: 200, speed: 60, opts: {}, expectedMiles: 181 }),
    Object.freeze({ powerUnits: 0, speed: 60, opts: {}, expectedMiles: 0 })
  ]),
  recharges: Object.freeze({
    minutes: 10,
    costs: Object.freeze({
      cycle: 20,
      trike: 20,
      car: 50,
      truck: 100,
      helicopter: 250
    })
  })
});

export const TIRE_ORACLE = Object.freeze({
  valid: Object.freeze([
    Object.freeze({ key: "standard", spec: { tire: "standard" }, cost: 50, weight: 30, dp: 4 }),
    Object.freeze({ key: "reinforced", spec: { tire: "reinforced" }, cost: 100, weight: 40, dp: 6 }),
    Object.freeze({ key: "resistant", spec: { tire: "resistant" }, cost: 200, weight: 50, dp: 9 }),
    Object.freeze({ key: "resistant+radial", spec: { tire: "resistant", radial: true }, cost: 500, weight: 60, dp: 8 }),
    Object.freeze({ key: "solid", spec: { tire: "solid" }, cost: 500, weight: 75, dp: 12 }),
    Object.freeze({ key: "solid+offroad", spec: { tire: "solid", offroad: true }, cost: 600, weight: 80, dp: 12 })
  ]),
  invalid: Object.freeze([
    { tire: "standard", radial: true },
    { tire: "reinforced", radial: true },
    { tire: "solid", radial: true },
    { tire: "resistant", offroad: true },
    { tire: "resistant", radial: true, offroad: true },
    { tire: "resistant", steelbelt: true },
    { tire: "solid", tireFireproof: true },
    { tire: "resistant", slick: true },
    { tire: "solid", snowTire: true },
    { tire: "plasticCore" }
  ])
});

export const ARMOR_ORACLE = Object.freeze({
  allowed: Object.freeze(["plastic", "fireproof", "reflective", "reflectiveFireproof"]),
  disallowed: Object.freeze(["metal", "radarproof", "fireproofRadarproof"]),
  repairMultipliers: Object.freeze({
    plastic: 1,
    reflective: 2,
    fireproof: 3,
    reflectiveFireproof: 4
  }),
  // Stated-formula verification (Compact LRFP = 2.5 * 13 = 32.5; Lt. Sidecar LR/LRFP = 1.1 * 5 = 5.5)
  statedFormulas: Object.freeze([
    Object.freeze({
      label: "Compact reflectiveFireproof",
      baseCost: 13,
      baseWeight: 6,
      armorType: "reflectiveFireproof",
      costPerPoint: 32.5,
      weightPerPoint: 6.6,
      points: 1,
      expectedCost: 33,
      expectedWeight: 7
    }),
    Object.freeze({
      label: "Compact reflectiveFireproof x2",
      baseCost: 13,
      baseWeight: 6,
      armorType: "reflectiveFireproof",
      costPerPoint: 32.5,
      weightPerPoint: 6.6,
      points: 2,
      expectedCost: 65,
      expectedWeight: 13
    }),
    Object.freeze({
      label: "Light sidecar reflective",
      baseCost: 5,
      baseWeight: 5,
      armorType: "reflective",
      costPerPoint: 5.5,
      weightPerPoint: 5.5,
      points: 1,
      expectedCost: 6,
      expectedWeight: 6
    }),
    Object.freeze({
      label: "Light sidecar reflectiveFireproof x3",
      baseCost: 5,
      baseWeight: 5,
      armorType: "reflectiveFireproof",
      costPerPoint: 12.5,
      weightPerPoint: 5.5,
      points: 3,
      expectedCost: 38,
      expectedWeight: 17
    })
  ])
});

export const ACCESSORY_ORACLE = Object.freeze({
  disallowedKeys: Object.freeze([
    "smartLink",
    "singleComputer",
    "precisionSingleComputer",
    "vehicleComputer",
    "rollCage",
    "safetySeat",
    "brakeControl",
    "activeSuspension",
    "decoyRamplate",
    "bumperSpikes",
    "bumperSpikesFront",
    "bumperSpikesRear",
    "armoredSearchlight"
  ]),
  allowedKeys: Object.freeze([
    "searchlight",
    "aimComputer",
    "precisionAimComputer",
    "weaponLink",
    "neuralAim",
    "ramplate",
    "brushcutter",
    "spoiler",
    "airdam",
    "wheelguard"
  ]),
  aeroCostsByArmor: Object.freeze([
    Object.freeze({ armorType: "plastic", cost: 500, weight: 100 }),
    Object.freeze({ armorType: "fireproof", cost: 1000, weight: 100 }),
    Object.freeze({ armorType: "reflective", cost: 550, weight: 110 }),
    Object.freeze({ armorType: "reflectiveFireproof", cost: 1250, weight: 110 })
  ])
});
