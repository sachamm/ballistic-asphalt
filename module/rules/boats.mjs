// SPDX-License-Identifier: GPL-3.0-only
// Pure rules for boats and personal watercraft (issue #28, Track C; Compendium 1990 pp. 12, 23-26, 29, 40, 65-68,
// 78 and 87, written in our own words with every numeric value verified against the page images).
// Nothing here reads Foundry globals. New bodies stay gated behind BOATS_OFFERED until live Foundry checks pass (#186).
import {DECOY_PRESET} from "./torpedo-decoy.mjs";
import {choice, clamp, die, finite, nonnegative} from "./validation.mjs";
import {normalizeAngle} from "./geometry.mjs";
import {crashModifier} from "./handling.mjs";
import {metalFactors} from "./metal-finish.mjs";
import {GAS_ENGINES, gasEngine, isCarEngine} from "./gasoline.mjs";
import {HELICOPTER_PLANTS, HELI_BATTERY_UNITS, isHelicopterPlant} from "./helicopters.mjs";
import {SLOPE_ARMOR_COST, STREAMLINE_COST, shapedSpaces, streamlinedTopSpeed} from "./body-options.mjs";

const rows = table => Object.freeze(Object.fromEntries(Object.entries(table).map(([key, row]) => [key, Object.freeze(row)])));
const freezeMap = table => Object.freeze(Object.fromEntries(Object.entries(table).map(([key, value]) => [key, Object.freeze(value)])));

// Explicit feature gate (matching BUSES_OFFERED / TRUCKS_OFFERED). Stays false until live Foundry verification on #186.
export const BOATS_OFFERED = false;

export const BOAT_SOURCE = Object.freeze({publication: "compendium-2e-1990", page: 65});
export const WATERCRAFT_SOURCE = Object.freeze({publication: "compendium-2e-1990", page: 68});
export const TORPEDO_SOURCE = Object.freeze({publication: "compendium-2e-1990", page: 78});
export const AMPHIBIOUS_SOURCE = Object.freeze({publication: "compendium-2e-1990", page: 87});
export const BOAT_SKILL = Object.freeze({key: "boatPilot", label: "Boat pilot", page: 40, publication: "compendium-2e-1990"});

// Land-vehicle driveline and handling parts refused on boats and personal watercraft (pp. 65, 67).
export const BOAT_REFUSED_KINDS = Object.freeze({
  overdrive: "Overdrive cannot be fitted to a boat or personal watercraft.",
  heavyTransmission: "A heavy-duty transmission cannot be fitted to a boat or personal watercraft.",
  activeSuspension: "Active suspension is for wheeled land vehicles, not boats.",
  brakeControl: "Anti-lock brakes are for wheeled land vehicles, not boats.",
  carTopCarrier: "A car-top carrier fits only a car."
});

// Boat hulls (p. 65): [cost, weight, maxLoad, spaces, cargoSpaces, armorCost, armorWeight, baseHC].
export const BOAT_HULLS = rows({
  rowboat: [2000, 100, 800, 6, 0, 5, 3, 3],
  dinghy: [4000, 1300, 3000, 10, 0, 13, 6, 2],
  speedboat: [8000, 2700, 7000, 17, 3, 20, 10, 2],
  cruiser: [20000, 5400, 15000, 25, 12, 30, 15, 1],
  yacht: [45000, 10000, 40000, 40, 18, 36, 18, 1]
});

// Personal watercraft frames (p. 68): [cost, weight, maxLoad, spaces, cargoSpaces, armorCost, armorWeight, baseHC].
export const WATERCRAFT_FRAMES = rows({
  watercraftLight: [300, 50, 350, 4, 0, 7, 3, 2],
  watercraftMedium: [400, 75, 750, 6, 0, 10, 4, 2],
  watercraftHeavy: [500, 100, 900, 8, 0, 12, 6, 2]
});

export const BOAT_BODY_NAMES = Object.freeze({
  rowboat: "rowboat",
  dinghy: "dinghy",
  speedboat: "speedboat",
  cruiser: "cruiser",
  yacht: "yacht"
});

export const WATERCRAFT_BODY_NAMES = Object.freeze({
  watercraftLight: "light personal watercraft",
  watercraftMedium: "medium personal watercraft",
  watercraftHeavy: "heavy personal watercraft"
});

export const isBoatHull = body => Object.hasOwn(BOAT_HULLS, body);
export const isWatercraftFrame = body => Object.hasOwn(WATERCRAFT_FRAMES, body);
export const isWaterBody = body => isBoatHull(body) || isWatercraftFrame(body);

// Electric boat power plants (p. 65): [cost, weight, spaces, dp, powerFactors].
export const BOAT_PLANTS = rows({
  boatMini: [400, 200, 2, 4, 500],
  boatSmall: [1000, 400, 3, 6, 1000],
  boatMedium: [2000, 1000, 4, 8, 2500],
  boatLarge: [5000, 2000, 8, 16, 5000],
  boatSuper: [7500, 2500, 10, 20, 8000],
  boatHeavyDuty: [10000, 3000, 13, 26, 14000]
});

export const BOAT_PLANT_NAMES = Object.freeze({
  boatMini: "boat plant, mini",
  boatSmall: "boat plant, small",
  boatMedium: "boat plant, medium",
  boatLarge: "boat plant, large",
  boatSuper: "boat plant, super",
  boatHeavyDuty: "boat plant, heavy-duty"
});

export const isBoatPlant = key => Object.hasOwn(BOAT_PLANTS, key);

// Counter dimensions in feet (p. 65, 1 inch = 15 feet).
// Rowboats and personal watercraft occupy the front 7.5 ft of a 15-ft turning counter (pp. 24, 65, 68).
export const BOAT_DIMENSIONS_FT = freezeMap({
  rowboat: {width: 7.5, length: 7.5, turningLength: 15},
  dinghy: {width: 7.5, length: 15, turningLength: 15},
  speedboat: {width: 7.5, length: 15, turningLength: 15},
  cruiser: {width: 7.5, length: 22.5, turningLength: 22.5},
  yacht: {width: 11.25, length: 37.5, turningLength: 37.5},
  watercraftLight: {width: 7.5, length: 7.5, turningLength: 15},
  watercraftMedium: {width: 7.5, length: 7.5, turningLength: 15},
  watercraftHeavy: {width: 7.5, length: 7.5, turningLength: 15}
});

// Counter size in grid squares at `gridDistance` feet per square.
export function boatCounterSize(body, gridDistance = 15) {
  choice(body, Object.keys(BOAT_DIMENSIONS_FT), "watercraft body");
  finite(gridDistance, "Scene grid distance", {min: Number.EPSILON});
  const dim = BOAT_DIMENSIONS_FT[body];
  return {width: dim.width / gridDistance, height: dim.length / gridDistance};
}

// Base draft in tabletop inches (p. 24).
export const BOAT_BASE_DRAFT = Object.freeze({
  rowboat: 0,
  dinghy: 0,
  speedboat: 0.25,
  cruiser: 0.5,
  yacht: 0.75,
  watercraftLight: 0,
  watercraftMedium: 0,
  watercraftHeavy: 0
});

export const HYDROFOIL_DRAFT_ADD = 0.25;
export const HYDROFOIL_LIFT_SPEED = 35;
export const WEIGHTED_KEEL_DRAFT_ADD = 0.5;

// Effective draft in tabletop inches (pp. 24, 68).
// Raised hydrofoils lift the hull clear of the water (draft 0); lowered hydrofoils add 1/4".
export function boatDraft(body, {hydrofoils = false, foilsRaised = false, externalKeel = false, weightedKeel = false} = {}) {
  choice(body, Object.keys(BOAT_BASE_DRAFT), "watercraft body");
  if (hydrofoils && foilsRaised) return 0;
  return BOAT_BASE_DRAFT[body] + (externalKeel ? (body === "yacht" ? 0.75 : 0.5) : 0) + (hydrofoils ? HYDROFOIL_DRAFT_ADD : 0) + (weightedKeel ? WEIGHTED_KEEL_DRAFT_ADD : 0);
}

// Land-body equivalence for turrets, rocket platforms, and weapon pods (p. 67).
export const BOAT_MOUNT_EQUIVALENT = Object.freeze({
  rowboat: "subcompact",
  dinghy: "compact",
  speedboat: "luxury",
  cruiser: "van",
  yacht: "bus30"
});

export const BOAT_TURRET_CAPACITY = Object.freeze({
  rowboat: 0,
  dinghy: 1,
  speedboat: 2,
  cruiser: 3,
  yacht: 4,
  watercraftLight: 0,
  watercraftMedium: 0,
  watercraftHeavy: 0
});

// Target-size modifiers (p. 29). Personal watercraft share a motorcycle's counter and profile.
export const BOAT_TARGET_SIZES = freezeMap({
  rowboat: {front: -4, rear: -3, side: -2, top: 0, bedFront: 0},
  dinghy: {front: -2, rear: -1, side: 0, top: 0, bedFront: 0},
  speedboat: {front: -1, rear: 0, side: 0, top: 0, bedFront: 0},
  cruiser: {front: 0, rear: 0, side: 1, top: 0, bedFront: 0},
  yacht: {front: 0, rear: 1, side: 3, top: 0, bedFront: 0},
  watercraftLight: {front: -3, rear: -3, side: -2, top: 0, bedFront: 0},
  watercraftMedium: {front: -3, rear: -3, side: -2, top: 0, bedFront: 0},
  watercraftHeavy: {front: -3, rear: -3, side: -2, top: 0, bedFront: 0}
});

// Armor locations (pp. 65, 67-68).
export const BOAT_BASE_FACINGS = Object.freeze(["front", "left", "right", "rear", "underbody"]);
export const YACHT_BASE_FACINGS = Object.freeze(["front", "left", "leftBack", "right", "rightBack", "rear", "underbody", "underbodyBack"]);
export const WATERCRAFT_FACINGS = Object.freeze(["front", "rear", "underbody"]);

// Armor places a water body carries, including optional enclosure roof and deck surfaces.
export function boatArmorPlaces(body, {top = "none", deck = false} = {}) {
  choice(body, Object.keys(BOAT_DIMENSIONS_FT), "watercraft body");
  if (isWatercraftFrame(body)) return [...WATERCRAFT_FACINGS];
  choice(top, ["none", "half", "full"], "boat roof");
  const yacht = body === "yacht";
  const places = [...(yacht ? YACHT_BASE_FACINGS : BOAT_BASE_FACINGS)];
  if (top === "full") places.push("top", ...(yacht ? ["topBack"] : []));
  else if (top === "half") places.push("top");
  if (deck || body === "cruiser" || yacht) places.push("deck", ...(yacht ? ["deckBack"] : []));
  return places;
}

// Armor factors (plastic variants).
const ARMOR_FACTORS = rows({
  plastic: [1, 1],
  fireproof: [2, 1],
  reflective: [1.1, 1.1],
  reflectiveFireproof: [2.5, 1.1]
});

// Propeller tiers (p. 66): [cost, weight, dp, minCount, maxCount].
export const PROPELLER_TIERS = rows({
  mini: [20, 10, 2, 1, 1],
  small: [50, 15, 4, 1, 2],
  medium: [75, 25, 5, 1, 2],
  large: [100, 40, 8, 1, 2],
  super: [200, 75, 12, 1, 2],
  heavyDuty: [500, 150, 18, 2, 2]
});

const PLANT_PROPELLER_TIER = Object.freeze({
  boatMini: "mini", gas10: "mini", gas30: "mini",
  boatSmall: "small", gas50: "small",
  boatMedium: "medium", gas100: "medium", gas150: "medium", gas200: "medium",
  boatLarge: "large", gas250: "large", gas300: "large", gas350: "large",
  boatSuper: "super", gas400: "super", gas450: "super",
  boatHeavyDuty: "heavyDuty", gas500: "heavyDuty", gas700: "heavyDuty"
});

export function propellerTierForPlant(plant) {
  if (!Object.hasOwn(PLANT_PROPELLER_TIER, plant)) throw new RangeError(`Plant cannot drive a boat propeller: ${plant}`);
  return PLANT_PROPELLER_TIER[plant];
}

export function propellerSpec(plant) {
  const tier = propellerTierForPlant(plant);
  const [cost, weight, dp, minCount, maxCount] = PROPELLER_TIERS[tier];
  return {tier, cost, weight, dp, minCount, maxCount};
}

// Propeller armor (p. 66): $10 and 4 lb per point, max 10 points per propeller; blocks on 1-4 of 1d6.
export const PROPELLER_ARMOR = Object.freeze({cost: 10, weight: 4, maxPoints: 10, interceptMax: 4});

export function propellerArmorSpec(points, {armorType = "plastic", metal = false, metalFinish = "plain"} = {}) {
  finite(points, "Propeller armor points", {min: 0, max: PROPELLER_ARMOR.maxPoints, integer: true});
  const [costFactor, weightFactor] = ARMOR_FACTORS[choice(armorType, Object.keys(ARMOR_FACTORS), "armor type")];
  const [metalCost] = metalFactors(metalFinish);
  return {
    points,
    cost: points * PROPELLER_ARMOR.cost * (metal ? metalCost : costFactor),
    weight: points * PROPELLER_ARMOR.weight * (metal ? 5 : weightFactor)
  };
}

// Propeller loss effects in play (p. 66).
export function propellerLossOutcome({totalPropellers, remainingPropellers}) {
  finite(totalPropellers, "Total propellers", {min: 1, max: 2, integer: true});
  finite(remainingPropellers, "Remaining propellers", {min: 0, max: totalPropellers, integer: true});
  if (remainingPropellers === 0) return {immobilized: true, decelerationPerTurn: 2.5, handlingStatus: null, permanentHCLoss: 0};
  if (totalPropellers === 2 && remainingPropellers === 1) return {immobilized: false, decelerationPerTurn: 0, handlingStatus: -6, permanentHCLoss: 2};
  return {immobilized: false, decelerationPerTurn: 0, handlingStatus: null, permanentHCLoss: 0};
}

// Jet drive (p. 66).
export const JET_DRIVE = Object.freeze({
  cost: 5000,
  weight: 200,
  spaces: 2,
  accelerationBonus: 5,
  topSpeedBonus: 20,
  handlingBonus: 1,
  minPowerWeightRatio: 0.5
});

// Boat accessories (pp. 67-68, 87).
export const BOAT_EQUIPMENT = freezeMap({
  bilgePump: {cost: 500, weight: 200, spaces: 1, dp: 2, pumpSuccessMax: 4},
  depthFinder: {cost: 500, weight: 0, spaces: 0, dp: 1, range: 2},
  lifeRaft: {cost: 500, weight: 25, spaces: 0, dp: 2, capacity: 4, inflateTurns: 3},
  oars: {cost: 25, weight: 10, spaces: 1, dp: 1, speedPerRower: 2.5, maxCombinedSpeed: 15, acceleration: 2.5},
  seaAnchor: {cost: 200, weight: 10, spaces: 1, dp: 1, deceleration: 10, retrieveSeconds: 10, hitHazard: 1},
  sonar: {cost: 4000, weight: 100, spaces: 1, dp: 2, maxRange: 1000},
  amphibiousMod: {cost: 6000, weight: 200, spaces: 2, dp: 4, deployTurns: 1, waterHC: 1}
});

export const HYDROFOIL_SPEC = Object.freeze({
  costFactor: 1,
  weightFactor: 0.5,
  spaces: 1,
  dp: 15,
  metalDp: 3,
  targetModifier: -6,
  underbodyTargetModifier: -3,
  topSpeedBonus: 20,
  handlingBonus: 1,
  destroyCrashModifier: 2,
  armorCost: 10,
  armorWeight: 4,
  maxArmorWeight: 40
});

export const TWIN_HULL_SPEC = Object.freeze({costFactor: 0.5, spaceReduction: 0.1, handlingBonus: 1});
export const WEIGHTED_KEEL_SPEC = Object.freeze({costFactor: 0.5, maxLoadWeightFactor: 0.1, crashModifier: -1, rightingTurn: 6, operationalTurn: 7});
export const WATERPROOF_COST_FACTOR = 0.25;
export const UNDERWATER_TURRET_SPEED_PENALTY = 10;

// Boat Power Factors Table (p. 65).
export function boatAcceleration(power, weight, {jetDrive = false} = {}) {
  nonnegative(power, "Power factors");
  finite(weight, "Weight", {min: Number.EPSILON});
  const ratio = power / weight;
  let base = 0;
  if (ratio >= 2) base = 20;
  else if (ratio >= 1) base = 15;
  else if (ratio >= 0.5) base = 10;
  else if (ratio >= 1 / 3) base = 5;
  else if (ratio >= 0.05) base = 2.5;
  if (jetDrive) {
    if (ratio < JET_DRIVE.minPowerWeightRatio) return 0;
    return base + JET_DRIVE.accelerationBonus;
  }
  return Math.min(20, base);
}

// Top speed formula (p. 65): 240 * PF / (PF + W) for electric, 160 * PF / (PF + W) for gas; rounded down to 2.5 mph.
export function boatTopSpeed(power, weight, {gas = false, jetDrive = false, hydrofoilsRaised = false, underwaterTurretDrag = false, streamlined = false} = {}) {
  nonnegative(power, "Power factors");
  finite(weight, "Weight", {min: Number.EPSILON});
  if (power === 0) return 0;
  if (jetDrive && power / weight < JET_DRIVE.minPowerWeightRatio) return 0;
  const factor = gas ? 160 : 240;
  let top = Math.floor(((factor * power) / (power + weight)) / 2.5) * 2.5;
  if (jetDrive) top += JET_DRIVE.topSpeedBonus;
  if (streamlined) top = streamlinedTopSpeed(top);
  if (hydrofoilsRaised) top += HYDROFOIL_SPEC.topSpeedBonus;
  if (underwaterTurretDrag) top = Math.max(0, top - UNDERWATER_TURRET_SPEED_PENALTY);
  return top;
}

export function boatPerformance(power, weight, options = {}) {
  const acceleration = boatAcceleration(power, weight, options);
  const topSpeed = acceleration === 0 ? 0 : boatTopSpeed(power, weight, options);
  return {acceleration, topSpeed};
}

// Boat electric range power-unit burn per 10 miles (p. 65).
// Base range is 200 miles at 20 mph (200 power units = 10 units per 10 miles); +2 units per 10 mph above 20.
export const BOAT_BATTERY_UNITS = 200;
export function boatPowerUnitsPerTenMiles(speed) {
  nonnegative(speed, "Speed");
  if (speed <= 20) return 10;
  return 10 + Math.floor((speed - 20) / 10) * 2;
}
export function boatElectricRange(speed, powerUnits = BOAT_BATTERY_UNITS) {
  nonnegative(powerUnits, "Power units");
  const burn = boatPowerUnitsPerTenMiles(speed);
  return Math.floor((powerUnits / burn) * 10);
}

// Oars performance for rowboats and dinghies (p. 68).
export function oarsPerformance(rowers, poweredTopSpeed = 0) {
  finite(rowers, "Rowers", {min: 0, integer: true});
  nonnegative(poweredTopSpeed, "Powered top speed");
  if (rowers === 0) return {topSpeed: poweredTopSpeed, acceleration: 0};
  const added = rowers * BOAT_EQUIPMENT.oars.speedPerRower;
  return {
    topSpeed: Math.max(poweredTopSpeed, Math.min(BOAT_EQUIPMENT.oars.maxCombinedSpeed, poweredTopSpeed + added)),
    acceleration: BOAT_EQUIPMENT.oars.acceleration
  };
}

// Pure construction calculation for a boat hull (pp. 65-68).
export function boatDesign({
  body = "speedboat",
  plant = "boatMedium",
  engineMods = [],
  propellers = null,
  jetDrive = false,
  propellerArmor = [],
  top = "none",
  deck = false,
  belowDeckSpaces = null,
  hydrofoils = false,
  metalHydrofoils = false,
  hydrofoilArmor = 0,
  hydrofoilMetal = 0,
  twinHull = false,
  externalKeel = false,
  weightedKeel = false,
  oars = 0,
  rowers = null,
  bilgePumps = 0,
  depthFinder = false,
  sonar = false,
  lifeRafts = 0,
  seaAnchors = 0,
  spoiler = false,
  streamlined = false,
  sloped = false,
  armor = {},
  metal = {},
  armorType = "plastic",
  metalFinish = "plain",
  crew = 1,
  passengers = 0,
  used = 0,
  cargoUsed = 0,
  otherWeight = 0,
  otherCost = 0,
  waterproofWeaponBaseCost = 0,
  underwaterTurret = false,
  underwaterTurretPopUp = false,
  underwaterTurretCost = 0,
  grasshopper = false,
  equipmentKinds = []
} = {}) {
  choice(body, Object.keys(BOAT_HULLS), "boat hull");
  choice(top, ["none", "half", "full"], "boat roof");
  choice(armorType, Object.keys(ARMOR_FACTORS), "armor type");
  const [metalCost] = metalFactors(metalFinish);
  const [baseCost, baseWeight, maxLoad, baseSpaces, baseCargo, armorCost, armorWeight, baseHC] = BOAT_HULLS[body];
  for (const [value, name] of [
    [crew, "Crew"], [passengers, "Passengers"], [oars, "Oar sets"], [bilgePumps, "Bilge pumps"],
    [lifeRafts, "Life rafts"], [seaAnchors, "Sea anchors"], [hydrofoilArmor, "Hydrofoil armor"], [hydrofoilMetal, "Hydrofoil metal armor"]
  ]) finite(value, name, {min: 0, integer: true});
  for (const [value, name] of [
    [used, "Used spaces"], [cargoUsed, "Cargo spaces"], [otherWeight, "Other weight"],
    [otherCost, "Other cost"], [waterproofWeaponBaseCost, "Waterproofed weapon cost"], [underwaterTurretCost, "Underwater turret cost"]
  ]) nonnegative(value, name);

  const errors = [];
  const canUseOars = body === "rowboat" || body === "dinghy";
  const unpowered = plant === null || plant === "" || plant === "none";
  const gas = !unpowered && isCarEngine(plant);
  const electric = !unpowered && isBoatPlant(plant);
  const heli = !unpowered && grasshopper && isHelicopterPlant(plant);
  if (unpowered) {
    if (!canUseOars || oars === 0) errors.push("An unpowered boat must be a rowboat or dinghy equipped with oars.");
  } else if (!gas && !electric && !heli) {
    errors.push(`A boat requires a boat electric plant or a car combustion engine, not ${plant}.`);
  }
  const engine = gas ? gasEngine(plant, engineMods) : null;
  if (engine) errors.push(...engine.errors);

  for (const kind of new Set(equipmentKinds)) {
    if (Object.hasOwn(BOAT_REFUSED_KINDS, kind)) errors.push(BOAT_REFUSED_KINDS[kind]);
  }

  const [plantCost, plantWeight, plantSpaces, plantDP, power] = engine
    ? [engine.cost, engine.weight, engine.spaces, engine.dp, engine.power]
    : electric ? BOAT_PLANTS[plant] : heli ? HELICOPTER_PLANTS[plant] : [0, 0, 0, 0, 0];

  const [costFactor, weightFactor] = ARMOR_FACTORS[armorType];
  const slopeCost = sloped ? SLOPE_ARMOR_COST : 1;

  // Deck rules (p. 67).
  const hasDeck = deck || body === "cruiser" || body === "yacht";
  if (body === "rowboat" && deck) errors.push("A rowboat cannot have a deck.");

  // Roof rules (pp. 67-68).
  const topFactor = top === "full" ? 0.1 : top === "half" ? 0.05 : 0;
  const topCost = baseCost * topFactor;
  const topWeight = baseWeight * topFactor;

  // Hydrofoils, twin-hull, weighted keel, oars, spoiler (pp. 67-68).
  if (hydrofoils && twinHull) errors.push("Twin-hull cannot be combined with hydrofoils.");
  if (externalKeel && ["rowboat","dinghy"].includes(body)) errors.push("An external keel requires at least a speedboat.");
  if (weightedKeel && (body === "rowboat" || body === "dinghy")) errors.push("A weighted keel cannot be fitted to a rowboat or dinghy.");
  if (oars > 0 && !canUseOars) errors.push("Oars can only be carried on rowboats and dinghies.");
  if (spoiler && (body === "cruiser" || body === "yacht")) errors.push("A spoiler can only be mounted on speedboats and smaller boats.");

  // Space calculation: twin-hull reduces internal space by 10% rounded up (p. 68), then streamlining/sloping.
  const twinCut = twinHull ? Math.ceil(baseSpaces * TWIN_HULL_SPEC.spaceReduction) : 0;
  const spaces = shapedSpaces(Math.max(0, baseSpaces - twinCut), {streamlined, sloped});
  const cargoSpaces = shapedSpaces(baseCargo, {streamlined, sloped});

  // Deck split check: neither section may have less than 1/3 of total spaces (p. 67).
  const totalDeckPool = spaces + cargoSpaces;
  if (hasDeck && belowDeckSpaces !== null) {
    finite(belowDeckSpaces, "Below-deck spaces", {min: 0, integer: true});
    const minSection = totalDeckPool / 3;
    if (belowDeckSpaces > totalDeckPool || belowDeckSpaces < minSection - 1e-9 || (totalDeckPool - belowDeckSpaces) < minSection - 1e-9) {
      errors.push("Neither the below-deck nor above-deck section may hold less than one third of total spaces.");
    }
  }

  // Propulsion: propellers or jet drive (p. 66). Unpowered oar craft carry neither.
  let driveCost = 0, driveWeight = 0, driveSpaces = 0, propCount = 0, propDP = 0;
  let propArmorCost = 0, propArmorWeight = 0;
  if (unpowered) {
    if (jetDrive) errors.push("A jet drive requires a power unit.");
    if (propellers !== null && propellers > 0) errors.push("Propellers require a power unit.");
  } else if (jetDrive) {
    if (propellers !== null && propellers > 0) errors.push("A jet drive replaces all propellers.");
    if (engine && engineMods.some(mod => ["turbo", "variableTurbo", "turboSupercharger"].includes(mod))) {
      errors.push("Turbochargers are incompatible with a jet drive.");
    }
    driveCost = JET_DRIVE.cost;
    driveWeight = JET_DRIVE.weight;
    driveSpaces = JET_DRIVE.spaces;
  } else if (gas || electric) {
    const spec = propellerSpec(plant);
    propCount = propellers ?? spec.minCount;
    finite(propCount, "Propellers", {min: 0, max: 2, integer: true});
    if (propCount < spec.minCount || propCount > spec.maxCount) {
      errors.push(`This power unit requires between ${spec.minCount} and ${spec.maxCount} propeller(s).`);
    }
    driveCost = spec.cost * propCount;
    driveWeight = spec.weight * propCount;
    propDP = spec.dp;
    if (!Array.isArray(propellerArmor)) throw new RangeError("Propeller armor must be an array of point counts.");
    if (propellerArmor.length > propCount) errors.push("Propeller armor entries cannot exceed propeller count.");
    for (const entry of propellerArmor) {
      if (typeof entry === "number") {
        const pa = propellerArmorSpec(entry, {armorType});
        propArmorCost += pa.cost;
        propArmorWeight += pa.weight;
      } else if (entry && typeof entry === "object") {
        const plasticPts = finite(entry.plastic ?? 0, "Propeller plastic armor", {min: 0, integer: true});
        const metalPts = finite(entry.metal ?? 0, "Propeller metal armor", {min: 0, integer: true});
        if (plasticPts + metalPts > PROPELLER_ARMOR.maxPoints) errors.push(`Propeller armor cannot exceed ${PROPELLER_ARMOR.maxPoints} points per propeller.`);
        else {
          const pSpec = propellerArmorSpec(plasticPts, {armorType});
          const mSpec = propellerArmorSpec(metalPts, {armorType, metal: true, metalFinish});
          propArmorCost += pSpec.cost + mSpec.cost;
          propArmorWeight += pSpec.weight + mSpec.weight;
        }
      } else {
        throw new RangeError("Each propeller armor entry must be a point count or {plastic, metal} object.");
      }
    }
  }

  // Armor totals across valid and invalid facings.
  const validPlaces = boatArmorPlaces(body, {top, deck: hasDeck});
  const allKnownPlaces = new Set([...YACHT_BASE_FACINGS, "top", "topBack", "deck", "deckBack"]);
  let plasticPoints = 0, metalPoints = 0;
  for (const [place, val] of Object.entries(armor)) {
    const pts = finite(val ?? 0, `Armor (${place})`, {min: 0, integer: true});
    if (pts > 0 && !validPlaces.includes(place)) errors.push(`This boat cannot carry armor on ${place}.`);
    else if (allKnownPlaces.has(place)) plasticPoints += pts;
  }
  for (const [place, val] of Object.entries(metal)) {
    const pts = finite(val ?? 0, `Metal armor (${place})`, {min: 0, integer: true});
    if (pts > 0 && !validPlaces.includes(place)) errors.push(`This boat cannot carry metal armor on ${place}.`);
    else if (allKnownPlaces.has(place)) metalPoints += pts;
  }
  const hullArmorCost = (plasticPoints * armorCost * costFactor + metalPoints * armorCost * metalCost) * slopeCost;
  const hullArmorWeight = plasticPoints * armorWeight * weightFactor + metalPoints * armorWeight * 5;

  // Accessories cost/weight/space.
  const foilCost = hydrofoils ? baseCost * HYDROFOIL_SPEC.costFactor : 0;
  const foilWeight = hydrofoils ? baseWeight * HYDROFOIL_SPEC.weightFactor : 0;
  const foilSpaces = hydrofoils ? HYDROFOIL_SPEC.spaces : 0;
  const foilArmorCost = hydrofoilArmor * HYDROFOIL_SPEC.armorCost * costFactor + hydrofoilMetal * HYDROFOIL_SPEC.armorCost * metalCost;
  const foilArmorWeight = hydrofoilArmor * HYDROFOIL_SPEC.armorWeight * weightFactor + hydrofoilMetal * HYDROFOIL_SPEC.armorWeight * 5;
  if (!hydrofoils && (hydrofoilArmor > 0 || hydrofoilMetal > 0)) errors.push("Hydrofoil armor requires hydrofoils.");
  if (foilArmorWeight > HYDROFOIL_SPEC.maxArmorWeight) errors.push("Hydrofoil armor cannot exceed 40 lbs.");

  const twinCost = twinHull ? baseCost * TWIN_HULL_SPEC.costFactor : 0;
  const keelCost = (weightedKeel ? baseCost * WEIGHTED_KEEL_SPEC.costFactor : 0) + (externalKeel ? baseCost / 10 : 0);
  const keelWeight = (weightedKeel ? maxLoad * WEIGHTED_KEEL_SPEC.maxLoadWeightFactor : 0) + (externalKeel ? baseWeight / 10 : 0);

  const accessoryCost =
    bilgePumps * BOAT_EQUIPMENT.bilgePump.cost +
    (depthFinder ? BOAT_EQUIPMENT.depthFinder.cost : 0) +
    (sonar ? BOAT_EQUIPMENT.sonar.cost : 0) +
    lifeRafts * BOAT_EQUIPMENT.lifeRaft.cost +
    seaAnchors * BOAT_EQUIPMENT.seaAnchor.cost +
    oars * BOAT_EQUIPMENT.oars.cost +
    waterproofWeaponBaseCost * WATERPROOF_COST_FACTOR +
    (underwaterTurret && underwaterTurretPopUp ? underwaterTurretCost * WATERPROOF_COST_FACTOR : 0);

  const accessoryWeight =
    bilgePumps * BOAT_EQUIPMENT.bilgePump.weight +
    (sonar ? BOAT_EQUIPMENT.sonar.weight : 0) +
    lifeRafts * BOAT_EQUIPMENT.lifeRaft.weight +
    seaAnchors * BOAT_EQUIPMENT.seaAnchor.weight +
    oars * BOAT_EQUIPMENT.oars.weight;

  const accessorySpaces =
    bilgePumps * BOAT_EQUIPMENT.bilgePump.spaces +
    (sonar ? BOAT_EQUIPMENT.sonar.spaces : 0) +
    seaAnchors * BOAT_EQUIPMENT.seaAnchor.spaces +
    oars * BOAT_EQUIPMENT.oars.spaces;

  const spoilerCost = spoiler ? 25 * armorCost * costFactor : 0;
  const spoilerWeight = spoiler ? 10 * armorWeight * weightFactor : 0;
  const streamlineCost = streamlined ? baseCost * STREAMLINE_COST : 0;

  if (crew < 1) errors.push("A boat requires at least one pilot.");
  const activeRowers = oars > 0 && canUseOars ? finite(rowers ?? Math.min(crew, oars), "Rowers", {min: 0, integer: true}) : 0;
  if (activeRowers > crew) errors.push("Active rowers cannot exceed crew count.");
  if (activeRowers > oars) errors.push("Each rower requires a pair of oars.");

  const crewWeight = (crew + passengers) * 150;
  const crewSpaces = crew * 2;
  const cargoOverflow = Math.max(0, cargoUsed + passengers - cargoSpaces);
  const usedSpaces = plantSpaces + driveSpaces + foilSpaces + accessorySpaces + crewSpaces + used + cargoOverflow;

  const weight = Math.ceil(-1e-9 + baseWeight + plantWeight + driveWeight + propArmorWeight + topWeight + foilWeight + foilArmorWeight + keelWeight + hullArmorWeight + accessoryWeight + spoilerWeight + crewWeight + otherWeight);
  const cost = Math.round(baseCost + streamlineCost + plantCost + driveCost + propArmorCost + topCost + foilCost + foilArmorCost + twinCost + keelCost + hullArmorCost + accessoryCost + spoilerCost + otherCost);

  if (weight > maxLoad) errors.push("Maximum boat load exceeded.");
  if (usedSpaces > spaces) errors.push("Boat interior space exceeded.");

  // Compendium pp. 65–68 and Catalog from Hell p. 126. A foil-borne hull loses the external keel modifiers.
  const baseHandlingClass = baseHC + (twinHull ? TWIN_HULL_SPEC.handlingBonus : 0) + (jetDrive ? JET_DRIVE.handlingBonus : propCount === 2 ? 1 : 0);
  const foilHandlingClass = hydrofoils ? baseHandlingClass + HYDROFOIL_SPEC.handlingBonus : baseHandlingClass;

  const drag = underwaterTurret && !underwaterTurretPopUp;
  let perf = unpowered ? {acceleration: 0, topSpeed: 0} : boatPerformance(power, weight, {gas, jetDrive, streamlined, underwaterTurretDrag: drag});
  if (activeRowers > 0) {
    const rowed = oarsPerformance(activeRowers, perf.topSpeed);
    perf = {
      acceleration: perf.acceleration > 0 ? perf.acceleration : rowed.acceleration,
      topSpeed: rowed.topSpeed
    };
  }
  if (!unpowered && jetDrive && power / weight < JET_DRIVE.minPowerWeightRatio) {
    errors.push("A jet drive requires power factors of at least half the boat's weight.");
  }
  if (perf.acceleration === 0) errors.push("Insufficient power to move this boat.");

  const hullSpeed = Math.max(0,perf.topSpeed - (externalKeel ? 10 : 0));
  const topSpeedFoils = hydrofoils && !unpowered && hullSpeed >= HYDROFOIL_LIFT_SPEED
    ? boatTopSpeed(power, weight, {gas, jetDrive, hydrofoilsRaised: true, streamlined, underwaterTurretDrag: drag})
    : hullSpeed;

  return {
    body,
    cost,
    weight,
    maxLoad,
    spaces,
    usedSpaces,
    cargoSpaces,
    cargoUsed: Math.min(cargoSpaces, cargoUsed + passengers),
    handlingClass: baseHandlingClass - Number(externalKeel),
    foilHandlingClass: foilHandlingClass - Number(!hydrofoils && externalKeel),
    plantDP,
    propellers: propCount,
    propellerDP: propDP,
    jetDrive,
    hydrofoilDP: hydrofoils ? (metalHydrofoils ? HYDROFOIL_SPEC.metalDp : HYDROFOIL_SPEC.dp) : 0,
    draft: boatDraft(body, {hydrofoils, foilsRaised: false, externalKeel, weightedKeel}),
    draftRaised: boatDraft(body, {hydrofoils, foilsRaised: true, externalKeel, weightedKeel}),
    acceleration: perf.acceleration,
    topSpeed: hullSpeed,
    topSpeedFoils,
    ...(engine ? {mpg: engine.mpg} : electric ? {powerUnits: BOAT_BATTERY_UNITS} : heli ? {powerUnits: HELI_BATTERY_UNITS} : {powerUnits: 0}),
    validPlaces,
    errors,
    valid: errors.length === 0
  };
}

// Pure construction calculation for personal watercraft (p. 68).
export function watercraftDesign({
  body = "watercraftMedium",
  plant = "boatMini",
  engineMods = [],
  hydrofoils = false,
  metalHydrofoils = false,
  streamlined = false,
  sloped = false,
  armor = {},
  metal = {},
  armorType = "plastic",
  metalFinish = "plain",
  riderWeight = 150,
  used = 0,
  otherWeight = 0,
  otherCost = 0,
  hasTurret = false,
  equipmentKinds = []
} = {}) {
  choice(body, Object.keys(WATERCRAFT_FRAMES), "personal watercraft frame");
  choice(armorType, Object.keys(ARMOR_FACTORS), "armor type");
  const [metalCost] = metalFactors(metalFinish);
  const [baseCost, baseWeight, maxLoad, baseSpaces, , armorCost, armorWeight, baseHC] = WATERCRAFT_FRAMES[body];
  for (const [value, name] of [[riderWeight, "Rider weight"], [used, "Used spaces"], [otherWeight, "Other weight"], [otherCost, "Other cost"]]) {
    nonnegative(value, name);
  }
  const errors = [];
  if (hasTurret) errors.push("Personal watercraft cannot mount turrets of any kind.");
  for (const kind of new Set(equipmentKinds)) {
    if (Object.hasOwn(BOAT_REFUSED_KINDS, kind)) errors.push(BOAT_REFUSED_KINDS[kind]);
  }
  const gas = isCarEngine(plant);
  const electric = isBoatPlant(plant);
  if (!gas && !electric) errors.push(`Personal watercraft require a boat electric plant or a car combustion engine, not ${plant}.`);
  const engine = gas ? gasEngine(plant, engineMods) : null;
  if (engine) errors.push(...engine.errors);

  const [plantCost, plantWeight, plantSpaces, plantDP, power] = engine
    ? [engine.cost, engine.weight, engine.spaces, engine.dp, engine.power]
    : electric ? BOAT_PLANTS[plant] : [0, 0, 0, 0, 0];

  const [costFactor, weightFactor] = ARMOR_FACTORS[armorType];
  const slopeCost = sloped ? SLOPE_ARMOR_COST : 1;
  const spaces = shapedSpaces(baseSpaces, {streamlined, sloped});

  let plasticPoints = 0, metalPoints = 0;
  for (const [place, val] of Object.entries(armor)) {
    const pts = finite(val ?? 0, `Armor (${place})`, {min: 0, integer: true});
    if (pts > 0 && !WATERCRAFT_FACINGS.includes(place)) errors.push(`Personal watercraft carry armor only on front, rear and underbody (not ${place}).`);
    else plasticPoints += pts;
  }
  for (const [place, val] of Object.entries(metal)) {
    const pts = finite(val ?? 0, `Metal armor (${place})`, {min: 0, integer: true});
    if (pts > 0 && !WATERCRAFT_FACINGS.includes(place)) errors.push(`Personal watercraft carry metal armor only on front, rear and underbody (not ${place}).`);
    else metalPoints += pts;
  }

  const hullArmorCost = (plasticPoints * armorCost * costFactor + metalPoints * armorCost * metalCost) * slopeCost;
  const hullArmorWeight = plasticPoints * armorWeight * weightFactor + metalPoints * armorWeight * 5;
  const foilCost = hydrofoils ? baseCost * HYDROFOIL_SPEC.costFactor : 0;
  const foilWeight = hydrofoils ? baseWeight * HYDROFOIL_SPEC.weightFactor : 0;
  const foilSpaces = hydrofoils ? HYDROFOIL_SPEC.spaces : 0;
  const streamlineCost = streamlined ? baseCost * STREAMLINE_COST : 0;

  const usedSpaces = plantSpaces + foilSpaces + used;
  const weight = Math.ceil(-1e-9 + baseWeight + plantWeight + foilWeight + hullArmorWeight + riderWeight + otherWeight);
  const cost = Math.round(baseCost + streamlineCost + plantCost + foilCost + hullArmorCost + otherCost);

  if (weight > maxLoad) errors.push("Maximum personal watercraft load exceeded.");
  if (usedSpaces > spaces) errors.push("Personal watercraft space exceeded.");

  // Built-in tiny jet drive is part of the frame; acceleration and top speed come straight from the Boat Power Factors Table (p. 68).
  const perf = boatPerformance(power, weight, {gas, streamlined});
  if (perf.acceleration === 0) errors.push("Insufficient power to move this personal watercraft.");
  const topSpeedFoils = hydrofoils && perf.topSpeed >= HYDROFOIL_LIFT_SPEED
    ? boatTopSpeed(power, weight, {gas, hydrofoilsRaised: true, streamlined})
    : perf.topSpeed;

  return {
    body,
    cost,
    weight,
    maxLoad,
    spaces,
    usedSpaces,
    handlingClass: baseHC,
    foilHandlingClass: hydrofoils ? baseHC + HYDROFOIL_SPEC.handlingBonus : baseHC,
    plantDP,
    hydrofoilDP: hydrofoils ? (metalHydrofoils ? HYDROFOIL_SPEC.metalDp : HYDROFOIL_SPEC.dp) : 0,
    draft: 0,
    acceleration: perf.acceleration,
    topSpeed: perf.topSpeed,
    topSpeedFoils,
    ...(engine ? {mpg: engine.mpg} : {powerUnits: BOAT_BATTERY_UNITS}),
    validPlaces: [...WATERCRAFT_FACINGS],
    errors,
    valid: errors.length === 0
  };
}

// ---- Movement, Deceleration & Stern-Steered Geometry (pp. 23-25) ----

export const BOAT_ALLOWED_MANEUVERS = Object.freeze(["straight", "bend", "drift", "pivot"]);
export const BOAT_REVERSE_ACCELERATION = 2.5;
export const BOAT_REVERSE_TOP_SPEED = 5;
export const BOAT_NATURAL_DECELERATION = 5;
export const ANCHOR_CHAIN_LENGTH = 10; // tabletop inches
export const ANCHOR_DESCENT_PER_PHASE = 0.25; // tabletop inches per phase
export const ANCHOR_DECELERATION = 15;
export const ANCHOR_REPLACEMENT_COST_FACTOR = 0.02;

// Size-based maneuver restrictions and difficulty adjustments (p. 23).
// `baseDifficulty`: difficulty of the maneuver before boat-size and flooding/weather modifiers.
export function boatManeuverLimit(body, kind, baseDifficulty) {
  choice(body, Object.keys(BOAT_DIMENSIONS_FT), "watercraft body");
  finite(baseDifficulty, "Base maneuver difficulty", {min: 0, integer: true});
  if (!BOAT_ALLOWED_MANEUVERS.includes(kind)) {
    return {allowed: false, difficulty: null, reason: `Boats can only perform bends, drifts and pivots (not ${kind}).`};
  }
  if (kind === "straight" || baseDifficulty === 0) return {allowed: true, difficulty: 0, reason: ""};
  let modifier = 0;
  if (body === "yacht") {
    if (baseDifficulty >= 4) return {allowed: false, difficulty: null, reason: "Yachts cannot perform D4 or harder maneuvers."};
    if (baseDifficulty === 3) modifier = 2;
  } else if (body === "cruiser") {
    if (baseDifficulty === 3) modifier = 1;
    else if (baseDifficulty >= 4) modifier = 2;
  } else if (body === "speedboat") {
    if (baseDifficulty >= 6) modifier = 1;
  }
  return {allowed: true, difficulty: baseDifficulty + modifier, reason: ""};
}

// Stern-pivot boat bend geometry (pp. 23-24): pivot first around the stern/turning point, then move forward `distance`.
export function boatBendPose(pose, {angle, distance = 1, length = 1, width = 0.5, reverse = false} = {}) {
  for (const value of [pose.x, pose.y, pose.rotation, angle]) finite(value, "Geometry value");
  nonnegative(distance, "Distance");
  finite(length, "Length", {min: Number.EPSILON});
  finite(width, "Width", {min: Number.EPSILON});
  // Boats steer from the stern (pp. 23-24, Fig. 26), so the pivot point lies at the stern even in reverse.
  const rad0 = pose.rotation * Math.PI / 180;
  const f0 = {x: Math.sin(rad0), y: -Math.cos(rad0)};
  const pivotOffset = -length / 2;
  const px = pose.x + f0.x * pivotOffset;
  const py = pose.y + f0.y * pivotOffset;
  const rad = angle * Math.PI / 180;
  const dx = pose.x - px, dy = pose.y - py;
  const rotated = {
    ...pose,
    x: px + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: py + dx * Math.sin(rad) + dy * Math.cos(rad),
    rotation: normalizeAngle(pose.rotation + angle)
  };
  const rad1 = rotated.rotation * Math.PI / 180;
  const f1 = {x: Math.sin(rad1), y: -Math.cos(rad1)};
  const dir = reverse ? -1 : 1;
  return {
    ...rotated,
    x: rotated.x + f1.x * dir * distance,
    y: rotated.y + f1.y * dir * distance
  };
}

// Maximum safe deceleration per turn for a boat (pp. 24, 68).
export function boatMaxDeceleration({acceleration = 0, jetDrive = false, anchorBottomed = false, seaAnchorDeployed = false} = {}) {
  nonnegative(acceleration, "Acceleration");
  const reverseProp = jetDrive ? 0 : acceleration / 2;
  return BOAT_NATURAL_DECELERATION + reverseProp + (anchorBottomed ? ANCHOR_DECELERATION : 0) + (seaAnchorDeployed ? BOAT_EQUIPMENT.seaAnchor.deceleration : 0);
}

// Anchor descent & chain-break check (p. 24): descends 1/4" per phase up to 10"; breaks on 2 or 12 on 2d6 while moving.
export function anchorStep({depth, descended = 0, speed = 0, breakRoll = null} = {}) {
  nonnegative(depth, "Water depth");
  nonnegative(descended, "Descended depth");
  nonnegative(speed, "Speed");
  if (depth > ANCHOR_CHAIN_LENGTH) return {bottomed: false, descended: Math.min(ANCHOR_CHAIN_LENGTH, descended + ANCHOR_DESCENT_PER_PHASE), chainBroken: false, tooDeep: true};
  const nextDescended = Math.min(depth, descended + ANCHOR_DESCENT_PER_PHASE);
  const bottomed = nextDescended >= depth - 1e-9;
  let chainBroken = false;
  if (bottomed && speed > 0 && breakRoll !== null) {
    finite(breakRoll, "Anchor break roll", {min: 2, max: 12, integer: true});
    chainBroken = breakRoll === 2 || breakRoll === 12;
  }
  return {bottomed: bottomed && !chainBroken, descended: nextDescended, chainBroken, tooDeep: false};
}

// Boat hazards (p. 24).
export const BOAT_HAZARDS = Object.freeze({
  debris: 0,
  obstacle: 1,
  swimmer: 1,
  smallerBoat: 2,
  sameOrLargerBoat: 4,
  fixedObject: 4,
  softBottom: 2,
  hardBottom: 4,
  seaAnchor: 1
});

// ---- Running Aground & Scraping Bottom (pp. 24-25) ----

export function boatGroundingCheck({body, waterDepth, speed, bottom = "soft", hydrofoils = false, foilsRaised = false, externalKeel = false, weightedKeel = false, hardScrapeDie = null, propDamageDie = null, jetDrive = false} = {}) {
  choice(bottom, ["soft", "hard"], "bottom type");
  nonnegative(waterDepth, "Water depth");
  nonnegative(speed, "Speed");
  const draft = boatDraft(body, {hydrofoils, foilsRaised, externalKeel, weightedKeel});
  if (waterDepth > draft + 1e-9) return {status: "clear", draft, hazard: 0, speedAfter: speed, takesSideswipe: false, propDamaged: false};
  if (Math.abs(waterDepth - draft) <= 1e-9) {
    const hazard = bottom === "hard" ? BOAT_HAZARDS.hardBottom : BOAT_HAZARDS.softBottom;
    const takesSideswipe = bottom === "hard" && hardScrapeDie !== null ? die(hardScrapeDie) === 1 : false;
    const propDamaged = takesSideswipe && !jetDrive && propDamageDie !== null ? die(propDamageDie) <= 3 : false;
    return {status: "scraping", draft, hazard, speedAfter: speed, takesSideswipe, propDamaged};
  }
  // Depth strictly less than draft: runs aground! Immediate -15 mph, -30 mph/turn while continuing aground.
  const speedAfter = Math.max(0, speed - 15);
  const propDamaged = !jetDrive && propDamageDie !== null ? die(propDamageDie) <= 3 : false;
  return {
    status: "aground",
    draft,
    hazard: bottom === "hard" ? BOAT_HAZARDS.hardBottom : BOAT_HAZARDS.softBottom,
    speedAfter,
    subsequentDeceleration: 30,
    takesSideswipe: true,
    damagePerDieModifier: bottom === "soft" ? -1 : 1,
    propDamaged
  };
}

// Attempting to unground under own power (p. 25): 10+ on 2d6 with modifiers; natural 2 = stuck permanently.
export function boatUngroundRoll({body, roll, twoPropellers = false, propsDamaged = false} = {}) {
  choice(body, Object.keys(BOAT_DIMENSIONS_FT), "watercraft body");
  finite(roll, "Unground 2d6 roll", {min: 2, max: 12, integer: true});
  if (roll === 2) return {freed: false, permanentlyStuck: true, modifier: 0, total: 2};
  let modifier = 0;
  if (isWatercraftFrame(body)) modifier += 3;
  else if (body === "rowboat") modifier += 2;
  else if (body === "dinghy") modifier += 1;
  else if (body === "yacht") modifier -= 1;
  if (twoPropellers) modifier += 1;
  if (propsDamaged) modifier -= 2;
  const total = roll + modifier;
  return {freed: total >= 10, permanentlyStuck: false, modifier, total};
}

// Outside salvage cost to unground or right a capsized boat (pp. 12, 25): $1,000 per 5,000 lb rounded up, 1 hour.
export function boatSalvageCost(weight) {
  finite(weight, "Boat weight", {min: Number.EPSILON});
  return {cost: Math.ceil(weight / 5000) * 1000, hours: 1};
}

// ---- Sinking, Flooding & Bilge Pumps (pp. 66-67) ----

export const WATER_WEIGHT_PER_SPACE = 500;

// Spaces of water taken on from breached facings (p. 66).
// Hydrofoils in use and personal watercraft never take on water.
export function boatFloodingIntake({
  body,
  hydrofoilsRaised = false,
  breached = {},
  underbodyDie = null,
  maneuversTowardLeft = 0,
  maneuversTowardRight = 0,
  forwardInches = 0,
  reverseInches = 0
} = {}) {
  if (isWatercraftFrame(body) || hydrofoilsRaised) return {spacesAdded: 0, breakdown: {underbody: 0, side: 0, front: 0, rear: 0}};
  let underbody = 0, side = 0, front = 0, rear = 0;
  if (breached.underbody || breached.underbodyBack) {
    if (underbodyDie === null) throw new RangeError("An underbody breach requires a 1d6 flooding roll.");
    underbody = die(underbodyDie) <= 4 ? 1 : 2;
  }
  if ((breached.left || breached.leftBack) && maneuversTowardLeft > 0) side += finite(maneuversTowardLeft, "Left maneuvers", {min: 0, integer: true});
  if ((breached.right || breached.rightBack) && maneuversTowardRight > 0) side += finite(maneuversTowardRight, "Right maneuvers", {min: 0, integer: true});
  if (breached.front && forwardInches > 0) front = nonnegative(forwardInches, "Forward inches");
  if (breached.rear && reverseInches > 0) rear = nonnegative(reverseInches, "Reverse inches");
  return {spacesAdded: underbody + side + front + rear, breakdown: {underbody, side, front, rear}};
}

// Current flooding severity thresholds (p. 66): 1/4, 1/2, 3/4, and full capacity.
export function boatFloodingState({waterSpaces, totalSpaces}) {
  nonnegative(waterSpaces, "Water spaces");
  finite(totalSpaces, "Total spaces", {min: Number.EPSILON});
  const ratio = waterSpaces / totalSpaces;
  const addedWeight = waterSpaces * WATER_WEIGHT_PER_SPACE;
  if (ratio >= 1 - 1e-9) return {stage: "sunk", ratio, addedWeight, maneuverPenalty: null, maneuversBlocked: true, shortOutChance: 6, autoShortOut: true, sunk: true};
  if (ratio >= 0.75 - 1e-9) return {stage: "threeQuarters", ratio, addedWeight, maneuverPenalty: null, maneuversBlocked: true, shortOutChance: 6, autoShortOut: true, sunk: false};
  if (ratio >= 0.5 - 1e-9) return {stage: "half", ratio, addedWeight, maneuverPenalty: 3, maneuversBlocked: false, shortOutChance: 4, autoShortOut: false, sunk: false};
  if (ratio >= 0.25 - 1e-9) return {stage: "quarter", ratio, addedWeight, maneuverPenalty: 2, maneuversBlocked: false, shortOutChance: 2, autoShortOut: false, sunk: false};
  return {stage: "dry", ratio, addedWeight, maneuverPenalty: 0, maneuversBlocked: false, shortOutChance: 0, autoShortOut: false, sunk: false};
}

export function bilgePumpRoll(roll) {
  return {pumpedSpaces: die(roll) <= BOAT_EQUIPMENT.bilgePump.pumpSuccessMax ? 1 : 0};
}

// Escape roll when a boat sinks (p. 66): below deck = 1-2 on 1d6; above deck = 3+ on 2d6.
export function sinkingEscapeRoll({belowDeck = false, roll}) {
  if (belowDeck) {
    const value = die(roll);
    return {escaped: value <= 2, roll: value};
  }
  finite(roll, "Above-deck escape 2d6 roll", {min: 2, max: 12, integer: true});
  return {escaped: roll >= 3, roll};
}

// Half-top bypass check for attacks from above (p. 68).
export function halfTopBypass({arc, roll = null}) {
  choice(arc, ["front", "left", "right", "rear"], "attack arc");
  if (arc === "rear") return {bypassed: true, target: null};
  finite(roll, "Half-top 2d6 roll", {min: 2, max: 12, integer: true});
  const target = arc === "front" ? 11 : 7;
  return {bypassed: roll >= target, target};
}

// ---- Optional Wake Rule (pp. 25-26) ----

export function boatWakeLength(speed) {
  nonnegative(speed, "Speed");
  return Math.ceil(speed / 10);
}

export function boatWakeHazard({crossingWeight, creatorWeight, lastHalf = false}) {
  finite(crossingWeight, "Crossing boat weight", {min: Number.EPSILON});
  finite(creatorWeight, "Wake creator weight", {min: Number.EPSILON});
  const ratio = crossingWeight / creatorWeight;
  let hazard = 0;
  if (ratio < 0.25) hazard = 6;
  else if (ratio < 0.5) hazard = 4;
  else if (ratio < 2) hazard = 3;
  else if (ratio < 4) hazard = 2;
  if (hazard === 0) return 0;
  return Math.max(0, hazard - (lastHalf ? 1 : 0));
}

// ---- Sea States / Weather (p. 26) ----

export const SEA_STATE_ORDER = Object.freeze(["calm", "choppy", "rough", "stormy", "majorStorm"]);
export const SEA_STATES = freezeMap({
  calm: {label: "Calm seas", fireModifier: 0, maneuverModifier: 0, crashModifier: 0, bodyCrashModifiers: {}},
  choppy: {label: "Choppy seas", fireModifier: -1, maneuverModifier: 0, crashModifier: 0, bodyCrashModifiers: {}},
  rough: {label: "Rough seas", fireModifier: -1, maneuverModifier: 1, crashModifier: 0, bodyCrashModifiers: {}},
  stormy: {label: "Stormy seas", fireModifier: -2, maneuverModifier: 1, crashModifier: 1, bodyCrashModifiers: {rowboat: 2, watercraftLight: 2, watercraftMedium: 2, watercraftHeavy: 2}},
  majorStorm: {label: "Major storm", fireModifier: -4, maneuverModifier: 2, crashModifier: 2, bodyCrashModifiers: {rowboat: 6, watercraftLight: 6, watercraftMedium: 6, watercraftHeavy: 6, dinghy: 5, speedboat: 4}}
});

export function seaStateCrashModifier(seaState, body = "speedboat") {
  const row = SEA_STATES[choice(seaState, SEA_STATE_ORDER, "sea state")];
  return row.bodyCrashModifiers[body] ?? row.crashModifier;
}

export function validSeaStateStep(fromState, toState) {
  const a = SEA_STATE_ORDER.indexOf(choice(fromState, SEA_STATE_ORDER, "sea state"));
  const b = SEA_STATE_ORDER.indexOf(choice(toState, SEA_STATE_ORDER, "sea state"));
  return Math.abs(a - b) <= 1;
}

// ---- Crash Table 5 — Boats (pp. 12, 26, 67-68) ----

export function boatCrashResult({
  dice,
  speed,
  difficulty = 3,
  skill = 0,
  seaState = "calm",
  body = "speedboat",
  spoiler = false,
  weightedKeel = false,
  modifier = 0
} = {}) {
  finite(dice, "Crash roll", {min: 2, max: 12, integer: true});
  finite(speed, "Speed", {min: -300, max: 300});
  finite(difficulty, "Difficulty", {min: 0, integer: true});
  finite(skill, "Skill", {integer: true});
  finite(modifier, "Crash modifier", {integer: true});
  const weatherMod = seaStateCrashModifier(seaState, body);
  const spoilerMod = spoiler && Math.abs(speed) >= 40 && ["rowboat", "dinghy", "speedboat"].includes(body) ? -1 : 0;
  const keelMod = weightedKeel ? WEIGHTED_KEEL_SPEC.crashModifier : 0;
  const total = dice + crashModifier(speed) + difficulty - 3 - skill + weatherMod + spoilerMod + keelMod + modifier;

  if (total <= 2) {
    return {total, kind: "fishtail", squares: 2, waterSpaces: "0", speedLoss: 0, firePenalty: 0, engineStopChance: 0};
  }
  if (total <= 5) {
    return {total, kind: "minorSwamping", squares: 0, waterSpaces: "1", speedLoss: 10, firePenalty: -3, engineStopChance: 1, restartTurns: 3};
  }
  if (total <= 7) {
    return {total, kind: "minorSwampingFishtail", squares: 2, waterSpaces: "1", speedLoss: 10, firePenalty: -3, engineStopChance: 1, restartTurns: 3};
  }
  if (total <= 10) {
    return {total, kind: "majorSwamping", squares: 0, waterSpaces: "1d6", speedLossPerSpace: 10, firePenalty: -6, engineStops: true, restartChance: 1};
  }
  if (total <= 12) {
    return {total, kind: "majorSwampingFishtail", squares: 2, waterSpaces: "1d6", speedLossPerSpace: 10, firePenalty: -6, engineStops: true, restartChance: 1};
  }
  if (total <= 15) {
    return {
      total, kind: "capsized", rollDamage: "1d3", decelerationPerTurn: 20, firePenalty: null,
      selfRightsTurn: weightedKeel ? WEIGHTED_KEEL_SPEC.rightingTurn : null,
      operationalTurn: weightedKeel ? WEIGHTED_KEEL_SPEC.operationalTurn : null
    };
  }
  return {total, kind: "disaster", occupantDamage: "1d3", decelerationPerTurn: 40, belowDeckEscapeTurns: 10, firePenalty: null};
}

// ---- Naval Weapons, Torpedoes, Underwater Lasers & Sonar (pp. 67-68, 78) ----

// Torpedo specifications (p. 78): [cost, weight, spaces, dp, damage, speed].
export const TORPEDO_TYPES = rows({
  miniTorpedo: [200, 75, 0.5, 2, "2d6", 50],
  standardTorpedo: [300, 100, 1, 3, "4d6", 50],
  heavyTorpedo: [600, 200, 2, 4, "6d6", 50]
});

export const TORPEDO_RULES = Object.freeze({
  depthInches: 0.25,
  visualDetectionRange: 4,
  targetModifier: -6,
  homingRange: 24,
  homingTurnDegrees: 15,
  wireTurnDegrees: 15,
  wireMaxLaunchSpeed: 50,
  wireCutByHydrofoilChance: 3,
  homingCost: 350,
  homingWeightFactor: 1.2,
  wireCost: 200
});

export function torpedoSpec(type, {highVelocity = false, homing = false, wireGuided = false, laserGuided = false, armorPiercing = false} = {}) {
  const [baseCost, baseWeight, spaces, dp, baseDamage, baseSpeed] = TORPEDO_TYPES[choice(type, Object.keys(TORPEDO_TYPES), "torpedo type")];
  // High-velocity doubles base cost BEFORE homing, wire guidance, or proximity fuses (p. 78).
  // Armor-piercing warhead costs 1.5x and adds +1 per die of damage with no burst (p. 80).
  let cost = baseCost * (highVelocity ? 2 : 1) * (armorPiercing ? 1.5 : 1);
  if (laserGuided && homing) throw new Error("A homing torpedo cannot follow a laser.");
  if (laserGuided) cost += 200;
  if (homing) cost += TORPEDO_RULES.homingCost;
  if (wireGuided) cost += TORPEDO_RULES.wireCost;
  const weight = Math.round(baseWeight * (homing ? TORPEDO_RULES.homingWeightFactor : 1));
  const diceCount = Number(baseDamage.split("d")[0]);
  const damage = armorPiercing ? `${baseDamage}+${diceCount}` : baseDamage;
  return {
    type,
    cost: Math.round(cost),
    weight,
    spaces,
    dp,
    damage,
    burst: !armorPiercing,
    speed: highVelocity ? 80 : baseSpeed,
    highVelocity,
    homing,
    wireGuided,
    ...(laserGuided ? {laserGuided:true} : {}),
    armorPiercing,
    canDropFromAircraft: !wireGuided
  };
}

// Underwater laser frequency tuning (p. 78): +25% cost; excludes infrared and X-ray beams.
export function blueGreenLaserCost(baseCost, {infrared = false, xray = false} = {}) {
  nonnegative(baseCost, "Laser base cost");
  if (infrared || xray) throw new Error("Infrared and X-ray lasers cannot be tuned for underwater blue-green operation.");
  return Math.round(baseCost * 1.25);
}

// Naval weapon placement & water-interaction checks (p. 67).
export function boatWeaponMountError(body, kind, mount) {
  if (!isWaterBody(body)) return "";
  if (kind === "atg") {
    if (body === "rowboat") return "An anti-tank gun cannot be mounted on a rowboat.";
    if ((body === "dinghy" || body === "speedboat") && mount !== "front" && mount !== "rear") {
      return "An anti-tank gun can only be mounted to the front or rear of a dinghy or speedboat.";
    }
  }
  return "";
}

export const WATER_WEAPON_EFFECTS = freezeMap({
  spikedropper: {effectiveOnWater: false, note: "Spikes sink immediately and have no effect on boats."},
  oil: {effectiveOnWater: false, note: "Plain oil has no effect on boats or swimmers."},
  flamingOil: {effectiveOnWater: true, hazard: false, hitsUnderbody: true, affectsSwimmers: true},
  mine: {effectiveOnWater: false, amphibiousCostFactor: 2, amphibiousHitsUnderbody: true},
  ice: {effectiveOnWater: true, actsAsDebris: true, disintegratesOnHit: true},
  smoke: {underwaterDurationSeconds: 15, staysUnderwater: true},
  paint: {underwaterDurationSeconds: 10},
  flameCloud: {ignitesUnderwater: false, actsAsPaintUnderwater: true},
  fragGrenadeUnderwater: {fragmentRadius: 0.25, concussionRadius: 10}
});

// Sonar detection range and depth-reading roll (p. 68).
export const SONAR_RANGES = Object.freeze({
  yacht: 1000,
  cruiser: 500,
  speedboat: 200,
  dinghy: 100,
  rowboat: 100,
  watercraftLight: 100,
  watercraftMedium: 100,
  watercraftHeavy: 100,
  torpedo: 20
});

export function sonarDetectionRange(targetKind) {
  return SONAR_RANGES[choice(targetKind, Object.keys(SONAR_RANGES), "sonar target")];
}

export function sonarDepthReading(actualDepth, roll) {
  nonnegative(actualDepth, "Actual water depth");
  const value = die(roll);
  const error = value <= 2 ? -0.5 : value <= 4 ? 0 : 0.5;
  return {reportedDepth: Math.max(0, actualDepth + error), error, roll: value};
}

// ---- Construction & Designer Integration Helpers ----

// Body table row [cost, weight, maxLoad, spaces, cargoSpaces, armorCost, armorWeight] matching BODIES in construction.mjs.
export function boatBodyRow(body) {
  const [cost, weight, maxLoad, spaces, cargoSpaces, armorCost, armorWeight] = BOAT_HULLS[choice(body, Object.keys(BOAT_HULLS), "boat hull")];
  return [cost, weight, maxLoad, spaces, cargoSpaces, armorCost, armorWeight];
}

export function watercraftBodyRow(body) {
  const [cost, weight, maxLoad, spaces, cargoSpaces, armorCost, armorWeight] = WATERCRAFT_FRAMES[choice(body, Object.keys(WATERCRAFT_FRAMES), "personal watercraft frame")];
  return [cost, weight, maxLoad, spaces, cargoSpaces, armorCost, armorWeight];
}

export const BOAT_LOCKED = "After the first build, a boat's enclosure roof, deck, jet drive, hydrofoils, twin-hull and weighted keel cannot be changed on this vehicle; they are part of the original design.";

export const builtBoat = design => isWaterBody(design?.body) ? {
  boatTop: String(design.boatTop ?? "none"),
  boatDeck: Boolean(design.boatDeck || design.body === "cruiser" || design.body === "yacht"),
  jetDrive: Boolean(design.jetDrive),
  hydrofoils: Boolean(design.hydrofoils),
  metalHydrofoils: Boolean(design.metalHydrofoils),
  twinHull: Boolean(design.twinHull),
  ...(design.externalKeel ? {externalKeel:true} : {}),
  weightedKeel: Boolean(design.weightedKeel)
} : {boatTop: "none", boatDeck: false, jetDrive: false, hydrofoils: false, metalHydrofoils: false, twinHull: false, weightedKeel: false};

export const BOAT_DESIGN_FLAGS = Object.freeze(["streamlined", "sloped", "boatDeck", "jetDrive", "hydrofoils", "metalHydrofoils", "twinHull", "weightedKeel"]);
export const WATERCRAFT_DESIGN_FLAGS = Object.freeze(["streamlined", "sloped", "hydrofoils", "metalHydrofoils"]);

const kept = (offered, current) => current === undefined || current === "" || offered.includes(current) ? [...offered] : [...offered, current];

export function boatDesignerChoices(design = {}) {
  if (!isBoatHull(design.body)) throw new RangeError(`Not a boat hull: ${design.body}`);
  const plants = [...Object.keys(BOAT_PLANTS), ...Object.keys(GAS_ENGINES)];
  if (design.body === "rowboat" || design.body === "dinghy") plants.unshift("none");
  return {
    plant: kept(plants, design.plant),
    boatTop: kept(["none", "half", "full"], design.boatTop ?? "none"),
    flag: name => BOAT_DESIGN_FLAGS.includes(name) || Boolean(design[name]),
    wheels: 0
  };
}

export function watercraftDesignerChoices(design = {}) {
  if (!isWatercraftFrame(design.body)) throw new RangeError(`Not a personal watercraft frame: ${design.body}`);
  return {
    plant: kept([...Object.keys(BOAT_PLANTS), ...Object.keys(GAS_ENGINES)], design.plant),
    flag: name => WATERCRAFT_DESIGN_FLAGS.includes(name) || Boolean(design[name]),
    wheels: 0
  };
}

// Neutral equipment & torpedo presets for boats and personal watercraft (Compendium pp. 67-68, 78, 87).
// Kept outside INSTALLABLE_PRESETS while BOATS_OFFERED is false so unverified naval gear does not enter land vehicle lists.
const boatComponent = (page, name, kind, cost, weight, spaces, dp, extras = {}) => Object.freeze({
  name,
  type: "component",
  img: "systems/ballistic-asphalt/assets/component.svg",
  flags: Object.freeze({"ballistic-asphalt": Object.freeze({source: Object.freeze({publication: "compendium-2e-1990", page})})}),
  system: Object.freeze({kind, cost, weight, spaces, durability: Object.freeze({value: dp, max: dp}), ...extras})
});

const boatWeapon = (page, name, damage, cost, weight, spaces, dp, extras = {}) => Object.freeze({
  name,
  type: "weapon",
  img: "systems/ballistic-asphalt/assets/weapon.svg",
  flags: Object.freeze({"ballistic-asphalt": Object.freeze({source: Object.freeze({publication: "compendium-2e-1990", page})})}),
  system: Object.freeze({
    kind: "torpedo", toHit: 7, damage, cost, weight, spaces,
    durability: Object.freeze({value: dp, max: dp}),
    ammunition: Object.freeze({value: 1, max: 1}),
    ammoCost: 0, ammoWeight: 0, disposable: true, burst: true, explosive: true, repairClass: "rocket",
    ...extras
  })
});

export const BOAT_PRESETS = Object.freeze({
  torpedoDecoy: DECOY_PRESET,
  bilgePump: boatComponent(67, "Bilge pump", "bilgePump", 500, 200, 1, 2),
  depthFinder: boatComponent(67, "Depth finder", "depthFinder", 500, 0, 0, 1),
  lifeRaft: boatComponent(68, "Inflatable life raft", "lifeRaft", 500, 25, 0, 2),
  oars: boatComponent(68, "Pair of oars", "oars", 25, 10, 1, 1),
  seaAnchor: boatComponent(68, "Sea anchor", "seaAnchor", 200, 10, 1, 1),
  sonar: boatComponent(68, "Marine sonar", "sonar", 4000, 100, 1, 2, {requiresPlant: true}),
  amphibiousConversion: boatComponent(87, "Amphibious hull conversion", "amphibiousMod", 6000, 200, 2, 4),
  miniTorpedo: boatWeapon(78, "Mini torpedo", "2d6", 200, 75, 0.5, 2),
  standardTorpedo: boatWeapon(78, "Standard torpedo", "4d6", 300, 100, 1, 3),
  heavyTorpedo: boatWeapon(78, "Heavy torpedo", "6d6", 600, 200, 2, 4)
});

