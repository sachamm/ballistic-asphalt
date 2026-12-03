// SPDX-License-Identifier: GPL-3.0-only
import {choice} from "./validation.mjs";
const available=(items,kind)=>items.some(item=>item.system.personal&&!item.system.storedIn&&item.system.kind===kind&&item.system.durability.value>0);
export const medicalEquipmentBonus=items=>available(items,"personalMedikit")?2:available(items,"personalPortableMedikit")?1:0;
export function mechanicToolChoice(items,selected="basic") {
  choice(selected,["improvised","mini","basic","portable","garage"],"tools");
  if(["improvised","mini"].includes(selected)&&available(items,"personalTools"))return "basic";
  if(selected==="improvised"&&available(items,"personalMiniTools"))return "mini";
  return selected;
}
