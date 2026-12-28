// SPDX-License-Identifier: GPL-3.0-only
// Tipping bed in play (issue #28; Compendium 1990 p. 61): cab and bed-side
// controls, turn-end raising/lowering and loose cargo dumping, and obstacle
// counter placement behind the truck via #593's dropped-obstacle helper.
import {TIPPER_CONTROLS,TIPPER_MAX,TIPPER_RAISE_TURNS,TIPPER_LOWER_TURNS,advanceTipperTurn,besideTipperBed,tipperCommand,tipperTurnsLeft} from "../rules/tipping-bed.mjs";
import {TRUCK_BEDS,isTruckCab} from "../rules/oversized.mjs";
import {insideCargo,cargoSpacesOf} from "../rules/cargo-racks.mjs";
import {conscious,controlsAvailable} from "../rules/personal-effects.mjs";
import {representedOnFoot,resting} from "../rules/pedestrians.mjs";
import {climbRecord,offGroundRefusal} from "../rules/climbing.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {choice} from "../rules/validation.mjs";
import {offGround} from "../rules/airborne.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {itemChange,sameFacts} from "./component-hits.mjs";
import {droppedObstacle,placeDroppedObstacle} from "./debris-production.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";

const replace=value=>new foundry.data.operators.ForcedReplacement(value);

function requireTipper(vehicle) {
  if(vehicle?.type!=="vehicle")throw new Error("Operate a tipping bed on a vehicle.");
  if(!isTruckCab(vehicle.system.design?.body)||vehicle.system.design?.bed!=="tipper")throw new Error("This vehicle has no tipping bed.");
}

function checkOutsideOperator(person,vehicle,token,side,state,user,{tokenPose,linkedFoot}) {
  if(!conscious(person.system))throw new Error("This character cannot act.");
  if(!controlsAvailable(person.system))throw new Error("This character cannot operate vehicle controls.");
  if(!representedOnFoot(person.system,state.participants.includes(person.uuid)))throw new Error("Use the cab controls from inside, or stand beside the tipping bed on foot.");
  if(person.system.boarding?.encounter)throw new Error("Finish the pending door or boarding action first.");
  if(person.system.personalOperation?.encounter)throw new Error("Finish the pending personal equipment action first.");
  const up=climbRecord(person.system.pedestrian,state);
  if(up)throw new Error(offGroundRefusal(up));
  if(resting(person.system.pedestrian??{})||person.system.pedestrian?.standingUntil>phaseStamp(state,activeRuleset(state)))throw new Error("Finish resting or standing before operating the tipping bed.");
  if(person.system.pedestrian?.prone)throw new Error("Stand up before operating the tipping bed controls.");
  if(vehicle.system.speed!==0||offGround(vehicle.system.turnState))throw new Error("The bed-side controls can only be used while the truck is stationary on the ground.");
  const foot=linkedFoot(person,token.parent);
  if(!foot)throw new Error("Place the on-foot counter beside the tipping bed first.");
  if(!foot.testUserPermission(user,"OWNER"))throw new Error("Use this character's owned pedestrian token.");
  const vLevel=token.toObject?.(true)?.level??token.level??null,fLevel=foot.toObject?.(true)?.level??foot.level??null;
  if(vLevel!==fLevel)throw new Error("Stand on the same level beside the tipping bed.");
  const p=tokenPose(foot),v=tokenPose(token);
  const sides=side?[side]:["left","right"];
  const found=sides.find(candidate=>besideTipperBed(p.pose,v.pose,candidate,v.length,v.width));
  if(!found)throw new Error(side?`Stand in an adjacent square beside the ${side} side of the tipping bed.`:"Stand in an adjacent square beside the left or right side of the tipping bed.");
  return found;
}

/**
 * Operates the tipping bed controls from inside the cab or from either side
 * of the bed. Spends the operator's firing action for the turn and saves the
 * bed's movement mode with read-back confirmation (restoring the firing action
 * if the vehicle update fails).
 */
export async function tipBed(actor,payload,state,user,deps) {
  if(!state.active)throw new Error("Start an encounter before operating the tipping bed.");
  if(payload.phase!==undefined&&payload.phase!==deps.phaseKey(state))throw new Error("Use the current encounter phase for tipping bed controls.");
  await deps.assertMovementComplete(state);
  let vehicle,person,control;
  if(actor?.type==="vehicle") {
    deps.owned(actor,user);
    deps.requireEncounter(actor,state);
    vehicle=actor;
    requireTipper(vehicle);
    control=choice(payload.control??"cab",TIPPER_CONTROLS,"tipping bed control");
    if(control==="cab") {
      person=deps.crewActor(vehicle,payload.person,"driver");
      if(!conscious(person.system)||!controlsAvailable(person.system))throw new Error("This crew member cannot act.");
      if(person.system.boarding?.encounter)throw new Error("This crew member is busy with a door or seat action.");
      if(person.system.personalOperation?.encounter)throw new Error("This crew member is busy with personal equipment.");
      if(deps.barredPassenger(vehicle.system,person.id))throw new Error("Passengers cannot use vehicle controls.");
    } else {
      person=payload.person?game.actors.get(payload.person):null;
      if(!person||person.type!=="driver"||!person.testUserPermission(user,"OWNER"))throw new Error("Choose an owned character on foot to use the bed-side controls.");
      const token=await deps.tokenFor(vehicle,payload.tokenUuid,user);
      control=checkOutsideOperator(person,vehicle,token,control,state,user,deps);
    }
  } else if(actor?.type==="driver") {
    if(!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to operate the tipping bed controls.");
    person=actor;
    const targetDoc=payload.targetUuid?await fromUuid(payload.targetUuid):null;
    const token=targetDoc?.documentName==="Token"?targetDoc:null;
    vehicle=token?token.actor:targetDoc;
    requireTipper(vehicle);
    deps.requireEncounter(vehicle,state);
    const counters=deps.encounterCounters(vehicle,state);
    const vehicleToken=token?counters.find(entry=>entry.uuid===token.uuid):counters.length===1?counters[0]:null;
    if(!vehicleToken)throw new Error("Place a single counter for the truck on the encounter scene (or name its token) to use the bed-side controls.");
    if(payload.control==="cab")throw new Error("Cab controls are used from inside the truck.");
    const requested=payload.control?choice(payload.control,["left","right"],"bed control side"):null;
    control=checkOutsideOperator(person,vehicle,vehicleToken,requested,state,user,deps);
  } else {
    throw new Error("Operate a tipping bed from the truck or a character beside it.");
  }
  const key=deps.turnKey(state);
  if(person.system.lastFired===key)throw new Error("This character has already used this turn's firing action.");
  const next=tipperCommand(vehicle.system.turnState?.tipper,payload.mode);
  const prior=person.system.lastFired??null;
  const fired=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
  if(!fired.saved)throw Object.assign(new Error(`The firing action was not recorded${fired.error?` (${deps.rejectionText(fired.error)})`:""}; the tipping bed controls were not changed.`),{publicMessage:"The firing action was not recorded; the tipping bed controls were not changed. The GM has the reason."});
  const saved=await confirmedWrite(()=>vehicle.update({"system.turnState.tipper":replace(next)}),()=>sameFacts(vehicle.system.turnState?.tipper??null,next));
  if(!saved.saved) {
    const back=await confirmedWrite(()=>person.update({"system.lastFired":prior}),()=>(person.system.lastFired??null)===prior);
    throw Object.assign(new Error(`${vehicle.name}: the tipping bed change was not saved${saved.error?` (${deps.rejectionText(saved.error)})`:""}; nothing changed${back.saved?" and the firing action is still available":", but the firing action may still show as used"}.`),{publicMessage:`${vehicle.name}: the tipping bed change was not saved; nothing changed. The GM has the reason.`});
  }
  const where=control==="cab"?"from the cab":`at the ${control} bed control`;
  const turns=tipperTurnsLeft(next);
  if(next.mode==="raising")return `${vehicle.name}: ${person.name} starts raising the tipping bed ${where} (firing action; ${turns} turn${turns===1?"":"s"} to full height, ${TIPPER_RAISE_TURNS} from flat).`;
  if(next.mode==="lowering")return `${vehicle.name}: ${person.name} starts lowering the tipping bed ${where} (firing action; ${turns} turn${turns===1?"":"s"} to flat, ${TIPPER_LOWER_TURNS} from full height).`;
  return `${vehicle.name}: ${person.name} stops the tipping bed ${where} (${Math.round(next.position*100/TIPPER_MAX)}% raised).`;
}

/**
 * Advances a truck's tipping bed inside the phase-5 end-of-turn vehicle update.
 * Returns report lines and the cargo items dropped this turn (so the caller
 * can place a road obstacle behind the truck once the vehicle update lands).
 */
export function tipperEndTurn(actor,state,update,{designFor=null}={}) {
  const design=actor.system.design;
  if(!isTruckCab(design?.body)||design?.bed!=="tipper"||actor.system.turnState?.tipper==null)return {reports:[],dropped:[]};
  const loose=actor.items.contents.filter(insideCargo);
  const rows=loose.map(item=>({id:item.id,spaces:cargoSpacesOf(item)}));
  const stats=designFor?designFor(actor):null;
  const bedCapacity=Math.max(0,(stats?.bedSpaces??TRUCK_BEDS.tipper[2])-(stats?.bedFixed??0));
  const step=advanceTipperTurn(actor.system.turnState.tipper,rows,{bedCapacity});
  if(!step.changed)return {reports:[],dropped:[]};
  update["system.turnState.tipper"]=step.next?replace(step.next):null;
  const dropped=step.fallen.length?loose.filter(item=>step.fallen.includes(item.id)):[];
  if(dropped.length)update.items=[...(update.items??[]),...dropped.map(item=>itemChange(item.id,{"system.dropped":true}))];
  const bedRemaining=Array.isArray(step.next?.bedIds)?loose.filter(item=>step.next.bedIds.includes(item.id)&&!step.fallen.includes(item.id)):loose.filter(item=>!step.fallen.includes(item.id));
  const parts=[];
  if(step.reachedTop)parts.push("tipping bed reaches full height");
  else if(step.reachedBottom)parts.push("tipping bed is fully lowered");
  else if(step.mode==="raising")parts.push(`tipping bed raising (${Math.round(step.position*100/TIPPER_MAX)}%)`);
  else if(step.mode==="lowering")parts.push(`tipping bed lowering (${Math.round(step.position*100/TIPPER_MAX)}%)`);
  if(step.startedSpill&&bedRemaining.length)parts.push("2 seconds elevated: loose load starts to spill out");
  if(dropped.length)parts.push(`dumped cargo: ${dropped.map(item=>item.name).join(", ")}${step.emptied?" (bed empty)":""}`);
  else if(step.emptied)parts.push("tipping bed is empty");
  else if(step.next?.spilling&&bedRemaining.length&&!step.startedSpill)parts.push("loose load still spilling out");
  return {reports:parts.length?[`${actor.name}: ${parts.join("; ")}.`]:[],dropped};
}

/**
 * Places a dropped-cargo obstacle Region behind the truck after phase-5 end-of-turn
 * confirms the dumped items are marked dropped (#593). Never throws.
 */
export async function placeTipperObstacle(actor,dropped,state,{counter,tokenPose,sceneById}) {
  if(!dropped.length)return [];
  if(!dropped.every(item=>actor.items.get(item.id)?.system.dropped===true)) {
    return [`${actor.name}: dumped cargo was not confirmed saved; the GM checks the load and places an obstacle behind the truck by hand if it is due.`];
  }
  if(offGround(actor.system.turnState)) {
    return [`${actor.name}: dumped cargo falls from the truck in flight with no road obstacle placed.`];
  }
  let token=null;
  try{token=counter(actor);}catch{}
  if(!token?.parent) {
    return [`${actor.name}: its counter could not be identified; GM: place an obstacle behind the truck for the dumped cargo.`];
  }
  try {
    const drop=droppedObstacle(actor,token,state,tokenPose,{item:`tipper:${state.turn}`,placement:"rear",label:"Dumped cargo"});
    await placeDroppedObstacle(sceneById(drop.sceneId),drop);
    return [`${actor.name}: dumped cargo obstacle placed behind the truck.`];
  } catch(error) {
    gmNotice(`${actor.name}: the dumped cargo obstacle could not be placed (${failureText(error)}).`);
    return [`${actor.name}: the dumped cargo obstacle could not be placed (the GM has the reason); place one behind the truck by hand.`];
  }
}
