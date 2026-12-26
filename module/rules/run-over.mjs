// SPDX-License-Identifier: GPL-3.0-only
// A big vehicle running over a small one (issue #22; Compendium 1990 pp. 9 and 19, in our words; the numbers
// were read from the page images).
// - A ten-wheel truck or a larger vehicle that hits a cycle in any collision but a sideswipe may drive right over
//   it. One die is rolled: on 1 or 2 the collision is an ordinary one, on 3 to 6 the cycle is run over.
// - Buses and big rigs can also run over compact and subcompact cars and light and medium trikes.
// - The vehicle run over stops (speed zero) and takes twice the ordinary collision damage, shared evenly over
//   the whole vehicle. The big vehicle drives on over its counter.
// - For the big vehicle that is one more hazard on top of the collision's: D1 for a cycle, D3 for a car or a trike.
// Readings recorded in docs/rules-sources.md: which bodies count, which collisions count, and how the damage is
// shared.
import {finite,choice} from "./validation.mjs";
import {isBusBody,isTruckCab} from "./oversized.mjs";
import {isBigRigBody} from "./big-rigs.mjs";
import {isCycleBody} from "./cycles-trikes.mjs";

export const RUN_OVER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:19});
// The lowest face of the die that runs the small vehicle over.
export const RUN_OVER_FROM=3;
export const RUN_OVER_DAMAGE_FACTOR=2;
export const RUN_OVER_HAZARD=Object.freeze({cycle:1,other:3});
// The cars and trikes a bus can run over.
const SMALL_BODIES=Object.freeze(["subcompact","compact","trikeLight","trikeMedium"]);

/**
 * The extra hazard a `big` body takes for running over a `small` one, or 0 when it cannot: a ten-wheel truck
 * runs over cycles only, a bus also the small cars and trikes.
 */
export function runOverHazard(big,small) {
  const truck=isTruckCab(big),busOrRig=isBusBody(big)||isBigRigBody(big);
  if(!truck&&!busOrRig)return 0;
  if(isCycleBody(small))return RUN_OVER_HAZARD.cycle;
  return busOrRig&&SMALL_BODIES.includes(small)?RUN_OVER_HAZARD.other:0;
}

/**
 * Whether a collision can end with one vehicle run over, and which. `bodyA` is the vehicle resolving the
 * collision, which is the rammer in a rear-end or a T-bone. A sideswipe never runs anything over. In a rear-end
 * or a T-bone only the rammer can; in a head-on either can. Returns null, or {over:"A"|"B", hazard}: `over`
 * is the vehicle that would be run over and `hazard` the extra hazard for the other.
 */
export function runOverChance({type,bodyA,bodyB}) {
  choice(type,["head-on","rear-end","t-bone","sideswipe"],"collision type");
  if(type==="sideswipe")return null;
  const byA=runOverHazard(bodyA,bodyB);
  if(byA)return {over:"B",hazard:byA};
  const byB=type==="head-on"?runOverHazard(bodyB,bodyA):0;
  return byB?{over:"A",hazard:byB}:null;
}

/** Whether the die runs the small vehicle over. */
export function runOverRoll(die) {
  return finite(die,"Run-over die",{min:1,max:6,integer:true})>=RUN_OVER_FROM;
}

/**
 * Twice the ordinary collision damage, shared evenly over `places`: each gets the same whole share, and the
 * points left over go one each to the first places in the list. Returns [{place, amount}], with no empty shares.
 */
export function runOverShares(damage,places) {
  finite(damage,"Collision damage",{min:0,integer:true});
  if(!Array.isArray(places)||!places.length)throw new RangeError("A run-over needs the vehicle's places.");
  const total=damage*RUN_OVER_DAMAGE_FACTOR,each=Math.floor(total/places.length),extra=total%places.length;
  return places.map((place,index)=>({place,amount:each+(index<extra?1:0)})).filter(share=>share.amount>0);
}
