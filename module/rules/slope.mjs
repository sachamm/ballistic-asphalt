// SPDX-License-Identifier: GPL-3.0-only
// Steep-road Regions (#28; Dueltrack 1986 p. 35). The GM marks a stretch of steep road with the map direction
// that runs downhill. At the end of each turn a vehicle climbing it loses speed and one descending it gains the
// same amount, so a climbing driver must accelerate by that much just to hold speed.
// Pure: no Foundry globals. Angles are clockwise degrees, 0 pointing up the map, as counter rotations are.
import {pointInPolygon} from "./terrain.mjs";
import {normalizeAngle} from "./geometry.mjs";
import {finite} from "./validation.mjs";

export const SLOPE_SOURCE=Object.freeze({publication:"dueltrack-1986",page:35});
// Optional extreme-slope sideways rule (Road Atlas 4, p. 48; #311): more than 15° from straight up or down
// forces an immediate Crash Table 1 roll, and again on each move until aligned or off the slope.
export const STEEP_SIDEWAYS_SOURCE=Object.freeze({publication:"road-atlases",page:48});
export const STEEP_SLOPE_MAX_ANGLE=15;
// The printed change for a steep road. The GM may mark a Region with another whole multiple of 5 mph.
export const SLOPE_MPH=5;
export const SLOPE_MPH_MAX=30;
// My reading, matching the banked-turn reading: a vehicle travelling within 45 degrees of the downhill direction
// is descending, one within 45 degrees of its opposite is climbing, and any other is crossing the slope, which
// leaves its speed alone.
export const SLOPE_ALONG_WITHIN=45;

// The mph a Region's tag carries: the printed 5 when none is given.
export function slopeMph(value) {
  if(value===undefined||value===null)return SLOPE_MPH;
  const mph=finite(value,"Slope speed change (mph per turn)",{min:SLOPE_MPH,max:SLOPE_MPH_MAX});
  if(mph%5!==0)throw new RangeError("Slope speed change (mph per turn) must be a multiple of 5.");
  return mph;
}

// "down", "up" or "across" for a vehicle travelling toward `heading`.
export function slopeForHeading({direction},heading) {
  finite(direction,"Downhill direction (degrees)");finite(heading,"Direction of travel");
  let relative=normalizeAngle(direction-heading);
  if(relative>180)relative-=360;
  const off=Math.abs(relative),tolerance=1e-9;
  if(off<=SLOPE_ALONG_WITHIN+tolerance)return "down";
  if(off>=180-SLOPE_ALONG_WITHIN-tolerance)return "up";
  return "across";
}

// The slope under a counter whose centre is at `pose`. null: no slope Region there. Slope Regions there with
// different settings are a conflict, left to the GM (no speed change, and the caller says so).
export function slopeAtPoint(regions,pose) {
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  const matches=regions.filter(region=>region.kind==="slope"&&pointInPolygon(pose,region.points));
  if(!matches.length)return null;
  // A Region listed twice is named once.
  const named=[...new Map(matches.map(({id,name})=>[id,{id,name}])).values()];
  const settings=new Set(matches.map(region=>`${normalizeAngle(region.direction)}|${slopeMph(region.mph)}|${region.steepSideways===true}`));
  if(settings.size>1)return {conflict:true,regions:named};
  return {conflict:false,regions:named,direction:normalizeAngle(matches[0].direction),mph:slopeMph(matches[0].mph),...(matches[0].steepSideways===true?{steepSideways:true}:{})};
}

// Smallest angle [0, 90] between a vehicle's long axis and the slope's straight up/down axis (Atlas 4, p. 48).
export function slopeSidewaysAngle({direction},rotation) {
  finite(direction,"Downhill direction (degrees)");finite(rotation,"Counter rotation");
  let diff=Math.abs(normalizeAngle(direction-rotation));
  if(diff>180)diff=360-diff;
  return diff>90?180-diff:diff;
}

// True when a steep-sideways slope Region catches a counter turned more than 15 degrees off straight up or down.
export function steepSlopeSideways(slope,rotation) {
  return Boolean(slope?.steepSideways)&&slopeSidewaysAngle(slope,rotation)>STEEP_SLOPE_MAX_ANGLE+1e-9;
}

// The speed after one turn on the slope. `speed` is signed (negative in reverse) and `rotation` is the counter's
// facing; a reversing vehicle travels opposite its facing. A stopped vehicle stays stopped: my reading is that its
// brakes hold it. A climb takes a vehicle no lower than a stop, and the page puts no upper limit on a descent.
export function slopeSpeed(speed,slope,rotation) {
  finite(speed,"Speed");finite(rotation,"Counter rotation");
  const mph=slopeMph(slope.mph);
  if(speed===0)return {speed,grade:"stopped",change:0};
  const grade=slopeForHeading(slope,speed<0?rotation+180:rotation);
  if(grade==="across")return {speed,grade,change:0};
  const size=Math.abs(speed),next=grade==="down"?size+mph:Math.max(0,size-mph);
  return {speed:Math.sign(speed)*next||0,grade,change:next-size};
}
