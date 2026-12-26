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
// A cloud streamer (Compendium 1990, p. 79) lays a line this many counters long from the side it is mounted on.
export const STREAMER_COUNTERS=5;
export const STREAMER_LOADS=Object.freeze(["smoke","irritant","paint","flameCloud"]);
// Whether this weapon is a cloud streamer: it names the field its line is made of.
export const cloudStreamer=data=>STREAMER_LOADS.includes(data?.lineKind)&&smokeLineLength(data)>0;
// The field its counters are: a streamer's own load; for a rocket, tear gas when so loaded, else smoke.
export const smokeLineKind=data=>STREAMER_LOADS.includes(data?.lineKind)?data.lineKind:data?.gasLoad===true?"irritant":"smoke";

// How far along the line the vehicle's counter reaches, measured from its center, within the strip the smoke
// counters cover. The first smoke counter starts there, so it touches the vehicle and never overlaps it. The
// vehicle's rectangle is cut to the strip (half the smoke counter's width either side of the line) and its
// farthest point along the line is taken. `relative`: the line's bearing from the vehicle's heading, in radians.
function reachAlongLine(length,width,relative) {
  const ux=Math.cos(relative),uy=Math.sin(relative),nx=-uy,ny=ux,half=SMOKE_COUNTER_WIDTH/2;
  // Corners as (forward, right) from the center.
  let shape=[[length/2,width/2],[length/2,-width/2],[-length/2,-width/2],[-length/2,width/2]];
  for(const sign of [1,-1]) {
    const inside=point=>sign*(point[0]*nx+point[1]*ny)<=half+1e-12,next=[];
    for(let index=0;index<shape.length;index++) {
      const from=shape[index],to=shape[(index+1)%shape.length],a=sign*(from[0]*nx+from[1]*ny)-half,b=sign*(to[0]*nx+to[1]*ny)-half;
      if(inside(from))next.push(from);
      if((a<-1e-12&&b>1e-12)||(a>1e-12&&b<-1e-12)){const t=a/(a-b);next.push([from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t]);}
    }
    shape=next;
  }
  return Math.max(...shape.map(point=>point[0]*ux+point[1]*uy));
}

// The line from a counter toward a point. `counter`: {pose:{x,y,rotation},length,width} in inches, rotation in
// degrees clockwise from up. Returns the line's bearing (0 to 360) and each counter's center. The first counter
// touches the vehicle's counter without overlapping it. A corner stream starts
// at its actual port and has already been checked against its outward quadrant.
export function smokeLine(counter,toward,count,corner=null) {
  const {length,width}=counter,pose=corner?{...counter.pose,...corner}:counter.pose;
  for(const value of [pose.x,pose.y,pose.rotation,toward.x,toward.y])finite(value,"Smoke line geometry");
  finite(length,"Counter length",{min:Number.EPSILON});finite(width,"Counter width",{min:Number.EPSILON});
  finite(count,"Smoke counters",{min:1,integer:true});
  const dx=toward.x-pose.x,dy=toward.y-pose.y,distance=Math.hypot(dx,dy);
  if(distance<1e-6)throw new Error("Choose a ground point away from the vehicle's center to give the smoke line a direction.");
  const bearing=((Math.atan2(dx,-dy)*180/Math.PI)%360+360)%360,relative=(bearing-pose.rotation)*Math.PI/180;
  const edge=corner?0:reachAlongLine(length,width,relative);
  const ux=dx/distance,uy=dy/distance;
  const counters=Array.from({length:count},(_,index)=>{const reach=edge+SMOKE_COUNTER_LENGTH*(index+0.5);return {x:pose.x+ux*reach,y:pose.y+uy*reach};});
  return {bearing,edge,counters};
}
