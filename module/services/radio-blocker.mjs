// SPDX-License-Identifier: GPL-3.0-only
// Where a radio blocker that is switched on reaches (Compendium 1990 pp. 87-88; issue #27). The switch itself is the
// radar jammer's, in radar-jammer.mjs.
import {BLOCKER_CONTROL_MILES,BLOCKER_DRAIN,BLOCKER_KIND,BLOCKER_MILES,withinMiles} from "../rules/radio-blocker.mjs";
import {deviceRunning} from "../rules/vehicle-sensors.mjs";
import {encounterCounters} from "./encounter-scene.mjs";
import {readTokenGeometry} from "./token-position.mjs";

export const blockerOn=(actor,state)=>Boolean(actor?.type==="vehicle"&&state?.id&&deviceRunning(actor.system,actor.items.contents,state.id,{record:"radioBlocker",kind:BLOCKER_KIND,drain:BLOCKER_DRAIN}));

export const RADIO_BLOCKED="A radio blocker drowns out the receiver.";
// A counter's middle in tabletop inches.
function middle(token) {
  const {x,y,width,height,gridSize,gridDistance}=readTokenGeometry(token),scale=gridSize*15/gridDistance;
  return {x:(x+width*gridSize/2)/scale,y:(y+height*gridSize/2)/scale};
}
// Whether a blocker reaches a point, {x, y} in inches, on a scene of an encounter. `except`: a vehicle whose own
// blocker is not counted.
export function blockedAt(state,scene,point,miles=BLOCKER_MILES,except=null) {
  if(!state?.active||!scene)return false;
  return state.participants.some(uuid=>{
    const actor=uuid===except?null:foundry.utils.fromUuidSync(uuid);
    return blockerOn(actor,state)&&encounterCounters(actor,state).some(token=>token.parent.id===scene.id&&withinMiles(middle(token),point,miles));
  });
}
// The first quarter inch of a straight flight that a blocker reaches, or null.
export function blockedOn(state,scene,from,to,miles) {
  const steps=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)*4));
  for(let i=0;i<=steps;i++) {
    const point={x:from.x+(to.x-from.x)*i/steps,y:from.y+(to.y-from.y)*i/steps};
    if(blockedAt(state,scene,point,miles))return point;
  }
  return null;
}
export const counterBlocked=(state,token,miles)=>Boolean(token)&&blockedAt(state,token.parent,middle(token),miles);
// Whether a blocker reaches a vehicle or person in the encounter. One's own blocker counts with no counter placed.
export function radioBlocked(actor,state,miles=BLOCKER_MILES) {
  if(!actor||!state?.active)return false;
  if(blockerOn(actor,state))return true;
  // Read the counters only when some blocker is on.
  if(!state.participants.some(uuid=>blockerOn(foundry.utils.fromUuidSync(uuid),state)))return false;
  return encounterCounters(actor,state).some(token=>counterBlocked(state,token,miles));
}
// Whether another vehicle's blocker reaches this one.
export const blockedByOthers=(actor,state)=>Boolean(state?.active)&&state.participants.some(uuid=>uuid!==actor.uuid&&blockerOn(foundry.utils.fromUuidSync(uuid),state))&&
  encounterCounters(actor,state).some(token=>blockedAt(state,token.parent,middle(token),BLOCKER_MILES,actor.uuid));
// Whether a remotely driven vehicle is close enough to a blocker to be out of control.
export const controlBlocked=(car,state)=>radioBlocked(car,state,BLOCKER_CONTROL_MILES);
