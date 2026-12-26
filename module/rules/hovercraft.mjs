// SPDX-License-Identifier: GPL-3.0-only
// Pure rules for Compendium hovercraft (issue #28 Track C; Compendium 1990 pp. 12, 19-23, 29, 41, 69-71).
// Every numeric value is verified from the scanned page images. No Foundry globals.
// Remains gated behind HOVERCRAFT_OFFERED = false until live Foundry v14 checks pass on #186.
import {choice, die, finite, nonnegative} from "./validation.mjs";
import {normalizeAngle} from "./geometry.mjs";
import {crashModifier} from "./handling.mjs";
import {metalFactors} from "./metal-finish.mjs";
import {GAS_ENGINES, gasEngine, isCarEngine} from "./gasoline.mjs";
import {BOAT_PLANTS, isBoatPlant} from "./boats.mjs";
import {HELICOPTER_PLANTS, HELI_BATTERY_UNITS, isHelicopterPlant} from "./helicopters.mjs";
import {SLOPE_ARMOR_COST, STREAMLINE_COST, shapedSpaces, streamlinedTopSpeed} from "./body-options.mjs";

const rows = table => Object.freeze(Object.fromEntries(Object.entries(table).map(([key, row]) => [key, Object.freeze(row)])));
const freezeMap = table => Object.freeze(Object.fromEntries(Object.entries(table).map(([key, value]) => [key, Object.freeze(value)])));

// Explicit feature gate (matching BUSES_OFFERED / TRUCKS_OFFERED / BOATS_OFFERED).
export const HOVERCRAFT_OFFERED = false;

export const HOVERCRAFT_SOURCE = Object.freeze({publication: "compendium-2e-1990", page: 69});
export const HOVER_SKILL = Object.freeze({key: "hoverPilot", label: "Hover pilot", page: 41, publication: "compendium-2e-1990"});

// Hover Types Table (p. 69): [cost, weight, maxLoad, spaces, cargoSpaces, armorCost, armorWeight, baseHC, fanDP].
export const HOVER_BODIES = rows({
  hoverOneMan: [1500, 700, 3300, 8, 0, 11, 5, 3, 3],
  hoverSmall: [2300, 1400, 5300, 14, 0, 16, 8, 3, 3],
  hoverStandard: [3000, 2600, 7600, 20, 0, 20, 10, 3, 4],
  hoverLarge: [3800, 3700, 10500, 20, 7, 26, 13, 2, 4],
  hoverSmallCargo: [18000, 5100, 16500, 27, 14, 36, 16, 2, 5],
  hoverCargo: [27000, 7800, 24000, 27, 24, 40, 18, 1, 6]
});

export const HOVER_BODY_NAMES = Object.freeze({
  hoverOneMan: "one-seat hovercraft",
  hoverSmall: "small hovercraft",
  hoverStandard: "standard hovercraft",
  hoverLarge: "large hovercraft",
  hoverSmallCargo: "small cargo hovercraft",
  hoverCargo: "cargo hovercraft"
});

export const OVERSIZED_HOVER_BODIES = Object.freeze(["hoverSmallCargo", "hoverCargo"]);
export const isHoverBody = body => Object.hasOwn(HOVER_BODIES, body);
export const isOversizedHover = body => OVERSIZED_HOVER_BODIES.includes(body);

// Counter dimensions in feet (p. 69, 1 inch = 15 feet).
export const HOVER_DIMENSIONS_FT = freezeMap({
  hoverOneMan: {width: 7.5, length: 15},
  hoverSmall: {width: 7.5, length: 15},
  hoverStandard: {width: 7.5, length: 15},
  hoverLarge: {width: 7.5, length: 15},
  hoverSmallCargo: {width: 11.25, length: 22.5},
  hoverCargo: {width: 15, length: 30}
});

export function hoverCounterSize(body, gridDistance = 15) {
  choice(body, Object.keys(HOVER_DIMENSIONS_FT), "hovercraft body");
  finite(gridDistance, "Scene grid distance", {min: Number.EPSILON});
  const dim = HOVER_DIMENSIONS_FT[body];
  return {width: dim.width / gridDistance, height: dim.length / gridDistance};
}

// Target-size modifiers (p. 29).
export const HOVER_TARGET_SIZES = freezeMap({
  hoverOneMan: {front: -2, rear: -2, side: -1, top: 0, bedFront: 0},
  hoverSmall: {front: -1, rear: -1, side: 0, top: 0, bedFront: 0},
  hoverStandard: {front: -1, rear: -1, side: 0, top: 0, bedFront: 0},
  hoverLarge: {front: 0, rear: 0, side: 1, top: 0, bedFront: 0},
  hoverSmallCargo: {front: 1, rear: 1, side: 2, top: 0, bedFront: 0},
  hoverCargo: {front: 2, rear: 2, side: 3, top: 0, bedFront: 0}
});

// Mount equivalents for turrets, platforms and EWPs (p. 71).
export const HOVER_TURRET_CAPACITY = Object.freeze({
  hoverOneMan: 0,
  hoverSmall: 1,
  hoverStandard: 2,
  hoverLarge: 3,
  hoverSmallCargo: 4,
  hoverCargo: 4
});

// Skirt Table (p. 70): per-skirt [cost, weight, dp] for standard, heavy, extraHeavy.
export const HOVER_SKIRT_TYPES = Object.freeze(["standard", "heavy", "extraHeavy"]);
export const HOVER_SKIRTS = freezeMap({
  hoverOneMan: rows({standard: [250, 60, 12], heavy: [375, 90, 15], extraHeavy: [500, 120, 18]}),
  hoverSmall: rows({standard: [300, 80, 16], heavy: [450, 120, 20], extraHeavy: [600, 160, 24]}),
  hoverStandard: rows({standard: [400, 100, 20], heavy: [600, 150, 25], extraHeavy: [800, 200, 30]}),
  hoverLarge: rows({standard: [500, 120, 24], heavy: [750, 180, 30], extraHeavy: [1000, 240, 36]}),
  hoverSmallCargo: rows({standard: [750, 160, 28], heavy: [1125, 240, 35], extraHeavy: [1500, 320, 42]}),
  hoverCargo: rows({standard: [1000, 200, 32], heavy: [1500, 300, 40], extraHeavy: [2000, 400, 48]})
});

export const HOVER_SMALL_SKIRT_POSITIONS = Object.freeze(["front", "left", "right", "rear"]);
export const HOVER_LARGE_SKIRT_POSITIONS = Object.freeze(["front", "left", "leftBack", "right", "rightBack", "rear"]);
export const hoverSkirtPositions = body => isOversizedHover(body) ? HOVER_LARGE_SKIRT_POSITIONS : HOVER_SMALL_SKIRT_POSITIONS;

// Armor factors (plastic variants).
const ARMOR_FACTORS = rows({
  plastic: [1, 1],
  fireproof: [2, 1],
  reflective: [1.1, 1.1],
  reflectiveFireproof: [2.5, 1.1]
});

// Fan & skirt guard specifications (pp. 70-71).
export const HOVER_FAN_ARMOR = Object.freeze({cost: 10, weight: 4, maxPoints: 10});
export const HOVER_SKIRT_GUARD = Object.freeze({cost: 10, weight: 4, maxPlastic: 10, maxMetal: 2, interceptMax: 4});
export const HOVER_TURBOFAN = Object.freeze({costFactor: 0.2, accelerationBonus: 5, topSpeedBonus: 20});
export const VERTICAL_STABILIZER = Object.freeze({cost: 1000, weight: 150, spaces: 0, minSpeed: 60, maneuverReduction: 1, targetModifier: -2});

// Land and boat accessories refused on hovercraft (pp. 70-71).
export const HOVER_REFUSED_KINDS = Object.freeze({
  overdrive: "Overdrive cannot be fitted to a hovercraft.",
  heavyTransmission: "A heavy-duty transmission cannot be fitted to a hovercraft.",
  activeSuspension: "Active suspension cannot be fitted to a hovercraft.",
  brakeControl: "Anti-lock brakes cannot be fitted to a hovercraft.",
  heavyBrakes: "Heavy-duty brakes cannot be fitted to a hovercraft.",
  heavyShocks: "Heavy-duty shock absorbers cannot be fitted to a hovercraft.",
  spoiler: "Spoilers cannot be fitted to a hovercraft.",
  airdam: "Air dams cannot be fitted to a hovercraft.",
  carTopCarrier: "A car-top carrier fits only a car.",
  tireChains: "Tire chains cannot be fitted to a hovercraft.",
  wheelguard: "Wheel guards cannot be fitted to a hovercraft.",
  wheelHub: "Armored wheel hubs cannot be fitted to a hovercraft.",
  bilgePump: "Bilge pumps cannot be fitted to a hovercraft.",
  depthFinder: "Depth finders cannot be fitted to a hovercraft.",
  sonar: "Marine sonar cannot be fitted to a hovercraft.",
  seaAnchor: "Sea anchors cannot be fitted to a hovercraft."
});

export const HOVER_DEFAULT_PLANTS = Object.freeze({
  hoverOneMan: "boatSmall",
  hoverSmall: "boatMedium",
  hoverStandard: "boatLarge",
  hoverLarge: "boatLarge",
  hoverSmallCargo: "boatSuper",
  hoverCargo: "boatHeavyDuty"
});
export const hoverDefaultPlant = body => HOVER_DEFAULT_PLANTS[body] ?? "boatLarge";

// Hovercraft Power Factors Table (p. 69).
export function hoverAcceleration(power, weight, {turbofans = false} = {}) {
  nonnegative(power, "Power factors");
  finite(weight, "Weight", {min: Number.EPSILON});
  const ratio = power / weight;
  let base = 0;
  if (ratio >= 2) base = 15;
  else if (ratio >= 1) base = 10;
  else if (ratio >= 0.5) base = 5;
  else if (ratio >= 1 / 3) base = 2.5;
  if (base === 0) return 0; // Hovercraft will not lift below 1/3 PF/Weight
  return base + (turbofans ? HOVER_TURBOFAN.accelerationBonus : 0);
}

// Top speed uses car formulas (p. 69): 360 * PF / (PF + W) electric, 240 * PF / (PF + W) gas; rounded down to 2.5 mph.
export function hoverTopSpeed(power, weight, {gas = false, turbofans = false, streamlined = false} = {}) {
  nonnegative(power, "Power factors");
  finite(weight, "Weight", {min: Number.EPSILON});
  if (power === 0 || power / weight < 1 / 3) return 0;
  const factor = gas ? 240 : 360;
  let top = Math.floor(((factor * power) / (power + weight)) / 2.5) * 2.5;
  if (turbofans) top += HOVER_TURBOFAN.topSpeedBonus;
  if (streamlined) top = streamlinedTopSpeed(top);
  return top;
}

export function hoverPerformance(power, weight, options = {}) {
  const acceleration = hoverAcceleration(power, weight, options);
  const topSpeed = acceleration === 0 ? 0 : hoverTopSpeed(power, weight, options);
  return {acceleration, topSpeed};
}

// Electric range power-unit burn per 10 miles (p. 70): 200 miles at 55 mph (10 units/10 mi up to 55 mph; +2 per 10 mph faster).
export const HOVER_BATTERY_UNITS = 200;
export function hoverPowerUnitsPerTenMiles(speed) {
  nonnegative(speed, "Speed");
  if (speed <= 55) return 10;
  return 10 + Math.floor((speed - 55) / 10) * 2;
}
export function hoverElectricRange(speed, powerUnits = HOVER_BATTERY_UNITS) {
  nonnegative(powerUnits, "Power units");
  return Math.floor((powerUnits / hoverPowerUnitsPerTenMiles(speed)) * 10);
}

// Fan damage roll (p. 70, like helicopter rotors p. 38): 1-5 on 1d6 -> 1 damage, 6 -> 2 damage.
export function hoverFanDamage(roll) {
  return die(roll) === 6 ? 2 : 1;
}

// Skirt & fan loss consequences (p. 70).
export function hoverPlenumStatus({body, liftFanAlive = true, intactSkirts = null} = {}) {
  choice(body, Object.keys(HOVER_BODIES), "hovercraft body");
  const positions = hoverSkirtPositions(body);
  const alive = new Set(intactSkirts ?? positions);
  const missingSides = [];
  if (!alive.has("front")) missingSides.push("front");
  if (!alive.has("rear")) missingSides.push("rear");
  if (isOversizedHover(body)) {
    if (!alive.has("left") && !alive.has("leftBack")) missingSides.push("left");
    if (!alive.has("right") && !alive.has("rightBack")) missingSides.push("right");
  } else {
    if (!alive.has("left")) missingSides.push("left");
    if (!alive.has("right")) missingSides.push("right");
  }
  const collapsed = !liftFanAlive || missingSides.length >= 2;
  const hcPenalty = missingSides.length * 2;
  return {collapsed, missingSides, hcPenalty};
}

// Whether a top-mounted weapon can fire into the rear arc (pp. 70-71): only with 2 original thrust fans.
export const hoverTurretRearBlocked = thrustFans => thrustFans >= 3;

// Hovercraft weapon mount restrictions (p. 71).
export function hoverWeaponMountError(body, kind, mount) {
  if (!isHoverBody(body)) return "";
  if (kind === "atg" && !isOversizedHover(body) && ["left", "right", "leftBack", "rightBack"].includes(mount)) {
    return "An anti-tank gun can only be side-mounted on oversized hovercraft.";
  }
  return "";
}

// Hovercraft collision weight split (p. 71): actual weight for damage, half weight for post-collision speed & conforming.
export function hoverCollisionWeights(weight) {
  finite(weight, "Hovercraft weight", {min: Number.EPSILON});
  return {damageWeight: weight, movementWeight: weight / 2};
}

// Pure construction calculation for a hovercraft (pp. 69-71).
export function hoverDesign({
  body = "hoverStandard",
  plant = "boatLarge",
  engineMods = [],
  thrustFans = 3,
  turbofans = false,
  skirtType = "standard",
  skirts = null,
  skirtFireproof = false,
  skirtGuards = [],
  fanArmor = [],
  fanArmorType = "plastic",
  verticalStabilizer = false,
  streamlined = false,
  sloped = false,
  armor = {},
  metal = {},
  armorType = "plastic",
  metalFinish = "plain",
  crew = 1,
  turretGunner = false,
  passengers = 0,
  used = 0,
  cargoUsed = 0,
  otherWeight = 0,
  otherCost = 0,
  grasshopper = false,
  equipmentKinds = []
} = {}) {
  choice(body, Object.keys(HOVER_BODIES), "hovercraft body");
  choice(armorType, Object.keys(ARMOR_FACTORS), "armor type");
  choice(fanArmorType, Object.keys(ARMOR_FACTORS), "fan armor type");
  finite(thrustFans, "Thrust fans", {min: 2, max: 4, integer: true});
  const [metalCost] = metalFactors(metalFinish);
  const [baseCost, baseWeight, maxLoad, baseSpaces, baseCargo, armorCost, armorWeight, baseHC, fanDP] = HOVER_BODIES[body];
  for (const [value, name] of [[crew, "Crew"], [passengers, "Passengers"]]) finite(value, name, {min: 0, integer: true});
  for (const [value, name] of [[used, "Used spaces"], [cargoUsed, "Cargo spaces"], [otherWeight, "Other weight"], [otherCost, "Other cost"]]) {
    nonnegative(value, name);
  }

  const errors = [];
  const gas = isCarEngine(plant);
  const electric = isBoatPlant(plant);
  const heli = grasshopper && isHelicopterPlant(plant);
  if (!gas && !electric && !heli) errors.push(`A hovercraft requires a boat electric plant or a car combustion engine, not ${plant}.`);
  const engine = gas ? gasEngine(plant, engineMods) : null;
  if (engine) errors.push(...engine.errors);

  if (turbofans && engine && engineMods.some(mod => ["turbo", "variableTurbo", "supercharger", "turboSupercharger"].includes(mod))) {
    errors.push("Turbofans cannot be combined with turbochargers or superchargers.");
  }
  for (const kind of new Set(equipmentKinds)) {
    if (Object.hasOwn(HOVER_REFUSED_KINDS, kind)) errors.push(HOVER_REFUSED_KINDS[kind]);
  }

  const [plantCost, plantWeight, plantSpaces, plantDP, power] = engine
    ? [engine.cost, engine.weight, engine.spaces, engine.dp, engine.power]
    : electric ? BOAT_PLANTS[plant] : heli ? HELICOPTER_PLANTS[plant] : [0, 0, 0, 0, 0];

  const [costFactor, weightFactor] = ARMOR_FACTORS[armorType];
  const [fanCostFactor, fanWeightFactor] = ARMOR_FACTORS[fanArmorType];
  const slopeCost = sloped ? SLOPE_ARMOR_COST : 1;

  // Fan configuration cost/weight/HC adjustments (p. 70).
  const fanAdjust = thrustFans === 2 ? -0.1 : thrustFans === 4 ? 0.15 : 0;
  const fanHC = thrustFans === 2 ? -1 : thrustFans === 4 ? 1 : 0;
  const hullCost = baseCost * (1 + fanAdjust);
  const hullWeight = baseWeight * (1 + fanAdjust);
  const turbofanCost = turbofans ? baseCost * HOVER_TURBOFAN.costFactor : 0;

  // Skirts (p. 70): 4 on small hovers, 6 on oversized; types can be mixed.
  const positions = hoverSkirtPositions(body);
  const skirtTable = HOVER_SKIRTS[body];
  let skirtCost = 0, skirtWeight = 0;
  const skirtDPs = {};
  for (const pos of positions) {
    const type = skirts?.[pos] ?? skirtType;
    choice(type, HOVER_SKIRT_TYPES, "skirt type");
    const [sCost, sWeight, sDP] = skirtTable[type];
    skirtCost += sCost * (skirtFireproof ? 2 : 1);
    skirtWeight += sWeight;
    skirtDPs[pos] = sDP;
  }

  // Skirt guards (p. 70): max 10 plastic or 2 metal per skirt, matches hull armor type.
  let guardCost = 0, guardWeight = 0;
  if (!Array.isArray(skirtGuards)) throw new RangeError("Skirt guards must be an array.");
  if (skirtGuards.length > positions.length) errors.push("Skirt guard entries cannot exceed skirt count.");
  for (const entry of skirtGuards) {
    if (typeof entry === "number") {
      finite(entry, "Skirt guard points", {min: 0, integer: true});
      if (entry > HOVER_SKIRT_GUARD.maxPlastic) errors.push(`Plastic skirt guard cannot exceed ${HOVER_SKIRT_GUARD.maxPlastic} points per skirt.`);
      guardCost += entry * HOVER_SKIRT_GUARD.cost * costFactor;
      guardWeight += entry * HOVER_SKIRT_GUARD.weight * weightFactor;
    } else if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      const pPts = finite(entry.plastic ?? 0, "Skirt guard plastic", {min: 0, integer: true});
      const mPts = finite(entry.metal ?? 0, "Skirt guard metal", {min: 0, integer: true});
      if (pPts > 0 && mPts > 0) errors.push("Use either plastic or metal on a skirt guard.");
      if (pPts > HOVER_SKIRT_GUARD.maxPlastic) errors.push(`Plastic skirt guard cannot exceed ${HOVER_SKIRT_GUARD.maxPlastic} points per skirt.`);
      if (mPts > HOVER_SKIRT_GUARD.maxMetal) errors.push(`Metal skirt guard cannot exceed ${HOVER_SKIRT_GUARD.maxMetal} points per skirt.`);
      guardCost += pPts * HOVER_SKIRT_GUARD.cost * costFactor + mPts * HOVER_SKIRT_GUARD.cost * metalCost;
      guardWeight += pPts * HOVER_SKIRT_GUARD.weight * weightFactor + mPts * HOVER_SKIRT_GUARD.weight * 5;
    } else {
      throw new RangeError("Each skirt guard entry must be a number of plastic points or a {plastic, metal} object.");
    }
  }

  // Fan armor (p. 70): max 10 points per fan (thrust fans + 1 lift fan), cannot be metal.
  let fanArmorCost = 0, fanArmorWeight = 0;
  if (!Array.isArray(fanArmor)) throw new RangeError("Fan armor must be an array.");
  if (fanArmor.length > thrustFans + 1) errors.push("Fan armor entries cannot exceed total fans (thrust fans + lift fan).");
  for (const pts of fanArmor) {
    finite(pts, "Fan armor points", {min: 0, integer: true});
    if (pts > HOVER_FAN_ARMOR.maxPoints) errors.push(`Fan armor cannot exceed ${HOVER_FAN_ARMOR.maxPoints} points per fan.`);
    fanArmorCost += pts * HOVER_FAN_ARMOR.cost * fanCostFactor;
    fanArmorWeight += pts * HOVER_FAN_ARMOR.weight * fanWeightFactor;
  }

  // Hull armor (6 facings small, 10 facings oversized).
  const validPlaces = isOversizedHover(body)
    ? ["front", "rear", "left", "right", "top", "underbody", "leftBack", "rightBack", "topBack", "underbodyBack"]
    : ["front", "rear", "left", "right", "top", "underbody"];
  let plasticPoints = 0, metalPoints = 0;
  for (const [place, val] of Object.entries(armor)) {
    const pts = finite(val ?? 0, `Armor (${place})`, {min: 0, integer: true});
    if (pts > 0 && !validPlaces.includes(place)) errors.push(`This hovercraft cannot carry armor on ${place}.`);
    else plasticPoints += pts;
  }
  for (const [place, val] of Object.entries(metal)) {
    const pts = finite(val ?? 0, `Metal armor (${place})`, {min: 0, integer: true});
    if (pts > 0 && !validPlaces.includes(place)) errors.push(`This hovercraft cannot carry metal armor on ${place}.`);
    else metalPoints += pts;
  }
  const hullArmorCost = (plasticPoints * armorCost * costFactor + metalPoints * armorCost * metalCost) * slopeCost;
  const hullArmorWeight = plasticPoints * armorWeight * weightFactor + metalPoints * armorWeight * 5;

  const spaces = shapedSpaces(baseSpaces, {streamlined, sloped});
  const cargoSpaces = shapedSpaces(baseCargo, {streamlined, sloped});
  const streamlineCost = streamlined ? baseCost * STREAMLINE_COST : 0;
  const stabilizerCost = verticalStabilizer ? VERTICAL_STABILIZER.cost : 0;
  const stabilizerWeight = verticalStabilizer ? VERTICAL_STABILIZER.weight : 0;

  if (crew < 1) errors.push("A hovercraft requires at least one pilot.");
  const crewWeight = (crew + passengers) * 150;
  const cargoOverflow = Math.max(0, cargoUsed + passengers - cargoSpaces);
  const usedSpaces = plantSpaces + crew * 2 - (turretGunner ? 2 : 0) + used + cargoOverflow;

  const weight = Math.ceil(-1e-9 + hullWeight + plantWeight + skirtWeight + guardWeight + fanArmorWeight + hullArmorWeight + stabilizerWeight + crewWeight + otherWeight);
  const cost = Math.round(hullCost + turbofanCost + streamlineCost + plantCost + skirtCost + guardCost + fanArmorCost + hullArmorCost + stabilizerCost + otherCost);

  if (weight > maxLoad) errors.push("Maximum hovercraft load exceeded.");
  if (usedSpaces > spaces) errors.push("Hovercraft interior space exceeded.");

  const basePerf = hoverPerformance(power, weight, {gas, turbofans, streamlined: false});
  const perf = basePerf.acceleration === 0
    ? {acceleration: 0, topSpeed: 0}
    : {
        acceleration: basePerf.acceleration + (engine ? engine.acceleration : 0),
        topSpeed: streamlined
          ? streamlinedTopSpeed(basePerf.topSpeed + (engine ? engine.topSpeed : 0))
          : basePerf.topSpeed + (engine ? engine.topSpeed : 0)
      };
  if (perf.acceleration === 0) errors.push("Insufficient power to lift this hovercraft (requires at least 1/3 power factors per pound).");

  return {
    body,
    cost,
    weight,
    maxLoad,
    spaces,
    usedSpaces,
    cargoSpaces,
    cargoUsed: Math.min(cargoSpaces, cargoUsed + passengers),
    handlingClass: baseHC + fanHC,
    plantDP,
    fanDP,
    thrustFans,
    turbofans,
    verticalStabilizer,
    skirtDPs,
    rearTurretBlocked: hoverTurretRearBlocked(thrustFans),
    acceleration: perf.acceleration,
    topSpeed: perf.topSpeed,
    ...(engine ? {mpg: engine.mpg} : electric ? {powerUnits: HOVER_BATTERY_UNITS} : heli ? {powerUnits: HELI_BATTERY_UNITS} : {powerUnits: 0}),
    validPlaces,
    errors,
    valid: errors.length === 0
  };
}

// ---- Hovercraft Vector Movement, Maneuver Limits, Acceleration & Skirt Dragging (pp. 19-23) ----

export const HOVER_ALLOWED_MANEUVERS = Object.freeze(["straight", "bend", "drift", "rotate"]);
export const HOVER_NATURAL_DECELERATION = 5;

export function hoverManeuverLimit(body, kind, baseDifficulty, {flushBend = false, verticalStabilizer = false, speed = 0} = {}) {
  choice(body, Object.keys(HOVER_BODIES), "hovercraft body");
  finite(baseDifficulty, "Base maneuver difficulty", {min: 0, integer: true});
  nonnegative(Math.abs(speed), "Speed");
  if (!HOVER_ALLOWED_MANEUVERS.includes(kind)) {
    return {allowed: false, difficulty: null, reason: `Hovercraft can only perform straight, bend, drift or rotate maneuvers (not ${kind}).`};
  }
  if (kind === "straight" && baseDifficulty === 0) return {allowed: true, difficulty: 0, reason: ""};
  const stabBonus = verticalStabilizer && Math.abs(speed) >= VERTICAL_STABILIZER.minSpeed ? -VERTICAL_STABILIZER.maneuverReduction : 0;
  if (kind === "rotate") {
    return {allowed: true, difficulty: Math.max(0, 2 + stabBonus), reason: ""};
  }
  // Size restrictions apply to the base maneuver difficulty BEFORE vertical stabilizer reduction (p. 20).
  let sizeMod = 0;
  if (body === "hoverCargo") {
    if (baseDifficulty >= 3) return {allowed: false, difficulty: null, reason: "Cargo hovercraft cannot perform D3 or harder maneuvers."};
    if (baseDifficulty === 2) sizeMod = 1;
  } else if (body === "hoverSmallCargo") {
    if (baseDifficulty >= 4) return {allowed: false, difficulty: null, reason: "Small cargo hovercraft cannot perform D4 or harder maneuvers."};
    if (baseDifficulty === 3) sizeMod = 2;
  } else if (body === "hoverLarge") {
    if (baseDifficulty === 3) sizeMod = 1;
    else if (baseDifficulty >= 4) sizeMod = 2;
  } else if (body === "hoverStandard") {
    if (baseDifficulty >= 6) sizeMod = 1;
  }
  const flushMod = kind === "bend" && flushBend ? 1 : 0;
  return {allowed: true, difficulty: Math.max(0, baseDifficulty + sizeMod + flushMod + stabBonus), reason: ""};
}

// Signed smallest angle difference from `fromDeg` to `toDeg` in (-180, 180].
function signedAngleDelta(fromDeg, toDeg) {
  const diff = ((toDeg - fromDeg) % 360 + 540) % 360 - 180;
  return diff === -180 ? 180 : diff;
}

const roundUp2_5 = v => Math.ceil((v - 1e-9) / 2.5) * 2.5;

// Table lookup for Side Forward (15° steps) and Side Backward / Backward (30° steps) vector rotation (pp. 21-22).
function vectorTableRotation(ratio, step) {
  if (ratio < 1 / 5) return 0;
  if (ratio < 1 / 3) return step;
  if (ratio < 2 / 3) return step * 2;
  if (ratio < 3 / 2) return step * 3;
  if (ratio < 3) return step * 4;
  if (ratio < 5) return step * 5;
  return Infinity; // snap flush
}

function sideThrustHazard(accel) {
  if (accel <= 0) return 0;
  if (accel < 10) return 1;
  if (accel < 20) return 2;
  if (accel < 30) return 3;
  return 4;
}

// Hovercraft vector acceleration / deceleration (pp. 20-22).
// `thrustHeading`: direction of thrust (facing for forward thrust, or facing + 180° for reverse/braking thrust).
export function hoverVectorAccelerate({
  currentSpeed,
  vectorHeading,
  thrustHeading,
  acceleration,
  gradualAccumulated = 0,
  gradualOriginalSpeed = null
} = {}) {
  nonnegative(currentSpeed, "Current speed");
  nonnegative(acceleration, "Acceleration");
  finite(vectorHeading, "Vector heading");
  finite(thrustHeading, "Thrust heading");
  nonnegative(gradualAccumulated, "Gradual acceleration");

  const vHead = normalizeAngle(vectorHeading);
  const tHead = normalizeAngle(thrustHeading);
  if (acceleration === 0) {
    return {
      category: "coast",
      newSpeed: Math.max(0, currentSpeed - HOVER_NATURAL_DECELERATION),
      newVectorHeading: vHead,
      angleRotated: 0,
      hazard: 0,
      gradualAccumulated: 0,
      gradualOriginalSpeed: null
    };
  }
  if (currentSpeed === 0) {
    return {
      category: "forward",
      newSpeed: acceleration,
      newVectorHeading: tHead,
      angleRotated: 0,
      hazard: 0,
      gradualAccumulated: 0,
      gradualOriginalSpeed: null
    };
  }

  const delta = signedAngleDelta(vHead, tHead);
  const absDelta = Math.abs(delta);
  const sign = Math.sign(delta) || 1;
  const ratio = acceleration / currentSpeed;
  const baseSpeed = gradualOriginalSpeed ?? currentSpeed;
  const totalGradual = gradualAccumulated + acceleration;

  // Flush forward (0°) or flush backward (180°).
  if (absDelta < 1e-9) {
    return {category: "forward", newSpeed: currentSpeed + acceleration, newVectorHeading: vHead, angleRotated: 0, hazard: 0, gradualAccumulated: 0, gradualOriginalSpeed: null};
  }
  if (Math.abs(absDelta - 180) < 1e-9) {
    const newSpeed = Math.abs(currentSpeed - acceleration);
    const reversed = acceleration > currentSpeed;
    return {
      category: "backward",
      newSpeed,
      newVectorHeading: reversed ? tHead : vHead,
      angleRotated: reversed ? 180 : 0,
      hazard: 0,
      gradualAccumulated: 0,
      gradualOriginalSpeed: null
    };
  }

  let category, newSpeed, rotation = 0, hazard = 0, nextGradual = 0, nextOrig = null;
  if (absDelta <= 45) {
    category = "forward";
    newSpeed = currentSpeed + acceleration;
    if (ratio >= 5) {
      rotation = absDelta;
    } else if (currentSpeed > 5 * acceleration) {
      if (totalGradual > baseSpeed / 5) {
        rotation = absDelta <= 15 ? absDelta : absDelta / 2;
      } else {
        rotation = 0;
        nextGradual = totalGradual;
        nextOrig = baseSpeed;
      }
    } else {
      rotation = absDelta <= 15 ? absDelta : absDelta / 2;
    }
  } else if (absDelta <= 90) {
    category = "sideForward";
    newSpeed = roundUp2_5(Math.max(currentSpeed, acceleration) + Math.min(currentSpeed, acceleration) / 2);
    hazard = sideThrustHazard(acceleration);
    const effectiveRatio = currentSpeed > 5 * acceleration && totalGradual > baseSpeed / 5 ? totalGradual / baseSpeed : ratio;
    const rawRot = vectorTableRotation(effectiveRatio, 15);
    if (rawRot === 0 && currentSpeed > 5 * acceleration) {
      nextGradual = totalGradual;
      nextOrig = baseSpeed;
    }
    rotation = Math.min(absDelta, rawRot);
  } else if (absDelta < 135) {
    category = "sideBackward";
    newSpeed = roundUp2_5(Math.max(currentSpeed, acceleration) - Math.min(currentSpeed, acceleration) / 2);
    hazard = sideThrustHazard(acceleration);
    const effectiveRatio = currentSpeed > 5 * acceleration && totalGradual > baseSpeed / 5 ? totalGradual / baseSpeed : ratio;
    const rawRot = vectorTableRotation(effectiveRatio, 30);
    if (rawRot === 0 && currentSpeed > 5 * acceleration) {
      nextGradual = totalGradual;
      nextOrig = baseSpeed;
    }
    rotation = Math.min(absDelta, rawRot);
  } else {
    category = "backward";
    newSpeed = Math.abs(currentSpeed - acceleration);
    const effectiveRatio = currentSpeed > 5 * acceleration && totalGradual > baseSpeed / 5 ? totalGradual / baseSpeed : ratio;
    const rawRot = vectorTableRotation(effectiveRatio, 30);
    if (rawRot === 0 && currentSpeed > 5 * acceleration) {
      nextGradual = totalGradual;
      nextOrig = baseSpeed;
    }
    rotation = Math.min(absDelta, rawRot);
  }

  return {
    category,
    newSpeed,
    newVectorHeading: normalizeAngle(vHead + sign * rotation),
    angleRotated: rotation,
    hazard,
    gradualAccumulated: nextGradual,
    gradualOriginalSpeed: nextOrig
  };
}

// Emergency skirt dragging and power shutoff (p. 22).
export const HOVER_EMERGENCY_BRAKING = freezeMap({
  trailing: {extraDeceleration: 5, skirtDamage: "1d6", skirtsAffected: "trailing", underbodyDamage: "0", hazard: 3},
  trailingAndAdjacent: {extraDeceleration: 10, skirtDamage: "1d6", skirtsAffected: "trailingAndAdjacent", underbodyDamage: "0", hazard: 4},
  allSkirts: {extraDeceleration: 15, skirtDamage: "1d6", skirtsAffected: "all", underbodyDamage: "0", hazard: 6},
  powerOff: {extraDeceleration: 30, skirtDamage: "2d6", skirtsAffected: "all", underbodyDamage: "1d6", hazard: 5, spinoutHazard: 7}
});

export function hoverEmergencyBrake(mode, {spinout = false} = {}) {
  const row = HOVER_EMERGENCY_BRAKING[choice(mode, Object.keys(HOVER_EMERGENCY_BRAKING), "hover emergency brake mode")];
  return {
    mode,
    extraDeceleration: row.extraDeceleration,
    skirtDamage: row.skirtDamage,
    skirtsAffected: row.skirtsAffected,
    underbodyDamage: row.underbodyDamage,
    hazard: mode === "powerOff" && spinout ? row.spinoutHazard : row.hazard,
    dropsToGround: mode === "powerOff"
  };
}

// Crash Table 6 — Hovercraft (p. 12).
export function hoverCrashResult({dice, speed, difficulty = 3, skill = 0, modifier = 0} = {}) {
  finite(dice, "Crash roll", {min: 2, max: 12, integer: true});
  finite(speed, "Speed", {min: -300, max: 300});
  finite(difficulty, "Difficulty", {min: 0, integer: true});
  finite(skill, "Skill", {integer: true});
  finite(modifier, "Crash modifier", {integer: true});
  const total = dice + crashModifier(speed) + difficulty - 3 - skill + modifier;
  if (total <= 2) return {total, kind: "minorFishtail", squares: 1, rotateDegrees: 0, firePenalty: 0, plenumCollapsed: false};
  if (total === 3) return {total, kind: "rotate45", squares: 0, rotateDegrees: 45, firePenalty: -3, plenumCollapsed: false};
  if (total <= 5) return {total, kind: "majorFishtail", squares: 2, rotateDegrees: 0, firePenalty: -3, plenumCollapsed: false};
  if (total <= 7) return {total, kind: "rotate90", squares: 0, rotateDegrees: 90, firePenalty: -6, plenumCollapsed: false};
  if (total <= 10) return {total, kind: "spinout", squares: 0, rotateDegrees: 90, decelerationPerTurn: 5, firePenalty: null, plenumCollapsed: false};
  if (total <= 14) return {total, kind: "plenumBlowoutRoll", squares: 0, rotateDegrees: 90, decelerationPerTurn: 20, firePenalty: null, plenumCollapsed: true};
  return {total, kind: "plenumBlowoutVault", squares: 0, rotateDegrees: 0, firePenalty: null, plenumCollapsed: true};
}

// ---- Construction & Designer Integration Helpers ----

export function hoverBodyRow(body) {
  const [cost, weight, maxLoad, spaces, cargoSpaces, armorCost, armorWeight] = HOVER_BODIES[choice(body, Object.keys(HOVER_BODIES), "hovercraft body")];
  return [cost, weight, maxLoad, spaces, cargoSpaces, armorCost, armorWeight];
}

export const HOVER_LOCKED = "After the first build, a hovercraft's thrust fan count, turbofans, skirt types, fireproof skirts and vertical stabilizer cannot be changed on this vehicle; they are part of the original design.";

export const builtHovercraft = design => {
  if (!isHoverBody(design?.body)) {
    return {thrustFans: 3, turbofans: false, skirtType: "standard", skirts: {}, skirtFireproof: false, verticalStabilizer: false};
  }
  const skirtType = String(design.skirtType ?? "standard");
  const skirts = {};
  for (const pos of hoverSkirtPositions(design.body)) {
    const posType = design.skirts?.[pos];
    if (posType && posType !== skirtType) skirts[pos] = String(posType);
  }
  return {
    thrustFans: Number(design.thrustFans ?? 3),
    turbofans: Boolean(design.turbofans),
    skirtType,
    skirts,
    skirtFireproof: Boolean(design.skirtFireproof),
    verticalStabilizer: Boolean(design.verticalStabilizer)
  };
};

export const HOVER_DESIGN_FLAGS = Object.freeze(["streamlined", "sloped", "turbofans", "skirtFireproof", "verticalStabilizer"]);
const kept = (offered, current) => current === undefined || current === "" || offered.includes(current) ? [...offered] : [...offered, current];

export function hoverDesignerChoices(design = {}) {
  if (!isHoverBody(design.body)) throw new RangeError(`Not a hovercraft body: ${design.body}`);
  return {
    plant: kept([...Object.keys(BOAT_PLANTS), ...Object.keys(GAS_ENGINES)], design.plant),
    thrustFans: kept([2, 3, 4], design.thrustFans ?? 3),
    skirtType: kept([...HOVER_SKIRT_TYPES], design.skirtType ?? "standard"),
    flag: name => HOVER_DESIGN_FLAGS.includes(name) || Boolean(design[name]),
    wheels: 0
  };
}

// Neutral hovercraft accessory preset (p. 71).
export const HOVER_PRESETS = Object.freeze({
  verticalStabilizer: Object.freeze({
    name: "Vertical tail stabilizer",
    type: "component",
    img: "systems/ballistic-asphalt/assets/component.svg",
    flags: Object.freeze({"ballistic-asphalt": Object.freeze({source: Object.freeze({publication: "compendium-2e-1990", page: 71})})}),
    system: Object.freeze({kind: "verticalStabilizer", cost: 1000, weight: 150, spaces: 0, durability: Object.freeze({value: 1, max: 1})})
  })
});
