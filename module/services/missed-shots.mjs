// SPDX-License-Identifier: GPL-3.0-only
// Where a miss goes next on the scene (Classic p. 37), shared by vehicle, hand and tripod weapons.
import {nextOnLine} from "../rules/missed-shots.mjs";
import {lowestPoint} from "./climb-height.mjs";
import {levelOf} from "./evening-out.mjs";

// Whether a counter shares another's height (its elevation and any climb) and scene level.
export const levelWith=source=>{const elevation=lowestPoint(source),level=levelOf(source);return other=>lowestPoint(other)===elevation&&levelOf(other)===level;};

export function requireBuildingScenario(state) {
  if(state.buildingScenario!==true)throw new Error("Missed shots only carry on in a building scenario, and the GM has turned that off. Refresh and fire again.");
}

// The next vehicle or on-foot participant past the target on the line, planned by `aim({token,pose,range,point,ray})`:
// what that returns, or {none: why the miss goes no further}. `own` are the firer's and its vehicle's actor UUIDs.
// The rule is for shots fired level; shots up and down follow the building rules, which the system doesn't have.
export function planNextTarget({source,target,ray,range,maxRange,state,own,poseOf},aim) {
  const alongside=levelWith(source);
  if(!alongside(target))return {none:"it was not fired level"};
  const others=source.parent.tokens.contents.filter(other=>other.id!==source.id&&other.id!==target.id&&other.actor&&other.actor.uuid!==target.actor.uuid&&!own.includes(other.actor.uuid)&&(other.actor.type==="vehicle"||(other.actor.type==="driver"&&other.actor.system.onFoot!==false&&state.participants.includes(other.actor.uuid)))&&alongside(other));
  const next=nextOnLine({ray,beyond:range,counters:others.map(other=>({id:other.id,...poseOf(other)}))});
  if(!next)return {none:"nobody else is in the line of fire"};
  const token=others.find(other=>other.id===next.id),name=token.name??token.actor.name;
  if(next.range>maxRange)return {none:`${name} is beyond the weapon's range`};
  try{return aim({token,pose:poseOf(token).pose,range:next.range,point:next.point,ray});}
  catch(error) {
    if(error.wallsUnreadable||!/cloud blocks|wall blocks|blocks the firing line|blocked by the heavy wall|lying down behind|fully protected by cover/.test(error.message))throw error;
    return {none:`it can't reach ${name}: ${error.message.replace(/\.$/,"")}`};
  }
}
