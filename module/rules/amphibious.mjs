// SPDX-License-Identifier: GPL-3.0-only
import {boatPerformance,boatMaxDeceleration,BOAT_REVERSE_ACCELERATION,BOAT_REVERSE_TOP_SPEED} from "./boats.mjs";
import {normalizeAngle} from "./geometry.mjs";
import {isHoverBody} from "./hovercraft.mjs";
import {changeSpeed} from "./movement.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";

// Compendium 1990 pp. 23–24, 65, 87. The physical chassis remains unchanged.
const cars=["subcompact","compact","midsize","sedan","luxury","wagon","pickup","camper","van","formulaOne","canAm","sprint"];
export const amphibiousHost=body=>cars.includes(body)||/^trike(Light|Medium|Heavy|XL)$/.test(body)||isHoverBody(body);
export const afloat=system=>system?.amphibious?.water===true&&amphibiousHost(system.design?.body)&&!system.turnState?.heli?.airborne;
export const sailingBody=system=>afloat(system)?"dinghy":system?.design?.body;
/** The heading a hovercraft's straight move goes along, whatever way it faces; null for one without, or afloat. */
export const hoverHeading=system=>{const heading=system?.turnState?.hover?.vectorHeading;return isHoverBody(sailingBody(system))&&Number.isFinite(heading)?normalizeAngle(heading):null;};
export const waterPerformance=stats=>({...stats,...boatPerformance(stats.power,stats.weight,{gas:Boolean(stats.engine)}),handlingClass:1});

export function hullChange(system,{id,stamp,working,ruleset=CLASSIC_RULESET}) {
  if(!amphibiousHost(system.design?.body)||!working&&!afloat(system))throw new Error("The conversion needs an eligible chassis, Compendium rules and a working amphibious hull.");
  if(system.turnState?.heli?.airborne||system.turnState?.airborne||system.turnState?.falling)throw new Error("Land before changing the hull.");
  const saved=system.amphibious;
  if(saved?.pending===id)throw new Error("The hull is already changing.");
  return {water:afloat(system),pending:id,due:stamp+phasesPerTurn(ruleset)};
}

export function hullSpeed(speed,topSpeed,water) {
  if(speed>=0)return Math.min(speed,topSpeed);
  const limit=water?Math.min(topSpeed,BOAT_REVERSE_TOP_SPEED):Math.floor(topSpeed/5/2.5)*2.5;
  return -Math.min(-speed,limit);
}

export function waterSpeed(input) {
  const {speed,target,acceleration}=input;
  if(Math.abs(speed)-Math.abs(target)>boatMaxDeceleration({acceleration}))throw new Error("This exceeds the dinghy’s deceleration limit.");
  // changeSpeed divides the supplied top speed by five in reverse.
  const reverse=target<0;
  return changeSpeed({...input,...(reverse?{acceleration:Math.min(acceleration,BOAT_REVERSE_ACCELERATION),topSpeed:Math.min(input.topSpeed,BOAT_REVERSE_TOP_SPEED)*5}:{})});
}
