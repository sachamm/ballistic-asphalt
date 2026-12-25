// SPDX-License-Identifier: GPL-3.0-only
// The radar jammer in play (issue #27; Compendium 1990 p. 90). Switching it on or off is a firing action with no
// dice: the firing action is recorded with a read-back, then the jammer's record is one update of the vehicle, read
// back. If that update does not land, the firing action is given back.
import {jammerFitted,jammerRecordOn,jammerRefusal} from "../rules/guided-missiles.mjs";
import {confirmedWrite} from "./evening-out.mjs";

// Whether the jammer is on now: its record says so and the part still works.
export const jammerOn=(actor,state)=>Boolean(actor?.type==="vehicle"&&state?.id&&jammerRecordOn(actor.system.turnState?.jammer,state.id)&&jammerFitted(actor.items.contents));

// `deps`: crewActor, barredPassenger, turnKey, rejectionText from the dispatcher.
export async function switchJammer(actor,payload,state,{crewActor,barredPassenger,turnKey,rejectionText}) {
  if(actor.type!=="vehicle")throw new Error("Switch the radar jammer from its vehicle.");
  if(actor.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  if(typeof payload.on!=="boolean")throw new Error("Choose whether to switch the radar jammer on or off.");
  const person=crewActor(actor,payload.person,"driver");
  if(!person)throw new Error("Choose a crew member to switch the radar jammer.");
  if(barredPassenger(actor.system,person.id))throw new Error("Passengers cannot use vehicle controls.");
  if(person.system.lastFired===turnKey(state))throw new Error("This crew member has already used this turn's firing action.");
  const refusal=jammerRefusal({fitted:jammerFitted(actor.items.contents),on:jammerOn(actor,state),wanted:payload.on});
  if(refusal)throw new Error(refusal);
  const record=payload.on?{encounter:state.id,on:true}:null,key=turnKey(state),prior=person.system.lastFired??null;
  const fired=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
  if(!fired.saved)throw Object.assign(new Error(`The firing action was not recorded${fired.error?` (${rejectionText(fired.error)})`:""}; the radar jammer was not switched.`),{publicMessage:"The firing action was not recorded; the radar jammer was not switched. The GM has the reason."});
  const same=()=>{const saved=actor.system.turnState?.jammer??null;return record===null?saved===null:saved?.encounter===record.encounter&&saved.on===true;};
  const switched=await confirmedWrite(()=>actor.update({"system.turnState.jammer":record}),same);
  if(!switched.saved) {
    const back=await confirmedWrite(()=>person.update({"system.lastFired":prior}),()=>(person.system.lastFired??null)===prior);
    throw Object.assign(new Error(`${actor.name}: switching the radar jammer was not saved${switched.error?` (${rejectionText(switched.error)})`:""}; nothing changed${back.saved?" and the firing action is still available":", but the firing action may still show as used"}.`),{publicMessage:`${actor.name}: switching the radar jammer was not saved; nothing changed. The GM has the reason.`});
  }
  return payload.on
    ?`${actor.name}: ${person.name} switches the radar jammer on (firing action). Radar aimed at this vehicle is blocked on a roll of 1 to 4 on one die; its own radar and radar-guided weapons do not work while it is on.`
    :`${actor.name}: ${person.name} switches the radar jammer off (firing action).`;
}
