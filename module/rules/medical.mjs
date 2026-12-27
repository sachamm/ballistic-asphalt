// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "./validation.mjs";
import {skillCheck} from "./characters.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {deluxeFirstAidWithinDeadline,deluxeRecovery} from "./deluxe/combat.mjs";

export function injury({health,armor=0,amount,bypassArmor=false}) {
  finite(health,"Health",{integer:true});finite(armor,"Body armor",{min:0,integer:true});finite(amount,"Injury",{min:0,integer:true});
  const absorbed=bypassArmor?0:Math.min(armor,amount);
  return {health:health-(amount-absorbed),armor:armor-absorbed,absorbed,loss:amount-absorbed};
}
export function medicalStatus(health,medical={}) {
  if(health<0||medical.dead)return "Dead";
  if(health===0)return medical.stable?"Stabilized at 0 DP":"Fatal injury; first aid required";
  if(health===1)return medical.responsive?"Briefly responsive; unable to act":"Unconscious";
  return health===2?"Wounded":"Healthy";
}
export function firstAidEligibility({health,medical={},encounter,at,ruleset=CLASSIC_RULESET}) {
  finite(health,"Health",{integer:true});finite(at,"Current phase",{min:0,integer:true});
  if(health<0||medical.dead)throw new Error("This casualty is dead.");
  if(health>1)throw new Error("First aid applies to unconscious or fatally injured casualties.");
  if(health===1&&medical.responsive)throw new Error("This casualty is already briefly responsive.");
  if(health===0) {
    if(medical.stable)throw new Error("This casualty is already stabilized.");
    if(medical.attempted)throw new Error("Only one fatal-injury rescue attempt is allowed.");
    if(!medical.injury||medical.injury.encounter!==encounter)throw new Error("The fatal-injury time needs GM adjudication; no current rescue deadline is recorded.");
    finite(medical.injury.at,"Injury phase",{min:0,max:at,integer:true});
    const expired=isDeluxeRuleset(ruleset)?!deluxeFirstAidWithinDeadline({injuryAt:medical.injury.at,at}):at-medical.injury.at>100;
    if(expired)throw new Error("The twenty-turn rescue deadline has passed.");
  }
}
export function firstAid({health,medical={},encounter,at,dice,level,wounded=false,modifier=0,ruleset=CLASSIC_RULESET}) {
  firstAidEligibility({health,medical,encounter,at,ruleset});
  const check=skillCheck({dice,level,modifier:finite(modifier,"Medical equipment modifier")-(wounded?2:0)});
  return {...check,stable:health===0&&check.success,dead:health===0&&!check.success,responsive:health===1&&check.success,points:check.success?2:0};
}
export function recovery({health,max=3,medical={},days,carriedDays=0,ruleset=CLASSIC_RULESET}) {
  if(isDeluxeRuleset(ruleset))return deluxeRecovery({health,max,medical,days,carriedDays});
  finite(days,"Recovery days",{min:1,integer:true});finite(carriedDays,"Carried recovery days",{min:0,max:13,integer:true});
  if(health<0||medical.dead)throw new Error("Natural recovery cannot revive a dead character.");
  if(health===0&&!medical.stable)throw new Error("Stabilize the fatal injury before recording recovery.");
  if(health>=max)throw new Error("This character needs no further recovery.");
  const total=days+carriedDays,next=Math.min(max,health+Math.floor(total/14));
  return {health:next,carriedDays:next===max?0:total%14};
}
