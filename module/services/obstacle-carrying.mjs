// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 23 obstacle handling on scene terrain Regions. Picking up moves
// the obstacle Region's saved data onto the carrier and removes the Region;
// putting down recreates it centred on the carrier's square. Each write is
// read back, and a failed second write rolls the first one back.
import {carryingObstacle,obstacleCarryable,obstacleHandlingRefusal,obstacleInReach,shapesCenteredAt,OBSTACLE_HANDLING_PHASES} from "../rules/obstacle-carrying.mjs";
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";

const ID="ballistic-asphalt";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);

async function confirmedUpdate(document,changes,saved,label) {
  await document.update(changes);
  if(!saved(document))throw new Error(`${label} was not saved`);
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
  const terrain=region.toObject(true).flags?.[ID]?.terrain;
  if(terrain?.kind!=="obstacle")throw new Error("Only obstacle Regions can be picked up.");
  if(terrain.immovable===true)throw new Error("This obstacle can't be moved.");
  // Refuse a shape that could not be put down again before anything changes.
  try{shapesCenteredAt(region.toObject(true).shapes,{x:0,y:0});}catch(error){throw new Error(`This obstacle can't be carried: ${error.message}`);}
  if(!reachableObstacles(token,tokenPose).some(entry=>entry.id===region.id))throw new Error("Stand in or beside the obstacle to pick it up.");
  return region;
}

const carriedSaved=snapshot=>document=>JSON.stringify(document.system.carriedObstacle??{})===JSON.stringify(snapshot);

// Records the Region on the carrier, then removes it from the scene.
async function completePickUp(actor,token,region) {
  const source=region.toObject(true);delete source._id;
  const position=token.toObject(true);
  const snapshot={region:source,name:source.name||region.name||"Obstacle",from:{scene:token.parent.id,region:region.id,elevation:position.elevation??0,level:position.level??null}};
  // A saved sprint or crawl would otherwise carry into the next encounter.
  const pace=["sprint","crawl"].includes(actor.system.pedestrian?.pace)?{"system.pedestrian.pace":"stationary"}:{};
  // Clear a finished or stale obstacle operation in the same write.
  const pending=actor.system.personalOperation?.kind==="obstacleCarry";
  await confirmedUpdate(actor,{"system.carriedObstacle":replace(snapshot),...pace,...(pending?{"system.personalOperation":replace({})}:{})},document=>carriedSaved(snapshot)(document)&&(!pending||!document.system.personalOperation?.kind),"The carried obstacle");
  try{
    await token.parent.deleteEmbeddedDocuments("Region",[region.id]);
    if(token.parent.regions?.get(region.id))throw new Error("The obstacle Region was not removed");
  }catch(error){
    try{await confirmedUpdate(actor,{"system.carriedObstacle":replace({})},carriedSaved({}),"The carried obstacle");}
    catch(restore){throw new Error(`${error.message}; ${restore.message.replace(/ was not saved$/," was not cleared")}, so the GM must clear it`);}
    throw error;
  }
  return `${actor.name}: picked up ${snapshot.name}. While carrying it, the character moves one square per turn and can't use weapons.`;
}

// The carried Region's source data moved to the carrier's square, floor and
// level: finite elevation bounds shift by the carrier's change in elevation
// since the pick-up, and saved levels become the carrier's level.
export function placedObstacleData(snapshot,token,center) {
  const data={...structuredClone(snapshot.region),shapes:shapesCenteredAt(snapshot.region.shapes,center)};
  const position=token.toObject(true),shift=(position.elevation??0)-(snapshot.from?.elevation??position.elevation??0);
  if(data.elevation&&shift) {
    for(const bound of ["bottom","top"])if(Number.isFinite(data.elevation[bound]))data.elevation[bound]+=shift;
  }
  if(Array.isArray(data.levels)) {
    if(position.level!=null)data.levels=[position.level];
    else delete data.levels;
  }
  return data;
}

// Recreates the carried Region centred on the carrier's square, then clears
// the carried record and any pending obstacle operation. The placed Region
// must be within the carrier's reach on its own floor and level.
async function completePutDown(actor,token,tokenPose) {
  const snapshot=actor.system.carriedObstacle,scene=token.parent,shape=tokenPose(token);
  const center={x:shape.pose.x*shape.scale,y:shape.pose.y*shape.scale};
  const created=await scene.createEmbeddedDocuments("Region",[placedObstacleData(snapshot,token,center)]);
  const id=created?.[0]?.id;
  const remove=async()=>{if(!id)return;try{await scene.deleteEmbeddedDocuments("Region",[id]);}catch{}};
  if(!id||!scene.regions?.get(id)||scene.regions.get(id).toObject(true).flags?.[ID]?.terrain?.kind!=="obstacle"||!reachableObstacles(token,tokenPose).some(entry=>entry.id===id)) {
    await remove();
    if(id&&scene.regions?.get(id))throw new Error("The obstacle Region was not placed on the carrier's square, and the misplaced copy was not removed, so the GM must remove it");
    throw new Error("The obstacle Region was not placed on the carrier's square");
  }
  const pending=actor.system.personalOperation?.kind==="obstacleCarry";
  try{
    await confirmedUpdate(actor,{"system.carriedObstacle":replace({}),...(pending?{"system.personalOperation":replace({})}:{})},document=>carriedSaved({})(document)&&(!pending||!document.system.personalOperation?.kind),"The carried obstacle");
  }catch(error){
    await remove();
    if(scene.regions?.get(id))throw new Error(`${error.message}; the placed obstacle Region was not removed, so the GM must remove one copy`);
    throw error;
  }
  return `${actor.name}: put down ${snapshot.name||"the obstacle"} on the carrier's square.`;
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
  if(!state.active||gmRelease)return kind==="pickUp"?completePickUp(actor,token,region):completePutDown(actor,token,tokenPose);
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
      report=await completePickUp(actor,token,reachableRegion(token,operation.region,tokenPose));
    } else {
      if(!carryingObstacle(actor.system))throw new Error("the character is no longer carrying an obstacle");
      report=await completePutDown(actor,token,tokenPose);
    }
  }catch(error){report=`${actor.name}: obstacle ${operation.action==="pickUp"?"pick-up":"put-down"} cancelled; ${error.message.replace(/\.$/,"")}.`;}
  if(actor.system.personalOperation?.kind)await confirmedUpdate(actor,{"system.personalOperation":replace({})},document=>!document.system.personalOperation?.kind,"The finished obstacle action");
  return report;
}
