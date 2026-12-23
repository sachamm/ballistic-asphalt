// SPDX-License-Identifier: GPL-3.0-only
// Side and end drops over a scene edge (Classic 2014 pp. 15-16; Sacha's
// decisions of 2026-12-23, issue #209). The drop is saved with the fall it
// starts; the landing is worked out from the fall table's timing:
// - End over (front or rear first; a cycle wheel going over counts as its
//   end): one facing per movement phase. Top down: the fall damage to the top,
//   and the vehicle stays upside down, sliding on its roof. Underbody down: the
//   plain wheels-down rule. Rear down: the damage to the rear armor, then it
//   tips onto its wheels for 1d6 to each tire. Front down: the damage to the
//   front armor, then it tips onto its top for 1d6 and slides on its roof.
// - Side over: a control roll at D3. Success: it lands on its tires (the plain
//   rule) and slows 30 mph a turn. Failure: it rolls one side per movement
//   phase and the side down takes the damage; then handling -6, a control
//   check at its original speed, and fire on 4-6 on 1d6.
import {countMovementPhases,edgeDropOutcome} from "./jumping.mjs";
import {controlCheck,controlTarget} from "./handling.mjs";
import {fallRow} from "./falls.mjs";
import {die} from "./validation.mjs";

export const SLIDE_PER_TURN=30;
const other=side=>side==="left"?"right":"left";

// The side drop's control roll at D3, from the handling before it and the die
// (unused when no roll is needed). Returns the new handling and the result.
export function sideDropControl({speed,handling,roll}) {
  const check=controlCheck({speed,handling,difficulty:3,roll});
  return {handling:check.handling,target:check.target,success:check.success};
}

// How many movement phases the fall spans: the vehicle tumbles once in each.
export function dropMovementPhases(record) {
  return countMovementPhases({speed:record.speed,departure:record.departure,elapsedPhases:fallRow(record.heightInches).phases});
}

// What the landing does, from the fall record and its drop:
// {down, plain, then: {location, dice, perTire} | null, upsideDown, slide,
//  landingControl, fire}. `down` is the facing that lands ("underbody" uses the
// plain tire split); `then` is the tip after landing.
export function dropLanding(record,drop) {
  const phases=dropMovementPhases(record);
  if(drop.kind==="side") {
    if(drop.controlled)return {phases,down:"underbody",plain:true,then:null,upsideDown:false,slide:true,landingControl:false,fire:false};
    const down=["underbody",drop.side,"top",other(drop.side)][phases%4];
    return {phases,down,plain:down==="underbody",then:null,upsideDown:down==="top",slide:false,landingControl:true,fire:true};
  }
  const outcome=edgeDropOutcome({kind:drop.kind,movementPhases:phases});
  const down=outcome.landingFacing==="back"?"rear":outcome.landingFacing;
  const then=outcome.secondaryLocation?{location:outcome.secondaryLocation,dice:outcome.secondaryDamage,perTire:outcome.secondaryDamagePerTire}:null;
  return {phases,down,plain:down==="underbody",then,upsideDown:outcome.postSettleMode==="roofSlide",slide:outcome.decelerationPerTurn>0,landingControl:false,fire:false};
}

// After a failed side drop lands: the control check at the original speed with
// handling -6. A held check stops the vehicle; a lost one keeps it rolling.
export function landingControl({speed,roll}) {
  const target=controlTarget(speed,-6);
  if(target>0&&target<7)die(roll);
  return {target,success:target===0||target<7&&roll>=target};
}

// Fire on 4-6 on 1d6.
export const dropFire=roll=>die(roll)>=4;

// The saved slide: {perTurn, roof}. Speed falls by perTurn at each turn's
// end until the vehicle stops.
export function readEdgeSlide(value) {
  if(value==null)return null;
  if(typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==2||value.perTurn!==SLIDE_PER_TURN||typeof value.roof!=="boolean")throw new Error("The saved edge slide is unsupported; the GM reviews this vehicle's turn state.");
  return {perTurn:value.perTurn,roof:value.roof};
}
export const slideSpeed=(speed,slide)=>{const remaining=Math.max(0,Math.abs(speed)-slide.perTurn);return remaining?Math.sign(speed)*remaining:0;};
