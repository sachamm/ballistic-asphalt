// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "./validation.mjs";
export const armoredVestCompatible=system=>!["improved","impact","blendedImproved"].includes(system.bodyArmorType);
export const wornArmoredVest=person=>armoredVestCompatible(person.system)?person.items.find(item=>item.system.personal&&item.system.kind==="personalVest"&&item.system.vestArmored&&item.system.wearMode==="worn"&&item.system.durability.value>0):null;
// Flak jacket (2038 Catalog Update, p. 31; issue #27): 3 more DP that work on a 1 to 4 on one die. It goes over
// ordinary body armor, not over the improved kind, and may be worn with an armored vest.
export const FLAK_JACKET_KIND="personalFlakJacket";
export const FLAK_JACKET_SOURCE=Object.freeze({publication:"catalog-2038-1988",page:31});
export const FLAK_JACKET_ON=4;
export const flakJacketCompatible=system=>!["improved","blendedImproved"].includes(system.bodyArmorType);
export const flakJacketItem=item=>Boolean(item?.system.personal)&&item.system.kind===FLAK_JACKET_KIND;
export const wornFlakJacket=person=>flakJacketCompatible(person.system)?person.items.find(item=>flakJacketItem(item)&&item.system.wearMode==="worn"&&!item.system.storedIn&&item.system.durability.value>0)??null:null;
export const JACKET_OVER_IMPROVED="A flak jacket cannot be worn over improved body armor.";
// Why a jacket cannot be put on or taken off, or "". `worn`: the position asked for.
export function flakJacketRefusal(system,items,jacket,worn) {
  if(!flakJacketItem(jacket)||(jacket.system.quantity??1)!==1)return "Choose an individual flak jacket.";
  if((jacket.system.wearMode==="worn")===worn)return worn?"This flak jacket is already worn.":"This flak jacket is not worn.";
  if(!worn)return "";
  if(jacket.system.storedIn)return "Take the flak jacket out of its container first.";
  if(jacket.system.durability.value<=0)return "This flak jacket has no damage points left.";
  if(!flakJacketCompatible(system))return JACKET_OVER_IMPROVED;
  return items.some(item=>item!==jacket&&flakJacketItem(item)&&item.system.wearMode==="worn")?"Only one flak jacket is worn at a time.":"";
}
// kitOn: the highest roll on which the worn back unit is struck first (1; 2 for a pack battery, 2035 Catalog p. 33).
// The jacket is the outer layer: it is struck after a back unit and before the armored vest.
export function personalInterception({amount,kitDP=0,kitDie=6,kitOn=1,jacketDP=0,jacketDie=6,vestDP=0,vestDie=6}) {
  finite(kitOn,"kitOn",{min:1,max:6,integer:true});
  for(const [label,value]of Object.entries({amount,kitDP,jacketDP,vestDP}))finite(value,label,{min:0,integer:true});
  for(const [label,value]of Object.entries({kitDie,jacketDie,vestDie}))finite(value,label,{min:1,max:6,integer:true});
  const kit=kitDie<=kitOn?Math.min(amount,kitDP):0,jacket=jacketDie<=FLAK_JACKET_ON?Math.min(amount-kit,jacketDP):0,vest=vestDie<=4?Math.min(amount-kit-jacket,vestDP):0;
  return {kit,jacket,vest,total:kit+jacket+vest};
}
