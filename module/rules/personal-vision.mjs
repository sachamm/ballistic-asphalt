// SPDX-License-Identifier: GPL-3.0-only
// "infrared": infrared goggles (Compendium 1990 p. 46), which see by night as an infrared sight does.
// "tinted": tinted goggles (Compendium 1990 p. 47), which darken under a searchlight as tinted windows do
// (module/rules/searchlights.mjs). They give no night sight of their own.
export const visionFeatures=profile=>({mask:["mask","combined"].includes(profile),goggles:["goggles","combined"].includes(profile),infrared:profile==="infrared",tinted:profile==="tinted"});
// Goggles of any kind go over the eyes: one pair at a time.
const slots=features=>({mask:features.mask,eyes:features.goggles||features.infrared||features.tinted});
export const wornVision=person=>person.items.filter(item=>item.system.personal&&item.system.personalVision&&item.system.wearMode==="worn"&&item.system.durability.value>0);
// Whether the person has working tinted goggles on.
export const wearsTintedGoggles=person=>Boolean(person?.items)&&wornVision(person).some(item=>visionFeatures(item.system.personalVision).tinted);
export const builtinMask=person=>person.system.bodyArmorType==="improved"&&person.system.bodyArmor.value>0;
export function personalVision(person,{night=false,automatic=false,irBlocked=false}={}) {
  const gear=person&&!automatic?wornVision(person):[],built=person&&!automatic&&builtinMask(person),armor=built?person.items.find(item=>item.id===person.system.wornArmor):null;
  const goggles=gear.some(item=>visionFeatures(item.system.personalVision).goggles&&!item.system.painted);
  const infrared=!irBlocked&&gear.some(item=>visionFeatures(item.system.personalVision).infrared&&!item.system.painted);
  return {night:night?(infrared?0:goggles?-1:-3):0,paint:gear.some(item=>item.system.painted)||armor?.system.painted?-2:0,gasProtected:Boolean(built||gear.some(item=>visionFeatures(item.system.personalVision).mask))};
}
export function visionConflict(person,item) {
  const proposed=slots(visionFeatures(item.system.personalVision));
  return wornVision(person).some(other=>other.id!==item.id&&Object.keys(proposed).some(key=>proposed[key]&&slots(visionFeatures(other.system.personalVision))[key]));
}
