// SPDX-License-Identifier: GPL-3.0-only
// Banked-turn Regions (#12, Classic p. 15). The GM marks a banked area with the map direction of the inside (low
// side) of the turn and whether it is steep. The conditions rules already apply a bank set by hand, as the inside
// lying to the vehicle's left or right; this turns the marked map direction into that setting for one vehicle.
// Pure: no Foundry globals. Angles are clockwise degrees, 0 pointing up the map, as counter rotations are.
import {pointInPolygon} from "./terrain.mjs";
import {normalizeAngle} from "./geometry.mjs";
import {finite} from "./validation.mjs";

// The coordinator's reading (2026-12-24, not Sacha's): a car facing within 45 degrees of the marked inside
// direction, or of its opposite, is driving up or down the slope and counts as flat. Otherwise the inside is to
// its left or right, whichever side the marked direction lies on, whichever way the car is facing.
// The maneuvers a bank changes (Classic p. 15, as conditionDifficulty applies it).
export const BANKED_MANEUVERS=Object.freeze(["bend","tightBend","swerve","hardSwerve","controlledSkid","controlledSwerve","drift","steepDrift"]);
export const BANK_FLAT_WITHIN=45;
export function bankForFacing({direction,steep=false},rotation) {
  finite(direction,"Bank direction (degrees)");finite(rotation,"Counter rotation");
  let relative=normalizeAngle(direction-rotation);
  if(relative>180)relative-=360;
  const off=Math.abs(relative),tolerance=1e-9;
  if(off<=BANK_FLAT_WITHIN+tolerance||off>=180-BANK_FLAT_WITHIN-tolerance)return "flat";
  const side=relative>0?"Right":"Left";
  return steep?`steep${side}`:side.toLowerCase();
}

// The bank for a maneuver beginning with the counter's centre at `pose`. null: no banked Region there, so the
// bank set by hand applies. Banked Regions there with different settings are a conflict, left to the GM (the
// hand-set bank applies and the caller says so).
export function bankAtPoint(regions,pose) {
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  const matches=regions.filter(region=>region.kind==="banked"&&pointInPolygon(pose,region.points));
  if(!matches.length)return null;
  // A Region listed twice is named once.
  const named=[...new Map(matches.map(({id,name})=>[id,{id,name}])).values()];
  const settings=new Set(matches.map(region=>`${normalizeAngle(region.direction)}|${Boolean(region.steep)}`));
  if(settings.size>1)return {bank:null,conflict:true,regions:named};
  return {bank:bankForFacing(matches[0],pose.rotation),conflict:false,regions:named};
}
