// SPDX-License-Identifier: GPL-3.0-only
import {conscious} from "../rules/personal-effects.mjs";
import {beforeOperation,holdOperation} from "./personal-operations.mjs";
import {finishGrenadeSetting} from "./grenades.mjs";
import {finishPersonalStorage} from "./personal-storage.mjs";
import {finishGrenadeBox} from "./grenade-box.mjs";
import {GRENADE_BOX_KIND} from "../rules/grenade-box.mjs";
import {finishAmmoBoxMagazine} from "./ammo-box.mjs";
import {AMMO_BOX_MAGAZINE_KIND} from "../rules/ammo-box.mjs";
import {portableKitChange,fieldRadioItem} from "../rules/personal-gear.mjs";
import {SWIM_FINS_KIND,swimFinsChange} from "../rules/swim-fins.mjs";
import {GYRO_RELOAD_KIND} from "../rules/gyrosluggers.mjs";
import {finishGyroReload} from "./gyrosluggers.mjs";
import {PEDESTRIAN_DISCHARGER_SETUP_OP} from "../rules/pedestrian-dischargers.mjs";
import {finishPedestrianDischargerSetup} from "./pedestrian-dischargers.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {resting,representedOnFoot} from "../rules/pedestrians.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {savePerson,tryPerson,itemPatch} from "./person-update.mjs";
import {activeRuleset,worldRuleset} from "./ruleset.mjs";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);
function kitChange(actor,itemId,mode,ruleset=worldRuleset()) {
  const plan=portableKitChange(actor.items.contents,itemId,mode,{ruleset});
  assertCarriedLoadLegal(actor,plan.proposed,{mode:"addition",geError:"Make room in the carried load before changing this kit's mode."});
  return plan;
}
function finsChange(actor,itemId,mode,ruleset=worldRuleset()) {
  const plan=swimFinsChange(actor.items.contents,itemId,mode,{ruleset});
  assertCarriedLoadLegal(actor,plan.proposed,{mode:"addition",geError:"Make room in the carried load before removing swim fins."});
  return plan;
}
export async function changeSwimFins(actor,payload,state,user,{assertMovementComplete}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change swim fins.");
  const ruleset=activeRuleset(state),perTurn=phasesPerTurn(ruleset);
  const {fins,ge,phases}=finsChange(actor,payload.itemId,payload.mode,ruleset);
  if(!state.active){await savePerson(actor,{items:[itemPatch(fins,{"system.wearMode":payload.mode,"system.ge":ge})]},()=>fins.system.wearMode===payload.mode&&fins.system.ge===ge,`${fins.name}'s new position`);return `${actor.name}: ${fins.name} ${payload.mode}; ${phases/perTurn}-second change recorded between encounters.`;}
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  const vehicles=foot?[]:game.actors.filter(other=>other.type==="vehicle"&&state.participants.includes(other.uuid)&&other.system.crew.some(member=>member.actorId===actor.id)&&(!actor.system.seatedVehicle||actor.system.seatedVehicle===other.uuid));
  if(foot?!state.participants.includes(actor.uuid):vehicles.length!==1)throw new Error("Include this pedestrian or occupied vehicle in the encounter.");
  if(!conscious(actor.system)||actor.system.personalOperation?.encounter||actor.system.boarding?.encounter||resting(actor.system.pedestrian??{})||actor.system.pedestrian?.standingUntil>phaseStamp(state))throw new Error("Finish the pending action, standing or rest before changing equipment.");
  if(actor.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This character has already used this turn's firing action.");
  await assertMovementComplete(state);
  const key=`${state.id}:${state.turn}`,at=phaseStamp(state)+phases,before=beforeOperation([actor]);
  const operation={kind:SWIM_FINS_KIND,owner:actor.uuid,encounter:state.id,item:fins.id,mode:payload.mode,previous:fins.system.wearMode??"carried",at};
  await savePerson(actor,{"system.personalOperation":replace(operation),"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{})},
    ()=>actor.system.personalOperation?.kind===SWIM_FINS_KIND&&actor.system.personalOperation.item===fins.id&&actor.system.personalOperation.at===at&&actor.system.lastFired===key,`the start of the change to ${fins.name}`);
  await holdOperation(before,operation,state);
  return `${actor.name}: ${payload.mode==="worn"?"putting on":"removing"} ${fins.name}; completes in ${phases} phases.`;
}
export async function changePortableKit(actor,payload,state,user,{assertMovementComplete}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change carried equipment.");
  const ruleset=activeRuleset(state);
  const {kit,ge,phases}=kitChange(actor,payload.itemId,payload.mode,ruleset);
  if(!state.active){await savePerson(actor,{items:[itemPatch(kit,{"system.wearMode":payload.mode,"system.ge":ge})]},()=>kit.system.wearMode===payload.mode&&kit.system.ge===ge,`${kit.name}'s new position`);return `${actor.name}: ${kit.name} ${payload.mode}; two-second change recorded between encounters.`;}
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  const vehicles=foot?[]:game.actors.filter(other=>other.type==="vehicle"&&state.participants.includes(other.uuid)&&other.system.crew.some(member=>member.actorId===actor.id)&&(!actor.system.seatedVehicle||actor.system.seatedVehicle===other.uuid));
  if(foot?!state.participants.includes(actor.uuid):vehicles.length!==1)throw new Error("Include this pedestrian or occupied vehicle in the encounter.");
  if(!conscious(actor.system)||actor.system.personalOperation?.encounter||actor.system.boarding?.encounter||resting(actor.system.pedestrian??{})||actor.system.pedestrian?.standingUntil>phaseStamp(state))throw new Error("Finish the pending action, standing or rest before changing equipment.");
  if(actor.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This character has already used this turn's firing action.");
  await assertMovementComplete(state);
  const key=`${state.id}:${state.turn}`,at=phaseStamp(state)+phases,before=beforeOperation([actor]);
  const operation={kind:"portableKit",owner:actor.uuid,encounter:state.id,item:kit.id,mode:payload.mode,previous:kit.system.wearMode,at};
  await savePerson(actor,{"system.personalOperation":replace(operation),"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{})},
    ()=>actor.system.personalOperation?.kind==="portableKit"&&actor.system.personalOperation.item===kit.id&&actor.system.personalOperation.at===at&&actor.system.lastFired===key,`the start of the change to ${kit.name}`);
  await holdOperation(before,operation,state);
  return `${actor.name}: changing ${kit.name} to ${payload.mode}; completes in ${phases===10?"ten":phases} phases, retaining its old bulk and protection until then.`;
}
// Finishes the due action the GM's record gives (personal-operations.mjs), whatever the character's own copy says: its
// report, or {pending} when nothing was saved and the next phase end tries it again.
export async function finishPersonalGear(actor,operation,state,{tokenPose,refreshVehicle}={}) {
  if(operation.kind==="grenadeSetting")return finishGrenadeSetting(actor,operation,state);
  if(operation.kind==="backpackStorage")return finishPersonalStorage(actor,operation,state,{tokenPose});
  if(operation.kind===GRENADE_BOX_KIND)return finishGrenadeBox(actor,operation,state,{refresh:refreshVehicle});
  if(operation.kind===AMMO_BOX_MAGAZINE_KIND)return finishAmmoBoxMagazine(actor,operation,state,{refresh:refreshVehicle});
  if(operation.kind===GYRO_RELOAD_KIND)return finishGyroReload(actor,operation);
  if(operation.kind===PEDESTRIAN_DISCHARGER_SETUP_OP)return finishPedestrianDischargerSetup(actor,operation,state,{tokenPose});
  if(operation.kind===SWIM_FINS_KIND) {
    let report,changed=null;
    try {
      if(!conscious(actor.system))throw new Error("the character is incapacitated");
      const {fins,ge}=finsChange(actor,operation.item,operation.mode);
      if((fins.system.wearMode??"carried")!==operation.previous)throw new Error("the swim fins' recorded position changed");
      changed={item:fins,ge};report=`${actor.name}: ${fins.name} now ${operation.mode}, ${ge} GE.`;
    }catch(error){report=`${actor.name}: swim fins change cancelled; ${error.message}.`;}
    const unsaved=await tryPerson(actor,{"system.personalOperation":replace({}),...(changed?{items:[itemPatch(changed.item,{"system.wearMode":operation.mode,"system.ge":changed.ge})]}:{})},()=>!actor.system.personalOperation?.encounter&&(!changed||(changed.item.system.wearMode===operation.mode&&changed.item.system.ge===changed.ge)));
    return unsaved?{pending:`${actor.name}: the end of the swim fins change ${unsaved}; it stays pending and is tried again at the next phase end.`}:report;
  }
  let report,changed=null;
  try {
    if(operation.kind!=="portableKit")throw new Error("it is not a known action");
    if(!conscious(actor.system))throw new Error("the character is incapacitated");
    const {kit,ge}=kitChange(actor,operation.item,operation.mode);if(kit.system.wearMode!==operation.previous)throw new Error(fieldRadioItem(kit)?"the radio's recorded position changed":"the kit's recorded position changed");
    changed={kit,ge};report=`${actor.name}: ${kit.name} now ${operation.mode}, ${ge} GE; condition unchanged.`;
  }catch(error){report=`${actor.name}: equipment change cancelled; ${error.message}.`;}
  // The kit's new position and the finished operation in one update of the character, read back (#35). Unsaved, the change is still
  // recorded and the next phase end tries it again.
  const unsaved=await tryPerson(actor,{"system.personalOperation":replace({}),...(changed?{items:[itemPatch(changed.kit,{"system.wearMode":operation.mode,"system.ge":changed.ge})]}:{})},()=>!actor.system.personalOperation?.encounter&&(!changed||(changed.kit.system.wearMode===operation.mode&&changed.kit.system.ge===changed.ge)));
  return unsaved?{pending:`${actor.name}: the end of the equipment change ${unsaved}; it stays pending and is tried again at the next phase end.`}:report;
}
