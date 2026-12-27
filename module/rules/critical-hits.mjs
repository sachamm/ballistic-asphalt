// SPDX-License-Identifier: GPL-3.0-only
// Critical hits, a variant rule (Deluxe, 1985, p. 18; issue #27), off unless the world turns it on. Pure helpers only;
// our readings are in docs/rules-sources.md.
import {workingPodOn} from "./weapon-pods.mjs";
import {windShellClosed,windShellDP} from "./wind-shell.mjs";
import {isCycleBody} from "./cycles-trikes.mjs";
import {counterFace,facingSurface} from "./armor-locations.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {finite} from "./validation.mjs";

export const CRITICAL_HITS_SOURCE=Object.freeze({publication:"deluxe-1985",page:18});
export const CRITICAL_HITS_SETTING="criticalHits";

// The number the dice themselves had to show, all modifiers counted: 12 or more allows no critical hit, 2 or less
// makes 11 and 12 critical, and anything between only a 12.
export function criticalRoll({hit,dice,total,required}={}) {
  if(hit!==true||!Number.isInteger(dice)||!Number.isFinite(required))return false;
  const needed=required-((total??dice)-dice);
  return needed<12&&dice>=(needed<=2?11:12);
}
// Weapons that lay or throw something that goes off by itself have no critical hits.
export const criticalWeapon=data=>data?.kind!=="grenadeLauncher"&&data?.kind!=="projectedSpikes"&&!data?.training&&data?.targetingLaser!==true;

const points=face=>Math.max(0,face?.value??0)+Math.max(0,face?.metal??0);
// The armor at the place this hit strikes. Null for a part with armor of its own that has its own damage rules.
// `open(side)`: whether that side's armor protects nothing now (an open shell, cargo opening or hatch).
export function armorStruck(system,items,hit,open=()=>false,{ruleset=CLASSIC_RULESET}={}) {
  if((hit.building||hit.lamppost||hit.kind==="building"||hit.kind==="lamppost")&&isDeluxeRuleset(ruleset))return 0;
  if(hit.tire!==undefined)return 0;
  const part=[hit.searchlight,hit.rack,hit.station,hit.carrier,hit.foil,hit.chute,hit.directItemId].find(Boolean);
  if(part) {
    const armor=items.find(item=>item.id===part)?.system,own=[armor?.guardArmor,armor?.guardMetal,armor?.foilArmor,armor?.carrierArmor?.[hit.side??"front"]].reduce((sum,layer)=>sum+(layer?.value??0),0);
    return own>0?null:0;
  }
  if(hit.pintle)return null;
  const side=hit.side??"front";
  if(hit.sidecar)return points(system.sidecarArmor?.[side]);
  if(hit.bedBox)return points(system.bedBoxArmor?.[counterFace(side)]);
  const shelled=isCycleBody(system.design.body)&&!hit.turret&&["left","right","top","underbody"].includes(side),shell=shelled&&windShellClosed(system.design)?windShellDP(system.design):0;
  // A closed shell covers a pod on that side too, so it is the layer struck.
  if(shell)return shell;
  if(hit.pod===true)return workingPodOn(items,facingSurface(side))?.system.guardArmor?.value??0;
  if(shelled)return 0;
  return open(side)?0:points(system.armor?.[side]);
}
// What a critical hit does to a target with this much armor: "ignore" its armor, "double" the damage, or "" nothing.
// In Original (Deluxe 1985), critical hits against buildings or lampposts double structural damage.
export const criticalEffect=(armor,{structural=false,kind="",ruleset=CLASSIC_RULESET}={})=>{
  if((structural||kind==="building"||kind==="lamppost")&&isDeluxeRuleset(ruleset))return "double";
  return armor===null?"":armor>0?"ignore":"double";
};
export function structuralCriticalDamage(amount,{kind="building",critical=false,ruleset=CLASSIC_RULESET}={}) {
  finite(amount,"Structural damage",{min:0,integer:true});
  if(!critical||!isDeluxeRuleset(ruleset))return amount;
  return kind==="building"||kind==="lamppost"?amount*2:amount;
}
// The hit with that effect on it. `ignoresArmor` is read where the damage is applied.
export function criticalHit(hit,effect) {
  if(!effect)return hit;
  return effect==="double"?{...hit,amount:hit.amount*2,critical:effect}:{...hit,ignoresArmor:true,critical:effect};
}
// A hand weapon's damage to a vehicle's body on a critical hit. One that does full damage to vehicles follows the
// ordinary rule. Any other does half its roll past armor and its full roll to a part without armor.
export function handCriticalDamage({rolled,effect,vehicleEffect}) {
  if(vehicleEffect==="full")return effect==="double"?rolled*2:rolled;
  return effect==="double"?rolled:Math.floor(rolled/2);
}
export const criticalText=effect=>effect==="ignore"?"critical hit, armor ignored":effect==="double"?"critical hit, damage doubled":"";
