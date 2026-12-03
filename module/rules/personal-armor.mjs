// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "./validation.mjs";
export const PERSONAL_ARMOR_TYPES=["legacy","standard","improved","impact","blended","blendedImproved"];
export const bulkyPersonalArmor=system=>["improved","impact","blendedImproved"].includes(system.bodyArmorType);
export const personalCarryLimit=system=>bulkyPersonalArmor(system)?5:6;
export const personalSpeedPenalty=system=>bulkyPersonalArmor(system)?5:0;
export const personalReflexPenalty=system=>bulkyPersonalArmor(system)?1:0;
export const impactArmorActive=system=>system.bodyArmorType==="impact"&&system.bodyArmor.value>0;
export function protectedPersonalInjury(system,amount,{physicalImpact=false,vehicleFire=false,fireRoll=6,bypassArmor=false}={}) {
  finite(amount,"Injury",{min:0,integer:true});finite(fireRoll,"Fire protection die",{min:1,max:6,integer:true});
  if(bypassArmor)return {amount,bypassArmor:true};
  if(physicalImpact)return impactArmorActive(system)?{amount:Math.floor(amount/2),bypassArmor:false}:{amount,bypassArmor:true};
  return {amount:vehicleFire&&system.bodyArmorType==="improved"&&system.bodyArmor.value>0&&fireRoll<=3?0:amount,bypassArmor:false};
}
