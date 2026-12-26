// SPDX-License-Identifier: GPL-3.0-only
// House rule (Sacha, 2026-12-25; issue #15): someone on foot beside a cycle with nobody on it walks it forward or pushes
// it back, at the 2.5 mph of the rider's own push (Classic p. 14). See docs/rules-sources.md, "Walking a cycle".
import {movementSchedule} from "./movement.mjs";
import {normalRunningSpeed,resting,pedestrianSpent} from "./pedestrians.mjs";
import {controlsAvailable,personalImpairment} from "./personal-effects.mjs";
import {carryingObstacle} from "./obstacle-carrying.mjs";
import {stairsBlockingFloor} from "./pedestrian-stairs.mjs";
import {climbing} from "./pedestrian-water.mjs";
import {phaseStamp} from "./hazards.mjs";
import {CYCLE_PUSH_SPEED} from "./cycles-trikes.mjs";
import {cycleDown,FALLEN_REASON} from "./fallen-cycle.mjs";
import {rolledReason} from "./crash-endings.mjs";

export const WALK_STEP=0.25;
// Ground a counter can be on without anything being resolved for crossing it. The GM moves the counters over the rest.
export const WALKABLE_GROUND=["paved","gravel","offroad","slope","banked"];
const turnOf=state=>`${state.id}:${state.turn}`;
// The square falls in the phase of the movement chart's 2.5 mph row.
export const walkingPhase=state=>movementSchedule(CYCLE_PUSH_SPEED*4)[state.phase-1]>0;

/** Why this person can't walk a cycle now, or null. The shared on-foot refusals (pedestrianActionRefusal) come first. */
export function walkerRefusal(system,state) {
  const data=system.pedestrian??{},now=phaseStamp(state);
  if(!controlsAvailable(system)||personalImpairment(system).crawlOnly)return "This character can't handle a cycle now.";
  if(data.prone||data.standingUntil>now)return "Stand up before walking a cycle.";
  if(resting(data))return "Finish resting before walking a cycle.";
  if(data.pace==="sprint")return "A sprinting character can't walk a cycle; choose another pace first.";
  if(climbing(data.ditchClimb,{encounter:state.id,now}))return "Finish climbing out of the ditch before walking a cycle.";
  if(stairsBlockingFloor(data,state))return "Leave the stairs before walking a cycle.";
  if(carryingObstacle(system))return "Put the obstacle down before walking a cycle.";
  if(normalRunningSpeed(system)<CYCLE_PUSH_SPEED)return "This character's gear leaves them too slow to walk a cycle.";
  if(system.lastFired===turnOf(state))return "This character has already used this turn's firing action.";
  if(!walkingPhase(state))return "A cycle is walked one square a turn, in phase 1.";
  if((data.movementTurn===turnOf(state)&&data.turnMoved>0)||pedestrianSpent(system,state)>0||data.movedPhase===`${turnOf(state)}:${state.phase}`||data.declinedTurn===turnOf(state))return "Walking a cycle is the whole turn's movement, and this character has already moved or finished moving this turn.";
  return null;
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
