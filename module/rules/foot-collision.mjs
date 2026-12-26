// SPDX-License-Identifier: GPL-3.0-only
// Two people on foot colliding (Classic p. 45; #15). The page gives a person's damage modifier and points to the
// vehicle collision system; when one happens, its type and its speed are Sacha's rulings of 2026-12-25, in
// docs/rules-sources.md, "Two people on foot colliding".
import {ramDice} from "./collision.mjs";
import {PEDESTRIAN_DM} from "./pedestrian-collision.mjs";
import {pedestrianSpeed} from "./pedestrians.mjs";
import {carryingObstacle} from "./obstacle-carrying.mjs";
import {phaseStamp} from "./hazards.mjs";
import {nonnegative} from "./validation.mjs";

/** Whether this person's step is a runner's: only a run or a sprint, without an obstacle in both hands, can collide. */
export const runningStep=system=>["run","sprint"].includes(system.pedestrian?.pace)&&!carryingObstacle(system);

/**
 * How the person in the way is moving: {speed, dx, dy}, or null when they stand still. They are on the move from a step
 * until five phases have passed without another, unless they have stopped, fired, or been stopped by a collision.
 */
export function movingPerson(system,state) {
  const data=system.pedestrian??{},step=data.lastStep,turn=`${state.id}:${state.turn}`;
  if(!step||step.encounter!==state.id||phaseStamp(state)-step.at>=5||system.lastFired===turn||data.stoppedTurn===turn||data.declinedTurn===turn)return null;
  const speed=pedestrianSpeed(system);
  return speed>0?{speed,dx:step.dx,dy:step.dy}:null;
}

/** The type and speed: head-on adds the speeds, from behind subtracts them, anything else is the runner's speed alone. */
export function footImpact({dx,dy,speed},other=null) {
  nonnegative(speed,"Running speed");
  if(!other)return {type:"standing",speed};
  const cosine=(dx*other.dx+dy*other.dy)/(Math.hypot(dx,dy)*Math.hypot(other.dx,other.dy)),limit=Math.SQRT1_2-1e-9;
  if(cosine<=-limit)return {type:"head-on",speed:speed+other.speed};
  if(cosine>=limit)return {type:"from behind",speed:Math.max(0,speed-other.speed)};
  return {type:"from the side",speed};
}
export const footCollisionDice=speed=>ramDice(speed);
/** What each of them takes from the one roll, before any impact armor. */
export const footCollisionDamage=roll=>Math.floor(nonnegative(roll,"Collision roll")*PEDESTRIAN_DM+1e-9);
