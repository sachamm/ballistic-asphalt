// SPDX-License-Identifier: GPL-3.0-only
import {electronicsPower,electronicsDrain,drainPatch,reserveSaved} from "../rules/laser-reserve.mjs";
// The radar jammer in play (issue #27; Compendium 1990 p. 90). Switching it on or off is a firing action with no
// dice: the firing action is recorded with a read-back, then the jammer's record is one update of the vehicle, read
// back. If that update does not land, the firing action is given back.
import {handlingEquipmentFields,operationalItems,refreshHandlingEquipment} from "./equipment.mjs";
import {deviceRunning} from "../rules/vehicle-sensors.mjs";
import {BLOCKER_DRAIN,BLOCKER_KIND} from "../rules/radio-blocker.mjs";
import {blockedByOthers,blockerOn,radioBlocked} from "./radio-blocker.mjs";
import {failureText,gmNotice} from "./gm-notice.mjs";
import {beamPowerWorking} from "../rules/equipment.mjs";
import {JAMMER_KIND,deviceFitted,jammerTick,jammerRecordOn,jammerRefusal} from "../rules/guided-missiles.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {activeRuleset} from "./ruleset.mjs";

// A gas engine supplies the jammer through a laser battery (p. 83). `drain`: the power units of its next minute.
export const jammerPowered=(actor,{drain=1}={})=>!actor.system.destroyed&&electronicsPower(actor.system,actor.items.contents)>=drain&&beamPowerWorking(actor.items.contents);
export const jammerOn=(actor,state)=>Boolean(actor?.type==="vehicle"&&state?.id&&deviceRunning(actor.system,actor.items.contents,state.id,{record:"jammer",kind:JAMMER_KIND}));
// Whether a vehicle's own radar and radar sensors are out: its jammer is on, or a radio blocker reaches it.
export const radarDown=(actor,state)=>jammerOn(actor,state)||actor?.type==="vehicle"&&radioBlocked(actor,state);
// The two switched devices. `record` and `meter` are their fields in turnState; `drain` is power units a minute.
export const SWITCHED_DEVICES=Object.freeze({
  radarJammer:Object.freeze({kind:JAMMER_KIND,record:"jammer",meter:"jammerUse",drain:1,label:"radar jammer",running:jammerOn,
    note:"Radar aimed at this vehicle is blocked on a roll of 1 to 4 on one die; its own radar and radar-guided weapons do not work while it is on."}),
  radioBlocker:Object.freeze({kind:BLOCKER_KIND,record:"radioBlocker",meter:"radioBlockerUse",drain:BLOCKER_DRAIN,label:"radio blocker",running:blockerOn,
    note:"Within three miles no radio, homing beacon or radar works, its own included; within one mile radar-guided missiles and vehicles driven by radio go out of control."})
});

const sentence=text=>text[0].toUpperCase()+text.slice(1);
// Whether the vehicle's other device, or another vehicle's blocker, keeps its radar out as this one goes off.
const otherRunning=(actor,state,device)=>Object.values(SWITCHED_DEVICES).some(other=>other!==device&&other.running(actor,state))||blockedByOthers(actor,state);
// Change handling in the same update as the switch, including automatic shutoff.
function pilotFields(actor,jamming) {
  return actor.system.autopilot?.engaged?handlingEquipmentFields(actor,operationalItems(actor),{jamming}):null;
}

// A blocker reaches other vehicles' autopilots too: each car that drives itself has its handling refreshed when one is
// switched and at each phase end. One that is not saved is refreshed at the next.
export async function refreshPilots(state) {
  for(const uuid of state.participants??[]) {
    const car=foundry.utils.fromUuidSync(uuid);
    if(car?.type!=="vehicle"||car.system.autopilot?.engaged!==true||car.system.destroyed)continue;
    try{await refreshHandlingEquipment(car);}catch(error){gmNotice(car.name+": "+failureText(error)+".");}
  }
}

// Keep the meter apart from the switch so that switching off cannot erase
// partial minutes. The debit and phase stamp share a single vehicle write.
export async function settleJammer(actor,state,device=SWITCHED_DEVICES.radarJammer) {
  const local=actor.system.turnState,{record,meter,label}=device;
  if(!jammerRecordOn(local?.[record],state.id))return [];
  const active=device.running(actor,state),tick=active?jammerTick(local[meter],state,{ruleset:activeRuleset(state)}):null;
  if(active&&!tick)return [];
  const cost=(tick?.cost??0)*device.drain,remaining=electronicsPower(actor.system,actor.items.contents)-cost,stop=!active||remaining<device.drain;
  const plan=electronicsDrain(actor.system,actor.items.contents,cost),patch=drainPatch(plan);
  if(tick)patch["system.turnState."+meter]=tick.meter;
  if(stop)Object.assign(patch,{["system.turnState."+record]:null},pilotFields(actor,otherRunning(actor,state,device)));
  const result=await confirmedWrite(()=>actor.update(patch),()=>{
    const saved=actor.system.turnState?.[meter];
    return (!tick||(saved?.encounter===state.id&&saved.through===tick.meter.through&&saved.phases===tick.meter.phases))&&
      reserveSaved(actor.system,actor.items.contents,plan)&&(!stop||actor.system.turnState?.[record]==null);
  });
  if(!result.saved) {
    const expected=[tick&&("meter "+tick.meter.phases+" phases through phase stamp "+tick.meter.through),
      cost&&("power "+remaining),stop&&label+" off"].filter(Boolean);
    throw new Error(sentence(label)+" use was not confirmed saved. Check and correct by hand to "+expected.join(", ")+".");
  }
  const reports=[];
  if(cost)reports.push(actor.name+": "+label+" used "+(cost===1?"one power unit":cost+" power units")+" for a minute of operation.");
  if(stop)reports.push(actor.name+(deviceFitted(actor.items.contents,device.kind)
    ?": "+label+" shut down without a working supply.":": "+label+" shut down because the device is out of service."));
  return reports;
}

// `deps`: crewActor, barredPassenger, turnKey, rejectionText from the dispatcher.
export async function switchJammer(actor,payload,state,{crewActor,barredPassenger,turnKey,rejectionText},device=SWITCHED_DEVICES.radarJammer) {
  const {label}=device,path="system.turnState."+device.record;
  if(actor.type!=="vehicle")throw new Error(`Switch the ${label} from its vehicle.`);
  if(actor.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  if(typeof payload.on!=="boolean")throw new Error(`Choose whether to switch the ${label} on or off.`);
  const person=crewActor(actor,payload.person,"driver");
  if(!person)throw new Error(`Choose a crew member to switch the ${label}.`);
  if(barredPassenger(actor.system,person.id))throw new Error("Passengers cannot use vehicle controls.");
  if(person.system.lastFired===turnKey(state))throw new Error("This crew member has already used this turn's firing action.");
  const refusal=jammerRefusal({fitted:deviceFitted(actor.items.contents,device.kind),on:device.running(actor,state),wanted:payload.on,label});
  if(refusal)throw new Error(refusal);
  if(payload.on&&!jammerPowered(actor,device))throw new Error(`The ${label} needs power and a working supply. A combustion engine also needs a laser battery.`);
  const record=payload.on?{encounter:state.id,on:true}:null,key=turnKey(state),prior=person.system.lastFired??null;
  const fired=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
  if(!fired.saved)throw Object.assign(new Error(`The firing action was not recorded${fired.error?` (${rejectionText(fired.error)})`:""}; the ${label} was not switched.`),{publicMessage:`The firing action was not recorded; the ${label} was not switched. The GM has the reason.`});
  const same=()=>{const saved=actor.system.turnState?.[device.record]??null;return record===null?saved===null:saved?.encounter===record.encounter&&saved.on===true;};
  const switched=await confirmedWrite(()=>actor.update({[path]:record,...pilotFields(actor,payload.on||otherRunning(actor,state,device))}),same);
  if(!switched.saved) {
    const back=await confirmedWrite(()=>person.update({"system.lastFired":prior}),()=>(person.system.lastFired??null)===prior);
    throw Object.assign(new Error(`${actor.name}: switching the ${label} was not saved${switched.error?` (${rejectionText(switched.error)})`:""}; nothing changed${back.saved?" and the firing action is still available":", but the firing action may still show as used"}.`),{publicMessage:`${actor.name}: switching the ${label} was not saved; nothing changed. The GM has the reason.`});
  }
  if(device===SWITCHED_DEVICES.radioBlocker)await refreshPilots(state);
  return payload.on
    ?`${actor.name}: ${person.name} switches the ${label} on (firing action). ${device.note}`
    :`${actor.name}: ${person.name} switches the ${label} off (firing action).`;
}
