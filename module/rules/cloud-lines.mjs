// SPDX-License-Identifier: GPL-3.0-only
// Issue #225 (Sacha, 2026-12-23): a shot checked against smoke, paint or
// burning-oil clouds traces its line of fire in 3D, and a cloud counts only
// where that line passes through it. The source gives no heights, so these
// house values, confirmed by Sacha, stand in. Since #37 a weapon's height and the
// target point's follow from the vehicle's body (below); a person's stay 5 ft. A cloud
// fills its footprint from the floor of its level up to 10 ft above it.
import {mergedLength,polygonIntervals} from "./hazards.mjs";
import {finite} from "./validation.mjs";
import {PERSON_HEIGHT_FT,aimHeightFeet,bodyHeightFeet,firingHeightFeet} from "./vehicle-heights.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {deluxeCloudCounterModifier} from "./deluxe/combat.mjs";
import {cloudSteps} from "./combat.mjs";

export const CLOUD_DEPTH_FT=10;
// Heights by body (#37; Sacha, 2026-12-25): a vehicle is as tall as the Catalog From Hell gives its body, and no
// longer 3 ft whatever it is. The numbers and rulings are in ./vehicle-heights.mjs. `vehicle` below is an actor, or
// anything with system.design.body; one with no body recorded counts as the lowest class.
const bodyOf=vehicle=>vehicle?.system?.design?.body;
// How high a vehicle stands above the ground under it, and a person on foot.
export const vehicleHeightFeet=(vehicle=null)=>bodyHeightFeet(bodyOf(vehicle));
export const personHeightFeet=()=>PERSON_HEIGHT_FT;

// The height of a firing weapon above its counter: 5 ft for a person on foot; on or in a vehicle, its roof for a
// turret weapon and half its height for any other (a hand weapon or tripod fired from inside included).
export const firingHeight=({pedestrian=false,mount="",vehicle=null}={})=>firingHeightFeet({pedestrian,mount,body:bodyOf(vehicle)});

// The height of the point aimed at above its counter: 5 ft on a person, none for a ground square; on a vehicle, its
// roof when the turret is aimed at and half its height for any other part.
export const targetHeight=({pedestrian=false,part="body",ground=false,vehicle=null}={})=>aimHeightFeet({pedestrian,part,ground,body:bodyOf(vehicle)});

// The floors a field lies on. `levels`: the field's own level ids (none for every level); `floors`: the scene's level
// ids mapped to their floor elevation. A field with no level, or on every level of a scene that has more than one,
// lies at elevation 0 (a one-level scene's field keeps that level's floor); otherwise it lies on each of its levels'
// floors. A level the scene no longer has counts as floor 0.
export function fieldFloors(levels,floors=new Map()) {
  const own=[...(levels??[])],everywhere=!own.length||(floors.size>1&&[...floors.keys()].every(id=>own.includes(id)));
  return everywhere?[0]:[...new Set(own.map(id=>{const floor=floors.get(id);return Number.isFinite(floor)?floor:0;}))];
}
const ZONE_KEY=Symbol("cloudZone");
// Each cloud's volumes, one from each floor it lies on. `zones`: {polygon, levels, id?}; `floors` as above.
export function cloudVolumes(zones,floors=new Map()) {
  return zones.flatMap((zone,index)=>{
    const {polygon,levels,id}=zone;
    const token=id!=null?id:Symbol(`zone-${index}`);
    return fieldFloors(levels,floors).map(bottom=>{
      const volume={polygon,bottom,top:bottom+CLOUD_DEPTH_FT,...(id!=null?{id}:{})};
      Object.defineProperty(volume,ZONE_KEY,{value:token,enumerable:false});
      return volume;
    });
  });
}

// The fractions of the line where its height z(t)=z0+(z1-z0)t lies within [bottom, top].
function heightInterval(z0,z1,bottom,top) {
  const dz=z1-z0;
  if(Math.abs(dz)<1e-12)return z0>=bottom&&z0<=top?[0,1]:null;
  const a=(bottom-z0)/dz,b=(top-z0)/dz,from=Math.max(0,Math.min(a,b)),to=Math.min(1,Math.max(a,b));
  return from<to?[from,to]:null;
}

// The ground distance (inches) of the line of fire that lies inside the clouds. `start` and `end` carry x, y in
// inches and z in feet; only the part of the line inside a cloud's footprint and between its floor and top counts.
// A line that stays within one volume's heights measures as the flat check does.
export function cloudLineDistance(start,end,volumes) {
  const z0=finite(start.z,"Line of fire start height"),z1=finite(end.z,"Line of fire end height");
  const length=Math.hypot(end.x-start.x,end.y-start.y);
  if(!length)return 0;
  const intervals=[];
  for(const {polygon,bottom,top} of volumes) {
    const band=heightInterval(z0,z1,bottom,top);
    if(!band)continue;
    for(const [from,to] of polygonIntervals(start,end,polygon)) {
      const a=Math.max(from,band[0]),b=Math.min(to,band[1]);
      // A line that only touches a cloud where its height band and footprint meet crosses none of it.
      if(b-a>1e-12)intervals.push([a,b]);
    }
  }
  return mergedLength(intervals)*length;
}

// Count of distinct cloud counters crossed by the 3D line of fire (Deluxe 1985: -2 per counter).
export function cloudLineCount(start,end,volumes) {
  const z0=finite(start.z,"Line of fire start height"),z1=finite(end.z,"Line of fire end height");
  const length=Math.hypot(end.x-start.x,end.y-start.y);
  if(!Number.isFinite(length)||(length<1e-12&&Math.abs(z1-z0)<1e-12))return 0;
  const seenKeys=new Set();
  let count=0;
  for(const volume of volumes) {
    const {polygon,bottom,top,id}=volume;
    const key=id!=null?id:volume[ZONE_KEY];
    if(key!==undefined&&seenKeys.has(key))continue;
    const band=heightInterval(z0,z1,bottom,top);
    if(!band)continue;
    const crosses=polygonIntervals(start,end,polygon).some(([from,to])=>Math.min(to,band[1])-Math.max(from,band[0])>1e-12);
    if(!crosses)continue;
    if(key!==undefined)seenKeys.add(key);
    count+=1;
  }
  return count;
}

// Ruleset-dispatched visibility penalty from cloud volumes (-2 per counter in Deluxe, -1 per 0.5" in Classic).
export function cloudLinePenalty(start,end,volumes,{ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset))return deluxeCloudCounterModifier(cloudLineCount(start,end,volumes));
  const steps=cloudSteps(cloudLineDistance(start,end,volumes));
  return steps?-steps:0;
}
