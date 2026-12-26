// SPDX-License-Identifier: GPL-3.0-only
// Optional terrain rules from the road atlases (issue #311; off by default behind the Road Atlases world setting):
// - Dense wet woods (Atlas 3, p. 46): 20 mph cap for vehicles, half speed on foot, -1/inch inside and -1 across the edge.
// - Light brush (Atlas 6, p. 46): no movement effect, -1 per full inch of brush (negated by radar or infrared), blocks lasers.
// - Road hole (Atlas 1, p. 25): after each full inch of movement over a hole, 1d6 < covered 1/4" squares falls in.
// - Pool or pit edge (Atlas 4, p. 50): any overlap calls for a Control Roll (fail falls in); > 50% overlap is automatic.
// - Shootable ceiling (Atlas 3, p. 48): 1" square is +5 to hit; 5+ DP in one attack drops 1d6 debris on everything beneath.
// Pure helpers only: no Foundry globals. All coordinates and lengths are in tabletop inches.
import {counterCorners,counterPoint} from "./geometry.mjs";
import {mergedLength,polygonIntervals} from "./hazards.mjs";
import {pointInPolygon,polygonsOverlapInterior} from "./terrain.mjs";
import {die,finite,nonnegative} from "./validation.mjs";

export const ROAD_ATLAS_PUBLICATION="road-atlases";
export const ROAD_ATLAS_SOURCE=Object.freeze({publication:ROAD_ATLAS_PUBLICATION});
export const WOODS_SOURCE=Object.freeze({publication:ROAD_ATLAS_PUBLICATION,page:46});
export const BRUSH_SOURCE=Object.freeze({publication:ROAD_ATLAS_PUBLICATION,page:46});
export const HOLE_SOURCE=Object.freeze({publication:ROAD_ATLAS_PUBLICATION,page:25});
export const PIT_SOURCE=Object.freeze({publication:ROAD_ATLAS_PUBLICATION,page:50});
export const CEILING_SOURCE=Object.freeze({publication:ROAD_ATLAS_PUBLICATION,page:48});
export const ATLAS_TERRAIN_KINDS=Object.freeze(["woods","brush","hole","pit","ceiling"]);

export const WOODS_MAX_SPEED=20;
export const WOODS_HALF_SPEED_NOTE="half speed in dense wet woods (Road Atlas 3, p. 46)";
export const CEILING_TO_HIT_BONUS=5;
export const CEILING_DEFAULT_DP=5;
export const CEILING_DEBRIS_DAMAGE="1d6";

const EPSILON=1e-9;
const PEDESTRIAN_SQUARE=0.25;
const uniqueRegions=list=>{
  const seen=new Set();
  return list.filter(region=>{const key=region.id??region.name;if(seen.has(key))return false;seen.add(key);return true;});
};

// --- Dense wet woods (Atlas 3, p. 46) ---

export function woodsUnder(regions,poses,{length,width}) {
  if(!Array.isArray(regions)||!Array.isArray(poses))throw new RangeError("Regions and poses must be arrays.");
  const woods=regions.filter(region=>region.kind==="woods");
  if(!woods.length||!poses.length)return [];
  const footprints=poses.map(pose=>counterCorners(pose,length,width));
  return uniqueRegions(woods.filter(region=>footprints.some(footprint=>polygonsOverlapInterior(footprint,region.points))).map(({id,name})=>({id,name})));
}

export function pedestrianWoodsAt(regions,pose) {
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  const square=counterCorners({x:pose.x,y:pose.y,rotation:0},PEDESTRIAN_SQUARE,PEDESTRIAN_SQUARE);
  return uniqueRegions(regions.filter(region=>region.kind==="woods"&&polygonsOverlapInterior(square,region.points)).map(({id,name})=>({id,name})));
}

export function woodsSpeedRefusal(names) {
  return `Vehicles cannot travel faster than ${WOODS_MAX_SPEED} mph in dense wet woods (${names.join(", ")}). Slow to ${WOODS_MAX_SPEED} mph or less first.`;
}

// Merge overlapping/adjacent [a, b] intervals in [0, 1].
function mergeIntervals(raw) {
  const sorted=raw.filter(([a,b])=>b-a>EPSILON).sort((u,v)=>u[0]-v[0]||u[1]-v[1]);
  const merged=[];
  for(const [a,b] of sorted) {
    const last=merged.at(-1);
    if(last&&a<=last[1]+EPSILON)last[1]=Math.max(last[1],b);
    else merged.push([a,b]);
  }
  return merged;
}

// Range modifier when a line of fire touches dense wet woods (Atlas 3, p. 46).
// Returns null if the line does not enter any woods Region (caller uses standard Classic range).
// Inside woods: -1 per full inch (point-blank +4 only if wholly inside at < 1" with no perimeter crossing).
// Crossing a perimeter line: immediate -1 and range measurement restarts from 0 at the line
// (-1 per 4" outside, -1 per 1" inside).
export function woodsRangeModifier(from,to,regions) {
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  const woods=regions.filter(region=>region.kind==="woods");
  if(!woods.length)return null;
  const total=Math.hypot(to.x-from.x,to.y-from.y);
  if(total<=EPSILON) {
    const inWoods=woods.some(region=>pointInPolygon(from,region.points));
    return inWoods?4:null;
  }
  const inside=mergeIntervals(woods.flatMap(region=>polygonIntervals(from,to,region.points)));
  if(!inside.length)return null;
  // Wholly inside woods from start to end: no perimeter crossing.
  if(inside.length===1&&inside[0][0]<=EPSILON&&inside[0][1]>=1-EPSILON) {
    return total<1-EPSILON?4:-Math.floor(total+EPSILON);
  }
  // Partition [0, 1] into alternating outside/inside segments; every interior split is a perimeter crossing (-1).
  let modifier=0,cursor=0,crossings=0;
  for(const [a,b] of inside) {
    if(a>cursor+EPSILON) {
      modifier-=Math.floor((a-cursor)*total/4+EPSILON);
      crossings++;
    }
    modifier-=Math.floor((b-a)*total+EPSILON);
    if(b<1-EPSILON)crossings++;
    cursor=b;
  }
  if(cursor<1-EPSILON)modifier-=Math.floor((1-cursor)*total/4+EPSILON);
  return modifier-crossings;
}

// --- Light brush (Atlas 6, p. 46) ---

export function brushLineEffect(from,to,regions,{laser=false,radarOrIr=false}={}) {
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  const brush=regions.filter(region=>region.kind==="brush");
  if(!brush.length)return {inches:0,blocked:false,modifier:0,regions:[]};
  const total=Math.hypot(to.x-from.x,to.y-from.y);
  if(total<=EPSILON)return {inches:0,blocked:false,modifier:0,regions:[]};
  const intervals=[],touched=[];
  for(const region of brush) {
    const hits=polygonIntervals(from,to,region.points).filter(([a,b])=>b-a>EPSILON);
    if(!hits.length)continue;
    touched.push({id:region.id,name:region.name});
    intervals.push(...hits);
  }
  const inches=mergedLength(intervals)*total;
  if(inches<=EPSILON)return {inches:0,blocked:false,modifier:0,regions:[]};
  const uniqueTouched=uniqueRegions(touched);
  if(laser)return {inches,blocked:true,modifier:0,regions:uniqueTouched};
  const penalty=Math.floor(inches+EPSILON);
  return {inches,blocked:false,modifier:radarOrIr||!penalty?0:-penalty,regions:uniqueTouched};
}

// --- Road hole (Atlas 1, p. 25) ---

// Counts quarter-inch cells of the vehicle counter whose interior overlaps the hole polygon.
// A standard 1" x 0.5" car has 8 quarter-inch squares; a 0.5" x 0.5" cycle has 4.
export function holeOverlapSquares(pose,{length,width},polygon) {
  finite(length,"Length",{min:Number.EPSILON});finite(width,"Width",{min:Number.EPSILON});
  const along=Math.max(1,Math.round(length/0.25)),across=Math.max(1,Math.round(width/0.25));
  const cellLength=length/along,cellWidth=width/across;
  let covered=0;
  for(let i=0;i<along;i++) {
    for(let j=0;j<across;j++) {
      const forward=length/2-cellLength*(i+0.5),right=-width/2+cellWidth*(j+0.5);
      const center={...counterPoint(pose,forward,right),rotation:pose.rotation};
      if(polygonsOverlapInterior(counterCorners(center,cellLength,cellWidth),polygon))covered++;
    }
  }
  return covered;
}

// Atlas 1, p. 25: roll 1d6; if roll < covered quarter-inch squares, the vehicle falls in.
// Over 6 squares covered means any 1d6 roll is strictly lower, so the fall is automatic.
export function holeFallCheck({squares,roll=null}) {
  nonnegative(squares,"Covered squares");
  if(!Number.isInteger(squares))throw new RangeError("Covered squares must be an integer.");
  if(squares<=0)return {checked:false,fell:false,automatic:false,squares:0,roll:null};
  if(squares>6)return {checked:true,fell:true,automatic:true,squares,roll:null};
  die(roll);
  return {checked:true,fell:roll<squares,automatic:false,squares,roll};
}

// Checkpoints along a sampled path at every full 1" of travel (plus the end pose for moves < 1"),
// carrying each checkpoint's fractional index into `samples` so events merge in exact path order.
export function indexedHoleCheckpoints(samples) {
  if(!Array.isArray(samples)||samples.length<2)return samples?.length?[{index:0,pose:samples[0]}]:[];
  const checkpoints=[];
  let travelled=0,nextMark=1;
  for(let i=1;i<samples.length;i++) {
    const a=samples[i-1],b=samples[i],seg=Math.hypot(b.x-a.x,b.y-a.y);
    while(seg>EPSILON&&travelled+seg>=nextMark-EPSILON) {
      const t=Math.max(0,Math.min(1,(nextMark-travelled)/seg));
      const delta=(((b.rotation-a.rotation+180)%360)+360)%360-180;
      checkpoints.push({index:i-1+t,pose:{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,rotation:((a.rotation+delta*t)%360+360)%360}});
      nextMark+=1;
    }
    travelled+=seg;
  }
  if(!checkpoints.length)checkpoints.push({index:samples.length-1,pose:samples.at(-1)});
  return checkpoints;
}

export const holeCheckPoses=path=>indexedHoleCheckpoints(path).map(entry=>entry.pose);

// --- Pool or pit edge (Atlas 4, p. 50) ---

export function polygonArea(points) {
  if(!Array.isArray(points)||points.length<3)return 0;
  let sum=0;
  for(let i=0;i<points.length;i++) {
    const a=points[i],b=points[(i+1)%points.length];
    sum+=a.x*b.y-b.x*a.y;
  }
  return Math.abs(sum)/2;
}

function signedArea(points) {
  let sum=0;
  for(let i=0;i<points.length;i++) {
    const a=points[i],b=points[(i+1)%points.length];
    sum+=a.x*b.y-b.x*a.y;
  }
  return sum/2;
}

// Sutherland-Hodgman polygon clipping: clips any simple polygon (convex or concave) against a convex clip polygon.
export function clipPolygonToConvex(subject,clip) {
  if(!Array.isArray(subject)||subject.length<3||!Array.isArray(clip)||clip.length<3)return [];
  const orientation=signedArea(clip)>=0?1:-1;
  const inside=(point,a,b)=>orientation*((b.x-a.x)*(point.y-a.y)-(b.y-a.y)*(point.x-a.x))>=-EPSILON;
  const intersect=(s,e,a,b)=>{
    const dx1=e.x-s.x,dy1=e.y-s.y,dx2=b.x-a.x,dy2=b.y-a.y;
    const denom=dx1*dy2-dy1*dx2;
    if(Math.abs(denom)<=1e-12)return {x:(s.x+e.x)/2,y:(s.y+e.y)/2};
    const t=((a.x-s.x)*dy2-(a.y-s.y)*dx2)/denom;
    return {x:s.x+t*dx1,y:s.y+t*dy1};
  };
  let output=subject.slice();
  for(let i=0;i<clip.length&&output.length>0;i++) {
    const a=clip[i],b=clip[(i+1)%clip.length],input=output;
    output=[];
    let prev=input.at(-1);
    for(const curr of input) {
      const currIn=inside(curr,a,b),prevIn=inside(prev,a,b);
      if(currIn) {
        if(!prevIn)output.push(intersect(prev,curr,a,b));
        output.push(curr);
      } else if(prevIn) {
        output.push(intersect(prev,curr,a,b));
      }
      prev=curr;
    }
  }
  return output;
}

// Fraction [0, 1] of the vehicle counter's area overlapping a pit/pool polygon.
export function pitOverlapFraction(pose,{length,width},polygon) {
  finite(length,"Length",{min:Number.EPSILON});finite(width,"Width",{min:Number.EPSILON});
  const counter=counterCorners(pose,length,width),area=length*width;
  const clipped=clipPolygonToConvex(polygon,counter);
  if(clipped.length<3)return 0;
  return Math.max(0,Math.min(1,polygonArea(clipped)/area));
}

// Atlas 4, p. 50: > 50% overlap falls in automatically; any smaller positive overlap requires a Control Roll.
export function pitEdgeResult(fraction) {
  finite(fraction,"Overlap fraction",{min:0,max:1});
  if(fraction<=EPSILON)return {outcome:"clear",fraction:0};
  if(fraction>0.5+EPSILON)return {outcome:"auto-fall",fraction};
  return {outcome:"control-roll",fraction};
}

// --- Shootable ceiling (Atlas 3, p. 48) ---

export function ceilingDp(value) {
  if(value===undefined||value===null||value==="")return CEILING_DEFAULT_DP;
  return finite(value,"Ceiling DP threshold",{min:1,integer:true});
}

export function ceilingSquare(center) {
  finite(center?.x,"Target x");finite(center?.y,"Target y");
  return [{x:center.x-0.5,y:center.y-0.5},{x:center.x+0.5,y:center.y-0.5},{x:center.x+0.5,y:center.y+0.5},{x:center.x-0.5,y:center.y+0.5}];
}

export function ceilingAtPoint(regions,point) {
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  return regions.find(region=>region.kind==="ceiling"&&pointInPolygon(point,region.points))??null;
}

export function ceilingAttackResult({damage,dp=CEILING_DEFAULT_DP}) {
  nonnegative(damage,"Ceiling attack damage");
  const threshold=ceilingDp(dp),collapsed=damage>=threshold;
  return {collapsed,dp:threshold,debrisDamage:collapsed?CEILING_DEBRIS_DAMAGE:null};
}

export function ceilingTargetsInSquare(square,counters) {
  if(!Array.isArray(counters))throw new RangeError("Counters must be an array.");
  return counters.filter(({pose,length,width})=>polygonsOverlapInterior(counterCorners(pose,length,width),square));
}
