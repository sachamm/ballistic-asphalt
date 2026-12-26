// SPDX-License-Identifier: GPL-3.0-only
import {coverFamily,coverCandidate,coverChange,COVER_SOURCE} from "../rules/weapon-covers.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {startCrewOperation,mechanismWrite} from "./crew-operation.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";

export async function configureWeaponCover(actor,payload,state,{allowed,designFor,refresh}) {
  if(state.active)throw new Error("Fit weapon concealment between encounters.");
  if(!allowed)throw new Error("Only the GM can correct concealment after the first build.");
  const item=actor.items.get(payload.itemId),fitted=payload.fitted;
  if(item?.type!=="weapon"||(fitted&&(!coverCandidate(item)||!coverFamily(vehicleFamily(actor.system.design.body)))))
    throw new Error("Choose one installed land vehicle weapon that takes space.");
  if(typeof fitted!=="boolean"||Boolean(item.system.weaponCover)===fitted)throw new Error("Choose a different concealment fitting.");
  if(fitted)requireAllowedSource("Weapon concealment",COVER_SOURCE,worldPublications());
  if(fitted&&actor.system.initialized){
    const current=actor.items.contents.map(entry=>entry.toObject());
    const before=designFor(actor,current).errors;
    const proposed=current.map(entry=>(entry._id??entry.id)===item.id?{...entry,system:{...entry.system,weaponCover:true}}:entry);
    const fault=designFor(actor,proposed).errors.find(error=>!before.includes(error));
    if(fault)throw new Error(`Cannot fit concealment. ${fault}`);
  }
  const problem=await mechanismWrite("Concealment",()=>item.update({"system.weaponCover":fitted,"system.coverClosed":fitted}),
    ()=>item.system.weaponCover===fitted&&item.system.coverClosed===fitted);
  if(problem)throw new Error(`Concealment ${problem}.`);
  if(actor.system.initialized)try{await refresh(actor);}catch{return "Weapon fitting saved. GM, refresh acceleration and top speed before play.";}
  return "Weapon fitting updated.";
}

// Position only. An owner can prepare the next declaration without refitting anything.
export async function setWeaponCover(actor,payload,state) {
  if(state.active)throw new Error("Choose the initial cover position between encounters.");
  const weapon=actor.items.get(payload.itemId),closed=payload.closed;
  if(!coverCandidate(weapon)||!weapon.system.weaponCover||weapon.system.durability?.value<=0)
    throw new Error("Choose a working weapon with concealment.");
  if(typeof closed!=="boolean")throw new Error("Choose the initial cover position.");
  const problem=await mechanismWrite("Cover position",()=>weapon.update({"system.coverClosed":closed,"system.coverTurn":""}),
    ()=>weapon.system.coverClosed===closed&&weapon.system.coverTurn==="");
  if(problem)throw new Error(`Cover position ${problem}.`);
  return "Initial cover position saved.";
}

export async function moveWeaponCover(actor,payload,key,person) {
  const weapon=actor.items.get(payload.itemId);
  const after=coverChange(weapon,payload.closed,key);
  if(weapon.system.onSidecar&&(!actor.system.design.sidecar||!actor.system.sidecar?.attached))throw new Error("The sidecar is detached.");
  if(person.system.lastFired===key)throw new Error("This crew member has already acted this turn.");
  const before={coverClosed:Boolean(weapon.system.coverClosed),coverTurn:weapon.system.coverTurn??"",lastTarget:weapon.system.lastTarget??"",sustained:weapon.system.sustained??0};
  const write=values=>weapon.update(Object.fromEntries(Object.entries(values).map(([k,v])=>[`system.${k}`,v])));
  const matches=values=>Object.entries(values).every(([k,v])=>weapon.system[k]===v);
  await startCrewOperation({name:"Weapon concealment",
    start:()=>write(after),started:()=>matches(after),
    cancel:()=>write(before),idle:()=>matches(before),
    spend:()=>person.update({"system.lastFired":key}),spent:()=>person.system.lastFired===key});
  return payload.closed?"Weapon concealed.":"Weapon revealed. It can fire next turn.";
}
