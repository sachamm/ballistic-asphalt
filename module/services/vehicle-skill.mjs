// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 39: which vehicle a roll against a vehicle skill is made with, and what its handling class adds.
import {VEHICLE_SKILLS,vehicleSkillModifier} from "../rules/characters.mjs";
import {representedOnFoot} from "../rules/pedestrians.mjs";
import {controllerId} from "../rules/substitute-driver.mjs";
import {vehicleSkill} from "../rules/vehicles.mjs";

// The vehicle's own handling class: what an untrained driver takes off it is not counted, because the skill roll
// already has its own penalty for that.
const ownHandlingClass=vehicle=>vehicle.system.handlingClass+(vehicle.system.turnState?.driverPenalty??0);
const terms=vehicle=>{const handlingClass=ownHandlingClass(vehicle);return {vehicle,handlingClass,modifier:vehicleSkillModifier(handlingClass)};};
// The working vehicles this skill drives that this person is at the controls of. In an encounter, only the ones taking
// part when there are any.
function drivenVehicles(person,skill,state) {
  if(representedOnFoot(person.system,Boolean(state?.active&&state.participants?.includes(person.uuid))))return [];
  const seated=person.system.seatedVehicle;
  // An unlinked counter's vehicle is a participant that game.actors leaves out.
  const fighting=state?.active?(state.participants??[]).map(uuid=>globalThis.foundry?.utils?.fromUuidSync?.(uuid)):[];
  const all=[...new Set([...game.actors,...fighting])].filter(actor=>actor?.type==="vehicle"&&vehicleSkill(actor.system.design)===skill&&!actor.system.destroyed&&controllerId(actor.system)===person.id&&(!seated||seated===actor.uuid));
  const present=state?.active?all.filter(vehicle=>state.participants?.includes(vehicle.uuid)):[];
  return present.length?present:all;
}
// `given`: a chosen vehicle's UUID, "none", or null for the one being driven.
export function vehicleSkillChoice(person,skill,given,state) {
  if(given==="none")return {reason:"no vehicle counted"};
  const list=drivenVehicles(person,skill,state);
  if(given!==null) {
    const vehicle=list.find(entry=>entry.uuid===given);
    if(!vehicle)throw new Error(`${person.name} is not driving that vehicle with this skill. Choose another.`);
    return terms(vehicle);
  }
  if(!list.length)return {reason:"not driving a vehicle"};
  if(list.length>1)throw new Error(`${person.name} is the driver of several vehicles (${list.map(vehicle=>vehicle.name).join(", ")}). Choose the vehicle for this roll.`);
  return terms(list[0]);
}
// The sheet's choices.
export const skillVehicleOptions=(person,state)=>VEHICLE_SKILLS.flatMap(skill=>drivenVehicles(person,skill,state)).map(vehicle=>{const {handlingClass,modifier}=terms(vehicle);return {value:vehicle.uuid,name:vehicle.name,handlingClass,modifier:`${modifier>0?"+":""}${modifier}`};});
