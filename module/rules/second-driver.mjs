// SPDX-License-Identifier: GPL-3.0-only
// A second driver position (Compendium, second edition, 1990, p. 89; issue #27): one gunner's station also has the
// vehicle's controls. Who has the controls is kept with the substitute driver's record (substitute-driver.mjs), as seat
// "backup". Pure helpers only; our readings are in docs/rules-sources.md.
import {substituteOf} from "./substitute-driver.mjs";

export const SECOND_DRIVER="secondDriver";
const data=item=>item.system??item;
const fitted=items=>items.filter(item=>data(item).kind===SECOND_DRIVER&&data(item).location!=="cargo");
export const secondDriver=items=>fitted(items)[0]??null;
const gunners=crew=>(crew??[]).filter(member=>member?.role==="gunner"&&member.actorId).map(member=>member.actorId);
// The gunner at that station: the one it is assigned to, or the vehicle's only gunner.
export function secondDriverId(items,crew) {
  const unit=secondDriver(items),able=gunners(crew);
  if(!unit)return "";
  const assigned=data(unit).assignedCrew;
  return able.includes(assigned)?assigned:able.length===1?able[0]:"";
}

export function secondDriverErrors(items,{crew=1,gunners:count=0}={}) {
  const units=fitted(items);
  if(!units.length)return [];
  const errors=[];
  if(units.reduce((sum,item)=>sum+(data(item).quantity??1),0)>1)errors.push("A vehicle takes one second driver position.");
  if(crew-count<1)errors.push("A second driver position needs a vehicle with a driver.");
  else if(count<1)errors.push("A second driver position goes at a gunner's station: the vehicle has no gunner.");
  return errors;
}

// Between encounters: whose station it is.
export function planSecondDriver(items,crew,{itemId,person}={}) {
  const unit=fitted(items).find(item=>(item.id??item._id)===itemId);
  if(!unit)throw new Error("Choose an installed second driver position.");
  if(!gunners(crew).includes(person))throw new Error("Choose one of this vehicle's gunners.");
  return {unit,person,update:{"system.assignedCrew":person}};
}

// What this person's switch would do: {substitute}, the record to keep (null: the driver's own seat), or {refusal}.
// The driver's own seat always wins, even with the switch at the gunner's station shot away.
export function driverSwitch(items,vehicle,person) {
  const held=substituteOf(vehicle),driver=(vehicle.crew??[]).find(member=>member?.role==="driver")?.actorId;
  const unit=secondDriver(items);
  if(person&&person===driver&&held?.seat==="backup")return {substitute:null};
  if(!unit)return {refusal:"This vehicle has no second driver position."};
  if(person&&person===driver)return {refusal:held?"A substitute driver has the controls.":"The driver's own seat already has the controls."};
  if(!person||person!==secondDriverId(items,vehicle.crew))return {refusal:"Choose the driver, or the gunner at the second driver position."};
  if(held?.seat==="backup"&&held.person===person)return {refusal:"The second driver position already has the controls."};
  if(!(data(unit).durability?.value>0))return {refusal:"The switch at the gunner's station is destroyed."};
  return {substitute:{person,seat:"backup"}};
}
