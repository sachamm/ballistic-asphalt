// SPDX-License-Identifier: GPL-3.0-only
// Climbing in an encounter (house rule: Sacha, 2026-12-25; issue #15). Classic p. 40 gives only the check and its
// grades. One check a turn moves the climber one square of height; a bad failure is a fall from the height reached.
// See docs/rules-sources.md, "Climbing in an encounter".
import {skillCheck} from "./characters.mjs";
import {fallProfile,fallLandingSpeed} from "./jumping.mjs";
import {vehicleJumpImpact} from "./boarding.mjs";
import {finite} from "./validation.mjs";
import {conscious} from "./personal-effects.mjs";

export const CLIMB_STEP_FEET=3.75;
// The margin that makes a failure a fall: the "five or more" of a contest (p. 39).
export const CLIMB_FALL_MARGIN=5;
const NEEDED=7,FEET_PER_INCH=15,tidy=feet=>Math.round(feet*1e6)/1e6;

/** Where this person is on a climb in this encounter: {region, name, height, top} in feet, or null on the ground. */
export const climbRecord=(data,state)=>data?.climb&&state?.active&&data.climb.encounter===state.id&&data.climb.height>0?data.climb:null;
/** Feet up a climb in this encounter, for a person's record or for gear laid down up there; 0 on the ground. */
export const climbHeight=(data,state)=>climbRecord(data,state)?.height??0;
/** Whether they are part of the way up, holding on. At the top they stand on what they climbed. */
export const partWayUp=(data,state)=>{const up=climbRecord(data,state);return Boolean(up)&&up.height<up.top;};
/**
 * The climb of someone knocked out part of the way up, who now falls (Sacha, 2026-12-25), or null. Stunned is not
 * knocked out, and at the top they lie on what they climbed.
 */
export const knockedOffClimb=(system,state)=>system.onFoot!==false&&!conscious(system)&&partWayUp(system.pedestrian,state)?climbRecord(system.pedestrian,state):null;
/** Feet between two bodies, one above the other, each given by its lowest point and its height; 0 where they meet. */
export const bodyGap=(low,height,otherLow,otherHeight)=>Math.max(0,otherLow-(low+height),low-(otherLow+otherHeight));
/** Whether their heights overlap: one whose lowest point is level with the other's top is clear of it. */
export const bodiesMeet=(low,height,otherLow,otherHeight)=>low<otherLow+otherHeight-1e-6&&otherLow<low+height-1e-6;
export const LAY_DOWN_REFUSAL="Part of the way up a climb there is nowhere to lay equipment down.";
export const climbText=up=>up.roof?`on ${up.name}, ${up.height} ft above the road`:`${up.height} of ${up.top} ft up ${up.name}`;
export const offGroundRefusal=up=>`This character is ${climbText(up)}; climb down first.`;

/** The height a success reaches from here. */
export const climbGoal=(direction,height,top)=>tidy(direction==="down"?Math.max(0,height-CLIMB_STEP_FEET):Math.min(top,height+CLIMB_STEP_FEET));

/** One check's result. A fall needs height to fall from, and a miss by five or more or a natural 2. */
export function climbOutcome({direction,dice,level,modifier,height,top}) {
  const result=skillCheck({dice,level,modifier});
  finite(height,"Climbed height",{min:0});finite(top,"Height to climb",{min:0});
  if(result.success)return {result,falls:false,height:climbGoal(direction,height,top)};
  const falls=height>0&&(dice===2||NEEDED-result.total>=CLIMB_FALL_MARGIN);
  return {result,falls,height:falls?0:height};
}

/** A fall from this height, as jumping from a moving vehicle (p. 45) at the speed of landing. `formula` is "" for no injury. */
export function climbFall(feet) {
  const landingSpeed=fallLandingSpeed(fallProfile(feet/FEET_PER_INCH).tableHeightInches);
  return {landingSpeed,formula:vehicleJumpImpact(landingSpeed).formula};
}
