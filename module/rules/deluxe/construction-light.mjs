// SPDX-License-Identifier: GPL-3.0-only
// Pure Original (Deluxe 1985) light-vehicle construction, range table, armor,
// tires, cycles/sidecars/trikes, and accessory rules. Independent of Foundry globals.
import { choice, finite, nonnegative } from "../validation.mjs";

// ---------------------------------------------------------------------------
// Bodies, wheel counts, and built HC cap
// ---------------------------------------------------------------------------

export const DELUXE_CAR_BODIES = Object.freeze([
  "subcompact",
  "compact",
  "midsize",
  "luxury",
  "wagon",
  "pickup",
  "van"
]);

export const DELUXE_CYCLE_BODIES = Object.freeze([
  "cycleLight",
  "cycleMedium",
  "cycleHeavy"
]);

export const DELUXE_TRIKE_BODIES = Object.freeze([
  "trikeLight",
  "trikeMedium",
  "trikeHeavy",
  "trikeXL"
]);

export const DELUXE_LIGHT_BODIES = Object.freeze([
  ...DELUXE_CAR_BODIES,
  ...DELUXE_CYCLE_BODIES,
  ...DELUXE_TRIKE_BODIES
]);

export const DELUXE_SIX_WHEEL_BODIES = Object.freeze(["pickup", "van"]);

export const DELUXE_MAX_BUILT_HC = 3;

export const DELUXE_SUSPENSIONS = Object.freeze([
  "light",
  "improved",
  "heavy",
  "offroad"
]);

export const DELUXE_CHASSIS_TYPES = Object.freeze([
  "light",
  "standard",
  "heavy",
  "extraHeavy"
]);

export function deluxeCarBodyAllowed(body) {
  return typeof body === "string" && DELUXE_CAR_BODIES.includes(body);
}

export function deluxeLightBodyAllowed(body) {
  return typeof body === "string" && DELUXE_LIGHT_BODIES.includes(body);
}

export function deluxeSixWheelsAllowed(body) {
  return typeof body === "string" && DELUXE_SIX_WHEEL_BODIES.includes(body);
}

export function deluxeSixWheelsRequired(body, chassis = "standard") {
  return deluxeSixWheelsAllowed(body) && chassis === "extraHeavy";
}

export function deluxeWheelCountErrors({ body, chassis = "standard", wheels } = {}) {
  const errors = [];
  if (!deluxeLightBodyAllowed(body)) {
    errors.push(`Body "${String(body)}" is not a valid Deluxe 1985 light vehicle body.`);
    return errors;
  }
  const isCycle = DELUXE_CYCLE_BODIES.includes(body);
  const isTrike = DELUXE_TRIKE_BODIES.includes(body);
  const count = wheels ?? (isCycle ? 2 : isTrike ? 3 : deluxeSixWheelsRequired(body, chassis) ? 6 : 4);
  if (isCycle) {
    if (count !== 2) errors.push("A cycle must have 2 wheels.");
    return errors;
  }
  if (isTrike) {
    if (count !== 3) errors.push("A trike must have 3 wheels.");
    return errors;
  }
  if (![4, 6].includes(count)) {
    errors.push("A car body must have 4 or 6 wheels.");
  }
  if (count === 6 && !deluxeSixWheelsAllowed(body)) {
    errors.push("A six-wheel chassis is allowed only on pickups and vans.");
  }
  if (deluxeSixWheelsRequired(body, chassis) && count !== 6) {
    errors.push("An extra-heavy chassis on a pickup or van requires six wheels.");
  }
  return errors;
}

export function deluxeBaseHandlingClass({ body = "midsize", suspension = "heavy", reversed = false } = {}) {
  choice(suspension, DELUXE_SUSPENSIONS, "suspension");
  const idx = DELUXE_SUSPENSIONS.indexOf(suspension);
  const isCycle = DELUXE_CYCLE_BODIES.includes(body);
  const isTrike = DELUXE_TRIKE_BODIES.includes(body);
  if (isCycle || isTrike) {
    return [0, 1, 2, 2][idx] + (isTrike && reversed ? 1 : 0);
  }
  // No subcompact +1 bonus in Deluxe 1985.
  return [1, 2, 3, 2][idx];
}

export function deluxeBuiltHandlingClass(rawHC) {
  finite(rawHC, "Handling class");
  return Math.min(DELUXE_MAX_BUILT_HC, rawHC);
}

// ---------------------------------------------------------------------------
// Power plants, listed top speeds, piecewise Range Table, and flat recharges
// ---------------------------------------------------------------------------

export const DELUXE_POWER_UNITS = 200;

export const DELUXE_CAR_PLANTS = Object.freeze({
  car1: 80,
  car2: 90,
  car3: 100,
  car4: 100,
  car6: 120
});

export const DELUXE_CYCLE_PLANTS = Object.freeze({
  cycle1: 90,
  cycle2: 100,
  cycle3: 100,
  cycle4: 100,
  cycle5: 100
});

export const DELUXE_LIGHT_PLANTS = Object.freeze({
  ...DELUXE_CAR_PLANTS,
  ...DELUXE_CYCLE_PLANTS
});

export function deluxeLightPlantAllowed(plant, body) {
  if (typeof plant !== "string") return false;
  if (body === undefined || body === null || body === "") {
    return Object.hasOwn(DELUXE_LIGHT_PLANTS, plant);
  }
  if (DELUXE_CAR_BODIES.includes(body)) return Object.hasOwn(DELUXE_CAR_PLANTS, plant);
  if (DELUXE_CYCLE_BODIES.includes(body) || DELUXE_TRIKE_BODIES.includes(body)) {
    return Object.hasOwn(DELUXE_CYCLE_PLANTS, plant);
  }
  return false;
}

export function deluxePlantTopSpeed(plant) {
  return typeof plant === "string" && Object.hasOwn(DELUXE_LIGHT_PLANTS, plant)
    ? DELUXE_LIGHT_PLANTS[plant]
    : null;
}

export function deluxePlantPowerUnits(plant) {
  return deluxeLightPlantAllowed(plant) ? DELUXE_POWER_UNITS : null;
}

export const DELUXE_RANGE_ANCHORS = Object.freeze([
  Object.freeze([40, 9]),
  Object.freeze([55, 10]),
  Object.freeze([60, 11]),
  Object.freeze([70, 13]),
  Object.freeze([80, 15]),
  Object.freeze([90, 17]),
  Object.freeze([100, 20])
]);

export const DELUXE_HELICOPTER_SPEED_SHIFT = 45;

export function deluxePowerRatePer10Miles(speed, { helicopter = false } = {}) {
  finite(speed, "Speed", { min: Number.EPSILON });
  const s = helicopter ? speed - DELUXE_HELICOPTER_SPEED_SHIFT : speed;
  if (s < 40) return Math.max(1, 9 - (40 - s) / 15);
  if (s > 100) return 20 + 0.3 * (s - 100);
  for (let i = 0; i < DELUXE_RANGE_ANCHORS.length; i++) {
    const [anchorSpeed, anchorRate] = DELUXE_RANGE_ANCHORS[i];
    if (s === anchorSpeed) return anchorRate;
    if (i + 1 < DELUXE_RANGE_ANCHORS.length) {
      const [nextSpeed, nextRate] = DELUXE_RANGE_ANCHORS[i + 1];
      if (s > anchorSpeed && s < nextSpeed) {
        return anchorRate + ((s - anchorSpeed) / (nextSpeed - anchorSpeed)) * (nextRate - anchorRate);
      }
    }
  }
  return 20;
}

export function deluxeTripPower(miles, speed, opts = {}) {
  finite(miles, "Miles", { min: Number.EPSILON });
  const rate = deluxePowerRatePer10Miles(speed, opts);
  return Math.max(1, Math.ceil((rate * miles) / 10 - 1e-9));
}

export function deluxePowerRange(powerUnits, speed, opts = {}) {
  finite(powerUnits, "Power units", { min: 0, integer: true });
  const rate = deluxePowerRatePer10Miles(speed, opts);
  if (powerUnits === 0) return 0;
  return Math.floor((powerUnits * 10) / rate + 1e-9);
}

export const DELUXE_RECHARGE_MINUTES = 10;

export const DELUXE_RECHARGE_COSTS = Object.freeze({
  cycle: 20,
  trike: 20,
  car: 50,
  truck: 100,
  helicopter: 250
});

export function deluxeRechargeCost(family) {
  choice(family, Object.keys(DELUXE_RECHARGE_COSTS), "vehicle recharge family");
  return DELUXE_RECHARGE_COSTS[family];
}

// ---------------------------------------------------------------------------
// Tires: 6 discrete car tires, front/rear pair mismatch (-1 HC)
// ---------------------------------------------------------------------------

export const DELUXE_CAR_TIRES = Object.freeze({
  standard: Object.freeze({ tire: "standard", radial: false, offroad: false, cost: 50, weight: 30, dp: 4 }),
  reinforced: Object.freeze({ tire: "reinforced", radial: false, offroad: false, cost: 100, weight: 40, dp: 6 }),
  resistant: Object.freeze({ tire: "resistant", radial: false, offroad: false, cost: 200, weight: 50, dp: 9 }),
  "resistant+radial": Object.freeze({ tire: "resistant", radial: true, offroad: false, cost: 500, weight: 60, dp: 8 }),
  solid: Object.freeze({ tire: "solid", radial: false, offroad: false, cost: 500, weight: 75, dp: 12 }),
  "solid+offroad": Object.freeze({ tire: "solid", radial: false, offroad: true, cost: 600, weight: 80, dp: 12 })
});

export const DELUXE_CAR_TIRE_KEYS = Object.freeze(Object.keys(DELUXE_CAR_TIRES));

const DISALLOWED_TIRE_FLAGS = ["steelbelt", "tireFireproof", "slick", "snowTire"];

export function deluxeCarTireKey(spec) {
  if (typeof spec === "string") {
    return Object.hasOwn(DELUXE_CAR_TIRES, spec) ? spec : null;
  }
  if (!spec || typeof spec !== "object") return null;
  if (DISALLOWED_TIRE_FLAGS.some(flag => Boolean(spec[flag]))) return null;
  const tire = spec.tire;
  const radial = Boolean(spec.radial);
  const offroad = Boolean(spec.offroad);
  if (radial && offroad) return null;
  if (tire === "resistant" && radial) return "resistant+radial";
  if (tire === "solid" && offroad) return "solid+offroad";
  if (!radial && !offroad && Object.hasOwn(DELUXE_CAR_TIRES, tire)) return tire;
  return null;
}

export function deluxeCarTireAllowed(spec) {
  return deluxeCarTireKey(spec) !== null;
}

export function deluxeCarTireProfile(spec, { small = false } = {}) {
  const key = deluxeCarTireKey(spec);
  if (!key) throw new RangeError(`Unsupported Deluxe 1985 tire specification: ${JSON.stringify(spec)}`);
  const row = DELUXE_CAR_TIRES[key];
  return {
    key,
    tire: row.tire,
    radial: row.radial,
    offroad: row.offroad,
    cost: row.cost,
    weight: small ? row.weight / 2 : row.weight,
    dp: row.dp
  };
}

export function deluxeAxleMismatch(frontOrSpecs, rearSpec) {
  if (Array.isArray(frontOrSpecs)) {
    if (frontOrSpecs.length < 2) return false;
    const keys = frontOrSpecs.map(deluxeCarTireKey);
    if (keys.some(k => k === null)) return true;
    const front = keys.slice(0, 2);
    const rear = keys.slice(2);
    if (front.some(k => k !== front[0])) return true;
    if (rear.some(k => k !== rear[0])) return true;
    return rear.length > 0 && front[0] !== rear[0];
  }
  const frontKey = deluxeCarTireKey(frontOrSpecs);
  const rearKey = deluxeCarTireKey(rearSpec);
  if (frontKey === null || rearKey === null) return true;
  return frontKey !== rearKey;
}

export function deluxeTireMismatchPenalty(frontOrSpecs, rearSpec) {
  return deluxeAxleMismatch(frontOrSpecs, rearSpec) ? -1 : 0;
}

// ---------------------------------------------------------------------------
// Armor: 4 plastic types only, 3x fireproof repair, Math.round totals
// ---------------------------------------------------------------------------

export const DELUXE_ARMOR_TYPES = Object.freeze([
  "plastic",
  "fireproof",
  "reflective",
  "reflectiveFireproof"
]);

export const DELUXE_ARMOR_FACTORS = Object.freeze({
  plastic: Object.freeze([1, 1]),
  fireproof: Object.freeze([2, 1]),
  reflective: Object.freeze([1.1, 1.1]),
  reflectiveFireproof: Object.freeze([2.5, 1.1])
});

export const DELUXE_ARMOR_REPAIR_MULTIPLIERS = Object.freeze({
  plastic: 1,
  reflective: 2,
  fireproof: 3,
  reflectiveFireproof: 4
});

export function deluxeArmorTypeAllowed(armorType) {
  return typeof armorType === "string" && DELUXE_ARMOR_TYPES.includes(armorType);
}

export function deluxeArmorRepairMultiplier(armorType) {
  choice(armorType, DELUXE_ARMOR_TYPES, "Deluxe armor type");
  return DELUXE_ARMOR_REPAIR_MULTIPLIERS[armorType];
}

export function deluxeArmorUnitRates(baseCost, baseWeight, armorType = "plastic") {
  nonnegative(baseCost, "Base armor cost");
  nonnegative(baseWeight, "Base armor weight");
  choice(armorType, DELUXE_ARMOR_TYPES, "Deluxe armor type");
  const [costFactor, weightFactor] = DELUXE_ARMOR_FACTORS[armorType];
  return {
    costPerPoint: Math.round(baseCost * costFactor * 100) / 100,
    weightPerPoint: Math.round(baseWeight * weightFactor * 100) / 100
  };
}

export function deluxeArmorTotals(points, baseCost, baseWeight, armorType = "plastic") {
  finite(points, "Armor points", { min: 0, integer: true });
  nonnegative(baseCost, "Base armor cost");
  nonnegative(baseWeight, "Base armor weight");
  choice(armorType, DELUXE_ARMOR_TYPES, "Deluxe armor type");
  const [costFactor, weightFactor] = DELUXE_ARMOR_FACTORS[armorType];
  const rates = deluxeArmorUnitRates(baseCost, baseWeight, armorType);
  return {
    ...rates,
    cost: Math.round(points * baseCost * costFactor),
    weight: Math.round(points * baseWeight * weightFactor)
  };
}

// ---------------------------------------------------------------------------
// Cycles, sidecars, and trikes
// ---------------------------------------------------------------------------

export const DELUXE_SIDECAR_FACINGS = Object.freeze([
  "front",
  "rear",
  "left",
  "right",
  "underbody"
]);

export function deluxeSidecarArmorErrors(armor = {}) {
  const errors = [];
  if (armor && typeof armor === "object" && Number(armor.top) > 0) {
    errors.push("Sidecars have five armor facings only and cannot carry top armor.");
  }
  return errors;
}

export function deluxeTrikeChassisAllowed(chassis) {
  return chassis === "standard";
}

export function deluxeTrikeChassisRefusal(body, chassis) {
  if (DELUXE_TRIKE_BODIES.includes(body) && !deluxeTrikeChassisAllowed(chassis)) {
    return "Trikes require a standard chassis in Deluxe 1985.";
  }
  return "";
}

export const DELUXE_TRIKE_SIDE_WEAPON_CATEGORIES = Object.freeze([
  "mg",
  "flamethrower",
  "laser",
  "recoilless",
  "rocket"
]);

export function deluxeTrikeSideWeaponCategory(itemOrData) {
  if (!itemOrData || typeof itemOrData !== "object") return null;
  const data = itemOrData.system ?? itemOrData;
  if (typeof data.weaponCategory === "string" && data.weaponCategory.length > 0) {
    return DELUXE_TRIKE_SIDE_WEAPON_CATEGORIES.includes(data.weaponCategory) ? data.weaponCategory : null;
  }
  if (data.kind === "flame") return "flamethrower";
  if (data.kind === "laser") return "laser";
  if (data.repairClass === "rocket" || data.kind === "guidedMissile") return "rocket";
  if (data.kind === "projectile") {
    if (data.areaEffect === true && !data.burst && !data.explosive) return "mg";
    if (
      data.burst === true &&
      !data.explosive &&
      ((data.damage === "2d6" && data.spaces === 2) || /recoilless/i.test(String(itemOrData.name ?? "")))
    ) {
      return "recoilless";
    }
  }
  return null;
}

export function deluxeTrikeSideWeaponAllowed(itemOrData) {
  return deluxeTrikeSideWeaponCategory(itemOrData) !== null;
}

export function deluxeTrikeSideWeaponRefusal(body, itemOrData) {
  if (!DELUXE_TRIKE_BODIES.includes(body) || !itemOrData) return "";
  const data = itemOrData.system ?? itemOrData;
  if (data.location === "cargo" || data.onSidecar) return "";
  if (!["left", "right"].includes(data.mount ?? "")) return "";
  if (!deluxeTrikeSideWeaponAllowed(itemOrData)) {
    return "Trike side mounts accept only machine guns, flamethrowers, lasers, recoilless rifles, and rockets or launchers.";
  }
  return "";
}

// ---------------------------------------------------------------------------
// Verified p. 31-33 & p. 58 accessories
// ---------------------------------------------------------------------------

export const DELUXE_DISALLOWED_ACCESSORY_KINDS = Object.freeze([
  "smartLink",
  "singleComputer",
  "vehicleComputer",
  "rollCage",
  "safetySeat",
  "brakeControl",
  "activeSuspension",
  "decoyRamplate",
  "bumperSpikes"
]);

export const DELUXE_DISALLOWED_ACCESSORY_KEYS = Object.freeze([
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
]);

function isArmoredSearchlightItem(itemOrData) {
  const data = itemOrData?.system ?? itemOrData;
  return data?.kind === "searchlight" && (
    Number(data?.durability?.max) > 1 || Number(data?.durability?.value) > 1
  );
}

export function deluxeAccessoryAllowed(itemOrKey) {
  if (typeof itemOrKey === "string") {
    return !DELUXE_DISALLOWED_ACCESSORY_KEYS.includes(itemOrKey) &&
      !DELUXE_DISALLOWED_ACCESSORY_KINDS.includes(itemOrKey);
  }
  if (!itemOrKey || typeof itemOrKey !== "object") return true;
  const data = itemOrKey.system ?? itemOrKey;
  if (typeof data.kind === "string" && DELUXE_DISALLOWED_ACCESSORY_KINDS.includes(data.kind)) {
    return false;
  }
  if (isArmoredSearchlightItem(data)) return false;
  return true;
}

export function deluxeAccessoryRefusal(itemOrKey) {
  if (deluxeAccessoryAllowed(itemOrKey)) return "";
  const label = typeof itemOrKey === "string"
    ? itemOrKey
    : isArmoredSearchlightItem(itemOrKey)
      ? "armoredSearchlight"
      : (itemOrKey?.system?.kind ?? itemOrKey?.kind ?? "accessory");
  return `Accessory "${label}" is not available in Original (Deluxe 1985).`;
}

// Extra magazine: +1 DP per extra magazine, stays in body below turret space.
export const DELUXE_EXTRA_MAGAZINE = Object.freeze({
  cost: 50,
  weight: 15,
  spaces: 1,
  bonusDp: 1,
  countsAgainstTurretSpace: false
});

export function deluxeExtraMagazineDpBonus(magazines) {
  if (Array.isArray(magazines)) return magazines.length * DELUXE_EXTRA_MAGAZINE.bonusDp;
  finite(magazines, "Extra magazine count", { min: 0, integer: true });
  return magazines * DELUXE_EXTRA_MAGAZINE.bonusDp;
}

export function deluxeWeaponMaxDp(baseDp, magazines = 0) {
  finite(baseDp, "Base weapon DP", { min: 1, integer: true });
  return baseDp + deluxeExtraMagazineDpBonus(magazines);
}

// Neural weapon link shares its aiming bonus across a linked weapon set in Deluxe 1985.
export const DELUXE_NEURAL_LINK_SHARES_VOLLEY = true;

export function deluxeNeuralAimSharesInLink(kind) {
  return kind === "neuralAim" && DELUXE_NEURAL_LINK_SHARES_VOLLEY;
}

// Turrets & cupolas: 1-4 sp + pop-up turrets, 3-4 sp + pop-up cupolas, universal cupolas legal (+$1,000).
export const DELUXE_TURRET_CAPACITIES = Object.freeze([1, 2, 3, 4]);
export const DELUXE_CUPOLA_CAPACITIES = Object.freeze([3, 4]);
export const DELUXE_UNIVERSAL_SURCHARGE = 1000;

export function deluxeTurretAllowed({ capacity, manned = false, popUp = false, universal = false } = {}) {
  const allowedSizes = manned ? DELUXE_CUPOLA_CAPACITIES : DELUXE_TURRET_CAPACITIES;
  if (!Number.isInteger(capacity) || !allowedSizes.includes(capacity)) {
    return {
      allowed: false,
      universalCost: 0,
      error: manned
        ? "Cupolas in Deluxe 1985 must be 3 or 4 spaces."
        : "Turrets in Deluxe 1985 must be 1 to 4 spaces."
    };
  }
  return {
    allowed: true,
    popUp: Boolean(popUp),
    universal: Boolean(universal),
    universalCost: universal ? DELUXE_UNIVERSAL_SURCHARGE : 0,
    error: ""
  };
}

// Rocket platform: single 3-space size, vans and oversized bodies only, 2 DP.
export const DELUXE_ROCKET_PLATFORM = Object.freeze({
  capacity: 3,
  dp: 2,
  allowedLightBodies: Object.freeze(["van"])
});

export function deluxeRocketPlatformAllowed(body, { capacity = 3, oversized = false } = {}) {
  if (capacity !== DELUXE_ROCKET_PLATFORM.capacity) {
    return { allowed: false, error: "Deluxe 1985 rocket platforms come only in a 3-space size." };
  }
  if (!oversized && !DELUXE_ROCKET_PLATFORM.allowedLightBodies.includes(body)) {
    return { allowed: false, error: "Deluxe 1985 rocket platforms fit only vans and oversized vehicles." };
  }
  return { allowed: true, dp: DELUXE_ROCKET_PLATFORM.dp, capacity: DELUXE_ROCKET_PLATFORM.capacity, error: "" };
}

// AP flechette grenade: 0 lb, $50, $25 reload.
export const DELUXE_AP_FLECHETTE_GRENADE = Object.freeze({
  weight: 0,
  cost: 50,
  reloadCost: 25
});

// Retractable wheelguards: per-guard ($250 / 50 lb / 1 sp, 10 ph deploy, no cycles/trikes).
export const DELUXE_RETRACTABLE_WHEELGUARD = Object.freeze({
  perGuard: true,
  cost: 250,
  weight: 50,
  spaces: 1,
  deployPhases: 10
});

export function deluxeRetractableWheelguardSpec(body, guardCount = 1) {
  finite(guardCount, "Retractable wheel guard count", { min: 1, integer: true });
  if (DELUXE_CYCLE_BODIES.includes(body) || DELUXE_TRIKE_BODIES.includes(body)) {
    return {
      allowed: false,
      error: "Cycles and trikes cannot fit retractable wheel guards."
    };
  }
  return {
    allowed: true,
    count: guardCount,
    cost: DELUXE_RETRACTABLE_WHEELGUARD.cost * guardCount,
    weight: DELUXE_RETRACTABLE_WHEELGUARD.weight * guardCount,
    spaces: DELUXE_RETRACTABLE_WHEELGUARD.spaces * guardCount,
    deployPhases: DELUXE_RETRACTABLE_WHEELGUARD.deployPhases,
    error: ""
  };
}

// Wheelguards: max 10 pts, independent plastic armor type.
export const DELUXE_WHEELGUARD_MAX_POINTS = 10;
export const DELUXE_WHEELGUARD_INDEPENDENT_ARMOR = true;

export function deluxeWheelguardConstruction({ body = "midsize", corner = "front-left", points = 1, armorType = "plastic", reversed = false } = {}) {
  finite(points, "Wheel guard armor points", { min: 1, max: DELUXE_WHEELGUARD_MAX_POINTS, integer: true });
  choice(armorType, DELUXE_ARMOR_TYPES, "Deluxe wheel guard armor type");
  const isCycle = DELUXE_CYCLE_BODIES.includes(body);
  const isTrike = DELUXE_TRIKE_BODIES.includes(body);
  const singleWheel = isCycle || (isTrike && corner === (reversed ? "rear" : "front"));
  const weightPerPoint = singleWheel ? 2 : 4;
  const [costFactor, weightFactor] = DELUXE_ARMOR_FACTORS[armorType];
  return {
    points,
    armorType,
    singleWheel,
    cost: Math.round(points * 10 * costFactor),
    weight: Math.round(points * weightPerPoint * weightFactor)
  };
}

// Spoiler & airdam: flat $500 / 100 lb (x armor mult), 0 HC, -D1 each at >= 60 mph.
// No airdam on cycles, any trike, oversized, or off-road suspension.
export const DELUXE_AERO_BASE = Object.freeze({
  cost: 500,
  weight: 100,
  handlingClassBonus: 0,
  difficultyReduction: 1,
  minSpeed: 60
});

export function deluxeAeroCostWeight(armorType = "plastic") {
  choice(armorType, DELUXE_ARMOR_TYPES, "Deluxe spoiler or air dam armor type");
  const [costFactor, weightFactor] = DELUXE_ARMOR_FACTORS[armorType];
  return {
    cost: Math.round(DELUXE_AERO_BASE.cost * costFactor),
    weight: Math.round(DELUXE_AERO_BASE.weight * weightFactor)
  };
}

export function deluxeAeroDifficulty({ spoiler = false, airdam = false, speed = 0 } = {}) {
  finite(speed, "Speed");
  if (Math.abs(speed) < DELUXE_AERO_BASE.minSpeed) return 0;
  return -((spoiler ? 1 : 0) + (airdam ? 1 : 0)) * DELUXE_AERO_BASE.difficultyReduction;
}

export function deluxeAeroRefusal({ kind, body, suspension = "heavy", oversized = false } = {}) {
  choice(kind, ["spoiler", "airdam"], "aerodynamic accessory");
  if (DELUXE_CYCLE_BODIES.includes(body)) {
    return "Cycles cannot carry spoilers or air dams.";
  }
  if (kind === "airdam") {
    if (DELUXE_TRIKE_BODIES.includes(body)) {
      return "Trikes cannot carry an air dam in Deluxe 1985.";
    }
    if (oversized) {
      return "Oversized vehicles cannot carry an air dam in Deluxe 1985.";
    }
    if (suspension === "offroad") {
      return "Vehicles with off-road suspension cannot carry an air dam in Deluxe 1985.";
    }
  }
  return "";
}

// Stealth mode: single $16,000 / 200 lb / 2 sp / 2 DP kit.
export const DELUXE_STEALTH_KIT = Object.freeze({
  cost: 16000,
  weight: 200,
  spaces: 2,
  dp: 2
});

// Remote sender: 0 sp / 0 lb / $2,000, no PU drain.
export const DELUXE_REMOTE_SENDER = Object.freeze({
  spaces: 0,
  weight: 0,
  cost: 2000,
  powerDrain: 0
});

// Brushcutter + Ramplate legal together in Deluxe 1985 (p. 58).
export const DELUXE_BRUSHCUTTER_WITH_RAMPLATE_ALLOWED = true;
