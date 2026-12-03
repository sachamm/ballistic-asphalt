// SPDX-License-Identifier: GPL-3.0-only
import {weaponType} from "./equipment.mjs";
import {finite} from "./validation.mjs";

export const weaponDesignKey=item=>JSON.stringify([item.system.mount??"front",weaponType(item.system)]);
export function weaponPlan(items,{legacy=false}={}) {
  const counts=new Map();
  for(const item of items.filter(item=>item.type==="weapon"&&item.system.location!=="cargo")) {
    const key=weaponDesignKey(item),quantity=finite(item.system.quantity??1,"Original weapon quantity",{min:1,integer:true});
    counts.set(key,(counts.get(key)??0)+quantity);
  }
  return {recorded:true,origin:legacy?"legacy-current":"first-build",slots:[...counts].map(([key,count])=>({key,count}))};
}

export function weaponPurchaseQuote(item,original,installed) {
  if(item.type!=="weapon")throw new Error("Choose a supported weapon preset for campaign installation.");
  if((item.system.quantity??1)!==1)throw new Error("Buy one separately recorded weapon at a time.");
  const key=weaponDesignKey(item),originalCount=original.slots.find(slot=>slot.key===key)?.count??0;
  const installedCount=installed.filter(other=>other.type==="weapon"&&other.system.location!=="cargo"&&weaponDesignKey(other)===key).reduce((count,other)=>count+(other.system.quantity??1),0);
  const originalMatch=installedCount<originalCount;
  const base=finite(item.system.cost,"Weapon purchase price",{min:Number.EPSILON}),ammunition=finite(item.system.ammoCost??0,"Ammunition price",{min:0})*finite(item.system.ammunition?.max??0,"Initial ammunition",{min:0,integer:true});
  const surcharge=originalMatch?0:Math.round(base*10)/100;
  return {base,ammunition,surcharge,originalMatch,total:Math.round((base+ammunition+surcharge)*100)/100};
}
