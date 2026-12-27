// SPDX-License-Identifier: GPL-3.0-only
// One shared check for commands that use a weapon. The dispatcher calls it
// before any command runs, so a condition that forbids all weapon use (such
// as carrying an obstacle) is enforced in one place for every weapon
// command, on foot and aboard a vehicle. Pure helpers only; no Foundry globals.
import {carryingWeaponRefusal} from "./obstacle-carrying.mjs";
import {inBunker,BUNKER_REFUSAL} from "./arena-walls.mjs";

// Every command that fires, throws, strikes with or aims a weapon.
// tests/weapon-use.test.mjs requires every dispatcher action to be
// classified, so a new attack command can't skip the guard.
export const WEAPON_ACTIONS=Object.freeze(["fireNaval","attack","automatic","bladeParry","switchBumper","switchSeeker","operateChute","moveWeaponCover","areaSweep","assignAiming","detonateMines","dropCarriedHazard","emplaceExplosive","emplaceLimpetBeacon","fireGrenadeLauncher","fireGyroslugger","firePersonalGrenadeLauncher","fireRifleGrenade","attachRifleGrenade","removeRifleGrenade","fireTripod","meleeAttack","personalAttack","personalFlare","setGrenadeTimer","shootCeiling","throwGrenade","throwOutGrenade","pickUpGrenade","toggleFoldingStock","toggleLimpetBeacon","aimLaserScope","triggerPedestrianDischarger","triggerPlunger","radioSignal"]);

// Conditions that stop a person using any weapon: each takes the person's
// system data and returns a refusal or null. Rules that add such a condition
// add its check here.
// Classic p. 23: a carrier's hands hold the obstacle.
// Classic p. 5: a pedestrian in a bunker is out of the event (on foot only; the record is cleared with their cover).
const bunkerWeaponRefusal=system=>system?.onFoot!==false&&inBunker(system)?BUNKER_REFUSAL:null;
const CHECKS=Object.freeze([carryingWeaponRefusal,bunkerWeaponRefusal]);

// The first refusal for this person's weapon use, or null.
export function weaponUseRefusal(system,checks=CHECKS) {
  for(const check of checks){const refusal=check(system);if(refusal)return refusal;}
  return null;
}

// The person whose hands use the weapon: the acting character, or for a
// vehicle the selected crew member (else its driver). `actors` resolves ids.
export function weaponUser(actor,payload,actors) {
  if(actor?.type!=="vehicle")return actor??null;
  const id=payload?.person||actor.system?.guidance?.operatorId||actor.system?.crew?.find(member=>member.role==="driver")?.actorId;
  return id?actors?.get(id)??null:null;
}

// Throws the refusal when `action` uses a weapon that this person may not
// use. Switching automatic fire off is not weapon use.
export function assertMayUseWeapons(actor,action,payload={},{actors,refusal=weaponUseRefusal}={}) {
  if(!WEAPON_ACTIONS.includes(action)||!actor)return;
  if(["switchBumper","switchSeeker"].includes(action)&&payload.armed===false)return;
  if(action==="automatic"&&actor.items?.get(payload.itemId)?.system?.automatic)return;
  const person=weaponUser(actor,payload,actors);
  const reason=person?.type==="driver"?refusal(person.system):null;
  if(reason)throw new Error(reason);
}
