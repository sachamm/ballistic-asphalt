// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 18: how a spinout and a roll end. Pure helpers.
import {maneuverDifficulty} from "./movement.mjs";
import {controlTarget} from "./handling.mjs";
import {die,finite} from "./validation.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {deluxeReverseLimit} from "./deluxe/movement.mjs";
import {deluxeFlipsEndOverEnd} from "./deluxe/handling.mjs";

// The side a rolling vehicle lies on after this many quarter-rolls; it rolls toward its right for a positive direction.
export function rolledSide(quarters,direction) {
  return ["wheels",direction>0?"right side":"left side","roof",direction>0?"left side":"right side"][finite(quarters,"Quarter-rolls",{min:0,integer:true})%4];
}
// What a roll leaves once the vehicle has stopped: it can be driven only on its wheels, with tires on three corners or
// more, and a cycle never. Null when it stopped before it began to roll.
export function rollEnding({family,quarters,direction,tires}) {
  if(!quarters)return null;
  const side=rolledSide(quarters,direction),corners=new Set(tires.filter(tire=>tire.value>0&&!tire.missing&&!tire.wheelLost).map(tire=>tire.corner)).size;
  return {side,drivable:family!=="cycle"&&side==="wheels"&&corners>=3};
}
export const rolledReason=ending=>ending.side==="wheels"?"This vehicle can't be driven after its roll: a cycle never can, and others need tires on at least three corners.":`This vehicle lies on its ${ending.side} after a roll and can't be driven until the GM records it righted.`;

// Classic p. 18: a vault turns two sides for every inch flown. Null for a flight saved before the inches were kept.
export const vaultQuarters=inches=>inches==null?null:2*inches;
// The tires that vault it: those on the side it goes over (direction 1 right, -1 left), and any on the center line.
export const vaultTire=direction=>tire=>!tire.corner.endsWith(direction>0?"left":"right");
// End over end, the tires at the leading end do: the front ones, or the back ones in reverse.
export const flipTire=reverse=>tire=>reverse?!tire.corner.startsWith("front"):tire.corner.startsWith("front");
// The bend or swerve that flips a vehicle is D4 or more (Sacha, 2026-12-25). Only the maneuver's own angle counts, not the skid in it,
// the road, reversing or who drives: a bend of 60 degrees or more, or a swerve of 45 or more.
export const FLIP_DIFFICULTY=4;
export function flipsEndOverEnd({kind,angle=0,ruleset},{ruleset:optionRuleset}={}) {
  const effectiveRuleset=optionRuleset??ruleset??CLASSIC_RULESET;
  if(isDeluxeRuleset(effectiveRuleset))return deluxeFlipsEndOverEnd(kind);
  if(!["bend","swerve","controlledSkid","controlledSwerve"].includes(kind))return false;
  return maneuverDifficulty({kind:["swerve","controlledSwerve"].includes(kind)?"swerve":"bend",angle})>=FLIP_DIFFICULTY;
}

// A driver's attempt to end a spinout: a control roll at handling -6.
export function spinRecovery({speed,roll,ruleset=CLASSIC_RULESET}) {
  const target=controlTarget(speed,-6,{ruleset});
  if(target>0&&target<7)die(roll);
  return {target,success:target===0||target<7&&roll>=target};
}
// Which way the vehicle faces compared with its travel, to the nearest quarter turn; exactly halfway counts as sideways.
export function spinFacing(rotation,travelHeading) {
  const off=Math.abs(((rotation-travelHeading)%360+540)%360-180);
  return off<45-1e-6?"forward":off>135+1e-6?"backward":"sideways";
}
// The signed turn from the direction of travel to where the vehicle faces: 1 right, -1 left.
export const spinTurn=(rotation,travelHeading)=>Math.sign(((rotation-travelHeading)%360+540)%360-180)||1;
// The fastest a vehicle may reverse (p. 14); a cycle can't.
export function reverseLimit(family,topSpeed,{ruleset=CLASSIC_RULESET,body}={}) {
  if(isDeluxeRuleset(ruleset))return deluxeReverseLimit(body??(family==="cycle"?"cycle":"midsize"));
  return family==="cycle"?0:topSpeed/5;
}
