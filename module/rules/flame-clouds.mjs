// SPDX-License-Identifier: GPL-3.0-only
// Flame clouds (Compendium 1990, pp. 31 and 79; issue #27): a cloud that looks like paint, catches fire one phase
// after it is laid, burns for two turns and leaves ordinary smoke. While it burns it damages every armor facing and
// every tire of a vehicle in it, and burns a person on foot in it.
// Pure helpers only.
import {CLASSIC_RULESET,phasesPerTurn,scalePhases} from "./ruleset.mjs";
export const FLAME_CLOUD_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:79});
// The field kinds: the weapon and the burning cloud, and the same cloud before it is alight.
export const FLAME_CLOUD="flameCloud";
export const FLAME_MIST="flameMist";
// Rolled once for each armor facing and once for each tire.
export const FLAME_CLOUD_DAMAGE="1d6-1";
// Driving into a burning cloud.
export const FLAME_CLOUD_HAZARD=2;
// Phases from laying to ignition, and phases it then burns (two turns).
export const FLAME_CLOUD_FUSE=1;
export const FLAME_CLOUD_BURN=10;
export const flameCloudTiming=({ruleset=CLASSIC_RULESET}={})=>({fuse:scalePhases(FLAME_CLOUD_FUSE,ruleset),burn:2*phasesPerTurn(ruleset)});
// The fire table's row (p. 31), the same for every flame cloud weapon.
export const FLAME_CLOUD_FIRE=Object.freeze({modifier:3,duration:1});

// Tire damage meets the wheel's shroud first, then its hub, then the tire: no die decides it.
// `layers`: [{plastic, metal}] in that order. Returns what each layer keeps and what reaches the tire.
export function throughWheelArmor(amount,layers) {
  let left=Math.max(0,amount);
  const kept=layers.map(layer=>{
    const plastic=Math.max(0,layer.plastic??0),metal=Math.max(0,layer.metal??0),fromPlastic=Math.min(plastic,left);left-=fromPlastic;
    const fromMetal=Math.min(metal,left);left-=fromMetal;
    return {plastic:plastic-fromPlastic,metal:metal-fromMetal};
  });
  return {layers:kept,tire:left};
}
// The facing that carries the cloud's one fire modifier: the one with the least armor left.
export function weakestFacing(armor,facings) {
  const total=face=>(armor?.[face]?.value??0)+(armor?.[face]?.metal??0);
  return facings.reduce((worst,face)=>total(face)<total(worst)?face:worst,facings[0]);
}
// A person on foot is burned on entering a burning cloud and again once a turn (P phases) while they stay.
// `prior`: the burning cloud's record of them, {uuid, stamp}, or nothing.
export const footBurnDue=(prior,stamp,{ruleset=CLASSIC_RULESET}={})=>!prior||stamp-prior.stamp>=phasesPerTurn(ruleset);
