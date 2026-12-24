// SPDX-License-Identifier: GPL-3.0-only
// A tire type change between encounters (issue #236, Sacha's decision of
// 2026-12-23). The system records one tire type per vehicle, so a change
// swaps the whole set. The new set costs its normal price (pp. 50, 52) with no
// retrofit charge and installs as a Trivial job (p. 41). Each tire taken off
// becomes its own inventory entry with its own damage. Pure helpers only.
import {TIRES} from "./construction.mjs";
import {tireUnitProfile} from "./purchases.mjs";
import {choice} from "./validation.mjs";

export const TIRE_SPEC_KEYS=["tire","steelbelt","radial","offroad","tireFireproof"];
const FLAGS=["steelbelt","radial","offroad","tireFireproof"];
const roundCurrency=value=>Math.round(value*100)/100;
const flag=(value,label)=>{
  if(value===true||value==="true")return true;
  if(value===false||value==="false"||value===undefined||value===null||value==="")return false;
  throw new RangeError(`${label} must be on or off.`);
};

// The vehicle's current tire specification, as stored tires record it.
export function currentTireSpec(design) {
  return {...Object.fromEntries(TIRE_SPEC_KEYS.map(key=>[key,key==="tire"?design[key]:Boolean(design[key])])),cycle:String(design.body??"").startsWith("cycle")};
}

// An inventory entry for one tire taken off, with its own damage, in the
// shape the tire salvage service stores (so it installs, transfers and sells
// like any salvaged tire).
export function removedTireEntry(tire,design,inventoryId) {
  const profile=tireUnitProfile(design,{});
  return {inventoryId,name:`${tire.label} (${design.tire})`,type:"component",tireSpec:currentTireSpec(design),system:{kind:"tire",repairClass:"tire",weight:profile.weight,cost:profile.cost,spaces:0,durability:{value:tire.value,max:tire.max}}};
}

// The change: the requested specification (base type and options), the new
// set's price for every wheel, and the tires that go to the inventory (every
// tire still on a wheel, at its current DP). Refused for the specification
// already fitted, for a lost wheel the GM has not yet recorded, and for
// options the construction rules do not combine.
export function tireTypeChange(design,tires,request={}) {
  if(!Array.isArray(tires)||!tires.length)throw new Error("This vehicle has no tire positions to fit.");
  const spec={tire:choice(request.tire??design.tire,Object.keys(TIRES),"tire type"),...Object.fromEntries(FLAGS.map(key=>[key,flag(request[key],key)]))};
  if(spec.radial&&spec.offroad)throw new Error("Radial and off-road tire options cannot be combined.");
  const current=currentTireSpec(design);
  if(TIRE_SPEC_KEYS.every(key=>spec[key]===current[key]))throw new Error("The vehicle already has these tires.");
  if(tires.some(tire=>tire.wheelLost))throw new Error("The GM must adjudicate and record wheel replacement before the tires are changed.");
  const next={...design,...spec},unit=tireUnitProfile(next,{});
  return {spec,unit,count:tires.length,total:roundCurrency(unit.cost*tires.length),removed:tires.map((tire,index)=>({tire,index})).filter(({tire})=>!tire.missing)};
}
