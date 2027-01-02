// SPDX-License-Identifier: GPL-3.0-only
// Pure rules for Compendium helicopters and grasshoppers (issue #28 Track C; Compendium 1990 pp. 11-12, 26-27, 29, 38, 41, 72-74, 76-77).
// Every numeric value is verified from the printed pages. No Foundry globals.
import {choice, die, finite, nonnegative} from "./validation.mjs";
import {crashModifier} from "./handling.mjs";
import {metalFactors} from "./metal-finish.mjs";
import {ARMOR as ARMOR_FACTORS} from "./armor-types.mjs";
import {CLASSIC_RULESET, isDeluxeRuleset, phasesPerTurn} from "./ruleset.mjs";
import {deluxeHelicopterCrashResult} from "./deluxe/handling.mjs";

const DELUXE_HELI_TOP_SPEEDS = Object.freeze({heliMini: 180, heliSmall: 200, heliStandard: 200, heliSuper: 200});
const DELUXE_HELI_DISALLOWED = Object.freeze(["cacr", "extraMainBlades", "extraTailBlades", "improvedTail", "maneuverFoils", "retractableLandingGear", "rotorArmor", "mainRotorArmor", "tailRotorArmor", "bombRack", "weaponWings", "weaponWingSize", "rotorCamera"]);
const DELUXE_HELI_ARMOR_TYPES = Object.freeze(["plastic", "fireproof", "reflective", "reflectiveFireproof"]);
const DELUXE_GRASSHOPPER_BODIES = Object.freeze(["midsize", "luxury"]);

const rows = table => Object.freeze(Object.fromEntries(Object.entries(table).map(([key, row]) => [key, Object.freeze(row)])));
const freezeMap = table => Object.freeze(Object.fromEntries(Object.entries(table).map(([key, value]) => [key, Object.freeze(value)])));

export const HELICOPTERS_OFFERED = true;

export const HELICOPTER_SOURCE = Object.freeze({publication: "compendium-2e-1990", page: 72});
export const HELICOPTER_SKILL = Object.freeze({key: "helicopterPilot", label: "Helicopter pilot", page: 41, publication: "compendium-2e-1990"});

// Helicopter Body Types Table (p. 72): [cost, weight, spaces, cargoSpaces, baseHC, mainRotorDP, tailRotorDP, armorCost, armorWeight].
export const HELICOPTER_BODIES = rows({
  heliOneMan: [10000, 500, 13, 0, 3, 3, 3, 16, 8],
  heliSmall: [20000, 800, 19, 0, 2, 5, 3, 20, 10],
  heliStandard: [40000, 1200, 24, 6, 2, 6, 4, 30, 14],
  heliTransport: [80000, 2000, 24, 17, 1, 8, 4, 35, 17]
});

export const HELICOPTER_BODY_NAMES = Object.freeze({
  heliOneMan: "one-seat helicopter",
  heliSmall: "small helicopter",
  heliStandard: "standard helicopter",
  heliTransport: "transport helicopter"
});

export const isHelicopterBody = body => Object.hasOwn(HELICOPTER_BODIES, body);

// Helicopter Power Plants Table (p. 72): [cost, weight, spaces, dp, power].
export const HELICOPTER_PLANTS = rows({
  heliMini: [10000, 2500, 8, 16, 5000],
  heliSmall: [15000, 3000, 10, 20, 8000],
  heliStandard: [20000, 3500, 13, 26, 14000],
  heliSuper: [25000, 4000, 16, 32, 20000]
});
export const isHelicopterPlant = key => Object.hasOwn(HELICOPTER_PLANTS, key);

// Counter dimensions in feet (1 inch = 15 feet).
export const HELICOPTER_DIMENSIONS_FT = freezeMap({
  heliOneMan: {width: 7.5, length: 15},
  heliSmall: {width: 7.5, length: 15},
  heliStandard: {width: 11.25, length: 22.5},
  heliTransport: {width: 15, length: 30}
});

export function helicopterCounterSize(body, gridDistance = 15) {
  choice(body, Object.keys(HELICOPTER_DIMENSIONS_FT), "helicopter body");
  finite(gridDistance, "Scene grid distance", {min: Number.EPSILON});
  const dim = HELICOPTER_DIMENSIONS_FT[body];
  return {width: dim.width / gridDistance, height: dim.length / gridDistance};
}

// Target-size modifiers (p. 29):
// One-Man & Small: -1 from front/back, +1 everywhere else (side, top, bottom).
// Standard & Transport: 0 from front/back, +2 from top, bottom or side.
export const HELICOPTER_TARGET_SIZES = freezeMap({
  heliOneMan: {front: -1, rear: -1, side: 1, top: 1, underbody: 1, bedFront: 0},
  heliSmall: {front: -1, rear: -1, side: 1, top: 1, underbody: 1, bedFront: 0},
  heliStandard: {front: 0, rear: 0, side: 2, top: 2, underbody: 2, bedFront: 0},
  heliTransport: {front: 0, rear: 0, side: 2, top: 2, underbody: 2, bedFront: 0}
});

// Specific helicopter target modifiers (pp. 29, 38, 73).
export const HELICOPTER_PART_MODIFIERS = Object.freeze({
  rotor: -6,
  skid: -8,
  winchCable: -8,
  pontoon: -3,
  skidStretcher: -3,
  landingGearWheel: -6
});

// Rotor wash cloud dispersal radius in inches (p. 73; doubled directly below helicopter).
export const HELICOPTER_CLOUD_DISPERSAL = Object.freeze({
  heliOneMan: 0,
  heliSmall: 1,
  heliStandard: 2,
  heliTransport: 2
});

// Skids DP (p. 73): standard equipment, 0 cost/weight/spaces.
export const HELICOPTER_SKID_DP = Object.freeze({
  heliOneMan: 8,
  heliSmall: 8,
  heliStandard: 12,
  heliTransport: 12
});

// Turret capacity (p. 72: bottom-mounted only; standard turret sizes by body class).
export const HELICOPTER_TURRET_CAPACITY = Object.freeze({
  heliOneMan: 1,
  heliSmall: 2,
  heliStandard: 3,
  heliTransport: 4
});

// Helicopter accessory specifications (pp. 72-73).
export const HELICOPTER_ACCESSORIES = freezeMap({
  stowaway: {cost: 1000, cargoSpaces: 13, breakdownMinutes: 15},
  bombBay: {cost: 1000, weight: 100, spaces: 1},
  cacr: {costFactor: 0.2, weight: 400, spaces: 2, maxSpeed: 250, hcBonus: 1, maxHC: 3, stealthHearingInches: 6, normalHearingInches: 12},
  extraMainBlade: {cost: 1000, weight: 200, dpBonus: 1, maxExtra: 3},
  extraTailBlade: {cost: 250, weight: 50, dpBonus: 1, maxExtra: 3},
  improvedTail: {costFactor: 0.2, weightFactor: 0.2, minSpeed: 60, hazardReduction: 1},
  maneuverFoil: {costArmorMult: 25, weightArmorMult: 10, minSpeed: 60, maxEffectiveSets: 2},
  personalParachute: {cost: 200, ge: 2, weight: 20, dp: 4, minAltitude: 20, openAfter: 16, brakeDistance: 4, flamethrowerMod: 3},
  pontoons: {cost: 500, weight: 50, spaces: 0, dp: 7, sinkTakeoffTurns: 3, fullySubmergedTurns: 10, targetMod: -3},
  retractableLandingGear: {cost: 1500, weight: 150, spaces: 2, wheels: 3, wheelDP: 6, speedBonus: 10, targetMod: -6},
  rotorArmor: {maxPoints: 10, mainCostFactor: 2, tailCostFactor: 1.5, weightFactor: 0.5, mainRepairFactor: 3, tailRepairFactor: 2},
  skidStretcher: {cost: 300, weight: 25, spaces: 0, dp: 2, targetMod: -3},
  vehicularParachute: {cost: 1500, weight: 150, spaces: 3, dp: 4, maxWeight: 2000, minAltitude: 30, openAfter: 20, flamethrowerMod: 4},
  winch: {cost: 500, weight: 100, spaces: 1, dp: 1, cableLengthInches: 6, cableDP: 10, maxLoad: 4000, payoutPerSec: 1}
});

// Land/boat accessories refused on helicopters (p. 73).
export const HELICOPTER_REFUSED_KINDS = Object.freeze({
  wheelguard: "Wheel guards cannot be fitted to a helicopter.",
  wheelHub: "Armored wheel hubs cannot be fitted to a helicopter.",
  overdrive: "Overdrive cannot be fitted to a helicopter.",
  heavyTransmission: "A heavy-duty transmission cannot be fitted to a helicopter.",
  activeSuspension: "Active suspension cannot be fitted to a helicopter.",
  brakeControl: "Anti-lock brakes cannot be fitted to a helicopter.",
  heavyBrakes: "Heavy-duty brakes cannot be fitted to a helicopter.",
  heavyShocks: "Heavy-duty shock absorbers cannot be fitted to a helicopter.",
  spoiler: "Spoilers cannot be fitted to a helicopter.",
  airdam: "Air dams cannot be fitted to a helicopter.",
  carTopCarrier: "A car-top carrier fits only a car.",
  tireChains: "Tire chains cannot be fitted to a helicopter.",
  lightTireChains: "Tire chains cannot be fitted to a helicopter.",
  bilgePump: "Bilge pumps cannot be fitted to a helicopter.",
  depthFinder: "Depth finders cannot be fitted to a helicopter.",
  seaAnchor: "Sea anchors cannot be fitted to a helicopter."
});

// Grasshopper convertible helicopter rules (p. 74).
export const GRASSHOPPER_SPEC = Object.freeze({
  cost: 15000,
  extraPlantSpaces: 1,
  allowedBodies: Object.freeze(["midsize", "sedan", "luxury", "hoverSmall", "hoverStandard", "dinghy", "speedboat", "trikeLight", "trikeMedium"]),
  allowedPlants: Object.freeze(["heliMini", "heliSmall"]),
  airHC: 2,
  mainRotorDP: 5,
  tailRotorDP: 3,
  rotorTargetMod: -6,
  deployTurns: 1,
  warmupTurns: 3
});

export const isGrasshopperEligibleBody = body => GRASSHOPPER_SPEC.allowedBodies.includes(body);

// Helicopter-specific aircraft weapons and anti-aircraft missile (pp. 76-77).
export const AIRCRAFT_WEAPONS = freezeMap({
  bomb: {name: "Aerial bomb", toHit: 9, damage: "4d6", dp: 2, cost: 100, weight: 100, spaces: 1, shots: 1, aircraftOnly: true},
  clusterBomb: {name: "Cluster bomb", toHit: 9, damage: "2d6", burstDamage: "2d6", burstRadius: 3, outerDamage: "1d6", outerRadius: 5, dp: 2, cost: 200, weight: 150, spaces: 1, shots: 1, aircraftOnly: true},
  sam: {name: "Anti-aircraft missile", toHitAir: 6, toHitGround: 11, damage: "4d6", dp: 3, cost: 500, weight: 150, spaces: 1, shots: 1, burst: true, aircraftOnly: false}
});

// Untrained characters cannot even start or fly a helicopter (pp. 27, 41).
export function helicopterPilotRefusal(skillLevel) {
  finite(skillLevel, "Helicopter pilot skill", {min: -1, integer: true});
  if (skillLevel < 0) return "Operating a helicopter requires the Helicopter Pilot skill at base level (0) or higher.";
  return "";
}

// Helicopter acceleration & top speed (p. 72).
export function helicopterAcceleration(power, weight) {
  nonnegative(power, "Power factors");
  finite(weight, "Weight", {min: Number.EPSILON});
  if (power < weight) return 0; // Underpowered: will not lift off
  return power >= 1.5 * weight ? 10 : 5;
}

export function helicopterTopSpeed(power, weight, {cacr = false, gearRetracted = false, plant = null, ruleset = CLASSIC_RULESET} = {}) {
  nonnegative(power, "Power factors");
  finite(weight, "Weight", {min: Number.EPSILON});
  if (power < weight) return 0;
  if (isDeluxeRuleset(ruleset)) {
    const resolvedPlant = plant ?? Object.keys(DELUXE_HELI_TOP_SPEEDS).find(key => HELICOPTER_PLANTS[key][4] === power) ?? null;
    if (resolvedPlant && Object.hasOwn(DELUXE_HELI_TOP_SPEEDS, resolvedPlant)) {
      const plantPower = HELICOPTER_PLANTS[resolvedPlant][4];
      if (weight > plantPower) return 0;
      return DELUXE_HELI_TOP_SPEEDS[resolvedPlant];
    }
  }
  let top = Math.floor(((300 * power) / (power + weight)) / 2.5) * 2.5;
  if (gearRetracted) top += HELICOPTER_ACCESSORIES.retractableLandingGear.speedBonus;
  if (cacr) top = Math.min(HELICOPTER_ACCESSORIES.cacr.maxSpeed, top);
  return top;
}

export function helicopterPerformance(power, weight, options = {}) {
  const acceleration = helicopterAcceleration(power, weight);
  const topSpeed = acceleration === 0 ? 0 : helicopterTopSpeed(power, weight, options);
  return {acceleration, topSpeed};
}

// Helicopter power-unit consumption rate (p. 72): (PU * currentSpeed) / (20000 * (maxSpeed / 100)).
export const HELI_BATTERY_UNITS = 200;
export function helicopterPowerConsumption({powerUnits = HELI_BATTERY_UNITS, currentSpeed, maxSpeed}) {
  nonnegative(powerUnits, "Power units");
  nonnegative(currentSpeed, "Current speed");
  finite(maxSpeed, "Maximum speed", {min: Number.EPSILON});
  return (powerUnits * currentSpeed) / (20000 * (maxSpeed / 100));
}

// Winch reel-in speed in inches/second (p. 73).
export function winchReelSpeed(loadWeight) {
  nonnegative(loadWeight, "Winch load weight");
  if (loadWeight > HELICOPTER_ACCESSORIES.winch.maxLoad) return 0;
  if (loadWeight < 1000) return 1;
  if (loadWeight < 2000) return 0.5;
  return 0.25;
}

// Rotor hit damage roll (p. 38): 1-5 -> 1 damage, 6 -> 2 damage.
export function rotorHitDamage(roll) {
  return die(roll) === 6 ? 2 : 1;
}

// Helicopter weapon mount restrictions (pp. 72-73).
export function helicopterWeaponMountError(body, kind, mount) {
  if (!isHelicopterBody(body)) {
    if (kind === "bomb" || kind === "clusterBomb") return "Bombs and cluster bombs can only be carried by aircraft.";
    return "";
  }
  if (mount === "top" || mount === "topBack" || mount === "turretBack") {
    return "Helicopters cannot mount weapons or turrets on top due to the main rotor; turrets mount on the underbody.";
  }
  return "";
}

// Pure construction calculation for a helicopter (pp. 72-73; Deluxe 1985 pp. 48-50).
export function helicopterDesign(options = {}) {
  const deluxe = isDeluxeRuleset(options.ruleset ?? CLASSIC_RULESET);
  const {
    body = "heliSmall",
    plant = "heliSmall",
    stowaway = false,
    cacr = false,
    extraMainBlades = 0,
    extraTailBlades = 0,
    improvedTail = false,
    maneuverFoils = 0,
    pontoons = false,
    retractableLandingGear = false,
    mainRotorArmor = 0,
    tailRotorArmor = 0,
    weaponWingSize = 0,
    wingArmor = 0,
    armor = {},
    metal = {},
    armorType = "plastic",
    metalFinish = "plain",
    crew = 1,
    turretGunner = false,
    passengers = 0,
    used = 0,
    cargoUsed = 0,
    backWeaponSpaces = 0,
    sideBottomCargoSpaces = 0,
    otherWeight = 0,
    otherCost = 0,
    equipmentKinds = []
  } = options;
  choice(body, Object.keys(HELICOPTER_BODIES), "helicopter body");
  choice(armorType, Object.keys(ARMOR_FACTORS), "armor type");
  const [metalCost, metalWeight] = metalFactors(metalFinish);
  const [baseCost, baseWeight, baseSpaces, baseCargo, baseHC, baseMainDP, baseTailDP, armorCost, armorWeight] = HELICOPTER_BODIES[body];

  for (const [val, name] of [[crew, "Crew"], [passengers, "Passengers"], [extraMainBlades, "Extra main rotor blades"], [extraTailBlades, "Extra tail rotor blades"], [maneuverFoils, "Maneuver foil sets"], [mainRotorArmor, "Main rotor armor"], [tailRotorArmor, "Tail rotor armor"]]) {
    finite(val, name, {min: 0, integer: true});
  }
  for (const [val, name] of [[used, "Used spaces"], [cargoUsed, "Cargo spaces"], [backWeaponSpaces, "Back weapon spaces"], [sideBottomCargoSpaces, "Side/bottom cargo weapon spaces"], [otherWeight, "Other weight"], [otherCost, "Other cost"]]) {
    nonnegative(val, name);
  }

  const errors = [];
  if (!isHelicopterPlant(plant)) errors.push(`A helicopter requires a helicopter power plant, not ${plant}.`);
  const [plantCost, plantWeight, plantSpaces, plantDP, power] = isHelicopterPlant(plant) ? HELICOPTER_PLANTS[plant] : [0, 0, 0, 0, 0];

  if (stowaway && body !== "heliOneMan") errors.push("Only a one-seat helicopter can be built with a collapsible kit.");
  if (extraMainBlades > HELICOPTER_ACCESSORIES.extraMainBlade.maxExtra) errors.push("At most 3 extra main rotor blades can be added (5 blades total).");
  if (extraTailBlades > HELICOPTER_ACCESSORIES.extraTailBlade.maxExtra) errors.push("At most 3 extra stabilizing rotor blades can be added (5 blades total).");
  if (cacr && extraTailBlades > 0) errors.push("A coaxial counter-rotating blade system has no separate tail rotor; match extra blades on the main rotors.");
  if (pontoons && retractableLandingGear) errors.push("Pontoons and retractable landing gear cannot be combined.");
  if (retractableLandingGear && equipmentKinds.includes("skidStretcher")) {
    errors.push("Skid stretchers require skids and cannot be mounted with retractable landing gear.");
  }
  if (mainRotorArmor > HELICOPTER_ACCESSORIES.rotorArmor.maxPoints) errors.push("Main rotor armor cannot exceed 10 points.");
  if (tailRotorArmor > HELICOPTER_ACCESSORIES.rotorArmor.maxPoints) errors.push("Stabilizing rotor armor cannot exceed 10 points.");
  if (cacr && tailRotorArmor > 0) errors.push("Apply rotor armor to main rotors on a coaxial counter-rotating blade system.");

  if (deluxe) {
    if (!DELUXE_HELI_ARMOR_TYPES.includes(armorType)) errors.push(`Armor type "${armorType}" is not available in Original (Deluxe 1985).`);
    if (cacr) errors.push("Coaxial counter-rotating rotors are not available in Original (Deluxe 1985).");
    if (extraMainBlades > 0 || extraTailBlades > 0) errors.push("Extra rotor blades are not available in Original (Deluxe 1985).");
    if (improvedTail) errors.push("Improved tail assemblies are not available in Original (Deluxe 1985).");
    if (maneuverFoils > 0) errors.push("Maneuver foils are not available in Original (Deluxe 1985).");
    if (retractableLandingGear) errors.push("Retractable landing gear is not available in Original (Deluxe 1985).");
    if (mainRotorArmor > 0 || tailRotorArmor > 0) errors.push("Rotor armor is not available in Original (Deluxe 1985).");
    if (weaponWingSize || wingArmor > 0) errors.push("Weapon wings are not available in Original (Deluxe 1985).");
    for (const kind of new Set(equipmentKinds)) {
      if (DELUXE_HELI_DISALLOWED.includes(kind)) errors.push(`Helicopter accessory "${kind}" is not available in Original (Deluxe 1985).`);
    }
  }
  for (const kind of new Set(equipmentKinds)) {
    if (Object.hasOwn(HELICOPTER_REFUSED_KINDS, kind)) errors.push(HELICOPTER_REFUSED_KINDS[kind]);
  }

  const [costFactor, weightFactor] = ARMOR_FACTORS[armorType];

  // Hull armor (6 standard facings; mixing plastic and metal is not allowed on p. 72).
  const validPlaces = ["front", "rear", "left", "right", "top", "underbody"];
  let plasticPoints = 0, metalPoints = 0;
  for (const [place, val] of Object.entries(armor)) {
    const pts = finite(val ?? 0, `Armor (${place})`, {min: 0, integer: true});
    if (pts > 0 && !validPlaces.includes(place)) errors.push(`A helicopter cannot carry armor on ${place}.`);
    else plasticPoints += pts;
  }
  for (const [place, val] of Object.entries(metal)) {
    const pts = finite(val ?? 0, `Metal armor (${place})`, {min: 0, integer: true});
    if (pts > 0 && !validPlaces.includes(place)) errors.push(`A helicopter cannot carry metal armor on ${place}.`);
    else metalPoints += pts;
  }
  if (deluxe && metalPoints > 0) errors.push("Metal armor is not available in Original (Deluxe 1985).");
  if (plasticPoints > 0 && metalPoints > 0) errors.push("Helicopters cannot mix plastic and metal armor types.");
  const hullArmorCost = plasticPoints * armorCost * costFactor + metalPoints * armorCost * metalCost;
  const hullArmorWeight = plasticPoints * armorWeight * weightFactor + metalPoints * armorWeight * metalWeight;

  // Accessories cost, weight, spaces & HC.
  const stowawayCost = stowaway ? HELICOPTER_ACCESSORIES.stowaway.cost : 0;
  const cacrCost = cacr ? baseCost * HELICOPTER_ACCESSORIES.cacr.costFactor : 0;
  const cacrWeight = cacr ? HELICOPTER_ACCESSORIES.cacr.weight : 0;
  const cacrSpaces = cacr ? HELICOPTER_ACCESSORIES.cacr.spaces : 0;

  // Extra blades: if combined with CACR, blades must be added to both main rotors (2x main blade cost/weight).
  const bladeMult = cacr ? 2 : 1;
  const bladesCost = extraMainBlades * bladeMult * HELICOPTER_ACCESSORIES.extraMainBlade.cost + extraTailBlades * HELICOPTER_ACCESSORIES.extraTailBlade.cost;
  const bladesWeight = extraMainBlades * bladeMult * HELICOPTER_ACCESSORIES.extraMainBlade.weight + extraTailBlades * HELICOPTER_ACCESSORIES.extraTailBlade.weight;

  const tailCost = improvedTail ? baseCost * HELICOPTER_ACCESSORIES.improvedTail.costFactor : 0;
  const tailWeight = improvedTail ? baseWeight * HELICOPTER_ACCESSORIES.improvedTail.weightFactor : 0;

  const foilCostPerSet = HELICOPTER_ACCESSORIES.maneuverFoil.costArmorMult * armorCost * (metalPoints > 0 ? metalCost : costFactor);
  const foilWeightPerSet = HELICOPTER_ACCESSORIES.maneuverFoil.weightArmorMult * armorWeight * (metalPoints > 0 ? metalWeight : weightFactor);
  const foilsCost = maneuverFoils * foilCostPerSet;
  const foilsWeight = maneuverFoils * foilWeightPerSet;

  const pontoonCost = pontoons ? HELICOPTER_ACCESSORIES.pontoons.cost : 0;
  const pontoonWeight = pontoons ? HELICOPTER_ACCESSORIES.pontoons.weight : 0;

  const gearCost = retractableLandingGear ? HELICOPTER_ACCESSORIES.retractableLandingGear.cost : 0;
  const gearWeight = retractableLandingGear ? HELICOPTER_ACCESSORIES.retractableLandingGear.weight : 0;
  const gearSpaces = retractableLandingGear ? HELICOPTER_ACCESSORIES.retractableLandingGear.spaces : 0;

  // Rotor armor (cannot be metal; matches plastic armor type).
  const rotorArmorCost = (mainRotorArmor * HELICOPTER_ACCESSORIES.rotorArmor.mainCostFactor * (cacr ? 2 : 1) + tailRotorArmor * HELICOPTER_ACCESSORIES.rotorArmor.tailCostFactor) * armorCost * costFactor;
  const rotorArmorWeight = (mainRotorArmor * (cacr ? 2 : 1) + tailRotorArmor) * HELICOPTER_ACCESSORIES.rotorArmor.weightFactor * armorWeight * weightFactor;

  let handlingClass = baseHC;
  if (cacr) handlingClass = Math.min(HELICOPTER_ACCESSORIES.cacr.maxHC, handlingClass + HELICOPTER_ACCESSORIES.cacr.hcBonus);
  else if (2 + extraMainBlades >= 4 && 2 + extraTailBlades >= 4) handlingClass = Math.min(3, handlingClass + 1);

  const mainRotorDP = baseMainDP + extraMainBlades + mainRotorArmor;
  const tailRotorDP = cacr ? mainRotorDP : baseTailDP + extraTailBlades + tailRotorArmor;

  if (crew < 1) errors.push("A helicopter requires at least one pilot.");
  const crewWeight = (crew + passengers) * 150;

  // Back weapons must come from cargo space if the helicopter has cargo space (pp. 72-73).
  // Passengers follow Classic p. 51 / Compendium pp. 72-73 (crew = 2 spaces, cabin passenger = 1 space, filling cargo space first).
  const forcedCargoBack = baseCargo > 0 ? backWeaponSpaces : 0;
  const mainBack = baseCargo > 0 ? 0 : backWeaponSpaces;
  const totalCargoUsed = cargoUsed + forcedCargoBack + sideBottomCargoSpaces + passengers;
  const cargoOverflow = Math.max(0, totalCargoUsed - baseCargo);
  if (baseCargo > 0 && forcedCargoBack + sideBottomCargoSpaces > baseCargo) {
    errors.push("Cargo-mounted helicopter weapons exceed available cargo space.");
  }
  const usedSpaces = plantSpaces + cacrSpaces + gearSpaces + crew * 2 - (turretGunner ? 2 : 0) + used + mainBack + cargoOverflow;

  const rawWeight = baseWeight + plantWeight + hullArmorWeight + cacrWeight + bladesWeight + tailWeight + foilsWeight + pontoonWeight + gearWeight + rotorArmorWeight + crewWeight + otherWeight;
  const weight = deluxe ? Math.round(rawWeight) : Math.ceil(-1e-9 + rawWeight);
  const cost = Math.round(baseCost + stowawayCost + plantCost + hullArmorCost + cacrCost + bladesCost + tailCost + foilsCost + pontoonCost + gearCost + rotorArmorCost + otherCost);

  // Max loaded weight is strictly the power plant's power factors (p. 72).
  const maxLoad = power;
  if (power > 0 && weight > maxLoad) errors.push("Helicopter weight exceeds its power plant's power factors (cannot lift off).");
  if (usedSpaces > baseSpaces) errors.push("Helicopter interior space exceeded.");

  const perf = helicopterPerformance(power, weight, {cacr, gearRetracted: false, plant, ruleset: options.ruleset ?? CLASSIC_RULESET});
  const topSpeedRetracted = retractableLandingGear && perf.acceleration > 0
    ? helicopterTopSpeed(power, weight, {cacr, gearRetracted: true})
    : perf.topSpeed;

  return {
    body,
    cost,
    weight,
    maxLoad,
    spaces: baseSpaces,
    usedSpaces,
    cargoSpaces: baseCargo,
    cargoUsed: Math.min(baseCargo, totalCargoUsed),
    handlingClass,
    foilHandlingClass: maneuverFoils >= 1 ? handlingClass + 1 : handlingClass,
    foilManeuverReduction: maneuverFoils >= 2 ? 1 : 0,
    plantDP,
    mainRotorDP,
    tailRotorDP,
    skidDP: retractableLandingGear ? 0 : HELICOPTER_SKID_DP[body],
    cacr,
    improvedTail,
    maneuverFoils,
    pontoons,
    retractableLandingGear,
    stowawayCargoSpaces: stowaway ? HELICOPTER_ACCESSORIES.stowaway.cargoSpaces : 0,
    acceleration: perf.acceleration,
    topSpeed: perf.topSpeed,
    topSpeedRetracted,
    powerUnits: HELI_BATTERY_UNITS,
    validPlaces,
    errors,
    valid: errors.length === 0
  };
}

// Grasshopper conversion validation & performance (p. 74; Deluxe 1985 p. 52).
export function grasshopperSpec(options = {}) {
  const deluxe = isDeluxeRuleset(options.ruleset ?? CLASSIC_RULESET);
  const {body, plant, weight, turrets = 0, cacr = false, extraMainBlades = 0, extraTailBlades = 0, retractableLandingGear = false} = options;
  const errors = [];
  if (deluxe) {
    if (!DELUXE_GRASSHOPPER_BODIES.includes(body)) {
      errors.push(`Body "${body}" cannot be converted into a Deluxe convertible helicopter car (midsize or luxury only).`);
    }
    if (turrets > 0) errors.push("A Deluxe convertible helicopter car cannot mount turrets.");
  } else if (!isGrasshopperEligibleBody(body)) {
    errors.push(`Body ${body} cannot be made into a convertible helicopter.`);
  }
  if (!GRASSHOPPER_SPEC.allowedPlants.includes(plant)) {
    errors.push("A convertible helicopter can only use a Mini or Small Helicopter power plant.");
  }
  if (cacr) errors.push("A convertible helicopter cannot use a coaxial counter-rotating blade system.");
  if (extraMainBlades > 0 || extraTailBlades > 0) errors.push("A convertible helicopter cannot use extra rotor blades.");
  if (retractableLandingGear) errors.push("A convertible helicopter cannot use retractable landing gear.");
  const power = isHelicopterPlant(plant) ? HELICOPTER_PLANTS[plant][4] : 0;
  const airPerf = weight > 0 && power > 0 ? helicopterPerformance(power, weight, {plant, ruleset: options.ruleset ?? CLASSIC_RULESET}) : {acceleration: 0, topSpeed: deluxe && GRASSHOPPER_SPEC.allowedPlants.includes(plant) ? DELUXE_HELI_TOP_SPEEDS[plant] : 0};
  if (weight > 0 && power > 0 && airPerf.acceleration === 0) {
    errors.push("Convertible helicopter weight exceeds its helicopter power plant's power factors (cannot fly).");
  }
  const groundTopSpeed = deluxe && GRASSHOPPER_SPEC.allowedPlants.includes(plant) && (weight === 0 || weight <= power) ? DELUXE_HELI_TOP_SPEEDS[plant] : 0;
  return {
    cost: GRASSHOPPER_SPEC.cost,
    extraSpaces: GRASSHOPPER_SPEC.extraPlantSpaces,
    ...(deluxe ? {allowTurrets: false, groundAcceleration: groundTopSpeed > 0 ? 5 : 0, groundTopSpeed} : {}),
    airHC: GRASSHOPPER_SPEC.airHC,
    mainRotorDP: GRASSHOPPER_SPEC.mainRotorDP,
    tailRotorDP: GRASSHOPPER_SPEC.tailRotorDP,
    airAcceleration: airPerf.acceleration,
    airTopSpeed: airPerf.topSpeed,
    errors,
    valid: errors.length === 0
  };
}

// ---- Helicopter Flight Movement, Climb/Dive, Free-Fall, 3D Range, Crash Table 4 & Rotor Failure (pp. 11-12, 26-27, 38) ----

export const HELICOPTER_ALLOWED_MANEUVERS = Object.freeze(["straight", "dive", "coordinatedTurn", "veer", "shift", "drift", "rotate"]);
export const HELICOPTER_MAX_DIFFICULTY = 3;
export const HELICOPTER_MAX_REVERSE_SPEED = 20;
export const HELICOPTER_MAX_CLIMB_PER_TURN = 0.5;
export const HELICOPTER_MAX_REGULAR_DESCENT_PER_TURN = 0.5;
export const HELICOPTER_MAX_DIVE_ACCEL_PER_TURN = 10;

// Maps ordinary vehicle movement payload kinds to Compendium p. 26 helicopter maneuver kinds.
export function helicopterMoveKind(payload) {
  const kind = payload?.kind ?? "straight";
  if (kind === "straight") return "straight";
  if (kind === "bend") return "coordinatedTurn";
  if (kind === "swerve") return "veer";
  if (kind === "drift") return Math.abs(payload?.drift ?? 0.25) <= 0.25 ? "shift" : "drift";
  if (kind === "pivot") return "rotate";
  return kind;
}

export function helicopterManeuverLimit(kind, baseDifficulty, {speed = 0, reverse = false, maneuverFoils = 0} = {}) {
  finite(baseDifficulty, "Base maneuver difficulty", {min: 0, integer: true});
  const absSpeed = nonnegative(Math.abs(speed), "Speed");
  if (!HELICOPTER_ALLOWED_MANEUVERS.includes(kind)) {
    return {allowed: false, difficulty: null, reason: `Helicopters cannot perform ${kind} maneuvers.`};
  }
  if (kind === "straight" && baseDifficulty === 0) return {allowed: true, difficulty: 0, reason: ""};
  if (kind === "rotate" && absSpeed > HELICOPTER_MAX_REVERSE_SPEED) {
    return {allowed: false, difficulty: null, reason: "A helicopter can only rotate at 20 mph or less."};
  }
  if (reverse && absSpeed > HELICOPTER_MAX_REVERSE_SPEED) {
    return {allowed: false, difficulty: null, reason: "A helicopter cannot fly backward faster than 20 mph."};
  }
  const base = kind === "dive" || kind === "shift" ? 1 : kind === "rotate" ? 2 : kind === "drift" ? 3 : baseDifficulty;
  if (base > HELICOPTER_MAX_DIFFICULTY) {
    return {allowed: false, difficulty: null, reason: "Helicopters cannot attempt maneuvers harder than D3."};
  }
  const reverseMod = reverse ? (absSpeed >= 15 ? 2 : absSpeed >= 5 ? 1 : 0) : 0;
  const foilMod = maneuverFoils >= 2 && absSpeed > HELICOPTER_ACCESSORIES.maneuverFoil.minSpeed ? -1 : 0;
  return {allowed: true, difficulty: Math.max(0, base + reverseMod + foilMod), reason: ""};
}

// Climb & dive calculations (p. 26).
export function helicopterClimb({altitude, forwardInches, climbInches}) {
  nonnegative(altitude, "Altitude");
  nonnegative(forwardInches, "Forward movement");
  nonnegative(climbInches, "Climb distance");
  if (climbInches > HELICOPTER_MAX_CLIMB_PER_TURN + 1e-9) {
    throw new Error("A helicopter cannot climb more than 1/2\" per turn.");
  }
  const forwardSpent = climbInches * 2;
  if (forwardSpent > forwardInches + 1e-9) {
    throw new Error("Insufficient forward movement to convert into climb (1/2\" forward per 1/4\" climb).");
  }
  return {
    newAltitude: Math.round((altitude + climbInches) * 4) / 4,
    remainingForward: Math.round((forwardInches - forwardSpent) * 4) / 4
  };
}

// Distributes horizontal movement spent on a climb (2x climbInches) across remaining phases of the turn (p. 26).
export function helicopterClimbDeductions({schedule, phase, spent = 0, climbInches, ruleset = CLASSIC_RULESET}) {
  const totalPhases = phasesPerTurn(ruleset);
  finite(phase, "Phase", {min: 1, max: totalPhases, integer: true});
  nonnegative(spent, "Spent movement");
  nonnegative(climbInches, "Climb distance");
  if (climbInches > HELICOPTER_MAX_CLIMB_PER_TURN + 1e-9) {
    throw new Error("A helicopter cannot climb more than 1/2\" per turn.");
  }
  const deductions = Array(totalPhases).fill(0);
  let available = 0;
  for (let p = phase; p <= totalPhases; p++) {
    available += Math.max(0, (schedule[p - 1] ?? 0) - (p === phase ? spent : 0));
  }
  let needed = climbInches * 2;
  if (needed > available + 1e-9) {
    throw new Error("Insufficient remaining forward movement this turn to convert into climb (1/2\" forward per 1/4\" climb).");
  }
  for (let p = phase; p <= totalPhases && needed > 1e-9; p++) {
    const avail = Math.max(0, (schedule[p - 1] ?? 0) - (p === phase ? spent : 0));
    const take = Math.min(avail, needed);
    deductions[p - 1] = Math.round(take * 4) / 4;
    needed -= take;
  }
  return {deductions, available: Math.round(available * 4) / 4};
}

export function helicopterClimbDeduction(heli, phase, turnKey) {
  if (!heli || typeof heli !== "object" || !turnKey || heli.climbTurn !== turnKey || !Array.isArray(heli.climbDeductions)) return 0;
  return Number(heli.climbDeductions[phase - 1] ?? 0) || 0;
}

export function helicopterDiveStep({altitude, currentSpeed, diveSpeed = 0, altitudeDrop}) {
  nonnegative(altitude, "Altitude");
  nonnegative(currentSpeed, "Current speed");
  nonnegative(diveSpeed, "Current dive speed");
  nonnegative(altitudeDrop, "Altitude drop");
  if (Math.abs(altitudeDrop * 4 - Math.round(altitudeDrop * 4)) > 1e-9) {
    throw new Error("Dive altitude drops must use 1/4\" increments.");
  }
  // Every 0.5" dropped adds 5 mph forward speed (2.5 mph per 0.25"), capped at +10 mph dive acceleration per turn above current dive rate.
  const maxDropForTurn = (diveSpeed + HELICOPTER_MAX_DIVE_ACCEL_PER_TURN) / 10;
  if (altitudeDrop > maxDropForTurn + 1e-9) {
    throw new Error(`Dive drop (${altitudeDrop}\") exceeds maximum dive acceleration (+10 mph/turn; max drop ${maxDropForTurn}\").`);
  }
  const newDiveSpeed = Math.round(altitudeDrop * 4) * 2.5;
  const deltaDive = Math.max(0, newDiveSpeed - diveSpeed);
  return {
    newAltitude: Math.max(0, Math.round((altitude - altitudeDrop) * 4) / 4),
    newSpeed: currentSpeed + deltaDive,
    newDiveSpeed,
    hitGround: altitude - altitudeDrop <= 0
  };
}

// Pulling out of a dive (p. 26): max 1" forward -> 0.5" climb = -5 mph dive speed per turn (2.5 mph per 0.25").
export function helicopterDivePullout({altitude, currentSpeed, diveSpeed, pulloutClimb = 0.5}) {
  nonnegative(altitude, "Altitude");
  nonnegative(currentSpeed, "Current speed");
  nonnegative(diveSpeed, "Dive speed");
  nonnegative(pulloutClimb, "Pullout climb");
  if (Math.abs(pulloutClimb * 4 - Math.round(pulloutClimb * 4)) > 1e-9) {
    throw new Error("Pull-out climb must use 1/4\" increments.");
  }
  if (pulloutClimb > HELICOPTER_MAX_CLIMB_PER_TURN + 1e-9) {
    throw new Error("A diving helicopter can only put up to 1\" of movement (1/2\" climb) per turn toward pulling out.");
  }
  const reduction = Math.min(diveSpeed, Math.round(pulloutClimb * 4) * 2.5);
  const newDiveSpeed = Math.max(0, diveSpeed - reduction);
  const netDrop = newDiveSpeed / 10;
  return {
    newAltitude: Math.max(0, Math.round((altitude - netDrop) * 4) / 4),
    newSpeed: Math.max(0, currentSpeed - reduction),
    newDiveSpeed,
    levelFlight: newDiveSpeed === 0,
    hitGround: altitude - netDrop <= 0
  };
}

// Helicopter safe vs forced-crash deceleration (p. 26).
export function helicopterDecelerateCheck(deceleration) {
  nonnegative(deceleration, "Deceleration");
  if (deceleration <= 10) return {allowed: true, crashRollRequired: false};
  if (deceleration <= 15) return {allowed: true, crashRollRequired: true};
  return {allowed: false, crashRollRequired: true};
}

// Free-Fall Damage Table (p. 27): [totalDistanceInches, impactSpeedMph].
export const FREE_FALL_TABLE = Object.freeze([
  Object.freeze([2.25, 20]),
  Object.freeze([6.5, 45]),
  Object.freeze([13, 65]),
  Object.freeze([21.5, 85]),
  Object.freeze([32.25, 110]),
  Object.freeze([45, 125]),
  Object.freeze([60, 150]),
  Object.freeze([77, 170]),
  Object.freeze([96.25, 190]),
  Object.freeze([117.5, 215])
]);

export function helicopterFreeFallSpeed(altitudeInches, initialDownwardSpeed = 0) {
  nonnegative(altitudeInches, "Altitude");
  nonnegative(initialDownwardSpeed, "Initial downward speed");
  if (altitudeInches < FREE_FALL_TABLE[0][0]) return initialDownwardSpeed;
  let baseSpeed = FREE_FALL_TABLE[0][1];
  for (const [dist, speed] of FREE_FALL_TABLE) {
    if (altitudeInches >= dist - 1e-9) baseSpeed = speed;
    else break;
  }
  if (altitudeInches > FREE_FALL_TABLE.at(-1)[0]) {
    // Extrapolate +25 mph per 22" band beyond 117.5" (p. 27: "extrapolate from the chart").
    const extraBands = Math.floor((altitudeInches - FREE_FALL_TABLE.at(-1)[0]) / 22);
    baseSpeed += extraBands * 25;
  }
  return baseSpeed + initialDownwardSpeed;
}

// 3D Range Modifier & Elevation Arc Check (p. 38).
// Point-blank (+4) applies ONLY if BOTH horizontal and vertical ranges are < 1"; otherwise add their long-range (-1 per full 4") penalties.
export function helicopterRangeModifier(horizontalInches, verticalInches) {
  nonnegative(horizontalInches, "Horizontal range");
  nonnegative(verticalInches, "Vertical range");
  if (horizontalInches < 1 && verticalInches < 1) return 4;
  const hMod = horizontalInches >= 4 ? -Math.floor(horizontalInches / 4) : 0;
  const vMod = verticalInches >= 4 ? -Math.floor(verticalInches / 4) : 0;
  return hMod + vMod;
}

export function helicopterVerticalArcAllowed({horizontalInches, verticalDeltaInches, mount = "front", universalTurret = false, handWeapon = false}) {
  nonnegative(horizontalInches, "Horizontal distance");
  finite(verticalDeltaInches, "Vertical delta");
  if (handWeapon || universalTurret) return true;
  const absV = Math.abs(verticalDeltaInches);
  if (horizontalInches > absV) return true;
  // Steep shot (|vertical| >= horizontal): shooting up needs top/universal; shooting down needs underbody/bottom turret.
  if (verticalDeltaInches > 0) return mount === "top";
  if (verticalDeltaInches < 0) return mount === "underbody" || mount === "turret";
  return true;
}

// Crash Table 4 — Helicopters (pp. 11-12; Deluxe 1985 p. 51 uses 1d6).
export function helicopterCrashResult({dice, speed, difficulty = 3, skill = 0, modifier = 0, ruleset = CLASSIC_RULESET} = {}) {
  if (isDeluxeRuleset(ruleset)) return deluxeHelicopterCrashResult({dice, speed, modifier});
  finite(dice, "Crash roll", {min: 2, max: 12, integer: true});
  finite(speed, "Speed", {min: -300, max: 300});
  finite(difficulty, "Difficulty", {min: 0, integer: true});
  finite(skill, "Skill", {integer: true});
  finite(modifier, "Crash modifier", {integer: true});
  const total = dice + crashModifier(speed) + difficulty - 3 - skill + modifier;
  if (total <= 2) return {total, kind: "involuntaryDrift", altitudeLoss: 0.25, firePenalty: 0, rotorCheck: false, rotorsFail: false};
  if (total <= 5) return {total, kind: "involuntaryVeer", altitudeLoss: 0.5, firePenalty: 0, rotorCheck: false, rotorsFail: false};
  if (total <= 8) return {total, kind: "severeVeer", altitudeLoss: 1, firePenalty: -3, rotorCheck: false, rotorsFail: false};
  if (total <= 11) return {total, kind: "divingVeer", altitudeLoss: 1.5, diveSpeed: 10, firePenalty: null, rotorCheck: true, rotorsFail: false};
  if (total <= 18) return {total, kind: "spinout", altitudeLoss: 0, rotateDegrees: 90, firePenalty: null, rotorCheck: true, rotorsFail: false};
  return {total, kind: "rotorsFail", altitudeLoss: 0, firePenalty: null, rotorCheck: false, rotorsFail: true};
}

// Rotor Failure Table (p. 12).
export function rotorFailureCheck({dice, speed = 0, engineDamaged = false, rotorDamaged = false, previouslyDamaged = false} = {}) {
  finite(dice, "Rotor failure roll", {min: 2, max: 12, integer: true});
  const absSpeed = nonnegative(Math.abs(speed), "Speed");
  const speedMod = absSpeed > 200 ? 4 : absSpeed > 160 ? 3 : absSpeed > 120 ? 2 : absSpeed >= 80 ? 1 : 0;
  const total = dice + speedMod + (engineDamaged ? 1 : 0) + (rotorDamaged ? 4 : 0);
  if (total <= 7) return {total, status: "ok", failed: false};
  if (total <= 10) {
    return previouslyDamaged ? {total, status: "failed", failed: true} : {total, status: "damaged", failed: false};
  }
  return {total, status: "failed", failed: true};
}

// ---- Construction & Designer Integration Helpers ----

export function helicopterBodyRow(body) {
  const [cost, weight, spaces, cargoSpaces, , , , armorCost, armorWeight] = HELICOPTER_BODIES[choice(body, Object.keys(HELICOPTER_BODIES), "helicopter body")];
  return [cost, weight, 0, spaces, cargoSpaces, armorCost, armorWeight];
}

export const HELICOPTER_DEFAULT_PLANTS = Object.freeze({
  heliOneMan: "heliMini",
  heliSmall: "heliSmall",
  heliStandard: "heliStandard",
  heliTransport: "heliSuper"
});
export const helicopterDefaultPlant = body => HELICOPTER_DEFAULT_PLANTS[body] ?? "heliSmall";

export const HELICOPTER_LOCKED = "After the first build, a helicopter's collapsible kit, coaxial rotors, extra rotor blades, improved tail, maneuver foils, pontoons, retractable landing gear and convertible rotor system cannot be changed on this vehicle; they are part of the original design.";

export const builtHelicopter = design => isHelicopterBody(design?.body) || Boolean(design?.grasshopper) ? {
  stowaway: Boolean(design?.stowaway),
  cacr: Boolean(design?.cacr),
  extraMainBlades: Number(design?.extraMainBlades ?? 0),
  extraTailBlades: Number(design?.extraTailBlades ?? 0),
  improvedTail: Boolean(design?.improvedTail),
  ...(design.weaponWingSize ? {weaponWingSize:design.weaponWingSize,wingArmor:design.wingArmor??0} : {}),
  maneuverFoils: Number(design?.maneuverFoils ?? 0),
  pontoons: Boolean(design?.pontoons),
  retractableLandingGear: Boolean(design?.retractableLandingGear),
  grasshopper: Boolean(design?.grasshopper)
} : {
  stowaway: false, cacr: false, extraMainBlades: 0, extraTailBlades: 0,
  improvedTail: false, maneuverFoils: 0, pontoons: false, retractableLandingGear: false, grasshopper: false
};

export const HELICOPTER_DESIGN_FLAGS = Object.freeze(["stowaway", "cacr", "improvedTail", "pontoons", "retractableLandingGear"]);
const kept = (offered, current) => current === undefined || current === "" || offered.includes(current) ? [...offered] : [...offered, current];

export function helicopterDesignerChoices(design = {}, {ruleset = CLASSIC_RULESET} = {}) {
  if (!isHelicopterBody(design.body)) throw new RangeError(`Not a helicopter body: ${design.body}`);
  if (isDeluxeRuleset(ruleset)) {
    const flagAllowed = name => (name === "stowaway" ? design.body === "heliOneMan" : name === "pontoons");
    return {
      plant: kept(Object.keys(HELICOPTER_PLANTS), design.plant),
      flag: name => flagAllowed(name) || Boolean(design[name]),
      wheels: 0
    };
  }
  return {
    plant: kept(Object.keys(HELICOPTER_PLANTS), design.plant),
    flag: name => HELICOPTER_DESIGN_FLAGS.includes(name) || Boolean(design[name]),
    wheels: design.retractableLandingGear ? 3 : 0
  };
}

// Neutral helicopter weapon and accessory presets (pp. 73, 76-77, 82).
export const HELICOPTER_PRESETS = Object.freeze({
  bombRack: Object.freeze({
    name:"External bomb rack (one space)",type:"component",img:"systems/ballistic-asphalt/assets/component.svg",
    flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:82}}},
    system:{kind:"bombRack",cost:100,weight:50,spaces:0,durability:{value:1,max:1}}
  }),
  bomb: Object.freeze({
    name: "Aerial bomb",
    type: "weapon",
    img: "systems/ballistic-asphalt/assets/weapon.svg",
    flags: Object.freeze({"ballistic-asphalt": Object.freeze({source: Object.freeze({publication: "compendium-2e-1990", page: 76})})}),
    system: Object.freeze({kind: "bomb", repairClass: "rocket", mount: "underbody", damage: "4d6", toHit: 9, cost: 100, weight: 100, spaces: 1, durability: Object.freeze({value: 2, max: 2}), ammunition: Object.freeze({value: 1, max: 1}), ammoCost: 0, ammoWeight: 0, disposable: true})
  }),
  deluxeBomb: Object.freeze({
    name: "Aerial bomb (Deluxe)",
    type: "weapon",
    img: "systems/ballistic-asphalt/assets/weapon.svg",
    flags: Object.freeze({"ballistic-asphalt": Object.freeze({source: Object.freeze({publication: "deluxe-1985", page: 52})})}),
    system: Object.freeze({kind: "bomb", repairClass: "rocket", mount: "underbody", damage: "2d6", toHit: 9, cost: 100, weight: 100, spaces: 1, burst: true, burstRadius: 2, durability: Object.freeze({value: 2, max: 2}), ammunition: Object.freeze({value: 1, max: 1}), ammoCost: 0, ammoWeight: 0, disposable: true})
  }),
  clusterBomb: Object.freeze({
    name: "Cluster bomb",
    type: "weapon",
    img: "systems/ballistic-asphalt/assets/weapon.svg",
    flags: Object.freeze({"ballistic-asphalt": Object.freeze({source: Object.freeze({publication: "compendium-2e-1990", page: 76})})}),
    system: Object.freeze({kind: "clusterBomb", repairClass: "rocket", mount: "underbody", damage: "2d6", toHit: 9, cost: 200, weight: 150, spaces: 1, burst: true, burstRadius: 3, durability: Object.freeze({value: 2, max: 2}), ammunition: Object.freeze({value: 1, max: 1}), ammoCost: 0, ammoWeight: 0, disposable: true})
  }),
  sam: Object.freeze({
    name: "Anti-aircraft missile",
    type: "weapon",
    img: "systems/ballistic-asphalt/assets/weapon.svg",
    flags: Object.freeze({"ballistic-asphalt": Object.freeze({source: Object.freeze({publication: "compendium-2e-1990", page: 77})})}),
    system: Object.freeze({kind: "sam", repairClass: "rocket", mount: "front", damage: "4d6", toHit: 6, cost: 500, weight: 150, spaces: 1, burst: true, durability: Object.freeze({value: 3, max: 3}), ammunition: Object.freeze({value: 1, max: 1}), ammoCost: 0, ammoWeight: 0, disposable: true})
  }),
  bombBay: Object.freeze({
    name: "Bomb bay",
    type: "component",
    img: "systems/ballistic-asphalt/assets/component.svg",
    flags: Object.freeze({"ballistic-asphalt": Object.freeze({source: Object.freeze({publication: "compendium-2e-1990", page: 73}), alsoIn: Object.freeze([Object.freeze({publication: "deluxe-1985", page: 49})])})}),
    system: Object.freeze({kind: "bombBay", cost: 1000, weight: 100, spaces: 1, durability: Object.freeze({value: 1, max: 1})})
  }),
  skidStretcher: Object.freeze({
    name: "Skid stretcher",
    type: "component",
    img: "systems/ballistic-asphalt/assets/component.svg",
    flags: Object.freeze({"ballistic-asphalt": Object.freeze({source: Object.freeze({publication: "compendium-2e-1990", page: 73}), alsoIn: Object.freeze([Object.freeze({publication: "deluxe-1985", page: 49})])})}),
    system: Object.freeze({kind: "skidStretcher", cost: 300, weight: 25, spaces: 0, durability: Object.freeze({value: 2, max: 2})})
  }),
  winch: Object.freeze({
    name: "Rescue winch",
    type: "component",
    img: "systems/ballistic-asphalt/assets/component.svg",
    flags: Object.freeze({"ballistic-asphalt": Object.freeze({source: Object.freeze({publication: "compendium-2e-1990", page: 73}), alsoIn: Object.freeze([Object.freeze({publication: "deluxe-1985", page: 49})])})}),
    system: Object.freeze({kind: "winch", cost: 500, weight: 100, spaces: 1, durability: Object.freeze({value: 1, max: 1})})
  }),
  vehicularParachute: Object.freeze({
    name: "Cargo parachute",
    type: "component",
    img: "systems/ballistic-asphalt/assets/component.svg",
    flags: Object.freeze({"ballistic-asphalt": Object.freeze({source: Object.freeze({publication: "compendium-2e-1990", page: 73}), alsoIn: Object.freeze([Object.freeze({publication: "deluxe-1985", page: 49})])})}),
    system: Object.freeze({kind: "vehicularParachute", cost: 1500, weight: 150, spaces: 3, durability: Object.freeze({value: 4, max: 4})})
  })
});
