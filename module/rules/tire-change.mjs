// SPDX-License-Identifier: GPL-3.0-only
// A tire type change between encounters (issue #236, Sacha's decision of
// 2026-12-23). The system records one tire type per vehicle, so a change
// swaps the whole set. The new set costs its normal price with no p. 52
// retrofit charge and installs as a Trivial job (p. 41). Each tire taken off
// becomes its own inventory entry with its own damage. Pure helpers only.
import {tireSize} from "./tire-fit.mjs";
import {checkBuiltBody,TIRES,PLASTIC_CORE,tireOptionRefusal} from "./construction.mjs";
import {tireUnitProfile} from "./purchases.mjs";
import {choice} from "./validation.mjs";

export const TIRE_SPEC_KEYS=["tire","steelbelt","radial","offroad","tireFireproof","slick","snowTire"];
const FLAGS=["steelbelt","radial","offroad","tireFireproof","slick","snowTire"];
const roundCurrency=value=>Math.round(value*100)/100;
const flag=(value,label)=>{
  if(value===true||value==="true")return true;
  if(value===false||value==="false"||value===undefined||value===null||value==="")return false;
  throw new RangeError(`${label} must be on or off.`);
};

// After the first build the tire type and tire options are locked (issue #23, following Sacha's rulings for the
// power unit type and the sidecar): only the paid tire type change alters them, and it updates the record in the same
// write. A same-type tire replacement is not a change. The record is {tire, steelbelt, radial, offroad,
// tireFireproof}; an empty record (a vehicle built before it existed) adopts the design's tires.
export const TIRES_LOCKED="After the first build, the tire type and tire options change only through a paid tire type change; set the design's tires back to the installed ones.";
export const tireRecord=design=>Object.fromEntries(TIRE_SPEC_KEYS.map(key=>[key,key==="tire"?String(design?.[key]??""):Boolean(design?.[key])]));
export function builtTires(design,recorded) {
  const now=tireRecord(design);
  if(recorded?.tire&&TIRE_SPEC_KEYS.some(key=>now[key]!==(key==="tire"?recorded[key]:Boolean(recorded[key]))))throw new Error(TIRES_LOCKED);
  return now;
}

// Use the built body before stamping legacy stock or choosing a replacement.
export function checkTireBody({design,originalConstruction:record}) {
  checkBuiltBody(design,record);
}

export function fitStoredTire(design,stock) {
  if(stock.tireSpec?.size&&stock.tireSpec.size!==tireSize(design.body))throw new Error("This tire is the wrong size for the vehicle body.");
  if(!sameTireSpec(stock.tireSpec,currentTireSpec(design)))throw new Error("The salvaged tire must match the vehicle's tire specification.");
}

// The vehicle's current tire specification, as stored tires record it.
export function currentTireSpec(design) {
  return {...Object.fromEntries(TIRE_SPEC_KEYS.map(key=>[key,key==="tire"?design[key]:Boolean(design[key])])),cycle:String(design.body??"").startsWith("cycle")};
}

// An inventory entry for one tire taken off, with its own damage, in the
// shape the tire salvage service stores (so it installs, transfers and sells
// like any salvaged tire).
export function removedTireEntry(tire,design,inventoryId,typeLabel=design.tire) {
  const profile=tireUnitProfile(design,{});
  return {inventoryId,name:`${tire.label} (${typeLabel})`,type:"component",tireSpec:{...currentTireSpec(design),size:tireSize(design.body)},system:{kind:"tire",repairClass:"tire",weight:profile.weight,cost:profile.cost,spaces:0,durability:{value:tire.value,max:tire.max}}};
}

// The change: the requested specification (base type and options), the new
// set's price for every wheel, and the tires that go to the inventory (every
// tire still on a wheel, at its current DP). Refused for the specification
// already fitted, for a lost wheel the GM has not yet recorded, and for
// options the construction rules do not combine.
export function tireTypeChange(design,tires,request={}) {
  if(!Array.isArray(tires)||!tires.length)throw new Error("This vehicle has no tire positions to fit.");
  const spec={tire:choice(request.tire??design.tire,Object.keys(TIRES),"tire type"),...Object.fromEntries(FLAGS.map(key=>[key,flag(request[key],key)]))};
  const refusal=tireOptionRefusal(spec);
  if(refusal)throw new Error(refusal);
  const current=currentTireSpec(design);
  if(TIRE_SPEC_KEYS.every(key=>spec[key]===current[key]))throw new Error("The vehicle already has these tires.");
  if(tires.some(tire=>tire.wheelLost))throw new Error("The GM must adjudicate and record wheel replacement before the tires are changed.");
  const next={...design,...spec},unit=tireUnitProfile(next,{});
  return {spec,unit,count:tires.length,total:roundCurrency(unit.cost*tires.length),removed:tires.map((tire,index)=>({tire,index})).filter(({tire})=>!tire.missing)};
}

// The record sheet's offer: the tire types and options with the vehicle's own
// selected, and the quote (or the reason it is refused) for a selection.
// Whether a stored tire's specification is the vehicle's. A tire stored before slicks existed has no slick entry
// and is not one.
export const sameTireSpec=(stored,current)=>Object.entries(current).every(([key,value])=>(stored?.[key]??(key==="slick"||key==="snowTire"?false:undefined))===value)&&Boolean(stored?.snowTire)===Boolean(current?.snowTire);
export const TIRE_OPTION_LABELS={steelbelt:"Steelbelted",radial:"Radial",offroad:"Off-road",tireFireproof:"Fireproof",slick:"Racing slick",snowTire:"Snow tire"};
export function tireChangeQuote(design,tires,request) {
  try {
    const plan=tireTypeChange(design,tires,request),stored=plan.removed.length;
    return `$${plan.total}: ${plan.count} tires at $${plan.unit.cost} each (${plan.unit.dp} DP), no retrofit charge; Trivial installation. ${stored} old tire${stored===1?" goes":"s go"} to the parts inventory with ${stored===1?"its":"their"} damage.`;
  } catch(error) {return error.message;}
}
// `slickAllowed`, `plasticCoreAllowed`: whether this world allows that tire's publication. A hidden one is offered
// only to a vehicle already on it, so it can be taken off. `labelOf` names a tire type for the player.
export const offeredTireTypes=(current,{plasticCoreAllowed=true}={})=>Object.keys(TIRES).filter(value=>value!==PLASTIC_CORE||plasticCoreAllowed||current===PLASTIC_CORE);
export function tireChangeOffer(design,tires,{slickAllowed=true,plasticCoreAllowed=true,snowAllowed=true,labelOf=key=>key}={}) {
  const current=currentTireSpec(design);
  return {
    types:offeredTireTypes(current.tire,{plasticCoreAllowed}).map(value=>({value,label:labelOf(value),selected:value===current.tire})),
    options:FLAGS.filter(key=>(key!=="slick"||slickAllowed||current.slick)&&(key!=="snowTire"||snowAllowed||current.snowTire)).map(key=>({key,label:TIRE_OPTION_LABELS[key],checked:current[key]})),
    quote:tireChangeQuote(design,tires,current)
  };
}
