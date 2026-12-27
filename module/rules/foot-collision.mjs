// SPDX-License-Identifier: GPL-3.0-only
// Two people on foot colliding (Classic p. 45; #15). The page gives a person's damage modifier and points to the
// vehicle collision system; when one happens, its type and its speed are Sacha's rulings of 2026-12-25, in
// docs/rules-sources.md, "Two people on foot colliding".
import {ramDice} from "./collision.mjs";
import {PEDESTRIAN_DM} from "./pedestrian-collision.mjs";
import {movementStopped,pedestrianSpeed} from "./pedestrians.mjs";
import {carryingObstacle} from "./obstacle-carrying.mjs";
import {phaseStamp} from "./hazards.mjs";
import {finite,nonnegative} from "./validation.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";

const RUBBLE_SPEED=2.5;
/** Whether this person's step is a runner's: only a run or a sprint, without an obstacle in both hands, can collide. */
export const runningStep=system=>["run","sprint"].includes(system.pedestrian?.pace)&&!carryingObstacle(system);

/**
 * How the person in the way is moving: {speed, dx, dy}, or null when they stand still. They are on the move from a step
 * until five phases have passed without another, unless they have stopped, fired, or can't move now: out cold, resting, getting up, boarding or busy.
 */
export function movingPerson(system,state,{ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  const data=system.pedestrian??{},step=data.lastStep,now=phaseStamp(state,ruleset),perTurn=phasesPerTurn(ruleset);
  if(!step||step.encounter!==state.id||now-step.at>=perTurn||movementStopped(system,state,{ruleset}))return null;
  // A stop in the turn of the step or in this one ends it.
  const turns=[step.turn,state.turn].map(turn=>`${state.id}:${turn}`);
  if([system.lastFired,data.stoppedTurn,data.declinedTurn].some(stop=>turns.includes(stop)))return null;
  // A step through rubble is one square a turn, whatever the pace (p. 37).
  const speed=step.rubble?Math.min(RUBBLE_SPEED,pedestrianSpeed(system,state,{ruleset})):pedestrianSpeed(system,state,{ruleset});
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
export const footCollisionDamage=roll=>Math.floor(Math.max(0,finite(roll,"Collision roll"))*PEDESTRIAN_DM+1e-9);
