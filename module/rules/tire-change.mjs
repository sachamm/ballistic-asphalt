// SPDX-License-Identifier: GPL-3.0-only
// A refit keeps each removed tire's specification and damage (Classic pp. 41, 50).
import {TIRE_FLAGS as FLAGS,tireLayout,tireType,tireSize,splitAxles,wheelSpec,sameType,refitLayout} from "./tire-fit.mjs";
import {FRONT_SLICK_REFUSAL,isDragRacer,isDragster} from "./drag-racing.mjs";
import {isCarTrailer,isMiniTrailer} from "./car-trailers.mjs";
import {SLICK_SOURCE} from "./racing-slicks.mjs";
import {SNOW_TIRE_SOURCE} from "./snow-tires.mjs";
import {requireAllowedSource} from "./publications.mjs";
import {checkBuiltBody,TIRES,PLASTIC_CORE,PLASTIC_CORE_SOURCE,tireOptionRefusal} from "./construction.mjs";
import {tireUnitProfile} from "./purchases.mjs";
import {choice} from "./validation.mjs";

export const TIRE_SPEC_KEYS=["tire",...FLAGS];
const roundCurrency=value=>Math.round(value*100)/100;
const flag=(value,label)=>{
  if(value===true||value==="true")return true;
  if(value===false||value==="false"||value===undefined||value===null||value==="")return false;
  throw new RangeError(`${label} must be on or off.`);
};

// The first build locks the layout. A refit or a single installation writes
// its new layout and the matching record together. Old saves adopt their design.
export const TIRES_LOCKED="After the first build, the tire type and tire options change only through a paid tire type change or stored tire installation; set the design's tires back to the installed ones.";
export const tireRecord=tireLayout;
export function builtTires(design,recorded) {
  const now=tireRecord(design);
  if(recorded?.tire&&JSON.stringify(now)!==JSON.stringify(tireLayout(recorded)))throw new Error(TIRES_LOCKED);
  return now;
}

// Use the built body before stamping legacy stock or choosing a replacement.
export function checkTireBody({design,originalConstruction:record}) {
  checkBuiltBody(design,record);
}

// The vehicle's current tire specification, as stored tires record it.
export function currentTireSpec(design,index=null) {
  return {...tireType(design),cycle:String(design.body??"").startsWith("cycle")||isMiniTrailer(design.body)||(isDragster(design.body)&&index!==null&&index<2)};
}

// An inventory entry for one tire taken off, with its own damage, in the
// shape the tire salvage service stores (so it installs, transfers and sells
// like any salvaged tire).
export function removedTireEntry(tire,design,inventoryId,typeLabel,index=0) {
  const fitted={...design,...tireType(wheelSpec(design,index))},profile=tireUnitProfile(fitted,{},{index});
  return {inventoryId,name:tire.label+" ("+(typeLabel??fitted.tire)+")",type:"component",tireSpec:{...currentTireSpec(fitted,index),size:tireSize(design.body,index)},system:{kind:"tire",repairClass:"tire",weight:profile.weight,cost:profile.cost,spaces:0,durability:{value:tire.value,max:tire.max}}};
}

export function checkTireSources(spec,allowed,current={}) {
  if(spec.slick&&!current.slick)requireAllowedSource("A racing slick tire",SLICK_SOURCE,allowed);
  if(spec.snowTire&&!current.snowTire)requireAllowedSource("A snow tire",SNOW_TIRE_SOURCE,allowed);
  if(spec.tire===PLASTIC_CORE&&current.tire!==PLASTIC_CORE)requireAllowedSource("A plastic-core tire",PLASTIC_CORE_SOURCE,allowed);
}

// Legacy stock without size can still replace a matching tire on its home vehicle.
// A transfer stamps that size before the tire leaves.
export function fitStoredTire(design,stock,index=0,allowed) {
  const stored=stock.tireSpec;
  if(stored?.size&&tireSize(stored.size)!==tireSize(design.body,index))throw new Error("This tire is the wrong size for the vehicle body.");
  const current=currentTireSpec({...design,...tireType(wheelSpec(design,index))},index);
  if(!stored?.tire||stored.cycle!==current.cycle||(!stored.size||(!splitAxles(design)&&!isCarTrailer(design.body)))&&!sameTireSpec(stored,current))
    throw new Error("The salvaged tire must match the vehicle's tire specification.");
  const spec=tireType(stored),profile=tireUnitProfile(design,spec,{index});
  checkTireSources(spec,allowed,current);
  if(stock.system.durability.max!==profile.dp||stock.system.durability.value>profile.dp)throw new Error("The stored tire's DP do not match its type.");
  const wheelTires=(design.wheelTires??[]).filter(entry=>entry.index!==index);
  if(!sameType(spec,wheelSpec({...design,wheelTires},index)))wheelTires.push({index,...spec});
  return wheelTires;
}

// A paid change charges for the selected positions, including empty ones.
// Only tires still fitted at these positions enter storage.
export function tireTypeChange(design,tires,request={}) {
  if(!Array.isArray(tires)||!tires.length)throw new Error("This vehicle has no tire positions to fit.");
  const spec={tire:choice(request.tire??design.tire,Object.keys(TIRES),"tire type"),...Object.fromEntries(FLAGS.map(key=>[key,flag(request[key],key)]))};
  const refusal=tireOptionRefusal(spec);
  if(refusal)throw new Error(refusal);
  const axle=choice(request.axle??"all",splitAxles(design)?["all","front","rear"]:["all"],"axle");
  if(isDragRacer(design.body)&&spec.slick&&axle!=="rear")throw new Error(FRONT_SLICK_REFUSAL);
  const positions=tires.map((_,index)=>index).filter(index=>axle==="all"||(axle==="front"?index<2:index>=2));
  if(!positions.length)throw new Error("There are no tires on that axle.");
  if(positions.every(index=>sameType(spec,wheelSpec(design,index))))throw new Error("The vehicle already has these tires.");
  if(positions.some(index=>tires[index].wheelLost))throw new Error("The GM must adjudicate and record wheel replacement before the tires are changed.");
  const layout=refitLayout(design,axle,spec),units=positions.map(index=>tireUnitProfile(design,spec,{index})),unit=units[0];
  return {spec,layout,positions,unit,units,count:positions.length,total:roundCurrency(units.reduce((sum,entry)=>sum+entry.cost,0)),removed:positions.filter(index=>!tires[index].missing).map(index=>({tire:tires[index],index}))};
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
function tireChoices(design,{slickAllowed=true,plasticCoreAllowed=true,snowAllowed=true,labelOf=key=>key}={}) {
  const current=currentTireSpec(design);
  return {
    types:offeredTireTypes(current.tire,{plasticCoreAllowed}).map(value=>({value,label:labelOf(value),selected:value===current.tire})),
    options:FLAGS.filter(key=>(key!=="slick"||slickAllowed||current.slick)&&(key!=="snowTire"||snowAllowed||current.snowTire)).map(key=>({key,label:TIRE_OPTION_LABELS[key],checked:current[key]})),
  };
}
// Keep the reset option reachable after changing an unfinished design to a
// body without axle choices. Its stale rear type still blocks construction.
export function rearTireOffer(design,options) {
  return splitAxles(design)||design.rearTires?.tire?tireChoices(design.rearTires??{},options):null;
}
export function tireChangeOffer(design,tires,options) {
  return {...tireChoices(design,options),quote:tireChangeQuote(design,tires,currentTireSpec(design))};
}
