// SPDX-License-Identifier: GPL-3.0-only
import {PRESETS} from "../data/equipment.mjs";
import {characterSkill} from "./characters.mjs";
import {choice,finite} from "./validation.mjs";
import {climbHeight} from "./climbing.mjs";
import {shotPower} from "./twin-laser.mjs";
import {weaponType} from "./equipment.mjs";
import {grenadeRoundsCost,grenadeRoundsWeight} from "./grenade-launcher.mjs";
import {isAvCrossbow,avCrossbowCarryBulk} from "./dueltrack-weapons.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {
  DELUXE_TRIPOD_COVER_MAX,
  DELUXE_TRIPOD_DP,
  DELUXE_TRIPOD_RELOAD_PHASES,
  DELUXE_TRIPOD_SPECS,
  deluxeTripodCover
} from "./deluxe/combat.mjs";

const DELUXE_TRIPOD_PRESET_CODES = Object.freeze({ recoilless: "TRR", gun: "TMG" });
export const CLASSIC_TRIPOD_RELOAD_PHASES = 10;

export function tripodReloadPhases({ruleset = CLASSIC_RULESET} = {}) {
  return isDeluxeRuleset(ruleset) ? DELUXE_TRIPOD_RELOAD_PHASES : CLASSIC_TRIPOD_RELOAD_PHASES;
}

export const TRIPOD_MAX_SPACES = 2;
export const TRIPOD_CARRY_GE = 5;
export const TRIPOD_CARGO_SPACES = 2;
export const TRIPOD_EXTRA_MAGAZINE_GE = 2;
export const TRIPOD_BATTERY_GE = 3;
export const TRIPOD_GUNSHIELD_GE = 1;
export const TRIPOD_GUNSHIELD_COST_PER_POINT = 10;
export const TRIPOD_GUNSHIELD_WEIGHT_PER_POINT = 4;
export const TRIPOD_GUNSHIELD_MAX_WEIGHT = 40;
export const TRIPOD_GUNSHIELD_MAX_POINTS = TRIPOD_GUNSHIELD_MAX_WEIGHT / TRIPOD_GUNSHIELD_WEIGHT_PER_POINT;
// 2038 Catalog Update (1988), p. 37: Tripod Wire-Guided Missile ($500, 5 GE, 3d6, to-hit 7, 1 shot, $2,000 CPS, 3 GE reloads).
export const TWGM_SOURCE = Object.freeze({publication: "catalog-2038-1988", page: 37});
export const TWGM_PROFILE = "tripodWireMissile";
export const TWGM_RELOAD_PROFILE = "tripodWireMissileReload";
export const TWGM_COST = 500;
export const TWGM_GE = 5;
export const TWGM_TO_HIT = 7;
export const TWGM_DAMAGE = "3d6";
export const TWGM_CPS = 2000;
export const TWGM_RELOAD_GE = 3;

const EXCLUDED_KINDS = ["mine", "improvedMine", "spikes", "oil", "burningOil", "smoke", "paint", "ice", "flameCloud"];

export const tripodItem = item => Boolean(item?.system?.personal && item.system.kind === "tripodWeapon");
export const tripodMagazineItem = item => Boolean(item?.system?.personal && item.system.kind === "tripodMagazine");
export const tripodWireMissileItem = item => tripodItem(item) && item.system.personalProfile === TWGM_PROFILE;
export const tripodWireMissileReloadItem = item => tripodMagazineItem(item) && [TWGM_PROFILE, TWGM_RELOAD_PROFILE].includes(item.system.personalProfile);
export const tripodMagazineMatches = (weaponProfile, magazineProfile) => magazineProfile === weaponProfile || (weaponProfile === TWGM_PROFILE && magazineProfile === TWGM_RELOAD_PROFILE);
// A grenade launcher on a tripod, and its magazine: each keeps its own grenades in firing order, bought by type.
export const tripodLauncherItem = item => tripodItem(item) && item.system.personalProfile === "grenadeLauncher";
export const tripodLauncherMagazineItem = item => tripodMagazineItem(item) && item.system.personalProfile === "grenadeLauncher";
export const TRIPOD_LAUNCHER_FIRE = "Use Fire grenade launcher for a grenade launcher on a tripod.";
// What a launcher's magazine is worth and weighs with these grenades in it: the $50, 15 lb magazine and each grenade.
export const tripodLauncherMagazineLoad = rounds => ({cost: 50 + grenadeRoundsCost(rounds), weight: 15 + grenadeRoundsWeight(rounds)});
// A battery can also be worn as a backpack (2035 Catalog p. 33); its bulk is the same 3 GE.
export const TRIPOD_BATTERY_MODES = Object.freeze(["carried", "laidDown", "worn"]);
// The positions the changeTripod command can give this piece of gear.
export const tripodModes = item => item?.system?.personal && item.system.kind === "tripodBattery" ? TRIPOD_BATTERY_MODES : ["carried", "laidDown"];
export const tripodBatteryItem = item => Boolean(item?.system?.personal && item.system.kind === "tripodBattery");

// Gear with a carried and a deployed position, moved by the changeTripod command.
export const tripodGearItem = item => tripodItem(item) || tripodMagazineItem(item) || tripodBatteryItem(item);
// The individual batteries that can power one shot, carried ones first.
export const chargedTripodBatteries = (items, energyCost) => items
  .filter(item => tripodBatteryItem(item) && (item.system.quantity ?? 1) === 1 && item.system.durability.value > 0 && item.system.power.value >= energyCost)
  .sort((a, b) => Number(a.system.wearMode === "laidDown") - Number(b.system.wearMode === "laidDown"));

export function eligibleTripodPresets({ruleset = CLASSIC_RULESET} = {}) {
  if (isDeluxeRuleset(ruleset)) return Object.keys(DELUXE_TRIPOD_PRESET_CODES);
  return Object.entries(PRESETS)
    .filter(([, preset]) => preset.type === "weapon" && !EXCLUDED_KINDS.includes(preset.system.kind) && !preset.system.burstCloud && !preset.system.smokeLine && !preset.system.autoGrenadeLauncher && (preset.system.spaces ?? 0) <= TRIPOD_MAX_SPACES + 1e-9)
    .map(([key]) => key);
}

export function tripodMountSpec(presetKeys, {gunshieldArmor = 0, ruleset = CLASSIC_RULESET} = {}) {
  const keys = Array.isArray(presetKeys) ? presetKeys : [presetKeys];
  if (!keys.length) throw new Error("Choose at least one vehicular weapon for the tripod.");
  const deluxe = isDeluxeRuleset(ruleset);
  if (deluxe && keys.length > 1) throw new Error("Original (Deluxe 1985) tripods mount only a single recoilless rifle (TRR) or machine gun (TMG).");
  const eligible = eligibleTripodPresets({ruleset});
  const presets = keys.map(key => {
    const valid = choice(key, eligible, "tripod weapon preset");
    return PRESETS[valid];
  });
  const weaponSpaces = presets.reduce((sum, preset) => sum + (preset.system.spaces ?? 0), 0);
  if (weaponSpaces > TRIPOD_MAX_SPACES + 1e-9) throw new Error("A tripod mounts at most two spaces of vehicular weapons.");
  if (keys.length > 1 && presets.some(preset => !preset.system.spaces)) throw new Error("A linked tripod needs weapons that take weapon space. A targeting aid cannot fire a shot.");
  const shieldPoints = finite(gunshieldArmor, "Tripod gunshield armor", {min: 0, max: TRIPOD_GUNSHIELD_MAX_POINTS, integer: true});
  if (deluxe && shieldPoints > 0) throw new Error("Original (Deluxe 1985) tripods include built-in 50% cover rather than an added gunshield.");
  const weaponCost = presets.reduce((sum, preset) => sum + (preset.system.cost ?? 0), 0);
  const tripodSurcharge = Math.round(weaponCost * 0.1);
  const linkCost = keys.length > 1 ? 50 : 0;
  const shieldCost = shieldPoints * TRIPOD_GUNSHIELD_COST_PER_POINT;
  const shieldWeight = shieldPoints * TRIPOD_GUNSHIELD_WEIGHT_PER_POINT;
  const ammoCost = presets.reduce((sum, preset) => sum + (preset.system.ammunition?.max ?? 0) * (preset.system.ammoCost ?? 0), 0);
  const ammoWeight = presets.reduce((sum, preset) => sum + (preset.system.ammunition?.max ?? 0) * (preset.system.ammoWeight ?? 0), 0);
  const weaponWeight = presets.reduce((sum, preset) => sum + (preset.system.weight ?? 0), 0);
  const unloadedCost = weaponCost + tripodSurcharge + linkCost + shieldCost;
  const deluxeCode = deluxe ? DELUXE_TRIPOD_PRESET_CODES[keys[0]] : null;
  const deluxeSpec = deluxeCode ? DELUXE_TRIPOD_SPECS[deluxeCode] : null;
  return {
    keys,
    weaponSpaces,
    weaponCost,
    tripodSurcharge,
    linkCost,
    shieldPoints,
    shieldCost,
    shieldWeight,
    ammoCost,
    ammoWeight,
    unloadedCost,
    loadedCost: unloadedCost + ammoCost,
    weight: weaponWeight + shieldWeight + ammoWeight,
    ge: TRIPOD_CARRY_GE + (shieldPoints > 0 ? TRIPOD_GUNSHIELD_GE : 0),
    cargoSpaces: TRIPOD_CARGO_SPACES,
    requiresBattery: presets.some(preset => (preset.system.energyCost ?? 0) > 0),
    ...(deluxeSpec ? {
      deluxeCode,
      dp: DELUXE_TRIPOD_DP,
      coverChance: DELUXE_TRIPOD_COVER_MAX,
      reloadPhases: DELUXE_TRIPOD_RELOAD_PHASES,
      clipCost: deluxeSpec.clipCost
    } : {})
  };
}

export function tripodWeapon(presetKey, {gunshieldArmor = 0, wearMode = "carried", ruleset = CLASSIC_RULESET} = {}) {
  choice(wearMode, ["carried", "laidDown"], "tripod position");
  const deluxe = isDeluxeRuleset(ruleset);
  const spec = tripodMountSpec(presetKey, {gunshieldArmor, ruleset});
  const base = PRESETS[spec.keys[0]];
  const linked = spec.keys.slice(1).map(profile => ({
    profile, rounds: PRESETS[profile].system.ammunition?.value ?? 0, lastFired: "", lastTarget: "", sustained: 0
  }));
  const supplemental = spec.keys.flatMap((key, index) => {
    const flags = PRESETS[key].flags?.["ballistic-asphalt"];
    return [...(index && flags?.source ? [flags.source] : []), ...(flags?.supplementalSources ?? [])];
  });
  // A tripod is a Classic p. 46 mount. One built around a weapon from another
  // publication carries that weapon's label, so the record shows where it is from.
  const baseSource = base.flags?.["ballistic-asphalt"]?.source;
  const source = deluxe
    ? {publication: "deluxe-1985", page: 25}
    : baseSource && baseSource.publication !== "classic-2014" ? structuredClone(baseSource) : {publication: "classic-2014", page: 46};
  const {kind: _baseKind, mount: _baseMount, ...weaponMechanics} = structuredClone(base.system);
  return {
    name: `Tripod ${spec.keys.map(key => PRESETS[key].name.toLowerCase()).join(" + ")}`,
    type: "weapon",
    img: base.img,
    flags: {
      "ballistic-asphalt": {
        source,
        ...(supplemental.length ? {supplementalSources: structuredClone(supplemental)} : {})
      }
    },
    system: {
      ...weaponMechanics,
      personal: true,
      kind: "tripodWeapon",
      personalProfile: spec.keys[0],
      spaces: TRIPOD_CARGO_SPACES,
      cost: spec.unloadedCost,
      weight: spec.weight - spec.ammoWeight,
      ...(deluxe ? {durability: {value: DELUXE_TRIPOD_DP, max: DELUXE_TRIPOD_DP}, reloadPhases: DELUXE_TRIPOD_RELOAD_PHASES} : {}),
      ...(linked.length ? {tripodLinked: linked} : {}),
      ge: wearMode === "laidDown" ? 0 : spec.ge,
      wearMode,
      tripodShield: {value: spec.shieldPoints, max: spec.shieldPoints}
    }
  };
}

// One physical item owns the pose, shield and cargo footprint. Its usual weapon
// fields hold the first gun. Only changing state is saved for the others.
export function tripodMembers(data) {
  const linked = data.tripodLinked ?? [];
  if (!linked.length) return [data];
  tripodMountSpec([data.personalProfile, ...linked.map(entry => entry.profile)]);
  return [data, ...linked.map(({profile, rounds, lastFired, lastTarget, sustained}) => {
    const base = PRESETS[profile].system;
    const max = base.ammunition?.max ?? 0;
    const value = finite(rounds, "Linked weapon rounds", {integer: true, min: 0, max});
    return {...base, kind: "tripodWeapon", personal: true, personalProfile: profile,
      wearMode: data.wearMode, ammunition: {value, max}, lastFired, lastTarget, sustained};
  })];
}

export const tripodPower = members => members.reduce((sum, member) => sum + shotPower(member), 0);
// Construction and purchase assume full loads. The operator carries what remains.
export function tripodAmmoLoad(members, {full = false} = {}) {
  let cost = 0, weight = 0;
  for (const member of members) {
    const count = (full ? member.ammunition?.max : member.ammunition?.value) ?? 0;
    cost += count * (member.ammoCost ?? 0);
    weight += count * (member.ammoWeight ?? 0);
  }
  return {cost, weight};
}
export const tripodAimed = (lead, member) => lead === member ||
  weaponType(PRESETS[lead.personalProfile].system) === weaponType(PRESETS[member.personalProfile].system);

export function tripodMagazine(presetKey, {wearMode = "carried", ruleset = CLASSIC_RULESET} = {}) {
  choice(wearMode, ["carried", "laidDown"], "tripod magazine position");
  const deluxe = isDeluxeRuleset(ruleset);
  if (!deluxe && presetKey === TWGM_PROFILE) return {name: "Tripod wire-guided missile reload", type: "component", img: "systems/ballistic-asphalt/assets/weapon.svg", flags: {"ballistic-asphalt": {source: structuredClone(TWGM_SOURCE)}}, system: {personal: true, kind: "tripodMagazine", personalProfile: TWGM_PROFILE, ge: wearMode === "laidDown" ? 0 : TWGM_RELOAD_GE, wearMode, cost: TWGM_CPS, weight: 100, spaces: 1, ammunition: {value: 1, max: 1}, durability: {value: 1, max: 1}}};
  const valid = choice(presetKey, eligibleTripodPresets({ruleset}), "tripod weapon preset");
  const base = PRESETS[valid];
  if (base.system.disposable) throw new Error("Disposable weapons cannot use extra tripod magazines.");
  if ((base.system.energyCost ?? 0) > 0 || !(base.system.ammunition?.max > 0)) throw new Error("This tripod weapon does not use ammunition magazines.");
  const shots = base.system.ammunition.max;
  // A launcher's magazine is added empty; its grenades are chosen and bought in firing order.
  const launcher = base.system.kind === "grenadeLauncher";
  const deluxeClipCost = deluxe ? DELUXE_TRIPOD_SPECS[DELUXE_TRIPOD_PRESET_CODES[valid]].clipCost : null;
  return {
    name: `Tripod magazine: ${base.name}`,
    type: "component",
    img: base.img,
    flags: {"ballistic-asphalt": {source: deluxe ? {publication: "deluxe-1985", page: 25} : {publication: "classic-2014", page: 47}}},
    system: {
      personal: true,
      kind: "tripodMagazine",
      personalProfile: valid,
      ge: wearMode === "laidDown" ? 0 : TRIPOD_EXTRA_MAGAZINE_GE,
      wearMode,
      ...(launcher ? {...tripodLauncherMagazineLoad([]), grenadeRounds: []} : {cost: deluxeClipCost ?? (50 + shots * (base.system.ammoCost ?? 0)), weight: 15 + shots * (base.system.ammoWeight ?? 0)}),
      spaces: 1,
      ammunition: {value: launcher ? 0 : shots, max: shots},
      durability: {value: 1, max: 1}
    }
  };
}

export function tripodCarryBulk(item) {
  if (tripodItem(item)) {
    const mode = choice(item.system.wearMode ?? "carried", ["carried", "laidDown"], "tripod position");
    if (isAvCrossbow(item)) return avCrossbowCarryBulk({wearMode: mode});
    return mode === "laidDown" ? 0 : TRIPOD_CARRY_GE + ((item.system.tripodShield?.max ?? 0) > 0 ? TRIPOD_GUNSHIELD_GE : 0);
  }
  if (tripodMagazineItem(item)) {
    const mode = choice(item.system.wearMode ?? "carried", ["carried", "laidDown"], "tripod magazine position");
    if (tripodWireMissileReloadItem(item)) return mode === "laidDown" || (item.system.ammunition?.value ?? 0) <= 0 ? 0 : TWGM_RELOAD_GE;
    return mode === "laidDown" ? 0 : TRIPOD_EXTRA_MAGAZINE_GE;
  }
  if (tripodBatteryItem(item)) {
    const mode = choice(item.system.wearMode ?? "carried", TRIPOD_BATTERY_MODES, "tripod battery position");
    return mode === "laidDown" ? 0 : TRIPOD_BATTERY_GE;
  }
  return finite(item.system.ge ?? 0, "Equipment bulk", {min: 0});
}

export function tripodGunnery(system) {
  const level = characterSkill(system, "gunnery");
  return (level < 0 ? -2 : level) - (system.health?.value === 2 ? 2 : 0);
}

export function tripodCoverDP(item, {ruleset = CLASSIC_RULESET} = {}) {
  return isDeluxeRuleset(ruleset) ? (item?.system?.durability?.value ?? 0) : (item?.system?.tripodShield?.value ?? 0);
}

export function tripodShieldInterception({amount, shieldDP, item = null, die = 6, vehicleEffect = "full", ruleset = CLASSIC_RULESET}) {
  finite(amount, "Incoming damage", {min: 0, integer: true});
  const effectiveShieldDP = shieldDP ?? (item ? tripodCoverDP(item, {ruleset}) : 0);
  finite(effectiveShieldDP, "Tripod gunshield armor", {min: 0, integer: true});
  finite(die, "Tripod gunshield interception die", {min: 1, max: 6, integer: true});
  choice(vehicleEffect, ["none", "half", "full"], "vehicle damage effect");
  const covered = isDeluxeRuleset(ruleset) ? deluxeTripodCover(die) : die <= 4;
  if (effectiveShieldDP <= 0 || amount <= 0 || !covered) {
    return {intercepted: false, effective: amount, shieldDamage: 0, remainingShieldDP: effectiveShieldDP, overflow: amount};
  }
  const effective = vehicleEffect === "full" ? amount : vehicleEffect === "half" ? Math.floor(amount / 2) : 0;
  const shieldDamage = Math.min(effective, effectiveShieldDP);
  return {
    intercepted: true,
    effective,
    shieldDamage,
    remainingShieldDP: effectiveShieldDP - shieldDamage,
    overflow: effective - shieldDamage
  };
}

// `state`: the encounter, for a tripod or an operator up a climb. The shield covers only someone at its own height.
export function activeTripodShield(person, pose = null, state = null, {ruleset = CLASSIC_RULESET} = {}) {
  if (!person || person.system?.onFoot === false || !pose?.scene) return null;
  return person.items.find(item => {
    if (!tripodItem(item) || item.system.wearMode !== "laidDown") return false;
    if ((item.system.durability?.value ?? 0) <= 0 || tripodCoverDP(item, {ruleset}) <= 0) return false;
    const where = item.system.storagePose;
    if (!where?.scene || where.scene !== pose.scene) return false;
    if (Math.max(Math.abs(where.x - pose.x), Math.abs(where.y - pose.y)) > 0.25 + 1e-8) return false;
    return climbHeight(where, state) === climbHeight(person.system.pedestrian, state);
  }) ?? null;
}
