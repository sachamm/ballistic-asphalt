// SPDX-License-Identifier: GPL-3.0-only
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {portableFireSource,portableExtinguisherSuccess} from "../rules/portable-extinguishers.mjs";
import {gasEngineOf} from "../rules/gasoline.mjs";
import {burningTires} from "../rules/tire-fire.mjs";
import {representedOnFoot,resting} from "../rules/pedestrians.mjs";
import {meleeAdjacent} from "../rules/melee.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {chargeCampaign} from "./funds.mjs";
import {encounterSceneId} from "./encounter-scene.mjs";
import {wallBlocksSight,wallsAt} from "./scene-walls.mjs";
import {savePerson,tryPerson,itemPatch} from "./person-update.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {reasonedError} from "./gm-notice.mjs";
import {activeRuleset} from "./ruleset.mjs";
function extinguisherFor(actor,id) {
  const item=actor.items.get(id);
  if(item?.system.kind!=="personalExtinguisher"||!item.system.personal||item.system.durability.value<=0||(item.system.quantity??1)!==1)throw new Error("Choose an available carried portable extinguisher.");return item;
}
export async function refillPortableExtinguisher(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to refill equipment.");
  if(state.active)throw new Error("Refill portable extinguishers between encounters.");
  const item=extinguisherFor(actor,payload.itemId);if(item.system.charges.value>=20)throw new Error("This extinguisher is already full.");
  await chargeCampaign(actor,{cost:20,kind:"extinguisherRefill",name:item.name,insufficient:"An extinguisher refill costs $20."});
  // The $20 is already charged (its own keyed write), so a refill that is not saved says so (#35).
  const unsaved=await tryPerson(actor,{items:[itemPatch(item,{"system.charges":{value:20,max:20}})]},()=>item.system.charges.value===20);
  if(unsaved)throw Object.assign(new Error(`${actor.name}: $20 was charged, but the refill of ${item.name} ${unsaved}. Do not buy it again: the GM refills it or refunds the charge.`),{committed:true});
  return `${actor.name}: ${item.name} refilled to twenty uses for $20.`;
}
export async function usePortableExtinguisher(actor,payload,state,user,{tokenFor,tokenPose,assertMovementComplete,roll}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to use carried equipment.");
  if(!state.active||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const ped=actor.system.pedestrian??{},key=`${state.id}:${state.turn}`,ruleset=activeRuleset(state);
  if(!controlsAvailable(actor.system,{ruleset})||actor.system.boarding?.encounter||actor.system.personalOperation?.encounter||resting(ped)||ped.standingUntil>phaseStamp(state))throw new Error("This character is incapacitated or busy with another action.");
  if(actor.system.lastFired===key)throw new Error("This character has already used this turn's firing action.");
  const item=extinguisherFor(actor,payload.itemId);if(item.system.charges.value<=0)throw new Error("This portable extinguisher is empty.");
  const target=await fromUuid(payload.targetUuid),vehicle=target?.actor,foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  // A portable extinguisher is for a vehicle's own fire; it cannot put out a burning tire.
  if(vehicle?.type==="vehicle"&&!vehicle.system.burning&&burningTires(vehicle.system).length)throw new Error("Only this vehicle's tires are burning. A portable extinguisher cannot put out a tire; its own fire extinguisher or foam can.");
  if(target?.documentName!=="Token"||vehicle?.type!=="vehicle"||!vehicle.system.burning)throw new Error("Target a burning vehicle in this scene.");
  // The encounter's scene (#158): recorded at start, or the GM's viewed scene for an encounter saved without one.
  const onScene=encounterSceneId(state);if(onScene&&target.parent.id!==onScene)throw new Error("Target a burning vehicle on the encounter's scene.");
  if(foot) {
    if(!state.participants.includes(actor.uuid))throw new Error("Include this pedestrian in the encounter.");
    if(["sprint","crawl"].includes(ped.pace))throw new Error("Stop sprinting or crawling before using the extinguisher.");
    const source=await tokenFor(actor,payload.tokenUuid,user),first=tokenPose(source),second=tokenPose(target);
    if(source.parent.id!==target.parent.id||!meleeAdjacent(first.pose,second.pose,second))throw new Error("Stand in an adjacent occupied square to reach the burning vehicle.");
    if(wallBlocksSight(wallsAt(source),{x:first.pose.x*first.scale,y:first.pose.y*first.scale},{x:second.pose.x*first.scale,y:second.pose.y*first.scale}))throw new Error("A wall prevents reaching the fire.");
  } else if(!state.participants.includes(vehicle.uuid)||!vehicle.system.crew.some(member=>member.actorId===actor.id)||actor.system.seatedVehicle&&actor.system.seatedVehicle!==vehicle.uuid)throw new Error("Use the extinguisher inside the occupied vehicle or stand beside the target.");
  await assertMovementComplete(state);
  // A combustion-engined vehicle's fire is always the harder kind (Compendium 1990 p. 32; #28).
  const fireType=gasEngineOf(vehicle.items.contents)?(portableFireSource(payload.fireType),"gas-burner"):portableFireSource(payload.fireType),result=await roll("1d6"),success=portableExtinguisherSuccess(fireType,result.total);
  // The use and the turn's action are one update of the character, read back (#35): unsaved, nothing is used and the fire is untouched.
  const left=item.system.charges.value-1;
  await savePerson(actor,{"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{}),items:[itemPatch(item,{"system.charges.value":left})]},()=>item.system.charges.value===left&&actor.system.lastFired===key,`the use of ${item.name}`);
  // The fire is on the vehicle, a second document. If it is not saved as out, the roll stands and the GM is told to clear it.
  if(success) {
    const out=await confirmedWrite(()=>vehicle.update({"system.burning":false}),()=>vehicle.system.burning===false);
    if(!out.saved) {
      const text=reason=>`${actor.name}, ${item.name} → ${vehicle.name}: 1d6 ${result.total} put the fire out and the use is spent, but ${vehicle.name}'s record could not be saved (${reason}). Do not use it again for this: the GM marks the fire as out.`;
      throw Object.assign(out.error?reasonedError(out.error,text):new Error(text("the update was refused")),{committed:true});
    }
  }
  return `${actor.name}, ${item.name} → ${vehicle.name}: ${fireType==="standard"?"ordinary vehicle":"gas-burner"} fire, 1d6 ${result.total}, ${success?"extinguished":"still burning"}; ${item.system.charges.value} uses remain.`;
}
