// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 14, evening-out: after a maneuver that leaves the counter
// parallel to the grid lines, the owner may move it a fraction of a square in
// any direction to put it exactly on the grid lines. It is D0 and changes
// neither speed nor handling. Pure helpers only; no Foundry globals.
import {finite,choice} from "./validation.mjs";

export const SQUARE=0.25;
const DIRECTIONS=[-1,0,1];

const normal=angle=>((angle%360)+360)%360;
// True when the counter's sides run along the grid lines (within `tolerance`
// degrees of a multiple of 90).
export function parallelToGrid(rotation,tolerance=1e-6) {
  finite(rotation,"Facing");
  const off=normal(rotation)%90;
  return Math.min(off,90-off)<=tolerance;
}

// Gap from an edge coordinate back to the grid line at or before it, in [0, SQUARE).
const gapBelow=value=>((value%SQUARE)+SQUARE)%SQUARE;

// Per axis, where the counter's near edge (left or top) sits against the
// quarter-inch grid. `aligned` axes are already on a line within `tolerance`
// inches; `down` and `up` are the offsets to the line before and after it.
// `tolerance` applies to the counter's position; its size must be whole
// squares to within a millionth of an inch.
export function gridOffsets({pose,length,width},tolerance=1e-6) {
  if(!parallelToGrid(pose.rotation))throw new Error("The counter is not parallel to the grid lines.");
  finite(length,"Counter length",{min:Number.EPSILON});finite(width,"Counter width",{min:Number.EPSILON});
  const across=Math.round(normal(pose.rotation)/90)%2===0;
  const half={x:(across?width:length)/2,y:(across?length:width)/2};
  for(const size of [length,width]) {
    const gap=gapBelow(size);
    if(Math.min(gap,SQUARE-gap)>1e-6)throw new Error("Only counters measuring whole quarter-inch squares can be evened out.");
  }
  const axis=key=>{
    const gap=gapBelow(pose[key]-half[key]);
    const aligned=Math.min(gap,SQUARE-gap)<=tolerance;
    return {aligned,down:-gap,up:gap<=tolerance?0:SQUARE-gap};
  };
  return {x:axis("x"),y:axis("y")};
}

// The evened-out pose. `dx` and `dy` are -1, 0 or +1: the owner's direction
// on each axis (left/up is -1). An axis already on the grid takes 0; an axis
// off it must name a direction. The move is under one square on each axis.
export function evenOutPose(shape,{dx,dy},tolerance=1e-6) {
  const offsets=gridOffsets(shape,tolerance),move={};
  for(const [key,value] of [["x",dx],["y",dy]]) {
    const direction=choice(value,DIRECTIONS,`${key.toUpperCase()} direction`),axis=offsets[key];
    if(axis.aligned) {
      if(direction!==0)throw new Error(`The counter is already on the grid lines along ${key.toUpperCase()}.`);
      // An axis on the grid within tolerance keeps its saved coordinate.
      move[key]=0;
    } else {
      if(direction===0)throw new Error(`Choose a direction along ${key.toUpperCase()}; the counter is between grid lines.`);
      move[key]=direction<0?axis.down:axis.up;
    }
  }
  if(offsets.x.aligned&&offsets.y.aligned)throw new Error("The counter is already exactly on the grid lines.");
  return {...shape.pose,x:shape.pose.x+move.x,y:shape.pose.y+move.y};
}

// The convex hull of a set of points (monotone chain), counter-clockwise in
// screen coordinates. A counter translated without turning sweeps exactly the
// hull of its start and end corners.
export function convexHull(points) {
  const sorted=[...points].sort((a,b)=>a.x-b.x||a.y-b.y);
  if(sorted.length<3)return sorted;
  const cross=(o,a,b)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x);
  const half=list=>{const out=[];for(const point of list){while(out.length>=2&&cross(out.at(-2),out.at(-1),point)<=0)out.pop();out.push(point);}out.pop();return out;};
  return [...half(sorted),...half(sorted.reverse())];
}

// Points along the straight segment from `from` to `to` at which the effective
// surface must be read: both ends, and the midpoint of every stretch between
// successive crossings of a polygon edge. Within such a stretch the point is
// inside or outside each polygon throughout, so these samples see every
// surface the segment passes over.
export function segmentSamples(from,to,polygons) {
  const dx=to.x-from.x,dy=to.y-from.y,cuts=[0,1];
  for(const polygon of polygons)for(let i=0;i<polygon.length;i++) {
    const a=polygon[i],b=polygon[(i+1)%polygon.length],ex=b.x-a.x,ey=b.y-a.y,denominator=dx*ey-dy*ex;
    if(Math.abs(denominator)<1e-12) {
      // Parallel edges: their endpoints, projected onto the segment, bound the stretches.
      const length=dx*dx+dy*dy;
      if(length>0)for(const point of [a,b]){const t=((point.x-from.x)*dx+(point.y-from.y)*dy)/length;if(t>0&&t<1)cuts.push(t);}
      continue;
    }
    const t=((a.x-from.x)*ey-(a.y-from.y)*ex)/denominator,u=((a.x-from.x)*dy-(a.y-from.y)*dx)/denominator;
    if(t>0&&t<1&&u>=-1e-9&&u<=1+1e-9)cuts.push(t);
  }
  const sorted=[...new Set(cuts)].sort((x,y)=>x-y),at=t=>({x:from.x+dx*t,y:from.y+dy*t});
  const samples=sorted.map(at);
  for(let i=1;i<sorted.length;i++)samples.push(at((sorted[i-1]+sorted[i])/2));
  return samples;
}
