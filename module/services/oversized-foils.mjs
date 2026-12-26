// SPDX-License-Identifier: GPL-3.0-only
import {FOIL_SOURCE,foilCount,fittedFoils,foilHit,workingFoils} from "../rules/oversized-foils.mjs";
import {stepDone,stepBase,stepUpdate,itemChange,stepResult} from "./component-hits.mjs";

export function foilPanel(actor,publications) {
  const body=actor.system.design.body,count=foilCount(body),units=fittedFoils(actor.items.contents);
  const allowed=publications.has(FOIL_SOURCE.publication);
  if(!count||!allowed&&!units.length)return null;
  return {allowed,fitted:units.length>0,working:workingFoils(body,units),price:count*750,weight:count*75,
    rows:Array.from({length:count},(_,i)=>{
      const number=i+1,unit=units.find(item=>item.system.foilNumber===number)?.system;
      return {number,dp:unit?.durability.value??0,armor:unit?.foilArmor.value??0,max:unit?.foilArmor.max??0};
    })};
}

export async function damageFoil(actor,hit,progress) {
  const step="airfoil";
  if(stepDone(actor,progress,step))return stepResult(progress,step);
  const read=vehicle=>{
    const unit=fittedFoils(vehicle.items.contents).find(item=>item.id===hit.foil);
    return unit?{foilArmor:unit.system.foilArmor,durability:unit.system.durability,number:unit.system.foilNumber}:null;
  };
  const base=stepBase(actor,read),data=base.seen;
  const damage=data?.durability.value&&!hit.softOnly?foilHit(data,hit.amount):null;
  const report=actor.name+(damage?": airfoil "+data.number+" lost "+damage.armor+" armor and "+damage.loss+" DP.":
    ": no damage to the targeted airfoil.");
  const patch=damage?{items:[itemChange(hit.foil,damage.patch)]}:{};
  const result={report,id:hit.foil,damaged:Boolean(damage?.armor||damage?.loss)};
  await stepUpdate(actor,progress,step,patch,"Airfoil hit",result,base);
  return result;
}
