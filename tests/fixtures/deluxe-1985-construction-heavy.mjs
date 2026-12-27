// SPDX-License-Identifier: GPL-3.0-only
// Oracle test fixture for Original (Deluxe 1985) heavy construction rules (pp. 37-52).
// Pure reference expectations verified against Deluxe 1985 tables and formulas.

export const DELUXE_TRUCK_TIRE_CASES = Object.freeze([
  Object.freeze({ type: "standard", cost: 150, weight: 60, dp: 6, spikeImmune: false, debrisImmune: false }),
  Object.freeze({ type: "reinforced", cost: 300, weight: 80, dp: 9, spikeImmune: false, debrisImmune: false }),
  Object.freeze({ type: "resistant", cost: 600, weight: 100, dp: 14, spikeImmune: false, debrisImmune: false }),
  Object.freeze({ type: "solid", cost: 1500, weight: 150, dp: 18, spikeImmune: true, debrisImmune: true })
]);

export const DELUXE_TRUCK_PLANT_CASES = Object.freeze([
  Object.freeze({ plant: "truckSmall", cost: 8000, weight: 2500, spaces: 8, dp: 16, maxLoad: 15000, topSpeed: 100, powerUnits: 200, rechargeCost: 100 }),
  Object.freeze({ plant: "truckMedium", cost: 10000, weight: 2800, spaces: 9, dp: 18, maxLoad: 20000, topSpeed: 100, powerUnits: 200, rechargeCost: 100 }),
  Object.freeze({ plant: "truckRegular", cost: 15000, weight: 3000, spaces: 10, dp: 20, maxLoad: 40000, topSpeed: 100, powerUnits: 200, rechargeCost: 100 }),
  Object.freeze({ plant: "truckLarge", cost: 20000, weight: 3500, spaces: 13, dp: 26, maxLoad: 60000, topSpeed: 100, powerUnits: 200, rechargeCost: 100 }),
  Object.freeze({ plant: "truckSuper", cost: 25000, weight: 4000, spaces: 16, dp: 32, maxLoad: 80000, topSpeed: 100, powerUnits: 200, rechargeCost: 100 })
]);

export const DELUXE_TRUCK_ACCEL_CASES = Object.freeze([
  Object.freeze({ speed: 0, acceleration: 2.5 }),
  Object.freeze({ speed: 10, acceleration: 2.5 }),
  Object.freeze({ speed: 22.5, acceleration: 2.5 }),
  Object.freeze({ speed: 25, acceleration: 5 }),
  Object.freeze({ speed: 60, acceleration: 5 }),
  Object.freeze({ speed: 100, acceleration: 5 })
]);

export const DELUXE_BUS_CASES = Object.freeze([
  Object.freeze({ body: "minibus", maxTurrets: 1, luxuryAllowed: true, luxuryPage: 38 }),
  Object.freeze({ body: "bus30", maxTurrets: 2, luxuryAllowed: true, luxuryPage: 46 }),
  Object.freeze({ body: "bus40", maxTurrets: 2, luxuryAllowed: true, luxuryPage: 46 })
]);

// All 7 enclosed box car trailers under Deluxe reefer math:
// cost = Math.round(cost * 1.8), spaces = spaces - Math.floor(spaces * 0.1),
// load = load - Math.floor(load * 0.1), weight = Math.round(weight * 1.15).
export const DELUXE_REEFER_TRAILER_CASES = Object.freeze([
  Object.freeze({ body: "trailerMini", cost: 360, weight: 460, load: 810, spaces: 3 }),
  Object.freeze({ body: "trailer6Van", cost: 810, weight: 1150, load: 2520, spaces: 11 }),
  Object.freeze({ body: "trailer10Van", cost: 1260, weight: 1840, load: 4230, spaces: 18 }),
  Object.freeze({ body: "trailer15Van", cost: 1800, weight: 2645, load: 6480, spaces: 27 }),
  Object.freeze({ body: "trailer20Van", cost: 2340, weight: 3220, load: 8460, spaces: 35 }),
  Object.freeze({ body: "trailer25Van", cost: 2880, weight: 3795, load: 10710, spaces: 42 }),
  Object.freeze({ body: "trailer30Van", cost: 3420, weight: 4025, load: 12690, spaces: 49 })
]);

export const DELUXE_FLATBED_TRAILER_KEYS = Object.freeze([
  "trailer6Flatbed",
  "trailer10Flatbed",
  "trailer15Flatbed",
  "trailer20Flatbed",
  "trailer25Flatbed",
  "trailer30Flatbed"
]);

export const DELUXE_HELICOPTER_PLANT_CASES = Object.freeze([
  Object.freeze({ plant: "heliMini", power: 5000, topSpeed: 180, lightWeight: 3200, lightAccel: 10, heavyWeight: 4500, heavyAccel: 5, overWeight: 5001 }),
  Object.freeze({ plant: "heliSmall", power: 8000, topSpeed: 200, lightWeight: 5000, lightAccel: 10, heavyWeight: 7000, heavyAccel: 5, overWeight: 8001 }),
  Object.freeze({ plant: "heliStandard", power: 14000, topSpeed: 200, lightWeight: 9000, lightAccel: 10, heavyWeight: 12000, heavyAccel: 5, overWeight: 14001 }),
  Object.freeze({ plant: "heliSuper", power: 20000, topSpeed: 200, lightWeight: 12000, lightAccel: 10, heavyWeight: 18000, heavyAccel: 5, overWeight: 20001 })
]);

export const DELUXE_GRASSHOPPER_CASES = Object.freeze([
  Object.freeze({
    body: "midsize",
    plant: "heliMini",
    weight: 4200,
    valid: true,
    airAcceleration: 5,
    airTopSpeed: 180,
    groundAcceleration: 5,
    groundTopSpeed: 180
  }),
  Object.freeze({
    body: "luxury",
    plant: "heliSmall",
    weight: 5000,
    valid: true,
    airAcceleration: 10,
    airTopSpeed: 200,
    groundAcceleration: 5,
    groundTopSpeed: 200
  }),
  Object.freeze({
    body: "sedan",
    plant: "heliMini",
    weight: 4200,
    valid: false
  }),
  Object.freeze({
    body: "hoverSmall",
    plant: "heliMini",
    weight: 4000,
    valid: false
  }),
  Object.freeze({
    body: "trikeMedium",
    plant: "heliMini",
    weight: 3000,
    valid: false
  }),
  Object.freeze({
    body: "midsize",
    plant: "heliStandard",
    weight: 4500,
    valid: false
  })
]);
