// SPDX-License-Identifier: GPL-3.0-only
// Remedies name a necessary condition or a fact the rules compute; they never
// promise that the command becomes legal, because later checks may still refuse.
// Read-side explanations for encounter-time utility commands: choosing a
// weapon's magazine feed, using a carried portable extinguisher and the seated
// driver's ignition. These run the same checks and leaf rules as the magazine,
// portable extinguisher and ignition services, in the same order, for checks
// that do not depend on the chosen target token or unfinished movement. The
// services stay authoritative; this never permits or blocks a command.
import {conscious,controlsAvailable} from "./personal-effects.mjs";
import {magazineFeeds,selectMagazine} from "./ammunition.mjs";
import {representedOnFoot,resting} from "./pedestrians.mjs";
import {phaseStamp} from "./hazards.mjs";
import {installedWorking} from "./equipment.mjs";
import {motiveSupply} from "./gasoline.mjs";
import {cycleDown,FALLEN_REASON} from "./fallen-cycle.mjs";

const blocker=(reason,remedy="")=>({reason,remedy});

// Returns null when choosing any feed other than the current one is allowed,
// or {reason, remedy, all} for the refusal every other feed would receive;
// `all` marks refusals that apply to the current feed as well.
// Selecting the current feed again is always accepted, and a weapon with one
// feed has no other feed to choose. `weapon` is an item (plain object with
// `type` and `system`) and `vehicle` its vehicle's system data.
export function otherFeedBlocker({weapon,vehicle}) {
  const every=(reason,remedy="")=>({...blocker(reason,remedy),all:true});
  if(vehicle?.destroyed)return every("This vehicle is destroyed.");
  if(weapon?.type!=="weapon")return every("Choose an installed weapon.");
  const data=weapon.system;
  if(data.durability.value<=0)return every("The weapon is destroyed.","A feed choice needs a working weapon; repair happens between encounters.");
  if(data.kind==="laser"||data.disposable||data.rocketMagazine)return every("This weapon does not support magazine hardware.");
  const feeds=magazineFeeds(data),current=data.selectedMagazine??"";
  // Every feed other than the current one meets the same checks, so the
  // first such feed stands for all of them.
  const other=feeds.find(feed=>feed.id!==current);
  if(!other)return null;
  try{selectMagazine(data,other.id,{encounterActive:true});}
  catch(error){
    if(error?.constructor!==Error)throw error;
    return blocker(error.message,feedRemedy(error.message));
  }
  return null;
}

function feedRemedy(message) {
  if(/automatic/.test(message))return "When the current magazine empties, the weapon moves on to the next loaded feed in its programmed order.";
  if(/selector/.test(message))return "Changing feeds needs an empty current magazine or a magazine selector, installed between encounters.";
  return "";
}

const turnKey=state=>`${state.id}:${state.turn}`;

// Returns null when no character- or extinguisher-level rule blocks Use
// extinguisher on target, or {reason, remedy}. The target, reach, walls and
// unfinished movement are checked when the command is sent. `person` is the
// character actor and `item` the carried extinguisher.
export function portableExtinguisherBlocker({person,item,state}) {
  const system=person.system,ped=system.pedestrian??{};
  if(!controlsAvailable(system)||system.boarding?.encounter||system.personalOperation?.encounter||resting(ped)||ped.standingUntil>phaseStamp(state))
    return blocker("This character is incapacitated or busy with another action.","Using it needs a character who can act, with no pending action, standing or rest.");
  if(system.lastFired===turnKey(state))return blocker("This character has already used this turn's firing action.","Using it needs this character's firing action, which renews next turn.");
  const data=item?.system;
  if(data?.kind!=="personalExtinguisher"||!data.personal||data.durability.value<=0||(data.quantity??1)!==1)return blocker("Choose an available carried portable extinguisher.");
  if(data.charges.value<=0)return blocker("This portable extinguisher is empty.","Using it needs a refill, done between encounters ($20).");
  return null;
}

// The one encounter vehicle whose crew or attached sidecar seat this seated
// character holds, limited to the recorded seated vehicle, or null. Ignition
// explanations describe targeting this vehicle only. `actors` is the world's
// actor list.
export function occupiedEncounterVehicle({person,state,actors=[]}) {
  if(representedOnFoot(person.system,state.participants.includes(person.uuid)))return null;
  const inSidecar=other=>Boolean(other.system.design?.sidecar&&other.system.sidecar?.attached&&other.system.sidecar?.passengerId===person.id);
  const vehicles=actors.filter(other=>other?.type==="vehicle"&&state.participants.includes(other.uuid)&&(other.system?.crew?.some(member=>member.actorId===person.id)||inSidecar(other))&&(!person.system.seatedVehicle||person.system.seatedVehicle===other.uuid));
  return vehicles.length===1?vehicles[0]:null;
}

// Returns null when no rule blocks Start (start=true) or Switch off
// (start=false) when this seated character targets `vehicle`, the vehicle
// occupiedEncounterVehicle returned, or {reason, remedy}. Ownership of the
// targeted token is checked when the command is sent.
export function ignitionBlocker({person,vehicle,state,start}) {
  const system=person.system;
  if(!conscious(system))return blocker("This character cannot act.","Ignition needs a conscious character.");
  if(system.boarding?.encounter)return blocker("Finish the pending door or boarding action first.","Ignition needs that action complete.");
  if(system.personalOperation?.encounter)return blocker("Finish the pending personal equipment action before a door or seat action.","Ignition needs that action complete.");
  if(resting(system.pedestrian??{})||system.pedestrian?.standingUntil>phaseStamp(state))return blocker("Finish resting or standing before boarding actions.","Ignition needs the rest or standing complete.");
  const data=vehicle.system;
  if(data.destroyed||data.speed!==0)return blocker("Use a stationary vehicle for boarding and door actions.",data.destroyed?"":"Ignition needs the vehicle stopped.");
  if(!controlsAvailable(system))return blocker("This character cannot operate vehicle controls.","Ignition needs a character who is not stunned.");
  if(data.crew.find(member=>member.actorId===person.id)?.role!=="driver")return blocker("The seated driver operates ignition.");
  if(!start)return null;
  if(cycleDown(data.turnState))return blocker(FALLEN_REASON);
  if(data.ignition?.running!==false)return blocker("The vehicle is already running.","Starting needs the vehicle switched off.");
  if(data.ignition?.operation?.encounter)return blocker("The vehicle is already starting.","A start completes fifteen phases after it began.");
  if(!installedWorking(vehicle.items.contents??vehicle.items,"plant")||motiveSupply(data,vehicle.items.contents??vehicle.items)<=0)return blocker("Starting requires an operational power unit with fuel.");
  return null;
}
