// SPDX-License-Identifier: GPL-3.0-only
import {choice,die,finite} from "./validation.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,phasesPerTurn} from "./ruleset.mjs";
export const PERSONAL_EFFECTS=["unconscious","stunned","blind","gasSevere","gasMild"];
const DELUXE_STUNNED_PENALTY=-3;
const DELUXE_CONCUSSION_INTACT_BONUS=3;
export function effectDurations(effects={}) {
  return Object.fromEntries(PERSONAL_EFFECTS.map(key=>[key,finite(effects[key]??0,`${key} duration`,{min:0,integer:true})]));
}
export function addPersonalEffects(current,addition,{phaseOffset=0}={}) {
  finite(phaseOffset,"Effect phase offset",{min:0,max:1,integer:true});const before=effectDurations(current),added=effectDurations(addition);
  return Object.fromEntries(PERSONAL_EFFECTS.map(key=>[key,Math.max(before[key],added[key]>0?added[key]+phaseOffset:0)]));
}
export function tickPersonalEffects(current,phases=1) {
  finite(phases,"Elapsed effect phases",{min:0,integer:true});return Object.fromEntries(Object.entries(effectDurations(current)).map(([key,value])=>[key,Math.max(0,value-phases)]));
}
export function personalImpairment(system,{ruleset=CLASSIC_RULESET}={}) {
  const effects=effectDurations(system.personalEffects);
  const stunnedPenalty=isDeluxeRuleset(ruleset)&&effects.stunned>0?DELUXE_STUNNED_PENALTY:0;
  return {unconscious:effects.unconscious>0,stunned:effects.stunned>0,blind:effects.blind>0,crawlOnly:effects.gasSevere>0,penalty:(effects.blind>0?-10:0)+(effects.gasSevere>0?-6:effects.gasMild>0?-2:0)+stunnedPenalty};
}
// The blinded -10 (Classic p. 59) for one attack: a person's own blindness
// (a flash) and a searchlight's blinding are one condition, never added twice.
export function sightPenalty(system,searchlight=0,{ruleset=CLASSIC_RULESET}={}) {
  const impaired=personalImpairment(system,{ruleset});
  return impaired.penalty+(impaired.blind?0:searchlight);
}
export const conscious=system=>system.health.value>=2&&!personalImpairment(system).unconscious;
export const controlsAvailable=(system,{ruleset=CLASSIC_RULESET}={})=>
  conscious(system)&&!(system.needleDrug?.active&&system.needleDrug.actionBlocked)&&
  (isDeluxeRuleset(ruleset)||!personalImpairment(system).stunned);
export function concussionEffects(result,cover="open",{ruleset=CLASSIC_RULESET}={}) {
  die(result);choice(cover,["open","solid","opening","intactVehicle"],"concussion cover");
  const deluxe=isDeluxeRuleset(ruleset);
  if(!deluxe&&cover==="intactVehicle")return effectDurations();
  const perTurn=phasesPerTurn(ruleset);
  const bonus=cover==="solid"?5:cover==="opening"?3:deluxe&&cover==="intactVehicle"?DELUXE_CONCUSSION_INTACT_BONUS:0;
  const total=result+bonus;
  const seconds=total<=2?{unconscious:600}:total===3?{unconscious:60,stunned:180}:total===4?{unconscious:10,stunned:130}:total===5?{stunned:30}:total===6?{stunned:10}:{};
  return effectDurations(Object.fromEntries(Object.entries(seconds).map(([key,value])=>[key,value*perTurn])));
}
export function flashEffects({night=false,goggles=false,ruleset=CLASSIC_RULESET}={}) {
  const perTurn=phasesPerTurn(ruleset);
  return effectDurations({blind:night?(goggles?2*perTurn:perTurn):0});
}
export function irritantEffects(result,{phase=1,protectedFromGas=false,ruleset=CLASSIC_RULESET}={}) {
  die(result);
  const perTurn=phasesPerTurn(ruleset);
  finite(phase,"Exposure phase",{min:1,max:perTurn,integer:true});
  return effectDurations(protectedFromGas?{}:result===1?{unconscious:300*perTurn}:result<=4?{gasSevere:60*perTurn}:{gasMild:4*perTurn+1-phase});
}
