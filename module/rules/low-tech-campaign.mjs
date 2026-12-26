// SPDX-License-Identifier: GPL-3.0-only
// Dueltrack (1986) pp. 14-17: low-tech campaign gun mounts, availability,
// weak bodywork, pass-through roll and interior burst rules.
// Pure deterministic rules with no Foundry globals.
import {choice,die,finite} from "./validation.mjs";
import {isCycleBody,isTrikeBody} from "./cycles-trikes.mjs";
import {isHelicopterBody} from "./helicopters.mjs";
import {gasEngineSize,isCarEngine,isGasEngine} from "./gasoline.mjs";

export const LOW_TECH_SOURCE = Object.freeze({publication: "dueltrack-1986", page: 14});
export const LOW_TECH_SETTING = "lowTechCampaign";
export const RING_MOUNT_FACINGS = Object.freeze(["front", "right", "rear", "left"]);

// Dueltrack p. 14: Articulated Mount ($500, 50 lbs, 1 space) and Ring Mount ($1,000, 200 lbs, 4 spaces).
export const ARTICULATED_MOUNT_SPEC = Object.freeze({
  kind: "articulatedMount",
  cost: 500,
  weight: 50,
  spaces: 1,
  durability: 1,
  driverModifier: -2,
  gunnerModifier: 0,
  handWeaponFreeGE: 3,
  handWeaponLargeSpaces: 1
});

export const RING_MOUNT_SPEC = Object.freeze({
  kind: "ringMount",
  cost: 1000,
  weight: 200,
  spaces: 4,
  durability: 1,
  maxPerVehicle: 1,
  maxTurnRotation: 90,
  arc: 360
});

// Space consumed by a hand weapon mounted on a low-tech mount (Dueltrack p. 14).
export function mountedHandWeaponSpaces(mountKind, ge) {
  choice(mountKind, ["articulatedMount", "ringMount"], "mount type");
  finite(ge, "Weapon grenade equivalents", {min: 0});
  if (mountKind === "ringMount") return 0;
  return ge <= ARTICULATED_MOUNT_SPEC.handWeaponFreeGE ? 0 : ARTICULATED_MOUNT_SPEC.handWeaponLargeSpaces;
}

// Firing modifier for an articulated mount (Dueltrack p. 14):
// a gunner has no accuracy penalty (even with a hand weapon); a driver takes -2.
export function articulatedMountModifier(role) {
  if (role === "gunner") return ARTICULATED_MOUNT_SPEC.gunnerModifier;
  if (role === "driver") return ARTICULATED_MOUNT_SPEC.driverModifier;
  throw new Error("Only a gunner or the driver may fire a weapon on an articulated mount.");
}

// Shortest 90-degree step count between two ring-mount facings (0, 1, or 2).
export function ringMountStepDistance(fromFacing, toFacing) {
  const from = RING_MOUNT_FACINGS.indexOf(choice(fromFacing, RING_MOUNT_FACINGS, "current ring-mount facing"));
  const to = RING_MOUNT_FACINGS.indexOf(choice(toFacing, RING_MOUNT_FACINGS, "target ring-mount facing"));
  const diff = Math.abs(from - to);
  return Math.min(diff, 4 - diff);
}

// Dueltrack p. 14: a ring mount swings up to 90 degrees per turn (one facing step).
export function ringMountCanRotate(fromFacing, toFacing, {rotatedThisTurn = false} = {}) {
  const steps = ringMountStepDistance(fromFacing, toFacing);
  if (steps === 0) return true;
  if (rotatedThisTurn) return false;
  return steps <= 1;
}

// Dueltrack p. 14: operating the ring mount precludes firing any second vehicle-mounted gun during the same turn.
export function ringMountBlocksOtherVehicular(firedRingMountThisTurn) {
  return Boolean(firedRingMountThisTurn);
}

// Construction checks for articulated and ring mounts (Dueltrack p. 14).
export function validateLowTechMounts({body = "midsize", armor = {}, metal = {}, items = []} = {}) {
  const errors = [];
  const active = items.filter(item => (item.system ?? item)?.location !== "cargo");
  const articulated = active.filter(item => (item.system ?? item)?.kind === "articulatedMount");
  const rings = active.filter(item => (item.system ?? item)?.kind === "ringMount");
  if (isCycleBody(body)) {
    if (articulated.length) errors.push("Cycles cannot fit an articulated mount.");
    if (rings.length) errors.push("Cycles cannot fit a ring mount.");
  }
  if (rings.length > RING_MOUNT_SPEC.maxPerVehicle) {
    errors.push("A vehicle may fit at most one ring mount.");
  }
  if (rings.length > 0) {
    for (const topFace of ["top", "topBack", "cabTop", "bedTop"]) {
      const topPlastic = Number(typeof armor?.[topFace] === "number" ? armor[topFace] : (armor?.[topFace]?.max ?? armor?.[topFace]?.value ?? 0)) || 0;
      const topMetal = Number(typeof metal?.[topFace] === "number" ? metal[topFace] : (armor?.[topFace]?.metalMax ?? armor?.[topFace]?.metal ?? 0)) || 0;
      if (topPlastic > 0 || topMetal > 0) {
        errors.push("A vehicle with a ring mount may not carry top armor.");
        break;
      }
    }
  }
  return errors;
}

// Dueltrack pp. 14-15 weapon rarity categories and cost multipliers (weapon and ammo).
const COMMON_WEAPONS = new Set(["oil", "spikes"]);
const RARE_WEAPONS = new Set(["mg", "gun", "flamethrower", "flame", "smoke", "heavyRocket", "rocket", "tripodMg"]);
const VERY_RARE_WEAPONS = new Set([
  "vulcan", "rotary", "rocketLauncher", "launcher", "recoilless", "atg", "antiArmor",
  "mine", "burningOil", "tripodRr", "law", "vlaw"
]);

export function lowTechWeaponAvailability(key) {
  const name = String(key ?? "");
  if (COMMON_WEAPONS.has(name)) return {available: true, rarity: "common", costMultiplier: 1};
  if (RARE_WEAPONS.has(name)) return {available: true, rarity: "rare", costMultiplier: 2};
  if (VERY_RARE_WEAPONS.has(name)) return {available: true, rarity: "veryRare", costMultiplier: 4};
  return {available: false, rarity: "unavailable", costMultiplier: null};
}

// Identifies the low-tech rarity key for a weapon item strictly from immutable
// mechanical attributes (never from its editable display name).
export function lowTechWeaponKey(item) {
  const data = item?.system ?? item ?? {};
  const kind = String(data.kind ?? "");
  if (kind === "oil" || kind === "spikes" || kind === "smoke" || kind === "mine" || kind === "burningOil") return kind;
  if (kind === "flame") return data.damage === "1d6" && (data.spaces ?? 2) === 2 ? "flamethrower" : "";
  if (data.personal) {
    if (data.profile) return String(data.profile);
    if (data.tripod && data.damage === "1d6") return "tripodMg";
    if (data.tripod && data.damage === "2d6") return "tripodRr";
    if (data.disposable && data.burst && data.damage === "2d6") return "law";
    if (data.disposable && data.burst && data.damage === "1d6") return "vlaw";
    return "";
  }
  if (kind !== "projectile") return kind;
  if (data.disposable && data.repairClass === "rocket" && data.damage === "3d6" && data.spaces === 1) return "heavyRocket";
  if (!data.disposable && data.repairClass === "rocket" && data.damage === "2d6" && data.spaces === 2) return "rocketLauncher";
  if (!data.disposable && data.areaEffect && data.damage === "1d6" && data.spaces === 1 && data.toHit === 7) return "mg";
  if (!data.disposable && data.areaEffect && data.damage === "2d6" && data.spaces === 2 && data.toHit === 6) return "vulcan";
  if (!data.disposable && data.burst && !data.explosive && data.damage === "2d6" && data.spaces === 2 && data.toHit === 7) return "recoilless";
  if (!data.disposable && data.burst && data.explosive && data.damage === "3d6" && data.spaces === 3 && data.toHit === 8) return "atg";
  return "";
}

// Price multiplier for a weapon or its replacement ammunition under low-tech rules.
export function lowTechWeaponCostMultiplier(item, {lowTech = false} = {}) {
  if (!lowTech) return 1;
  const avail = lowTechWeaponAvailability(lowTechWeaponKey(item));
  return avail.available ? avail.costMultiplier : 1;
}

// Returns the installed articulated or ring mount that carries `weaponId`, or null.
export function mountedOnLowTechMount(items = [], weaponId) {
  if (!weaponId) return null;
  for (const item of items) {
    const data = item?.system ?? item;
    if (data?.location === "cargo") continue;
    if ((data?.kind === "articulatedMount" || data?.kind === "ringMount") && Array.isArray(data.linkMembers) && data.linkMembers.includes(weaponId)) {
      return {mount: item, kind: data.kind};
    }
  }
  return null;
}

// Dueltrack p. 17: additional metal armor in a low-tech campaign costs 5x and
// weighs 10x regular plastic armor (double standard metal armor rates).
export function lowTechAdditionalMetalUnit(plasticUnit) {
  finite(plasticUnit?.cost, "Plastic armor cost", {min: 0});
  finite(plasticUnit?.weight, "Plastic armor weight", {min: 0});
  return {cost: Math.round(plasticUnit.cost * 5 * 100) / 100, weight: Math.round(plasticUnit.weight * 10 * 1000) / 1000};
}

// Dueltrack p. 17: standard 20th-century bodywork skin counts as 2 metal armor
// points against ordinary hand weapons, or 1 metal armor point against vehicular
// weapons and hand weapons that deal full or half damage to vehicles.
export function lowTechBodySkin({handWeapon = false, antiVehicle = false} = {}) {
  return handWeapon && !antiVehicle ? 2 : 1;
}

// Dueltrack p. 17: targeting people inside a low-tech car is -5 (instead of -3).
export const LOW_TECH_OCCUPANT_TO_HIT = -5;

// Dueltrack p. 17: when gunfire breaches armor and enters a low-tech vehicle's
// interior, roll 1d6; on 1 or 2 the damage passes straight through hitting nothing.
export function lowTechPassThrough(roll) {
  const result = die(roll);
  return {die: result, passedThrough: result <= 2};
}

// Dueltrack p. 17: when a burst-effect weapon enters a low-tech vehicle and any
// damage reaches the crew compartment, all remaining crew members also take full
// burst-effect damage.
export function lowTechInteriorBurstCrew({burst = false, crewIds = [], struckCrewIds = [], reachedCrewCompartment = false} = {}) {
  if (!burst || !reachedCrewCompartment) return [];
  const struck = new Set(struckCrewIds);
  return crewIds.filter(id => id && !struck.has(id));
}

// Dueltrack pp. 14-15: low-tech campaign construction validation.
const DISALLOWED_LOW_TECH_KINDS = new Set([
  "turret", "fakeTurret", "extinguisher", "ramplate", "decoyRamplate",
  "wheelHub", "aimComputer", "singleComputer", "vehicleComputer", "smartLink",
  "neuralAim", "laserWeb", "radar", "longRadar", "radarDetector", "irSight",
  "computerGunner", "autopilot", "navigationUnit", "brakeControl", "activeSuspension"
]);

export function lowTechVehicleErrors(design = {}, items = []) {
  const errors = [];
  const body = String(design.body ?? "midsize");
  if (isTrikeBody(body)) errors.push("Trikes are not available in a low-tech campaign.");
  if (isHelicopterBody(body)) errors.push("Helicopters are not available in a low-tech campaign.");
  if (design.chassis && design.chassis !== "standard") errors.push("Chassis upgrades are not available in a low-tech campaign.");
  if (design.suspension && design.suspension !== "light" && design.suspension !== "standard") {
    errors.push("Suspension upgrades are not available in a low-tech campaign.");
  }
  if (design.tire && design.tire !== "standard") errors.push("Only standard tires are available in a low-tech campaign.");
  if (design.plant) {
    if (!isGasEngine(design.plant)) {
      errors.push("Low-tech campaign vehicles use gasoline engines (up to 350 cid).");
    } else if (isCarEngine(design.plant) && gasEngineSize(design.plant) > 350) {
      errors.push("Low-tech campaign gasoline engines may not exceed 350 cid.");
    }
  }
  const active = items.filter(item => (item.system ?? item)?.location !== "cargo");
  for (const item of active) {
    const data = item.system ?? item;
    const tankType = data.gas?.tank ?? data.tankType;
    if (data.kind === "fuelTank" && tankType && tankType !== "light" && tankType !== "economy") {
      errors.push("Low-tech campaign vehicles use only the Economy gas tank.");
    }
    if (item.type !== "weapon" && DISALLOWED_LOW_TECH_KINDS.has(data.kind)) {
      errors.push(`${item.name ?? data.kind} is not available in a low-tech campaign.`);
    }
  }
  return errors;
}

// Low-tech base handling class (Dueltrack p. 14): HC 1 for cars/trucks, HC 0 for vans.
export const lowTechBaseHandlingClass = body => body === "van" ? 0 : 1;
// Low-tech gunner space (Dueltrack p. 14): gunners take 1 space; drivers still take 2.
export const LOW_TECH_GUNNER_SPACES = 1;
