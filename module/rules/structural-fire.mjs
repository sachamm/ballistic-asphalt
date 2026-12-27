// SPDX-License-Identifier: GPL-3.0-only
// Classic pp. 27, 36-37. All distances on the firing line are tabletop inches.
import {die,finite} from "./validation.mjs";
import {rayIntersection} from "./geometry.mjs";

export function structureModifiers(modifiers,kind) {
  if(kind==="building"){modifiers.location=10;modifiers.stationaryTarget=0;}
  if(kind==="lamppost")modifiers.location=-6;
}

export function openingHit(damage,dp,margin) {
  finite(damage,"Damage",{min:0});
  finite(dp,"Wall DP",{min:1});
  finite(margin,"Margin");
  return {wall:damage,person:margin>=2?damage:Math.max(0,damage-dp)};
}

export function buildingMiss(from,to,roll) {
  if(from===to)return {kind:"level"};
  die(roll);
  if(from>to)return {kind:"down",inches:roll};
  if(roll>=5)return {kind:"clear"};
  const stories=roll<=2?1:2;
  return {kind:"up",stories,elevation:to+stories*10};
}

export function shotPoint(ray,range) {
  const a=ray.rotation*Math.PI/180;
  return {x:ray.x+Math.sin(a)*range,y:ray.y-Math.cos(a)*range};
}

export function firstWall(sections,ray,min=0,max=Infinity) {
  let first=null;
  for(const section of sections) {
    if(!section.collapseAt)continue;
    const distance=rayIntersection(ray,section.points);
    if(!Number.isFinite(distance)||distance<min-1e-7||distance>max+1e-7||first&&distance>=first.distance)continue;
    first={section,distance,impact:shotPoint(ray,distance)};
  }
  return first;
}

// The base is the Region's lower elevation, or the lowest assigned floor.
// A roof is outside the building. Without a height use the source level.
export function buildingSpan({bottom,top,heightFeet,base=0}) {
  const low=Number.isFinite(bottom)?bottom:base;
  const high=Number.isFinite(top)&&top>low?top:heightFeet>0?low+heightFeet:null;
  return high===null?null:{low,high};
}
