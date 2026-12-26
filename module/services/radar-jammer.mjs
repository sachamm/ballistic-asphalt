// SPDX-License-Identifier: GPL-3.0-only
import {electronicsPower,electronicsDrain,drainPatch,reserveSaved} from "../rules/laser-reserve.mjs";
// The radar jammer in play (issue #27; Compendium 1990 p. 90). Switching it on or off is a firing action with no
// dice: the firing action is recorded with a read-back, then the jammer's record is one update of the vehicle, read
// back. If that update does not land, the firing action is given back.
import {handlingEquipmentFields,operationalItems} from "./equipment.mjs";
import {ownRadarJammed} from "../rules/vehicle-sensors.mjs";
import {beamPowerWorking} from "../rules/equipment.mjs";
import {jammerTick,jammerFitted,jammerRecordOn,jammerRefusal} from "../rules/guided-missiles.mjs";
import {confirmedWrite} from "./evening-out.mjs";

// A gas engine supplies the jammer through a laser battery (p. 83).
export const jammerPowered=actor=>!actor.system.destroyed&&electronicsPower(actor.system,actor.items.contents)>=1&&beamPowerWorking(actor.items.contents);
export const jammerOn=(actor,state)=>Boolean(actor?.type==="vehicle"&&state?.id&&ownRadarJammed(actor.system,actor.items.contents,state.id));

// Change handling in the same update as the switch, including automatic shutoff.
function pilotFields(actor,jamming) {
  return actor.system.autopilot?.engaged?handlingEquipmentFields(actor,operationalItems(actor),{jamming}):null;
}

// Keep the meter apart from the switch so that switching off cannot erase
// partial minutes. The debit and phase stamp share a single vehicle write.
export async function settleJammer(actor,state) {
  const local=actor.system.turnState;
  if(!jammerRecordOn(local?.jammer,state.id))return [];
  const active=jammerOn(actor,state),tick=active?jammerTick(local.jammerUse,state):null;
  if(active&&!tick)return [];
  const cost=tick?.cost??0,remaining=electronicsPower(actor.system,actor.items.contents)-cost,stop=!active||remaining<1;
  const plan=electronicsDrain(actor.system,actor.items.contents,cost),patch=drainPatch(plan);
  if(tick)patch["system.turnState.jammerUse"]=tick.meter;
  if(stop)Object.assign(patch,{"system.turnState.jammer":null},pilotFields(actor,false));
  const result=await confirmedWrite(()=>actor.update(patch),()=>{
    const saved=actor.system.turnState?.jammerUse;
    return (!tick||(saved?.encounter===state.id&&saved.through===tick.meter.through&&saved.phases===tick.meter.phases))&&
      reserveSaved(actor.system,actor.items.contents,plan)&&(!stop||actor.system.turnState?.jammer==null);
  });
  if(!result.saved) {
    const expected=[tick&&("meter "+tick.meter.phases+" phases through phase stamp "+tick.meter.through),
      cost&&("power "+remaining),stop&&"jammer off"].filter(Boolean);
    throw new Error("Radar jammer use was not confirmed saved. Check and correct by hand to "+expected.join(", ")+".");
  }
  const reports=[];
  if(cost)reports.push(actor.name+": radar jammer used one power unit for a minute of operation.");
  if(stop)reports.push(actor.name+(jammerFitted(actor.items.contents)
    ?": radar jammer shut down without a working supply.":": radar jammer shut down because the device is out of service."));
  return reports;
}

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
  if(payload.on&&!jammerPowered(actor))throw new Error("The radar jammer needs power and a working supply. A combustion engine also needs a laser battery.");
  const record=payload.on?{encounter:state.id,on:true}:null,key=turnKey(state),prior=person.system.lastFired??null;
  const fired=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
  if(!fired.saved)throw Object.assign(new Error(`The firing action was not recorded${fired.error?` (${rejectionText(fired.error)})`:""}; the radar jammer was not switched.`),{publicMessage:"The firing action was not recorded; the radar jammer was not switched. The GM has the reason."});
  const same=()=>{const saved=actor.system.turnState?.jammer??null;return record===null?saved===null:saved?.encounter===record.encounter&&saved.on===true;};
  const switched=await confirmedWrite(()=>actor.update({"system.turnState.jammer":record,...pilotFields(actor,payload.on)}),same);
  if(!switched.saved) {
    const back=await confirmedWrite(()=>person.update({"system.lastFired":prior}),()=>(person.system.lastFired??null)===prior);
    throw Object.assign(new Error(`${actor.name}: switching the radar jammer was not saved${switched.error?` (${rejectionText(switched.error)})`:""}; nothing changed${back.saved?" and the firing action is still available":", but the firing action may still show as used"}.`),{publicMessage:`${actor.name}: switching the radar jammer was not saved; nothing changed. The GM has the reason.`});
  }
  return payload.on
    ?`${actor.name}: ${person.name} switches the radar jammer on (firing action). Radar aimed at this vehicle is blocked on a roll of 1 to 4 on one die; its own radar and radar-guided weapons do not work while it is on.`
    :`${actor.name}: ${person.name} switches the radar jammer off (firing action).`;
}
