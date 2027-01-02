// SPDX-License-Identifier: GPL-3.0-only
// The checks the grenade throw, timer and hand-held launcher services make
// from the character, its items, the encounter and the recorded vehicle
// seats alone, in the services' order. The services raise their refusals
// through these, and the character sheet explains the same refusals in
// advance. The target, range, arc, chosen delay, token and unfinished
// movement are checked only when a command is sent.
import {conscious,controlsAvailable} from "./personal-effects.mjs";
import {representedOnFoot,resting} from "./pedestrians.mjs";
import {phaseStamp} from "./hazards.mjs";
import {HAND_GRENADE_BLASTS} from "./grenade-payloads.mjs";
import {personalLoad} from "./personal-equipment.mjs";
import {attachedUnderRifle,underRifleItem} from "./gyrosluggers.mjs";
import {personalCarryLimit} from "./personal-armor.mjs";
import {launcherSpare,personalLauncherItem,personalLauncherLimits,personalLauncherRounds} from "./personal-grenade-launcher.mjs";
import {tripodLauncherItem,tripodLauncherMagazineItem} from "./personal-tripods.mjs";
import {personalFiringVehicles} from "./personal-readiness.mjs";
import {limpetMineItem,limpetThrowable} from "./personal-explosives.mjs";

// Concussion, flash, tear gas and foam (#19 slices 1 to 4) and Dueltrack's fire bomb are applied automatically.
export const GRENADE_PAYLOADS=Object.freeze(["smoke","paint","burningOil","inert",...HAND_GRENADE_BLASTS,"concussion","flash","irritant","foam","fireBomb"]);
const turnKey=state=>`${state.id}:${state.turn}`;

// The encounter checks shared by on-foot personal equipment actions
// (personalEquipmentContext), after ownership and the phase key. With
// `allowSeated`, a seated character's vehicle is checked by the caller.
export function equipmentContextRefusal(system,state,{participant,checkAction=true,allowSeated=false}) {
  const ped=system.pedestrian??{};
  if(!conscious(system)||system.boarding?.encounter||system.personalOperation?.encounter||resting(ped)||ped.standingUntil>phaseStamp(state)||["sprint","crawl"].includes(ped.pace))return "Finish the pending action, sprint, crawl, standing or rest before changing backpack equipment.";
  if(checkAction&&system.lastFired===turnKey(state))return "This character has already used this turn's firing action.";
  if(!representedOnFoot(system,participant))return allowSeated?null:"This backpack workflow requires an on-foot participant; arrange vehicle-floor storage between encounters.";
  if(!participant)return "Include this pedestrian in the encounter.";
  return null;
}

// Whether a pending personal operation takes a driver away from the controls.
// Setting a grenade timer does not (Sacha, 2026-12-23, #17): it costs the
// driver's firing action for the turn, not control of the vehicle. Every other
// operation keeps the busy-crew rule, and the timer setting still blocks
// everything else that needs the character's action or hands.
export const operationBlocksDriving=system=>Boolean(system?.personalOperation?.encounter)&&system.personalOperation.kind!=="grenadeSetting";

// A grenade (or a limpet mine, which can be thrown like an explosive grenade without sticking; Compendium p. 46)
// that can be thrown or have its timer set.
export function grenadeItemRefusal(item) {
  const data=item?.system;
  if(limpetMineItem(item)&&!limpetThrowable(item))return "Heavy limpet mines must be emplaced by hand and cannot be thrown as grenades.";
  if(!["personalGrenade","personalLimpetMine"].includes(data?.kind)||!GRENADE_PAYLOADS.includes(data.grenadeType)||data.storedIn||data.charges.value!==1||data.durability.value<=0||(data.quantity??1)!==1)return "Choose an available individual retrieved grenade with a supported payload.";
  return null;
}

// The one encounter vehicle a seated character occupies, or the refusal.
export function occupiedVehicleRefusal(person,state,actors,purpose) {
  const vehicles=personalFiringVehicles(person,state,actors);
  if(vehicles.length!==1)return {refusal:`Record this character's occupied vehicle before ${purpose}.`};
  const carrier=vehicles[0];
  if(carrier.system.destroyed)return {refusal:"Resolve escape from the destroyed vehicle first."};
  return {refusal:null,carrier,role:carrier.system.crew.find(member=>member.actorId===person.id)?.role??"sidecarPassenger"};
}

// Throwing from an occupied vehicle (Classic p. 35), up to the chosen grenade.
// `local` is the carrier's turn state.
export function vehicleThrowRefusal(person,state,actors,localOf) {
  return vehicleAimRefusal(person,state,actors,localOf,"throwing a grenade");
}
// Firing a hand-held launcher from an occupied vehicle (Classic p. 34), up to
// the launcher itself. `checkAction` is false once the shot has spent the action.
export function vehicleLauncherRefusal(person,state,actors,localOf,{checkAction=true}={}) {
  return vehicleAimRefusal(person,state,actors,localOf,"firing a grenade launcher",checkAction);
}
function vehicleAimRefusal(person,state,actors,localOf=carrier=>carrier.system.turnState??{},act,checkAction=true) {
  const system=person.system;
  if(!controlsAvailable(system))return "This character cannot operate weapon controls.";
  if(system.personalOperation?.encounter||system.boarding?.encounter)return `Finish the pending action before ${act}.`;
  if(checkAction&&system.lastFired===turnKey(state))return "This character has already used this turn's firing action.";
  const {refusal,carrier}=occupiedVehicleRefusal(person,state,actors,`${act} from it`);
  if(refusal)return refusal;
  const local=localOf(carrier)??{};
  if(local.specialAimBlocked&&carrier.system.speed!==0)return "This maneuver prevents aimed fire until the vehicle stops.";
  if(local.firePenalty===null)return "The crash prevents aimed fire this turn.";
  return null;
}

// Setting a timer in an occupied vehicle (Classic p. 34), up to the chosen grenade.
export function vehicleTimerRefusal(person,state,actors) {
  const system=person.system;
  if(!controlsAvailable(system))return "This character cannot operate weapon controls.";
  if(system.personalOperation?.encounter||system.boarding?.encounter||resting(system.pedestrian??{}))return "Finish the pending action or rest before setting a grenade timer.";
  if(system.lastFired===turnKey(state))return "This character has already used this turn's firing action.";
  // Drivers may set one in combat (Sacha, 2026-12-23).
  return occupiedVehicleRefusal(person,state,actors,"setting a grenade timer in it").refusal;
}

// A hand-held grenade launcher, or a vehicle's on a tripod, that can be loaded or fired.
export function launcherItemRefusal(item) {
  if(!(personalLauncherItem(item)||tripodLauncherItem(item))||item.type!=="weapon")return "Choose a hand-held grenade launcher.";
  return launcherRecordRefusal(item,"launcher");
}
// A launcher or one of its spare clips or magazines, to load between encounters.
export function launcherLoadRefusal(item) {
  return launcherSpare(item)?launcherRecordRefusal(item,tripodLauncherMagazineItem(item)?"magazine":"clip"):launcherItemRefusal(item);
}
function launcherRecordRefusal(item,noun) {
  if(item.system.storedIn)return `Retrieve this ${noun} from its container first.`;
  if((item.system.quantity??1)!==1)return `Use individual ${noun} records.`;
  if(item.system.durability.value<=0)return `The ${noun} is destroyed.`;
  return null;
}
// The launcher's own firing checks after the encounter checks. A load that
// cannot be read and the record limits and rounds checks throw their own errors.
// `foot`: the shooter is on foot; `role`: the crew role of one who is aboard. A
// tripod's launcher needs it deployed on foot and a tripod gunner aboard (pp. 46-47).
export function launcherFiringRefusal(system,items,item,{foot=true,role=""}={}) {
  if(!controlsAvailable(system))return "This character cannot operate weapon controls.";
  const limit=personalCarryLimit(system);
  if(personalLoad(items,limit)>limit)return `Reduce this loadout to ${limit} GE before firing.`;
  const refusal=launcherItemRefusal(item);if(refusal)return refusal;
  if(underRifleItem(item)&&!attachedUnderRifle(item,items))return "Attach this under-rifle weapon to a rifle or rocket-shell pistol first.";
  if(tripodLauncherItem(item)) {
    if(foot&&item.system.wearMode!=="laidDown")return "Deploy the tripod weapon before firing.";
    if(!foot&&role!=="tripodGunner")return "A normal passenger cannot operate a tripod weapon in a vehicle; assign a dedicated three-space tripod gunner.";
    if(!foot&&(item.system.wearMode!=="carried"||item.system.storagePose?.scene))return "Pick up this ground-deployed tripod before operating it from a vehicle.";
  }
  personalLauncherLimits(item.system);personalLauncherRounds(item.system);
  return null;
}
