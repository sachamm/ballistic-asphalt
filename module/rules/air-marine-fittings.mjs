// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992), pp. 121–122, 126 and 129.
import {choice,finite} from "./validation.mjs";
import {isTurretMount} from "./turrets.mjs";
import {POD_KIND} from "./weapon-pods.mjs";

export const CATALOG="catalog-from-hell-1992";
export const wingLimits={heliOneMan:0,heliSmall:1,heliStandard:2,heliTransport:4};
const pairs=[[0,0,0],[2500,200,10],[5000,400,15],[10000,750,18],[25000,1000,20]];
export const wingDP=size=>pairs[size]?.[2]??0;
export function wingPair(body,size=0,armor=0) {
  choice(body,Object.keys(wingLimits),"helicopter body");
  finite(size,"Weapon wing size",{integer:true,min:0,max:wingLimits[body]});
  finite(armor,"Armor per wing",{integer:true,min:0,max:size?10:0});
  const [price,mass,dp]=pairs[size];
  return {cost:price+20*armor,weight:mass+8*armor,dp,armor,size};
}
export function wingFitErrors({body,weaponWingSize,wingArmor,maneuverFoils},loads) {
  const errors=[];
  let pair;
  try {pair=wingPair(body,weaponWingSize,wingArmor);}
  catch(error){return [error.message];}
  if(pair.size&&maneuverFoils>1)errors.push("Weapon wings already supply one of the two maneuver foil sets.");
  const pods={left:0,right:0},spaces={left:0,right:0};
  for(const {data,space,weight} of loads) {
    const side=data.wingSide;
    if(!side) {
      if(pair.size&&data.kind===POD_KIND)errors.push("Move side pods under the weapon wings.");
      continue;
    }
    if(!pair.size||!Object.hasOwn(spaces,side)) {
      errors.push("Select an installed weapon wing.");
      continue;
    }
    if(data.kind===POD_KIND) {
      if(data.mount!==side||data.capacity>pair.size)errors.push("Match the pod to its wing side and capacity.");
      pods[side]+=weight;
    } else if(data.podSide) {
      if(data.podSide!==side)errors.push("A pod weapon must travel with its pod.");
    } else {
      if(!space||["plant","turret","rotorCamera"].includes(data.kind)||isTurretMount(data.mount))
        errors.push("Only space-taking equipment and fixed weapons fit in a wing.");
      spaces[side]+=space;
    }
  }
  for(const {data,weight} of loads)if(Object.hasOwn(pods,data.podSide))pods[data.podSide]+=weight;
  if(pair.size&&Math.abs(pods.left-pods.right)>1e-8)errors.push("Balance loaded pods at equal weight under the two wings.");
  for(const side of Object.keys(spaces))if(spaces[side]>pair.size)errors.push("Capacity exceeded in the "+side+" weapon wing.");
  return errors;
}

export function rotorCamera({infrared=false,laser=false,intensification=false}={},items=[]) {
  const fitted=kind=>items.some(item=>{const d=item.system??item;return d.kind===kind&&d.location!=="cargo"&&d.durability?.value>0;});
  if(infrared&&!fitted("irSight"))throw new Error("Infrared camera mode requires an infrared sight.");
  if(intensification&&!fitted("lightIntensifier"))throw new Error("Fit light intensification to the helicopter first.");
  return {kind:"rotorCamera",cost:5000+(infrared?1500:0)+(laser?1000:0)+(intensification?250:0),
    weight:laser?150:100,spaces:1,durability:{value:1,max:1},naval:{infrared,laser,intensification}};
}
// Test the ray at the obstruction. Using the mast for sight never lifts the weapon itself.
export function mastSight({altitude,targetHeight,range,coverDistance,coverHeight}) {
  finite(range,"Sight distance",{min:Number.EPSILON});
  finite(coverDistance,"Cover distance",{min:0,max:range});
  for(const height of [altitude,targetHeight,coverHeight])finite(height,"Height in inches",{min:0});
  const t=coverDistance/range;
  return (altitude+0.25)*(1-t)+targetHeight*t>coverHeight;
}

export function keelActive(system) {
  const design=system?.design;
  return Boolean(design?.externalKeel&&["speedboat","cruiser","yacht"].includes(design.body)&&
    !(design.hydrofoils&&system.turnState?.boat?.foilsRaised));
}
export const effectiveSea=(system,sea="calm")=>keelActive(system)&&sea!=="majorStorm"?"calm":sea;
export const keelHazard=(active,difficulty)=>Math.max(0,difficulty-(active?2:0));
export function keelPerformance(system,stats) {
  if(!system.design.externalKeel||!system.design.hydrofoils||!system.turnState?.boat?.foilsRaised)return stats;
  return {...stats,handlingClass:stats.foilHandlingClass,topSpeed:stats.topSpeedFoils};
}
export function marineNoise(system,items,range) {
  finite(range,"Listening distance",{min:0});
  const quiet=system.topSpeed>0&&Math.abs(system.speed)<=system.topSpeed/4&&items.some(({system:d})=>
    d.kind==="propSilencer"&&d.location!=="cargo"&&d.durability.value>0);
  return {quiet,canHome:!quiet,withinHearingLimit:!quiet||range<=4};
}
