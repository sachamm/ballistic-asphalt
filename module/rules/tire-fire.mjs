// SPDX-License-Identifier: GPL-3.0-only
// Tires that burn on their own. Classic (2014) pp. 31 and 48-49, in our words: fireproof armor keeps a fire off the
// vehicle but does nothing for its wheels. A flame or incendiary hit that harms an ordinary tire can set that tire
// alight while the body stays unlit. A burning tire loses a point at the end of each turn, and the vehicle's fire
// extinguisher can put it out. Fireproof tires never burn. On a vehicle without fireproof armor such a hit counts
// against the whole vehicle, as a hit on its body does.
import {wheelSpec} from "./tire-fit.mjs";

const plain=tire=>({...(tire.toObject?.()??tire)});
const live=tire=>Boolean(tire)&&!tire.missing&&!tire.wheelLost&&tire.value>0;
const fireproofArmor=design=>String(design?.armorType??"").toLowerCase().includes("fireproof");
const canBurn=(system,index)=>live(system.tires[index])&&!wheelSpec(system.design,index).tireFireproof;

// The tires now burning, by position.
export const burningTires=system=>(system?.tires??[]).flatMap((tire,index)=>tire.burning===true&&live(tire)?[index]:[]);
// Whether anything on the vehicle is on fire: the vehicle itself, or a tire.
export const vehicleAlight=system=>system?.burning===true||burningTires(system).length>0;

// The saved changes when a fire weapon has done damage to these tires: a chance to burn for each of them on a vehicle
// with fireproof armor, or one more modifier against any other vehicle. Nothing when only fireproof tires were hurt.
// `bodyFire:false` is for a hit whose fire the vehicle has already taken.
export function tireFireChanges(system,hurt,{modifier,expires},{bodyFire=true}={}) {
  const tires=hurt.filter(index=>!wheelSpec(system.design,index).tireFireproof);
  if(!modifier||!tires.length)return {};
  if(fireproofArmor(system.design))return {"system.turnState.tireFireEffects":[...(system.turnState?.tireFireEffects??[]),...tires.map(tire=>({tire,modifier,expires}))]};
  return bodyFire?{"system.turnState.fireEffects":[...(system.turnState?.fireEffects??[]),{modifier,expires}]}:{};
}

// The pending chances left when the tires at these positions are replaced: a new tire takes none of the old one's.
export const chancesWithout=(system,positions)=>system.turnState?.tireFireEffects?.length?{"system.turnState.tireFireEffects":system.turnState.tireFireEffects.filter(effect=>!positions.includes(effect.tire))}:{};

// The tires that must be checked at the end of this turn: [{index, modifier}], one entry a tire, modifiers added up.
export function tiresToCheck(system,turn) {
  const totals=new Map();
  for(const effect of system.turnState?.tireFireEffects??[])
    if(effect.expires>=turn&&canBurn(system,effect.tire)&&!system.tires[effect.tire].burning)totals.set(effect.tire,(totals.get(effect.tire)??0)+effect.modifier);
  return [...totals].map(([index,modifier])=>({index,modifier})).sort((a,b)=>a.index-b.index);
}
// How the turn ends for them. `rolls`: {index, modifier, total} for each check. The vehicle's one extinguisher die
// serves its tires too; a success puts every burning tire out.
// An explosion leaves no tire burning on its own.
export function tireFireTurn(system,{rolls=[],extinguisher=0,extinguisherRoll=6,exploded=false}={}) {
  if(exploded)return {caught:[],extinguished:false,out:[],burning:[]};
  const caught=rolls.filter(entry=>entry.total<=entry.modifier).map(entry=>entry.index),alight=[...new Set([...burningTires(system),...caught])].sort((a,b)=>a-b);
  const extinguished=alight.length>0&&extinguisher>0&&extinguisherRoll<=extinguisher;
  return {caught,extinguished,out:extinguished?alight:[],burning:extinguished?[]:alight};
}
// The tires after that turn. A vehicle fire already takes a point from every tire (`vehicleFire`), so a burning one
// loses no second point. A tire with nothing left has burned away.
export function tiresAfterFire(tires,{burning,vehicleFire=false}) {
  return tires.map((tire,index)=>{
    const next=plain(tire),alight=burning.includes(index);
    next.value=Math.max(0,next.value-(vehicleFire||alight?1:0));
    if(next.burning||alight)next.burning=alight&&next.value>0;
    return next;
  });
}
// A tire that is gone or has no points left is not burning.
export const settledTires=tires=>tires.map(tire=>tire.burning&&!live(tire)?{...plain(tire),burning:false}:tire);
// The changes that put out every fire on the vehicle, its tires' included.
export const firesOut=system=>({...(system.burning===true?{"system.burning":false}:{}),
  ...(burningTires(system).length?{"system.tires":system.tires.map(tire=>({...plain(tire),burning:false}))}:{})});
