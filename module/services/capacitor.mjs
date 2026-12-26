// SPDX-License-Identifier: GPL-3.0-only
// The surge capacitor in play (issue #27; Compendium 1990 pp. 51-52). Triggering is a firing action with no dice:
// the vehicle is read, the firing action is recorded with a read-back, and the spent capacitors, the plant's damage
// and the surge record are one update of the vehicle, read back. If that update does not land, the firing action is
// given back. Recharging between encounters is paid through the funds ledger.
import {CAPACITOR,capacitorDamage,capacitorSpent,chargedCapacitors,spentCapacitors,surgeDamage,surgeLimits,surgePhase,surgeRefusal,surgeSlowing,surgeTurnsLeft} from "../rules/capacitor.mjs";
import {stealthOn} from "../rules/stealth.mjs";
import {directionLimit} from "../rules/engine-boost.mjs";
import {gasEngineOf} from "../rules/gasoline.mjs";
import {installedWorking} from "../rules/equipment.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {itemPatch} from "./person-update.mjs";

const at=state=>({encounter:state.id,turn:state.turn});
const plantOf=actor=>actor.items.contents.find(item=>item.system.kind==="plant"&&item.system.location!=="cargo")??null;
// How many capacitors' surge is running this turn: 0 when none is.
export const surgeCount=(actor,state)=>surgePhase(actor.system.turnState?.capacitor,at(state))==="active"?actor.system.turnState.capacitor.count:0;

// Triggering capacitors (p. 51). `deps`: crewActor, barredPassenger, turnKey, rejectionText from the dispatcher.
export async function triggerCapacitors(actor,payload,state,{crewActor,barredPassenger,turnKey,rejectionText,speedLimits}) {
  if(actor.type!=="vehicle")throw new Error("Trigger an acceleration capacitor from its vehicle.");
  if(actor.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  const person=crewActor(actor,payload.person,"driver");
  if(!person)throw new Error("Choose a crew member to trigger the capacitor.");
  if(barredPassenger(actor.system,person.id))throw new Error("Passengers cannot use vehicle controls.");
  if(person.system.lastFired===turnKey(state))throw new Error("This crew member has already used this turn's firing action.");
  const items=actor.items.contents,charged=chargedCapacitors(items),plant=plantOf(actor);
  const count=payload.count===undefined||payload.count===null||payload.count===""?1:Number(payload.count);
  const refusal=surgeRefusal({electric:!gasEngineOf(items),plantWorking:Boolean(plant)&&installedWorking(items,"plant"),charged:charged.length,count,phase:surgePhase(actor.system.turnState?.capacitor,at(state))});
  if(refusal)throw new Error(refusal);
  const used=charged.slice(0,count),full=plant.system.durability.max,before=plant.system.durability.value;
  const damage=surgeDamage(full,count),after=Math.max(0,before-damage),taken=before-after;
  const key=turnKey(state),prior=person.system.lastFired??null;
  const fired=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
  if(!fired.saved)throw Object.assign(new Error(`The firing action was not recorded${fired.error?` (${rejectionText(fired.error)})`:""}; no capacitor was triggered.`),{publicMessage:"The firing action was not recorded; no capacitor was triggered. The GM has the reason."});
  const record={encounter:state.id,opened:state.turn,count};
  // The damage is the capacitors' own: no fire, no hazard, and component armor does not take it (p. 51).
  const patches=[...used.map(item=>itemPatch(item,{"system.capacitor.spent":true})),itemPatch(plant,{"system.durability.value":after,"system.capacitor.damage":capacitorDamage(plant)+taken})];
  const landed=()=>used.every(item=>capacitorSpent(actor.items.get(item.id)))&&actor.items.get(plant.id)?.system.durability.value===after&&actor.system.turnState?.capacitor?.opened===state.turn&&actor.system.turnState.capacitor.encounter===state.id&&actor.system.turnState.capacitor.count===count;
  const saved=await confirmedWrite(()=>actor.update({"system.turnState.capacitor":record,items:patches}),landed);
  if(!saved.saved) {
    const back=await confirmedWrite(()=>person.update({"system.lastFired":prior}),()=>(person.system.lastFired??null)===prior);
    throw Object.assign(new Error(`${actor.name}: triggering the capacitor was not saved${saved.error?` (${rejectionText(saved.error)})`:""}; nothing changed${back.saved?" and the firing action is still available":", but the firing action may still show as used"}.`),{publicMessage:`${actor.name}: triggering the capacitor was not saved; nothing changed. The GM has the reason.`});
  }
  const quiet=stealthOn(actor,state),limits=quiet?speedLimits(actor,state):surgeLimits({acceleration:actor.system.acceleration,topSpeed:actor.system.topSpeed},count);
  const dead=after<=0?" The power plant is destroyed: the vehicle cannot accelerate.":actor.system.acceleration>0?"":" The vehicle has no acceleration to add to.";
  return `${actor.name}: ${person.name} triggers ${count===1?"an acceleration capacitor":`${count} acceleration capacitors`} (firing action). For ${surgeTurnsLeft(record,{turn:state.turn})} turns, this one included: ${CAPACITOR.acceleration*count/(quiet?2:1)} mph more acceleration and a top speed of ${limits.topSpeed} mph. The power plant takes ${taken} damage (${after} of ${full} left), with no fire and no hazard.${dead}`;
}

// The end of the turn: once the surge is over, a vehicle above its top speed loses 10 mph, and the record is cleared
// when it is back at or under. `topSpeed` is the top speed it will have next turn without the surge. `update` is the
// end-of-turn update; returns report lines.
export function capacitorEndTurn(actor,state,update,topSpeed) {
  const record=actor.system.turnState?.capacitor;
  if(record===undefined||record===null)return [];
  const phase=surgePhase(record,{encounter:state.id,turn:state.turn+1});
  if(phase==="active")return [];
  const limit=directionLimit(actor.system.speed,topSpeed),slowed=phase==="over"?surgeSlowing({speed:actor.system.speed,limit}):null;
  if(slowed===null){update["system.turnState.capacitor"]=null;return [];}
  // Another slowing already in this update (coasting, overdrive switched off) is not added to: the greater applies.
  const planned=update["system.speed"]??actor.system.speed,final=Math.abs(planned)<=Math.abs(slowed)?planned:slowed;
  if(Math.abs(final)<=limit)update["system.turnState.capacitor"]=null;
  if(final===planned)return [];
  update["system.speed"]=slowed;
  return [`${actor.name}: the capacitor's surge is over; it slows to ${Math.abs(slowed)} mph, toward its top speed of ${limit} mph${actor.system.speed<0?" in reverse":""} (no braking hazard)`];
}

// Between encounters: every used, working capacitor is recharged, $10 and two minutes each (p. 51).
export async function rechargeCapacitors(actor,service) {
  const spent=spentCapacitors(actor.items.contents);
  if(!spent.length)throw new Error("This vehicle has no used acceleration capacitor to recharge.");
  const named=spent.length===1?"1 acceleration capacitor":`${spent.length} acceleration capacitors`,cost=CAPACITOR.rechargeCost*spent.length,minutes=CAPACITOR.rechargeMinutes*spent.length,label=`recharge of ${named}`;
  service.minutes=(service.minutes??0)+minutes;
  service.log.push({operation:"rechargeCapacitor",target:label,cost,minutes,success:true});
  const result=await applyFundsTransaction(actor,{delta:-cost,kind:"service-rechargeCapacitor",label,insufficient:`Recharging ${named} requires $${cost} from the vehicle's service funds.`},{"system.service":service,items:spent.map(item=>itemPatch(item,{"system.capacitor.spent":false}))});
  if(result?.cancelled||spent.some(item=>capacitorSpent(actor.items.get(item.id))))throw new Error(`${actor.name}: the recharge was not confirmed saved; check its capacitors and funds before trying again.`);
  return `${actor.name}: recharged ${named} for $${cost} in ${minutes} minutes.`;
}
