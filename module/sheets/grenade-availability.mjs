// SPDX-License-Identifier: GPL-3.0-only
// View-only explanations for a character's grenade controls during an
// encounter: Set grenade timer and Throw / place grenade on each grenade, and
// Fire grenade launcher on a hand-held launcher. Each sentence is the
// service's own refusal, from the shared checks in rules/grenade-readiness,
// in the dispatcher's and services' order. The commands stay enabled; the
// services check everything again when one is sent, including unfinished
// movement, the token, the target square, range and arc, and the chosen delay.
import {weaponUseRefusal} from "../rules/weapon-use.mjs";
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {representedOnFoot} from "../rules/pedestrians.mjs";
import {activeRuleset} from "../services/ruleset.mjs";
import {stampLabel} from "./ruleset-view.mjs";
import {personalLauncherItem} from "../rules/personal-grenade-launcher.mjs";
import {tripodLauncherItem} from "../rules/personal-tripods.mjs";
import {equipmentContextRefusal,grenadeItemRefusal,occupiedVehicleRefusal,vehicleThrowRefusal,vehicleTimerRefusal,vehicleLauncherRefusal,launcherFiringRefusal} from "../rules/grenade-readiness.mjs";

const NO_CONTROLS="This character cannot operate weapon controls.";
const LAUNCHER_FIRED="This launcher has already fired this turn.";

// Malformed records (an unreadable load or launcher record) are reported by
// the service when a command is sent; they get no explanation here.
function quietly(explain) {
  try{return explain()??"";}catch{return "";}
}

// The carrier's crash and maneuver limits are read from its saved turn state,
// as the service's per-phase copy of it carries them unchanged.
function grenadeRefusal(person,item,state,actors,action) {
  const system=person.system,participant=Boolean(state.participants?.includes(person.uuid));
  const weapons=weaponUseRefusal(system);if(weapons)return weapons;
  if(!representedOnFoot(system,participant))return (action==="throw"?vehicleThrowRefusal(person,state,actors):vehicleTimerRefusal(person,state,actors))??grenadeItemRefusal(item);
  return equipmentContextRefusal(system,state,{participant})??(controlsAvailable(system)?null:NO_CONTROLS)??grenadeItemRefusal(item);
}

function launcherRefusal(person,item,state,actors) {
  const system=person.system,participant=Boolean(state.participants?.includes(person.uuid));
  const weapons=weaponUseRefusal(system);if(weapons)return weapons;
  const foot=representedOnFoot(system,participant),aboard=()=>foot?"":occupiedVehicleRefusal(person,state,actors,"firing a grenade launcher from it").role;
  return (foot?equipmentContextRefusal(system,state,{participant}):vehicleLauncherRefusal(person,state,actors))??launcherFiringRefusal(system,person.items?.contents??person.items??[],item,{foot,role:aboard()})??(item.system.lastFired===`${state.id}:${state.turn}`?LAUNCHER_FIRED:null);
}

// The explanations for one personal equipment row. `actors` is the world's
// actor list, for the recorded vehicle seats. `shown` says which controls the
// row renders; hidden controls get no explanation.
export function grenadeRowHelp({sheetId,person,item,state,actors=[],shown={grenade:true,launcher:true}}) {
  const help={throwUnavailable:"",timerUnavailable:"",launcherFireUnavailable:"",throwHelpId:`${sheetId}-grenade-throw-unavailable-${item.id}`,timerHelpId:`${sheetId}-grenade-timer-unavailable-${item.id}`,launcherFireHelpId:`${sheetId}-launcher-fire-unavailable-${item.id}`};
  if(!state?.active)return help;
  if(item.system?.kind==="personalGrenade"&&shown.grenade) {
    help.throwUnavailable=quietly(()=>grenadeRefusal(person,item,state,actors,"throw"));
    help.timerUnavailable=quietly(()=>grenadeRefusal(person,item,state,actors,"timer"));
  }
  if((personalLauncherItem(item)||tripodLauncherItem(item))&&shown.launcher)help.launcherFireUnavailable=quietly(()=>launcherRefusal(person,item,state,actors));
  return help;
}

// Live grenades lying inside the vehicle this character occupies (a natural 2
// or 3 on a throw from it), each with Throw grenade out's explanation: the
// dispatcher's weapon check, then the vehicle throw checks the service makes.
export function insideGrenadeRows({sheetId,person,state,actors=[]}) {
  if(!state?.active||person?.type!=="driver"||representedOnFoot(person.system,Boolean(state.participants?.includes(person.uuid))))return [];
  const carrier=quietly(()=>occupiedVehicleRefusal(person,state,actors,"throwing a grenade out of it").carrier);
  if(!carrier?.uuid)return [];
  return (state.grenades??[]).filter(grenade=>grenade.insideVehicle&&grenade.insideVehicle===carrier.uuid).map(grenade=>({id:grenade.id,label:`Live ${grenade.type} grenade inside ${carrier.name}; ${grenade.fuse==="impact"?"impact fuse":grenade.fuse==="radio"?"radio trigger":`timer ends ${stampLabel(grenade.detonatesAt,activeRuleset(state))}`}`,
    helpId:`${sheetId}-grenade-out-unavailable-${grenade.id.replace(/[^A-Za-z0-9_-]/g,"-")}`,unavailable:quietly(()=>weaponUseRefusal(person.system)??vehicleThrowRefusal(person,state,actors))}));
}

// Live timed grenades within a pedestrian's reach (liveGrenadeChoices), each
// with Pick up and throw's explanation: the dispatcher's weapon check, then
// the on-foot equipment checks and weapon controls the service makes.
export function liveGrenadeRows({sheetId,person,state,grenades=[]}) {
  if(!state?.active||person?.type!=="driver")return [];
  const participant=Boolean(state.participants?.includes(person.uuid));
  if(!representedOnFoot(person.system,participant))return [];
  const unavailable=quietly(()=>weaponUseRefusal(person.system)??equipmentContextRefusal(person.system,state,{participant})??(controlsAvailable(person.system)?null:NO_CONTROLS));
  return grenades.map(grenade=>({id:grenade.id,label:`Live ${grenade.type} grenade in reach; timer ends ${stampLabel(grenade.detonatesAt,activeRuleset(state))}`,helpId:`${sheetId}-grenade-pick-up-unavailable-${grenade.id.replace(/[^A-Za-z0-9_-]/g,"-")}`,unavailable}));
}
