// SPDX-License-Identifier: GPL-3.0-only
import {conscious} from "../rules/personal-effects.mjs";
import {finishGrenadeSetting} from "./grenades.mjs";
import {finishPersonalStorage} from "./personal-storage.mjs";
import {finishGrenadeBox} from "./grenade-box.mjs";
import {GRENADE_BOX_KIND} from "../rules/grenade-box.mjs";
import {portableKitChange,fieldRadioItem} from "../rules/personal-gear.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {resting,representedOnFoot} from "../rules/pedestrians.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {savePerson,tryPerson,itemPatch} from "./person-update.mjs";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);
function kitChange(actor,itemId,mode) {
  const plan=portableKitChange(actor.items.contents,itemId,mode),capacity=personalCarryLimit(actor.system);
  if(personalLoad(plan.proposed,capacity)>capacity)throw new Error("Make room in the carried load before changing this kit's mode.");
  return plan;
}
export async function changePortableKit(actor,payload,state,user,{assertMovementComplete}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change carried equipment.");
  const {kit,ge,phases}=kitChange(actor,payload.itemId,payload.mode);
  if(!state.active){await savePerson(actor,{items:[itemPatch(kit,{"system.wearMode":payload.mode,"system.ge":ge})]},()=>kit.system.wearMode===payload.mode&&kit.system.ge===ge,`${kit.name}'s new position`);return `${actor.name}: ${kit.name} ${payload.mode}; two-second change recorded between encounters.`;}
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  const vehicles=foot?[]:game.actors.filter(other=>other.type==="vehicle"&&state.participants.includes(other.uuid)&&other.system.crew.some(member=>member.actorId===actor.id)&&(!actor.system.seatedVehicle||actor.system.seatedVehicle===other.uuid));
  if(foot?!state.participants.includes(actor.uuid):vehicles.length!==1)throw new Error("Include this pedestrian or occupied vehicle in the encounter.");
  if(!conscious(actor.system)||actor.system.personalOperation?.encounter||actor.system.boarding?.encounter||resting(actor.system.pedestrian??{})||actor.system.pedestrian?.standingUntil>phaseStamp(state))throw new Error("Finish the pending action, standing or rest before changing equipment.");
  if(actor.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This character has already used this turn's firing action.");
  await assertMovementComplete(state);
  const key=`${state.id}:${state.turn}`,at=phaseStamp(state)+phases;
  await savePerson(actor,{"system.personalOperation":replace({kind:"portableKit",owner:actor.uuid,encounter:state.id,item:kit.id,mode:payload.mode,previous:kit.system.wearMode,at}),"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{})},
    ()=>actor.system.personalOperation?.kind==="portableKit"&&actor.system.personalOperation.item===kit.id&&actor.system.personalOperation.at===at&&actor.system.lastFired===key,`the start of the change to ${kit.name}`);
  return `${actor.name}: changing ${kit.name} to ${payload.mode}; completes in ten phases, retaining its old bulk and protection until then.`;
}
export async function finishPersonalGear(actor,state,{reset=false,tokenPose,refreshVehicle}={}) {
  const operation=actor.system.personalOperation??{};if(operation.kind==="grenadeSetting")return finishGrenadeSetting(actor,state,{reset});if(operation.kind==="backpackStorage")return finishPersonalStorage(actor,state,{reset,tokenPose});if(operation.kind===GRENADE_BOX_KIND)return finishGrenadeBox(actor,state,{reset,refresh:refreshVehicle});// Obstacle operations run once a phase, from finishRecordedObstacleOperations.
  if(operation.kind==="obstacleCarry")return;if(operation.kind!=="portableKit")return;
  if(!reset&&operation.encounter===state.id&&operation.at>phaseStamp(state))return;
  let report,changed=null;
  try {
    if(reset||operation.encounter!==state.id)throw new Error("unfinished equipment change cleared for a new encounter");
    if(!conscious(actor.system))throw new Error("the character is incapacitated");
    const {kit,ge}=kitChange(actor,operation.item,operation.mode);if(kit.system.wearMode!==operation.previous)throw new Error(fieldRadioItem(kit)?"the radio's recorded position changed":"the kit's recorded position changed");
    changed={kit,ge};report=`${actor.name}: ${kit.name} now ${operation.mode}, ${ge} GE; condition unchanged.`;
  }catch(error){report=`${actor.name}: equipment change cancelled; ${error.message}.`;}
  // The kit's new position and the finished operation in one update of the character, read back (#35). Unsaved, the change is still
  // recorded and the next phase end tries it again.
  const unsaved=await tryPerson(actor,{"system.personalOperation":replace({}),...(changed?{items:[itemPatch(changed.kit,{"system.wearMode":operation.mode,"system.ge":changed.ge})]}:{})},()=>!actor.system.personalOperation?.kind&&(!changed||(changed.kit.system.wearMode===operation.mode&&changed.kit.system.ge===changed.ge)));
  return unsaved?`${actor.name}: the end of the equipment change ${unsaved}; it stays pending and is tried again at the next phase end.`:report;
}
