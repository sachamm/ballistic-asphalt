// SPDX-License-Identifier: GPL-3.0-only
// Putting a body in a body-freezing unit and taking it out, between encounters (body-freezer.mjs has the rules).
import {BODY_WEIGHT,bodyFreezers,frozenBody,planFreezeBody,planThawBody} from "../rules/body-freezer.mjs";
import {medicalStatus} from "../rules/medical.mjs";
import {confirmedWrite} from "./evening-out.mjs";

const aboard=(vehicle,id)=>(vehicle.system.crew??[]).some(member=>member.actorId===id)||vehicle.system.sidecar?.passengerId===id;
const holderOf=(vehicle,id)=>game.actors.find(other=>other.type==="vehicle"&&other.id!==vehicle.id&&(aboard(other,id)||other.items.contents.some(item=>frozenBody(item)===id)))?.name??"";
// A body in a unit takes no seat until it is taken out.
export function requireNotFrozen(person) {
  const holder=game.actors.find(vehicle=>vehicle.type==="vehicle"&&vehicle.items.contents.some(item=>frozenBody(item)===person.id));
  if(holder)throw new Error(`${person.name}'s body is in a body-freezing unit on ${holder.name}. Take it out first.`);
}
const nameOf=id=>game.actors.get(id)?.name??"someone no longer on record";

export async function freezeBody(actor,payload,state,user,{designFor}) {
  if(state.active)throw new Error("Put a body in the unit between encounters.");
  if(actor.type!=="vehicle"||actor.system.destroyed)throw new Error("Choose a vehicle with a body-freezing unit.");
  const person=game.actors.get(payload.person);
  if(!person||person.type!=="driver"||!person.testUserPermission(user,"OBSERVER"))throw new Error("Choose an accessible driver record.");
  const {unit,update}=planFreezeBody(actor.items.contents,person,{itemId:payload.itemId,holder:holderOf(actor,person.id)});
  const seated=aboard(actor,person.id),stats=designFor(actor);
  // A trailer has no maximum load of its own.
  if(!seated&&stats.maxLoad>0&&stats.weight+BODY_WEIGHT>stats.maxLoad)throw new Error(`The body would take the vehicle over its maximum load (${stats.weight+BODY_WEIGHT} lb > ${stats.maxLoad} lb).`);
  // The seat is given up in the same write.
  const changes={items:[update],...(seated?{"system.crew":actor.system.crew.filter(member=>member.actorId!==person.id).map(member=>({...member.toObject?.()??member}))}:{}),...(actor.system.sidecar?.passengerId===person.id?{"system.sidecar.passengerId":""}:{})};
  const {saved,error}=await confirmedWrite(()=>actor.update(changes),()=>frozenBody(actor.items.get(unit.id))===person.id&&!aboard(actor,person.id));
  if(!saved)throw new Error(`${unit.name}: the body was not saved in it; nothing changed.${error?` ${error.message}`:""}`);
  return `${person.name}'s body is in ${unit.name} on ${actor.name}.`;
}
export async function thawBody(actor,payload,state) {
  if(state.active)throw new Error("Take a body out of the unit between encounters.");
  const {unit,person,update}=planThawBody(actor.items.contents,payload);
  const {saved,error}=await confirmedWrite(()=>actor.update({items:[update]}),()=>!frozenBody(actor.items.get(unit.id)));
  if(!saved)throw new Error(`${unit.name}: the body is still in it.${error?` ${error.message}`:""}`);
  return `${nameOf(person)}'s body was taken out of ${unit.name}.`;
}

export function bodyFreezerPanel(vehicle,user=game.user) {
  const units=bodyFreezers(vehicle.items.contents);
  if(!units.length)return null;
  const held=new Set(units.map(frozenBody).filter(Boolean));
  const people=game.actors.filter(actor=>actor.type==="driver"&&!held.has(actor.id)&&actor.testUserPermission(user,"OBSERVER")&&medicalStatus(actor.system.health.value,actor.system.medical)==="Dead").map(actor=>({value:actor.id,label:actor.name}));
  return {units:units.map(unit=>{
    const working=unit.system.durability.value>0,body=frozenBody(unit);
    return {id:unit.id,name:unit.name,working,body:body?nameOf(body):"",people:working&&!body?people:[]};
  })};
}
