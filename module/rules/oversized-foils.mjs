// SPDX-License-Identifier: GPL-3.0-only
// 2039 Update p. 28. A set has separately targeted and armored surfaces.
import {isTractorBody,isSemiTrailer} from "./big-rigs.mjs";
import {isBusBody,isTruckCab} from "./oversized.mjs";
import {isCarTrailer} from "./car-trailers.mjs";
import {finite} from "./validation.mjs";

export const FOIL_SOURCE=Object.freeze({publication:"catalog-2039-1989",page:28});
export const FOIL_KIND="oversizedFoil";
export const FOIL_TARGETS=Object.freeze(["foil1","foil2","foil3","foil4"]);
export const foilCount=body=>isTractorBody(body)?2:isBusBody(body)||isTruckCab(body)||isSemiTrailer(body)||isCarTrailer(body)?4:0;
export const fittedFoils=items=>items.filter(item=>{
  const data=item.system??item;
  return data.kind===FOIL_KIND&&data.location!=="cargo";
});
export function foilErrors(body,items) {
  const units=fittedFoils(items).map(item=>item.system??item),count=foilCount(body);
  if(!units.length)return [];
  if(!count)return ["Airfoil sets fit only trucks, tractors, buses and trailers."];
  if(units.length!==count||new Set(units.map(unit=>unit.foilNumber)).size!==count||
    units.some(unit=>unit.onSidecar||(unit.quantity??1)!==1||!Number.isInteger(unit.foilNumber)||unit.foilNumber<1||unit.foilNumber>count))
    return ["This body needs a complete set of "+count+" numbered airfoils."];
  return [];
}
export function workingFoils(body,items) {
  const units=fittedFoils(items);
  return units.length>0&&!foilErrors(body,units).length&&units.every(item=>(item.system??item).durability.value>0);
}
export function foilDifficulty(body,items,speed,{towing=false,trailerReady=false}={}) {
  if(Math.abs(speed)<60||!workingFoils(body,items))return 0;
  if(isTractorBody(body)&&towing&&!trailerReady)return 0;
  return -1;
}

export function foilJob(items,{body},order,job) {
  const count=foilCount(body),old=fittedFoils(items);
  if(order.remove===true) {
    old.forEach(unit=>job.remove(unit));
    job.label="Remove airfoil set";
    return;
  }
  if(!count||!Array.isArray(order.points)||order.points.length!==count)throw new Error("Choose armor for every airfoil on an eligible body.");
  for(let i=0;i<count;i++) {
    const points=finite(order.points[i],"Plastic points per foil",{min:0,max:10,integer:true});
    const foilNumber=i+1,unit=old.find(item=>item.system.foilNumber===foilNumber);
    const prior=unit?.system.foilArmor??{value:0,max:0};
    if(unit&&prior.max===points)continue;
    const added=Math.max(0,points-prior.max),cost=750+5*points;
    const system={kind:FOIL_KIND,foilNumber,weight:75+2*points,cost,spaces:0,
      foilArmor:{max:points,value:Math.min(points,prior.value+added)}};
    const patch=unit?{_id:unit.id??unit._id,system}:{name:"Airfoil "+foilNumber,type:"component",
      flags:{"ballistic-asphalt":{source:{...FOIL_SOURCE}}},
      system:{...system,location:"equipment",quantity:1,durability:{value:4,max:4}}};
    job.fit(patch,unit?5*added:cost,FOIL_SOURCE);
  }
  job.label="Fit "+count+" airfoils and their plastic armor";
}

export function foilTarget(actor,part) {
  if(!FOIL_TARGETS.includes(part))return null;
  const number=FOIL_TARGETS.indexOf(part)+1;
  const unit=actor?.type==="vehicle"&&fittedFoils(actor.items.contents).find(item=>item.system.foilNumber===number);
  if(!unit||unit.system.durability.value<=0)throw new Error("Choose an intact airfoil on the targeted vehicle.");
  return {id:unit.id,number};
}

export function foilHit(data,damage) {
  const armor=Math.min(data.foilArmor.value,damage),loss=Math.min(data.durability.value,damage-armor);
  return {armor,loss,patch:{"system.foilArmor.value":data.foilArmor.value-armor,"system.durability.value":data.durability.value-loss}};
}
