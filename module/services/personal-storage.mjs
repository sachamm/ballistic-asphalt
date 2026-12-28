// SPDX-License-Identifier: GPL-3.0-only
import {conscious} from "../rules/personal-effects.mjs";
import {backpackItem,storageMove} from "../rules/personal-storage.mjs";
import {validateBackpackAddition} from "../rules/weight-encumbrance.mjs";
import {assertCarriedLoadLegal,characterUsesWeightEncumbrance} from "./weight-encumbrance.mjs";
import {choice} from "../rules/validation.mjs";
import {representedOnFoot} from "../rules/pedestrians.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {savePerson,tryPerson,itemPatch} from "./person-update.mjs";
import {beforeOperation,holdOperation} from "./personal-operations.mjs";
import {gearContextRefusal,backpackPositionRefusal,backpackLoadRefusal,vestPositionRefusal} from "../rules/gear-readiness.mjs";
import {wallBlocksSight,wallsAt} from "./scene-walls.mjs";
import {LAY_DOWN_REFUSAL,partWayUp} from "../rules/climbing.mjs";
import {climbPose,requireSameHeight} from "./climb-height.mjs";
import {countersOn,sceneById} from "./encounter-scene.mjs";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);
function fits(actor,items) {
  assertCarriedLoadLegal(actor,items,{mode:"addition",geError:"Make room in the carried load before moving this equipment."});
}
export function planPersonalStorage(actor,itemId,packId) {
  const weightMode=characterUsesWeightEncumbrance(actor.system);
  const parts=storageMove(actor.items.contents??[...actor.items],itemId,packId,{weightMode});
  if(weightMode&&parts.pack&&backpackItem(parts.pack))validateBackpackAddition(parts);
  return parts;
}
export async function personalEquipmentContext(actor,payload,state,user,{tokenFor,tokenPose,assertMovementComplete},checkAction=true,allowSeated=false) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change backpack equipment.");
  if(!state.active) {
    const token=actor.getActiveTokens(false,true).find(token=>token.parent.id===canvas.scene?.id);
    if(!token)return {};
    const shape=tokenPose(token);return {scene:token.parent.id,level:wallsAt(token).level,x:shape.pose.x,y:shape.pose.y,scale:shape.scale};
  }
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const participant=state.participants.includes(actor.uuid),foot=representedOnFoot(actor.system,participant);
  const refusal=gearContextRefusal(actor,state,game.actors,{checkAction,allowSeated});
  if(refusal)throw new Error(refusal);
  if(!foot&&allowSeated){if(checkAction)await assertMovementComplete(state);return {};}
  if(checkAction)await assertMovementComplete(state);
  const token=await tokenFor(actor,payload.tokenUuid,user),shape=tokenPose(token);
  return {scene:token.parent.id,level:wallsAt(token).level,x:shape.pose.x,y:shape.pose.y,scale:shape.scale,...climbPose(token)};
}
function reach(pack,pose) {
  const where=pack.system.storagePose;
  if(!pose.scene)return;
  if(!where?.scene||where.scene!==pose.scene||Math.max(Math.abs(where.x-pose.x),Math.abs(where.y-pose.y))>0.25+1e-8)throw new Error("Stand beside the laid-down backpack in its recorded scene.");
  requireSameHeight(where,pose,"backpack");
  if(wallBlocksSight({scene:pose.scene,level:pose.level},{x:pose.x*pose.scale,y:pose.y*pose.scale},{x:where.x*pose.scale,y:where.y*pose.scale}))throw new Error("A wall blocks access to the backpack.");
}
export async function changeBackpack(actor,payload,state,user,deps) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps),pack=actor.items.get(payload.itemId),mode=choice(payload.mode,["carried","worn","laidDown"],"backpack position");
  const refusal=backpackPositionRefusal(pack,mode);if(refusal)throw new Error(refusal);
  if(mode==="laidDown"&&partWayUp(actor.system.pedestrian,state))throw new Error(LAY_DOWN_REFUSAL);
  if(pack.system.wearMode==="laidDown")reach(pack,pose);
  const weightMode=characterUsesWeightEncumbrance(actor.system);
  const load=backpackLoadRefusal(actor.system,actor.items.contents,pack,mode,{skipLoad:weightMode});if(load)throw new Error(load);
  if(weightMode&&mode!=="laidDown") {
    const proposed=actor.items.contents.map(entry=>entry.id===pack.id?{id:entry.id,type:entry.type,system:{...entry.system,wearMode:mode}}:entry);
    fits(actor,proposed);
  }
  const key=`${state.id}:${state.turn}`,ge=mode==="carried"?5:0;
  await savePerson(actor,{...(state.active?{"system.lastFired":key,"system.pedestrian.pace":"stationary"}:{}),items:[itemPatch(pack,{"system.wearMode":mode,"system.ge":ge,"system.storagePose":replace(mode==="laidDown"?pose:{})})]},
    ()=>pack.system.wearMode===mode&&pack.system.ge===ge&&(!state.active||actor.system.lastFired===key),`${pack.name}'s new position`);
  return `${actor.name}: ${pack.name} now ${mode}; contents and ammunition unchanged${state.active?"; firing action used":""}.`;
}
export async function changeVest(actor,payload,state,user,deps) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps,true,true),vest=actor.items.get(payload.itemId),mode=choice(payload.mode,["carried","worn"],"vest position");
  const weightMode=characterUsesWeightEncumbrance(actor.system);
  const refusal=vestPositionRefusal(actor.system,actor.items.contents,vest,mode,{skipLoad:weightMode});if(refusal)throw new Error(refusal);
  if(weightMode) {
    const proposed=actor.items.contents.map(entry=>entry.id===vest.id?{id:entry.id,type:entry.type,system:{...entry.system,wearMode:mode}}:entry);
    fits(actor,proposed);
  }
  const key=`${state.id}:${state.turn}`,ge=mode==="worn"?3:6;
  await savePerson(actor,{...(state.active?{"system.lastFired":key,...(pose.scene?{"system.pedestrian.pace":"stationary"}:{})}:{}),items:[itemPatch(vest,{"system.wearMode":mode,"system.ge":ge})]},
    ()=>vest.system.wearMode===mode&&vest.system.ge===ge&&(!state.active||actor.system.lastFired===key),`${vest.name}'s new position`);
  return `${actor.name}: ${vest.name} now ${mode}; contents unchanged${state.active?"; firing action used":""}.`;
}
export async function movePersonalStorage(actor,payload,state,user,deps) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change stored equipment.");
  const parts=planPersonalStorage(actor,payload.itemId,payload.packId),packs=[parts.old,parts.pack].filter(item=>item&&backpackItem(item)),timed=packs.length>0;
  const pose=await personalEquipmentContext(actor,payload,state,user,deps,timed,!timed);
  for(const pack of packs)reach(pack,pose);
  fits(actor,parts.proposed);
  const target=parts.pack?.id??"",store=()=>savePerson(actor,{items:[itemPatch(parts.item,{"system.storedIn":target})]},()=>(parts.item.system.storedIn??"")===target,`${parts.item.name}'s storage position`);
  if(!timed){await store();return `${actor.name}: ${parts.item.name} ${parts.pack?`stored in ${parts.pack.name}`:parts.old?.system.kind==="diverSled"?"retrieved from the sled":"retrieved from the vest"}; no firing action used.`;}
  const time=await deps.roll("1d6"),seconds=time.total;
  if(!state.active) {
    await store();
    return `${actor.name}: ${parts.item.name} ${parts.pack?`stored in ${parts.pack.name}`:"retrieved"}; access die ${seconds}, ${seconds} seconds recorded between encounters.`;
  }
  const ruleset=activeRuleset(state),perTurn=phasesPerTurn(ruleset);
  const key=`${state.id}:${state.turn}`,at=phaseStamp(state)+seconds*perTurn,before=beforeOperation([actor]);
  const operation={kind:"backpackStorage",owner:actor.uuid,encounter:state.id,item:parts.item.id,pack:target,previous:parts.item.system.storedIn??"",pose,at};
  await savePerson(actor,{"system.personalOperation":replace(operation),"system.lastFired":key,"system.pedestrian.pace":"stationary"},
    ()=>actor.system.personalOperation?.kind==="backpackStorage"&&actor.system.personalOperation.item===parts.item.id&&actor.system.personalOperation.at===at&&actor.system.lastFired===key,"the start of the backpack access");
  await holdOperation(before,operation,state);
  return `${actor.name}: backpack access die ${seconds}; completes in ${seconds*perTurn} phases, retaining the old storage position until then.`;
}
export async function finishPersonalStorage(actor,operation,state,{tokenPose}={}) {
  let report,moved=null;
  try {

    if(!conscious(actor.system))throw new Error("the character is incapacitated");
    const parts=planPersonalStorage(actor,operation.item,operation.pack);
    if((parts.item.system.storedIn??"")!==operation.previous)throw new Error("the item's storage position changed");
    const token=countersOn(actor,sceneById(operation.pose.scene))[0];
    if(!token||actor.system.onFoot===false)throw new Error("the pedestrian is no longer beside the backpack");
    const shape=tokenPose(token),pose={...operation.pose,level:wallsAt(token).level,x:shape.pose.x,y:shape.pose.y,scale:shape.scale,climb:null,...climbPose(token)};
    for(const pack of [parts.old,parts.pack].filter(item=>item&&backpackItem(item)))reach(pack,pose);
    fits(actor,parts.proposed);moved=parts.item;
    report=`${actor.name}: ${parts.item.name} ${parts.pack?`stored in ${parts.pack.name}`:"retrieved from the backpack"}; condition and ammunition unchanged.`;
  }catch(error){report=`${actor.name}: backpack access cancelled; ${error.message}.`;}
  // The item's new place and the finished operation in one update of the character, read back (#35). Unsaved, the access is still
  // recorded and the next phase end tries it again.
  const unsaved=await tryPerson(actor,{"system.personalOperation":replace({}),...(moved?{items:[itemPatch(moved,{"system.storedIn":operation.pack})]}:{})},()=>!actor.system.personalOperation?.encounter&&(!moved||(moved.system.storedIn??"")===operation.pack));
  return unsaved?{pending:`${actor.name}: the end of the backpack access ${unsaved}; it stays pending and is tried again at the next phase end.`}:report;
}
