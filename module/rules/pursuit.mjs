// SPDX-License-Identifier: GPL-3.0-only
// Highway chases, Classic (2014) pp. 5-6, in our words. Where the road forks at under 90 degrees a die picks the lead
// car's way: 1-2 right, 3-4 left, 5-6 its driver's choice; at a wider angle there is no roll and it takes the
// straighter road. On a 6 the pursuer may also drop six debris counters ahead of the lead car. One landing closer than
// 6" to the lead car is dropped again. An angle of exactly 90 degrees is given neither way; we take the straighter road.
// The spread is the one Sacha chose for an explosion's debris (module/rules/debris-scatter.mjs), around a point ahead of
// the car. Lengths are tabletop inches.
import {counterGap} from "./explosion-blast.mjs";
import {placeScatter} from "./debris-scatter.mjs";
import {counterPoint} from "./geometry.mjs";
import {PRODUCED_COUNTER} from "./terrain.mjs";
import {die,finite} from "./validation.mjs";

export const PURSUIT_COUNT=6;
export const PURSUIT_CLEARANCE=6;
// Aimed this far ahead of the car's front unless the GM says otherwise: past the 6", with room for the spread.
export const PURSUIT_AHEAD=9;
export const PURSUIT_AHEAD_MAX=30;

// Whether a fork needs a die at all.
export const forkRolls=angle=>finite(angle,"Fork angle",{min:0,max:180})<90;
// The die's result: the way the lead car goes, and whether the pursuer may drop debris.
export function forkResult(roll) {
  die(roll);
  return {way:roll<=2?"right":roll<=4?"left":"choice",debris:roll===6};
}

/**
 * Six counters dropped around a point `ahead` inches in front of the lead car
 * ({pose, length, width}, its pose turned the way it travels). `bounds`,
 * `blockers`, `uniform` and the result are those of placeScatter.
 */
export function pursuitScatter({lead,ahead=PURSUIT_AHEAD,bounds=null,blockers=[],uniform}) {
  finite(ahead,"Distance ahead",{min:PURSUIT_CLEARANCE,max:PURSUIT_AHEAD_MAX});
  // The scatter has no farthest distance, so one that comes back past the car's front is dropped again too.
  const angle=lead.pose.rotation*Math.PI/180,inFront=pose=>(pose.x-lead.pose.x)*Math.sin(angle)-(pose.y-lead.pose.y)*Math.cos(angle)>lead.length/2;
  const {long:length,short:width}=PRODUCED_COUNTER.debris,center=counterPoint(lead.pose,lead.length/2+ahead,0);
  return {center,...placeScatter({center,bounds,blockers,uniform,count:PURSUIT_COUNT,allowed:pose=>inFront(pose)&&counterGap(lead,{pose,length,width})>=PURSUIT_CLEARANCE-1e-9})};
}
