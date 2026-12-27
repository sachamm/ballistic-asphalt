// SPDX-License-Identifier: GPL-3.0-only
import {counterCorners, inArc, rayIntersection} from "./geometry.mjs";
import {FOIL_TARGETS} from "./oversized-foils.mjs";
import { finite, nonnegative, choice } from "./validation.mjs";
import { protectedInterior } from "./equipment.mjs";
import { CLASSIC_RULESET, isDeluxeRuleset } from "./ruleset.mjs";
import {
  DELUXE_ARMOR_TYPES,
  DELUXE_TARGET_MODIFIERS,
  deluxeCumulativeFireCheck,
  deluxeEffectiveTargetSpeed,
  deluxeFireTakes,
  deluxeFlatFireCheck,
  deluxeReflectiveDamage,
  deluxeTargetSpeedPenalty,
  isDeluxeExplosiveWeapon,
  isReflectiveArmor
} from "./deluxe/combat.mjs";

export const CLASSIC_EXPLOSIVE_WEAPONS = Object.freeze([
  "FT", "HDFT", "FOJ", "HDFOJ", "HR", "MR", "LR", "MNR", "MFR", "RL", "MML", "RGM", "WGM", "AT"
]);

export function isExplosiveWeapon(code, { ruleset = CLASSIC_RULESET } = {}) {
  return isDeluxeRuleset(ruleset) ? isDeluxeExplosiveWeapon(code) : CLASSIC_EXPLOSIVE_WEAPONS.includes(code);
}

// The half-inch steps of a line inside smoke, paint or burning oil, each worth -1 to hit (and one point per die off
// an infrared beam). A length a hair over a whole step, from floating-point noise (1.0000000000000002 in, Issue
// #231), counts as that step: lengths within 1e-9 in of a boundary are snapped to it before rounding up.
export function cloudSteps(distance = 0) {
  nonnegative(distance, "Cloud distance");
  return Math.ceil(Math.max(0, distance - 1e-9) / 0.5);
}

// `bonusLoss`: further points an infrared beam loses for each step (the twin laser, Compendium 1990 p. 78).
// `hotSmokeDistance`: distance inside hot smoke (Catalog from Hell pp. 19, 38), which blocks infrared beams too.
export function beamThroughCloud({distance = 0, infrared = false, hotSmokeDistance = 0, damage = 0, dice = 0, bonusLoss = 0}) {
  nonnegative(distance, "Cloud distance");
  nonnegative(hotSmokeDistance, "Hot smoke distance");
  finite(damage, "Beam damage", {min: 0, integer: true});
  finite(dice, "Damage dice", {min: 0, integer: true});
  const segments = cloudSteps(distance);
  finite(bonusLoss, "Bonus loss", {min: 0, integer: true});
  const blocked = (!infrared && distance > 1e-9) || (infrared && hotSmokeDistance > 1e-9);
  const reduction = blocked ? damage : infrared ? segments * (dice + bonusLoss) : 0;
  return {blocked, reduction, damage: Math.max(0, damage - reduction)};
}

export function rocketPodSize(durability, rockets = 6) {
  finite(durability, "Pod durability", {min: 0, max: 3, integer: true});
  finite(rockets, "Live rockets", {min: 0, max: 6, integer: true});
  return Math.min(rockets, durability * 2);
}

// Vehicles are "moving toward each other" when their headings differ by more
// than 90°, measured the short way round (0° and 350° differ by 10°, not 350°).
export function headingsApproaching(first, second) {
  finite(first, "Heading"); finite(second, "Heading");
  const difference = (((first - second) % 360) + 360) % 360;
  return Math.min(difference, 360 - difference) > 90;
}

export function effectiveTargetSpeed({ firerSpeed, targetSpeed, firerInTargetArc = "side", targetInFirerArc = "side", approaching = false, ruleset = CLASSIC_RULESET }) {
  nonnegative(firerSpeed, "Firer speed"); nonnegative(targetSpeed, "Target speed");
  for (const arc of [firerInTargetArc, targetInFirerArc]) choice(arc, ["front", "rear", "side"], "relative arc");
  if (isDeluxeRuleset(ruleset)) return deluxeEffectiveTargetSpeed(targetSpeed);
  if (firerInTargetArc === "side") return targetInFirerArc === "side" && !approaching ? Math.max(0, targetSpeed - firerSpeed) : targetSpeed;
  const following = (firerInTargetArc === "front" && targetInFirerArc === "rear") || (firerInTargetArc === "rear" && targetInFirerArc === "front");
  return Math.max(0, targetSpeed - (following ? firerSpeed : 0)) / 2;
}

// Classic p. 27. A rectangle can cross an entire arc without a corner in it.
// In that case the ray through the middle of the arc crosses it too. A counter
// touching the dividing line can use either adjacent entry.
function movementArcs(observer, counter) {
  const {pose, length, width} = counter;
  const corners = counterCorners(pose, length, width);
  const reaches = (arc, angle) => corners.some(point => inArc(observer, point, arc))
    || Number.isFinite(rayIntersection({...observer, rotation: observer.rotation + angle}, corners));
  const arcs = [];
  if (reaches("front", 0)) arcs.push("front");
  if (reaches("rear", 180)) arcs.push("rear");
  if (reaches("left", -90) || reaches("right", 90)) arcs.push("side");
  return arcs;
}

// Higher effective speeds never improve accuracy. Keep the largest across
// both sets of arcs, independently of the aim point or armor facing chosen.
export function counterTargetSpeed(firer, target, firerSpeed, targetSpeed, { ruleset = CLASSIC_RULESET } = {}) {
  if (targetSpeed === 0) return 0;
  if (isDeluxeRuleset(ruleset)) return deluxeEffectiveTargetSpeed(targetSpeed);
  const approaching = headingsApproaching(firer.pose.rotation, target.pose.rotation);
  const rows = movementArcs(target.pose, firer), columns = movementArcs(firer.pose, target);
  let speed = 0;
  for (const firerInTargetArc of rows) for (const targetInFirerArc of columns) {
    speed = Math.max(speed, effectiveTargetSpeed({firerSpeed, targetSpeed, firerInTargetArc, targetInFirerArc, approaching}));
  }
  return speed;
}

// The most a weapon gains from sustained fire: +2 (Classic), or +3 with tracer rounds (Compendium 1990, p. 81).
export const sustainedLimit = data => data?.tracer ? 3 : 2;
// The bonus the next consecutive turn's shot at the same target earns: +1 on the second turn and +2 from the third
// (Classic). With tracer rounds the third turn's bonus is +3.
export const nextSustained = (current, data) => current + 1 >= 2 ? sustainedLimit(data) : 1;

const CLASSIC_TARGET_LOCATION_MODIFIERS = Object.freeze({
  body: 0, tire: -3, turret: -2, ground: 4, pedestrian: -3, searchlight: -3, pod: -2,
  chute: -2, rack: -4, carrier: 0, station: -2, solarPanel: -2, pintle: -2, sunroof: -5,
  convertible: -5, rider: -3, bedBox: 0, fifthWheel: -6, landingLegs: -5, emergencyPlate: -5
});
const CLASSIC_TARGET_CHOICES = Object.freeze(["body", "tire", "turret", "ground", "pedestrian", "searchlight", "pod", ...FOIL_TARGETS, "chute", "rack", "carrier", "station", "solarPanel", "pintle", "sunroof", "convertible", "rider", "bedBox", "fifthWheel", "landingLegs", "emergencyPlate"]);
// Exclude "sidecar" here so sidecar shots use target: "body" + targetSizeModifier({ targetType: "sidecar" }) without double-counting.
const DELUXE_TARGET_CHOICES = Object.freeze([...new Set([...CLASSIC_TARGET_CHOICES, ...Object.keys(DELUXE_TARGET_MODIFIERS).filter(key => key !== "sidecar")])]);

export function attackModifiers({ range, firerSpeed = 0, targetSpeed = 0, effectiveSpeed = targetSpeed, skill = 0, computer = 0, maneuver = 0, hazard = 0, sustained = 0, sustainedMax = 2, target = "body", size = 0, visibility = 0, other = 0, ruleset = CLASSIC_RULESET }) {
  [range, firerSpeed, targetSpeed, effectiveSpeed, maneuver, hazard].forEach(value => nonnegative(value, "Attack input"));
  [skill, computer, sustained, size, visibility, other].forEach(value => finite(value, "Modifier"));
  finite(sustainedMax, "Sustained fire limit", { min: 2, max: 3, integer: true });
  const deluxe = isDeluxeRuleset(ruleset);
  choice(target, deluxe ? DELUXE_TARGET_CHOICES : CLASSIC_TARGET_CHOICES, "target location");
  if (deluxe) {
    const rangeSteps = Math.floor(range / 4);
    const location = Object.hasOwn(DELUXE_TARGET_MODIFIERS, target)
      ? DELUXE_TARGET_MODIFIERS[target]
      : FOIL_TARGETS.includes(target) ? -2 : CLASSIC_TARGET_LOCATION_MODIFIERS[target];
    return {
      range: range < 1 ? 4 : rangeSteps === 0 ? 0 : -rangeSteps,
      stationaryFirer: firerSpeed === 0 ? 1 : 0,
      stationaryTarget: targetSpeed === 0 ? 1 : 0,
      speed: deluxeTargetSpeedPenalty(targetSpeed),
      skill, computer, maneuver: 0, hazard: 0,
      sustained: Math.min(sustainedMax, Math.max(0, sustained)),
      location, size, visibility, other
    };
  }
  return {
    range: range < 1 ? 4 : -Math.floor(range / 4),
    stationaryFirer: firerSpeed === 0 ? 1 : 0,
    stationaryTarget: targetSpeed === 0 ? 1 : 0,
    speed: effectiveSpeed < 30 ? 0 : -Math.min(6, Math.floor((effectiveSpeed - 20) / 10)),
    skill, computer, maneuver: -maneuver, ...(hazard ? { hazard: -hazard } : {}), sustained: Math.min(sustainedMax, Math.max(0, sustained)),
    location: FOIL_TARGETS.includes(target) ? -2 : CLASSIC_TARGET_LOCATION_MODIFIERS[target],
    size, visibility, other
  };
}

export function attackResult({ dice, toHit, modifiers = {}, inArc = true, lineOfFire = true, range = 0, maxRange = Infinity }) {
  finite(dice, "Attack roll", { min: 2, max: 12, integer: true }); finite(toHit, "To hit", { min: 2, integer: true });
  const bonus = Object.values(modifiers).reduce((sum, value) => sum + finite(value, "Modifier"), 0);
  return { dice, modifiers, total: dice + bonus, required: toHit, hit: inArc && lineOfFire && range <= maxRange && dice !== 2 && dice + bonus >= toHit };
}

export function spendShot({ ammunition, count = 1, lastFired = "", crewLastFired = "", turnKey, automatic = false, durability = 1 }) {
  finite(ammunition, "Ammunition", { min: 0, integer: true });
  if (durability <= 0) throw new Error("The weapon is destroyed.");
  finite(count, "Rounds to spend", { min: 1, integer: true });
  if (!ammunition) throw new Error("The weapon is empty.");
  if (count > ammunition) throw new Error("Too few rounds in the firing magazine.");
  if (lastFired === turnKey) throw new Error("This weapon has already fired this turn.");
  if (!automatic && crewLastFired === turnKey) throw new Error("This crew member has already fired this turn.");
  return { ammunition: ammunition - count, lastFired: turnKey };
}

// What a hit from this weapon does to a person on foot: antipersonnel rounds double it (Compendium 1990, p. 80).
// People inside a vehicle, and everything else, take the amount rolled.
export const onFootDamage = (amount, data) => data?.antipersonnel ? amount * 2 : amount;

// Training paint rounds (Compendium 1990, p. 90): a hit marks its target and does nothing else. No damage is
// rolled, nothing bursts and nothing is queued.
export const trainingRound = data => data?.training === true;

// Whether a hit's fire modifier takes hold. Fireproof armor stops it until the hit gets through (`breached`). A
// napalm mine's fire is stopped only by fireproof armor and fireproof tires together (Compendium 1990, p. 81).
function normalizeDeluxeArmorType(armorType, { reflective = false } = {}) {
  const raw = armorType || (reflective ? "reflective" : "plastic");
  if ((!reflective || raw === "reflective" || raw === "reflectiveFireproof") && DELUXE_ARMOR_TYPES.includes(raw)) return raw;
  const lower = String(raw).toLowerCase();
  const hasReflective = reflective || lower.includes("reflective");
  const hasFireproof = lower.includes("fireproof");
  if (hasReflective && hasFireproof) return "reflectiveFireproof";
  if (hasReflective) return "reflective";
  if (hasFireproof) return "fireproof";
  return "plastic";
}

export function fireTakes(hit, {armorType = "", tireFireproof = false, breached = false, plasticBefore = 1, ruleset = CLASSIC_RULESET} = {}) {
  if (isDeluxeRuleset(ruleset)) {
    return deluxeFireTakes(hit, { armorType: normalizeDeluxeArmorType(armorType), breached, plasticBefore });
  }
  const fireproof = String(armorType ?? "").toLowerCase().includes("fireproof");
  if (!hit?.fireModifier) return false;
  return hit.napalm ? !(fireproof && tireFireproof) : !fireproof || breached;
}
// What an incendiary hit loses against this armor (Compendium 1990, p. 81): its `fireproofLess` points when the
// armor is a fireproof kind, nothing otherwise.
export const fireproofLessFor = (hit, armorType) => String(armorType ?? "").toLowerCase().includes("fireproof") ? hit?.fireproofLess ?? 0 : 0;

// A die at or above `metalLossFrom` costs metal armor a point; 0 leaves the usual 6, or 5 for a burst weapon
// (Classic p. 50). Squash-head shells set 4 (Compendium 1990, p. 81).
export function penetrateArmor({ amount, plastic = 0, metal = 0, laser = false, reflective = false, metalReflective = false, collision = false, dice = [], burst = false, fireproofLess = 0, metalLossFrom = 0, armorType = null, ruleset = CLASSIC_RULESET }) {
  [amount, plastic, metal, fireproofLess].forEach(value => finite(value, "Damage/armor", { min: 0, integer: true }));
  finite(metalLossFrom, "Metal armor loss threshold", { min: 0, max: 6, integer: true });
  if (dice.some(value => !Number.isInteger(value) || value < 1 || value > 6)) throw new Error("Damage dice must be d6 results.");
  if (isDeluxeRuleset(ruleset)) {
    const resolvedArmorType = normalizeDeluxeArmorType(armorType, { reflective });
    if (metal === 0 && !collision && fireproofLess === 0) {
      const result = deluxeReflectiveDamage({ amount, plastic, laser, armorType: resolvedArmorType });
      return {
        plastic: result.plastic,
        metal: 0,
        remaining: result.remaining,
        absorbed: amount - result.remaining,
        plasticLoss: result.plasticLoss,
        metalLoss: 0,
        reflected: result.reflected,
        absorbedByReflective: result.absorbedByReflective,
        absorbedByFireproof: result.absorbedByFireproof
      };
    }
    if (isReflectiveArmor(resolvedArmorType)) reflective = true;
  }
  const initial = amount;
  // Sacha, 2026-12-23 (#23, p. 49): a laser-reflective finish on metal halves a laser (rounded down) before it
  // meets the metal. The dice, and so the metal's loss from 6s, are unchanged. Finished metal over reflective
  // plastic halves the laser once in all. Metal worn to nothing protects nothing.
  const metalHalved = laser && metalReflective && metal > 0;
  if (metalHalved) amount = Math.floor(amount / 2);
  const stoppedByMetal = Math.min(amount, metal * (collision ? 3 : 1));
  const metalLoss = collision ? Math.min(Math.ceil(metal / 2), Math.ceil(stoppedByMetal / 3)) : Math.min(metal, dice.filter(value => value >= (metalLossFrom || (burst ? 5 : 6))).length);
  amount -= stoppedByMetal;
  // The reflective flag describes the plastic layer, behind the metal. An absent
  // reflective layer cannot protect exposed internals.
  if (laser && reflective && plastic > 0 && !metalHalved) amount = Math.floor(amount / 2);
  // The fireproof kind describes the plastic layer too. What is left of that layer takes the points off whatever
  // reaches it; once it is gone the hit does its normal damage to what lies behind.
  if (fireproofLess && plastic > 0) amount = Math.max(0, amount - fireproofLess);
  const plasticLoss = Math.min(plastic, amount);
  amount -= plasticLoss;
  return { plastic: plastic - plasticLoss, metal: metal - metalLoss, remaining: amount, absorbed: initial - amount, plasticLoss, metalLoss };
}

// Each layer contains competing components; a projectile selects one, a ram shares damage.
// `fireproofLess`: the points an incendiary hit still has to lose against a fireproof box (`fireproofBox`; Sacha,
// 2026-12-25). They are lost once for the hit, at the first such boxes it reaches that have damage points left;
// `fireproofLeft` in the result is what was not used.
export function damageLayers(amount, layers, { collision = false, selections = [], outside = false, fireproofLess = 0 } = {}) {
  finite(amount, "Damage", { min: 0, integer: true });
  finite(fireproofLess, "Fireproof reduction", { min: 0, integer: true });
  const budgeted = fireproofLess > 0, changes = [], events = [];
  for (let index = 0; index < layers.length && amount > 0; index++) {
    const layer = layers[index];
    if (!layer.length) continue;
    const selected = collision ? layer : [layer[finite(selections[index] ?? 0, "Component selection", { min: 0, max: layer.length - 1, integer: true })]];
    const start = changes.length;
    selected.forEach(component => {
      finite(component.value, "Component durability", { min: 0, integer: true });
      changes.push({id:component.id,value:component.value});
      events.push({id:component.id,loss:0,...(component.mortal?{received:0}:{})});
    });
    // Classic pp. 29-30. Re-split excess on this face before going inside.
    // Each further round has lost at least one receiver. Aggregate the losses
    // so each Item is updated once even if it took several shares.
    let receivers = selected.map((_, i) => i);
    do {
      let overflow = 0;
      receivers.forEach((i, rank) => {
        const component=selected[i],change=changes[start+i],event=events[start+i];
        const share=Math.floor(amount/receivers.length)+(rank<amount%receivers.length?1:0);
        const raw=collision&&component.impactProtection?Math.ceil(share/2):share;
        const worn=Math.max(0,raw-(component.personalShield??0)),off=component.fireproofBox&&change.value>0?Math.min(fireproofLess,worn):0,shielded=worn-off;
        fireproofLess-=off;
        const received=collision&&component.impactArmor||!collision&&component.flameProtection?Math.floor(shielded/2):shielded;
        const loss=Math.min(change.value,received);
        change.value-=loss;
        event.loss+=loss;
        if(component.mortal)event.received+=raw;
        overflow+=received-loss;
      });
      amount=overflow;
      if(!collision||!outside||!amount)break;
      receivers=receivers.filter(i=>changes[start+i].value>0);
    } while(receivers.length);
  }
  return { changes, events, remaining: amount, ...(budgeted ? { fireproofLeft: fireproofLess } : {}) };
}

// `ignited`: a fire started by another cause this turn (a combustion engine's or breached tank's own chance).
// `explosionChance`: the explosion die's highest exploding face (2 for a combustion engine with volatile weapons).
export function fireEndTurn({ burning, ignition = 0, ignitionRoll, extinguisher = 0, extinguisherRoll = 6, explosive = false, explosionRoll = 6, fireproof = false, componentIgnited = false, ignited = false, explosionChance = 1, ruleset = CLASSIC_RULESET, deluxeFireTable = false, thermalDamage = 0, exposedComponentHit = false, exposedComponentThermal = false, flatFireRoll = null, deluxeHits = null }) {
  for (const value of [extinguisherRoll, explosionRoll]) finite(value, "Fire die", { min: 1, max: 6, integer: true });
  finite(explosionChance, "Explosion chance", { min: 1, max: 6, integer: true });
  if (isDeluxeRuleset(ruleset)) {
    if (!deluxeFireTable) {
      const roll = flatFireRoll !== null && flatFireRoll !== undefined
        ? flatFireRoll
        : (thermalDamage === 0 && !exposedComponentHit)
          ? 6
          : (ignitionRoll ?? 6);
      const flat = deluxeFlatFireCheck({ thermalDamage, exposedComponentHit, exposedComponentThermal, roll });
      burning ||= ignited === true || componentIgnited || flat.ignited;
      const extinguished = burning && extinguisher > 0 && extinguisherRoll <= extinguisher;
      burning &&= !extinguished;
      return { burning, extinguished, damage: burning ? 1 : 0, exploded: burning && explosive && explosionRoll <= explosionChance, fireChance: flat.chance };
    }
    const roll2d6 = ignitionRoll ?? 12;
    finite(roll2d6, "Ignition roll", { min: 2, max: 12, integer: true });
    if (Array.isArray(deluxeHits)) {
      const cumulative = deluxeCumulativeFireCheck({ hits: deluxeHits, ongoingModifier: fireproof ? 0 : ignition, roll: roll2d6 });
      burning ||= ignited === true || componentIgnited || cumulative.ignited;
      const extinguished = burning && extinguisher > 0 && extinguisherRoll <= extinguisher;
      burning &&= !extinguished;
      return { burning, extinguished, damage: burning ? 1 : 0, exploded: burning && explosive && explosionRoll <= explosionChance, totalModifier: cumulative.totalModifier };
    }
    burning ||= ignited === true || componentIgnited || (!fireproof && ignition > 0 && roll2d6 <= ignition);
    const extinguished = burning && extinguisher > 0 && extinguisherRoll <= extinguisher;
    burning &&= !extinguished;
    return { burning, extinguished, damage: burning ? 1 : 0, exploded: burning && explosive && explosionRoll <= explosionChance };
  }
  const roll2d6 = ignitionRoll ?? 12;
  finite(roll2d6, "Ignition roll", { min: 2, max: 12, integer: true });
  // Damage to a fire-prone component (Classic p. 30) got past any fireproof armor already (p. 31).
  burning ||= ignited === true || componentIgnited || !fireproof && ignition > 0 && roll2d6 <= ignition;
  const extinguished = burning && extinguisher > 0 && extinguisherRoll <= extinguisher;
  burning &&= !extinguished;
  return { burning, extinguished, damage: burning ? 1 : 0, exploded: burning && explosive && explosionRoll <= explosionChance };
}

export function interiorDamage(amount, {near = [], locations = [], far = [], sideHit = false}, {collision = false, location = 0, selections = [], interiorProtection = {}, fireproofLess = 0} = {}) {
  const changes=[],events=[];
  const apply=(value,layers,choices=[],outside=false)=>{const result=damageLayers(value,layers,{collision,selections:choices,outside,fireproofLess});fireproofLess=result.fireproofLeft??0;changes.push(...result.changes);events.push(...result.events);return result.remaining;};
  amount=apply(amount,[near],[selections[0]??0],true);
  // Exposed weapons are outside the cage. Retain the existing bulk internal
  // convention here; multi-component protection/overflow needs its own audit.
  amount=protectedInterior(amount,interiorProtection);
  if(sideHit&&locations.length) {
    if(collision) {
      const damage=amount;amount=0;
      locations.forEach((group,index)=>{const share=Math.floor(damage/locations.length)+(index<damage%locations.length?1:0);amount+=apply(share,[group]);});
    } else {
      finite(location,"Internal location",{min:0,max:locations.length-1,integer:true});
      amount=apply(amount,[locations[location]],[selections[location+1]??0]);
    }
  } else amount=apply(amount,locations,selections.slice(1));
  amount=apply(amount,[far],[selections.at(-1)??0],true);
  return {changes,events,remaining:amount};
}
