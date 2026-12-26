// SPDX-License-Identifier: GPL-3.0-only
// House rule (Sacha, 2026-12-25; issue #15, #598): someone on foot beside a cycle with nobody on it walks it forward
// or pushes it back, at the 2.5 mph of the rider's own push (Classic p. 14). See docs/rules-sources.md, "Walking a cycle".
import {movementSchedule} from "./movement.mjs";
import {normalRunningSpeed,wholeTurnRefusal} from "./pedestrians.mjs";
import {CYCLE_PUSH_SPEED} from "./cycles-trikes.mjs";
import {cycleDown,FALLEN_REASON} from "./fallen-cycle.mjs";
import {rolledReason} from "./crash-endings.mjs";
import {counterCorners} from "./geometry.mjs";
import {detectTerrainRegions,polygonsOverlapInterior} from "./terrain.mjs";
import {rubbleEntered} from "./rubble-vehicles.mjs";
import {heavyWallStepRefusal} from "./arena-walls.mjs";
import {rubbleUnder} from "./pedestrian-rubble.mjs";
import {pedestrianTerrainAt,waterStepEffect,ditchesLeft,ditchStepRefusal,WATER_NO_ENTRY_FEET,DITCH_CLIMB_FEET} from "./pedestrian-water.mjs";

export const WALK_STEP=0.25;
const EDGE=1e-8;
// Terrain kinds a walked cycle can cross freely; debris, loose obstacles and curbs resolve through the cycle's zone pass.
export const WALK_CYCLE_PASSABLE=Object.freeze(["paved","shoulder","gravel","offroad","slope","banked","ramp","climb","debris","obstacle","curb","woods","brush","ceiling"]);
// The square falls in the phase of the movement chart's 2.5 mph row.
export const walkingPhase=state=>movementSchedule(CYCLE_PUSH_SPEED*4)[state.phase-1]>0;

/** Why this person can't walk a cycle now, or null. The shared on-foot refusals (pedestrianActionRefusal) come first. */
export function walkerRefusal(system,state) {
  if(normalRunningSpeed(system)<CYCLE_PUSH_SPEED)return "This character's gear leaves them too slow to walk a cycle.";
  return wholeTurnRefusal(system,state,"walking a cycle","Walking a cycle")??(walkingPhase(state)?null:"A cycle is walked one square a turn, in phase 1.");
}

/** Why this cycle can't be walked now, or null. `aboard`: names of anyone on it; `wheelsOut`: it lost the use of an end. */
export function walkedCycleRefusal({family,vehicle,wheelsOut,offGround,aboard=[]}) {
  if(family!=="cycle")return "Only a cycle can be walked.";
  const turnState=vehicle.turnState??{};
  if(vehicle.destroyed)return "This cycle is destroyed.";
  if(vehicle.speed!==0||offGround||turnState.crash||turnState.special)return "The cycle must be standing still.";
  if(turnState.rolledTo&&!turnState.rolledTo.drivable)return rolledReason(turnState.rolledTo);
  if(turnState.upsideDown===true)return "This cycle landed upside down and can't be walked until the GM records it righted.";
  if(cycleDown(turnState))return FALLEN_REASON;
  if(wheelsOut)return "This cycle has lost a wheel and can't be walked.";
  if(aboard.length)return `${aboard[0]} is on the cycle and must get off it first.`;
  return null;
}

/** The one-square shift along the cycle's own heading, in whole pixels, so that both counters move by exactly the same. */
export function walkShift(rotation,direction,scale) {
  const sign=direction==="back"?-1:1,angle=rotation*Math.PI/180,pixels=value=>Math.round(value*WALK_STEP*scale)||0;
  return {x:pixels(sign*Math.sin(angle)),y:pixels(-sign*Math.cos(angle))};
}

// Why terrain stops the cycle from being walked along `path`, or null (#598).
// Surfaces, passive markers, debris, loose obstacles, curbs, ditches under 2 ft and water up to 3 ft resolve
// automatically; rubble, walls/fixed obstacles, crash barriers, bunkers, wide ditches and deeper water are refused.
export function walkedCycleTerrainRefusal(regions,path,shape,{atlasAllowed=false}={}) {
  if(!Array.isArray(regions)||!regions.length)return null;
  const rubble=rubbleEntered(path,shape,regions);
  if(rubble.length)return `${rubble.map(entry=>entry.name).join(", ")} is rubble; vehicles cannot enter rubble (Classic p. 37).`;
  const check=regions.filter(region=>!WALK_CYCLE_PASSABLE.includes(region.kind)&&region.kind!=="rubble"&&(atlasAllowed||!["hole","pit"].includes(region.kind)));
  if(!check.length)return null;
  const footprint={length:Math.max(shape.length-EDGE,shape.length/2),width:Math.max(shape.width-EDGE,shape.width/2)};
  for(const contact of detectTerrainRegions(path,footprint,check)) {
    const {kind,region}=contact,name=region.name||contact.id;
    if(kind==="water") {
      if(region.depthFeet>WATER_NO_ENTRY_FEET&&contact.entered&&!contact.startedInside)return `${name} is ${region.depthFeet} ft deep; a cycle can't be walked into water over 3 ft deep.`;
      continue;
    }
    if(kind==="ditch") {
      if(region.widthFeet>=DITCH_CLIMB_FEET&&(contact.entered||contact.endedInside))return `${name} is a ditch ${region.widthFeet} ft wide; a cycle can't be walked across a ditch 2 ft wide or more.`;
      continue;
    }
    if(!contact.entered&&!contact.endedInside)continue;
    if(kind==="fixedObstacle")return `${name} is in the way; a cycle can't be walked through a fixed obstacle.`;
    if(kind==="crashBarrier")return `${name} is in the way; a cycle can't be walked through a crash barrier.`;
    if(kind==="bunker")return `${name} is a pedestrian bunker; a cycle can't be walked into it.`;
    if(kind==="hole"||kind==="pit")return `${name} is an open ${kind==="hole"?"hole":"pit"}; a cycle can't be walked across it.`;
    return `${name} is in the way; a cycle can't be walked across it.`;
  }
  return null;
}

// Terrain check for the person walking beside the cycle (#598), following the on-foot movement rules:
// low arena walls, debris, loose obstacles, curbs, rubble, ditches (< 2 ft, or >= 2 ft when not leaving without
// climbing out) and water (<= 3 ft, or leaving deeper water) are allowed; heavy walls, other fixed obstacles,
// crash barriers, bunkers, unclimbed ditches and water > 3 ft are refused.
export function walkerTerrainCheck(regions,path,{ditchClimb=null,encounter="",now=0}={}) {
  const fromPose=path[0],toPose=path.at(-1);
  if(!Array.isArray(regions)||!regions.length)return {refusal:null,rubble:[],leftDitches:[],waded:[]};
  const squareAt=pose=>counterCorners({x:pose.x,y:pose.y,rotation:0},WALK_STEP,WALK_STEP);
  const enters=points=>polygonsOverlapInterior(squareAt(toPose),points);
  const inside=points=>polygonsOverlapInterior(squareAt(fromPose),points);
  const wallRefusal=heavyWallStepRefusal(regions,enters,inside);
  if(wallRefusal)return {refusal:wallRefusal,rubble:[],leftDitches:[],waded:[]};
  const solid=regions.filter(region=>(region.kind==="fixedObstacle"&&region.wall!=="low")||region.kind==="crashBarrier");
  if(solid.length) {
    const hit=detectTerrainRegions(path,{length:WALK_STEP-EDGE,width:WALK_STEP-EDGE},solid).find(contact=>contact.entered||contact.endedInside);
    if(hit)return {refusal:`${hit.region.name||hit.id} is in the way.`,rubble:[],leftDitches:[],waded:[]};
  }
  const bunker=regions.find(region=>region.kind==="bunker"&&enters(region.points)&&!inside(region.points));
  if(bunker)return {refusal:`${bunker.name||bunker.id} is a pedestrian bunker; let go of the cycle to step into it.`,rubble:[],leftDitches:[],waded:[]};
  const from=pedestrianTerrainAt(regions,fromPose),to=pedestrianTerrainAt(regions,toPose);
  const water=waterStepEffect(from,to);
  if(water.refusal)return {refusal:water.refusal,rubble:[],leftDitches:[],waded:[]};
  const left=ditchesLeft(from,to),ditchRefusal=ditchStepRefusal(left,ditchClimb,{encounter,now,pose:fromPose});
  if(ditchRefusal)return {refusal:ditchRefusal,rubble:[],leftDitches:[],waded:[]};
  const rubble=rubbleUnder(regions,[toPose]).map(region=>region.name);
  return {refusal:null,rubble,leftDitches:left.map(ditch=>ditch.name),waded:water.halved?water.water.map(entry=>`${entry.name} (${entry.depthFeet} ft)`):[]};
}
