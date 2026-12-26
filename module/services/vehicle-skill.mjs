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
// The working vehicles this person is at the controls of.
function drivenVehicles(person,state) {
  if(representedOnFoot(person.system,Boolean(state?.active&&state.participants?.includes(person.uuid))))return [];
  const seated=person.system.seatedVehicle;
  return game.actors.filter(actor=>actor.type==="vehicle"&&!actor.system.destroyed&&controllerId(actor.system)===person.id&&(!seated||seated===actor.uuid));
}
// `given`: a chosen vehicle's UUID, "none", or null for the one being driven: in an encounter, the one taking part.
export function vehicleSkillChoice(person,skill,given,state) {
  if(given==="none")return {reason:"no vehicle counted"};
  const all=drivenVehicles(person,state).filter(vehicle=>vehicleSkill(vehicle.system.design)===skill);
  if(given) {
    const vehicle=all.find(entry=>entry.uuid===given);
    if(!vehicle)throw new Error(`${person.name} is not driving that vehicle with this skill. Choose another.`);
    return terms(vehicle);
  }
  const present=state?.active?all.filter(vehicle=>state.participants.includes(vehicle.uuid)):[],list=present.length?present:all;
  if(!list.length)return {reason:"not driving a vehicle"};
  if(list.length>1)throw new Error(`${person.name} is the driver of several vehicles (${list.map(vehicle=>vehicle.name).join(", ")}). Choose the vehicle for this roll.`);
  return terms(list[0]);
}
// The sheet's choices.
export const skillVehicleOptions=(person,state)=>VEHICLE_SKILLS.flatMap(skill=>drivenVehicles(person,state).filter(vehicle=>vehicleSkill(vehicle.system.design)===skill)).map(vehicle=>{const {handlingClass,modifier}=terms(vehicle);return {value:vehicle.uuid,name:vehicle.name,handlingClass,modifier:`${modifier>0?"+":""}${modifier}`};});
