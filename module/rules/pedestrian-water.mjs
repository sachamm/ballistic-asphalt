// SPDX-License-Identifier: GPL-3.0-only
// Pedestrians in water and ditches (issue #278). Classic has no rule for this; Sacha chose a house rule on
// 2026-12-24: "a pedestrian moves at half speed in water over 1½ feet deep, can't enter water over 3 feet deep, and
// spends a full turn climbing out of a ditch 2 feet wide or more. Debris, obstacles and off-road ground still do
// nothing."
// The coordinator's readings (not Sacha's), following the rubble rulings where they fit:
// - The destination quarter-inch square decides, by interior overlap, on the pedestrian's level and elevation; a
//   clipped corner is an ordinary move. The deepest water Region under a square applies.
// - Exactly 1.5 ft is not slowed; exactly 3 ft can be entered.
// - "Can't enter" refuses a step from shallower ground into water over 3 ft. A pedestrian already in such water moves
//   at half speed, including out of it.
// - Leaving a ditch is a step from a ditch square to a square outside that ditch. It needs one full turn (five phases)
//   spent in the ditch without moving first. Entering and moving along inside are ordinary. Ditches under 2 ft do
//   nothing.
// Pure helpers only; no Foundry globals.
import {counterCorners} from "./geometry.mjs";
import {polygonsOverlapInterior} from "./terrain.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";

export const WATER_HALF_SPEED_FEET=1.5;
export const WATER_NO_ENTRY_FEET=3;
export const DITCH_CLIMB_FEET=2;
export const DITCH_CLIMB_PHASES=5;
export const ditchClimbPhases=(ruleset=CLASSIC_RULESET)=>phasesPerTurn(ruleset);
const SQUARE=0.25;

// Water and ditches whose interior a pedestrian's square at `pose` overlaps: {depthFeet, water, ditches}. depthFeet is
// the deepest water there (0 when none); ditches lists only those 2 ft wide or more.
export function pedestrianTerrainAt(regions,pose) {
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  const square=counterCorners({x:pose.x,y:pose.y,rotation:0},SQUARE,SQUARE);
  const under=regions.filter(region=>["water","ditch"].includes(region.kind)&&polygonsOverlapInterior(square,region.points));
  const water=under.filter(region=>region.kind==="water").map(({id,name,depthFeet})=>({id,name,depthFeet}));
  const ditches=under.filter(region=>region.kind==="ditch"&&region.widthFeet>=DITCH_CLIMB_FEET).map(({id,name,widthFeet})=>({id,name,widthFeet}));
  return {depthFeet:Math.max(0,...water.map(region=>region.depthFeet)),water,ditches};
}

const listed=(entries,key)=>entries.map(entry=>`${entry.name} (${entry[key]} ft)`).join(", ");
export const HALF_SPEED_NOTE="half speed in water over 1½ ft deep (house rule)";
export const SWIM_FINS_NOTE="swimming at 7.5 mph with swim fins (Compendium p. 47)";
export const SWIM_SKILL_NOTE=speed=>`swimming at ${speed} mph (Compendium p. 42)`;
export const NO_HALF_STEP_LEFT="In water over 1½ ft deep a pedestrian moves at half speed (house rule), and no half-speed step remains this phase.";
export const NO_SWIM_STEP_LEFT="Swimming at 7.5 mph with swim fins leaves no step in this phase.";
export const NO_SKILL_SWIM_STEP_LEFT=speed=>`Swimming at ${speed} mph leaves no step in this phase.`;

// A step's water effect from the squares it leaves and enters: {refusal, halved, swimming, swimSpeed, water}. `water` names the Regions
// that decided it, for reports. Wearing swim fins (Compendium p. 47) allows entering and swimming in water over 3 ft deep at 7.5 mph
// when Compendium Swimming rules are not active. When `swim` (Compendium p. 42 swimming status) is provided, it governs both trained
// and untrained swimmers uniformly (enforcing encumbrance/sinking and skill speed).
export function waterStepEffect(from,to,{swimFins=false,swim=null}={}) {
  if(to.depthFeet>WATER_NO_ENTRY_FEET) {
    const deep=to.water.filter(region=>region.depthFeet>WATER_NO_ENTRY_FEET);
    if(swim) {
      if(swim.sinking)return {refusal:`Too encumbered to swim in water over 3 ft deep (sinking; drop equipment first). Water: ${listed(deep,"depthFeet")}.`,halved:false,water:deep};
      if(swim.speed>0)return {refusal:null,halved:false,swimming:true,swimSpeed:swim.speed,withFins:Boolean(swim.fins&&swim.speed===7.5),water:deep};
      if(swim.trained||swim.fins)return {refusal:`Encumbrance slows swimming to 0 mph (treading water only; drop equipment to swim forward). Water: ${listed(deep,"depthFeet")}.`,halved:false,water:deep};
      if(from.depthFeet>WATER_NO_ENTRY_FEET)return {refusal:`Without Swimming skill or swim fins a pedestrian in deep water can only tread water (0 mph) or step onto shore. Water: ${listed(deep,"depthFeet")}.`,halved:false,water:deep};
      return {refusal:`A pedestrian can't enter water over 3 ft deep (house rule). Water: ${listed(deep,"depthFeet")}.`,halved:false,water:to.water};
    } else if(swimFins) {
      return {refusal:null,halved:false,swimming:true,water:deep};
    } else if(from.depthFeet<=WATER_NO_ENTRY_FEET) {
      return {refusal:`A pedestrian can't enter water over 3 ft deep (house rule). Water: ${listed(deep,"depthFeet")}.`,halved:false,water:to.water};
    }
  }
  if(from.depthFeet>WATER_NO_ENTRY_FEET) {
    const deep=from.water.filter(region=>region.depthFeet>WATER_NO_ENTRY_FEET);
    if(swim) {
      if(!swim.sinking&&swim.speed>0)return {refusal:null,halved:false,swimming:true,swimSpeed:swim.speed,withFins:Boolean(swim.fins&&swim.speed===7.5),water:deep};
      return {refusal:null,halved:true,water:deep};
    }
    if(swimFins)return {refusal:null,halved:false,swimming:true,water:deep};
    return {refusal:null,halved:true,water:deep};
  }
  if(to.depthFeet>WATER_HALF_SPEED_FEET)return {refusal:null,halved:true,water:to.water.filter(region=>region.depthFeet>WATER_HALF_SPEED_FEET)};
  return {refusal:null,halved:false,water:[]};
}

// The ditches a step leaves: those under the square it starts from and not under the one it ends on.
export const ditchesLeft=(from,to)=>from.ditches.filter(ditch=>!to.ditches.some(other=>other.id===ditch.id));

// A finished climb lets the next step from the square it was made in leave the ditch. `climb` is the saved
// {encounter, until, x, y}; `now` the phase stamp.
export const climbedHere=(climb,{encounter,now,pose})=>Boolean(climb)&&climb.encounter===encounter&&climb.until<=now&&Math.abs(climb.x-pose.x)<1e-6&&Math.abs(climb.y-pose.y)<1e-6;
export const climbing=(climb,{encounter,now})=>Boolean(climb)&&climb.encounter===encounter&&climb.until>now;

export function ditchStepRefusal(left,climb,context,{ruleset=CLASSIC_RULESET}={}) {
  if(!left.length||climbedHere(climb,context))return null;
  const phases=ditchClimbPhases(ruleset),word=phases===5?"five":phases===10?"ten":String(phases);
  return `Climbing out of a ditch 2 ft wide or more takes a full turn (house rule): use Climb out of the ditch, spend ${word} phases there without moving, then step out. Ditch: ${listed(left,"widthFeet")}.`;
}
export const climbingRefusal=(climb,now)=>`This pedestrian is climbing out of a ditch and can step out in ${climb.until-now} phase${climb.until-now===1?"":"s"}.`;

// Why a climb can't start here, or null. `here` is pedestrianTerrainAt for the pedestrian's square.
export function climbStartRefusal(here,climb,context) {
  if(!here.ditches.length)return "There is no ditch 2 ft wide or more under this pedestrian to climb out of.";
  if(climbing(climb,context))return climbingRefusal(climb,context.now);
  if(climbedHere(climb,context))return "This pedestrian has already climbed out and can step out of the ditch.";
  return null;
}
