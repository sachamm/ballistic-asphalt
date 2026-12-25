// SPDX-License-Identifier: GPL-3.0-only
import {choice,die,finite} from "./validation.mjs";
export const PERSONAL_EFFECTS=["unconscious","stunned","blind","gasSevere","gasMild"];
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
export function personalImpairment(system) {
  const effects=effectDurations(system.personalEffects);
  return {unconscious:effects.unconscious>0,stunned:effects.stunned>0,blind:effects.blind>0,crawlOnly:effects.gasSevere>0,penalty:(effects.blind>0?-10:0)+(effects.gasSevere>0?-6:effects.gasMild>0?-2:0)};
}
// The blinded -10 (Classic p. 59) for one attack: a person's own blindness
// (a flash) and a searchlight's blinding are one condition, never added twice.
export function sightPenalty(system,searchlight=0) {
  const impaired=personalImpairment(system);
  return impaired.penalty+(impaired.blind?0:searchlight);
}
export const conscious=system=>system.health.value>=2&&!personalImpairment(system).unconscious;
export const controlsAvailable=system=>conscious(system)&&!personalImpairment(system).stunned;
export function concussionEffects(result,cover="open") {
  die(result);choice(cover,["open","solid","opening","intactVehicle"],"concussion cover");
  if(cover==="intactVehicle")return effectDurations();
  const total=result+(cover==="solid"?5:cover==="opening"?3:0);
  const seconds=total<=2?{unconscious:600}:total===3?{unconscious:60,stunned:180}:total===4?{unconscious:10,stunned:130}:total===5?{stunned:30}:total===6?{stunned:10}:{};
  return effectDurations(Object.fromEntries(Object.entries(seconds).map(([key,value])=>[key,value*5])));
}
export function flashEffects({night=false,goggles=false}={}) {return effectDurations({blind:night?(goggles?10:5):0});}
export function irritantEffects(result,{phase=1,protectedFromGas=false}={}) {
  die(result);finite(phase,"Exposure phase",{min:1,max:5,integer:true});
  return effectDurations(protectedFromGas?{}:result===1?{unconscious:1500}:result<=4?{gasSevere:300}:{gasMild:21-phase});
}
