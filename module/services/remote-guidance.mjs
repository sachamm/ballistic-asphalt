// SPDX-License-Identifier: GPL-3.0-only
import {electronicsPower,electronicsDrain,drainPatch,reserveSaved} from "../rules/laser-reserve.mjs";
import {guidanceSet,GUIDANCE_SOURCE,guidanceTick} from "../rules/radio-control.mjs";
import {beamPowerWorking} from "../rules/equipment.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {controlBlocked} from "./radio-blocker.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {activeRuleset} from "./ruleset.mjs";

const endpoint=(car,kind)=>car?.type==="vehicle"&&car.system.initialized&&!car.system.destroyed&&
  electronicsPower(car.system,car.items.contents)>0&&beamPowerWorking(car.items.contents)&&guidanceSet(car.items.contents,kind);
const vacant=car=>!car.system.crew.length&&!car.system.sidecar?.passengerId&&!car.system.autopilot?.engaged;
const member=(car,id)=>car.system.crew.some(m=>m.actorId===id&&["driver","gunner"].includes(m.role));
export const linkedSender=car=>car?.system.guidance?.senderId?game.actors.get(car.system.guidance.senderId):null;

// Look up the real operator on every action. They remain seated in the
// sending vehicle and never appear among the receiver's occupants.
export function guidanceOperator(car,state) {
  const sender=linkedSender(car);
  if(!sender||sender.system.guidance?.senderId||sender===car||!vacant(car)||!endpoint(car,"guidanceReceiver")||!endpoint(sender,"guidanceSender"))return null;
  if(state.active&&(!state.participants.includes(sender.uuid)||!state.participants.includes(car.uuid)))return null;
  // A radio blocker within a mile of the driven vehicle takes it out of its operator's hands (Compendium 1990 p. 87).
  if(controlBlocked(car,state))return null;
  const id=car.system.guidance.operatorId;
  const person=member(sender,id)?game.actors.get(id):null;
  return person?.type==="driver"&&(!person.system.seatedVehicle||person.system.seatedVehicle===sender.uuid)?person:null;
}
export function authorizeGuidance(car,user) {
  const sender=linkedSender(car);
  if(!sender?.testUserPermission(user,"OWNER"))throw new Error("You must own the vehicle sending the commands.");
  assertSupportedRecord(sender);
  requireAllowedSource("Remote driving",GUIDANCE_SOURCE,worldPublications());
}
export async function pairGuidance(car,{senderId,operatorId},state,user,controlsUpdate) {
  if(state.active)throw new Error("Pair remote controls between encounters.");
  let guidance={senderId:"",operatorId:""},person=null;
  if(senderId) {
    requireAllowedSource("Remote driving",GUIDANCE_SOURCE,worldPublications());
    const sender=game.actors.get(senderId);
    if(!sender?.testUserPermission(user,"OWNER")||sender===car)throw new Error("Choose a different vehicle you own.");
    assertSupportedRecord(sender);
    if(sender.system.guidance?.senderId||game.actors.some(other=>other.system.guidance?.senderId===car.id))throw new Error("Disconnect the other remote link first.");
    if(!vacant(car))throw new Error("Remove the receiving vehicle's crew and disengage its autopilot first.");
    if(!endpoint(car,"guidanceReceiver")||!endpoint(sender,"guidanceSender"))throw new Error("Both built vehicles need working, powered remote equipment.");
    if(game.actors.some(other=>other!==car&&other.type==="vehicle"&&other.system.guidance?.senderId===sender.id))
      throw new Error("Disconnect the console from its other vehicle first.");
    person=game.actors.get(operatorId);
    if(person?.type!=="driver"||!member(sender,operatorId))throw new Error("Select the driver or a gunner in the sending vehicle.");
    assertSupportedRecord(person);
    guidance={senderId:sender.id,operatorId:person.id};
  } else if(!car.system.guidance?.senderId)throw new Error("There is no remote link to remove.");
  const patch={"system.guidance":guidance,...controlsUpdate(car,person)};
  const saved=await confirmedWrite(()=>car.update(patch),()=>car.system.guidance?.senderId===guidance.senderId&&
    car.system.guidance.operatorId===guidance.operatorId&&car.system.turnState.driverPenalty===patch["system.turnState.driverPenalty"]);
  if(!saved.saved)throw new Error("Remote driving configuration was not confirmed.");
  return person?car.name+" under remote control by "+person.name+".":car.name+" disconnected.";
}

// Each endpoint saves its own fractional use and phase receipt together.
// A retry after the other endpoint refused its write cannot debit this one twice.
export async function meterGuidance(car,state) {
  const sender=linkedSender(car);
  if(!sender||!guidanceOperator(car,state))return;
  const stamp=[state.id,state.turn,state.phase].join(":"),ruleset=activeRuleset(state);
  for(const [vehicle,rate] of [[sender,5],[car,2]]) {
    const meter=vehicle.system.guidanceMeter;
    if(meter?.phase===stamp)continue;
    const {units,remainder}=guidanceTick(meter?.remainder??0,rate,{ruleset});
    const plan=electronicsDrain(vehicle.system,vehicle.items.contents,units);
    const patch={"system.guidanceMeter":{phase:stamp,remainder},...drainPatch(plan)};
    const saved=await confirmedWrite(()=>vehicle.update(patch),()=>vehicle.system.guidanceMeter?.phase===stamp&&
      vehicle.system.guidanceMeter.remainder===remainder&&reserveSaved(vehicle.system,vehicle.items.contents,plan));
    if(!saved.saved)throw new Error(vehicle.name+" remote equipment meter was not confirmed.");
  }
}
