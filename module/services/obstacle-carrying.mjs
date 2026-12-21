// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 23 obstacle handling on scene terrain Regions. Picking up keeps a
// sanitised copy of the obstacle Region in a GM-only world setting, records
// its id on the carrier and removes the Region; putting down recreates it on
// the carrier's square. Commands run on the GM client. Each write is read
// back, and when a later write fails the earlier ones are undone only as far
// as they actually persisted.
import {carryingObstacle,obstacleHandlingRefusal,obstacleInReach,obstacleRegionData,placedOutline,shapesCenteredAt,obstacleCarryable,NO_CARRIED_RECORD,OBSTACLE_HANDLING_PHASES} from "../rules/obstacle-carrying.mjs";
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";

const ID="ballistic-asphalt";
export const CARRIED_OBSTACLES="carriedObstacles";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);

// Tolerates an error raised after the change persisted (for example by a
// hook); the read-back decides.
async function confirmedUpdate(document,changes,saved,label) {
  let failure;
  try{await document.update(changes);}catch(error){failure=error;}
  if(saved(document))return;
  throw failure??new Error(`${label} was not saved`);
}

// The GM-only record of carried obstacles, keyed by carrier actor UUID.
const carriedStore=()=>structuredClone(game.settings.get(ID,CARRIED_OBSTACLES)??{});
export const carriedEntry=actor=>{
  const entry=carriedStore()[actor.uuid];
  return entry&&entry.id===actor.system.carriedObstacle?.id?entry:null;
};
async function writeCarried(actor,entry) {
  const store=carriedStore();
  if(entry)store[actor.uuid]=entry;else delete store[actor.uuid];
  let failure;
  try{await game.settings.set(ID,CARRIED_OBSTACLES,store);}catch(error){failure=error;}
  if(JSON.stringify(carriedStore()[actor.uuid]??null)!==JSON.stringify(entry??null))throw failure??new Error("The GM's carried-obstacle record was not saved");
}

// Movable obstacle Regions whose interior overlaps the token's square or an
// adjacent square, on the token's own scene, elevation and level.
export function reachableObstacles(token,tokenPose) {
  const shape=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),shape.scale);
  return regions.filter(region=>obstacleCarryable(region)&&obstacleInReach(shape.pose,region.points));
}

function reachableRegion(token,regionId,tokenPose) {
  const region=token.parent.regions?.get(regionId);
  if(!region)throw new Error("Choose an obstacle Region on this character's scene.");
  const source=region.toObject(true),terrain=source.flags?.[ID]?.terrain;
  if(terrain?.kind!=="obstacle")throw new Error("Only obstacle Regions can be picked up.");
  if(terrain.immovable===true)throw new Error("This obstacle can't be moved.");
  // Refuse a shape that could not be put down again before anything changes:
  // it must sanitise and, placed on the carrier's square, be in reach.
  const shape=tokenPose(token);
  try{
    const data=obstacleRegionData(source);
    if(!obstacleInReach(shape.pose,placedOutline(shapesCenteredAt(data.shapes,{x:shape.pose.x*shape.scale,y:shape.pose.y*shape.scale}),shape.scale)))throw new Error("it could not be put down within reach");
  }catch(error){throw new Error(`This obstacle can't be carried: ${error.message.replace(/\.$/,"")}.`);}
  if(!reachableObstacles(token,tokenPose).some(entry=>entry.id===region.id))throw new Error("Stand in or beside the obstacle to pick it up.");
  return region;
}

const carriedSaved=record=>document=>JSON.stringify(document.system.carriedObstacle??{})===JSON.stringify(record);

// Stores the sanitised Region, records it on the carrier, then removes it.
async function completePickUp(actor,token,region,tokenPose) {
  const data=obstacleRegionData(region.toObject(true)),position=token.toObject(true);
  const record={id:`${token.parent.id}.${region.id}`,name:data.name};
  const entry={...record,region:data,from:{scene:token.parent.id,region:region.id,elevation:position.elevation??0,level:position.level??null,scale:tokenPose(token).scale}};
  await writeCarried(actor,entry);
  // A saved sprint or crawl would otherwise carry into the next encounter.
  const pace=["sprint","crawl"].includes(actor.system.pedestrian?.pace)?{"system.pedestrian.pace":"stationary"}:{};
  // Clear a finished or stale obstacle operation in the same write.
  const pending=actor.system.personalOperation?.kind==="obstacleCarry";
  const undoStore=async error=>{
    try{await writeCarried(actor,null);}catch{/* A stale entry is ignored: its id no longer matches the actor. */}
    throw error;
  };
  // Only the carried record decides success; a leftover operation is cleared
  // by the phase that finishes it, or at the next encounter's start.
  try{await confirmedUpdate(actor,{"system.carriedObstacle":replace(record),...pace,...(pending?{"system.personalOperation":replace({})}:{})},carriedSaved(record),"The carried obstacle");}
  catch(error){return undoStore(error);}
  let failure;
  try{await token.parent.deleteEmbeddedDocuments("Region",[region.id]);}catch(error){failure=error;}
  if(token.parent.regions?.get(region.id)) {
    const error=failure??new Error("The obstacle Region was not removed");
    try{await confirmedUpdate(actor,{"system.carriedObstacle":replace({})},carriedSaved({}),"The carried obstacle");}
    catch(restore){throw new Error(`${error.message}; ${restore.message.replace(/ was not saved$/," was not cleared")}, so the GM must clear it`);}
    return undoStore(error);
  }
  return `${actor.name}: picked up ${record.name}. While carrying it, the character moves one square per turn and can't use weapons.`;
}

// The carried Region's data on the carrier's square, floor and level. Pixel
// sizes are converted from the pick-up scene's scale to this one, finite
// elevation bounds shift by the carrier's change in elevation since the
// pick-up, and saved levels become the carrier's level.
export function placedObstacleData(entry,token,center,scale) {
  const region=obstacleRegionData(entry.region),from=entry.from??{};
  const factor=Number.isFinite(from.scale)&&from.scale>0&&Number.isFinite(scale)&&scale>0?scale/from.scale:1;
  const data={...region,shapes:shapesCenteredAt(region.shapes,center,factor)};
  const position=token.toObject(true),shift=(position.elevation??0)-(from.elevation??position.elevation??0);
  if(data.elevation&&shift) {
    for(const bound of ["bottom","top"])if(Number.isFinite(data.elevation[bound]))data.elevation[bound]+=shift;
  }
  if(Array.isArray(data.levels)) {
    if(position.level!=null)data.levels=[position.level];
    else delete data.levels;
  }
  return data;
}

const MISSING_RECORD=NO_CARRIED_RECORD.replace(/\.$/,"");

// Recreates the carried Region on the carrier's square, clears the carried
// record and any pending obstacle operation, then drops the GM's copy. The
// placed Region must be within the carrier's reach on its own floor and level.
async function completePutDown(actor,token,tokenPose) {
  const entry=carriedEntry(actor);
  if(!entry)throw new Error(MISSING_RECORD);
  const scene=token.parent,shape=tokenPose(token);
  const data=placedObstacleData(entry,token,{x:shape.pose.x*shape.scale,y:shape.pose.y*shape.scale},shape.scale);
  data.flags[ID].placedFrom=entry.id;
  const placed=()=>scene.regions?.filter?.(region=>region.toObject(true).flags?.[ID]?.placedFrom===entry.id)??[];
  const remove=async ids=>{try{if(ids.length)await scene.deleteEmbeddedDocuments("Region",ids);}catch{/* Checked below. */}};
  const before=new Set(placed().map(region=>region.id));
  let failure,created;
  try{created=await scene.createEmbeddedDocuments("Region",[data]);}catch(error){failure=error;}
  // Find what was actually created, even if the call threw afterwards.
  const ids=[...new Set([...(created??[]).map(region=>region?.id).filter(Boolean),...placed().map(region=>region.id).filter(id=>!before.has(id))])];
  const id=ids[0],document=id&&scene.regions?.get(id);
  if(failure||ids.length!==1||!document||document.toObject(true).flags?.[ID]?.terrain?.kind!=="obstacle"||!reachableObstacles(token,tokenPose).some(candidate=>candidate.id===id)) {
    await remove(ids);
    const error=failure??new Error("The obstacle Region was not placed on the carrier's square");
    if(ids.some(candidate=>scene.regions?.get(candidate)))throw new Error(`${error.message.replace(/\.$/,"")}, and the misplaced copy was not removed, so the GM must remove it`);
    throw error;
  }
  const pending=actor.system.personalOperation?.kind==="obstacleCarry";
  try{
    await confirmedUpdate(actor,{"system.carriedObstacle":replace({}),...(pending?{"system.personalOperation":replace({})}:{})},carriedSaved({}),"The carried obstacle");
  }catch(error){
    // The carrier still holds it: remove the placed copy so only one remains.
    await remove([id]);
    if(scene.regions?.get(id))throw new Error(`${error.message}; the placed obstacle Region was not removed, so the GM must remove one copy`);
    throw error;
  }
  // The carrier is clear; a stale GM copy left by a failed write is ignored.
  try{await writeCarried(actor,null);}catch{/* See above. */}
  return `${actor.name}: put down ${entry.name||"the obstacle"} on the carrier's square.`;
}

export async function obstacleAction(actor,action,payload,state,user,{tokenFor,tokenPose,assertMovementComplete}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to handle an obstacle.");
  if(state.active&&payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const kind=action==="pickUpObstacle"?"pickUp":"putDown";
  // The GM may set down an obstacle held by a carrier who can no longer act.
  const gmRelease=kind==="putDown"&&user.isGM&&payload.release===true;
  if(gmRelease) {
    if(!carryingObstacle(actor.system))throw new Error("This character is not carrying an obstacle.");
    if(controlsAvailable(actor.system)&&actor.system.onFoot!==false)throw new Error("Only a carrier who can't act is released by the GM; the carrier puts it down.");
    if(actor.system.onFoot===false)throw new Error("Place this character's counter on foot before setting the obstacle down.");
  } else {
    const refusal=obstacleHandlingRefusal({system:actor.system,state,participant:state.active&&state.participants.includes(actor.uuid),action:kind});
    if(refusal)throw new Error(refusal);
    if(state.active)await assertMovementComplete(state);
  }
  const token=await tokenFor(actor,payload.tokenUuid,user);
  const region=kind==="pickUp"?reachableRegion(token,payload.regionId,tokenPose):null;
  if(kind==="putDown"&&!carriedEntry(actor))throw new Error(`${MISSING_RECORD}.`);
  if(!state.active||gmRelease)return kind==="pickUp"?completePickUp(actor,token,region,tokenPose):completePutDown(actor,token,tokenPose);
  const operation={kind:"obstacleCarry",action:kind,owner:actor.uuid,encounter:state.id,scene:token.parent.id,token:token.id,region:region?.id??"",at:phaseStamp(state)+OBSTACLE_HANDLING_PHASES};
  await confirmedUpdate(actor,{"system.personalOperation":replace(operation),"system.pedestrian.pace":"stationary"},document=>JSON.stringify(document.system.personalOperation??{})===JSON.stringify(operation),"The obstacle action");
  return `${actor.name}: ${kind==="pickUp"?`picking up ${region.name}`:"putting the obstacle down"}; completes in ${OBSTACLE_HANDLING_PHASES} phases (one turn).`;
}

// Completes or cancels a pending pick-up or put-down when its turn has passed.
export async function finishObstacleHandling(actor,state,{reset=false,tokenPose}={}) {
  const operation=actor.system.personalOperation??{};if(operation.kind!=="obstacleCarry")return;
  if(!reset&&operation.encounter===state.id&&operation.at>phaseStamp(state))return;
  let report;
  try{
    if(reset||operation.encounter!==state.id)throw new Error("unfinished obstacle handling cleared for a new encounter");
    if(!controlsAvailable(actor.system)||actor.system.onFoot===false)throw new Error("the character can no longer act");
    if(actor.system.pedestrian?.prone)throw new Error("the character is prone");
    // Read the operation's own scene: the active tokens cover only the viewed one.
    const token=globalThis.game?.scenes?.get?.(operation.scene)?.tokens?.get(operation.token)??actor.getActiveTokens(false,true).find(candidate=>candidate.parent?.id===operation.scene&&candidate.id===operation.token);
    if(token&&token.actor?.uuid!==actor.uuid)throw new Error("the character's counter is no longer on that scene");
    if(!token)throw new Error("the character's counter is no longer on that scene");
    if(operation.action==="pickUp") {
      if(carryingObstacle(actor.system))throw new Error("the character is already carrying an obstacle");
      report=await completePickUp(actor,token,reachableRegion(token,operation.region,tokenPose),tokenPose);
    } else {
      if(!carryingObstacle(actor.system))throw new Error("the character is no longer carrying an obstacle");
      report=await completePutDown(actor,token,tokenPose);
    }
  }catch(error){report=`${actor.name}: obstacle ${operation.action==="pickUp"?"pick-up":"put-down"} cancelled; ${error.message.replace(/\.$/,"")}.`;}
  if(actor.system.personalOperation?.kind)await confirmedUpdate(actor,{"system.personalOperation":replace({})},document=>!document.system.personalOperation?.kind,"The finished obstacle action");
  return report;
}
