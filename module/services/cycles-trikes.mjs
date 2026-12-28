// SPDX-License-Identifier: GPL-3.0-only
import {fittedTurret,sidecarGun} from "../rules/sidecar-turrets.mjs";
import {placeSidecar,removeSidecars} from "./loose-sidecar.mjs";
import {reflectiveMetal} from "../rules/metal-finish.mjs";
import {componentFireMark} from "../rules/component-fire.mjs";
import {surgeProtectedAtHit} from "../rules/surge-protector.mjs";
import {softCycleLocation, SOFT_NOTHING} from "../rules/soft-targets.mjs";
import {penetrateArmor,fireproofLessFor,fireTakes} from "../rules/combat.mjs";
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {installedWorking, sidecarLossUpdates, armorLossFlags} from "../rules/equipment.mjs";
import {
  SIDECAR_FRAMES, isCycleBody, cycleFrontRearLocation, cycleSideLocation,
  sidecarPassThrough, cycleBladeOutcome
} from "../rules/cycles-trikes.mjs";
import {finite} from "../rules/validation.mjs";
import {movedThisPhase} from "../rules/movement-readiness.mjs";
import {meleeAdjacent} from "../rules/melee.mjs";
import {travelHeadingOf} from "../rules/collision-geometry.mjs";
import {findContact} from "../rules/collision-contact.mjs";
import {bladePassKey} from "../rules/cycle-command-readiness.mjs";
import {workingPodOn,podWeapons,podded,podIntercept,podDamage} from "../rules/weapon-pods.mjs";
import {stepDone,stepResult,stepDice,stepUpdate,itemChange,plain,isCount,isText,stepBase,sameFacts,RECONCILE} from "./component-hits.mjs";
import {gasHitPaths} from "./gasoline.mjs";
import {gasEngineOf} from "../rules/gasoline.mjs";
import {plantShorted} from "../rules/plant-short.mjs";
import {heightsTouch} from "./climb-height.mjs";
import {emptyMagazine} from "../rules/rocket-magazine.mjs";
import {windShellClosed} from "../rules/wind-shell.mjs";
import {activeRuleset} from "./ruleset.mjs";

const oppositeSide = {front: "rear", rear: "front", left: "right", right: "left", top: "underbody", underbody: "top"};

// A power plant, flamethrower or flaming oil jet this hit damages marks the turn's fire check (Classic p. 30).
function markComponentFire(actor, hit, state, itemUpdates, update) {
  const damaged = itemUpdates.map(change => ({change, item: actor.items.get(change._id)})).filter(({change, item}) => item && change["system.durability.value"] < item.system.durability.value).map(({item}) => item);
  const mark = componentFireMark(hit, damaged, {turn: `${state.id}:${state.turn}`, previous: actor.system.turnState?.componentFire});
  if (mark) update["system.turnState.componentFire"] = new foundry.data.operators.ForcedReplacement(mark);
  // A hit on the power plant can scramble computer gunner software at the end of the turn (Compendium 1990 p. 88).
  if (damaged.some(item => item.system.kind === "plant") && !surgeProtectedAtHit(actor.items.contents, itemUpdates.filter(change => "system.durability.value" in change).map(change => ({id: change._id, durability: change["system.durability.value"]})))) update["system.turnState.plantHit"] = `${state.id}:${state.turn}`;
}

// progress: a queued hit's {key, hitId, record} (component-hits.mjs), or null.
// A queued sidecar hit runs as steps: the sidecar's armor, fire and items in
// one update (sidecar), with the report and the passenger's share, protection
// and interception dice kept in the GM-only record before it writes; the
// passenger's injury (injury-<id>); and the damage hazard. A retry skips each
// step whose marker saved, and replays the kept dice of any that did not.
// A queued passenger injury always has its protection recorded.
// Each item's loss, and the passenger's share: exactly the penetration left after the items.
// What an empty rocket magazine loses with the armor (`emptied`) is no part of the penetration.
const itemLoss=entry=>entry.before?.durability-entry.after?.durability-(entry.emptied??0);
// With its saved inputs: an injury exactly when a passenger was aboard and penetration remains after the items, and then to that passenger.
const isSidecarDone=(value,inputs)=>plain(value)&&plain(inputs)&&isCount(value.absorbed)&&plain(value.armor)&&Array.isArray(value.items)&&value.items.every(entry=>plain(entry)&&isText(entry.id)&&isCount(itemLoss(entry)))&&isCount(value.penetrated)&&value.items.reduce((sum,entry)=>sum+itemLoss(entry),0)<=value.penetrated&&Array.isArray(value.reports)&&value.reports.every(isText)&&(value.injury===null)===!(inputs.aboard===true&&value.penetrated-value.items.reduce((sum,entry)=>sum+itemLoss(entry),0)>0)&&(value.injury===null||(plain(value.injury)&&isText(value.injury.id)&&value.injury.id===inputs.passenger&&isCount(value.injury.amount)&&value.injury.amount===value.penetrated-value.items.reduce((sum,entry)=>sum+itemLoss(entry),0)&&plain(value.injury.protection)))&&typeof value.attached==="boolean";
// Whether the vehicle still has its sidecar (attached, or a detached frame), and whether it is attached: the shared predicates for every sidecar hit step's checks and inputs (the hazard's too).
const sidecarPresent = vehicle => Boolean(vehicle.system.design.sidecar && (vehicle.system.sidecar?.attached || vehicle.system.sidecar?.frame));
export const sidecarAttached = vehicle => Boolean(vehicle.system.design?.sidecar && vehicle.system.sidecar?.attached);
export async function damageSidecar(actor, hit, state, {roll, randomIndex, injuryProtection, protectionGear, occupants, hasController, injurePerson, damageHazard, applyControl, hazardOnce = null, settleDependents, refreshHandlingEquipment, suppressHazard = false, suppressFire = false, progress = null}) {
  if (!sidecarPresent(actor)) {
    // A queued hit that had begun on a sidecar now gone stops for the GM, so
    // its recorded effects (the passenger's injury, the hazard) are not dropped.
    if (progress && (["sidecar", "dice:sidecar", "plan:sidecar", "base:sidecar"].some(step => stepResult(progress, step) !== undefined) || stepDone(actor, progress, "sidecar") !== undefined)) throw new Error(`${actor.name}: the sidecar this hit struck is gone, but the hit had already begun; nothing more was applied. ${RECONCILE}`);
    return `${actor.name}: no sidecar to damage.`;
  }
  const amount = finite(hit.amount, "Sidecar damage", {min: 0, integer: true});
  if (amount === 0) return `${actor.name} sidecar: 0 damage.`;
  const side = hit.side ?? "front";
  const done = stepDone(actor, progress, "sidecar") !== undefined ? stepResult(progress, "sidecar") ?? null : undefined;
  if (done !== undefined && !isSidecarDone(done, stepResult(progress, "plan:sidecar")?.inputs)) throw new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
  const outcome = done ?? await sidecarDamageStep(actor, hit, state, {roll, randomIndex, injuryProtection, protectionGear, occupants, amount, side, suppressFire, progress});
  const reports = [...outcome.reports];
  if (outcome.injury) {
    // A queued injury applies only to the passenger still in the sidecar. One
    // who left (or moved to another crew position) after their injury applied
    // (their marker says so) goes on to the hazard; otherwise the GM checks.
    const found = occupants ? occupants(actor, state).find(p => p.id === outcome.injury.id) ?? null : null;
    const person = found && (!progress || actor.system.sidecar?.passengerId === outcome.injury.id) ? found : null;
    const left = person ? null : game.actors?.get?.(outcome.injury.id) ?? null;
    const applied = left && progress && stepDone(left, progress, `injury-${left.id}`) !== undefined;
    if (applied) reports.push(`${left.name}: the injury from this hit already applied`);
    else if (!person && progress) throw new Error(`${actor.name}: the sidecar passenger this hit injures (${outcome.injury.amount} damage) is no longer aboard; nothing more was applied. Check whether their injury applied, apply it only if not. ${RECONCILE}`);
    // A direct (unkeyed) hit whose passenger left during the sidecar writes reports the unresolved injury and stops before the hazard.
    else if (!person) throw new Error(`${actor.name}: the sidecar damage applied, but the passenger it injures (${outcome.injury.amount} damage) is gone; that injury and this hit's damage hazard were not applied. Apply what still applies by hand.`);
    if (person) reports.push(await injurePerson(person, outcome.injury.amount, state, {
      weaponHit: !hit.collision,
      physicalImpact: Boolean(hit.collision),
      flamethrower: hit.flamethrower === true,
      cause: hit.cause ?? "sidecar penetration",
      progress,
      recovery: "Apply the injury and any damage hazard from this hit by hand, then discard the hit.",
      // Checked again right before the injury writes: still in the sidecar seat.
      ...(progress ? {aboard: () => sidecarPresent(actor) && actor.system.sidecar?.passengerId === person.id && occupants(actor, state).some(p => p.id === person.id)} : {}),
      ...(outcome.injury.protection ? {protection: outcome.injury.protection} : {})
    }));
  }
  if (settleDependents) await settleDependents(actor, armorLossFlags(actor.system.armor));
  if (refreshHandlingEquipment) await refreshHandlingEquipment(actor);
  // Read after those writes, right before the hazard's eligibility.
  if (progress && !sidecarPresent(actor) && stepDone(actor, progress, "hazard") === undefined) throw new Error(`${actor.name}: the sidecar this hit struck was removed before its damage hazard; nothing more was applied. ${RECONCILE}`);
  if (progress && outcome.attached !== sidecarAttached(actor) && stepDone(actor, progress, "hazard") === undefined) throw new Error(`${actor.name}: the sidecar was ${outcome.attached ? "detached" : "attached"} after this hit struck it, so whether its damage hazard applies can no longer be told; nothing more was applied. ${RECONCILE}`);
  const hazard = suppressHazard || !sidecarAttached(actor) || hit.collision ? 0 : damageHazard(hit.controlAmount ?? amount);
  // A queued hit's hazard goes through the shared rule (hazardOnce): one whose
  // dice saved but never applied, now not due (driver, a detached sidecar),
  // stops for the GM, and its inputs (controlFacts) include the attachment.
  const due = Boolean(hazard && hasController(actor, state));
  const control = progress && hazardOnce ? await hazardOnce(actor, progress, due, () => applyControl(actor, hazard, 2, state, hit.travelHeading, {progress, driven: true}), Boolean(hazard)) : !due ? "" : await applyControl(actor, hazard, 2, state, hit.travelHeading);
  return `${actor.name} sidecar: ${done ? "damage was already recorded; " : ""}${amount} damage to ${side}; armor absorbed ${outcome.absorbed}; ${outcome.penetrated} penetrated${reports.length ? `; ${reports.join("; ")}` : ""}${control ? `; ${control}` : ""}`;
}
// The sidecar's own damage: armor, fire and items, with the passenger's share
// worked out (applied after, as its own step).
async function sidecarDamageStep(actor, hit, state, {roll, randomIndex, injuryProtection, protectionGear, occupants, amount, side, suppressFire, progress}) {
  const ruleset = activeRuleset(state);
  const sc = actor.system.sidecar;
  // A queued hit's picks and dice are kept before the write and replayed on retry.
  const dice = progress ? stepDice(progress, "sidecar", roll) : null;
  // The vehicle as the step is worked out from, before its picks (stepBase), and its inputs: the sidecar, its armor type, attachment and items, its passenger aboard and their protection.
  // The top shields the turret. A turret hit cannot spill into the body.
  // Save the same candidate set in the recovery inputs and the damage roll.
  const reachable=(vehicle,i)=>i.system.onSidecar&&i.system.location!=="cargo"&&i.system.durability?.value>0&&
    (!fittedTurret(vehicle.system)||(side==="top"?(!hit.turret||sidecarGun(i.system)):!sidecarGun(i.system)));
  const inputs = vehicle => {const live = vehicle.system.sidecar, rider = live?.passengerId && occupants ? occupants(vehicle, state).find(p => p.id === live.passengerId) ?? null : null; return {armorType: vehicle.system.design.sidecarArmorType ?? "plastic", metalFinish: vehicle.system.design.sidecarMetalFinish ?? "plain", items: vehicle.items.contents.filter(i=>reachable(vehicle,i)).map(i => [i.id, i.system.durability.value, Boolean(i.system.rocketPod), i.system.rockets ?? 0]), present: sidecarPresent(vehicle), attached: sidecarAttached(vehicle), passenger: live?.passengerId ?? null, aboard: Boolean(rider), gear: rider && protectionGear ? protectionGear(rider) : null};};
  const base = progress ? stepBase(actor, inputs) : null;
  const pick = async length => length <= 1 ? 0 : dice ? (await dice(`1d${length}`)).total - 1 : randomIndex ? randomIndex(length) : 0;
  const sidecarArmor = structuredClone(actor.system.sidecarArmor ?? {});
  const face = sidecarArmor[side] ?? {value: 0, max: 0, metal: 0, metalMax: 0};
  const armorType = actor.system.design.sidecarArmorType ?? "plastic";
  // A critical hit goes past the armor and leaves it as it is (Deluxe 1985 p. 18).
  const ignoring = hit.ignoresArmor === true;
  const armor = penetrateArmor({
    amount,
    plastic: ignoring ? 0 : face.value ?? 0,
    metal: ignoring ? 0 : face.metal ?? 0,
    collision: Boolean(hit.collision),
    laser: Boolean(hit.laser),
    reflective: armorType.startsWith("reflective"),
    fireproofLess: fireproofLessFor(hit, armorType),
    metalReflective: reflectiveMetal(actor.system.design.sidecarMetalFinish),
    dice: hit.dice ?? [],
    burst: Boolean(hit.burst),
    metalLossFrom: hit.metalLossFrom ?? 0,
    armorType,
    ruleset
  });
  const armorLeft = ignoring ? {plastic: face.value ?? 0, metal: face.metal ?? 0} : {plastic: armor.plastic, metal: armor.metal};
  sidecarArmor[side] = {...face, value: armorLeft.plastic, metal: armorLeft.metal};
  let remaining = armor.remaining,injury = null;
  const itemUpdates = [], planned = [];
  const reports = [];
  if (remaining > 0) {
    // Classic p. 26: equal random selection among exposed sidecar interior targets (items and occupied passenger).
    const pool = actor.items.contents
      .filter(i=>reachable(actor,i))
      .map(item => ({kind: "item", item}));
    const passenger = sc.passengerId && occupants ? occupants(actor, state).find(p => p.id === sc.passengerId) ?? null : null;
    if (passenger) pool.push({kind: "passenger", passenger});
    while (remaining > 0 && pool.length > 0) {
      const idx = await pick(pool.length);
      const [picked] = pool.splice(idx, 1);
      if (picked.kind === "item") {
        const item = picked.item;
        const loss = Math.min(item.system.durability.value, remaining);
        const itemUpdate = {_id: item.id, "system.durability.value": item.system.durability.value - loss};
        if (item.system.rocketPod) itemUpdate["system.rockets"] = Math.max(0, (item.system.rockets ?? 0) - 2 * loss);
        itemUpdates.push(itemUpdate);
        planned.push({id: item.id, before: {durability: item.system.durability.value, rockets: item.system.rockets ?? 0}, after: {durability: itemUpdate["system.durability.value"], rockets: itemUpdate["system.rockets"] ?? item.system.rockets ?? 0}});
        remaining -= loss;
        reports.push(`${item.name} took ${loss} damage`);
      } else {
        injury = {id: picked.passenger.id, amount: remaining};
        // The passenger's protection and dice, kept with this step's outcome.
        if (progress) {
          injury.protection = await injuryProtection(picked.passenger, remaining, {weaponHit: !hit.collision, physicalImpact: Boolean(hit.collision), flamethrower: hit.flamethrower === true}, dice);
          // A retry of a step that never saved still checks the protection
          // its first attempt recorded.
          const prior = stepResult(progress, "sidecar")?.injury;
          if (prior && (prior.id !== injury.id || !sameFacts(prior.protection?.gear, injury.protection.gear))) throw new Error(`${picked.passenger.name}: the protection of the person this hit injures (${remaining} damage) changed since it struck; nothing of the sidecar hit was applied. Apply its sidecar armor, fire and item damage, this injury and any damage hazard by hand, then discard the hit.`);
        }
        remaining = 0;
      }
    }
  }
  // An empty rocket magazine is lost once the armor over it is breached (Compendium 1990 p. 84). The top covers the turret.
  if (armor.remaining > 0 && !ignoring) for (const item of actor.items.contents.filter(i => reachable(actor, i) && emptyMagazine(i.system) && (i.system.mount === side || side === "top" && sidecarGun(i.system)))) {
    const at = planned.findIndex(entry => entry.id === item.id), rockets = item.system.rockets ?? 0;
    if (at >= 0 && planned[at].after.durability === 0) continue;
    // `emptied`: points lost with the armor, not to this hit's damage.
    if (at >= 0) { planned[at].emptied = planned[at].after.durability; planned[at].after.durability = 0; itemUpdates.find(change => change._id === item.id)["system.durability.value"] = 0; }
    else {
      planned.push({id: item.id, before: {durability: item.system.durability.value, rockets}, after: {durability: 0, rockets}, emptied: item.system.durability.value});
      itemUpdates.push({_id: item.id, "system.durability.value": 0});
    }
    reports.push(`the empty ${item.name} is lost`);
  }
  const update = {"system.sidecarArmor": sidecarArmor};
  if (!suppressFire && fireTakes(hit, {armorType, tireFireproof: actor.system.design.tireFireproof, breached: armor.remaining > 0, plasticBefore: face.value ?? 0, ruleset})) {
    update["system.turnState.fireEffects"] = [...(actor.system.turnState?.fireEffects ?? []), {modifier: hit.fireModifier, expires: state.turn + (hit.burnDuration ?? 0)}];
  }
  markComponentFire(actor, hit, state, itemUpdates, update);
  // The plan names the face and each item it changes, with their values
  // before and after, so a retry that finds any changed stops (first plan wins).
  // attached: whether the hit found the sidecar attached, so a retry after a detach cannot drop its damage hazard unseen.
  const outcome = {attached: sidecarAttached(actor), absorbed: armor.absorbed, penetrated: armor.remaining, reports, injury, armor: {side, before: {plastic: face.value ?? 0, metal: face.metal ?? 0}, after: armorLeft}, items: planned};
  if (progress) {
    if (itemUpdates.length) update.items = itemUpdates.map(({_id, ...paths}) => itemChange(_id, paths));
    await dice.save();
    await stepUpdate(actor, progress, "sidecar", update, `${actor.name}: the sidecar damage`, outcome, base);
  } else {
    await actor.update(update);
    if (itemUpdates.length) await actor.updateEmbeddedDocuments("Item", itemUpdates);
  }
  return outcome;
}

// Whoever rides the cycle: its driver, or the first person aboard who isn't in the sidecar.
function cycleRider(actor, aboard) {
  const entry = actor.system.crew.find(m => m.role === "driver") ?? actor.system.crew[0];
  const astride = aboard.filter(person => person.id !== actor.system.sidecar?.passengerId);
  return astride.find(person => person.id === entry?.actorId) ?? astride[0] ?? null;
}
// Classic p. 27: a cycle's rider can be aimed at, from the cycle's side only (Sacha, 2026-12-25). Throws when this
// shot can't. `side` is the facing aimed at, `aboard` the people on the vehicle and `fromSide` whether the firer is in
// that side's arc: from dead ahead a side is still named, but the shot is not from the side.
export function targetRider(actor, side, aboard, fromSide) {
  if (!isCycleBody(actor.system.design.body)) throw new Error("Only a cycle's rider can be aimed at.");
  if (!["left", "right"].includes(side)) throw new Error("A cycle's rider can be aimed at only from the side: choose the left or right facing.");
  if (!fromSide) throw new Error("A cycle's rider can be aimed at only from the side: the firer is not in that side's arc.");
  const rider = cycleRider(actor, aboard);
  if (!rider) throw new Error("Nobody is riding this cycle.");
  return rider;
}

// A designator checks the same side table as a damaging shot, without applying damage.
export async function rollCycleSide(actor,roll,rider=false) {
  const cycleWeapons = actor.items.contents.filter(i => i.type === "weapon" && !i.system.onSidecar && i.system.location !== "cargo" && i.system.durability?.value > 0 && !podded(i) && i.system.discharger !== true); // a pod's weapon or a discharger is outside the armor (Compendium 1990 p. 85)
  // A shot aimed at the rider hits the rider, with no location roll (Classic p. 27).
  let loc = rider ? {kind: "driver"} : null;
  let sideRoll = null;
  for (let attempts = 0; !loc && attempts < 10; attempts++) {
    sideRoll = await roll("2d6");
    const candidate = cycleSideLocation(sideRoll.total, {weaponCount: cycleWeapons.length});
    if (candidate.kind !== "reroll") { loc = candidate; break; }
  }
  loc ??= {kind: "driver"};
  return {loc,sideRoll,cycleWeapons};
}

// A shot from the side of a cycle may strike the pod there first (Compendium 1990 p. 83): on the pod's spaces or less on
// one die, or always when the pod was aimed at. Its armor, then its weapons, take the damage. Null: no pod is struck.
async function strikeCyclePod(actor, side, amount, hit, roll) {
  const pod = ["left", "right"].includes(side) && !hit.rider ? workingPodOn(actor.items.contents, side) : null;
  // A critical hit goes past one layer only: a closed wind shell, or else the pod's armor when the pod was aimed at.
  const ignoring = hit.ignoresArmor === true && !windShellClosed(actor.system.design);
  if (!pod || ignoring && hit.pod !== true) return null;
  const die = hit.pod === true ? null : (await roll("1d6")).total, shown = die === null ? "" : `pod die ${die}: `;
  if (die !== null && !podIntercept(die, pod.system.capacity)) return {remaining: amount, text: `${shown}the ${side} pod is missed`, updates: []};
  if (hit.softOnly) return {remaining: 0, text: `${shown}the ${side} pod is struck; ${SOFT_NOTHING}`, updates: []};
  const armor = ignoring ? 0 : pod.system.guardArmor?.value ?? 0;
  const outcome = podDamage(amount, {armor, weapons: podWeapons(actor.items.contents, side).map(item => ({id: item.id, value: Math.max(0, item.system.durability.value)}))});
  const updates = outcome.changes.map(({id, value}) => {
    const item = actor.items.get(id), lost = Math.max(0, item.system.durability.value) - value;
    return {_id: id, "system.durability.value": value, ...(item.system.rocketPod ? {"system.rockets": Math.max(0, (item.system.rockets ?? 0) - 2 * lost)} : {})};
  });
  const hurt = outcome.changes.map(({id, value}) => `${actor.items.get(id).name} (${actor.items.get(id).system.durability.value - value} damage)`);
  // An empty rocket magazine is lost once the pod's armor is breached (Compendium 1990 p. 84).
  if (!ignoring && (outcome.changes.length || outcome.remaining > 0)) for (const item of podWeapons(actor.items.contents, side).filter(i => emptyMagazine(i.system))) {
    const prior = updates.find(change => change._id === item.id);
    if (prior?.["system.durability.value"] === 0) continue;
    if (prior) prior["system.durability.value"] = 0;
    else updates.push({_id: item.id, "system.durability.value": 0});
    hurt.push(`the empty ${item.name} is lost`);
  }
  if (outcome.armorLost) updates.push({_id: pod.id, "system.guardArmor.value": armor - outcome.armorLost});
  return {remaining: outcome.remaining, updates, text: `${shown}the ${side} pod is struck, its armor absorbs ${outcome.armorLost}${hurt.length ? `, then ${hurt.join(", ")}` : ""}`};
}

export async function damageCycleWeaponHit(actor, hit, state, {
  roll, randomIndex, damageTireDetailed, onDirectWheel, occupants, hasController, injurePerson, damageHazard, applyControl, settleDependents, settleAerodynamics, refreshHandlingEquipment
}) {
  const ruleset = activeRuleset(state);
  const side = hit.side ?? "front";
  const amount = finite(hit.amount, "Cycle damage", {min: 0, integer: true});
  if (amount === 0) return `${actor.name} cycle: 0 damage.`;
  const data = actor.system;
  let remaining = amount;
  const parts = [];
  const update = {};
  const itemUpdates = [];
  let breached = false;
  // A critical hit goes past the armor; the exposed wheel has none, so there it does double (Deluxe 1985 p. 18).
  const ignoring = hit.ignoresArmor === true;
  // Nothing reached the cycle itself: the armor or a pod took it all.
  const stopped = async () => {
    if (!hit.softOnly && fireTakes(hit, {armorType: data.design.armorType, tireFireproof: data.design.tireFireproof, plasticBefore: data.armor[side]?.value ?? 1, ruleset})) {
      update["system.turnState.fireEffects"] = [...(data.turnState?.fireEffects ?? []), {modifier: hit.fireModifier, expires: state.turn + (hit.burnDuration ?? 0)}];
    }
    if (itemUpdates.length) markComponentFire(actor, hit, state, itemUpdates, update);
    if (Object.keys(update).length) await actor.update(update);
    if (itemUpdates.length) await actor.updateEmbeddedDocuments("Item", itemUpdates);
    await settleDependents(actor, armorLossFlags(actor.system.armor));
    if (!hit.softOnly) await settleAerodynamics(actor, side, amount);
    await refreshHandlingEquipment(actor);
    const hazard = hit.softOnly ? 0 : damageHazard(hit.controlAmount ?? amount);
    const control = hazard && hasController(actor, state) ? await applyControl(actor, hazard, 2, state, hit.travelHeading) : "";
    return `${actor.name} cycle: ${parts.join("; ")}${control ? `; ${control}` : ""}`;
  };

  const pod = await strikeCyclePod(actor, side, amount, hit, roll);
  if (pod) {
    remaining = pod.remaining;
    itemUpdates.push(...pod.updates);
    parts.push(pod.text);
    if (remaining === 0) return stopped();
  }
  if (side === "front" || side === "rear") {
    const locRoll = await roll("2d6");
    const loc = cycleFrontRearLocation(locRoll.total, side);
    const tireIdx = data.tires.findIndex(t => t.corner === side);
    if (loc.kind === "tire" && tireIdx >= 0) {
      const {report, contact} = await damageTireDetailed(actor, tireIdx, {...hit, amount: ignoring ? amount * 2 : amount, wheelDamage: true}, state);
      onDirectWheel?.(contact);
      await refreshHandlingEquipment(actor);
      return `${actor.name} cycle (${side} 2d6=${locRoll.total}): exposed ${side} wheel hit; ${report}`;
    }
    // Darts stopped by armor do nothing (Compendium 1990 p. 76). With no armor left they go on to the side table.
    if (hit.softOnly && data.armor[side].value + (data.armor[side].metal ?? 0) > 0) return `${actor.name} cycle (${side} 2d6=${locRoll.total}): ${side} armor struck; ${SOFT_NOTHING}.`;
    const armor = penetrateArmor({
      amount,
      plastic: ignoring ? 0 : data.armor[side].value,
      metal: ignoring ? 0 : data.armor[side].metal,
      collision: false,
      laser: Boolean(hit.laser),
      reflective: data.design.armorType.startsWith("reflective"),
      fireproofLess: fireproofLessFor(hit, data.design.armorType),
      metalReflective: reflectiveMetal(data.design.metalFinish),
      dice: hit.dice ?? [],
      burst: Boolean(hit.burst),
      metalLossFrom: hit.metalLossFrom ?? 0,
      armorType: data.design.armorType,
      ruleset
    });
    if (!ignoring) {
      update[`system.armor.${side}.value`] = armor.plastic;
      update[`system.armor.${side}.metal`] = armor.metal;
    }
    remaining = armor.remaining;
    parts.push(ignoring ? `critical hit, ${side} armor ignored (2d6=${locRoll.total})` : `${side} armor absorbed ${armor.absorbed} (2d6=${locRoll.total})`);
    if (remaining === 0) return stopped();
    breached = !hit.softOnly && !ignoring;
  }

  // Side hit or front/rear penetration -> Classic p. 26 cycle side table (only ONE component hit).
  const {loc,sideRoll,cycleWeapons}=await rollCycleSide(actor,roll,hit.rider);

  let excess = 0;
  if (hit.softOnly && !softCycleLocation(loc.kind)) return `${actor.name} cycle: ${[...parts, `side 2d6=${sideRoll.total} struck ${loc.kind === "plant" ? "the power plant" : "a weapon"}; ${SOFT_NOTHING}`].join("; ")}.`;
  if (loc.kind === "driver") {
    const person = cycleRider(actor, occupants(actor, state));
    const struck = hit.rider ? "aimed at the rider" : `side 2d6=${sideRoll?.total}`;
    if (person) {
      const nonArmorGearDp = p => (p.items?.contents ?? [])
        .filter(i => i.system?.kind !== "personalArmor" && i.id !== p.system?.wornArmor)
        .reduce((sum, i) => sum + Math.max(0, i.system?.durability?.value ?? 0), 0);
      const armorBefore = person.system.bodyArmor?.value ?? 0;
      const healthBefore = Math.max(0, person.system.health?.value ?? 0);
      const gearDpBefore = nonArmorGearDp(person);
      parts.push(`${struck} hit driver: ${await injurePerson(person, remaining, state, {weaponHit: true, ...(ignoring && hit.rider ? {bypassArmor: true} : {}), flamethrower: hit.flamethrower === true, cause: hit.cause ?? "cycle exposure"})}`);
      const armorAfter = person.system.bodyArmor?.value ?? 0;
      const healthAfter = Math.max(0, person.system.health?.value ?? 0);
      const gearDpAfter = nonArmorGearDp(person);
      const absorbed = Math.max(0, armorBefore - armorAfter) + Math.max(0, healthBefore - healthAfter) + Math.max(0, gearDpBefore - gearDpAfter);
      excess = healthAfter > 0 ? 0 : Math.max(0, remaining - absorbed);
    } else {
      excess = remaining;
      parts.push(`${struck}: no driver aboard`);
    }
  } else if (loc.kind === "plant") {
    const plant = actor.items.find(i => i.system.kind === "plant");
    if (plant && plant.system.durability.value > 0) {
      const loss = Math.min(plant.system.durability.value, remaining);
      itemUpdates.push({_id: plant.id, "system.durability.value": plant.system.durability.value - loss, ...gasHitPaths(actor, [{id: plant.id, loss}], hit, state).get(plant.id)});
      excess = remaining - loss;
      parts.push(`side 2d6=${sideRoll.total} hit power plant (${loss} damage)`);
      // A plant-shorting rocket that damages an electric plant empties it (Compendium 1990 p. 77).
      if (plantShorted(hit, [{id: plant.id, from: {durability: plant.system.durability.value}, to: {durability: plant.system.durability.value - loss}}], gasEngineOf(actor.items.contents) ? null : plant.id)) {
        update["system.power.value"] = 0;
        parts.push("the power plant is shorted and loses all its power");
      }
    } else {
      excess = remaining;
      parts.push(`side 2d6=${sideRoll.total}: power plant already destroyed`);
    }
  } else if (loc.kind === "weapon") {
    const pick = cycleWeapons.length > 1 ? await randomIndex(cycleWeapons.length) : 0;
    const targetWeapon = cycleWeapons[pick];
    const loss = Math.min(targetWeapon.system.durability.value, remaining);
    const weaponUpdate = {_id: targetWeapon.id, "system.durability.value": targetWeapon.system.durability.value - loss};
    if (targetWeapon.system.rocketPod) weaponUpdate["system.rockets"] = Math.max(0, (targetWeapon.system.rockets ?? 0) - 2 * loss);
    itemUpdates.push(weaponUpdate);
    excess = remaining - loss;
    parts.push(`side 2d6=${sideRoll.total} hit ${targetWeapon.name} (${loss} damage)`);
  } else if (loc.kind === "tire") {
    const tirePick = await randomIndex(Math.max(1, data.tires.length));
    const {report, contact, excess: tireExcess} = await damageTireDetailed(actor, tirePick, {...hit, amount: remaining, wheelDamage: true, controlAmount: 0, fireModifier: 0}, state);
    // An end shot reaching this table has already struck the end armor.
    if(side==="left"||side==="right")onDirectWheel?.(contact);
    excess = tireExcess;
    parts.push(`side 2d6=${sideRoll.total} hit tire: ${report}`);
  }

  // An empty rocket magazine is lost once the armor over it is breached (Compendium 1990 p. 84).
  if (breached) for (const item of actor.items.contents.filter(i => emptyMagazine(i.system) && i.system.mount === side && !i.system.onSidecar && i.system.location !== "cargo" && !podded(i))) {
    const prior = itemUpdates.find(change => change._id === item.id);
    if (prior?.["system.durability.value"] === 0) continue;
    if (prior) prior["system.durability.value"] = 0;
    else itemUpdates.push({_id: item.id, "system.durability.value": 0});
    parts.push(`the empty ${item.name} is lost`);
  }

  const engineTankDamaged = hit.engineTankFireModifier > 0 && itemUpdates.some(change => {
    const item = actor.items.get(change._id);
    const next = change["system.durability.value"] ?? change.system?.durability?.value;
    return item && next !== undefined && next < item.system.durability.value && ["plant", "fuelTank"].includes(item.system.kind);
  });
  const baseFire = fireTakes(hit, {armorType: data.design.armorType, tireFireproof: data.design.tireFireproof, breached: remaining > 0, plasticBefore: data.armor[side]?.value ?? 0, ruleset})
    ? {modifier: hit.fireModifier, expires: state.turn + (hit.burnDuration ?? 0)}
    : null;
  const fire = engineTankDamaged
    ? {modifier: (baseFire?.modifier ?? 0) + hit.engineTankFireModifier, expires: Math.max(baseFire?.expires ?? state.turn, state.turn)}
    : baseFire;
  if (fire) {
    update["system.turnState.fireEffects"] = [...(data.turnState?.fireEffects ?? []), fire];
  }
  markComponentFire(actor, hit, state, itemUpdates, update);
  if (Object.keys(update).length) await actor.update(update);
  if (itemUpdates.length) await actor.updateEmbeddedDocuments("Item", itemUpdates);
  await settleDependents(actor, armorLossFlags(actor.system.armor));
  await settleAerodynamics(actor, side, amount);
  await refreshHandlingEquipment(actor);

  // Classic p. 26: excess passes through harmlessly unless a sidecar is mounted on the opposite side.
  // Darts do nothing to a sidecar.
  if (hit.softOnly) excess = 0;
  const sc = data.sidecar;
  if (excess > 0 && data.design.sidecar && sc?.attached && oppositeSide[side] === sc.side) {
    const passRoll = await roll("1d6");
    const scSpaces = sc.spaces ?? SIDECAR_FRAMES[sc.frame ?? data.design.sidecar]?.spaces ?? 2;
    if (sidecarPassThrough(passRoll.total, scSpaces)) {
      parts.push(`pass-through 1d6=${passRoll.total} <= ${scSpaces} struck sidecar: ${await damageSidecar(actor, {...hit, amount: excess, side: sc.side === "right" ? "left" : "right"}, state, {randomIndex, occupants, hasController, injurePerson, damageHazard, applyControl, settleDependents, refreshHandlingEquipment, suppressHazard: true, suppressFire: true})}`);
    } else {
      parts.push(`pass-through 1d6=${passRoll.total} missed sidecar (${excess} damage lost)`);
    }
  } else if (excess > 0) {
    parts.push(`${excess} excess damage passed through harmlessly`);
  }

  const hazard = damageHazard(hit.controlAmount ?? amount);
  const control = hazard && hasController(actor, state) ? await applyControl(actor, hazard, 2, state, hit.travelHeading) : "";
  return `${actor.name} cycle: ${parts.join("; ")}${control ? `; ${control}` : ""}`;
}

export async function jettisonSidecarAction(actor, payload, state, user, {
  crewActor, occupants, assertMovementComplete, applyControl, refreshInstalledPerformance, saveEncounter, tokenFor, tokenPose, designFor, travelHeading
}) {
  if (actor?.type !== "vehicle" || !actor.testUserPermission(user, "OWNER")) {
    throw new Error("Own this cycle to jettison its sidecar.");
  }
  if (!isCycleBody(actor.system.design.body)) throw new Error("Only cycles can jettison a sidecar.");
  if (!state.active || !state.participants.includes(actor.uuid) || payload.phase !== `${state.id}:${state.turn}:${state.phase}`) {
    throw new Error("Use the current encounter phase for an active cycle.");
  }
  if (actor.system.destroyed) throw new Error("The cycle is destroyed.");
  if (!actor.system.sidecar?.attached) throw new Error("No sidecar is currently attached to this cycle.");
  if (!installedWorking(actor.items.contents, "jettisonJoining")) {
    throw new Error("An operational sidecar jettison joining is required.");
  }
  const gunner = crewActor(actor, payload.person, "driver");
  if (!gunner) throw new Error("Choose an eligible crew member.");
  if (!controlsAvailable(gunner.system)) throw new Error("This crew member cannot trigger the jettison joining.");
  const turnKey = `${state.id}:${state.turn}`;
  if (gunner.system.lastFired === turnKey) throw new Error("This crew member has already taken a firing action this turn.");
  if (assertMovementComplete) await assertMovementComplete(state);

  // Classic p. 53: links joining cycle and sidecar weapons break and must be replaced.
  const lost = sidecarLossUpdates(actor.items.contents);

  const token=await tokenFor(actor,payload.tokenUuid,user),geometry=tokenPose(token),stats=designFor(actor);
  const detached = {
    id: foundry.utils.randomID(16),
    heading:travelHeading(actor,state,token),
    weight:stats.sidecar.weight,
    tire:actor.system.sidecar.tire??stats.tireDP,
    passenger:occupants(actor,state).find(person=>person.id===actor.system.sidecar.passengerId)?.id??null,
    cycleUuid: actor.uuid,
    frame: actor.system.sidecar.frame ?? actor.system.design.sidecar,
    side: actor.system.sidecar.side ?? actor.system.design.sidecarSide ?? "right",
    speed: Math.abs(actor.system.speed),
    turn: state.turn
  };
  // The setting must accept the new counter before a release can break links.
  await placeSidecar(detached,token,geometry,state);
  const prior=state.detachedSidecars??[];
  state.detachedSidecars=[...prior,detached];
  try {await saveEncounter(state);}
  catch(error) {
    await removeSidecars({...state,detachedSidecars:[detached]});
    throw error;
  }
  try {
    await actor.update({"system.sidecar.attached":false,"system.sidecar.detachedSpeed":detached.speed,...(lost.length?{items:lost}:{})});
    if(actor.system.sidecar.attached)throw new Error("The sidecar release was cancelled.");
  } catch(error) {
    if(actor.system.sidecar.attached) {
      state.detachedSidecars=prior;
      try {await saveEncounter(state);}
      finally {await removeSidecars({...state,detachedSidecars:[detached]});}
      throw error;
    }
  }
  try {await gunner.update({"system.lastFired":turnKey});}
  catch(error) {if(gunner.system.lastFired!==turnKey)console.warn("Sidecar firing action could not be recorded.",error);}
  await refreshInstalledPerformance(actor);
  // No heading: applyControl reads the cycle's travel direction from its counter.
  const control = await applyControl(actor, 2, 2, state, null);
  if(gunner.system.lastFired!==turnKey)throw new Error("The sidecar detached and the cycle took its D2 hazard. Record the unsaved firing action before continuing.");
  return `${actor.name}: sidecar jettisoned at ${detached.speed} mph (D2 hazard)${control ? `; ${control}` : ""}.`;
}

// Classic p. 53 cycle blades; p. 57 body blades work "like cycle blades" on
// cars and trikes. Body blades use the adjacent-square test against the
// vehicle's counter, since the cycle's centre-distance test assumes its size.
export async function cycleBladePassAction(actor, payload, state, user, {
  tokenFor, tokenPose, localState, assertMovementComplete, roll, applyControl, saveEncounter
}) {
  const cycle = isCycleBody(actor?.system?.design?.body ?? "");
  const noun = cycle ? "cycle" : "vehicle", kind = cycle ? "cycleBlades" : "bodyBlades", blades = cycle ? "cycle blades" : "body blades";
  if (actor?.type !== "vehicle" || !actor.testUserPermission(user, "OWNER")) {
    throw new Error(`Own this ${noun} to resolve a ${cycle ? "cycle-blade" : "body-blade"} pass.`);
  }
  const phase = `${state.id}:${state.turn}:${state.phase}`;
  if (!state.active || !state.participants.includes(actor.uuid) || payload.phase !== phase) {
    throw new Error(`Use the current encounter phase for an active ${noun}.`);
  }
  if (actor.system.destroyed) throw new Error(`The ${noun} is destroyed.`);
  if (!installedWorking(actor.items.contents, kind)) {
    throw new Error(`Operational ${blades} are required.`);
  }
  await assertMovementComplete(state);
  if (!movedThisPhase(localState(actor, state), state)) {
    throw new Error(`The ${noun} must move past the pedestrian in the current phase to strike with ${blades}.`);
  }
  const source = await tokenFor(actor, payload.tokenUuid, user);
  const target = await fromUuid(payload.targetUuid);
  if (!target || target.documentName !== "Token" || target.actor?.type !== "driver" || target.parent.id !== source.parent.id || target.actor.system.onFoot === false || !state.participants.includes(target.actor.uuid)) {
    throw new Error("Target a participating on-foot pedestrian in the same scene.");
  }
  const passKey = bladePassKey(state, actor, target.actor);
  if ((state.cycleBladePasses ?? []).includes(passKey)) {
    throw new Error(`${cycle ? "Cycle" : "Body"} blades have already been checked against this pedestrian in this phase.`);
  }
  // A person the vehicle hit already took the blades' +2 in that collision (pp. 53, 57); a passing strike is for one it missed.
  if (findContact(state.collisionContacts, actor.uuid, target.actor.uuid)) {
    throw new Error(`The ${noun} hit this pedestrian, and its ${blades} counted in that collision; there is no passing strike as well.`);
  }
  const shape = tokenPose(source), first = shape.pose;
  const second = tokenPose(target).pose;
  const adjacent = cycle
    ? Math.hypot(second.x - first.x, second.y - first.y) <= 0.75 + 1e-8
    : meleeAdjacent(second, first, shape);
  if (!adjacent) {
    throw new Error(`The ${noun} must pass adjacent to the pedestrian to strike with ${blades}.`);
  }
  if (!heightsTouch(source, target)) throw new Error("This pedestrian is up a climb, above the blades.");
  const speed = Math.abs(actor.system.speed);
  if (speed < 20) {
    throw new Error(`${cycle ? "Cycle" : "Body"} blades require at least 20 mph to inflict damage on an adjacent pass.`);
  }
  const check = await roll("1d6");
  state.cycleBladePasses = [...(state.cycleBladePasses ?? []), passKey];
  const outcome = cycleBladeOutcome({speed, die: check.total, ram: false, ruleset: activeRuleset(state)});
  if (!outcome.hit) {
    await saveEncounter(state);
    return `${actor.name} ${blades} -> ${target.name ?? target.actor.name}: 1d6 = ${check.total} (miss).`;
  }
  state.pending.push({
    actorUuid: target.actor.uuid,
    amount: outcome.damage,
    dice: [],
    vehicleEffect: "full",
    cause: blades
  });
  await saveEncounter(state);
  const control = await applyControl(actor, outcome.hazard, 2, state, travelHeadingOf(first, actor.system.speed));
  return `${actor.name} ${blades} -> ${target.name ?? target.actor.name}: 1d6 = ${check.total} (hit); ${outcome.damage} damage queued for phase end (D2 hazard)${control ? `; ${control}` : ""}.`;
}
