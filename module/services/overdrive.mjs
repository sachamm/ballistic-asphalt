// SPDX-License-Identifier: GPL-3.0-only
// Overdrive in play (issue #27; Compendium 1990 p. 90). Switching it on or off is a firing action with no dice:
// the vehicle is read, the firing action is recorded with a read-back, and the overdrive record is one update of the
// vehicle, read back. If that update does not land, the firing action is given back.
import {OVERDRIVE,overdriveEngaged,overdriveFitted,overdriveLimits,overdriveRefusal,overdriveSlowing,overdriveSlowingDue} from "../rules/overdrive.mjs";
import {directionLimit} from "../rules/engine-boost.mjs";
import {ownLimits} from "./engine-boost.mjs";
import {confirmedWrite} from "./evening-out.mjs";

// Whether overdrive is engaged now: its record says so and the part still works.
export const overdriveOn=(actor,state)=>overdriveEngaged(actor.system.turnState?.overdrive,state.id)&&overdriveFitted(actor.items.contents);

// Switching overdrive (p. 90). `deps`: crewActor, barredPassenger, turnKey, rejectionText from the dispatcher.
export async function switchOverdrive(actor,payload,state,{crewActor,barredPassenger,turnKey,rejectionText}) {
  if(actor.type!=="vehicle")throw new Error("Switch overdrive from its vehicle.");
  if(actor.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  if(typeof payload.on!=="boolean")throw new Error("Choose whether to engage or disengage overdrive.");
  const person=crewActor(actor,payload.person,"driver");
  if(!person)throw new Error("Choose a crew member to switch overdrive.");
  if(barredPassenger(actor.system,person.id))throw new Error("Passengers cannot use vehicle controls.");
  if(person.system.lastFired===turnKey(state))throw new Error("This crew member has already used this turn's firing action.");
  const refusal=overdriveRefusal({fitted:overdriveFitted(actor.items.contents),engaged:overdriveOn(actor,state),on:payload.on});
  if(refusal)throw new Error(refusal);
  // Switched off at or under the vehicle's own top speed there is nothing left to do; above it the slowing is due.
  // Its own top speed is what it has without overdrive this turn: an open boost bottle's is higher.
  const own=ownLimits(actor,state);
  const record=payload.on?{encounter:state.id,on:true}:overdriveSlowing({speed:actor.system.speed,topSpeed:own.topSpeed})===null?null:{encounter:state.id,on:false};
  const key=turnKey(state),prior=person.system.lastFired??null;
  const fired=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
  if(!fired.saved)throw Object.assign(new Error(`The firing action was not recorded${fired.error?` (${rejectionText(fired.error)})`:""}; overdrive was not switched.`),{publicMessage:"The firing action was not recorded; overdrive was not switched. The GM has the reason."});
  const same=()=>{const saved=actor.system.turnState?.overdrive??null;return record===null?saved===null:saved?.encounter===record.encounter&&saved.on===record.on;};
  const switched=await confirmedWrite(()=>actor.update({"system.turnState.overdrive":record}),same);
  if(!switched.saved) {
    const back=await confirmedWrite(()=>person.update({"system.lastFired":prior}),()=>(person.system.lastFired??null)===prior);
    throw Object.assign(new Error(`${actor.name}: switching overdrive was not saved${switched.error?` (${rejectionText(switched.error)})`:""}; nothing changed${back.saved?" and the firing action is still available":", but the firing action may still show as used"}.`),{publicMessage:`${actor.name}: switching overdrive was not saved; nothing changed. The GM has the reason.`});
  }
  if(payload.on) {
    const limits=overdriveLimits(own);
    return `${actor.name}: ${person.name} engages overdrive (firing action). Top speed ${limits.topSpeed} mph, acceleration ${limits.acceleration} mph a turn.`;
  }
  return `${actor.name}: ${person.name} disengages overdrive (firing action).${record?` It is above its own top speed of ${directionLimit(actor.system.speed,own.topSpeed)} mph${actor.system.speed<0?" in reverse":""} and loses ${OVERDRIVE.slowing} mph a turn until it is back at or under it.`:""}`;
}

// The end of the turn: with overdrive off, or its part no longer working, a vehicle above its own top speed loses
// 15 mph, and the record is cleared once it is back at or under. `update` is the end-of-turn update; returns report
// lines.
export function overdriveEndTurn(actor,state,update) {
  const record=actor.system.turnState?.overdrive;
  if(record===undefined||record===null)return [];
  if(overdriveOn(actor,state))return [];
  const lost=overdriveEngaged(record,state.id);
  if(!lost&&!overdriveSlowingDue(record,state.id)){update["system.turnState.overdrive"]=null;return [];}
  // The top speed to come down to is the one the vehicle has next turn without overdrive: a boost bottle still open
  // then keeps its own higher one, and a top speed this update is about to change is the one read.
  const topSpeed=ownLimits(actor,{id:state.id,turn:state.turn+1},update["system.topSpeed"]??actor.system.topSpeed).topSpeed,slowed=overdriveSlowing({speed:actor.system.speed,topSpeed});
  if(slowed===null){update["system.turnState.overdrive"]=null;return [];}
  // Another slowing already in this update (coasting, a fault, a spent boost) is not added to: the greater applies.
  const planned=update["system.speed"]??actor.system.speed,final=Math.abs(planned)<=Math.abs(slowed)?planned:slowed,limit=directionLimit(actor.system.speed,topSpeed);
  update["system.turnState.overdrive"]=Math.abs(final)<=limit?null:{encounter:state.id,on:false};
  if(final===planned)return [];
  update["system.speed"]=slowed;
  return [`${actor.name}: overdrive is off; it slows to ${Math.abs(slowed)} mph, toward its top speed of ${limit} mph${actor.system.speed<0?" in reverse":""}`];
}
