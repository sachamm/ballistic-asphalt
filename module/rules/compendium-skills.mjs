// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 40-42: combat and physical skills
// (Acrobatics, Archery, Blade, Bodybuilding, Explosives, Stealth, Swimming).
// Pure deterministic rules only; no Foundry globals.
import {choice,die,finite} from "./validation.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {characterSkill,skillCheck} from "./characters.mjs";
import {bladeAvailable} from "./personal-blades.mjs";
import {carriedGE} from "./personal-equipment.mjs";
import {personalCarryLimit} from "./personal-armor.mjs";

export const COMPENDIUM_PUBLICATION="compendium-2e-1990";
export const COMPENDIUM_SKILL_PAGES=Object.freeze({
  acrobatics:40,
  archery:40,
  blade:40,
  bodybuilding:40,
  explosives:41,
  stealth:42,
  swimming:42
});
export const compendiumSkillSource=key=>Object.freeze({publication:COMPENDIUM_PUBLICATION,page:COMPENDIUM_SKILL_PAGES[key]??40});

// Acrobatics (Compendium p. 40):
// - Jump an extra 1/4" per two levels of skill.
// - Subtract half of skill (round down) from enemy to-hit rolls when fired on.
// - Add skill bonus to die rolls when attempting to board a moving vehicle.
// - Failing a stunt roll by 5 or more deals 1d-4 damage.
export function acrobaticsJumpBonus(level=-1) {
  finite(level,"Acrobatics level",{min:-1,integer:true});
  return level>=0?Math.floor(level/2)*0.25:0;
}
export function acrobaticsDefenseModifier(level=-1) {
  finite(level,"Acrobatics level",{min:-1,integer:true});
  return level>=2?-Math.floor(level/2):0;
}
export function acrobaticsBoardingBonus(level=-1) {
  finite(level,"Acrobatics level",{min:-1,integer:true});
  return level>=0?level:0;
}
export function acrobaticsStuntFailure({total,success=false,damageDie=null}) {
  finite(total,"Acrobatics check total",{integer:true});
  const missedBy=success?0:Math.max(0,7-total);
  if(success||missedBy<5)return {hurt:false,missedBy,damage:0};
  const rolled=die(damageDie);
  return {hurt:true,missedBy,damageDie:rolled,damage:Math.max(0,rolled-4)};
}

// Archery (Compendium p. 40):
// Bows and crossbows. Each level above base adds +1 to hit; untrained is -2.
export const ARCHERY_PROFILES=Object.freeze(["bow","crossbow","avCrossbow"]);
const profileOf=item=>typeof item==="string"?item:item?.system?.personalProfile??item?.personalProfile??"";
export const isArcheryWeapon=item=>ARCHERY_PROFILES.includes(profileOf(item));
export function archerySkillModifier(system,{includeWound=true}={}) {
  const level=characterSkill(system,"archery");
  const skill=level<0?-2:level;
  const woundPenalty=includeWound&&system?.health?.value===2?-2:0;
  return {level,skill,woundPenalty,total:skill+woundPenalty};
}

// Blade (Compendium p. 40):
// Edged weapons from knives and bayonets to swords, machetes, axes, spears and pikes.
// Each plus adds +1 to hit. Parrying another blade attack is a Blade skill roll
// minus the amount by which the attacker made their to-hit roll.
export const EDGED_BLADE_PROFILES=Object.freeze(["blade","knife","sword","compendiumSword","machete","axe","hatchet","spear","pike"]);
export function isEdgedWeapon(item) {
  if(!item?.system?.personalMelee)return false;
  const profile=profileOf(item);
  return !profile||EDGED_BLADE_PROFILES.includes(profile);
}
export function hasParryBlade(items) {
  return Array.isArray(items)&&items.some(item=>isEdgedWeapon(item)&&bladeAvailable(item,items));
}
export function bladeParry({dice,level=-1,attackMargin=0,wounded=false,modifier=0}) {
  finite(level,"Blade skill level",{min:-1,integer:true});
  if(level<0)throw new Error("Blade skill at base level or better is required to parry.");
  finite(attackMargin,"Attack margin",{min:0,integer:true});
  finite(modifier,"Parry modifier",{integer:true});
  const check=skillCheck({dice,level,modifier:modifier-attackMargin-(wounded?2:0)});
  return {...check,parried:check.success,attackMargin};
}

// Bodybuilding (Compendium p. 40):
// Repeating 3-level cycle starting at base level (0):
// - level 0, +3, +6, ... -> +25 lb lifting capacity (alternate encumbrance)
// - level +1, +4, +7, ... -> +1 DP
// - level +2, +5, +8, ... -> +25 lb body weight
// Printed checks: +4 => 175 lb, 70 lb unpenalized carry, 5 DP;
// +7 => 200 lb, 95 lb unpenalized carry, 6 DP.
export const BASE_CHARACTER_DP=3;
export const BASE_BODY_WEIGHT_LBS=150;
export const BASE_WEIGHT_CARRY_LBS=20;
export function bodybuildingBenefits(level=-1) {
  finite(level,"Bodybuilding level",{min:-1,integer:true});
  if(level<0) {
    return {
      level,
      extraCarryLbs:0,
      extraDP:0,
      extraBodyWeightLbs:0,
      maxDP:BASE_CHARACTER_DP,
      bodyWeightLbs:BASE_BODY_WEIGHT_LBS,
      unpenalizedCarryLbs:BASE_WEIGHT_CARRY_LBS
    };
  }
  const extraCarryLbs=(Math.floor(level/3)+1)*25;
  const extraDP=Math.floor((level+2)/3);
  const extraBodyWeightLbs=Math.floor((level+1)/3)*25;
  return {
    level,
    extraCarryLbs,
    extraDP,
    extraBodyWeightLbs,
    maxDP:BASE_CHARACTER_DP+extraDP,
    bodyWeightLbs:BASE_BODY_WEIGHT_LBS+extraBodyWeightLbs,
    unpenalizedCarryLbs:BASE_WEIGHT_CARRY_LBS+extraCarryLbs
  };
}
export const characterMaxDP=system=>bodybuildingBenefits(characterSkill(system,"bodybuilding")).maxDP;
export const characterBodyWeight=system=>bodybuildingBenefits(characterSkill(system,"bodybuilding")).bodyWeightLbs;

// Explosives (Compendium p. 41):
// Failed Explosives skill roll consults the 2d6 mishap table.
export function explosivesMishap(dice) {
  finite(dice,"Explosives mishap roll",{min:2,max:12,integer:true});
  if(dice===2)return {dice,code:"premature",immediate:true,dud:false,damageMultiplier:1,timing:"immediate",summary:"Premature detonation while setting the charge."};
  if(dice<=4)return {dice,code:"early",immediate:false,dud:false,damageMultiplier:1,timing:"early",summary:"Detonates earlier than intended; the GM sets the shortened delay."};
  if(dice<=6)return {dice,code:"halfDamage",immediate:false,dud:false,damageMultiplier:0.5,timing:"normal",summary:"Detonation deals half normal damage."};
  if(dice<=9)return {dice,code:"dud",immediate:false,dud:true,damageMultiplier:0,timing:"none",summary:"Dud: the explosive fails to detonate."};
  if(dice<=11)return {dice,code:"late",immediate:false,dud:false,damageMultiplier:1,timing:"late",summary:"Detonates later than intended; the GM sets the extended delay."};
  return {dice,code:"doubleDamage",immediate:false,dud:false,damageMultiplier:2,timing:"normal",summary:"Detonation deals double normal damage."};
}

// Stealth (Compendium p. 42):
// Usable only on foot and never while under direct observation.
export const STEALTH_LIGHTING=Object.freeze({
  poor:Object.freeze({label:"Poor lighting",modifier:0}),
  fair:Object.freeze({label:"Fair lighting",modifier:-1}),
  average:Object.freeze({label:"Average lighting",modifier:-3}),
  good:Object.freeze({label:"Good lighting",modifier:-5})
});
export const STEALTH_TERRAIN=Object.freeze({
  standard:Object.freeze({label:"Ordinary terrain",modifier:0}),
  dense:Object.freeze({label:"Forest, jungle or dense cover",modifier:2}),
  open:Object.freeze({label:"Plains, desert or open ground",modifier:-3})
});
export const STEALTH_CAMOUFLAGE_BONUS=2;
export function stealthCheckTerms({onFoot=true,underObservation=false,lighting="poor",terrain="standard",camouflage=false}={}) {
  if(!onFoot)throw new Error("Stealth is usable only on foot.");
  if(underObservation)throw new Error("Stealth cannot be attempted while under direct observation.");
  const light=STEALTH_LIGHTING[choice(lighting,Object.keys(STEALTH_LIGHTING),"lighting condition")];
  const ground=STEALTH_TERRAIN[choice(terrain,Object.keys(STEALTH_TERRAIN),"terrain condition")];
  const camo=camouflage?STEALTH_CAMOUFLAGE_BONUS:0;
  return {lighting:light,terrain:ground,camouflage:camo,total:light.modifier+ground.modifier+camo};
}

// Swimming (Compendium p. 42):
// - Base/Swimmer +1: 2.5 mph; +2/+3: 5 mph; +4+: 7.5 mph (only with fins, p. 47).
// - Untrained (<0): can tread water (0 mph) with <= 3 GE (or <= 10% body weight); heavier sinks.
// - Worn clothing in water: body armor & fireproof suit count as 2 GE each; improved body armor as 3 GE.
// - Encumbrance penalties: <=3 GE (10% wt) 0; 4-6 GE (20%) -2.5 mph; 7-9 GE (30%) -5 mph; >9 GE (>30%) -7.5 mph.
// - Speed below 0 mph means sinking.
// - Direction changes up to 90 degrees per move.
// - Breath-holding underwater: 30 s + 10 s per level above base (trained swimmers).
export const SWIM_MAX_TURN_DEGREES=90;
export function waterClothingGE(system,items=[]) {
  let ge=0;
  const armorType=system?.bodyArmorType??"legacy";
  const wornArmorItem=system?.wornArmor&&Array.isArray(items)?items.find(item=>item.id===system.wornArmor):null;
  const hasArmor=Boolean((system?.wornArmor||(system?.bodyArmor?.value??0)>0)&&!wornArmorItem?.system?.divingSet);
  if(hasArmor)ge+=["improved","blendedImproved"].includes(armorType)?3:2;
  const hasFireSuit=Boolean(system?.wornFireSuit&&(!items.length||items.some(item=>item.id===system.wornFireSuit&&!item.system?.storedIn)));
  if(hasFireSuit)ge+=2;
  return ge;
}
export function waterEncumbranceGE(system,items=[]) {
  const carry=Array.isArray(items)&&items.length?carriedGE(items,personalCarryLimit(system)):0;
  return Math.round((carry+waterClothingGE(system,items))*1e9)/1e9;
}
export function baseSwimSpeed(level=-1,{fins=false}={}) {
  finite(level,"Swimming level",{min:-1,integer:true});
  if(fins)return 7.5;
  if(level<0)return 0;
  if(level<=1)return 2.5;
  return 5;
}
export function swimEncumbrancePenalty({ge=0,weightLbs=null,bodyWeightLbs=BASE_BODY_WEIGHT_LBS}={}) {
  if(weightLbs!==null&&weightLbs!==undefined) {
    finite(weightLbs,"Carried weight",{min:0});
    finite(bodyWeightLbs,"Body weight",{min:1});
    const ratio=weightLbs/bodyWeightLbs;
    if(ratio<=0.1+1e-9)return 0;
    if(ratio<=0.2+1e-9)return 2.5;
    if(ratio<=0.3+1e-9)return 5;
    return 7.5;
  }
  finite(ge,"Water encumbrance GE",{min:0});
  if(ge<=3+1e-9)return 0;
  if(ge<=6+1e-9)return 2.5;
  if(ge<=9+1e-9)return 5;
  return 7.5;
}
export function breathHoldMaxSeconds(level=-1) {
  finite(level,"Swimming level",{min:-1,integer:true});
  return level>=0?30+level*10:0;
}
export function swimStatus({level=-1,fins=false,ge=0,weightLbs=null,bodyWeightLbs=BASE_BODY_WEIGHT_LBS,ruleset=CLASSIC_RULESET}={}) {
  const base=baseSwimSpeed(level,{fins});
  const penalty=swimEncumbrancePenalty({ge,weightLbs,bodyWeightLbs});
  const raw=base-penalty;
  const sinking=raw<0;
  const speed=Math.max(0,raw);
  const breathSeconds=breathHoldMaxSeconds(level);
  const perTurn=phasesPerTurn(ruleset);
  return {
    trained:level>=0,
    fins:Boolean(fins),
    baseSpeed:base,
    penalty,
    speed,
    sinking,
    treading:!sinking&&speed===0,
    canSwimUnderwater:level>=0&&!sinking,
    breathMaxSeconds:breathSeconds,
    breathMaxPhases:breathSeconds*perTurn,
    maxTurnDegrees:SWIM_MAX_TURN_DEGREES
  };
}
export function swimTurnAllowed(fromHeading,toHeading) {
  finite(fromHeading,"Previous heading");
  finite(toHeading,"Next heading");
  const diff=(((toHeading-fromHeading)%360)+360)%360;
  return Math.min(diff,360-diff)<=SWIM_MAX_TURN_DEGREES+1e-8;
}
export function breathHoldStatus({level=-1,elapsedPhases=0,ruleset=CLASSIC_RULESET}={}) {
  finite(elapsedPhases,"Elapsed underwater phases",{min:0,integer:true});
  const perTurn=phasesPerTurn(ruleset);
  const maxSeconds=breathHoldMaxSeconds(level),maxPhases=maxSeconds*perTurn;
  const remainingPhases=Math.max(0,maxPhases-elapsedPhases);
  return {
    maxSeconds,
    maxPhases,
    elapsedPhases,
    remainingPhases,
    remainingSeconds:Number((remainingPhases/perTurn).toFixed(2)),
    exhausted:maxPhases<=0||elapsedPhases>=maxPhases
  };
}
