// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 25: where a line of fire starts and what it may be drawn to (Sacha's ruling of 2026-12-25, issue #34).
// A turret weapon fires from the middle of its counter and any other weapon from the middle of the side it is mounted
// on. The line may end at any part of the target's counter.
import {counterCorners,counterPoint,movementPreview,rayIntersection} from "./geometry.mjs";
import {pointInPolygon} from "./terrain.mjs";

const SIDES=Object.freeze({front:[0.5,0],rear:[-0.5,0],left:[0,-0.5],right:[0,0.5]});
// A long vehicle's side has two places, so each fires from the middle of its own half (Compendium 1990 pp. 59, 64).
const LONG_SIDES=Object.freeze({...SIDES,left:[0.25,-0.5],right:[0.25,0.5],leftBack:[-0.25,-0.5],rightBack:[-0.25,0.5]});

// The point a weapon fires from. `counter` is {pose,length,width} in inches. Anything without a side of its own (a
// turret, a person on foot, a cycle's driver) fires from the middle.
// A truck's cab is the front third of its counter (p. 61): a weapon on the cab fires from the middle of the cab's
// side, one on the bed from the middle of the bed's, and one on the cab's back or the bed's front from the join.
const TRUCK_SIDES=Object.freeze({...SIDES,left:[1/3,-0.5],right:[1/3,0.5],leftBack:[-1/6,-0.5],rightBack:[-1/6,0.5],cabBack:[1/6,0],bedFront:[1/6,0]});
export function firingPoint({pose,length,width},mount="",{long=false,truck=false}={}) {
  const sides=truck?TRUCK_SIDES:long?LONG_SIDES:SIDES;
  if(!Object.hasOwn(sides,mount))return {x:pose.x,y:pose.y};
  const [forward,right]=sides[mount];
  return counterPoint(pose,forward*length,right*width);
}

// The parts of a counter a line is tried to: its middle first, then points at most a quarter inch apart over the whole
// counter out to its very edges and corners, the nearest to the middle first. Arc and range are judged to these.
export const PART_SPACING=0.25;
export function counterParts({pose,length,width}) {
  const steps=size=>{const count=Math.max(2,2*Math.ceil(size/PART_SPACING/2-1e-9));return Array.from({length:count+1},(_,index)=>(index/count-0.5)*size);};
  const offsets=steps(length).flatMap(forward=>steps(width).map(right=>({forward,right,reach:Math.hypot(forward,right)})));
  offsets.sort((a,b)=>a.reach-b.reach||b.forward-a.forward||a.right-b.right);
  return offsets.map(({forward,right},index)=>index?counterPoint(pose,forward,right):{x:pose.x,y:pose.y});
}

// Where the line to a part ends: a hair inside the counter, so that a wall or another counter flush with its edge is
// still in the way, and the line surely meets the counter.
export const justInside=(part,middle)=>({x:middle.x+(part.x-middle.x)*0.999,y:middle.y+(part.y-middle.y)*0.999});
// The length of a line in inches, without the last digits' rounding: an edge exactly at maximum range is in range.
export const lineLength=(from,to)=>Math.round(Math.hypot(to.x-from.x,to.y-from.y)*1e9)/1e9;

export function outOfArc(message) {const error=new Error(message);error.outOfArc=true;return error;}

// The first part `attempt(point)` can be fired at. It throws when a line is refused, and returns {worse} for one
// that works at a cost, the greater the worse: the cheapest is used, and only when no other part is free. When every part is refused the first
// refusal is given, but one about something in the way comes before one about the arc.
export function chooseLine(points,attempt) {
  let costly=null,refusal=null;
  for(const point of points) {
    try {
      const line=attempt(point);
      if(!line.worse)return line;
      if(!costly||line.worse<costly.worse)costly=line;
    } catch(error) {
      // A fault in the program is no refusal, and neither are walls that can't be read.
      if(error?.wallsUnreadable||error instanceof TypeError||error instanceof ReferenceError)throw error;
      if(!refusal||(refusal.outOfArc&&!error?.outOfArc))refusal=error;
    }
  }
  if(costly)return costly;
  throw refusal??new Error("There is nothing to aim at.");
}
// How far along a line it meets a counter, or Infinity: none at all for a counter that touches or covers the line's
// start. It is measured from a hair behind the start, where rounding can't hide an edge that lies exactly on it.
const HAIR=1e-6;
export function reachesCounter(ray,{pose,length,width}) {
  const corners=counterCorners(pose,length,width),behind=movementPreview(ray,{distance:HAIR,reverse:true});
  return pointInPolygon(behind,corners)?0:Math.max(0,rayIntersection(behind,corners)-HAIR);
}
// The heading from one point to another, north at zero and clockwise; `none` when they are one point.
export const lineHeading=(from,to,none=0)=>Math.hypot(to.x-from.x,to.y-from.y)<HAIR?none:Math.atan2(to.x-from.x,from.y-to.y)*180/Math.PI;
