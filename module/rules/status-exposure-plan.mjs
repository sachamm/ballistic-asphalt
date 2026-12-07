// SPDX-License-Identifier: GPL-3.0-only
// Internal proposals only. No scene selection, payload admission or world writes.
import {choice,die,finite} from "./validation.mjs";
import {addPersonalEffects,concussionEffects,effectDurations,flashEffects} from "./personal-effects.mjs";

const unresolved=reason=>({status:"unresolved",reason});
function classifyDomain(value) {
  const domain=choice(value??"unknown",["onFoot","occupant","rider","unknown"],"status target domain");
  if(domain==="unknown")return unresolved("target-domain");
  return domain==="onFoot"?null:{status:"unsupported",reason:"target-domain"};
}
const distanceValue=value=>value==null?null:finite(value,"Status distance",{min:0});
const transitionOffset=value=>finite(value,"Status phase offset",{min:0,max:1,integer:true});
const booleanValue=(value,name)=>value==null?null:choice(value,[false,true],name);
const visibilityValue=(value,name)=>choice(value??"unknown",["clear","blocked","unknown"],name);
function planned(incomingDamage,effects,roll,phaseOffset) {
  return {status:"planned",incomingDamage,effects:addPersonalEffects({},effects,{phaseOffset}),roll};
}
const noEffect=phaseOffset=>planned(0,effectDurations(),null,phaseOffset);

export function planConcussionExposure({domain,distance,cover,injuryExposure,roll,phaseOffset=0}={}) {
  const unsupported=classifyDomain(domain);if(unsupported)return unsupported;
  const offset=transitionOffset(phaseOffset),range=distanceValue(distance);
  const shelter=choice(cover??"unknown",["open","solid","opening","unknown"],"concussion cover");
  const exposure=choice(injuryExposure??"unknown",["exposed","blocked","unknown"],"concussion injury exposure");
  const actualRoll=roll==null?null:die(roll);
  if(range===null)return unresolved("distance");
  if(range>2)return noEffect(offset);
  if(shelter==="unknown")return unresolved("cover");
  if(range<=1&&exposure==="unknown")return unresolved("injury-exposure");
  const incomingDamage=range<=1&&exposure==="exposed"?1:0;
  if(actualRoll===null)return {status:"needs-roll",incomingDamage,formula:"1d6"};
  return planned(incomingDamage,concussionEffects(actualRoll,shelter),actualRoll,offset);
}

export function planFlashExposure({domain,distance,night,goggles,lineOfSight,smokeOrPaint,phaseOffset=0}={}) {
  const unsupported=classifyDomain(domain);if(unsupported)return unsupported;
  const offset=transitionOffset(phaseOffset),range=distanceValue(distance);
  const atNight=booleanValue(night,"flash night condition"),wornGoggles=booleanValue(goggles,"flash goggles condition");
  const sight=visibilityValue(lineOfSight,"flash line of sight"),cloud=visibilityValue(smokeOrPaint,"flash smoke or paint");
  if(range===null)return unresolved("distance");
  if(range>2||atNight===false)return noEffect(offset);
  if(atNight===null)return unresolved("night");
  if(sight==="blocked"||cloud==="blocked")return noEffect(offset);
  if(sight==="unknown"||cloud==="unknown")return unresolved("visibility");
  if(wornGoggles===null)return unresolved("goggles");
  return planned(0,flashEffects({night:true,goggles:wornGoggles}),null,offset);
}
