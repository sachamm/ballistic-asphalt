// SPDX-License-Identifier: GPL-3.0-only
import {choice} from "./validation.mjs";
const available=(items,kind)=>items.some(item=>item.system.personal&&!item.system.storedIn&&item.system.kind===kind&&item.system.durability.value>0);
export function medicalKitBonusForItem(item) {
  if(!item?.system?.personal||item.system.storedIn||(item.system.durability?.value??0)<=0)return 0;
  if(item.system.kind==="personalMedikit")return 2;
  if(item.system.kind==="personalPortableMedikit")return 1;
  return 0;
}
export const medicalEquipmentBonus=items=>available(items,"personalMedikit")?2:available(items,"personalPortableMedikit")?1:0;
export function mechanicToolCondition(item) {
  if(!item?.system?.personal||!["personalTools","personalMiniTools"].includes(item.system.kind))throw new Error("Choose a personal mechanic tool kit.");
  const dp=item.system.durability?.value??0;
  if(dp<=0)return "destroyed";
  if(item.system.kind==="personalTools"&&dp===1)return "caseDamaged";
  return "intact";
}
export function mechanicToolChoice(items,selected="basic") {
  choice(selected,["improvised","mini","basic","portable","garage"],"tools");
  if(["improvised","mini"].includes(selected)&&available(items,"personalTools"))return "basic";
  if(selected==="improvised"&&available(items,"personalMiniTools"))return "mini";
  return selected;
}
