// SPDX-License-Identifier: GPL-3.0-only
// Smoke and tear gas rockets (Compendium 1990, p. 81; where the line lies is from Catalog from Hell 1992, p. 33).
// A rocket loaded this way does no damage. It lays a line of ordinary smoke counters, each 1 inch long and
// 1/2 inch wide, end to end: two for each die the plain rocket would roll. The line starts at the side of the
// firing vehicle and runs in a direction the firer chooses inside the weapon's arc.
import {finite} from "./validation.mjs";

export const SMOKE_COUNTER_LENGTH=1;
export const SMOKE_COUNTER_WIDTH=0.5;

// Counters in the line: twice the dice of the plain rocket's damage ("3d6" gives 6, "1d6-1" gives 2).
export function smokeLineCounters(damage) {
  const dice=Number(/^(\d{1,3})d6/.exec(String(damage))?.[1]??0);
  return dice*2;
}

// Whether this weapon lays a smoke line when fired, and how many counters long.
export const smokeLineLength=data=>Number.isInteger(data?.smokeLine)&&data.smokeLine>0?data.smokeLine:0;
// The field its counters are: tear gas when so loaded, else smoke.
export const smokeLineKind=data=>data?.gasLoad===true?"irritant":"smoke";

// The line from a counter toward a point. `counter`: {pose:{x,y,rotation},length,width} in inches, rotation in
// degrees clockwise from up. Returns the line's bearing and each counter's center, the first one touching the
// counter's edge where the line leaves it.
export function smokeLine(counter,toward,count) {
  const {pose,length,width}=counter;
  for(const value of [pose.x,pose.y,pose.rotation,toward.x,toward.y])finite(value,"Smoke line geometry");
  finite(length,"Counter length",{min:Number.EPSILON});finite(width,"Counter width",{min:Number.EPSILON});
  finite(count,"Smoke counters",{min:1,integer:true});
  const dx=toward.x-pose.x,dy=toward.y-pose.y,distance=Math.hypot(dx,dy);
  if(distance<1e-6)throw new Error("Choose a ground point away from the vehicle's center to give the smoke line a direction.");
  const bearing=Math.atan2(dx,-dy)*180/Math.PI,relative=(bearing-pose.rotation)*Math.PI/180;
  // From the center to the counter's edge along the line.
  const along=Math.abs(Math.cos(relative)),across=Math.abs(Math.sin(relative));
  const edge=Math.min(along>1e-9?length/2/along:Infinity,across>1e-9?width/2/across:Infinity);
  const ux=dx/distance,uy=dy/distance;
  const counters=Array.from({length:count},(_,index)=>{const reach=edge+SMOKE_COUNTER_LENGTH*(index+0.5);return {x:pose.x+ux*reach,y:pose.y+uy*reach};});
  return {bearing,edge,counters};
}
