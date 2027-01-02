// SPDX-License-Identifier: GPL-3.0-only
// Independent test-only Deluxe Edition (1985) rules verifier (#837).
// Numeric values verified directly from Deluxe 1985 printed pp. 10-11, 15-16, 20, 25-52, 57-58.
// Printed-table errata resolved by prose/formula or primary Weapon List:
//   (a) p. 31 Compact LRFP prints 31.5/6.6; prose 2.5x = 32.5/6.6 (formula used).
//   (b) p. 35 Lt. Sidecar LR/LRFP weight prints 6.6; prose +10% = 5.5 (formula used).
//   (c) p. 30 summary table prints HDOJ (heavyOil) as 2 spaces; p. 15 Weapon List prints 3 (3 used).
// Cross-checked against #827 once module/rules/deluxe/* merges to main.
import {bodyFacings, isTruckBody, CAB_FACINGS, BED_FACINGS} from "../../module/rules/armor-locations.mjs";
import {isBusBody, bedArmorPlaces, TRUCK_BEDS, TRUCK_CABS, BUS_BODIES, TRUCK_PLANTS, BED_ARMOR, OPEN_BED_BOX_SPACES, TIPPER_WEAPON_SPACES} from "../../module/rules/oversized.mjs";
import {isCarTrailer, isFlatbedTrailer, isLongCarTrailer, isVanTrailer, trailerWheels, CAR_TRAILERS, TRAILER_HITCHES, HITCH_RELEASES, FLATBED_BOX_SPACES} from "../../module/rules/car-trailers.mjs";
import {isTractorBody, isSleeperTractor, isSemiTrailer, isSemiFlatbed, TRACTOR_BODIES, SEMI_TRAILERS, KINGPINS, SEMI_FLATBED_BOX_SPACES, SEMI_DUMPER_WEAPON_SPACES, FULL_TRAILER_FRONT_OPTIONS} from "../../module/rules/big-rigs.mjs";
import {isHelicopterBody, HELICOPTER_BODIES, HELICOPTER_PLANTS, HELICOPTER_ACCESSORIES, GRASSHOPPER_SPEC} from "../../module/rules/helicopters.mjs";
import {isCycleBody, isTrikeBody, DROPPED_WEAPON_KINDS} from "../../module/rules/cycles-trikes.mjs";
import {isGasEngine} from "../../module/rules/gasoline.mjs";
import {terrainTagAdmission, sceneTerrainRegions} from "../../module/rules/terrain-scene.mjs";
import {buildingWalls} from "../../module/rules/buildings.mjs";
import {edgeWallRefusal} from "../../module/rules/edges.mjs";
import {INSTALLABLE_PRESETS} from "../../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../../module/data/personal-equipment.mjs";
import {DIVISIONS, MAP_SIZE_TIERS, SKILL_TIERS} from "../../module/data/samples/deluxe/catalog-roster.mjs";

// Deluxe 1985 pp. 26-27: exactly 10 core skills (running is free at 0).
export const DELUXE_SKILLS = Object.freeze([
  "driving", "cyclist", "trucker", "helicopterPilot",
  "gunnery", "handgunner", "running", "martialArts", "paramedic", "mechanic"
]);
const TOP_LEVEL_SKILLS = new Set(["driving", "gunnery", "mechanic"]);

// Deluxe 1985 p. 29: 7 car bodies [cost, weight, maxLoad, spaces, cargoSpaces, armorCost, armorWt].
export const DELUXE_CAR_BODIES = Object.freeze({
  subcompact: Object.freeze([300, 1000, 2300, 7, 0, 11, 5]),
  compact: Object.freeze([400, 1300, 3700, 10, 0, 13, 6]),
  midsize: Object.freeze([600, 1600, 4800, 13, 0, 16, 8]),
  luxury: Object.freeze([800, 1800, 5500, 19, 0, 20, 10]),
  wagon: Object.freeze([800, 1800, 5500, 14, 7, 20, 10]),
  pickup: Object.freeze([900, 2100, 6500, 13, 11, 22, 11]),
  van: Object.freeze([1000, 2000, 6000, 24, 6, 30, 14])
});

// Deluxe 1985 p. 35: cycles, sidecars, and trikes.
export const DELUXE_CYCLE_BODIES = Object.freeze({
  cycleLight: Object.freeze([200, 250, 800, 4, 0, 10, 4]),
  cycleMedium: Object.freeze([300, 300, 1100, 5, 0, 11, 5]),
  cycleHeavy: Object.freeze([400, 350, 1300, 7, 0, 12, 6])
});
export const DELUXE_SIDECARS = Object.freeze({
  lightSidecar: Object.freeze({ cost: 300, weight: 200, maxLoad: 400, spaces: 2, armorCost: 5, armorWeight: 5 }),
  heavySidecar: Object.freeze({ cost: 450, weight: 350, maxLoad: 750, spaces: 3, armorCost: 5, armorWeight: 6 })
});
export const DELUXE_TRIKE_BODIES = Object.freeze({
  trikeLight: Object.freeze([250, 300, 1600, 8, 0, 11, 5]),
  trikeMedium: Object.freeze([300, 500, 2100, 10, 0, 12, 6]),
  trikeHeavy: Object.freeze([400, 700, 2800, 12, 0, 14, 7]),
  trikeXL: Object.freeze([550, 950, 3500, 14, 0, 16, 8])
});

// Deluxe 1985 p. 29 & p. 35: electric plants [cost, weight, spaces, dp, power, topSpeed].
export const DELUXE_CAR_PLANTS = Object.freeze({
  car1: Object.freeze([500, 500, 3, 5, 800, 80]),
  car2: Object.freeze([1000, 700, 4, 8, 1400, 90]),
  car3: Object.freeze([2000, 900, 5, 10, 2000, 100]),
  car4: Object.freeze([3000, 1100, 6, 12, 2600, 100]),
  car6: Object.freeze([12000, 2000, 8, 15, 6700, 120])
});
export const DELUXE_CYCLE_PLANTS = Object.freeze({
  cycle1: Object.freeze([500, 100, 1, 2, 400, 90]),
  cycle2: Object.freeze([1000, 150, 1, 3, 600, 100]),
  cycle3: Object.freeze([1500, 175, 2, 4, 800, 100]),
  cycle4: Object.freeze([2000, 200, 2, 5, 1000, 100]),
  cycle5: Object.freeze([3000, 250, 3, 6, 1200, 100])
});
// Deluxe 1985 p. 48: indexed by helicopter power plant key.
export const DELUXE_HELI_TOP_SPEED = Object.freeze({
  heliMini: 180, heliSmall: 200, heliStandard: 200, heliSuper: 200
});
export const DELUXE_TRUCK_TOP_SPEED = 100;
export const DELUXE_POWER_UNITS = 200;

// Deluxe 1985 p. 30 & p. 57: 6 discrete car tires [cost, weight, dp, hcBonus].
// Cycle / mini-trailer tires weigh half (offroadSolid: $600, 40 lb, 12 DP on cycles).
export const DELUXE_CAR_TIRES = Object.freeze({
  standard: Object.freeze([50, 30, 4, 0]),
  reinforced: Object.freeze([100, 40, 6, 0]),
  resistant: Object.freeze([200, 50, 9, 0]),
  radial: Object.freeze([500, 60, 8, 1]),
  solid: Object.freeze([500, 75, 12, 0]),
  offroadSolid: Object.freeze([600, 80, 12, 0])
});
// Deluxe 1985 p. 37: 4 truck tires [cost, weight, dp].
export const DELUXE_TRUCK_TIRES = Object.freeze({
  standard: Object.freeze([150, 60, 6]),
  reinforced: Object.freeze([300, 80, 9]),
  resistant: Object.freeze([600, 100, 14]),
  solid: Object.freeze([1500, 150, 18])
});

// Deluxe 1985 p. 31: 4 plastic armor types [costFactor, weightFactor].
export const DELUXE_ARMOR_TYPES = Object.freeze({
  plastic: Object.freeze([1, 1]),
  fireproof: Object.freeze([2, 1]),
  reflective: Object.freeze([1.1, 1.1]),
  reflectiveFireproof: Object.freeze([2.5, 1.1])
});

// Deluxe 1985 p. 29: car chassis [priceFactor, loadFactor] and suspension [priceFactor, hc].
export const DELUXE_CHASSIS = Object.freeze({
  light: Object.freeze([-0.2, -0.1]),
  standard: Object.freeze([0, 0]),
  heavy: Object.freeze([0.5, 0.1]),
  extraHeavy: Object.freeze([1, 0.2])
});
export const DELUXE_CAR_SUSPENSION = Object.freeze({
  light: Object.freeze([0, 1]),
  improved: Object.freeze([1, 2]),
  heavy: Object.freeze([1.5, 3]),
  offroad: Object.freeze([5, 2])
});
// Deluxe 1985 pp. 35 & 58: off-road suspension is 300% cost, HC 2 on cycles/trikes; sidecars keep 3 suspensions.
export const DELUXE_CYCLE_SUSPENSION = Object.freeze({
  light: Object.freeze([0, 0]),
  improved: Object.freeze([1, 1]),
  heavy: Object.freeze([2, 2]),
  offroad: Object.freeze([3, 2])
});
export const DELUXE_SIDECAR_SUSPENSION = Object.freeze({
  light: Object.freeze([0, 0]),
  improved: Object.freeze([1, 1]),
  heavy: Object.freeze([2, 2])
});

export const DELUXE_DISALLOWED_BODIES = new Set([
  "sedan", "camper", "semiDualFlatbed", "formulaOne", "canAm", "sprint", "funnyCar", "dragster"
]);

// Explicit allowlist of verified Deluxe 1985 vehicle presets (pp. 15-16, 20, 30-33, 48-49, 57-58).
// Note: jettisonJoining (Classic p. 53) is intentionally excluded.
export const DELUXE_ALLOWED_PRESETS = Object.freeze(new Set([
  // Weapons (incl. remote/dual mines & tear gas smoke per p. 20)
  "gun", "rotary", "cannon", "recoilless", "antiArmor", "tankGun",
  "rocket", "lightRocket", "mediumRocket", "miniRocket", "rocketPod",
  "microLauncher", "launcher", "radarMissile", "wireMissile",
  "lightLaser", "laser", "heavyLaser",
  "flame", "heavyFlame", "grenadeLauncher",
  "mine", "remoteMine", "dualMine", "improvedMine", "remoteImprovedMine", "dualImprovedMine",
  "spikes", "oil", "heavyOil", "burningOil", "heavyBurningOil",
  "smoke", "heavySmoke", "tearGasSmoke", "paint", "heavyPaint",
  "oilGun", "illuminationLauncher", "bomb", "clusterBomb",
  // Turrets, Cupolas & Deluxe 3-space Rocket Platform (p. 31)
  "turret1", "turret2", "turret3", "popup1", "popup2", "popup3",
  "universalTurret1", "universalTurret2", "universalTurret3",
  "universalPopup1", "universalPopup2", "universalPopup3",
  "gunnerTurret3", "gunnerPopup3", "rocketPlatform3",
  // Accessories & Hardware (pp. 30-33, 48-49)
  "spoiler", "airdam", "wheelguard", "guardActuator", "ramplate", "bodyBlades",
  "brushcutter", "cycleBlades",
  "extinguisher", "improvedExtinguisher",
  "aimComputer", "precisionAimComputer", "neuralAim", "weaponLink",
  "searchlight", "portableShopCase", "radar", "irSight", "soundSystem",
  "cargoDoorLeft", "cargoDoorRight", "lightTireChains",
  "bombBay", "skidStretcher", "winch", "vehicularParachute",
  // Deluxe Second Power Plants (p. 30)
  "secondPlantCar1", "secondPlantCar2", "secondPlantCar3", "secondPlantCar4", "secondPlantCar6",
  "cargoPlantCar1", "cargoPlantCar2", "cargoPlantCar3", "cargoPlantCar4", "cargoPlantCar6",
  "secondPlantCycle1", "secondPlantCycle2", "secondPlantCycle3", "secondPlantCycle4", "secondPlantCycle5"
]));

// Deluxe 1985 p. 31: rocket platforms carry single rockets only (not launchers or pods).
const DELUXE_ROCKET_KEYS = new Set(["rocket", "mediumRocket", "lightRocket", "miniRocket"]);

// Deluxe 1985 pp. 25, 32: grenade prices per round loaded into a vehicle/hand grenade launcher.
const DELUXE_GRENADE_COSTS = Object.freeze({
  blastGrenade: 25,
  irritantGrenade: 30,
  smokeGrenade: 20,
  concussionGrenade: 40,
  paintGrenade: 20
});

// Deluxe 1985 pp. 25 & 32: exactly 18 legal personal weapons & gear items.
export const DELUXE_PERSONAL_KEYS = Object.freeze(new Set([
  "smg", "rifle", "shotgun", "heavyPistol", "lightPistol",
  "blastGrenade", "irritantGrenade", "smokeGrenade", "concussionGrenade",
  "paintGrenade", "limpetMine", "grenadeLauncher", "lightAntiTank",
  "compactAntiTank", "portableFlamethrower", "bodyArmor", "improvedArmor",
  "tools"
]));

// Matches Foundry v14 DriverData.bodyArmorType choices for Deluxe 1985.
const DELUXE_BODY_ARMOR_TYPES = new Set(["legacy", "standard", "improved"]);

const VALID_ITEM_LOCATIONS = new Set(["", "equipment", "cargo", "bedBox", "cargoPlant"]);
const BOX_FACINGS = new Set(["front", "rear", "left", "right", "top", "underbody"]);
const CARRIER_MOUNTS = new Set(["rear", "leftBack", "rightBack", "topBack", "underbodyBack"]);
const FRONT_HALF_MOUNTS = new Set(["front", "left", "right", "top", "underbody"]);
const HELI_GRASS_PLANTS = new Set(["heliMini", "heliSmall"]);
const DISPOSABLE_NO_EXTRAMAG = new Set(["rocket", "lightRocket", "mediumRocket", "miniRocket", "rocketPod", "bomb", "clusterBomb"]);

// Deluxe 1985 p. 36: allowed side-mounted offensive weapons on trikes.
const TRIKE_SIDE_WEAPON_KEYS = new Set([
  "gun", "flame", "heavyFlame", "lightLaser", "laser", "heavyLaser",
  "recoilless", "rocket", "lightRocket", "mediumRocket", "miniRocket",
  "rocketPod", "microLauncher", "launcher"
]);

// Deluxe 1985 allowed terrain region kinds (excludes Classic banked/climb, Dueltrack slope & Road-Atlas kinds).
export const DELUXE_TERRAIN_KINDS = new Set([
  "paved", "shoulder", "gravel", "offroad", "water", "ditch", "debris",
  "obstacle", "rubble", "fixedObstacle", "ramp", "bunker", "curb",
  "crashBarrier"
]);

const isDeluxeCarBody = body => typeof body === "string" && Object.hasOwn(DELUXE_CAR_BODIES, body);
const isTrailerBody = body => isCarTrailer(body) || isSemiTrailer(body);
const own = (obj, key) => (typeof key === "string" && Object.hasOwn(obj, key) ? obj[key] : undefined);

function requireNonNegInt(value, label, errors) {
  if (typeof value !== "number" || !Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
    errors.push(`${label} must be a non-negative integer; received ${String(value)}.`);
    return 0;
  }
  return value;
}

function validateArmorMap(map, label, errors) {
  if (map === undefined || map === null) return;
  if (typeof map !== "object" || Array.isArray(map)) {
    errors.push(`${label} must be an object.`);
    return;
  }
  for (const [face, pts] of Object.entries(map)) {
    requireNonNegInt(pts, `${label}.${face}`, errors);
  }
}

function validateGrenadeRounds(rounds, label, errors) {
  let cost = 0;
  let weight = 0;
  if (rounds === undefined) return { cost, weight };
  if (!Array.isArray(rounds)) {
    errors.push(`${label} must be an array.`);
    return { cost, weight };
  }
  if (rounds.length > 10) errors.push(`${label} holds at most 10 grenades; got ${rounds.length}.`);
  for (const round of rounds) {
    if (typeof round !== "string" || !Object.hasOwn(DELUXE_GRENADE_COSTS, round)) {
      errors.push(`Unsupported Deluxe grenade round "${String(round)}".`);
    } else {
      cost += DELUXE_GRENADE_COSTS[round];
      weight += 4;
    }
  }
  return { cost, weight };
}

const sumObj = (obj, faces) => faces.reduce((sum, face) => {
  const val = obj?.[face];
  return typeof val === "number" && Number.isFinite(val) && val >= 0 ? sum + val : sum;
}, 0);

function checkDisallowedDesignFlags(design, errors) {
  for (const key of ["streamlined", "sloped", "lightFrame", "windShell", "extraCells", "highOutputCells",
    "emergencyPlate", "windjammer", "windjammerRetract", "camperShell",
    "platinumCatalysts", "superconductors", "radial", "offroad",
    "steelbelt", "tireFireproof", "slick", "snowTire",
    "retractableLandingGear", "cacr", "improvedTail", "weaponWingSize"]) {
    if (design[key]) errors.push(`Option "${key}" is not allowed in Deluxe 1985.`);
  }
  for (const key of ["cabExtension", "windShellArmor", "fifthWheelGuard", "windjammerArmor", "hitchArmor",
    "mainRotorArmor", "tailRotorArmor", "extraMainBlades", "extraTailBlades", "maneuverFoils", "wingArmor"]) {
    if (design[key] !== undefined && design[key] !== 0) {
      const val = Number(design[key]);
      if (!Number.isFinite(val) || val !== 0) errors.push(`Option "${key}" is not allowed in Deluxe 1985.`);
    }
  }
  if (Array.isArray(design.engineMods) && design.engineMods.length > 0) {
    errors.push('Option "engineMods" is not allowed in Deluxe 1985.');
  }
  if (Array.isArray(design.wheelTires) && design.wheelTires.length > 0) {
    errors.push('Option "wheelTires" is not allowed in Deluxe 1985.');
  }
  if (design.metalFinish && design.metalFinish !== "plain") {
    errors.push(`Metal finish "${design.metalFinish}" is not allowed in Deluxe 1985.`);
  }
  if (design.sidecarMetalFinish && design.sidecarMetalFinish !== "plain") {
    errors.push(`Sidecar metal finish "${design.sidecarMetalFinish}" is not allowed in Deluxe 1985.`);
  }
  if (design.trailerConversion && design.trailerConversion !== "reefer") {
    errors.push(`Trailer conversion "${design.trailerConversion}" is not allowed in Deluxe 1985.`);
  }
  if (design.rearTires !== undefined && design.rearTires !== null) {
    if (typeof design.rearTires !== "object" || Array.isArray(design.rearTires)) {
      errors.push("design.rearTires must be an object.");
    } else {
      const hasAnyRearOverride = Boolean(design.rearTires.tire) ||
        ["steelbelt", "tireFireproof", "slick", "snowTire", "radial", "offroad"].some(k => Boolean(design.rearTires[k]));
      if (!isDeluxeCarBody(design.body ?? "") && hasAnyRearOverride) {
        errors.push("Rear tire overrides are only allowed on cars.");
      }
      for (const key of ["steelbelt", "tireFireproof", "slick", "snowTire", "radial", "offroad"]) {
        if (design.rearTires[key]) errors.push(`Rear tire option "${key}" is not allowed in Deluxe 1985.`);
      }
      if (design.rearTires.tire === "plasticCore") errors.push("Plastic-core tires are not allowed in Deluxe 1985.");
    }
  }
}

function itemPresetInfo(spec, errors) {
  const key = spec?.preset;
  if (typeof key !== "string" || !Object.hasOwn(INSTALLABLE_PRESETS, key)) return null;
  if (spec.overrides !== undefined && spec.overrides !== null) {
    if (typeof spec.overrides !== "object" || Array.isArray(spec.overrides)) {
      errors.push(`Equipment "${key}" overrides must be an object.`);
    } else if (Object.keys(spec.overrides).length > 0) {
      errors.push(`Equipment "${key}" cannot override authoritative preset stats.`);
    }
  }
  const preset = INSTALLABLE_PRESETS[key];
  return { key, preset, system: preset.system };
}

function deluxeWeaponStats(key, preset, spec, errors) {
  const s = preset.system;
  // Deluxe p. 15 / pp. 16 & 30 deviations on overlapping preset keys:
  if (key === "tankGun") return { cost: 11000, weight: 1400, spaces: 10, dp: 10 };
  if (key === "radarMissile") return { cost: 7000, weight: 400, spaces: 2, dp: 1 };
  if (key === "wireMissile") return { cost: 3300, weight: 230, spaces: 2, dp: 2 };
  if (key === "heavyFlame") return { cost: 1750, weight: 750, spaces: 3, dp: 3 };
  if (key === "burningOil") return { cost: 1175, weight: 80, spaces: 2, dp: 3 };
  if (key === "heavyBurningOil") return { cost: 1950, weight: 140, spaces: 3, dp: 4 };
  if (key === "illuminationLauncher") return { cost: 750, weight: 125, spaces: 1, dp: 2 };
  if (key === "grenadeLauncher") {
    const gr = validateGrenadeRounds(spec?.grenadeRounds, "grenadeLauncher.grenadeRounds", errors);
    return { cost: 1000 + gr.cost, weight: 200 + gr.weight, spaces: 2, dp: 2 };
  }
  const maxAmmo = Number(s.ammunition?.max ?? 0);
  const loadedCost = Number(s.cost ?? 0) + maxAmmo * Number(s.ammoCost ?? 0);
  const loadedWeight = Number(s.weight ?? 0) + maxAmmo * Number(s.ammoWeight ?? 0);
  return { cost: loadedCost, weight: loadedWeight, spaces: Number(s.spaces ?? 0), dp: Number(s.durability?.max ?? 1) };
}

// Deluxe pp. 34, 41. Include all carried and towed weight for light vehicles.
export function deluxeLightAcceleration(power, weight) {
  if (weight > 3 * power) return 0;
  if (weight > 2 * power) return 5;
  return weight > power ? 10 : 15;
}

export function deluxeConstruction(entry) {
  const errors = [];
  if (!entry || typeof entry !== "object") {
    errors.push("Vehicle entry must be an object.");
    return { valid: false, errors, cost: 0, weight: 0, maxLoad: 0, spaces: 0, usedSpaces: 0, cargoSpaces: 0, cargoUsed: 0, acceleration: 0, topSpeed: 0, handlingClass: 0, powerUnits: DELUXE_POWER_UNITS };
  }
  const d = entry.design ?? {};
  if (typeof d.body !== "string") {
    errors.push("Unsupported Deluxe 1985 body (expected a string).");
    return { valid: false, errors, cost: 0, weight: 0, maxLoad: 0, spaces: 0, usedSpaces: 0, cargoSpaces: 0, cargoUsed: 0, acceleration: 0, topSpeed: 0, handlingClass: 0, powerUnits: DELUXE_POWER_UNITS };
  }
  const body = d.body;
  if (DELUXE_DISALLOWED_BODIES.has(body)) {
    errors.push(`Body "${body}" is not available in Deluxe 1985.`);
    return { valid: false, errors, cost: 0, weight: 0, maxLoad: 0, spaces: 0, usedSpaces: 0, cargoSpaces: 0, cargoUsed: 0, acceleration: 0, topSpeed: 0, handlingClass: 0, powerUnits: DELUXE_POWER_UNITS };
  }
  if (entry.division !== undefined && entry.division !== "" && !own(DIVISIONS, entry.division)) {
    errors.push(`Unknown division "${String(entry.division)}".`);
  }
  const isGrasshopper = Boolean(d.grasshopper);
  const validGrasshopperBody = isGrasshopper && ["midsize", "luxury"].includes(body);
  if (isGrasshopper && !validGrasshopperBody) {
    errors.push("The Deluxe 1985 helicopter conversion fits midsize or luxury cars only.");
  }
  if (!isGrasshopper && (d.plant === "car5" || (typeof d.plant === "string" && isGasEngine(d.plant)))) {
    errors.push(`Power plant "${d.plant}" is not available in Deluxe 1985.`);
  }
  if (d.armorType && !own(DELUXE_ARMOR_TYPES, d.armorType)) {
    errors.push(`Armor type "${d.armorType}" is not available in Deluxe 1985.`);
  }
  if (d.sidecarArmorType && !own(DELUXE_ARMOR_TYPES, d.sidecarArmorType)) {
    errors.push(`Sidecar armor type "${d.sidecarArmorType}" is not available in Deluxe 1985.`);
  }
  checkDisallowedDesignFlags(d, errors);

  // Strict numeric validation on all counts and armor maps.
  const defaultCrew = isTrailerBody(body) ? 0 : 1;
  const crew = entry.crew === undefined ? defaultCrew : requireNonNegInt(entry.crew, "crew", errors);
  if (isTrailerBody(body) && crew > 0) {
    errors.push("Trailers cannot carry a driver in crew.");
  }
  const gunners = entry.gunners === undefined ? 0 : requireNonNegInt(entry.gunners, "gunners", errors);
  const passengers = entry.passengers === undefined ? 0 : requireNonNegInt(entry.passengers, "passengers", errors);
  const luxuryPassengers = d.luxuryPassengers === undefined ? 0 : requireNonNegInt(d.luxuryPassengers, "design.luxuryPassengers", errors);
  const sleeperAreas = d.sleeperAreas === undefined ? 0 : requireNonNegInt(d.sleeperAreas, "design.sleeperAreas", errors);
  const frontWheels = d.trailerFrontWheels === undefined ? 0 : requireNonNegInt(d.trailerFrontWheels, "design.trailerFrontWheels", errors);
  validateArmorMap(entry.armor, "armor", errors);
  validateArmorMap(entry.metal, "metal", errors);
  validateArmorMap(entry.sidecarArmor, "sidecarArmor", errors);
  validateArmorMap(entry.sidecarMetal, "sidecarMetal", errors);
  validateArmorMap(entry.bedBoxArmor, "bedBoxArmor", errors);
  validateArmorMap(entry.bedBoxMetal, "bedBoxMetal", errors);

  const chassisKey = d.chassis === undefined || d.chassis === "" ? "standard" : d.chassis;
  const chassisLookup = own(DELUXE_CHASSIS, chassisKey);
  if (!chassisLookup) {
    errors.push(`Invalid chassis "${String(chassisKey)}".`);
  }
  const chassis = chassisLookup ?? DELUXE_CHASSIS.standard;
  const armorFactors = own(DELUXE_ARMOR_TYPES, d.armorType || "plastic") ?? [1, 1];
  const [armorCF, armorWF] = armorFactors;
  const items = Array.isArray(entry.items) ? entry.items : [];
  if (entry.items !== undefined && !Array.isArray(entry.items)) errors.push("items must be an array.");

  const supportsBedBox = (isTruckBody(body) && d.bed === "open") || isFlatbedTrailer(body) || isSemiFlatbed(body);

  let baseCost = 0, baseWeight = 0, maxLoad = 0, spaces = 0, cargoSpaces = 0;
  let armorCostRate = 0, armorWeightRate = 0;
  let cost = 0, weight = 0, usedSpaces = 0, cargoUsed = 0;
  let hc = 0, acceleration = 0, airAcceleration = 0, topSpeed = 0, plantPF = 0, plantTop = 0;
  let oversized = false, allowTurret = true, maxTurretCap = 2, maxTurrets = 1;
  let frontSlotCount = 0, backSlotCount = 0;
  let frontTurretCount = 0, frontTurretCap = 0, frontTurretUsed = 0, frontMannedCount = 0;
  let backTurretCount = 0, backTurretCap = 0, backTurretUsed = 0, backMannedCount = 0;
  let rocketPlatformCount = 0, rocketPlatformCap = 0, rocketPlatformUsed = 0;
  let legalFaces = bodyFacings(body);
  let tireCostEach = 0, tireWeightEach = 0, tireCount = 0;
  let hasSidecar = false, sidecarSpec = null, sidecarMaxLoad = 0, sidecarWeight = 0, sidecarSpaces = 0, sidecarUsed = 0, sidecarHC = 0;
  let hasSidecarWeapon = false;
  let hasFrontWheelguard = false;
  let hasBodyBlades = false;
  let bedBoxWeaponSpaces = 0, carrierWeaponSpaces = 0;
  let secondPlantCount = 0;
  let skidStretcherCount = 0;
  let freeRightCargoDoorUsed = false;

  if (isDeluxeCarBody(body)) {
    const [bc, bw, bl, bs, bcs, ac, aw] = DELUXE_CAR_BODIES[body];
    baseCost = bc; baseWeight = bw; maxLoad = Math.round(bl * (1 + chassis[1])); spaces = bs; cargoSpaces = bcs;
    armorCostRate = ac; armorWeightRate = aw;
    const susp = own(DELUXE_CAR_SUSPENSION, d.suspension || "light");
    if (!susp) errors.push(`Invalid car suspension "${d.suspension}".`);
    cost += bc + bc * chassis[0] + bc * (susp?.[0] ?? 0);
    weight += bw;
    hc = (susp?.[1] ?? 1) - (body === "van" ? 1 : 0);
    const wheels = d.wheels === undefined ? 4 : requireNonNegInt(d.wheels, "design.wheels", errors);
    if ((body === "pickup" || body === "van") && chassisKey === "extraHeavy" && wheels !== 6) {
      errors.push("Pickups and vans with an extra-heavy chassis must have six wheels.");
    }
    if (wheels === 6) {
      if (body !== "pickup" && body !== "van") errors.push("Six-wheel chassis is only allowed on pickups and vans.");
      cost += 100;
    } else if (wheels !== 4) {
      errors.push(`Invalid car wheel count ${wheels}.`);
    }
    tireCount = wheels;
    const frontTireKey = d.tire || "standard";
    const frontTire = own(DELUXE_CAR_TIRES, frontTireKey);
    const rearTireKey = d.rearTires?.tire || frontTireKey;
    const rearTire = own(DELUXE_CAR_TIRES, rearTireKey);
    if (!frontTire) errors.push(`Tire "${frontTireKey}" is not allowed in Deluxe 1985.`);
    if (!rearTire) errors.push(`Rear tire "${rearTireKey}" is not allowed in Deluxe 1985.`);
    if (frontTire && rearTire) {
      const rearCount = wheels === 6 ? 4 : 2;
      cost += frontTire[0] * 2 + rearTire[0] * rearCount;
      weight += frontTire[1] * 2 + rearTire[1] * rearCount;
      // Deluxe p. 30: front/rear mismatch does NOT penalize HC; it only withholds the all-wheel PR Radial +1 HC bonus.
      if (frontTireKey === "radial" && rearTireKey === "radial") hc += 1;
    }
    if (body === "subcompact") { allowTurret = false; maxTurretCap = 0; maxTurrets = 0; }
    else if (body === "compact") { maxTurretCap = 1; maxTurrets = 1; }
    else if (body === "van") { maxTurretCap = 3; maxTurrets = 1; }
    else { maxTurretCap = 2; maxTurrets = 1; }

    if (isGrasshopper) {
      if (d.plant && !HELI_GRASS_PLANTS.has(d.plant)) {
        errors.push(`Helicopter conversion cannot use power plant "${d.plant}"; choose heliMini or heliSmall only.`);
      }
      if (d.grasshopperPlant && d.plant && d.grasshopperPlant !== d.plant) {
        errors.push(`Conflicting conversion power plants: plant="${d.plant}" vs grasshopperPlant="${d.grasshopperPlant}".`);
      }
      const gPlantKey = d.grasshopperPlant || d.plant || "";
      const hPlant = own(HELICOPTER_PLANTS, gPlantKey);
      if (!hPlant || !HELI_GRASS_PLANTS.has(gPlantKey)) {
        errors.push("Helicopter conversion requires a mini or small helicopter power plant.");
      } else {
        cost += GRASSHOPPER_SPEC.cost + hPlant[0];
        weight += hPlant[1];
        usedSpaces += hPlant[2] + GRASSHOPPER_SPEC.extraPlantSpaces;
        plantPF = hPlant[4];
        plantTop = DELUXE_HELI_TOP_SPEED[gPlantKey];
      }
      allowTurret = false; maxTurretCap = 0; maxTurrets = 0;
    } else {
      const plant = own(DELUXE_CAR_PLANTS, d.plant);
      if (!plant) errors.push(`Car power plant "${d.plant}" is not allowed in Deluxe 1985.`);
      else {
        cost += plant[0]; weight += plant[1]; usedSpaces += plant[2]; plantPF = plant[4]; plantTop = plant[5];
      }
    }
    // Passenger spaces deferred until after item pass so cargo-space passengers are credited.
    usedSpaces += (crew + gunners) * 2;
    weight += (crew + gunners + passengers) * 150;
  } else if (isCycleBody(body)) {
    const [bc, bw, bl, bs, , ac, aw] = DELUXE_CYCLE_BODIES[body];
    if (chassisKey !== "standard") errors.push("Cycles cannot alter chassis strength.");
    const susp = own(DELUXE_CYCLE_SUSPENSION, d.suspension || "light");
    if (!susp) errors.push(`Invalid cycle suspension "${d.suspension}".`);
    if (gunners > 0) errors.push("Cycles cannot carry dedicated gunners.");
    if (passengers > 1) errors.push("Cycles can carry at most 1 passenger behind the driver.");
    baseCost = bc; baseWeight = bw; maxLoad = bl; spaces = bs; armorCostRate = ac; armorWeightRate = aw;
    if (d.wheels !== undefined) {
      const explicitWheels = requireNonNegInt(d.wheels, "design.wheels", errors);
      if (explicitWheels !== 2) errors.push(`Cycles require 2 wheels; received ${explicitWheels}.`);
    }
    cost += bc + bc * (susp?.[0] ?? 0); weight += bw; hc = susp?.[1] ?? 0;
    if (d.tire === "solid") errors.push("Cycles cannot use regular solid tires (use offroadSolid for Deluxe solid cycle tires).");
    const tire = own(DELUXE_CAR_TIRES, d.tire || "standard");
    if (!tire) errors.push(`Cycle tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else {
      tireCostEach = tire[0]; tireWeightEach = tire[1] / 2; tireCount = 2;
      cost += tireCostEach * 2; weight += tireWeightEach * 2;
      if (tire[3]) hc += tire[3];
    }
    const plant = own(DELUXE_CYCLE_PLANTS, d.plant);
    if (!plant) errors.push(`Cycle power plant "${d.plant}" is not allowed in Deluxe 1985.`);
    else { cost += plant[0]; weight += plant[1]; usedSpaces += plant[2]; plantPF = plant[4]; plantTop = plant[5]; }
    allowTurret = false; maxTurretCap = 0; maxTurrets = 0; legalFaces = ["front", "rear"];
    usedSpaces += crew * 2; weight += (crew + passengers) * 150;
    if (d.sidecar) {
      hasSidecar = true;
      sidecarSpec = own(DELUXE_SIDECARS, d.sidecar);
      if (!sidecarSpec) errors.push(`Invalid Deluxe sidecar "${d.sidecar}".`);
      else if (body === "cycleLight") errors.push("Only medium and heavy cycles may pull a sidecar.");
      else {
        const scSide = d.sidecarSide ?? "right";
        if (scSide !== "left" && scSide !== "right") {
          errors.push(`sidecarSide must be "left" or "right"; received "${String(scSide)}".`);
        }
        const scSusp = own(DELUXE_SIDECAR_SUSPENSION, d.sidecarSuspension || "light");
        if (!scSusp) errors.push(`Invalid sidecar suspension "${d.sidecarSuspension}".`);
        const [scCF, scWF] = own(DELUXE_ARMOR_TYPES, d.sidecarArmorType || "plastic") ?? [1, 1];
        const scFaces = ["front", "rear", "left", "right", "underbody"];
        for (const [face, pts] of Object.entries(entry.sidecarArmor ?? {})) {
          if (typeof pts === "number" && pts > 0 && !scFaces.includes(face)) {
            errors.push(face === "top"
              ? "Deluxe sidecars have no top armor facing."
              : `Sidecar cannot carry armor on facing "${face}".`);
          }
        }
        const scPts = sumObj(entry.sidecarArmor, scFaces);
        sidecarMaxLoad = sidecarSpec.maxLoad; sidecarSpaces = sidecarSpec.spaces; sidecarHC = scSusp?.[1] ?? 0;
        const scArmorWeight = Math.round(scPts * sidecarSpec.armorWeight * scWF);
        const scArmorCost = Math.round(scPts * sidecarSpec.armorCost * scCF);
        sidecarWeight = sidecarSpec.weight + tireWeightEach + scArmorWeight;
        cost += sidecarSpec.cost * (1 + (scSusp?.[0] ?? 0)) + tireCostEach + scArmorCost;
        hc += sidecarHC;
      }
    }
  } else if (isTrikeBody(body)) {
    const [bc, bw, bl, bs, , ac, aw] = DELUXE_TRIKE_BODIES[body];
    if (chassisKey !== "standard") errors.push("Trikes must use the standard chassis.");
    const susp = own(DELUXE_CYCLE_SUSPENSION, d.suspension || "light");
    if (!susp) errors.push(`Invalid trike suspension "${d.suspension}".`);
    const reversed = Boolean(d.reversed);
    baseCost = bc; baseWeight = bw; maxLoad = bl; spaces = bs - (reversed ? 1 : 0); armorCostRate = ac; armorWeightRate = aw;
    if (d.wheels !== undefined) {
      const explicitWheels = requireNonNegInt(d.wheels, "design.wheels", errors);
      if (explicitWheels !== 3) errors.push(`Trikes require 3 wheels; received ${explicitWheels}.`);
    }
    cost += bc + bc * (susp?.[0] ?? 0) + (reversed ? bc * 0.5 : 0);
    weight += bw; hc = (susp?.[1] ?? 0) + (reversed ? 1 : 0);
    const tire = own(DELUXE_CAR_TIRES, d.tire || "standard");
    if (!tire) errors.push(`Trike tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else {
      tireCount = 3; cost += tire[0] * 3; weight += (tire[1] / 2) * 3;
      if (tire[3]) hc += tire[3];
    }
    const plant = own(DELUXE_CYCLE_PLANTS, d.plant);
    if (!plant) errors.push(`Trike power plant "${d.plant}" is not allowed in Deluxe 1985.`);
    else { cost += plant[0]; weight += plant[1]; usedSpaces += plant[2]; plantPF = plant[4]; plantTop = plant[5]; }
    if (body === "trikeLight") { allowTurret = false; maxTurretCap = 0; maxTurrets = 0; }
    else if (body === "trikeMedium") { maxTurretCap = 1; maxTurrets = 1; }
    else { maxTurretCap = 2; maxTurrets = 1; }
    usedSpaces += (crew + gunners) * 2 + passengers;
    weight += (crew + gunners + passengers) * 150;
  } else if (isTruckBody(body)) {
    oversized = true;
    if (chassisKey === "light") errors.push("Ten-wheel trucks cannot use a light chassis.");
    if (d.suspension !== undefined && d.suspension !== "" && d.suspension !== "heavy") {
      errors.push(`Body "${body}" does not accept suspension "${String(d.suspension)}" (must be omitted or "heavy").`);
    }
    const [bc, bw, bl, bs, ac, aw] = TRUCK_CABS[body];
    baseCost = bc; baseWeight = bw; maxLoad = Math.round(bl * (1 + chassis[1])); spaces = bs; armorCostRate = ac; armorWeightRate = aw;
    cost += bc + bc * chassis[0]; weight += bw; hc = 1;
    const bedKey = d.bed || "";
    if (bedKey) {
      const bed = own(TRUCK_BEDS, bedKey);
      if (!bed) errors.push(`Invalid truck bed "${bedKey}".`);
      else { cost += bed[0]; weight += bed[1]; cargoSpaces = bed[2]; }
    }
    // Deluxe pp. 31, 37-38: bare cab allows 1 turret up to 4 sp; open/tipper allows 1 cab turret up to 4 sp; enclosed beds allow 2 turrets (cab + carrier).
    allowTurret = true;
    maxTurretCap = 4;
    maxTurrets = (bedKey === "box" || bedKey === "chilled" || bedKey === "tank") ? 2 : 1;
    legalFaces = [...CAB_FACINGS, ...bedArmorPlaces(bedKey)];
    const tire = own(DELUXE_TRUCK_TIRES, d.tire || "standard");
    if (!tire) errors.push(`Truck tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else { tireCount = 10; cost += tire[0] * 10; weight += tire[1] * 10; }
    if (d.wheels !== undefined) {
      const explicitWheels = requireNonNegInt(d.wheels, "design.wheels", errors);
      if (explicitWheels !== 10) errors.push(`Ten-wheel trucks require 10 wheels; received ${explicitWheels}.`);
    }
    const plant = own(TRUCK_PLANTS, d.plant);
    if (!plant) errors.push(`Truck power plant "${d.plant}" is not allowed in Deluxe 1985.`);
    else { cost += plant[0]; weight += plant[1]; usedSpaces += plant[2]; plantPF = plant[4]; plantTop = DELUXE_TRUCK_TOP_SPEED; }
    if (d.cabDoors && bedKey) cost += 200;
    // Deluxe p. 33/37: cab personnel 2 sp/150 lb; ten-wheeler passengers 1 sp/150 lb.
    usedSpaces += (crew + gunners) * 2 + passengers;
    weight += (crew + gunners + passengers) * 150;
  } else if (isBusBody(body)) {
    oversized = true;
    if (chassisKey === "light") errors.push("Buses cannot use a light chassis.");
    if (d.suspension !== undefined && d.suspension !== "" && d.suspension !== "heavy") {
      errors.push(`Body "${body}" does not accept suspension "${String(d.suspension)}" (must be omitted or "heavy").`);
    }
    const [bc, bw, bl, bs, ac, aw] = BUS_BODIES[body];
    baseCost = bc; baseWeight = bw; maxLoad = Math.round(bl * (1 + chassis[1])); spaces = bs; armorCostRate = ac; armorWeightRate = aw;
    cost += bc + bc * chassis[0]; weight += bw; hc = 1;
    maxTurretCap = 4;
    maxTurrets = body === "minibus" ? 1 : 2;
    const tire = own(DELUXE_TRUCK_TIRES, d.tire || "standard");
    if (!tire) errors.push(`Bus tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else { tireCount = 10; cost += tire[0] * 10; weight += tire[1] * 10; }
    if (d.wheels !== undefined) {
      const explicitWheels = requireNonNegInt(d.wheels, "design.wheels", errors);
      if (explicitWheels !== 10) errors.push(`Buses require 10 wheels; received ${explicitWheels}.`);
    }
    const plant = own(TRUCK_PLANTS, d.plant);
    if (!plant || ((body === "bus30" || body === "bus40") && ["truckSmall", "truckMedium"].includes(d.plant))) {
      errors.push(body === "minibus"
        ? `Bus power plant "${d.plant}" is not allowed in Deluxe 1985.`
        : "30- and 40-foot buses require a Regular, Large or Super truck power plant.");
    } else {
      cost += plant[0]; weight += plant[1]; usedSpaces += plant[2]; plantPF = plant[4]; plantTop = DELUXE_TRUCK_TOP_SPEED;
    }
    if (d.assaultRamp) { cost += 1000; weight += 100; usedSpaces += 1; }
    usedSpaces += (crew + gunners) * 2 + passengers * 2 + luxuryPassengers * 3;
    cost += luxuryPassengers * 500;
    weight += (crew + gunners) * 150 + (passengers + luxuryPassengers) * 200;
  } else if (isCarTrailer(body)) {
    if (d.suspension !== undefined && d.suspension !== "" && d.suspension !== "heavy") {
      errors.push(`Body "${body}" does not accept suspension "${String(d.suspension)}" (must be omitted or "heavy").`);
    }
    const [bc, bw, bl, bs, , ac, aw] = CAR_TRAILERS[body];
    if (d.trailerConversion === "reefer" && !isVanTrailer(body)) {
      errors.push("Refrigerated conversion is allowed on van car trailers only.");
    }
    const reefer = d.trailerConversion === "reefer" && isVanTrailer(body);
    baseCost = bc; baseWeight = bw;
    maxLoad = Math.round((reefer ? Math.floor(bl * 0.9) : bl) * (1 + chassis[1]));
    // Deluxe p. 40 rounds down the loss before subtracting it from capacity.
    spaces = reefer ? bs - Math.floor(bs / 10) : bs;
    armorCostRate = ac; armorWeightRate = aw;
    cost += bc + bc * chassis[0] + (reefer ? bc * 0.8 : 0);
    weight += reefer ? Math.round(bw * 1.15) : bw;
    const requiredWheels = trailerWheels(body);
    const wheels = d.wheels === undefined ? requiredWheels : requireNonNegInt(d.wheels, "design.wheels", errors);
    if (d.wheels !== undefined && wheels !== requiredWheels) {
      errors.push(`Car trailer "${body}" requires ${requiredWheels} wheels; received ${wheels}.`);
    }
    if (body === "trailerMini" && d.tire === "solid") {
      errors.push("Mini car trailers use motorcycle tires and cannot mount regular solid tires.");
    }
    const tire = own(DELUXE_CAR_TIRES, d.tire || "standard");
    if (!tire) errors.push(`Trailer tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else {
      tireCount = requiredWheels;
      const tw = body === "trailerMini" ? tire[1] / 2 : tire[1];
      cost += tire[0] * requiredWheels; weight += tw * requiredWheels;
    }
    if (isFlatbedTrailer(body)) {
      legalFaces = isLongCarTrailer(body) ? ["underbody", "underbodyBack"] : ["underbody"];
      allowTurret = false; maxTurretCap = 0; maxTurrets = 0;
    } else if (body === "trailerMini") { allowTurret = false; maxTurretCap = 0; maxTurrets = 0; }
    else if (body === "trailer6Van") { maxTurretCap = 1; maxTurrets = 1; }
    else if (body === "trailer10Van") { maxTurretCap = 2; maxTurrets = 1; }
    else if (body === "trailer15Van") { maxTurretCap = 3; maxTurrets = 1; }
    else { maxTurretCap = 4; maxTurrets = 2; }
    // Deluxe p. 33/40: car trailer passengers = 1 sp / 150 lb; gunners = 2 sp / 150 lb.
    usedSpaces += gunners * 2 + passengers;
    weight += (gunners + passengers) * 150;
  } else if (isTractorBody(body)) {
    oversized = true;
    if (chassisKey === "light") errors.push("Tractors cannot use a light chassis.");
    if (d.suspension !== undefined && d.suspension !== "" && d.suspension !== "heavy") {
      errors.push(`Body "${body}" does not accept suspension "${String(d.suspension)}" (must be omitted or "heavy").`);
    }
    maxTurretCap = 4; maxTurrets = 1;
    const [bc, bw, bl, bs, ac, aw] = TRACTOR_BODIES[body];
    baseCost = bc; baseWeight = bw; maxLoad = Math.round(bl * (1 + chassis[1])); spaces = bs; armorCostRate = ac; armorWeightRate = aw;
    cost += bc + bc * chassis[0]; weight += bw; hc = 0;
    const tire = own(DELUXE_TRUCK_TIRES, d.tire || "standard");
    if (!tire) errors.push(`Tractor tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else { tireCount = 10; cost += tire[0] * 10; weight += tire[1] * 10; }
    if (d.wheels !== undefined) {
      const explicitWheels = requireNonNegInt(d.wheels, "design.wheels", errors);
      if (explicitWheels !== 10) errors.push(`Tractors require 10 wheels; received ${explicitWheels}.`);
    }
    const plant = own(TRUCK_PLANTS, d.plant);
    if (!plant || ["truckSmall", "truckMedium"].includes(d.plant)) errors.push("Tractor requires Regular, Large or Super truck plant.");
    else { cost += plant[0]; weight += plant[1]; usedSpaces += plant[2]; plantPF = plant[4]; plantTop = DELUXE_TRUCK_TOP_SPEED; }
    // Deluxe p. 45: tractor cab personnel = 2 sp / 150 lb.
    usedSpaces += (crew + gunners + passengers) * 2 + sleeperAreas * 3;
    weight += (crew + gunners + passengers) * 150;
  } else if (isSemiTrailer(body)) {
    oversized = true;
    if (chassisKey !== "standard") errors.push("40-foot trailers have no chassis upgrade; chassis must be standard.");
    if (d.suspension !== undefined && d.suspension !== "" && d.suspension !== "heavy") {
      errors.push(`Body "${body}" does not accept suspension "${String(d.suspension)}" (must be omitted or "heavy").`);
    }
    const [bc, bw, bs, ac, aw] = SEMI_TRAILERS[body];
    baseCost = bc; baseWeight = bw; maxLoad = Infinity; spaces = bs; armorCostRate = ac; armorWeightRate = aw;
    cost += bc; weight += bw;
    const kingpin = d.kingpin || "standard";
    const kingpinCost = own(KINGPINS, kingpin);
    if (kingpinCost === undefined) errors.push(`Invalid kingpin "${String(kingpin)}".`);
    else cost += kingpinCost;
    if (!FULL_TRAILER_FRONT_OPTIONS.includes(frontWheels)) {
      errors.push(`trailerFrontWheels must be 0, 2, or 4; received ${frontWheels}.`);
    }
    const wheels = 8 + frontWheels;
    if (d.wheels !== undefined) {
      const explicitWheels = requireNonNegInt(d.wheels, "design.wheels", errors);
      if (explicitWheels !== wheels) errors.push(`40-foot trailer requires ${wheels} wheels; received ${explicitWheels}.`);
    }
    const tire = own(DELUXE_TRUCK_TIRES, d.tire || "standard");
    if (!tire) errors.push(`Semi-trailer tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else { tireCount = wheels; cost += tire[0] * wheels; weight += tire[1] * wheels; }
    if (d.wheelRamps) {
      if (body === "semiTanker" || body === "semiDumper") errors.push("Wheel ramps fit flatbeds, vans, and reefers only.");
      else { cost += 300; weight += 200; }
    }
    if (d.assaultRamp && (body === "semiVan" || body === "semiReefer")) {
      cost += 1000; weight += 100; usedSpaces += 1;
    }
    if (isSemiFlatbed(body)) { legalFaces = ["underbody", "underbodyBack"]; allowTurret = false; maxTurretCap = 0; maxTurrets = 0; }
    else if (body === "semiDumper") { legalFaces = bodyFacings(body).filter(f => f !== "top" && f !== "topBack"); allowTurret = false; maxTurretCap = 0; maxTurrets = 0; }
    else { maxTurretCap = 4; maxTurrets = 2; }
    // Deluxe p. 46: 40' semi-trailer passengers = 2 sp / 150 lb.
    usedSpaces += (gunners + passengers) * 2;
    weight += (gunners + passengers) * 150;
  } else if (isHelicopterBody(body)) {
    const [bc, bw, bs, bcs, bhc, , , ac, aw] = HELICOPTER_BODIES[body];
    if (chassisKey !== "standard") errors.push("Helicopters cannot alter chassis strength.");
    if (d.suspension) errors.push("Helicopters do not have a vehicle suspension option.");
    if (d.tire) errors.push("Helicopters do not use road tires.");
    if (d.wheels !== undefined) {
      const explicitWheels = requireNonNegInt(d.wheels, "design.wheels", errors);
      if (explicitWheels !== 0) errors.push(`Deluxe helicopters require 0 wheels; received ${explicitWheels}.`);
    }
    baseCost = bc; baseWeight = bw; spaces = bs; cargoSpaces = bcs; armorCostRate = ac; armorWeightRate = aw; hc = bhc;
    cost += bc; weight += bw;
    if (d.stowaway) {
      if (body !== "heliOneMan") errors.push("Collapsible kit is for the one-seat helicopter only.");
      else cost += 1000;
    }
    const hPlant = own(HELICOPTER_PLANTS, d.plant);
    if (!hPlant) errors.push(`Helicopter plant "${d.plant}" is not allowed in Deluxe 1985.`);
    else {
      cost += hPlant[0]; weight += hPlant[1]; usedSpaces += hPlant[2]; plantPF = hPlant[4]; maxLoad = hPlant[4];
      plantTop = DELUXE_HELI_TOP_SPEED[d.plant];
    }
    if (d.pontoons) { cost += HELICOPTER_ACCESSORIES.pontoons.cost; weight += HELICOPTER_ACCESSORIES.pontoons.weight; }
    maxTurretCap = body === "heliOneMan" ? 1 : body === "heliSmall" ? 2 : body === "heliStandard" ? 3 : 4;
    maxTurrets = 1;
    // Passenger spaces deferred until after item pass so skid stretchers & cargo space are credited.
    usedSpaces += (crew + gunners) * 2;
    weight += (crew + gunners + passengers) * 150;
  } else {
    errors.push(`Unsupported Deluxe 1985 body "${body}".`);
  }

  // Cross-body applicability guards for body-specific design options.
  if (d.sidecar && !isCycleBody(body)) errors.push("Sidecars may only be attached to medium or heavy cycles.");
  if (!hasSidecar) {
    if (d.sidecarSide) errors.push("sidecarSide requires an attached sidecar.");
    if (d.sidecarSuspension) errors.push("sidecarSuspension requires an attached sidecar.");
    if (d.sidecarArmorType) errors.push("sidecarArmorType requires an attached sidecar.");
    if (entry.sidecarArmor && typeof entry.sidecarArmor === "object" && Object.values(entry.sidecarArmor).some(v => typeof v === "number" && v > 0)) {
      errors.push("sidecarArmor requires an attached sidecar.");
    }
    if (entry.sidecarPassenger || entry.sidecarGunner) {
      errors.push("sidecarPassenger/sidecarGunner requires an attached sidecar.");
    }
  }
  if (d.reversed && !isTrikeBody(body)) errors.push("Reversed trike layout applies to trikes only.");
  if (d.bed && !isTruckBody(body)) errors.push("Truck beds apply to ten-wheel trucks only.");
  if (d.cabDoors && (!isTruckBody(body) || !d.bed)) errors.push("Cab doors apply to ten-wheel trucks with a mounted carrier bed only.");
  if (d.bedBox && !supportsBedBox) errors.push("Armored weapon box (design.bedBox) fits open-bed ten-wheel trucks and flatbed trailers only.");
  if (luxuryPassengers > 0 && !isBusBody(body)) errors.push("Luxury passenger seating applies to buses only.");
  if (d.assaultRamp && !(isBusBody(body) || body === "semiVan" || body === "semiReefer")) {
    errors.push("Assault ramp fits buses and box or reefer semi-trailers only.");
  }
  if (sleeperAreas > 0 && !isSleeperTractor(body)) errors.push("Sleeper areas fit sleeper tractor cabs only.");
  if (d.trailerConversion && !isCarTrailer(body)) errors.push("Trailer conversions apply to car trailers only.");
  if (d.wheelRamps && !isSemiTrailer(body)) errors.push("Wheel ramps apply to 40-foot semi-trailers only.");
  if (d.kingpin && !isSemiTrailer(body)) errors.push("Kingpin options apply to 40-foot semi-trailers only.");
  if (frontWheels > 0 && !isSemiTrailer(body)) errors.push("trailerFrontWheels applies to 40-foot semi-trailers only.");
  if (d.pontoons && !isHelicopterBody(body)) errors.push("Pontoons apply to helicopters only.");
  if (d.stowaway && !isHelicopterBody(body)) errors.push("Collapsible kit applies to the one-seat helicopter only.");
  if (d.plant && isTrailerBody(body)) errors.push("Trailers cannot mount a power plant.");
  if (d.grasshopperPlant && !isGrasshopper) errors.push("grasshopperPlant requires design.grasshopper = true.");

  // Trailer hitches on towing vehicles (Deluxe 1985 pp. 40-43; cycles limited to light hitch).
  if (d.hitch || d.hitchRelease) {
    if (isTrailerBody(body) || isHelicopterBody(body)) {
      errors.push(`Body "${body}" cannot mount a trailer hitch.`);
    } else if (!d.hitch && d.hitchRelease) {
      errors.push("hitchRelease requires design.hitch.");
    } else if (isCycleBody(body) && d.hitch !== "light") {
      errors.push("Cycles may mount a light trailer hitch only.");
    } else {
      const hSpec = own(TRAILER_HITCHES, d.hitch);
      if (!hSpec) errors.push(`Invalid trailer hitch "${String(d.hitch)}".`);
      else {
        cost += hSpec[0]; weight += hSpec[1];
        if (d.hitchRelease) {
          const releaseCost = own(HITCH_RELEASES, d.hitchRelease);
          if (releaseCost === undefined) errors.push(`Invalid hitch release "${String(d.hitchRelease)}".`);
          else cost += releaseCost;
        }
      }
    }
  }

  // Metal armor prohibition across all three armor collections.
  for (const [label, map] of [["metal", entry.metal], ["sidecarMetal", entry.sidecarMetal], ["bedBoxMetal", entry.bedBoxMetal]]) {
    if (map && Object.values(map).some(v => typeof v === "number" && v > 0)) {
      errors.push(`Metal armor ("${label}") is not allowed in Deluxe 1985.`);
    }
  }

  // Body / cab / carrier armor validation & rounding (Deluxe p. 31, 37-38).
  for (const [face, pts] of Object.entries(entry.armor ?? {})) {
    if (typeof pts === "number" && pts > 0 && !legalFaces.includes(face)) {
      errors.push(`Body "${body}" cannot carry armor on facing "${face}".`);
    }
  }
  if (isTruckBody(body)) {
    const cabPts = sumObj(entry.armor, CAB_FACINGS);
    const bedFaces = bedArmorPlaces(d.bed || "");
    const bedPts = sumObj(entry.armor, bedFaces);
    cost += Math.round((cabPts * armorCostRate + bedPts * BED_ARMOR.cost) * armorCF);
    weight += Math.round((cabPts * armorWeightRate + bedPts * BED_ARMOR.weight) * armorWF);
    if (d.bed === "tank") {
      for (const face of BED_FACINGS) {
        if (Number(entry.armor?.[face] ?? 0) < 20) errors.push(`Tank bed requires at least 20 armor on "${face}".`);
      }
    }
  } else {
    const armorPts = sumObj(entry.armor, legalFaces);
    if (body === "semiTanker") {
      for (const face of legalFaces) {
        if (Number(entry.armor?.[face] ?? 0) < 20) errors.push(`Tanker trailer requires at least 20 armor on "${face}".`);
      }
    }
    cost += Math.round(armorPts * armorCostRate * armorCF);
    weight += Math.round(armorPts * armorWeightRate * armorWF);
  }

  for (const [face, pts] of Object.entries(entry.bedBoxArmor ?? {})) {
    if (typeof pts === "number" && pts > 0 && !BOX_FACINGS.has(face)) {
      errors.push(`Armored box cannot carry armor on facing "${face}".`);
    }
  }
  const bedBoxPts = sumObj(entry.bedBoxArmor, ["front", "rear", "left", "right", "top", "underbody"]);
  if (bedBoxPts > 0) {
    if (!d.bedBox || !supportsBedBox) errors.push("bedBoxArmor requires an eligible armored box (design.bedBox = true).");
    const rate = isSemiFlatbed(body) || (isTruckBody(body) && d.bed === "open") ? [11, 5] : [9, 5];
    cost += Math.round(bedBoxPts * rate[0] * armorCF);
    weight += Math.round(bedBoxPts * rate[1] * armorWF);
  }

  // Equipment & weapons pass (explicit allowlist).
  const facingSpaces = {};
  let hasSpoiler = false, hasAirdam = false, hasRamplate = false, hasTireChains = false;
  let explicitFrontSlots = 0, explicitBackSlots = 0;
  let autoFrontUsed = 0, autoBackUsed = 0;
  for (const spec of items) {
    if (!spec || typeof spec !== "object" || typeof spec.preset !== "string") continue;
    if (!DELUXE_ALLOWED_PRESETS.has(spec.preset) || !Object.hasOwn(INSTALLABLE_PRESETS, spec.preset)) continue;
    const p = INSTALLABLE_PRESETS[spec.preset];
    if (p.system?.kind !== "turret") continue;
    const q = spec.quantity === undefined ? 1 : (typeof spec.quantity === "number" && Number.isInteger(spec.quantity) && spec.quantity > 0 ? spec.quantity : 0);
    if (q === 0) continue;
    if (spec.mount === "turret") explicitFrontSlots += q;
    else if (spec.mount === "turretBack") explicitBackSlots += q;
  }
  for (const spec of items) {
    const info = itemPresetInfo(spec, errors);
    if (!info) { errors.push(`Unknown preset "${String(spec?.preset)}".`); continue; }
    const { key, preset, system } = info;
    if (!DELUXE_ALLOWED_PRESETS.has(key)) {
      errors.push(`Equipment "${key}" is not allowed in Deluxe 1985.`);
      continue;
    }
    const kind = system.kind;
    const qty = spec.quantity === undefined ? 1 : requireNonNegInt(spec.quantity, `item("${key}").quantity`, errors);
    if (qty === 0) { errors.push(`item("${key}").quantity must be at least 1.`); continue; }
    const mount = spec.mount ?? system.mount ?? "front";
    const loc = spec.location ?? "";
    if (typeof loc !== "string" || !VALID_ITEM_LOCATIONS.has(loc)) {
      errors.push(`Equipment "${key}" uses invalid location "${String(spec.location)}".`);
      continue;
    }
    const onSidecar = Boolean(spec.onSidecar);
    const inCargo = loc === "cargo";
    const inBedBox = loc === "bedBox";
    if (loc === "cargoPlant" && !key.startsWith("cargoPlant")) {
      errors.push(`Equipment "${key}" cannot use location "cargoPlant" (reserved for cargoPlant* second power plants).`);
      continue;
    }
    const inCargoPlant = key.startsWith("cargoPlant");
    if (onSidecar && !hasSidecar) {
      errors.push(`Equipment "${key}" sets onSidecar: true, but no valid sidecar is attached.`);
      continue;
    }
    if (inBedBox) {
      if (!supportsBedBox || !d.bedBox) {
        errors.push(`Equipment "${key}" sets location "bedBox", but this vehicle has no eligible armored box.`);
        continue;
      }
      if (preset.type !== "weapon") {
        errors.push(`Only weapons may be installed inside an armored box ("${key}").`);
        continue;
      }
    }
    if (isDeluxeCarBody(body) && inCargo) {
      errors.push(`Car cargo space cannot house "${key}" (only passengers or a cargoPlant* second power plant).`);
      continue;
    }
    if (isHelicopterBody(body) && inCargo && preset.type !== "weapon") {
      errors.push(`Helicopter cargo space cannot house non-weapon item "${key}".`);
      continue;
    }
    if (key.startsWith("secondPlant") && (inCargo || loc === "cargoPlant")) {
      errors.push('Use a "cargoPlant*" preset for a cargo-area second power plant (+$500, +200 lb, +4 spaces).');
      continue;
    }

    const wgtAdd = item => { if (onSidecar) sidecarWeight += item; else weight += item; };
    const spcAdd = item => {
      if (onSidecar) sidecarUsed += item;
      else if (inCargo || inCargoPlant) cargoUsed += item;
      else if (!inBedBox) usedSpaces += item;
    };

    if (key === "spoiler") {
      if (oversized || isCycleBody(body) || isHelicopterBody(body) || isCarTrailer(body)) {
        errors.push("Spoilers cannot be fitted to cycles, helicopters, car trailers, or oversized vehicles.");
      }
      if (hasSpoiler || qty > 1) errors.push("At most one spoiler may be fitted.");
      hasSpoiler = true;
      cost += Math.round(500 * qty * armorCF); weight += Math.round(100 * qty * armorWF);
    } else if (key === "airdam") {
      if (oversized || isCycleBody(body) || isTrikeBody(body) || isHelicopterBody(body) || isCarTrailer(body) || d.suspension === "offroad") {
        errors.push("Air dams cannot be fitted to cycles, trikes, helicopters, car trailers, oversized vehicles, or off-road suspensions.");
      }
      if (hasAirdam || qty > 1) errors.push("At most one air dam may be fitted.");
      hasAirdam = true;
      cost += Math.round(500 * qty * armorCF); weight += Math.round(100 * qty * armorWF);
    } else if (key === "ramplate") {
      if (isCycleBody(body) || (isTrikeBody(body) && !d.reversed) || isHelicopterBody(body) || isTrailerBody(body)) {
        errors.push("Ram plates fit cars, powered oversized vehicles, and reversed trikes only.");
      }
      if (hasRamplate || qty > 1) errors.push("At most one ram plate may be fitted.");
      hasRamplate = true;
      const fPts = Number(entry.armor?.front ?? 0);
      cost += Math.round(fPts * armorCostRate * armorCF * 1.5);
      weight += Math.round(fPts * armorWeightRate * armorWF * 0.5);
    } else if (key === "bodyBlades") {
      if (isCycleBody(body) || isHelicopterBody(body)) {
        errors.push("Body blades cannot be fitted to cycles (use cycleBlades) or helicopters.");
      }
      if (onSidecar) errors.push("Body blades fit the main vehicle only, not a sidecar.");
      if (hasBodyBlades || qty > 1) errors.push("At most one set of body blades may be fitted.");
      hasBodyBlades = true;
      cost += Math.round(3 * armorCostRate * armorCF * qty);
      weight += Math.round(3 * armorWeightRate * armorWF * qty);
    } else if (key === "cycleBlades") {
      if (!isCycleBody(body)) errors.push("Cycle blades fit cycles only.");
      cost += 50 * qty; weight += 20 * qty;
    } else if (key === "guardActuator") {
      if (isCycleBody(body) || isTrikeBody(body) || isHelicopterBody(body)) {
        errors.push("Retractable wheelguard actuators are not allowed on cycles, trikes, or helicopters.");
      }
      cost += 250 * qty; wgtAdd(50 * qty); spcAdd(qty);
    } else if (key === "cargoDoorLeft" || key === "cargoDoorRight") {
      if (!(body === "van" || oversized || isHelicopterBody(body))) {
        errors.push("Side cargo doors fit vans, oversized vehicles, and helicopters only.");
      }
      // Deluxe p. 33: standard and transport helicopters include one free right side cargo door.
      const freeRight = key === "cargoDoorRight" && (body === "heliStandard" || body === "heliTransport") && !freeRightCargoDoorUsed;
      if (freeRight) {
        freeRightCargoDoorUsed = true;
        const paidQty = Math.max(0, qty - 1);
        cost += 1000 * paidQty; weight += 500 * paidQty;
      } else {
        cost += 1000 * qty; weight += 500 * qty;
      }
    } else if (key === "lightTireChains") {
      if (isHelicopterBody(body) || tireCount <= 0) errors.push("Tire chains require a wheeled non-helicopter vehicle.");
      if (hasTireChains || qty > 1) errors.push("A vehicle takes at most one set of tire chains.");
      hasTireChains = true;
      cost += 20 * tireCount * qty;
    } else if (key === "bombBay" || key === "skidStretcher" || key === "winch" || key === "vehicularParachute") {
      if (!isHelicopterBody(body)) errors.push(`"${key}" fits helicopters only.`);
      if (key === "skidStretcher") {
        skidStretcherCount += qty;
        if (skidStretcherCount > 2) errors.push("A helicopter can carry at most 2 skid stretchers.");
      }
      cost += Number(system.cost ?? 0) * qty;
      weight += Number(system.weight ?? 0) * qty;
      spcAdd(Number(system.spaces ?? 0) * qty);
    } else if (key === "brushcutter") {
      if (isHelicopterBody(body) || isTrailerBody(body)) {
        errors.push("Brushcutters cannot be fitted to helicopters or trailers.");
      }
      cost += 100 * qty; weight += 20 * qty;
    } else if (key === "wheelguard") {
      if (isHelicopterBody(body)) errors.push("Wheelguards cannot be fitted to helicopters.");
      const ptsRaw = spec.guardArmor?.max ?? spec.guardArmor?.value ?? 5;
      const pts = requireNonNegInt(ptsRaw, "wheelguard.guardArmor", errors);
      if (pts > 10) errors.push("Wheelguard armor max is 10 points.");
      const gType = spec.armorType || "plastic";
      const gFactors = own(DELUXE_ARMOR_TYPES, gType);
      if (!gFactors) {
        errors.push(`Wheelguard armor type "${String(gType)}" is not allowed in Deluxe 1985.`);
      }
      const [gCF, gWF] = gFactors ?? [1, 1];
      const isCycleGuard = isCycleBody(body) || (isTrikeBody(body) && (d.reversed ? spec.guardCorner === "rear" : spec.guardCorner === "front"));
      const wtPt = isCycleGuard ? 2 : 4;
      cost += Math.round(pts * 10 * gCF * qty);
      wgtAdd(Math.round(pts * wtPt * gWF * qty));
      if (spec.retractable) {
        if (isCycleBody(body) || isTrikeBody(body)) errors.push("Retractable wheelguards are not allowed on cycles or trikes.");
        cost += 250 * qty; wgtAdd(50 * qty); spcAdd(qty);
      }
      if (!spec.retractable && String(spec.guardCorner ?? "").startsWith("front") && (isDeluxeCarBody(body) || (isTrikeBody(body) && d.reversed))) {
        hasFrontWheelguard = true;
      }
    } else if (key.startsWith("secondPlant") || key.startsWith("cargoPlant")) {
      if (onSidecar) errors.push("A second power plant cannot be mounted on a sidecar.");
      if (!(isDeluxeCarBody(body) || isTrikeBody(body)) || isGrasshopper) {
        errors.push("A second power plant fits electric cars and trikes only.");
      } else {
        const plantType = String(system.plantType ?? "");
        if (plantType.startsWith("cycle") !== isTrikeBody(body)) {
          errors.push("Second power plant family must match the vehicle body.");
        }
        if (key.startsWith("cargoPlant") && cargoSpaces <= 0) {
          errors.push("Cargo-area second power plant requires a body with cargo space.");
        }
      }
      secondPlantCount += qty;
      cost += Number(system.cost ?? 0) * qty;
      weight += Number(system.weight ?? 0) * qty;
      if (key.startsWith("cargoPlant")) cargoUsed += Number(system.spaces ?? 0) * qty;
      else spcAdd(Number(system.spaces ?? 0) * qty);
    } else if (kind === "turret") {
      if (!allowTurret) errors.push(`Body "${body}" cannot mount a turret or rocket platform.`);
      if (spec.mount !== undefined && spec.mount !== "" && !["turret", "turretBack", "rocketPlatform"].includes(spec.mount)) {
        errors.push(`Turret/platform "${key}" uses invalid mount "${String(spec.mount)}".`);
      }
      let placedOnCarrier = false;
      const frontFreeForAuto = explicitFrontSlots + autoFrontUsed === 0;
      const backFreeForAuto = maxTurrets >= 2 && explicitBackSlots + autoBackUsed === 0;
      if (key === "rocketPlatform3") {
        if (!(body === "van" || oversized)) {
          errors.push("Deluxe rocket platform fits vans or oversized vehicles only.");
        }
        const autoMount = !spec.mount || spec.mount === "rocketPlatform";
        if (spec.mount === "turretBack") {
          if (maxTurrets < 2 || isHelicopterBody(body)) {
            errors.push(`Body "${body}" cannot mount a rear rocket platform (turretBack).`);
          }
          placedOnCarrier = isTruckBody(body);
          backSlotCount += qty;
        } else if (autoMount && qty === 2 && frontFreeForAuto && backFreeForAuto) {
          if (isTruckBody(body) && inCargo) {
            errors.push(`Ten-wheel cab rocket platform "${key}" cannot use location "cargo".`);
          }
          frontSlotCount += 1;
          backSlotCount += 1;
          autoFrontUsed += 1;
          autoBackUsed += 1;
          rocketPlatformCount += qty;
          rocketPlatformCap += Number(system.capacity ?? 3) * qty;
          cost += Number(system.cost ?? 0) * qty;
          weight += Number(system.weight ?? 0) * qty;
          if (isTruckBody(body)) { usedSpaces += Number(system.spaces ?? 0); cargoUsed += Number(system.spaces ?? 0); }
          else spcAdd(Number(system.spaces ?? 0) * qty);
          continue;
        } else if (autoMount && !frontFreeForAuto && backFreeForAuto) {
          placedOnCarrier = isTruckBody(body);
          backSlotCount += qty;
          autoBackUsed += qty;
        } else {
          if (isTruckBody(body) && inCargo) {
            errors.push(`Ten-wheel cab rocket platform "${key}" cannot use location "cargo".`);
          }
          frontSlotCount += qty;
          if (autoMount) autoFrontUsed += qty;
        }
        rocketPlatformCount += qty;
        rocketPlatformCap += Number(system.capacity ?? 3) * qty;
      } else {
        if (spec.mount === "rocketPlatform") {
          errors.push(`Regular turret "${key}" cannot use mount "rocketPlatform".`);
        }
        const cap = Number(system.capacity ?? 1);
        if (cap > maxTurretCap) errors.push(`Turret capacity ${cap} exceeds body limit ${maxTurretCap}.`);
        const autoMount = !spec.mount;
        if (spec.mount === "turretBack") {
          if (maxTurrets < 2 || isHelicopterBody(body)) {
            errors.push(`Body "${body}" cannot mount a rear turret (turretBack).`);
          }
          placedOnCarrier = isTruckBody(body);
          backTurretCount += qty;
          backSlotCount += qty;
          backTurretCap += cap * qty;
          if (system.manned) {
            backMannedCount += qty;
            backTurretUsed += 2 * qty;
          }
        } else if (autoMount && qty === 2 && frontFreeForAuto && backFreeForAuto) {
          if (isTruckBody(body) && inCargo) {
            errors.push(`Ten-wheel cab turret "${key}" cannot use location "cargo".`);
          }
          frontTurretCount += 1;
          frontSlotCount += 1;
          autoFrontUsed += 1;
          frontTurretCap += cap;
          backTurretCount += 1;
          backSlotCount += 1;
          autoBackUsed += 1;
          backTurretCap += cap;
          if (system.manned) {
            frontMannedCount += 1; frontTurretUsed += 2;
            backMannedCount += 1; backTurretUsed += 2;
          }
          cost += Number(system.cost ?? 0) * qty;
          weight += Number(system.weight ?? 0) * qty;
          if (isTruckBody(body)) { usedSpaces += Number(system.spaces ?? 0); cargoUsed += Number(system.spaces ?? 0); }
          else spcAdd(Number(system.spaces ?? 0) * qty);
          continue;
        } else if (autoMount && !frontFreeForAuto && backFreeForAuto) {
          placedOnCarrier = isTruckBody(body);
          backTurretCount += qty;
          backSlotCount += qty;
          autoBackUsed += qty;
          backTurretCap += cap * qty;
          if (system.manned) {
            backMannedCount += qty;
            backTurretUsed += 2 * qty;
          }
        } else {
          if (isTruckBody(body) && inCargo) {
            errors.push(`Ten-wheel cab turret "${key}" cannot use location "cargo".`);
          }
          frontTurretCount += qty;
          frontSlotCount += qty;
          frontTurretCap += cap * qty;
          if (autoMount) autoFrontUsed += qty;
          if (system.manned) {
            frontMannedCount += qty;
            frontTurretUsed += 2 * qty;
          }
        }
      }
      cost += Number(system.cost ?? 0) * qty;
      weight += Number(system.weight ?? 0) * qty;
      if (placedOnCarrier) cargoUsed += Number(system.spaces ?? 0) * qty;
      else spcAdd(Number(system.spaces ?? 0) * qty);
    } else if (preset.type === "weapon") {
      const ws = deluxeWeaponStats(key, preset, spec, errors);
      const isFrontTurretMount = mount === "turret";
      const isBackTurretMount = mount === "turretBack";
      const isTurretMount = isFrontTurretMount || isBackTurretMount;
      const isRocketMount = mount === "rocketPlatform";
      const isDropped = DROPPED_WEAPON_KINDS.includes(kind);
      let goesInCarrier = false;
      const goesInBedBox = inBedBox || ((isFlatbedTrailer(body) || isSemiFlatbed(body)) && !inCargo);
      let mountValid = true;

      if (!isCycleBody(body)) {
        if (goesInBedBox) {
          if (!BOX_FACINGS.has(mount)) {
            errors.push(`Armored box weapon "${key}" uses invalid mount "${mount}".`);
            mountValid = false;
          } else if (isTruckBody(body) && mount === "front") {
            errors.push("An open-bed armored box cannot mount forward-firing weapons.");
            mountValid = false;
          }
        } else if (!isTurretMount && !isRocketMount && !legalFaces.includes(mount)) {
          errors.push(`Weapon "${key}" uses invalid mount "${mount}" for body "${body}".`);
          mountValid = false;
        }
      }

      if (key === "antiArmor" && !oversized && !["front", "rear"].includes(mount)) {
        errors.push("antiArmor must mount front or rear on non-oversized vehicles.");
      }
      if (key === "tankGun") {
        if (!oversized) errors.push("tankGun fits oversized vehicles only.");
        if (!["front", "rear"].includes(mount)) errors.push("tankGun must mount front or rear (never in a turret).");
      }
      if ((key === "bomb" || key === "clusterBomb") && !isHelicopterBody(body)) {
        errors.push(`"${key}" can only be carried by helicopters.`);
      }
      if (key === "illuminationLauncher" && mount !== "top" && !isHelicopterBody(body)) {
        errors.push("illuminationLauncher must be top-mounted.");
      }
      if (isCycleBody(body)) {
        if (onSidecar) {
          hasSidecarWeapon = true;
          const scSide = d.sidecarSide ?? "right";
          const allowedSidecarMounts = ["front", "rear", scSide];
          if (!allowedSidecarMounts.includes(mount)) {
            errors.push(`Sidecar weapon "${key}" must mount front, rear, or outer side (${scSide}).`);
          }
        } else if (!["front", "rear"].includes(mount)) {
          errors.push(`Cycle weapon "${key}" must mount front or rear.`);
        }
      }
      if (isTrikeBody(body) && !inCargo && isDropped) {
        if (mount === "front") errors.push("Trikes cannot mount dropped weapons on the front.");
        if ((mount === "left" || mount === "right") && !d.reversed && !["smoke", "paint"].includes(kind)) {
          errors.push("Standard trikes cannot mount dropped offensive weapons on the sides.");
        }
      } else if (isTrikeBody(body) && !inCargo && (mount === "left" || mount === "right") && !TRIKE_SIDE_WEAPON_KEYS.has(key)) {
        errors.push(`Trikes cannot mount "${key}" on the side.`);
      }
      if (isTruckBody(body)) {
        const bedKey = d.bed || "";
        if (!bedKey && CARRIER_MOUNTS.has(mount)) {
          errors.push(`Bare ten-wheel cab cannot mount weapon "${key}" on carrier facing "${mount}".`);
        }
        if (mount === "cabBack" && bedKey && bedKey !== "open") errors.push("Cannot mount cabBack weapon behind a tall truck bed.");
        if (mount === "bedFront") errors.push("Ten-wheel trucks cannot mount weapons on bedFront.");
        if (bedKey === "tipper" && mount === "topBack") errors.push("Tipper bed has no top for mounting weapons.");
        if (bedKey === "open" && !inBedBox && (inCargo || CARRIER_MOUNTS.has(mount))) {
          errors.push('Carrier weapons on an open-bed truck require location: "bedBox" with design.bedBox = true.');
        }
        if (inCargo && !CARRIER_MOUNTS.has(mount) && !isBackTurretMount) {
          errors.push(`Ten-wheel cab weapon "${key}" cannot use location "cargo".`);
        }
        if (inBedBox) {
          bedBoxWeaponSpaces += ws.spaces * qty;
        } else if (bedKey && bedKey !== "open" && !isTurretMount && !isRocketMount && CARRIER_MOUNTS.has(mount)) {
          goesInCarrier = true;
          if (bedKey === "tipper") carrierWeaponSpaces += ws.spaces * qty;
        }
      }
      if ((isFlatbedTrailer(body) || isSemiFlatbed(body)) && !inCargo) {
        if (!d.bedBox) errors.push("Weapons on a flatbed trailer require design.bedBox = true.");
        bedBoxWeaponSpaces += ws.spaces * qty;
      }
      if (body === "semiDumper" && !inCargo) {
        if (mount === "top" || mount === "topBack") errors.push("A dumper semi-trailer has no top to mount weapons on.");
        carrierWeaponSpaces += ws.spaces * qty;
      }
      if (isHelicopterBody(body)) {
        if (mount === "top" || mount === "turretBack") errors.push("Helicopters cannot mount weapons on top; turrets are underbody-mounted.");
        if (inCargo && (mount === "front" || isTurretMount || isRocketMount)) {
          errors.push(`Helicopter cargo space cannot house "${key}" on mount "${mount}".`);
        }
        if (cargoSpaces > 0) {
          if (mount === "rear" && !inCargo) cargoUsed += ws.spaces * qty;
        }
      }
      if (isTrailerBody(body) && mount === "front" && !inCargo) {
        errors.push("Trailers cannot mount fixed front-firing weapons.");
      }
      if ((isSemiTrailer(body) || isLongCarTrailer(body) || body === "bus30" || body === "bus40") && !inCargo && !goesInBedBox && isDropped && FRONT_HALF_MOUNTS.has(mount)) {
        errors.push(`Long buses and long trailers prohibit dropped weapon "${key}" ahead of the rear section.`);
      }
      if (isRocketMount && !DELUXE_ROCKET_KEYS.has(key)) {
        errors.push(`Rocket platform carries single rockets only, not "${key}".`);
      }

      cost += ws.cost * qty;
      wgtAdd(ws.weight * qty);
      if (isFrontTurretMount) frontTurretUsed += ws.spaces * qty;
      else if (isBackTurretMount) backTurretUsed += ws.spaces * qty;
      else if (isRocketMount) rocketPlatformUsed += ws.spaces * qty;
      else if (isHelicopterBody(body) && cargoSpaces > 0 && mount === "rear" && !inCargo) {
        // Charged to cargoUsed above.
      } else if (goesInCarrier && !inCargo) {
        cargoUsed += ws.spaces * qty;
      } else if (!goesInBedBox) {
        spcAdd(ws.spaces * qty);
      }

      const chargeExtraMagSpace = n => {
        if (goesInBedBox) bedBoxWeaponSpaces += n;
        else if (isTruckBody(body) && (goesInCarrier || isBackTurretMount)) {
          cargoUsed += n;
          if (d.bed === "tipper") carrierWeaponSpaces += n;
        } else if (body === "semiDumper" && !inCargo) {
          carrierWeaponSpaces += n;
          usedSpaces += n;
        } else if (isHelicopterBody(body) && cargoSpaces > 0 && (mount === "rear" || inCargo)) {
          cargoUsed += n;
        } else {
          spcAdd(n);
        }
      };

      if (spec.extraMag) {
        if (kind === "laser" || DISPOSABLE_NO_EXTRAMAG.has(key)) {
          errors.push(`extraMag is not allowed on "${key}" (lasers and disposable weapons cannot take extra magazines).`);
        } else if (key === "radarMissile") {
          cost += 2050 * qty;
          wgtAdd(215 * qty);
          chargeExtraMagSpace(qty);
        } else if (key === "wireMissile") {
          cost += 850 * qty;
          wgtAdd(45 * qty);
          chargeExtraMagSpace(qty);
        } else if (key === "grenadeLauncher") {
          const mgr = validateGrenadeRounds(spec.extraMagGrenadeRounds, "grenadeLauncher.extraMagGrenadeRounds", errors);
          cost += (50 + mgr.cost) * qty;
          wgtAdd((15 + mgr.weight) * qty);
          chargeExtraMagSpace(qty);
        } else {
          const magAmmo = Number(preset.system.ammunition?.max ?? 0);
          cost += (50 + magAmmo * Number(preset.system.ammoCost ?? 0)) * qty;
          wgtAdd((15 + magAmmo * Number(preset.system.ammoWeight ?? 0)) * qty);
          chargeExtraMagSpace(qty);
        }
      }
      if (mountValid && !goesInBedBox && !isCycleBody(body) && !onSidecar && !isTurretMount && !isRocketMount) {
        facingSpaces[mount] = (facingSpaces[mount] ?? 0) + ws.spaces * qty;
      }
    } else {
      cost += Number(system.cost ?? 0) * qty;
      wgtAdd(Number(system.weight ?? 0) * qty);
      spcAdd(Number(system.spaces ?? 0) * qty);
    }
  }

  // Deferred passenger space allocation (skid stretchers + cargo space on cars & helicopters).
  if (isHelicopterBody(body)) {
    const remaining = Math.max(0, passengers - skidStretcherCount);
    const inCargo = Math.min(remaining, Math.max(0, cargoSpaces - cargoUsed));
    cargoUsed += inCargo;
    usedSpaces += remaining - inCargo;
  } else if (isDeluxeCarBody(body)) {
    const inCargo = Math.min(passengers, Math.max(0, cargoSpaces - cargoUsed));
    cargoUsed += inCargo;
    usedSpaces += passengers - inCargo;
  }

  const mannedTurretCount = frontMannedCount + backMannedCount;
  if (secondPlantCount > 1) errors.push("A vehicle can mount at most one second power plant.");
  if (mannedTurretCount > gunners) errors.push("Manned cupola requires a dedicated gunner in the crew count.");
  if (mannedTurretCount > 0) usedSpaces = Math.max(0, usedSpaces - mannedTurretCount * 2);

  if (frontSlotCount > 1) errors.push(`At most one front turret or rocket platform may be installed (${frontSlotCount} found).`);
  if (backSlotCount > (maxTurrets >= 2 ? 1 : 0)) errors.push(`At most ${maxTurrets >= 2 ? 1 : 0} rear turret(s) or rocket platform(s) may be installed (${backSlotCount} found).`);
  const totalTurretSlots = frontSlotCount + backSlotCount;
  if (totalTurretSlots > maxTurrets) {
    errors.push(`Total turrets and rocket platforms (${totalTurretSlots}) exceed body limit (${maxTurrets}).`);
  }
  if (frontTurretUsed > 0 && frontTurretCount === 0) errors.push("Weapons assigned to mount \"turret\" require an installed front turret.");
  if (frontTurretUsed > frontTurretCap + 1e-9) errors.push(`Front turret weapons/gunners (${frontTurretUsed} sp) exceed front turret capacity (${frontTurretCap} sp).`);
  if (backTurretUsed > 0 && backTurretCount === 0) errors.push("Weapons assigned to mount \"turretBack\" require an installed rear turret.");
  if (backTurretUsed > backTurretCap + 1e-9) errors.push(`Rear turret weapons/gunners (${backTurretUsed} sp) exceed rear turret capacity (${backTurretCap} sp).`);
  if (rocketPlatformUsed > 0 && rocketPlatformCount === 0) errors.push("Weapons assigned to mount \"rocketPlatform\" require an installed rocket platform.");
  if (rocketPlatformUsed > rocketPlatformCap + 1e-9) errors.push(`Rocket platform weapons (${rocketPlatformUsed} sp) exceed platform capacity (${rocketPlatformCap} sp).`);

  if (isTruckBody(body) && d.bed === "open" && bedBoxWeaponSpaces > OPEN_BED_BOX_SPACES + 1e-9) {
    errors.push(`Open-bed armored box holds at most ${OPEN_BED_BOX_SPACES} spaces of weapons.`);
  }
  if (isTruckBody(body) && d.bed === "tipper" && carrierWeaponSpaces > TIPPER_WEAPON_SPACES + 1e-9) {
    errors.push(`Tipper bed holds at most ${TIPPER_WEAPON_SPACES} spaces of weapons.`);
  }
  if (isFlatbedTrailer(body) && bedBoxWeaponSpaces > FLATBED_BOX_SPACES + 1e-9) {
    errors.push(`Flatbed car trailer armored box holds at most ${FLATBED_BOX_SPACES} spaces of weapons.`);
  }
  if (isSemiFlatbed(body) && bedBoxWeaponSpaces > SEMI_FLATBED_BOX_SPACES + 1e-9) {
    errors.push(`40-foot flatbed armored box holds at most ${SEMI_FLATBED_BOX_SPACES} spaces of weapons.`);
  }
  if (body === "semiDumper" && carrierWeaponSpaces > SEMI_DUMPER_WEAPON_SPACES + 1e-9) {
    errors.push(`40-foot dumper holds at most ${SEMI_DUMPER_WEAPON_SPACES} spaces of weapons.`);
  }

  // Sidecar passenger / gunner accounting (after item pass so sidecar weapons are known).
  if (hasSidecar && sidecarSpec && (entry.sidecarPassenger || entry.sidecarGunner)) {
    sidecarWeight += 150;
    sidecarUsed += (hasSidecarWeapon || entry.sidecarGunner) ? 2 : 1;
  }

  // One-third facing limit on all non-cycle vehicles (Deluxe p. 34; ten-wheel carrier uses cargoSpaces).
  if (!isCycleBody(body)) {
    for (const [face, sp] of Object.entries(facingSpaces)) {
      const capSpaces = isTruckBody(body) && CARRIER_MOUNTS.has(face) ? cargoSpaces : spaces;
      if (capSpaces >= 3 && sp > capSpaces / 3 + 1e-9) {
        errors.push(`Facing "${face}" uses ${sp} weapon spaces, exceeding 1/3 limit (${(capSpaces / 3).toFixed(2)}).`);
      }
    }
  }

  // Sidecar checks
  if (hasSidecar && sidecarSpec) {
    if (Math.round(sidecarWeight) > sidecarMaxLoad) errors.push(`Sidecar weight (${Math.round(sidecarWeight)}) exceeds max load (${sidecarMaxLoad}).`);
    if (sidecarUsed > sidecarSpaces + 1e-9) errors.push(`Sidecar spaces (${sidecarUsed}) exceed limit (${sidecarSpaces}).`);
  }

  // Pickup > 5500 lb penalty & front wheelguard penalty before Deluxe HC cap = 3.
  const totalWeight = Math.round(weight + sidecarWeight);
  const roundedCost = Math.round(cost);
  if (body === "pickup" && totalWeight > 5500) hc -= 1;
  if (hasFrontWheelguard) hc -= 1;
  if (!isHelicopterBody(body)) hc = Math.min(3, hc);
  if (validGrasshopperBody) hc = GRASSHOPPER_SPEC.airHC;

  // Acceleration & top speed — unpowered trailers checked BEFORE powered oversized vehicles.
  if (isTrailerBody(body)) {
    acceleration = 0; topSpeed = 0;
  } else if (isHelicopterBody(body)) {
    if (plantPF < totalWeight) { acceleration = 0; airAcceleration = 0; topSpeed = 0; errors.push("Helicopter is underpowered."); }
    else { acceleration = plantPF >= 1.5 * totalWeight ? 10 : 5; airAcceleration = acceleration; topSpeed = plantTop; }
  } else if (validGrasshopperBody) {
    if (plantPF < totalWeight) { acceleration = 0; airAcceleration = 0; topSpeed = 0; errors.push("Helicopter conversion is underpowered for lift-off."); }
    else { acceleration = 5; airAcceleration = plantPF >= 1.5 * totalWeight ? 10 : 5; topSpeed = plantTop; }
  } else if (oversized || isTruckBody(body) || isBusBody(body) || isTractorBody(body)) {
    acceleration = totalWeight <= plantPF ? 2.5 : 0;
    topSpeed = totalWeight <= plantPF ? plantTop : 0;
    if (totalWeight > plantPF) errors.push("Oversized vehicle exceeds power plant weight rating.");
  } else {
    acceleration = deluxeLightAcceleration(plantPF, totalWeight);
    topSpeed = acceleration ? plantTop : 0;
    if (!acceleration) errors.push("Vehicle is underpowered (< 1/3 weight).");
  }

  if (!Number.isFinite(roundedCost) || !Number.isFinite(totalWeight) || !Number.isFinite(usedSpaces) || !Number.isFinite(cargoUsed)) {
    errors.push("Calculated totals must be finite numbers.");
  }
  if (Math.round(weight) > maxLoad) errors.push(`Weight (${Math.round(weight)} lb) exceeds max load (${maxLoad} lb).`);
  if (usedSpaces > spaces + 1e-9) errors.push(`Interior spaces used (${usedSpaces}) exceed capacity (${spaces}).`);
  if (cargoUsed > cargoSpaces + 1e-9) errors.push(`Cargo spaces used (${cargoUsed}) exceed capacity (${cargoSpaces}).`);
  const divisionInfo = own(DIVISIONS, entry.division);
  if (divisionInfo && roundedCost > divisionInfo.maxCost) {
    errors.push(`Cost ($${roundedCost}) exceeds ${divisionInfo.label} cap ($${divisionInfo.maxCost}).`);
  }

  return {
    valid: errors.length === 0,
    errors,
    cost: roundedCost,
    weight: totalWeight,
    ...(hasSidecar ? { cycleWeight: Math.round(weight), sidecarWeight: Math.round(sidecarWeight), sidecarMaxLoad } : {}),
    maxLoad,
    spaces,
    usedSpaces: Math.round(usedSpaces * 100) / 100,
    cargoSpaces,
    cargoUsed: Math.round(cargoUsed * 100) / 100,
    acceleration,
    ...(validGrasshopperBody ? { airAcceleration } : {}),
    topSpeed,
    handlingClass: hc,
    // Neither trailer family has a plant or a battery in the Deluxe preset set.
    powerUnits: isTrailerBody(body) ? 0 : DELUXE_POWER_UNITS
  };
}

export function verifyDeluxeVehicle(entry) {
  return deluxeConstruction(entry);
}

export function verifyDeluxeDriver(driver, { knownVehicleKeys = null } = {}) {
  const errors = [];
  if (!driver || typeof driver !== "object") {
    return { valid: false, errors: ["Driver entry must be an object."], totalPoints: 0, totalGE: 0, maxGE: 6, levels: {} };
  }
  if (typeof driver.key !== "string" || !driver.key.trim()) errors.push("Driver requires a non-empty string key.");
  if (typeof driver.name !== "string" || !driver.name.trim()) errors.push("Driver requires a non-empty string name.");
  const tier = own(SKILL_TIERS, driver.tier);
  if (!tier) errors.push(`Unknown skill tier "${driver.tier}".`);
  if (!DELUXE_SKILLS.includes(driver.primarySkill)) {
    errors.push(`Primary skill "${driver.primarySkill}" is not a Deluxe 1985 core skill.`);
  }
  const bodyArmorType = driver.bodyArmorType ?? "legacy";
  if (!DELUXE_BODY_ARMOR_TYPES.has(bodyArmorType)) {
    errors.push(`Body armor type "${String(bodyArmorType)}" is not allowed in Deluxe 1985.`);
  }
  const parseSkill = (val, label, fallback) => {
    if (val === undefined) return fallback;
    if (typeof val !== "number" || !Number.isFinite(val) || !Number.isInteger(val) || val < -1) {
      errors.push(`${label} must be an integer >= -1; received ${String(val)}.`);
      return fallback;
    }
    return val;
  };
  const levels = {
    driving: parseSkill(driver.driving, "driving", -1),
    gunnery: parseSkill(driver.gunnery, "gunnery", -1),
    mechanic: parseSkill(driver.mechanic, "mechanic", -1),
    running: 0
  };
  const seenSkills = new Set();
  const rawSkills = driver.campaign?.skills;
  if (rawSkills !== undefined && !Array.isArray(rawSkills)) {
    errors.push("campaign.skills must be an array.");
  }
  for (const row of Array.isArray(rawSkills) ? rawSkills : []) {
    if (!row || typeof row !== "object" || typeof row.key !== "string") {
      errors.push("campaign.skills entries must be objects with a string key.");
      continue;
    }
    if (!DELUXE_SKILLS.includes(row.key)) {
      errors.push(`Skill "${row.key}" is not allowed in Deluxe 1985.`);
      continue;
    }
    if (TOP_LEVEL_SKILLS.has(row.key)) {
      errors.push(`Skill "${row.key}" must be set on the top-level driver record, not in campaign.skills.`);
      continue;
    }
    if (seenSkills.has(row.key)) {
      errors.push(`Duplicate skill "${row.key}" in campaign.skills.`);
      continue;
    }
    seenSkills.add(row.key);
    levels[row.key] = parseSkill(row.level, `skill.${row.key}`, -1);
  }
  if (levels.running < 0) errors.push("Running must be at least base level (0).");
  if (levels.mechanic < -1 || levels.mechanic > 3) errors.push("Mechanic must be between -1 and +3.");

  // Deluxe flat 10 pts per level (base = 10, +1 = 20, ...), free Running 0, Mechanic excluded from SP pool.
  let totalPoints = 0;
  for (const key of DELUXE_SKILLS) {
    if (key === "mechanic") continue;
    const lvl = levels[key] ?? -1;
    if (key === "running") totalPoints += Math.max(0, lvl) * 10;
    else if (lvl >= 0) totalPoints += (lvl + 1) * 10;
  }
  totalPoints += requireNonNegInt(driver.campaign?.general ?? 0, "campaign.general", errors);
  const rawSkillPoints = driver.campaign?.skillPoints;
  if (rawSkillPoints !== undefined && !Array.isArray(rawSkillPoints)) {
    errors.push("campaign.skillPoints must be an array.");
  }
  for (const sp of Array.isArray(rawSkillPoints) ? rawSkillPoints : []) {
    if (!sp || typeof sp !== "object" || typeof sp.key !== "string") {
      errors.push("campaign.skillPoints entries must be objects with a string key.");
      continue;
    }
    if (!DELUXE_SKILLS.includes(sp.key)) errors.push(`Skill point key "${sp.key}" is not a Deluxe 1985 skill.`);
    else if (sp.key === "running" || sp.key === "mechanic") {
      errors.push(`Specific skill points cannot target "${sp.key}" in Deluxe 1985.`);
    }
    totalPoints += requireNonNegInt(sp.points ?? 0, `skillPoints.${String(sp.key)}`, errors);
  }

  if (tier) {
    const primary = levels[driver.primarySkill] ?? -1;
    if (driver.tier === "ace") {
      if (primary < tier.primaryLevel || primary > tier.maxPrimaryLevel) {
        errors.push(`Ace primary skill level ${primary} must be between +${tier.primaryLevel} and +${tier.maxPrimaryLevel}.`);
      }
    } else if (primary !== tier.primaryLevel) {
      errors.push(`${tier.label} primary skill "${driver.primarySkill}" is ${primary}, expected ${tier.primaryLevel}.`);
    }
    if (totalPoints < tier.minPoints || totalPoints > tier.maxPoints) {
      errors.push(`${tier.label} total skill points ${totalPoints} outside expected range ${tier.minPoints}–${tier.maxPoints}.`);
    }
    const prestige = requireNonNegInt(driver.campaign?.prestige ?? 0, "campaign.prestige", errors);
    if (prestige < tier.minPrestige || prestige > tier.maxPrestige) {
      errors.push(`${tier.label} prestige ${prestige} outside expected range ${tier.minPrestige}–${tier.maxPrestige}.`);
    }
  }

  // Personal gear & GE encumbrance check (Deluxe 1985 p. 25/32).
  let totalGE = 0;
  if (driver.personalGear !== undefined && !Array.isArray(driver.personalGear)) {
    errors.push("personalGear must be an array.");
  }
  const gearList = Array.isArray(driver.personalGear) ? driver.personalGear : [];
  const hasImprovedArmorGear = gearList.some(item => item && typeof item === "object" && item.preset === "improvedArmor");
  const maxGE = bodyArmorType === "improved" || hasImprovedArmorGear ? 5 : 6;
  for (const item of gearList) {
    if (!item || typeof item !== "object" || typeof item.preset !== "string") {
      errors.push("personalGear entries must be objects with a string preset.");
      continue;
    }
    if (!DELUXE_PERSONAL_KEYS.has(item.preset)) {
      errors.push(`Personal gear "${item.preset}" is not in Deluxe 1985.`);
      continue;
    }
    const preset = PERSONAL_PRESETS[item.preset];
    if (!preset) { errors.push(`Missing PERSONAL_PRESETS entry "${item.preset}".`); continue; }
    const qty = item.quantity === undefined ? 1 : requireNonNegInt(item.quantity, `personalGear("${item.preset}").quantity`, errors);
    if (qty < 1) errors.push(`personalGear("${item.preset}").quantity must be >= 1.`);
    if (item.storedIn) {
      errors.push(`Personal gear "${item.preset}" cannot set storedIn ("${String(item.storedIn)}") in Deluxe 1985; use vehicleGear for vehicle-stowed equipment.`);
    }
    if (["personalGrenade", "personalLimpetMine"].includes(preset.system?.kind) && qty !== 1) {
      errors.push(`Personal gear "${item.preset}" must be represented as individual entries (quantity 1), found quantity ${qty}.`);
    }
    if (preset.system?.kind === "personalArmor" && qty !== 1) {
      errors.push(`Personal armor "${item.preset}" must be represented as an individual entry (quantity 1), found quantity ${qty}.`);
    }
    totalGE += Number(preset.system.ge ?? 0) * qty;
  }
  totalGE = Math.round(totalGE * 100) / 100;
  if (totalGE > maxGE + 1e-9) {
    errors.push(`Carried personal gear (${totalGE} GE) exceeds unpenalized capacity (${maxGE} GE).`);
  }

  if (driver.vehicleGear !== undefined && !Array.isArray(driver.vehicleGear)) {
    errors.push("vehicleGear must be an array.");
  }
  for (const item of Array.isArray(driver.vehicleGear) ? driver.vehicleGear : []) {
    if (!item || typeof item !== "object" || typeof item.preset !== "string") {
      errors.push("vehicleGear entries must be objects with a string preset.");
      continue;
    }
    if (!DELUXE_PERSONAL_KEYS.has(item.preset)) {
      errors.push(`Vehicle-stowed gear "${item.preset}" is not in Deluxe 1985.`);
      continue;
    }
    if (!PERSONAL_PRESETS[item.preset]) {
      errors.push(`Missing PERSONAL_PRESETS entry "${item.preset}".`);
      continue;
    }
    const qty = item.quantity === undefined ? 1 : requireNonNegInt(item.quantity, `vehicleGear("${item.preset}").quantity`, errors);
    if (qty < 1) errors.push(`vehicleGear("${item.preset}").quantity must be >= 1.`);
  }

  // Backstory & car inventory links
  if (typeof driver.backstory !== "string" || driver.backstory.trim().length < 120) {
    errors.push("Driver backstory must be substantive (>= 120 characters).");
  }
  if (!Array.isArray(driver.carInventory) || driver.carInventory.length < 1) {
    errors.push("Driver must have at least one vehicle in carInventory.");
  } else {
    for (const inv of driver.carInventory) {
      if (!inv || typeof inv !== "object" || typeof inv.vehicleKey !== "string" || !inv.vehicleKey.trim()) {
        errors.push("carInventory entries must be objects with a non-empty string vehicleKey.");
        continue;
      }
      if (knownVehicleKeys && !knownVehicleKeys.has(inv.vehicleKey)) {
        errors.push(`carInventory references unknown vehicleKey "${inv.vehicleKey}".`);
      }
    }
  }

  return { valid: errors.length === 0, errors, totalPoints, totalGE, maxGE, levels };
}

export function verifyDeluxeMap(map) {
  const errors = [];
  if (!map || typeof map !== "object") {
    return { valid: false, errors: ["Map entry must be an object."], regionCount: 0, wallCount: 0 };
  }
  if (typeof map.key !== "string" || !map.key.trim()) errors.push("Map requires a non-empty string key.");
  if (typeof map.name !== "string" || !map.name.trim()) errors.push("Map requires a non-empty string name.");
  const scale = Number(map.grid?.size ?? 100);
  const width = Number(map.width ?? 0);
  const height = Number(map.height ?? 0);
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
    errors.push("Map width and height must be positive finite numbers.");
  }
  const tierSpec = map.sizeTier === undefined ? MAP_SIZE_TIERS.standard : own(MAP_SIZE_TIERS, map.sizeTier);
  const expectedScale = tierSpec ? (tierSpec.gridSize ?? 100) : undefined;
  if (!expectedScale || scale !== expectedScale || Number(map.grid?.distance) !== 15 || map.grid?.units !== "ft") {
    errors.push(`Map grid for tier "${map.sizeTier ?? "standard"}" must use size ${expectedScale ?? 100}, distance 15, units 'ft'.`);
  }
  if (!["road", "offroad"].includes(map.unmarkedGround)) {
    errors.push(`unmarkedGround must be "road" or "offroad"; got "${map.unmarkedGround}".`);
  }

  const regionInputs = [];
  if (map.regions !== undefined && !Array.isArray(map.regions)) errors.push("Map regions must be an array.");
  for (const r of Array.isArray(map.regions) ? map.regions : []) {
    if (!r || typeof r !== "object") { errors.push("Map region entry must be an object."); continue; }
    const terrain = r.flags?.["ballistic-asphalt"]?.terrain;
    if (!terrain) continue;
    if (!DELUXE_TERRAIN_KINDS.has(terrain.kind)) {
      errors.push(`Region "${r.name}" uses non-Deluxe terrain kind "${terrain.kind}".`);
      continue;
    }
    if (terrain.climb !== undefined || terrain.climbFeet !== undefined) {
      errors.push(`Region "${r.name}" uses non-Deluxe climb fields.`);
      continue;
    }
    const admission = terrainTagAdmission({ shapes: r.shapes, elevation: r.elevation }, terrain);
    if (admission.problem) {
      errors.push(`Region "${r.name}": ${admission.problem}`);
      continue;
    }
    if (terrain.collapseAt !== undefined) {
      const shape = r.shapes?.[0];
      if (!shape || shape.type !== "rectangle") {
        errors.push(`Building "${r.name}" must use a single rectangle shape.`);
      } else {
        const pts = [
          { x: shape.x, y: shape.y },
          { x: shape.x + shape.width, y: shape.y },
          { x: shape.x + shape.width, y: shape.y + shape.height },
          { x: shape.x, y: shape.y + shape.height }
        ];
        try { buildingWalls(pts, terrain.breaches ?? []); }
        catch (err) { errors.push(`Building "${r.name}": ${err.message}`); }
      }
    }
    regionInputs.push({ id: r._id ?? r.name, name: r.name, shapes: r.shapes, terrain: admission.terrain });
  }
  const parsed = sceneTerrainRegions(regionInputs, scale);
  for (const bad of parsed.unsupported) {
    errors.push(`Unsupported Region "${bad.name}": ${bad.reason}`);
  }

  if (map.walls !== undefined && !Array.isArray(map.walls)) errors.push("Map walls must be an array.");
  for (const w of Array.isArray(map.walls) ? map.walls : []) {
    if (!w || typeof w !== "object") { errors.push("Map wall entry must be an object."); continue; }
    if (!Array.isArray(w.c) || w.c.length !== 4 || !w.c.every(v => typeof v === "number" && Number.isInteger(v))) {
      errors.push("Wall must define 4 integer coordinates in c.");
    } else if (Math.hypot(w.c[2] - w.c[0], w.c[3] - w.c[1]) <= 0) {
      const flag = w.flags?.["ballistic-asphalt"]?.edge;
      if (flag !== undefined && flag !== null) errors.push("Edge wall must have non-zero length.");
    }
    const flag = w.flags?.["ballistic-asphalt"]?.edge;
    if (flag !== undefined && flag !== null) {
      // Match Foundry v14 BaseWall default (20 = NORMAL) so edge walls must explicitly specify 0.
      const refusal = edgeWallRefusal({ flag, dir: w.dir ?? 0, move: w.move ?? 20, sight: w.sight ?? 20, light: w.light ?? 20, sound: w.sound ?? 20 });
      if (refusal) errors.push(`Edge wall: ${refusal}`);
    }
  }

  if (!Array.isArray(map.spawns) || map.spawns.length < 2) {
    errors.push("Map must define at least 2 spawn positions.");
  } else {
    for (const s of map.spawns) {
      if (!s || typeof s !== "object" || typeof s.x !== "number" || !Number.isFinite(s.x) || typeof s.y !== "number" || !Number.isFinite(s.y)) {
        errors.push(`Spawn "${s?.label ?? s?.id}" must define finite numeric x and y coordinates.`);
        continue;
      }
      if (s.x < 0 || s.x > width || s.y < 0 || s.y > height) {
        errors.push(`Spawn "${s.label ?? s.id}" (${s.x}, ${s.y}) is outside map bounds.`);
      }
    }
  }

  return { valid: errors.length === 0, errors, regionCount: parsed.regions.length, wallCount: (Array.isArray(map.walls) ? map.walls : []).length };
}
