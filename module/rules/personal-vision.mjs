// SPDX-License-Identifier: GPL-3.0-only
export const visionFeatures=profile=>({mask:["mask","combined"].includes(profile),goggles:["goggles","combined"].includes(profile)});
export const wornVision=person=>person.items.filter(item=>item.system.personal&&item.system.personalVision&&item.system.wearMode==="worn"&&item.system.durability.value>0);
export const builtinMask=person=>person.system.bodyArmorType==="improved"&&person.system.bodyArmor.value>0;
export function personalVision(person,{night=false,automatic=false}={}) {
  const gear=person&&!automatic?wornVision(person):[],built=person&&!automatic&&builtinMask(person),armor=built?person.items.find(item=>item.id===person.system.wornArmor):null;
  const goggles=gear.some(item=>visionFeatures(item.system.personalVision).goggles&&!item.system.painted);
  return {night:night?(goggles?-1:-3):0,paint:gear.some(item=>item.system.painted)||armor?.system.painted?-2:0,gasProtected:Boolean(built||gear.some(item=>visionFeatures(item.system.personalVision).mask))};
}
export function visionConflict(person,item) {
  const proposed=visionFeatures(item.system.personalVision);
  return wornVision(person).some(other=>other.id!==item.id&&Object.keys(proposed).some(key=>proposed[key]&&visionFeatures(other.system.personalVision)[key]));
}
