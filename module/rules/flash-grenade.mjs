// SPDX-License-Identifier: GPL-3.0-only
// Flash grenades (Classic p. 36, with the searchlight blindness of p. 59).
// Night only: a person within 2" with a clear line to the blast is blinded
// for 1 second, 2 with light-intensifier goggles. Sacha (2026-12-24, Q3):
// people inside cars are blinded too, through the windows, like a searchlight.
import {choice,finite} from "./validation.mjs";
import {flashEffects} from "./personal-effects.mjs";
import {withinBlastReach} from "./grenade-interactions.mjs";

export const FLASH_RADIUS=2;

// `line`: "clear" when nothing solid, no smoke and no paint lies between.
export function flashExposure({distance,night=false,line="clear",goggles=false}={}) {
  finite(distance,"Flash distance",{min:0});choice(night,[false,true],"flash night condition");
  choice(line,["clear","blocked"],"flash line");choice(goggles,[false,true],"flash goggles");
  if(!night)return {status:"clear",reason:"daylight"};
  if(!withinBlastReach(distance,FLASH_RADIUS))return {status:"clear",reason:"out of reach"};
  if(line==="blocked")return {status:"clear",reason:"no line"};
  return {status:"blinded",effects:flashEffects({night:true,goggles})};
}
