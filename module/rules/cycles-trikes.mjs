// SPDX-License-Identifier: GPL-3.0-only
import {installedCover} from "./weapon-covers.mjs";
import {roundsPrice,ROUND_SELECTOR} from "./mixed-loads.mjs";
import {tripodAmmoLoad,tripodMembers} from "./personal-tripods.mjs";
import {metalFactors} from "./metal-finish.mjs";
import {choice, finite, nonnegative} from "./validation.mjs";
import {TURRET_FRAMES,SIDECAR_PLATES,elevationCost,isLaserTurret,outwardArc} from "./sidecar-turrets.mjs";
import {inArc,targetBearing} from "./geometry.mjs";
import {grenadeLauncherFeeds, grenadeRoundsCost, grenadeRoundsWeight, isAutoGrenadeLauncher} from "./grenade-launcher.mjs";
import {restrictedMountRefusal} from "./restricted-mounts.mjs";
import {CLASSIC_RULESET, isDeluxeRuleset} from "./ruleset.mjs";
import {deluxeArmorTypeAllowed, deluxeSidecarArmorErrors} from "./deluxe/construction-light.mjs";

// Classic Car Wars (2014) pp. 26-27, 52-54: cycles, sidecars, and trikes.
export const SIDECAR_FRAMES = {
  lightSidecar: {cost: 300, weight: 200, maxLoad: 400, spaces: 2, armorCost: 5, armorWeight: 5},
  heavySidecar: {cost: 450, weight: 350, maxLoad: 750, spaces: 3, armorCost: 5, armorWeight: 6},
  ...TURRET_FRAMES
};

export const SIDECAR_SUSPENSIONS = {
  light: {costFactor: 0, hc: 0},
  improved: {costFactor: 1, hc: 1},
  heavy: {costFactor: 2, hc: 2},
  offroad: {costFactor: 3, hc: 2}
};

export const DROPPED_WEAPON_KINDS = ["mine", "improvedMine", "heavyMine", "spikes", "oil", "burningOil", "smoke", "paint", "ice", "flameCloud", "chaff", "sand"];

export function isCycleBody(body = "") {
  return String(body).startsWith("cycle");
}

// Classic p. 14: a cycle has no powered reverse, but its rider may push it
// backward at 2.5 mph. The push needs no running engine and is reached from a
// stop like any reverse travel.
export const CYCLE_PUSH_SPEED = 2.5;
export const CYCLE_REVERSE_REFUSAL = "Cycles have no powered reverse; the rider can push a cycle backward only at 2.5 mph.";
export function cyclePushTarget(target, {ruleset = CLASSIC_RULESET} = {}) {
  finite(target, "Speed");
  if (isDeluxeRuleset(ruleset)) {
    if (target < 0) throw new Error("Cycles have no reverse in Original (Deluxe 1985).");
    return target;
  }
  if (target < 0 && target !== -CYCLE_PUSH_SPEED) throw new Error(CYCLE_REVERSE_REFUSAL);
  return target;
}

export function isTrikeBody(body = "") {
  return String(body).startsWith("trike");
}

export function sidecarAllowedForBody(body = "") {
  return body === "cycleMedium" || body === "cycleHeavy";
}

export function sidecarConstruction({
  body = "cycleMedium",
  frame = "lightSidecar",
  side = "right",
  suspension = "light",
  armorType = "plastic",
  armorFactors = [1, 1],
  metalFinish = "plain",
  armor = {},
  metal = {},
  tireCost = 50,
  tireWeight = 15,
  items = [],
  passenger = false,
  ruleset = CLASSIC_RULESET
} = {}) {
  const deluxe = isDeluxeRuleset(ruleset);
  choice(frame, Object.keys(SIDECAR_FRAMES), "sidecar frame");
  choice(side, ["left", "right"], "sidecar side");
  choice(suspension, Object.keys(SIDECAR_SUSPENSIONS), "sidecar suspension");
  const errors = [];
  if (!sidecarAllowedForBody(body)) {
    errors.push("Only medium and heavy cycles can pull a sidecar.");
  }
  if (deluxe) {
    errors.push(...deluxeSidecarArmorErrors(armor));
    if (!deluxeArmorTypeAllowed(armorType)) {
      errors.push(`Sidecar armor type "${armorType}" is not available in Original (Deluxe 1985).`);
    }
  }
  const spec = SIDECAR_FRAMES[frame];
  const susp = SIDECAR_SUSPENSIONS[suspension];
  const [costFactor, weightFactor] = armorFactors;
  const facings = ["front", "rear", "left", "right", "top", "underbody"];
  const armorPoints = facings.reduce((sum, face) => sum + finite(armor[face] ?? 0, "Sidecar armor", {min: 0, integer: true}), 0);
  const metalPoints = facings.reduce((sum, face) => sum + finite(metal[face] ?? 0, "Sidecar metal armor", {min: 0, integer: true}), 0);
  if (deluxe && metalPoints > 0) {
    errors.push("Metal armor is not available in Original (Deluxe 1985).");
  }

  let weight = spec.weight + nonnegative(tireWeight, "Sidecar tire weight") + armorPoints * spec.armorWeight * weightFactor + metalPoints * spec.armorWeight * 5 + (passenger ? 150 : 0);
  let cost = elevationCost(spec) + spec.cost * (1 + susp.costFactor) + nonnegative(tireCost, "Sidecar tire cost") + armorPoints * spec.armorCost * costFactor + metalPoints * spec.armorCost * metalFactors(metalFinish)[0];
  // Classic p. 51: a passenger takes one space, and someone with weapon controls two. A sidecar's rider can fire the
  // weapons mounted on it, so the controls are counted when it has any.
  let turretSpaces=0;
  if(spec.capacity) {
    if(passenger)errors.push("A turret sidecar has no passenger seat.");
    if(SIDECAR_PLATES.some(face=>!(armor[face]||metal[face])))errors.push("Armor each sidecar facing except the top with at least one point.");
  }
  const armed = items.some(item => item.type === "weapon" && (item.system ?? item).location !== "cargo");
  let usedSpaces = passenger ? (armed ? 2 : 1) : 0;

  for (const item of items) {
    const data = item.system ?? item;
    const count = finite(data.quantity ?? 1, "Quantity", {min: 1, integer: true});
    const ammo = finite(data.ammunition?.max ?? 0, "Loaded ammunition", {min: 0, integer: true});
    const magazines = data.magazines ?? [];
    const launcher = data.kind === "grenadeLauncher", autoLauncher = isAutoGrenadeLauncher(data);
    let launcherFeeds = null;
    if (launcher) {
      try { launcherFeeds = grenadeLauncherFeeds(data); } catch (error) { errors.push(error.message); }
    }
    for (const magazine of magazines) {
      const rounds = finite(magazine.ammunition.max, "Extra magazine capacity", {min: 0, integer: true});
      if (launcher) {
        const feedRounds = launcherFeeds?.find(feed => feed.id === magazine.id)?.rounds ?? [];
        weight += (15 + grenadeRoundsWeight(feedRounds, rounds, {auto: autoLauncher})) * count;
        cost += (50 + grenadeRoundsCost(feedRounds, rounds, {auto: autoLauncher})) * count;
      } else {
        nonnegative(data.ammoWeight ?? 0, "Ammunition weight"); nonnegative(data.ammoCost ?? 0, "Ammunition cost");
        const load = roundsPrice(data, magazine.rounds, rounds), selector = magazine.roundSelector ? ROUND_SELECTOR : {cost: 0, weight: 0};
        weight += (15 + load.weight + selector.weight) * count;
        cost += (50 + load.cost + selector.cost) * count;
      }
      usedSpaces += count;
    }
    if (data.magazineSwitch) cost += 250 * count;
    const primaryRounds = launcher ? (launcherFeeds?.find(feed => feed.id === "")?.rounds ?? []) : null;
    nonnegative(data.ammoWeight ?? 0, "Ammunition weight"); nonnegative(data.ammoCost ?? 0, "Ammunition cost");
    const primaryLoad = launcher ? null : data.tripodLinked?.length ? tripodAmmoLoad(tripodMembers(data), {full: true}) : roundsPrice(data, data.rounds, ammo);
    const primarySelector = data.roundSelector && !launcher ? ROUND_SELECTOR : {cost: 0, weight: 0};
    const primaryAmmoWeight = (launcher ? grenadeRoundsWeight(primaryRounds, ammo, {auto: autoLauncher}) : primaryLoad.weight) + primarySelector.weight;
    const primaryAmmoCost = (launcher ? grenadeRoundsCost(primaryRounds, ammo, {auto: autoLauncher}) : primaryLoad.cost) + primarySelector.cost;
    weight += (nonnegative(data.weight ?? 0, "Sidecar item weight") + primaryAmmoWeight) * count;
    cost += (nonnegative(data.cost ?? 0, "Sidecar item cost") + primaryAmmoCost) * count;
    const cover=item.type==="weapon"?installedCover(data):{cost:0,weight:0,space:0};
    weight+=cover.weight*count;
    cost+=cover.cost*count;
    const space=(nonnegative(data.spaces ?? 0, "Sidecar item space")+cover.space)*count;
    if (item.type === "weapon" && data.location !== "cargo") {
      const mountRefusal = restrictedMountRefusal(data, "cycleHeavy");
      if (mountRefusal) errors.push(mountRefusal);
    }
    // A targeting laser on its own small turret (Compendium 1990 p. 85); laserTurretErrors checks what it holds.
    if(!spec.capacity&&data.targetingLaser===true&&data.location!=="cargo"&&data.mount==="turret"&&items.some(other=>isLaserTurret(other)&&(other.system??other).location!=="cargo"))continue;
    if(spec.capacity&&item.type==="weapon"&&data.location!=="cargo"&&data.mount==="turret") {
      turretSpaces+=space;
      continue;
    }
    usedSpaces+=space;
    if (item.type === "weapon" && data.location !== "cargo") {
      if (!["front", "rear", side].includes(data.mount ?? "front")) {
        errors.push(`Sidecar weapons can only mount on front, rear, or ${side}.`);
      }
    }
  }

  if(spec.capacity) {
    if(turretSpaces>spec.capacity)errors.push("Sidecar turret capacity exceeded.");
    if(usedSpaces>1)errors.push("A turret sidecar has only one body space.");
    usedSpaces+=turretSpaces;
  }
  if (weight > spec.maxLoad) errors.push("Sidecar maximum load exceeded.");
  if (usedSpaces > spec.spaces) errors.push("Sidecar interior space exceeded.");

  return {
    frame,
    side,
    suspension,
    armorType,
    weight: Math.round(weight),
    cost: Math.round(cost),
    maxLoad: spec.maxLoad,
    spaces: spec.spaces,
    usedSpaces,
    handlingClass: susp.hc,
    errors,
    valid: errors.length === 0
  };
}

export function cycleSidecarLinkAllowed(weapons = []) {
  const hasCycle = weapons.some(w => !(w.system ?? w).onSidecar);
  const hasSidecar = weapons.some(w => Boolean((w.system ?? w).onSidecar));
  if (!hasCycle || !hasSidecar) return true;
  return weapons.every(w => DROPPED_WEAPON_KINDS.includes((w.system ?? w).kind));
}

export function sidecarArc(source, target, mount, sidecarSide = "right") {
  choice(sidecarSide, ["left", "right"], "sidecar side");
  if(mount==="turret")return outwardArc(sidecarSide,targetBearing(source,target));
  if (!["front", "rear", sidecarSide].includes(mount)) return false;
  return inArc(source, target, mount);
}

// Classic p. 26: trike top can be fired at from front or either side, never from behind.
export function trikeTopTargetable({firerArc = "front"} = {}) {
  choice(firerArc, ["front", "rear", "left", "right"], "attacker arc");
  return firerArc !== "rear";
}

// Classic p. 26: regular trike front hits or reversed trike rear hits roll 2d6; 11-12 strikes the exposed single wheel.
export function trikeExposedWheelHit({reversed = false, side = "front", roll = 7} = {}) {
  finite(roll, "Trike hit location roll", {min: 2, max: 12, integer: true});
  const wheelSide = reversed ? "rear" : "front";
  if (side !== wheelSide) return {wheelHit: false, tireCorner: null};
  return {wheelHit: roll >= 11, tireCorner: roll >= 11 ? wheelSide : null};
}

// Classic p. 26: cycle front/rear and side hit location tables.
export function cycleFrontRearLocation(roll, side = "front") {
  finite(roll, "Cycle front/rear roll", {min: 2, max: 12, integer: true});
  choice(side, ["front", "rear"], "cycle end facing");
  if (roll >= 11) return {kind: "tire", tireCorner: side};
  return {kind: "armor", side};
}

export function cycleSideLocation(roll, {weaponCount = 0, weaponPick = 0, tirePick = 0} = {}) {
  finite(roll, "Cycle side roll", {min: 2, max: 12, integer: true});
  finite(weaponCount, "Cycle weapon count", {min: 0, integer: true});
  if (roll <= 5) return {kind: "driver"};
  if (roll <= 7) return {kind: "plant"};
  if (roll <= 10) {
    if (weaponCount === 0) return {kind: "reroll"};
    return {kind: "weapon", weaponIndex: Math.abs(Math.trunc(weaponPick)) % weaponCount};
  }
  return {kind: "tire", tireIndex: Math.abs(Math.trunc(tirePick)) % 2};
}

// Classic p. 26: sidecar visibility, whole-cycle split, and pass-through based on firing arcs.
function bearingArc(firerBearing) {
  const normalized = ((finite(firerBearing, "Firer bearing") % 360) + 360) % 360;
  return normalized < 45 || normalized > 315 ? "front" : normalized < 135 ? "right" : normalized < 225 ? "rear" : "left";
}

export function sidecarVisible(sidecarSide, firerBearing) {
  choice(sidecarSide, ["left", "right"], "sidecar side");
  const opposite = sidecarSide === "right" ? "left" : "right";
  return bearingArc(firerBearing) !== opposite;
}

export function onSidecarSideStrictly(sidecarSide, firerBearing) {
  choice(sidecarSide, ["left", "right"], "sidecar side");
  return bearingArc(firerBearing) === sidecarSide;
}

export function wholeCycleSidecarSplit(die) {
  finite(die, "Sidecar split die", {min: 1, max: 6, integer: true});
  return die >= 5 ? "sidecar" : "cycle";
}

export function sidecarPassThrough(die, sidecarSpaces = 2) {
  finite(die, "Sidecar pass-through die", {min: 1, max: 6, integer: true});
  finite(sidecarSpaces, "Sidecar spaces", {min: 1, max: 6, integer: true});
  return die <= sidecarSpaces;
}

// Classic p. 53: cycle blades (+2 pedestrian ram damage; 50% adjacent pass for 1 per 20 mph + D2 hazard).
// Deluxe 1985: adjacent pass damage is 1 at <= 20 mph, else Math.ceil(speed / 10) - 1.
export function cycleBladeOutcome({speed = 0, die = 6, ram = false, ruleset = CLASSIC_RULESET} = {}) {
  nonnegative(speed, "Cycle speed");
  if (ram) return {hit: true, bonusDamage: 2, hazard: 0};
  finite(die, "Cycle blade die", {min: 1, max: 6, integer: true});
  const hit = die <= 3;
  const damage = !hit ? 0 : isDeluxeRuleset(ruleset) ? (speed <= 20 ? 1 : Math.ceil(speed / 10) - 1) : Math.floor(speed / 20);
  return {hit, damage, hazard: hit ? 2 : 0};
}

// Classic p. 53: detached sidecar turn deceleration (5 mph per turn).
export function detachedSidecarStep(speed) {
  nonnegative(speed, "Detached sidecar speed");
  const nextSpeed = Math.max(0, speed - 5);
  return {nextSpeed, crashCheckRequired: speed > 0, stopped: nextSpeed === 0};
}
