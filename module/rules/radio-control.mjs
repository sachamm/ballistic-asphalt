// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990), pp. 90-91. Distances are tabletop inches.
import {representedOnFoot} from "./pedestrians.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {finite} from "./validation.mjs";

export const RADIO_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:90});
export const GUIDANCE_SOURCE=Object.freeze({...RADIO_SOURCE,page:91});
const ready=item=>(item.system.quantity??1)===1&&item.system.durability?.value>0&&!item.system.dropped;
export const carriedRadio=(items,kind)=>items.find(item=>item.system.personal&&item.system.kind===kind&&
  !item.system.storedIn&&ready(item)&&(kind!=="radioDetonator"||item.system.charges?.value===1));
export const guidanceSet=(items,kind)=>items.find(item=>item.system.kind===kind&&item.system.location!=="cargo"&&
  !item.system.onSidecar&&ready(item));

export const guidanceModifier=system=>system?.guidance?.senderId?-3:0;

// P phases per second. Keep fractions in units of 1 / (3600 * P).
export function guidanceTick(prior,rate,{ruleset=CLASSIC_RULESET}={}) {
  const perHour=3600*phasesPerTurn(ruleset);
  const value=finite(prior,"Remote equipment remainder",{integer:true,min:0,max:perHour-1})+rate;
  return {units:Math.floor(value/perHour),remainder:value%perHour};
}
export function operatorCounter(person,state,actors) {
  if(representedOnFoot(person.system,state.participants.includes(person.uuid)))return person;
  const seats=actors.filter(a=>a.type==="vehicle"&&state.participants.includes(a.uuid)&&!a.system.destroyed&&
    (!person.system.seatedVehicle||person.system.seatedVehicle===a.uuid)&&a.system.crew.some(member=>member.actorId===person.id));
  return seats.length===1?seats[0]:null;
}

export function radioRoll(distance,total) {
  const penalty=Math.floor(finite(distance,"Signal distance",{min:0})/20);
  const needed=4+penalty;
  return {needed,penalty,hit:finite(total,"Signal roll",{integer:true,min:2,max:12})>=needed};
}
export function radioAttempts(state,key) {
  const recent=(state.radioAttempts??[]).filter(entry=>entry.turn+2>state.turn);
  if(recent.some(entry=>entry.key===key))throw new Error("Leave a full turn before retrying this receiver.");
  return [...recent,{key,turn:state.turn}];
}
