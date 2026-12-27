// SPDX-License-Identifier: GPL-3.0-only
import {boatPerformance,boatMaxDeceleration,BOAT_REVERSE_ACCELERATION,BOAT_REVERSE_TOP_SPEED} from "./boats.mjs";
import {isHoverBody} from "./hovercraft.mjs";
import {changeSpeed,PHASES} from "./movement.mjs";

// Compendium 1990 pp. 23–24, 65, 87. The physical chassis remains unchanged.
const cars=["subcompact","compact","midsize","sedan","luxury","wagon","pickup","camper","van","formulaOne","canAm","sprint"];
export const amphibiousHost=body=>cars.includes(body)||/^trike(Light|Medium|Heavy|XL)$/.test(body)||isHoverBody(body);
export const afloat=system=>system?.amphibious?.water===true&&amphibiousHost(system.design?.body)&&!system.turnState?.heli?.airborne;
export const sailingBody=system=>afloat(system)?"dinghy":system?.design?.body;
export const waterPerformance=stats=>({...stats,...boatPerformance(stats.power,stats.weight,{gas:Boolean(stats.engine)}),handlingClass:1});

export function hullChange(system,{id,stamp,working}) {
  if(!amphibiousHost(system.design?.body)||!working)throw new Error("The conversion needs an eligible chassis, Compendium rules and a working amphibious hull.");
  if(system.turnState?.heli?.airborne||system.turnState?.airborne||system.turnState?.falling)throw new Error("Land before changing the hull.");
  const saved=system.amphibious;
  if(saved?.pending===id)throw new Error("The hull is already changing.");
  return {water:afloat(system),pending:id,due:stamp+PHASES};
}

export function waterSpeed(input) {
  const {speed,target,acceleration}=input;
  if(Math.abs(speed)-Math.abs(target)>boatMaxDeceleration({acceleration}))throw new Error("This exceeds the dinghy’s deceleration limit.");
  const reverse=target<0;
  return changeSpeed({...input,...(reverse?{acceleration:Math.min(acceleration,BOAT_REVERSE_ACCELERATION),topSpeed:Math.min(input.topSpeed,BOAT_REVERSE_TOP_SPEED)*5}:{})});
}
