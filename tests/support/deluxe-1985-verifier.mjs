// SPDX-License-Identifier: GPL-3.0-only
// Independent test-only Deluxe Edition (1985) rules verifier (#837).
// Numeric values verified directly from Deluxe 1985 printed pp. 25-52, 58.
// Cross-checked against #827 once module/rules/deluxe/* merges to main.
import {bodyFacings, isTruckBody} from "../../module/rules/armor-locations.mjs";
import {isBusBody, TRUCK_BEDS, TRUCK_CABS, BUS_BODIES, TRUCK_PLANTS} from "../../module/rules/oversized.mjs";
import {isCarTrailer, isFlatbedTrailer, isLongCarTrailer, CAR_TRAILERS, TRAILER_HITCHES, HITCH_RELEASES} from "../../module/rules/car-trailers.mjs";
import {isTractorBody, isSemiTrailer, isSemiFlatbed, TRACTOR_BODIES, SEMI_TRAILERS, KINGPINS} from "../../module/rules/big-rigs.mjs";
import {isHelicopterBody, HELICOPTER_BODIES, HELICOPTER_PLANTS, HELICOPTER_ACCESSORIES, GRASSHOPPER_SPEC} from "../../module/rules/helicopters.mjs";
import {isCycleBody, isTrikeBody, DROPPED_WEAPON_KINDS} from "../../module/rules/cycles-trikes.mjs";
import {isGasEngine} from "../../module/rules/gasoline.mjs";
import {terrainTagAdmission, sceneTerrainRegions} from "../../module/rules/terrain-scene.mjs";
import {buildingWalls} from "../../module/rules/buildings.mjs";
import {edgeWallRefusal} from "../../module/rules/edges.mjs";
import {INSTALLABLE_PRESETS} from "../../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../../module/data/personal-equipment.mjs";
import {DIVISIONS, SKILL_TIERS} from "../../module/data/samples/deluxe/catalog-roster.mjs";

// Deluxe 1985 pp. 26-27: exactly 10 core skills (running is free at 0).
export const DELUXE_SKILLS = Object.freeze([
  "driving", "cyclist", "trucker", "helicopterPilot",
  "gunnery", "handgunner", "running", "martialArts", "paramedic", "mechanic"
]);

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
export const DELUXE_HELI_TOP_SPEED = Object.freeze({
  heliMini: 180, heliSmall: 200, heliStandard: 200, heliTransport: 200
});
export const DELUXE_TRUCK_TOP_SPEED = 100;
export const DELUXE_POWER_UNITS = 200;

// Deluxe 1985 p. 30: 6 discrete car tires [cost, weight, dp, hcBonus].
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
export const DELUXE_CYCLE_SUSPENSION = Object.freeze({
  light: Object.freeze([0, 0]),
  improved: Object.freeze([1, 1]),
  heavy: Object.freeze([2, 2])
});

export const DELUXE_DISALLOWED_BODIES = new Set([
  "sedan", "camper", "semiDualFlatbed", "formulaOne", "canAm", "sprint", "funnyCar", "dragster"
]);
export const DELUXE_DISALLOWED_ITEM_KINDS = new Set([
  "smartLink", "singleComputer", "vehicleComputer", "rollCage", "safetySeat",
  "brakeControl", "activeSuspension", "decoyRamplate", "bumperSpikes",
  "fakeTurret", "fakeWeapon", "computerGunner", "gunnerSoftware", "atad",
  "iff", "antiTheft", "laserWeb", "radarJammer", "radioBlocker", "capacitor",
  "overdrive", "heavyTransmission", "heavyBrakes", "heavyShocks", "tireChains",
  "sponson", "convertibleTop", "sunroof", "crewSeal", "airBottle", "solarPanel",
  "earthStation", "weaponTimer", "surgeProtector", "paintWindshield",
  "tintedWindows", "radarDetector", "cargoRack", "bodyFreezer", "dragChute",
  "fireproofChute", "damageSensor", "deadmanSwitch", "carTopCarrier",
  "radarCoat", "rammingBomb", "radioBomb", "rocketBooster", "bumperTrigger",
  "electricLaserBattery", "radarLink", "gunnerResponse", "autopilot",
  "autopilotSoftware", "secondDriver", "guidanceSender", "guidanceReceiver",
  "ignitionReceiver", "ice", "flameCloud", "chaff", "sand", "projectedSpikes",
  "heavyMine", "autoGrenadeLauncher", "heavyRotary"
]);

// Deluxe 1985 p. 25 (PDF 27): legal personal weapons & gear.
export const DELUXE_PERSONAL_KEYS = Object.freeze(new Set([
  "smg", "rifle", "shotgun", "heavyPistol", "lightPistol",
  "blastGrenade", "irritantGrenade", "smokeGrenade", "concussionGrenade",
  "paintGrenade", "limpetMine", "grenadeLauncher", "lightAntiTank",
  "compactAntiTank", "portableFlamethrower", "bodyArmor", "improvedArmor",
  "tools", "miniTools", "portableMedikit", "medikit", "portableExtinguisher",
  "gasMask", "nightGoggles", "nightMask", "vest", "backpack", "blade",
  "radio", "fireSuit"
]));

// Deluxe 1985 p. 36: allowed side-mounted offensive weapons on trikes.
const TRIKE_SIDE_WEAPON_KEYS = new Set([
  "gun", "flame", "heavyFlame", "lightLaser", "laser", "heavyLaser",
  "recoilless", "rocket", "lightRocket", "mediumRocket", "miniRocket",
  "rocketPod", "microLauncher", "launcher"
]);

// Deluxe 1985 allowed terrain region kinds (excludes Dueltrack slope & Road-Atlas kinds).
export const DELUXE_TERRAIN_KINDS = new Set([
  "paved", "shoulder", "gravel", "offroad", "water", "ditch", "debris",
  "obstacle", "rubble", "fixedObstacle", "ramp", "bunker", "curb",
  "crashBarrier", "banked", "climb"
]);

const sumObj = (obj, faces) => faces.reduce((sum, face) => sum + Number(obj?.[face] ?? 0), 0);
const isDeluxeCarBody = body => Object.hasOwn(DELUXE_CAR_BODIES, body);

function checkDisallowedDesignFlags(design, errors) {
  for (const key of ["streamlined", "sloped", "lightFrame", "windShell", "extraCells", "highOutputCells",
    "emergencyPlate", "windjammer", "steelbelt", "tireFireproof", "slick", "snowTire"]) {
    if (design[key]) errors.push(`Option "${key}" is not allowed in Deluxe 1985.`);
  }
  for (const key of ["cabExtension", "windShellArmor", "fifthWheelGuard", "windjammerArmor", "hitchArmor"]) {
    if (Number(design[key] ?? 0) > 0) errors.push(`Option "${key}" is not allowed in Deluxe 1985.`);
  }
  if (design.trailerConversion && design.trailerConversion !== "reefer") {
    errors.push(`Trailer conversion "${design.trailerConversion}" is not allowed in Deluxe 1985.`);
  }
  if (design.rearTires?.tire) {
    for (const key of ["steelbelt", "tireFireproof", "slick", "snowTire"]) {
      if (design.rearTires[key]) errors.push(`Rear tire option "${key}" is not allowed in Deluxe 1985.`);
    }
    if (design.rearTires.tire === "plasticCore") errors.push("Plastic-core tires are not allowed in Deluxe 1985.");
  }
}

function itemPresetInfo(spec) {
  const key = spec.preset;
  const preset = INSTALLABLE_PRESETS[key];
  if (!preset) return null;
  return { key, preset, system: { ...preset.system, ...(spec.overrides ?? {}) } };
}

function deluxeWeaponStats(key, preset) {
  const s = preset.system;
  const maxAmmo = Number(s.ammunition?.max ?? 0);
  const loadedCost = Number(s.cost ?? 0) + maxAmmo * Number(s.ammoCost ?? 0);
  const loadedWeight = Number(s.weight ?? 0) + maxAmmo * Number(s.ammoWeight ?? 0);
  // Deluxe p. 15 / p. 30 deviations on overlapping preset keys:
  if (key === "tankGun") return { cost: 11000, weight: 1400, spaces: 10, dp: 10 };
  if (key === "radarMissile") return { cost: 7000, weight: 400, spaces: 2, dp: 1 };
  if (key === "wireMissile") return { cost: 3300, weight: 230, spaces: 2, dp: 2 };
  if (key === "heavyFlame") return { cost: 1750, weight: 750, spaces: 3, dp: 3 };
  if (key === "burningOil") return { cost: 1175, weight: 80, spaces: 2, dp: 3 };
  if (key === "heavyBurningOil") return { cost: 1950, weight: 140, spaces: 3, dp: 4 };
  if (key === "illuminationLauncher") return { cost: 750, weight: 125, spaces: 1, dp: 2 };
  return { cost: loadedCost, weight: loadedWeight, spaces: Number(s.spaces ?? 0), dp: Number(s.durability?.max ?? 1) };
}

export function deluxeConstruction(entry) {
  const errors = [];
  const d = entry.design ?? {};
  const body = d.body ?? "";
  if (DELUXE_DISALLOWED_BODIES.has(body)) {
    errors.push(`Body "${body}" is not available in Deluxe 1985.`);
    return { valid: false, errors, cost: 0, weight: 0, maxLoad: 0, spaces: 0, usedSpaces: 0, cargoSpaces: 0, cargoUsed: 0, acceleration: 0, topSpeed: 0, handlingClass: 0, powerUnits: DELUXE_POWER_UNITS };
  }
  if (d.plant === "car5" || isGasEngine(d.plant ?? "")) {
    errors.push(`Power plant "${d.plant}" is not available in Deluxe 1985.`);
  }
  if (d.armorType && !Object.hasOwn(DELUXE_ARMOR_TYPES, d.armorType)) {
    errors.push(`Armor type "${d.armorType}" is not available in Deluxe 1985.`);
  }
  checkDisallowedDesignFlags(d, errors);

  const isGrasshopper = Boolean(d.grasshopper);
  const armorFactors = DELUXE_ARMOR_TYPES[d.armorType || "plastic"] ?? [1, 1];
  const [armorCF, armorWF] = armorFactors;
  const crew = Number(entry.crew ?? 1);
  const gunners = Number(entry.gunners ?? 0);
  const passengers = Number(entry.passengers ?? 0);
  const luxuryPassengers = Number(d.luxuryPassengers ?? 0);
  const chassisKey = d.chassis || "standard";
  const chassis = DELUXE_CHASSIS[chassisKey] ?? DELUXE_CHASSIS.standard;
  const items = entry.items ?? [];

  let baseCost = 0, baseWeight = 0, maxLoad = 0, spaces = 0, cargoSpaces = 0;
  let armorCostRate = 0, armorWeightRate = 0;
  let cost = 0, weight = 0, usedSpaces = 0, cargoUsed = 0;
  let hc = 0, acceleration = 0, topSpeed = 0, plantPF = 0, plantTop = 0;
  let oversized = false, allowTurret = true, maxTurretCap = 2;
  let turretCapacityUsed = 0, turretSpaceLimit = 0, hasTurret = false, hasRocketPlatform = false;
  let legalFaces = bodyFacings(body);
  let tireCostEach = 0, tireWeightEach = 0, tireCount = 0;
  let hasSidecar = false, sidecarSpec = null, sidecarMaxLoad = 0, sidecarWeight = 0, sidecarSpaces = 0, sidecarUsed = 0, sidecarHC = 0;
  let hasFrontWheelguard = false;
  let plantCount = 0;

  if (isDeluxeCarBody(body)) {
    const [bc, bw, bl, bs, bcs, ac, aw] = DELUXE_CAR_BODIES[body];
    baseCost = bc; baseWeight = bw; maxLoad = Math.round(bl * (1 + chassis[1])); spaces = bs; cargoSpaces = bcs;
    armorCostRate = ac; armorWeightRate = aw;
    const susp = DELUXE_CAR_SUSPENSION[d.suspension || "light"];
    if (!susp) errors.push(`Invalid car suspension "${d.suspension}".`);
    cost += bc + bc * chassis[0] + bc * (susp?.[0] ?? 0);
    weight += bw;
    hc = (susp?.[1] ?? 1) - (body === "van" ? 1 : 0);
    const wheels = Number(d.wheels ?? 4);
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
    const frontTire = DELUXE_CAR_TIRES[d.tire || "standard"];
    const rearTireKey = d.rearTires?.tire || d.tire || "standard";
    const rearTire = DELUXE_CAR_TIRES[rearTireKey];
    if (!frontTire) errors.push(`Tire "${d.tire}" is not allowed in Deluxe 1985.`);
    if (!rearTire) errors.push(`Rear tire "${rearTireKey}" is not allowed in Deluxe 1985.`);
    if (frontTire && rearTire) {
      const rearCount = wheels === 6 ? 4 : 2;
      cost += frontTire[0] * 2 + rearTire[0] * rearCount;
      weight += frontTire[1] * 2 + rearTire[1] * rearCount;
      if (rearTireKey !== (d.tire || "standard")) hc -= 1;
      else if (frontTire[3]) hc += frontTire[3];
    }
    if (body === "subcompact") { allowTurret = false; maxTurretCap = 0; }
    else if (body === "compact") maxTurretCap = 1;
    else if (body === "van") maxTurretCap = 3;
    else maxTurretCap = 2;

    const plant = DELUXE_CAR_PLANTS[d.plant];
    if (!plant) errors.push(`Car power plant "${d.plant}" is not allowed in Deluxe 1985.`);
    else {
      cost += plant[0]; weight += plant[1]; usedSpaces += plant[2]; plantPF = plant[4]; plantTop = plant[5]; plantCount = 1;
    }
    if (isGrasshopper) {
      if (!["midsize", "luxury"].includes(body)) errors.push("Deluxe 1985 Grasshopper fits midsize or luxury cars only.");
      const hPlant = HELICOPTER_PLANTS[d.grasshopperPlant || "heliMini"];
      if (!hPlant || !["heliMini", "heliSmall"].includes(d.grasshopperPlant || "heliMini")) {
        errors.push("Grasshopper requires a mini or small helicopter power plant.");
      } else {
        cost += GRASSHOPPER_SPEC.cost + hPlant[0];
        weight += hPlant[1];
        usedSpaces += hPlant[2] + GRASSHOPPER_SPEC.extraPlantSpaces;
        plantPF = hPlant[4];
        plantTop = DELUXE_HELI_TOP_SPEED[d.grasshopperPlant || "heliMini"];
      }
      allowTurret = false; maxTurretCap = 0;
    }
    usedSpaces += (crew + gunners) * 2 + passengers;
    weight += (crew + gunners + passengers) * 150;
  } else if (isCycleBody(body)) {
    const [bc, bw, bl, bs, , ac, aw] = DELUXE_CYCLE_BODIES[body];
    if (chassisKey !== "standard") errors.push("Cycles cannot alter chassis strength.");
    const susp = DELUXE_CYCLE_SUSPENSION[d.suspension || "light"];
    if (!susp) errors.push(`Invalid cycle suspension "${d.suspension}".`);
    baseCost = bc; baseWeight = bw; maxLoad = bl; spaces = bs; armorCostRate = ac; armorWeightRate = aw;
    cost += bc + bc * (susp?.[0] ?? 0); weight += bw; hc = susp?.[1] ?? 0;
    if (d.tire === "solid" || d.tire === "offroadSolid") errors.push("Cycles cannot use solid tires.");
    const tire = DELUXE_CAR_TIRES[d.tire || "standard"];
    if (!tire) errors.push(`Cycle tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else {
      tireCostEach = tire[0]; tireWeightEach = tire[1] / 2; tireCount = 2;
      cost += tireCostEach * 2; weight += tireWeightEach * 2;
      if (tire[3] && !d.sidecar) hc += tire[3];
    }
    const plant = DELUXE_CYCLE_PLANTS[d.plant];
    if (!plant) errors.push(`Cycle power plant "${d.plant}" is not allowed in Deluxe 1985.`);
    else { cost += plant[0]; weight += plant[1]; usedSpaces += plant[2]; plantPF = plant[4]; plantTop = plant[5]; plantCount = 1; }
    allowTurret = false; maxTurretCap = 0; legalFaces = ["front", "rear"];
    usedSpaces += crew * 2; weight += (crew + passengers) * 150;
    if (d.sidecar) {
      hasSidecar = true;
      sidecarSpec = DELUXE_SIDECARS[d.sidecar];
      if (!sidecarSpec) errors.push(`Invalid Deluxe sidecar "${d.sidecar}".`);
      else if (body === "cycleLight") errors.push("Only medium and heavy cycles may pull a sidecar.");
      else {
        const scSusp = DELUXE_CYCLE_SUSPENSION[d.sidecarSuspension || "light"] ?? [0, 0];
        const [scCF, scWF] = DELUXE_ARMOR_TYPES[d.sidecarArmorType || "plastic"] ?? [1, 1];
        const scFaces = ["front", "rear", "left", "right", "underbody"];
        if (Number(entry.sidecarArmor?.top ?? 0) > 0) errors.push("Deluxe sidecars have no top armor facing.");
        const scPts = sumObj(entry.sidecarArmor, scFaces);
        sidecarMaxLoad = sidecarSpec.maxLoad; sidecarSpaces = sidecarSpec.spaces; sidecarHC = scSusp[1];
        sidecarWeight = sidecarSpec.weight + tireWeightEach + scPts * sidecarSpec.armorWeight * scWF;
        cost += sidecarSpec.cost * (1 + scSusp[0]) + tireCostEach + scPts * sidecarSpec.armorCost * scCF;
        if (entry.sidecarPassenger) { sidecarWeight += 150; sidecarUsed += 1; }
        hc = Math.min(3, hc + sidecarHC);
      }
    }
  } else if (isTrikeBody(body)) {
    const [bc, bw, bl, bs, , ac, aw] = DELUXE_TRIKE_BODIES[body];
    if (chassisKey !== "standard") errors.push("Trikes must use the standard chassis.");
    const susp = DELUXE_CYCLE_SUSPENSION[d.suspension || "light"];
    if (!susp) errors.push(`Invalid trike suspension "${d.suspension}".`);
    const reversed = Boolean(d.reversed);
    baseCost = bc; baseWeight = bw; maxLoad = bl; spaces = bs - (reversed ? 1 : 0); armorCostRate = ac; armorWeightRate = aw;
    cost += bc + bc * (susp?.[0] ?? 0) + (reversed ? bc * 0.5 : 0);
    weight += bw; hc = (susp?.[1] ?? 0) + (reversed ? 1 : 0);
    const tire = DELUXE_CAR_TIRES[d.tire || "standard"];
    if (!tire) errors.push(`Trike tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else {
      tireCount = 3; cost += tire[0] * 3; weight += (tire[1] / 2) * 3;
      if (tire[3]) hc += tire[3];
    }
    const plant = DELUXE_CYCLE_PLANTS[d.plant];
    if (!plant) errors.push(`Trike power plant "${d.plant}" is not allowed in Deluxe 1985.`);
    else { cost += plant[0]; weight += plant[1]; usedSpaces += plant[2]; plantPF = plant[4]; plantTop = plant[5]; plantCount = 1; }
    if (body === "trikeLight") { allowTurret = false; maxTurretCap = 0; }
    else if (body === "trikeMedium") maxTurretCap = 1;
    else maxTurretCap = 2;
    usedSpaces += (crew + gunners) * 2 + passengers;
    weight += (crew + gunners + passengers) * 150;
  } else if (isTruckBody(body)) {
    oversized = true; maxTurretCap = 4;
    const [bc, bw, bl, bs, ac, aw] = TRUCK_CABS[body];
    baseCost = bc; baseWeight = bw; maxLoad = Math.round(bl * (1 + chassis[1])); spaces = bs; armorCostRate = ac; armorWeightRate = aw;
    cost += bc + bc * chassis[0]; weight += bw; hc = 1;
    const bedKey = d.bed || "";
    if (bedKey) {
      const bed = TRUCK_BEDS[bedKey];
      if (!bed) errors.push(`Invalid truck bed "${bedKey}".`);
      else { cost += bed[0]; weight += bed[1]; cargoSpaces = bed[2]; }
    }
    const tire = DELUXE_TRUCK_TIRES[d.tire || "standard"];
    if (!tire) errors.push(`Truck tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else { cost += tire[0] * 10; weight += tire[1] * 10; }
    const plant = TRUCK_PLANTS[d.plant];
    if (!plant) errors.push(`Truck power plant "${d.plant}" is not allowed in Deluxe 1985.`);
    else { cost += plant[0]; weight += plant[1]; usedSpaces += plant[2]; plantPF = plant[4]; plantTop = DELUXE_TRUCK_TOP_SPEED; }
    if (d.cabDoors) cost += 200;
    usedSpaces += (crew + gunners) * 2 + passengers * 2;
    weight += (crew + gunners) * 150 + passengers * 200;
  } else if (isBusBody(body)) {
    oversized = true; maxTurretCap = 4;
    const [bc, bw, bl, bs, ac, aw] = BUS_BODIES[body];
    baseCost = bc; baseWeight = bw; maxLoad = Math.round(bl * (1 + chassis[1])); spaces = bs; armorCostRate = ac; armorWeightRate = aw;
    cost += bc + bc * chassis[0]; weight += bw; hc = 1;
    const tire = DELUXE_TRUCK_TIRES[d.tire || "standard"];
    if (!tire) errors.push(`Bus tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else { cost += tire[0] * 10; weight += tire[1] * 10; }
    const plant = TRUCK_PLANTS[d.plant];
    if (!plant) errors.push(`Bus power plant "${d.plant}" is not allowed in Deluxe 1985.`);
    else { cost += plant[0]; weight += plant[1]; usedSpaces += plant[2]; plantPF = plant[4]; plantTop = DELUXE_TRUCK_TOP_SPEED; }
    usedSpaces += (crew + gunners) * 2 + passengers * 2 + luxuryPassengers * 3;
    cost += luxuryPassengers * 500;
    weight += (crew + gunners) * 150 + (passengers + luxuryPassengers) * 200;
  } else if (isCarTrailer(body)) {
    const [bc, bw, bl, bs, , ac, aw] = CAR_TRAILERS[body];
    const reefer = d.trailerConversion === "reefer";
    baseCost = bc; baseWeight = bw;
    maxLoad = Math.round((reefer ? Math.floor(bl * 0.9) : bl) * (1 + chassis[1]));
    spaces = reefer ? Math.floor(bs * 0.9) : bs;
    armorCostRate = ac; armorWeightRate = aw;
    cost += bc + bc * chassis[0] + (reefer ? bc * 0.8 : 0);
    weight += reefer ? Math.round(bw * 1.15) : bw;
    const wheels = Number(d.wheels ?? (body === "trailerMini" || body.includes("6") || body.includes("10") ? 2 : body.includes("15") || body.includes("20") ? 4 : 8));
    const tire = DELUXE_CAR_TIRES[d.tire || "standard"];
    if (!tire) errors.push(`Trailer tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else {
      const tw = body === "trailerMini" ? tire[1] / 2 : tire[1];
      cost += tire[0] * wheels; weight += tw * wheels;
    }
    if (isFlatbedTrailer(body)) {
      legalFaces = isLongCarTrailer(body) ? ["underbody", "underbodyBack"] : ["underbody"];
      allowTurret = false; maxTurretCap = 0;
    } else if (body === "trailerMini") { allowTurret = false; maxTurretCap = 0; }
    else if (body === "trailer6Van") maxTurretCap = 1;
    else if (body === "trailer10Van") maxTurretCap = 2;
    else if (body === "trailer15Van") maxTurretCap = 3;
    else maxTurretCap = 4;
    if (d.bedBox && !isFlatbedTrailer(body)) errors.push("Armored box fits flatbed car trailers only.");
    usedSpaces += gunners * 2 + passengers * 2;
    weight += (gunners + passengers) * 150;
  } else if (isTractorBody(body)) {
    oversized = true; maxTurretCap = 4;
    const [bc, bw, bl, bs, ac, aw] = TRACTOR_BODIES[body];
    baseCost = bc; baseWeight = bw; maxLoad = Math.round(bl * (1 + chassis[1])); spaces = bs; armorCostRate = ac; armorWeightRate = aw;
    cost += bc + bc * chassis[0]; weight += bw; hc = 0;
    const tire = DELUXE_TRUCK_TIRES[d.tire || "standard"];
    if (!tire) errors.push(`Tractor tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else { cost += tire[0] * 10; weight += tire[1] * 10; }
    const plant = TRUCK_PLANTS[d.plant];
    if (!plant || ["truckSmall", "truckMedium"].includes(d.plant)) errors.push(`Tractor requires Regular, Large or Super truck plant.`);
    else { cost += plant[0]; weight += plant[1]; usedSpaces += plant[2]; plantPF = plant[4]; plantTop = DELUXE_TRUCK_TOP_SPEED; }
    usedSpaces += (crew + gunners) * 2 + passengers * 2 + Number(d.sleeperAreas ?? 0) * 3;
    weight += (crew + gunners) * 150 + passengers * 200;
  } else if (isSemiTrailer(body)) {
    oversized = true;
    const [bc, bw, bs, ac, aw] = SEMI_TRAILERS[body];
    baseCost = bc; baseWeight = bw; maxLoad = Infinity; spaces = bs; armorCostRate = ac; armorWeightRate = aw;
    cost += bc; weight += bw;
    const kingpin = d.kingpin || "standard";
    if (!Object.hasOwn(KINGPINS, kingpin)) errors.push(`Invalid kingpin "${kingpin}".`);
    else cost += KINGPINS[kingpin];
    const wheels = 8 + Number(d.trailerFrontWheels ?? 0);
    const tire = DELUXE_TRUCK_TIRES[d.tire || "standard"];
    if (!tire) errors.push(`Semi-trailer tire "${d.tire}" is not allowed in Deluxe 1985.`);
    else { cost += tire[0] * wheels; weight += tire[1] * wheels; }
    if (d.wheelRamps) {
      if (body === "semiTanker" || body === "semiDumper") errors.push("Wheel ramps fit flatbeds, vans, and reefers only.");
      else { cost += 300; weight += 200; }
    }
    if (d.assaultRamp) {
      if (body !== "semiVan" && body !== "semiReefer") errors.push("Assault ramp fits box or reefer trailers only.");
      else { cost += 1000; weight += 100; usedSpaces += 1; }
    }
    if (isSemiFlatbed(body)) { legalFaces = ["underbody", "underbodyBack"]; allowTurret = false; maxTurretCap = 0; }
    else if (body === "semiDumper") { legalFaces = bodyFacings(body).filter(f => f !== "top" && f !== "topBack"); allowTurret = false; maxTurretCap = 0; }
    else if (body === "semiTanker") { maxTurretCap = 4; }
    else maxTurretCap = 4;
    usedSpaces += gunners * 2 + passengers * 2;
    weight += (gunners + passengers) * 150;
  } else if (isHelicopterBody(body)) {
    const [bc, bw, bs, bcs, bhc, , , ac, aw] = HELICOPTER_BODIES[body];
    baseCost = bc; baseWeight = bw; spaces = bs; cargoSpaces = bcs; armorCostRate = ac; armorWeightRate = aw; hc = bhc;
    cost += bc; weight += bw;
    if (d.stowaway) {
      if (body !== "heliOneMan") errors.push("Stowaway kit is for the one-seat helicopter only.");
      else cost += 1000;
    }
    const hPlant = HELICOPTER_PLANTS[d.plant];
    if (!hPlant) errors.push(`Helicopter plant "${d.plant}" is not allowed in Deluxe 1985.`);
    else {
      cost += hPlant[0]; weight += hPlant[1]; usedSpaces += hPlant[2]; plantPF = hPlant[4]; maxLoad = hPlant[4];
      plantTop = DELUXE_HELI_TOP_SPEED[d.plant];
    }
    if (d.pontoons) { cost += HELICOPTER_ACCESSORIES.pontoons.cost; weight += HELICOPTER_ACCESSORIES.pontoons.weight; }
    if (d.retractableLandingGear) {
      cost += HELICOPTER_ACCESSORIES.retractableLandingGear.cost;
      weight += HELICOPTER_ACCESSORIES.retractableLandingGear.weight;
      usedSpaces += HELICOPTER_ACCESSORIES.retractableLandingGear.spaces;
    }
    const mrA = Number(d.mainRotorArmor ?? 0), trA = Number(d.tailRotorArmor ?? 0);
    if (mrA > 10 || trA > 10) errors.push("Rotor armor max is 10 points each.");
    cost += Math.round(mrA * armorCostRate * 2 * armorCF + trA * armorCostRate * 1.5 * armorCF);
    weight += Math.round((mrA + trA) * armorWeightRate * 0.5 * armorWF);
    maxTurretCap = body === "heliOneMan" ? 1 : body === "heliSmall" ? 2 : body === "heliStandard" ? 3 : 4;
    usedSpaces += (crew + gunners) * 2 + passengers;
    weight += (crew + gunners + passengers) * 150;
  } else {
    errors.push(`Unsupported Deluxe 1985 body "${body}".`);
  }

  // Armor cost & weight (Deluxe rounding: Math.round).
  const armorPts = sumObj(entry.armor, legalFaces);
  for (const [face, pts] of Object.entries(entry.armor ?? {})) {
    if (Number(pts) > 0 && !legalFaces.includes(face)) {
      errors.push(`Body "${body}" cannot carry armor on facing "${face}".`);
    }
  }
  if (entry.metal && Object.values(entry.metal).some(v => Number(v) > 0)) {
    errors.push("Metal armor is not allowed in Deluxe 1985.");
  }
  const bedBoxPts = sumObj(entry.bedBoxArmor, ["front", "rear", "left", "right", "top", "underbody"]);
  if (bedBoxPts > 0) {
    if (!d.bedBox) errors.push("bedBoxArmor requires design.bedBox = true.");
    const rate = isSemiFlatbed(body) ? [11, 5] : isFlatbedTrailer(body) ? [9, 5] : [11, 5];
    cost += Math.round(bedBoxPts * rate[0] * armorCF);
    weight += Math.round(bedBoxPts * rate[1] * armorWF);
  }
  if (body === "semiTanker" || (isTruckBody(body) && d.bed === "tank")) {
    for (const face of legalFaces) {
      if (Number(entry.armor?.[face] ?? 0) < 20) errors.push(`Tanker/tank bed requires at least 20 armor on "${face}".`);
    }
  }
  cost += Math.round(armorPts * armorCostRate * armorCF);
  weight += Math.round(armorPts * armorWeightRate * armorWF);

  // Equipment & weapons pass
  const facingSpaces = {};
  let hasSpoiler = false, hasAirdam = false, hasRamplate = false, hasBrushcutter = false;
  for (const spec of items) {
    const info = itemPresetInfo(spec);
    if (!info) { errors.push(`Unknown preset "${spec.preset}".`); continue; }
    const { key, preset, system } = info;
    const kind = system.kind;
    if (DELUXE_DISALLOWED_ITEM_KINDS.has(kind)) {
      errors.push(`Equipment "${key}" (kind "${kind}") is not allowed in Deluxe 1985.`);
      continue;
    }
    if (key === "armoredSearchlight" || (kind === "searchlight" && Number(system.durability?.max ?? 1) > 1)) {
      errors.push("Armored searchlights are not allowed in Deluxe 1985.");
      continue;
    }
    const qty = Number(spec.quantity ?? 1);
    const mount = spec.mount ?? system.mount ?? "front";
    const onSidecar = Boolean(spec.onSidecar);
    const inCargo = spec.location === "cargo";
    const wgtAdd = item => { if (onSidecar) sidecarWeight += item; else weight += item; };
    const spcAdd = item => { if (onSidecar) sidecarUsed += item; else if (inCargo) cargoUsed += item; else usedSpaces += item; };

    if (key === "spoiler") {
      if (oversized || isCycleBody(body)) errors.push("Spoilers cannot be fitted to cycles or oversized vehicles.");
      hasSpoiler = true;
      cost += Math.round(500 * qty * armorCF); weight += Math.round(100 * qty * armorWF);
    } else if (key === "airdam") {
      if (oversized || isCycleBody(body) || isTrikeBody(body) || d.suspension === "offroad") {
        errors.push("Air dams cannot be fitted to cycles, trikes, oversized vehicles, or off-road suspensions.");
      }
      hasAirdam = true;
      cost += Math.round(500 * qty * armorCF); weight += Math.round(100 * qty * armorWF);
    } else if (key === "ramplate") {
      if (isCycleBody(body) || (isTrikeBody(body) && !d.reversed)) {
        errors.push("Ram plates fit cars, oversized vehicles, and reversed trikes only.");
      }
      hasRamplate = true;
      const fPts = Number(entry.armor?.front ?? 0);
      cost += Math.round(fPts * armorCostRate * armorCF * 1.5);
      weight += Math.round(fPts * armorWeightRate * armorWF * 0.5);
    } else if (key === "bodyBlades") {
      cost += Math.round(3 * armorCostRate * armorCF);
      weight += Math.round(3 * armorWeightRate * armorWF);
    } else if (key === "brushcutter") {
      hasBrushcutter = true;
      cost += 100 * qty; weight += 20 * qty;
    } else if (key === "wheelguard") {
      const pts = Number(spec.guardArmor?.max ?? spec.guardArmor?.value ?? 5);
      if (pts > 10) errors.push("Wheelguard armor max is 10 points.");
      const [gCF, gWF] = DELUXE_ARMOR_TYPES[spec.armorType || "plastic"] ?? [1, 1];
      const isCycleGuard = isCycleBody(body) || (isTrikeBody(body) && spec.guardCorner === "front");
      const wtPt = isCycleGuard ? 2 : 4;
      cost += Math.round(pts * 10 * gCF * qty);
      weight += Math.round(pts * wtPt * gWF * qty);
      if (spec.retractable) {
        if (isCycleBody(body) || isTrikeBody(body)) errors.push("Retractable wheelguards are not allowed on cycles or trikes.");
        cost += 250 * qty; weight += 50 * qty; usedSpaces += qty;
      }
      if (!spec.retractable && String(spec.guardCorner ?? "").startsWith("front") && (isDeluxeCarBody(body) || (isTrikeBody(body) && d.reversed))) {
        hasFrontWheelguard = true;
      }
    } else if (kind === "turret") {
      if (!allowTurret) errors.push(`Body "${body}" cannot mount a turret.`);
      if (system.rocketPlatform) {
        if (!(body === "van" || oversized)) errors.push("Deluxe rocket platform fits vans or oversized vehicles only.");
        hasRocketPlatform = true;
        turretSpaceLimit += Number(system.capacity ?? 3);
      } else {
        const cap = Number(system.capacity ?? 1);
        if (cap > maxTurretCap) errors.push(`Turret capacity ${cap} exceeds body limit ${maxTurretCap}.`);
        hasTurret = true;
        turretSpaceLimit += cap;
      }
      cost += Number(system.cost ?? 0) * qty;
      weight += Number(system.weight ?? 0) * qty;
      spcAdd(Number(system.spaces ?? 0) * qty);
    } else if (preset.type === "weapon") {
      const ws = deluxeWeaponStats(key, preset);
      if (isHelicopterBody(body) && (mount === "top" || mount === "turretBack")) {
        errors.push("Helicopters cannot mount weapons on top; turrets are underbody-mounted.");
      }
      if (isSemiTrailer(body) && mount === "front" && !inCargo) {
        errors.push("Semi-trailers cannot mount fixed front-firing weapons.");
      }
      if (isTrikeBody(body) && !inCargo && (mount === "left" || mount === "right")) {
        const isDropped = DROPPED_WEAPON_KINDS.includes(kind);
        if (isDropped && !d.reversed && !["smoke", "paint"].includes(kind)) {
          errors.push("Standard trikes cannot mount dropped offensive weapons on the sides.");
        } else if (!isDropped && !TRIKE_SIDE_WEAPON_KEYS.has(key)) {
          errors.push(`Trikes cannot mount "${key}" on the side.`);
        }
      }
      cost += ws.cost * qty;
      wgtAdd(ws.weight * qty);
      if (mount === "turret" || mount === "turretBack") turretCapacityUsed += ws.spaces * qty;
      else spcAdd(ws.spaces * qty);
      if (spec.extraMag) {
        const magAmmo = Number(preset.system.ammunition?.max ?? 0);
        cost += (50 + magAmmo * Number(preset.system.ammoCost ?? 0)) * qty;
        wgtAdd((15 + magAmmo * Number(preset.system.ammoWeight ?? 0)) * qty);
        spcAdd(qty);
      }
      if (!inCargo && !isCycleBody(body) && !onSidecar && mount !== "turret" && mount !== "turretBack") {
        facingSpaces[mount] = (facingSpaces[mount] ?? 0) + ws.spaces * qty;
      }
    } else {
      // Standard Deluxe accessories (extinguisher, aimComputer, precisionAimComputer, neuralAim, weaponLink, searchlight, radar, irSight, soundSystem, etc.)
      cost += Number(system.cost ?? 0) * qty;
      wgtAdd(Number(system.weight ?? 0) * qty);
      spcAdd(Number(system.spaces ?? 0) * qty);
    }
  }

  if (hasTurret && hasRocketPlatform && maxTurretCap <= 1) {
    errors.push("A body supporting one turret cannot mount both a turret and a rocket platform.");
  }
  if (turretCapacityUsed > turretSpaceLimit + 1e-9) {
    errors.push(`Turret weapons (${turretCapacityUsed} sp) exceed turret capacity (${turretSpaceLimit} sp).`);
  }
  if (hasFrontWheelguard) hc -= 1;

  // One-third facing limit on cars/trikes/trucks/buses (Deluxe p. 34).
  if (!isCycleBody(body) && !isHelicopterBody(body)) {
    const thirdCap = Math.floor(spaces / 3) + 1e-9;
    for (const [face, sp] of Object.entries(facingSpaces)) {
      if (sp > thirdCap && spaces >= 3) {
        errors.push(`Facing "${face}" uses ${sp} weapon spaces, exceeding 1/3 limit (${Math.floor(spaces / 3)}).`);
      }
    }
  }

  // Deluxe built HC cap = 3 (p. 10, 30, 35) except helicopters keep base HC.
  if (!isHelicopterBody(body)) hc = Math.min(3, hc);
  if (isGrasshopper) hc = GRASSHOPPER_SPEC.airHC;

  // Sidecar checks
  if (hasSidecar && sidecarSpec) {
    if (sidecarWeight > sidecarMaxLoad) errors.push(`Sidecar weight (${Math.round(sidecarWeight)}) exceeds max load (${sidecarMaxLoad}).`);
    if (sidecarUsed > sidecarSpaces) errors.push(`Sidecar spaces (${sidecarUsed}) exceed limit (${sidecarSpaces}).`);
  }

  // Acceleration & top speed
  const totalWeight = Math.round(weight + sidecarWeight);
  const roundedCost = Math.round(cost);
  if (isHelicopterBody(body)) {
    if (plantPF < totalWeight) { acceleration = 0; topSpeed = 0; errors.push("Helicopter is underpowered."); }
    else { acceleration = plantPF >= 1.5 * totalWeight ? 10 : 5; topSpeed = plantTop; }
  } else if (oversized || isTruckBody(body) || isBusBody(body) || isTractorBody(body)) {
    acceleration = totalWeight <= plantPF ? 5 : 0;
    topSpeed = totalWeight <= plantPF ? plantTop : 0;
    if (totalWeight > plantPF) errors.push("Oversized vehicle exceeds power plant weight rating.");
  } else if (isCarTrailer(body) || isSemiTrailer(body)) {
    acceleration = 0; topSpeed = 0;
  } else {
    if (plantPF < totalWeight / 6) { acceleration = 0; topSpeed = 0; errors.push("Vehicle is underpowered (< 1/6 weight)."); }
    else if (plantPF < totalWeight / 2) { acceleration = 5; topSpeed = plantTop; }
    else if (plantPF < totalWeight) { acceleration = 10; topSpeed = plantTop; }
    else { acceleration = 15; topSpeed = plantTop; }
    if (isGrasshopper) { acceleration = 5; topSpeed = plantTop; }
  }

  if (weight > maxLoad) errors.push(`Weight (${Math.round(weight)} lb) exceeds max load (${maxLoad} lb).`);
  if (usedSpaces > spaces + 1e-9) errors.push(`Interior spaces used (${usedSpaces}) exceed capacity (${spaces}).`);
  if (cargoUsed > cargoSpaces + 1e-9) errors.push(`Cargo spaces used (${cargoUsed}) exceed capacity (${cargoSpaces}).`);
  if (entry.division && DIVISIONS[entry.division] && roundedCost > DIVISIONS[entry.division].maxCost) {
    errors.push(`Cost ($${roundedCost}) exceeds ${DIVISIONS[entry.division].label} cap ($${DIVISIONS[entry.division].maxCost}).`);
  }

  // Record-level sanity: allow brushcutter + ramplate (legal in Deluxe 1985!).
  void hasSpoiler; void hasAirdam; void hasRamplate; void hasBrushcutter; void plantCount; void tireCount;

  return {
    valid: errors.length === 0,
    errors,
    cost: roundedCost,
    weight: totalWeight,
    maxLoad,
    spaces,
    usedSpaces: Math.round(usedSpaces * 100) / 100,
    cargoSpaces,
    cargoUsed: Math.round(cargoUsed * 100) / 100,
    acceleration,
    topSpeed,
    handlingClass: hc,
    powerUnits: DELUXE_POWER_UNITS
  };
}

export function verifyDeluxeVehicle(entry) {
  const result = deluxeConstruction(entry);
  return result;
}

export function verifyDeluxeDriver(driver, { knownVehicleKeys = null } = {}) {
  const errors = [];
  const tier = SKILL_TIERS[driver.tier];
  if (!tier) errors.push(`Unknown skill tier "${driver.tier}".`);
  if (!DELUXE_SKILLS.includes(driver.primarySkill)) {
    errors.push(`Primary skill "${driver.primarySkill}" is not a Deluxe 1985 core skill.`);
  }
  const levels = {
    driving: Number(driver.driving ?? -1),
    gunnery: Number(driver.gunnery ?? -1),
    mechanic: Number(driver.mechanic ?? -1),
    running: 0
  };
  for (const row of driver.campaign?.skills ?? []) {
    if (!DELUXE_SKILLS.includes(row.key)) {
      errors.push(`Skill "${row.key}" is not allowed in Deluxe 1985.`);
      continue;
    }
    levels[row.key] = Number(row.level ?? -1);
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
  totalPoints += Number(driver.campaign?.general ?? 0);
  for (const sp of driver.campaign?.skillPoints ?? []) {
    if (!DELUXE_SKILLS.includes(sp.key)) errors.push(`Skill point key "${sp.key}" is not a Deluxe 1985 skill.`);
    totalPoints += Number(sp.points ?? 0);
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
    const prestige = Number(driver.campaign?.prestige ?? 0);
    if (prestige < tier.minPrestige || prestige > tier.maxPrestige) {
      errors.push(`${tier.label} prestige ${prestige} outside expected range ${tier.minPrestige}–${tier.maxPrestige}.`);
    }
  }

  // Personal gear & GE encumbrance check (Deluxe 1985 p. 25/32).
  let totalGE = 0;
  const maxGE = driver.bodyArmorType === "improved" ? 5 : 6;
  for (const item of driver.personalGear ?? []) {
    if (!DELUXE_PERSONAL_KEYS.has(item.preset)) {
      errors.push(`Personal gear "${item.preset}" is not in Deluxe 1985.`);
      continue;
    }
    const preset = PERSONAL_PRESETS[item.preset];
    if (!preset) { errors.push(`Missing PERSONAL_PRESETS entry "${item.preset}".`); continue; }
    const qty = Number(item.quantity ?? 1);
    const ge = item.storedIn ? 0 : Number(preset.system.ge ?? 0);
    totalGE += ge * qty;
  }
  totalGE = Math.round(totalGE * 100) / 100;
  if (totalGE > maxGE + 1e-9) {
    errors.push(`Carried personal gear (${totalGE} GE) exceeds unpenalized capacity (${maxGE} GE).`);
  }

  // Backstory & car inventory links
  if (!driver.backstory || driver.backstory.trim().length < 120) {
    errors.push("Driver backstory must be substantive (>= 120 characters).");
  }
  if (!Array.isArray(driver.carInventory) || driver.carInventory.length < 1) {
    errors.push("Driver must have at least one vehicle in carInventory.");
  } else if (knownVehicleKeys) {
    for (const inv of driver.carInventory) {
      if (!knownVehicleKeys.has(inv.vehicleKey)) {
        errors.push(`carInventory references unknown vehicleKey "${inv.vehicleKey}".`);
      }
    }
  }

  return { valid: errors.length === 0, errors, totalPoints, totalGE, maxGE, levels };
}

export function verifyDeluxeMap(map) {
  const errors = [];
  const scale = Number(map.grid?.size ?? 100);
  const width = Number(map.width ?? 0);
  const height = Number(map.height ?? 0);
  if (width <= 0 || height <= 0) errors.push("Map width and height must be positive.");
  if (scale !== 100 || Number(map.grid?.distance) !== 15 || map.grid?.units !== "ft") {
    errors.push("Map grid must use size 100, distance 15, units 'ft'.");
  }
  if (!["road", "offroad"].includes(map.unmarkedGround)) {
    errors.push(`unmarkedGround must be "road" or "offroad"; got "${map.unmarkedGround}".`);
  }

  const regionInputs = [];
  for (const r of map.regions ?? []) {
    const terrain = r.flags?.["ballistic-asphalt"]?.terrain;
    if (!terrain) continue;
    if (!DELUXE_TERRAIN_KINDS.has(terrain.kind)) {
      errors.push(`Region "${r.name}" uses non-Deluxe terrain kind "${terrain.kind}".`);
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

  for (const w of map.walls ?? []) {
    const flag = w.flags?.["ballistic-asphalt"]?.edge;
    if (flag !== undefined && flag !== null) {
      const refusal = edgeWallRefusal({ flag, dir: w.dir ?? 0, move: w.move ?? 0, sight: w.sight ?? 0, light: w.light ?? 0, sound: w.sound ?? 0 });
      if (refusal) errors.push(`Edge wall: ${refusal}`);
    }
  }

  if (!Array.isArray(map.spawns) || map.spawns.length < 2) {
    errors.push("Map must define at least 2 spawn positions.");
  } else {
    for (const s of map.spawns) {
      if (s.x < 0 || s.x > width || s.y < 0 || s.y > height) {
        errors.push(`Spawn "${s.label ?? s.id}" (${s.x}, ${s.y}) is outside map bounds.`);
      }
    }
  }

  return { valid: errors.length === 0, errors, regionCount: parsed.regions.length, wallCount: (map.walls ?? []).length };
}
