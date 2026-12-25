// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "./validation.mjs";
export const armoredVestCompatible=system=>!["improved","impact","blendedImproved"].includes(system.bodyArmorType);
export const wornArmoredVest=person=>armoredVestCompatible(person.system)?person.items.find(item=>item.system.personal&&item.system.kind==="personalVest"&&item.system.vestArmored&&item.system.wearMode==="worn"&&item.system.durability.value>0):null;
// kitOn: the highest roll on which the worn back unit is struck first (1; 2 for a pack battery, 2035 Catalog p. 33).
export function personalInterception({amount,kitDP=0,kitDie=6,kitOn=1,vestDP=0,vestDie=6}) {
  finite(kitOn,"kitOn",{min:1,max:6,integer:true});
  for(const [label,value]of Object.entries({amount,kitDP,vestDP}))finite(value,label,{min:0,integer:true});
  for(const [label,value]of Object.entries({kitDie,vestDie}))finite(value,label,{min:1,max:6,integer:true});
  const kit=kitDie<=kitOn?Math.min(amount,kitDP):0,vest=vestDie<=4?Math.min(amount-kit,vestDP):0;
  return {kit,vest,total:kit+vest};
}
