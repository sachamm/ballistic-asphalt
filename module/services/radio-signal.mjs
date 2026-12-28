// SPDX-License-Identifier: GPL-3.0-only
import {carriedRadio,operatorCounter,radioAttempts,radioRoll,RADIO_SOURCE} from "../rules/radio-control.mjs";
import {GRENADE_RADIO_TRIGGER_SOURCE} from "../rules/grenades.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {liveBomb} from "../rules/ramming-bomb.mjs";
import {firingPoint} from "../rules/line-of-fire.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {personalEquipmentContext} from "./personal-storage.mjs";
import {attachedSurfacePoint,detonateCharge} from "./personal-explosives.mjs";
import {savePerson} from "./person-update.mjs";
import {RADIO_BLOCKED,blockedAt} from "./radio-blocker.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {lowestPoint} from "./climb-height.mjs";
import {FEET_PER_INCH} from "../rules/jumping.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {activeRuleset} from "./ruleset.mjs";

export async function radioSignal(person,payload,state,user,deps) {
  requireAllowedSource("Detonator transmitter",RADIO_SOURCE,worldPublications());
  if(!state.active)throw new Error("Use the transmitter during an encounter.");
  await personalEquipmentContext(person,payload,state,user,deps,true,true);
  const host=operatorCounter(person,state,game.actors);
  if(!host)throw new Error("Choose a single operator counter.");
  const source=await deps.tokenFor(host,host===person?payload.tokenUuid:null,user),scene=source.parent;
  const {pose}=deps.tokenPose(source);
  const turn=fireTurnKey(state),ruleset=activeRuleset(state);
  const ready=()=>{
    if(!controlsAvailable(person.system,{ruleset})||person.system.lastFired===turn)throw new Error("The operator needs a firing action.");
    if(!carriedRadio(person.items.contents,"radioSender"))throw new Error("Carry a working detonator transmitter.");
  };
  ready();
  async function signal(key,point,feet=0) {
    if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y))throw new Error("Check the receiver position first.");
    if(blockedAt(state,scene,point))throw new Error(RADIO_BLOCKED);
    const attempts=radioAttempts(state,key);
    const distance=Math.hypot(point.x-pose.x,point.y-pose.y,(feet-lowestPoint(source))/FEET_PER_INCH);
    const {total}=await deps.roll("2d6");
    const {needed,hit}=radioRoll(distance,total);
    ready();
    if(!deps.holds(state)||operatorCounter(person,state,game.actors)!==host||foundry.utils.fromUuidSync(source.uuid)!==source)throw new Error("The phase changed during transmission.");
    const report=person.name+": radio roll "+total+" against "+needed+" at "+distance.toFixed(2)+" inches. ";
    if(!hit) {
      const before=person.system.lastFired??"";
      await savePerson(person,{"system.lastFired":turn},()=>person.system.lastFired===turn,"sending a radio signal");
      state.radioAttempts=attempts;
      try {await deps.saveEncounter(state);}
      catch(error) {
        const back=await confirmedWrite(()=>person.update({"system.lastFired":before}),()=>person.system.lastFired===before);
        if(!back.saved)throw Object.assign(new Error("Check the operator's action and receiver before retrying."),{committed:true});
        throw error;
      }
    }
    return {hit,report:hit?report:report+"Miss. Retry from turn "+(state.turn+2)+"."};
  }
  if(payload.chargeId) {
    const charge=state.explosives?.find(c=>c.id===payload.chargeId&&c.trigger==="radio"&&c.actor===person.uuid&&c.scene===scene.id);
    if(!charge)throw new Error("Select one of your radio charges on this scene.");
    const target=charge.targetVehicleUuid&&scene.tokens.contents.find(t=>t.actor?.uuid===charge.targetVehicleUuid);
    const point=target?attachedSurfacePoint(target,charge.side,deps.tokenPose).point:charge.position;
    const {hit,report}=await signal(charge.id,point,target?lowestPoint(target):charge.elevation??0);
    if(!hit)return report;
    await savePerson(person,{"system.lastFired":turn},()=>person.system.lastFired===turn,"triggering a radio charge");
    try {
      const result=await detonateCharge(charge,scene,state,deps);
      state.explosives=state.explosives.filter(entry=>entry.id!==charge.id);
      state.explosiveHistory=[...(state.explosiveHistory??[]),{...charge,completedAt:phaseStamp(state)}].slice(-50);
      await deps.saveEncounter(state);
      return report+result;
    } catch(error) {
      throw Object.assign(new Error("Radio charge triggered. Check its result with the GM before continuing.",{cause:error}),{committed:true});
    }
  }
  if(payload.grenadeId) {
    requireAllowedSource("Radio trigger for grenade",GRENADE_RADIO_TRIGGER_SOURCE,worldPublications());
    const grenade=(state.grenades??[]).find(g=>g.id===payload.grenadeId&&g.fuse==="radio"&&(g.radioOwner??g.actor)===person.uuid&&g.scene===scene.id);
    if(!grenade)throw new Error("Select one of your radio-triggered grenades on this scene.");
    if(grenade.status!=="landed")throw new Error("Wait for the radio-triggered grenade to land before triggering it.");
    const carrier=grenade.insideVehicle&&scene.tokens.contents.find(t=>t.actor?.uuid===grenade.insideVehicle);
    const point=carrier?deps.tokenPose(carrier).pose:grenade.position;
    const feet=carrier?lowestPoint(carrier):grenade.elevation??0;
    const {hit,report}=await signal(grenade.id,point,feet);
    if(!hit)return report;
    await savePerson(person,{"system.lastFired":turn},()=>person.system.lastFired===turn,"triggering a radio grenade");
    try {
      const result=await deps.grenade(grenade,scene,state);
      await deps.saveEncounter(state);
      return report+result;
    } catch(error) {
      throw Object.assign(new Error("Radio grenade triggered. Check its result with the GM before continuing.",{cause:error}),{committed:true});
    }
  }
  // The owner chooses the tuned field or installed unit explicitly. Never
  // trust a drawing or an item id alone as permission to fire it.
  // Synthetic actors share an id with their world record. A selected
  // counter must resolve on this scene, even for a remote mine layer.
  const receiver=payload.vehicleToken?scene.tokens.contents.find(t=>t.uuid===payload.vehicleToken):null;
  const vehicle=payload.vehicleToken?receiver?.actor:game.actors.get(payload.vehicleId);
  if(payload.vehicleToken&&(!receiver||vehicle?.id!==payload.vehicleId||!receiver.testUserPermission(user,"OWNER")))
    throw new Error("Choose the owned receiver counter on this scene.");
  if(vehicle?.type!=="vehicle"||!vehicle.testUserPermission(user,"OWNER"))throw new Error("Choose an owned vehicle.");
  assertSupportedRecord(vehicle);
  if(payload.fieldId)return deps.mines(vehicle,payload,state,user,{person,source,signal});
  deps.requireEncounter(vehicle,state);
  const target=await deps.tokenFor(vehicle,payload.vehicleToken,user);
  if(target.parent!==scene)throw new Error("Use a receiver on this scene.");
  const unit=vehicle.items.get(payload.itemId);
  if(!liveBomb(unit)||unit.system.kind!=="radioBomb")throw new Error("Select an unused radio-equipped ramming bomb.");
  const {hit,report}=await signal(unit.uuid,firingPoint(deps.tokenPose(target),"front"),lowestPoint(target));
  if(!hit)return report;
  const lines=await deps.bomb(vehicle,target,[unit.id],"front",state,person,deps);
  return report+lines.join(" ");
}
