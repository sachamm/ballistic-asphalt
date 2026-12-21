// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 23 obstacle handling on scene terrain Regions. Picking up keeps a
// sanitised copy of the obstacle Region in a GM-only world setting, records
// its id on the carrier and removes the Region; putting down recreates it on
// the carrier's square. Commands run on the GM client. Each write is read
// back, and when a later write fails the earlier ones are undone only as far
// as they actually persisted.
import {carryingObstacle,obstacleHandlingRefusal,obstacleInReach,obstacleRegionData,placedOutline,shapesCenteredAt,shapesEquivalent,placedConfigMatches,putDownRefusal,obstacleCarryable,carriedRegionLoss,NO_CARRIED_RECORD,OBSTACLE_HANDLING_PHASES} from "../rules/obstacle-carrying.mjs";
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";
import {userCanViewScene,SCENE_NOT_VISIBLE} from "./scene-access.mjs";

const ID="ballistic-asphalt";
export const CARRIED_OBSTACLES="carriedObstacles";
// Local guard, pending the system-wide decision on which scene an encounter
// runs on (#158): during an encounter obstacles are handled only on the scene
// its phase processing reads, the primary GM's viewed scene. A linked
// character's counter on another scene can't pick up or put down there.
export const OFF_ENCOUNTER_SCENE="This counter isn't on the scene the encounter is running on (the scene the GM is viewing). Use the character's counter on that scene to handle an obstacle.";
const onEncounterScene=token=>Boolean(token?.parent?.id)&&token.parent.id===globalThis.canvas?.scene?.id;
export const NO_OBSTACLE_IN_REACH="No movable obstacle is within reach of this character.";
// Every replacement carries its own copy, so an update hook that edits the
// request in place can't change what the write is checked against.
const replace=value=>new foundry.data.operators.ForcedReplacement(structuredClone(value));

// Guarded writes. Every write this module makes (the GM's store, a
// character's record and pace, obstacle Regions) goes through guardedWrite:
// immediately before it, this client must still be the primary GM and the
// guard's expect() must still find the state the write was planned against.
// Otherwise nothing is written and a TransferStopped error says why, so a GM
// handoff or a correction made meanwhile stops a transfer at its next write.
// A guard is {what, expect}: `what` names the action, and expect() returns
// null while the expected state holds, or the reason it doesn't. A test
// checks that no write in this file bypasses the guard.
class TransferStopped extends Error {
  constructor(what,reason){super(`The ${what} stopped: ${reason}`);this.reason=reason;}
}
const primaryGM=()=>Boolean(game.user?.id)&&game.users?.activeGM?.id===game.user.id;
const guardRefusal=guard=>primaryGM()?guard.expect?.()??null:`the active GM changed during the ${guard.what}`;
async function guardedWrite(guard,write) {
  const reason=guardRefusal(guard);
  if(reason)throw new TransferStopped(guard.what,reason);
  return write();
}
// The only direct writes; each is reached only through guardedWrite.
const WRITE={
  actor:(document,changes)=>document.update(changes),
  store:store=>game.settings.set(ID,CARRIED_OBSTACLES,store),
  createRegion:(scene,data)=>scene.createEmbeddedDocuments("Region",[data],{keepId:true}),
  deleteRegions:(scene,ids)=>scene.deleteEmbeddedDocuments("Region",ids)
};
const createRegion=(scene,data,guard)=>guardedWrite(guard,()=>WRITE.createRegion(scene,data));
const deleteRegions=(scene,ids,guard)=>guardedWrite(guard,()=>WRITE.deleteRegions(scene,ids));
// A guard that only needs this client to stay the primary GM, plus an
// optional check of its own.
const guardOf=(what,expect=()=>null)=>({what,expect});
// A guard expecting the stored value at `key`: it starts at `initial` and
// moves with each of the transfer's own store writes to that key.
function tracked(what,key,initial) {
  let expected=JSON.stringify(initial??null);
  return {what,expect:()=>JSON.stringify(rawStore()[key]??null)===expected?null:`the GM's record of this obstacle changed during the ${what}`,moved:changes=>{if(key in changes)expected=JSON.stringify(changes[key]??null);}};
}

// Tolerates an error raised after the change persisted (for example by a
// hook); the read-back decides. A guard refusal is passed on as it is.
async function confirmedUpdate(document,changes,saved,label,guard) {
  let failure;
  try{await guardedWrite(guard,()=>WRITE.actor(document,changes));}catch(error){if(error instanceof TransferStopped)throw error;failure=error;}
  if(saved(document))return;
  throw failure??new Error(`${label} was not saved`);
}

// The GM-only record of carried obstacles, keyed by record id. Each entry
// names its carrier's UUID. The store, not the owner-editable actor field, is
// the authority on what a character carries; the actor field mirrors it for
// display and the movement and weapon limits.
// The same setting also holds each authorised obstacle operation under
// "operation:<carrier UUID>"; the character's personalOperation only mirrors
// it for display, so editing that mirror can't create, shorten or complete
// an operation. (Other personal operations keep the owner-trusted model.)
const OPERATION="operation:";
const rawStore=()=>structuredClone(game.settings.get(ID,CARRIED_OBSTACLES)??{});
const carriedStore=()=>Object.fromEntries(Object.entries(rawStore()).filter(([key])=>!key.startsWith(OPERATION)));
// Writes several keys in one setting update, then reads all of them back.
// A guard tracking one of these keys then expects the written value.
async function writeStoreKeys(changes,label,guard) {
  const store=rawStore();
  for(const [key,value] of Object.entries(changes))if(value)store[key]=structuredClone(value);else delete store[key];
  let failure;
  try{await guardedWrite(guard,()=>WRITE.store(store));}catch(error){if(error instanceof TransferStopped)throw error;failure=error;}
  const after=rawStore();
  if(Object.entries(changes).some(([key,value])=>JSON.stringify(after[key]??null)!==JSON.stringify(value??null))){const error=failure??new Error(label);error.submitted=store;throw error;}
  guard.moved?.(changes);
}
// The one compare-and-swap rollback of a store write: each key written in
// `changes` goes back to its `before` value only while it still holds what
// this attempt wrote (or, after a failed write, what a hook altered that
// request to). A key still at its `before` value needs nothing. Any other
// value, say a GM correction, is kept; once the rest is restored, a
// TransferStopped reports the conflict.
async function rollBack(what,changes,before,error=null) {
  const holds=(key,value)=>JSON.stringify(rawStore()[key]??null)===JSON.stringify(value??null);
  const own=key=>!holds(key,before[key])&&(holds(key,changes[key])||Boolean(error?.submitted)&&key in error.submitted&&holds(key,error.submitted[key]));
  const conflict=`the GM's record of this obstacle changed during the ${what}`,keys=Object.keys(changes).filter(own);
  if(keys.length)await writeStoreKeys(Object.fromEntries(keys.map(key=>[key,before[key]??null])),"The GM's records were not put back",guardOf(what,()=>keys.every(own)?null:conflict));
  if(Object.keys(changes).some(key=>!keys.includes(key)&&!holds(key,before[key])))throw new TransferStopped(what,conflict);
}
const writeStoreKey=(key,value,label,guard)=>writeStoreKeys({[key]:value},label,guard);
// The authorised pending obstacle operation for this character, or null.
export const obstacleOperation=actor=>rawStore()[OPERATION+actor.uuid]??null;
// Whether the mirror shows an operation saved after `startAttempt` (kept).
const newerMirror=(actor,startAttempt)=>{const live=obstacleOperation(actor),mirror=actor.system.personalOperation;return Boolean(live)&&live.attempt!==startAttempt&&mirror?.kind==="obstacleCarry"&&mirror.attempt===live.attempt;};
const mirrorClearing=(guard,actor,startAttempt,what)=>({...guard,expect:()=>guard.expect?.()??(newerMirror(actor,startAttempt)?`another obstacle action was saved for this character during the ${what}`:null)});
const writeOperation=(actor,operation,guard)=>writeStoreKey(OPERATION+actor.uuid,operation,"The GM's obstacle-operation record was not saved",guard);
// Carriers with an authorised pending obstacle operation.
export const obstacleOperationCarriers=()=>Object.keys(rawStore()).filter(key=>key.startsWith(OPERATION)).map(key=>key.slice(OPERATION.length));
// The carrier's entry. The GM also reaches an orphaned entry, whose carrier
// no longer exists, through the actor's mirrored id, so an unlinked counter
// recreated with a new UUID can still be set down. A live carrier's entry is
// never reached through another actor.
export function carriedEntry(actor,{gm=false}={}) {
  const store=carriedStore(),own=Object.values(store).find(entry=>entry?.carrier===actor.uuid);
  if(own)return own;
  const marked=store[actor.system.carriedObstacle?.id];
  return gm&&marked&&!globalThis.foundry?.utils?.fromUuidSync?.(marked.carrier)?marked:null;
}
const orphaned=(actor,entry)=>Boolean(entry)&&entry.carrier!==actor.uuid;
// The actor's system data with the carried record taken from the store.
const authoritative=(actor,entry)=>entry?{...actor.system,carriedObstacle:{id:entry.id,name:entry.name}}:actor.system;
const writeCarried=(id,entry,guard)=>writeStoreKey(id,entry,"The GM's carried-obstacle record was not saved",guard);
// What the sheet needs: the carrier's store entry, and whether a put-down of
// the mirrored id already placed its Region (the service then just clears it).
export function carriedStatus(actor,{gm=false}={}) {
  const operation=obstacleOperation(actor),entry=carriedEntry(actor,{gm}),pending=operation?.committed===true?operation.encounter:"";
  return {pending,...carriedState(actor,entry,gm)};
}
function carriedState(actor,entry,gm) {
  // A pick-up interrupted before its Region was removed: offer to finish it.
  const source=entry?sceneById(entry.from?.scene)?.regions?.get(entry.from?.region):null;
  if(source)return {entry,resume:{id:source.id,name:source.name||entry.name}};
  if(entry){const placements=entryPlacements(entry,globalThis.game?.scenes?.contents??[globalThis.canvas?.scene].filter(Boolean));return {entry,placed:placements.length===1&&placementMatches(placements[0],entry)};}
  // The GM can always clear a record with no stored copy behind it.
  return {entry,placed:Boolean(actor.system.carriedObstacle?.id)&&(gm||placedRegions(actor.system.carriedObstacle.id,globalThis.game?.scenes?.contents??[globalThis.canvas?.scene].filter(Boolean)).length>0)};
}
// Regions a put-down of this record created, on any scene.
const placedRegions=(id,scenes)=>scenes.flatMap(scene=>scene?.regions?.filter?.(region=>region.toObject(true).flags?.[ID]?.placedFrom===id)??[]);
// Those, plus the Region at the destination a put-down saved before creating
// it, found by id even if a hook removed its transfer marker.
function entryPlacements(entry,scenes) {
  const found=placedRegions(entry.id,scenes),saved=entry.placing&&scenes.find(scene=>scene?.id===entry.placing.scene)?.regions?.get(entry.placing.id);
  return saved&&!found.includes(saved)?[...found,saved]:found;
}
// The stored copy whose unfinished put-down saved this Region as its destination.
const savedDestination=region=>Object.values(carriedStore()).find(entry=>entry?.placing?.id===region.id&&entry.placing.scene===region.parent?.id)??null;
// The stored obstacle a saved destination was computed from (without carrier
// or destination); a later correction makes the placement stale.
const obstacleFingerprint=entry=>{const {carrier,placing,...rest}=entry??{};return JSON.stringify(rest);};
const placingCurrent=entry=>Boolean(entry?.placing)&&entry.placing.source===obstacleFingerprint(entry);
// Whether a Region placed by an earlier put-down is the carried obstacle as
// stored: obstacle terrain, this record's transfer marker, and exactly the
// destination the put-down saved before creating it (id, scene, shape and
// configuration). Recovery consumes the stored copy only for such a Region.
// A placement without a saved destination can't be verified, so it is left
// for the GM to correct.
function placementMatches(region,entry) {
  const source=region.toObject(true),data=entry.placing?.data;
  if(!data||!placingCurrent(entry)||source.flags?.[ID]?.terrain?.kind!=="obstacle"||source.flags?.[ID]?.placedFrom!==entry.id)return false;
  return region.id===entry.placing.id&&region.parent?.id===entry.placing.scene&&placedConfigMatches(source,data)&&shapesEquivalent(source.shapes,data.shapes);
}

// Movable obstacle Regions whose interior overlaps the token's square or an
// adjacent square, on the token's own scene, elevation and level.
export function reachableObstacles(token,tokenPose) {
  const shape=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),shape.scale);
  return regions.filter(region=>obstacleCarryable(region)&&obstacleInReach(shape.pose,region.points));
}

const sceneById=id=>globalThis.game?.scenes?.get?.(id)??(globalThis.canvas?.scene?.id===id?globalThis.canvas.scene:null);
// A stored copy whose pick-up never removed its source Region.
const unfinishedPickUp=(scene,regionId)=>Object.values(carriedStore()).find(entry=>entry?.from?.scene===scene?.id&&entry.from.region===regionId)??null;
const UNFINISHED_PUT_DOWN="This obstacle's last put-down isn't finished; its carrier must put it down again first.";
const ORPHANED_PUT_DOWN="This obstacle's last put-down isn't finished and its carrier no longer exists; the GM must finish the orphaned put-down from a character's sheet, or remove this Region if it no longer matches the stored obstacle.";
const OTHER_PICK_UP="Another character's pick-up of this obstacle isn't finished; that character must pick it up again first.";

// Transfer and data-loss refusals shared by the pick-up and the sheet's list.
const carrierGone=entry=>!globalThis.foundry?.utils?.fromUuidSync?.(entry.carrier);
function transferRefusal(scene,region,actor,resumeId="",gm=false) {
  const source=region.toObject(true),placedFrom=source.flags?.[ID]?.placedFrom;
  const putDown=placedFrom&&carriedStore()[placedFrom]||savedDestination(region);
  if(putDown)return carrierGone(putDown)?ORPHANED_PUT_DOWN:UNFINISHED_PUT_DOWN;
  const pending=unfinishedPickUp(scene,region.id);
  // The GM may take over a reservation whose carrier no longer exists.
  if(pending&&pending.carrier!==actor?.uuid&&pending.id!==resumeId&&!(gm&&carrierGone(pending)))return OTHER_PICK_UP;
  const loss=carriedRegionLoss(source);
  return loss?`This obstacle can't be carried: ${loss}.`:null;
}
// Movable obstacles within reach that this character could pick up now.
export function pickUpChoices(token,tokenPose,{gm=false}={}) {
  return reachableObstacles(token,tokenPose).filter(candidate=>{
    const region=token.parent.regions?.get(candidate.id);
    return region&&!transferRefusal(token.parent,region,token.actor,"",gm)&&!placementRefusal(token,region,tokenPose);
  });
}
// The exact put-down placement, preflighted at the carrier's own centre and
// scale: an obstacle is only taken if it can be put down right here. Shared
// by the pick-up and the sheet's list, so the list never offers a refusal.
function placementRefusal(token,region,tokenPose) {
  const shape=tokenPose(token),source=region.toObject(true);
  const center={x:shape.pose.x*shape.scale,y:shape.pose.y*shape.scale},refusal=putDownRefusal(source,center);
  if(refusal)return `This obstacle can't be carried: ${refusal.replace(/\.$/,"")}.`;
  if(!obstacleInReach(shape.pose,placedOutline(shapesCenteredAt(obstacleRegionData(source).shapes,center),shape.scale)))return "This obstacle can't be carried: it could not be put down within reach.";
  return null;
}

// Interrupted pick-ups the GM can cancel from this character's sheet: the
// character's own (or mirrored) reservation, and orphaned ones on its scene.
// Stored copies the GM can correct from this character's sheet, by entry id:
// - "cancel": an interrupted pick-up (its source Region still exists) by this
//   character, mirrored on it, or orphaned on its scene; an entry with a
//   saved destination has gone past its pick-up and is never offered;
// - "adopt": an orphaned carried obstacle (its carrier no longer exists and
//   no put-down of it is pending), which this character may take over when it
//   carries nothing.
export function obstacleCorrections(actor,scene) {
  const mirrored=actor.system.carriedObstacle?.id,list=[];
  for(const entry of Object.values(carriedStore())) {
    const offer=mode=>list.push({entryId:entry.id,name:entry.name,mode});
    // A cancellation is offered for this character's own or mirrored copy,
    // or an orphan on its scene. A changed placement must be removed before
    // an orphan can be given to a character.
    if(!orphanHolds(entry,"cancel",actor,scene)&&(entry.carrier===actor.uuid||entry.id===mirrored||entry.from?.scene===scene?.id))offer("cancel");
    else if(!orphanHolds(entry,"reconcile",actor,scene))offer("reconcile");
    else if(!orphanHolds(entry,"adopt",actor,scene))offer("adopt");
    // This character's own copy that its record doesn't name (a failed
    // adoption): giving it again only restores the record.
    else if(mirrored!==entry.id&&!orphanHolds(entry,"repair",actor,scene))offer("adopt");
  }
  return list;
}
// The one statement of what each GM correction of the stored copy `entry`
// relies on, or why it no longer holds. Every correction checks it before
// and after each of its writes, and the sheet offers only what it allows.
// - cancel: the source Region is still there and no put-down has begun; the
//   carrier is this character or gone;
// - reconcile: an orphan (source and carrier gone) placed once, as stored;
// - adopt: an orphan with no placed copy, for a character that may carry it;
// - repair: this character's own copy, its source gone and no placed copy.
// adopt and repair also need the recipient to carry no other obstacle, as the
// GM resolves it (its own copies, or an orphan its record still names), so
// only a retry of this same copy passes.
function orphanHolds(entry,kind,actor,scene) {
  const source=sceneById(entry.from?.scene)?.regions?.get(entry.from?.region),placed=entryPlacements(entry,scenesOf(scene));
  if(kind==="cancel")return !source?"the obstacle Region is no longer on its scene":entry.placing||placed.length?"a put-down of it has begun":entry.carrier!==actor.uuid&&!carrierGone(entry)?"its carrier exists again":null;
  if(source)return "its source Region is back";
  const held=carriedEntry(actor,{gm:true}),other=Object.values(carriedStore()).some(copy=>copy?.carrier===actor.uuid&&copy.id!==entry.id)||Boolean(held)&&held.id!==entry.id;
  if(kind==="repair")return entry.carrier!==actor.uuid?"it no longer belongs to this character":placed.length?"a placed copy of it exists":other?"another obstacle was given to this character meanwhile":null;
  if(!carrierGone(entry))return "its carrier exists again";
  if(kind==="reconcile")return placed.length===1&&placementMatches(placed[0],entry)?null:"the placed Region changed or was removed";
  if(placed.length)return "a placed copy of it exists";
  if(other)return "another obstacle was given to this character meanwhile";
  // A carrier can't sprint or crawl, so neither can a recipient.
  return ["sprint","crawl"].includes(actor.system.pedestrian?.pace)?"the character is sprinting or crawling":null;
}
const scenesOf=scene=>globalThis.game?.scenes?.contents??[scene].filter(Boolean);
// The one pattern of every GM correction's store write:
// 1. snapshot the keys it writes; `holds` checks the rest of the state it was
//    planned on (a Region, the recipient's record) and returns why not;
// 2. write, through guardedWrite, only while both still hold;
// 3. revalidate `holds` after the write;
// 4. if the write didn't save as intended or `holds` failed, put back only
//    its own keys, and only while they hold what this write sent (or a hook
//    altered it to); anything else is kept and reported.
// Returns a guard for the steps that follow: this write must still stand.
// Its settle() rechecks both after each later write, putting back as in 4.
// `holds` is built on orphanHolds, so every correction relies on one list.
async function correctionWrite(what,changes,holds) {
  const before=rawStore(),keys=Object.keys(changes);
  const same=values=>keys.every(key=>JSON.stringify(rawStore()[key]??null)===JSON.stringify(values[key]??null));
  const changed=`the GM's record of this obstacle changed during the ${what}`;
  // Only this write's own keys go back (rollBack); the outcome is said once.
  const putBack=async(message,failed=null)=>{
    const head=message.replace(/\.$/,"");
    try{await rollBack(what,changes,before,failed);return `${head}; the GM's records were put back.`;}
    catch(error){return `${head}; ${error instanceof TransferStopped?`the GM's records it still held were put back and the others left as they are, because ${error.reason}`:"the GM's records could not be put back, so the GM must check them"}.`;}
  };
  try{await writeStoreKeys(changes,"The GM's carried-obstacle record was not saved",guardOf(what,()=>same(before)?holds():changed));}
  catch(error){if(error instanceof TransferStopped)throw error;error.message=await putBack(error.message,error);throw error;}
  const reason=checked(holds);
  if(reason)throw new Error(await putBack(`The ${what} stopped: ${reason.message}`));
  const guard=guardOf(what,()=>same(changes)?holds():changed);
  guard.settle=async()=>{const late=checked(guard.expect);if(late)throw new Error(await putBack(`The ${what} stopped: ${late.message}`));};
  return guard;
}
const correctionScene=actor=>actor.token?.parent??actor.getActiveTokens?.(false,true)?.[0]?.parent??globalThis.canvas?.scene;
// A GM correction works on the named counter's scene, once that counter is
// checked to be this character's; without one, on the character's own scene.
function requestedScene(actor,payload) {
  if(!payload?.tokenUuid)return correctionScene(actor);
  const token=globalThis.foundry?.utils?.fromUuidSync?.(payload.tokenUuid);
  if(token?.documentName!=="Token"||token.actor?.uuid!==actor.uuid)throw new Error("Select this character's owned scene token first.");
  return token.parent;
}

// GM correction: cancel the interrupted pick-up stored as `payload.entryId`.
// The original Region stays as it is. Only records belonging to that entry
// are cleared: the stored copy, this character's mirrored record of it and a
// pending pick-up operation of that same Region.
async function cancelInterruptedPickUp(actor,payload,user) {
  if(!user.isGM)throw new Error("Only the GM can cancel an interrupted pick-up.");
  const scene=requestedScene(actor,payload),target=obstacleCorrections(actor,scene).find(candidate=>candidate.mode==="cancel"&&candidate.entryId===payload.entryId);
  const entry=target&&carriedStore()[target.entryId];
  if(!entry)throw new Error("No interrupted pick-up of that obstacle can be cancelled for this character.");
  const matches=operation=>operation?.action==="pickUp"&&operation.owner===entry.carrier&&operation.scene===entry.from.scene&&operation.region===entry.from.region;
  // Remove the reservation and the operation the GM's record ties to it (its
  // carrier's matching pick-up) in one write. The mirror decides nothing: any
  // other character's pending pick-up of the same Region is its own action.
  const owner=entry.carrier===actor.uuid;
  const removals={[entry.id]:null},live=rawStore()[OPERATION+entry.carrier],mirror=actor.system.personalOperation;
  if(matches(live))removals[OPERATION+entry.carrier]=null;
  // The attempt being cancelled, fixed before the write: a mirror saved for a
  // newer attempt meanwhile is that attempt's, and is kept.
  const attempt=owner?(matches(live)?live.attempt:mirror?.kind==="obstacleCarry"&&matches(mirror)?mirror.attempt:null):null;
  const cancelled=operation=>attempt!==null&&operation?.kind==="obstacleCarry"&&matches(operation)&&operation.attempt===attempt;
  // The original Region must still be there, or cancelling would lose both copies.
  const guard=await correctionWrite("cancellation",removals,()=>orphanHolds(entry,"cancel",actor,scene));
  const changes={...(actor.system.carriedObstacle?.id===entry.id?{"system.carriedObstacle":replace({})}:{}),...(cancelled(actor.system.personalOperation)?{"system.personalOperation":replace({})}:{})};
  const before={carried:structuredClone(actor.system.carriedObstacle??{}),operation:structuredClone(actor.system.personalOperation??{})};
  let note="";
  if(Object.keys(changes).length) {
    try{await confirmedUpdate(actor,changes,document=>document.system.carriedObstacle?.id!==entry.id&&!cancelled(document.system.personalOperation),"The character's obstacle record",guard);}
    catch(error){note=` ${error.message.replace(/\.$/,"")}; use Put down as GM to clear it.`;}
    try{await guard.settle();}
    catch(error){
      // Put back with the stored copy: the character's fields this cancellation
      // cleared, while they are still as it left them.
      const restore={...(changes["system.carriedObstacle"]&&!actor.system.carriedObstacle?.id?{"system.carriedObstacle":replace(before.carried)}:{}),...(changes["system.personalOperation"]&&!actor.system.personalOperation?.kind?{"system.personalOperation":replace(before.operation)}:{})};
      if(JSON.stringify(rawStore()[entry.id]??null)===JSON.stringify(entry)&&Object.keys(restore).length) {
        const still=guardOf("cancellation",()=>(!restore["system.carriedObstacle"]||!actor.system.carriedObstacle?.id)&&(!restore["system.personalOperation"]||!actor.system.personalOperation?.kind)?null:"the character's record changed");
        const head=error.message.replace(/\.$/,"");
        try{await confirmedUpdate(actor,restore,document=>(!restore["system.carriedObstacle"]||document.system.carriedObstacle?.id===before.carried.id)&&(!restore["system.personalOperation"]||document.system.personalOperation?.attempt===before.operation.attempt),"The character's previous record",still);error.message=`${head}; the character's record was put back too.`;}
        catch(restoreError){error.message=`${head}; the character's record was not put back (${restoreError.message.replace(/\.$/,"")}), so the GM must check it.`;}
      }
      throw error;
    }
  }
  return `${actor.name}: interrupted pick-up of ${entry.name} cancelled; the obstacle stays where it is.${note}`;
}

// GM correction: finish an orphaned put-down that already placed its Region,
// by consuming the stored copy. The placed Region stays.
async function reconcileOrphanedPutDown(actor,payload,user) {
  if(!user.isGM)throw new Error("Only the GM can finish an orphaned put-down.");
  const scene=requestedScene(actor,payload),target=obstacleCorrections(actor,scene).find(candidate=>candidate.mode==="reconcile"&&candidate.entryId===payload.entryId);
  const entry=target&&carriedStore()[target.entryId];
  if(!entry)throw new Error("No orphaned put-down with that record can be finished.");
  // The placed Region must still be the stored obstacle, or the last copy goes.
  const guard=await correctionWrite("correction",{[entry.id]:null},()=>orphanHolds(entry,"reconcile",actor,scene));
  // A recreated carrier that still mirrors this record is cleared too.
  let note="";
  if(actor.system.carriedObstacle?.id===target.entryId) {
    try{await confirmedUpdate(actor,{"system.carriedObstacle":replace({})},carriedSaved({}),"The character's carried-obstacle record",guard);}
    catch(error){note=` ${error.message.replace(/\.$/,"")}; use Put down as GM to clear it.`;}
    await guard.settle();
  }
  return `${target.name}: the interrupted put-down was finished; the obstacle stays where it was placed.${note}`;
}

// GM correction: this character takes over the orphaned carried obstacle
// stored as `payload.entryId`.
async function adoptCarriedObstacle(actor,payload,user) {
  if(!user.isGM)throw new Error("Only the GM can give a character an orphaned obstacle.");
  const scene=requestedScene(actor,payload),target=obstacleCorrections(actor,scene).find(candidate=>candidate.mode==="adopt"&&candidate.entryId===payload.entryId);
  const entry=target&&carriedStore()[target.entryId];
  if(!entry)throw new Error("No orphaned obstacle with that record can be given to this character.");
  // A destination left by an earlier put-down is dropped: no placed copy of
  // it exists (orphanHolds), and a stale one would block the record repair.
  const {placing,...unplaced}=entry,record={id:entry.id,name:entry.name},previous=structuredClone(actor.system.carriedObstacle??{}),adopted={...unplaced,carrier:actor.uuid};
  // Already this character's: only its record is written, while the stored
  // copy, the record and orphanHolds("repair") all hold, rechecked once written.
  if(entry.carrier===actor.uuid) {
    const copy=JSON.stringify(entry),held=()=>JSON.stringify(carriedStore()[entry.id]??null)===copy?orphanHolds(entry,"repair",actor,scene):"the GM's record of this obstacle changed";
    const unchanged=guardOf("record repair",()=>held()??(JSON.stringify(actor.system.carriedObstacle??{})===JSON.stringify(previous)?null:"the character's record changed"));
    await confirmedUpdate(actor,{"system.carriedObstacle":replace(record)},document=>document.system.carriedObstacle?.id===entry.id,"The carried obstacle",unchanged);
    const late=checked(held);
    if(!late)return `${actor.name}: the record of carrying ${entry.name} was restored.`;
    // The copy changed while the record was written: the record goes back.
    const back=guardOf("record repair",()=>actor.system.carriedObstacle?.id===entry.id?null:"the character's record changed");
    try{await confirmedUpdate(actor,{"system.carriedObstacle":replace(previous)},carriedSaved(previous),"The character's previous record",back);}
    catch(error){throw new Error(`The record repair stopped: ${late.message}; the character's record could not be put back (${error.message.replace(/\.$/,"")}), so the GM must check it.`);}
    throw new Error(`The record repair stopped: ${late.message}; the character's record was put back.`);
  }
  // orphanHolds("adopt"), and the recipient's record still as it was (or,
  // once this adoption wrote it, naming this copy): checked before each
  // write and after the last.
  let written=false;
  const free=()=>JSON.stringify(actor.system.carriedObstacle??{})!==JSON.stringify(previous)&&!(written&&actor.system.carriedObstacle?.id===entry.id)?"another obstacle was given to this character meanwhile":orphanHolds(entry,"adopt",actor,scene);
  const guard=await correctionWrite("adoption",{[entry.id]:adopted},free);
  let failure,late=false;
  try{
    written=true;
    await confirmedUpdate(actor,{"system.carriedObstacle":replace(record)},carriedSaved(record),"The carried obstacle",guard);
    const reason=checked(guard.expect);
    if(!reason)return `${actor.name}: now carries ${entry.name}.`;
    failure=new Error(`The adoption stopped: ${reason.message}`);late=true;
  }catch(error){failure=error;}
  // Only this adoption is undone, and only while it still holds: the
  // character's record if it saved this adoption's id (even renamed by a hook)
  // and was not that id before, then the stored copy, through rollBack.
  const head=failure.message.replace(/\.$/,"");
  let mirrorError="",storeError=null;
  if(!(failure instanceof TransferStopped)&&actor.system.carriedObstacle?.id===entry.id&&previous.id!==entry.id) {
    const unchanged=guardOf("adoption",()=>actor.system.carriedObstacle?.id===entry.id?null:"the character's record changed during the adoption");
    try{await confirmedUpdate(actor,{"system.carriedObstacle":replace(previous)},carriedSaved(previous),"The character's previous record",unchanged);}
    catch(rollback){mirrorError=` (${rollback.message.replace(/\.$/,"")})`;}
  }
  try{await rollBack("adoption",{[entry.id]:adopted},{[entry.id]:entry});}catch(rollback){storeError=rollback;}
  throw adoptionAdvice({actor,entry,scene,head,mirrorError,storeError,failure:late?new Error(`${head}; the adoption was undone.`):failure});
}
// A failed adoption's outcome, from what persisted (read back from the store
// and the character's record). A retry is advised only while the sheet would
// offer it: the same adopt correction the command requires.
function adoptionAdvice({actor,entry,scene,head,mirrorError,storeError,failure}) {
  const stored=rawStore()[entry.id],names=actor.system.carriedObstacle?.id===entry.id,conflict=storeError instanceof TransferStopped;
  const why=error=>error?` (${error.message.replace(/\.$/,"")})`:"";
  const offered=obstacleCorrections(actor,scene).some(candidate=>candidate.mode==="adopt"&&candidate.entryId===entry.id);
  // Why the retry isn't offered: the same orphanHolds the correction uses.
  const blocked=()=>(stored?.carrier===actor.uuid?orphanHolds(stored,"repair",actor,scene):orphanHolds(entry,"adopt",actor,scene))??"this character's record names another obstacle";
  const again=done=>offered?`, so give the obstacle to this character again to ${done}`:`; it can't be given again because ${blocked()}, so the GM must check this character's record`;
  if(stored?.carrier===actor.uuid&&!conflict)
    return new Error(names?`${head}${mirrorError?`; the character's record still names it${mirrorError}`:""}; the stored copy could not be put back${why(storeError)}, so the adoption stands: this character now carries ${entry.name}.`:`${head}; the stored copy could not be put back${why(storeError)}, so the adoption stands and only the character's record is missing${offered?": give the obstacle to this character again to restore it (no Region is placed)":again("")}.`);
  const left=conflict?`; the stored copy was left as it is, because ${storeError.reason}`:"";
  if(JSON.stringify(stored??null)===JSON.stringify(entry)&&names)return new Error(`${head}; the character's record still names the obstacle${mirrorError}${again("finish the adoption")}.`);
  if(left)return new Error(`${head}${names?`; the character's record still names the obstacle${mirrorError}`:""}${left}.`);
  return failure;
}

function reachableRegion(token,regionId,tokenPose,actor,resumeId="") {
  const region=token.parent.regions?.get(regionId);
  if(!region)throw new Error(!regionId&&!pickUpChoices(token,tokenPose).length?NO_OBSTACLE_IN_REACH:"Choose an obstacle Region on this character's scene.");
  const source=region.toObject(true),terrain=source.flags?.[ID]?.terrain;
  if(terrain?.kind!=="obstacle")throw new Error("Only obstacle Regions can be picked up.");
  if(terrain.immovable===true)throw new Error("This obstacle can't be moved.");
  // Refuse a shape that could not be put down again before anything changes:
  // it must sanitise and, placed on the carrier's square, be in reach.
  const transfer=transferRefusal(token.parent,region,actor,resumeId);
  if(transfer)throw new Error(transfer);
  const placement=placementRefusal(token,region,tokenPose);
  if(placement)throw new Error(placement);
  if(!reachableObstacles(token,tokenPose).some(entry=>entry.id===region.id))throw new Error("Stand in or beside the obstacle to pick it up.");
  return region;
}

// Runs a transfer's post-write checks: returns an Error for a failed check
// (its message) or for one that threw, or null when all pass.
function checked(check) {
  try{const failed=check();return failed?new Error(failed):null;}
  catch(error){return error instanceof Error?error:new Error(String(error));}
}
const carriedSaved=record=>document=>JSON.stringify(document.system.carriedObstacle??{})===JSON.stringify(record);

// Stores the sanitised Region, records it on the carrier, then removes it.
// `attempt` is the command's view, taken with its eligibility check: the
// operation it found (`original`) and the one a completion ends, if any.
// An interrupted pick-up's source Region still on its scene.
const SOURCE_BACK="The original obstacle Region is still on its scene; pick it up again to finish the pick-up";
const sourceBack=(entry,scene)=>Boolean(game.scenes?.get?.(entry.from?.scene)?.regions?.get(entry.from?.region)??(entry.from?.scene===scene.id?scene.regions?.get(entry.from?.region):null));
async function completePickUp(actor,token,region,tokenPose,resumeEntry=null,{original=null,endOperation=null}={}) {
  // A retry after an interrupted pick-up finishes that pick-up, refreshing the
  // stored copy from the Region as it is now.
  const held=resumeEntry??carriedEntry(actor),resume=held&&held.from?.scene===token.parent.id&&held.from?.region===region.id?held:null;
  if(held&&!resume)throw new Error("This character is already carrying an obstacle.");
  if(resume?.placing)throw new Error(UNFINISHED_PUT_DOWN);
  const snapshot=JSON.stringify(region.toObject(true));
  const data=obstacleRegionData(region.toObject(true)),position=token.toObject(true);
  const record={id:resume?.id??`${token.parent.id}.${region.id}.${foundry.utils.randomID()}`,name:data.name};
  const entry={...record,carrier:actor.uuid,region:data,from:{scene:token.parent.id,region:region.id,elevation:position.elevation??0,level:position.level??null,scale:tokenPose(token).scale}};
  // Writes in reversible order: the stored copy, the character's record and
  // pace, and only then the destructive removal of the Region.
  // Every write also needs the carrier to hold no other stored obstacle, so
  // one a GM gives it meanwhile is never overwritten or doubled.
  const copy=tracked("pick-up",record.id,resume),guard={...copy,expect:()=>copy.expect()??(Object.values(carriedStore()).some(other=>other?.carrier===actor.uuid&&other.id!==record.id)?"another obstacle was given to this character during the pick-up":null)},startAttempt=original?.attempt,previousMirror=structuredClone(actor.system.carriedObstacle??{});
  // A saved sprint or crawl would otherwise carry into the next encounter.
  const previousPace=actor.system.pedestrian?.pace,pace=["sprint","crawl"].includes(previousPace)?{"system.pedestrian.pace":"stationary"}:{};
  // Undo only what this pick-up wrote, and only while it still has the
  // authority to: the character's record and pace, then the stored copy (put
  // back as it was), saying plainly which of them the GM must still clear.
  // `failed`: a first write that failed its read-back (see rollBack).
  const undo=async(error,failed=null)=>{
    let message=error.message.replace(/\.$/,"");
    if(!primaryGM())throw new Error(`${message}; nothing more was changed, so the active GM must check this character's carried obstacle and the obstacle Region.`);
    // The record this pick-up wrote is known by its id, even if a hook changed
    // the rest; it goes back to what it was, and only if this attempt changed it.
    const restoreMirror=JSON.stringify(previousMirror)!==JSON.stringify(record)&&actor.system.carriedObstacle?.id===record.id,restorePace=Boolean(pace["system.pedestrian.pace"])&&actor.system.pedestrian?.pace==="stationary";
    if(restoreMirror||restorePace) {
      const unchanged=guardOf("pick-up",()=>(!restoreMirror||actor.system.carriedObstacle?.id===record.id)&&(!restorePace||actor.system.pedestrian?.pace==="stationary")?null:"the character's record changed during the pick-up");
      try{await confirmedUpdate(actor,{...(restoreMirror?{"system.carriedObstacle":replace(previousMirror)}:{}),...(restorePace?{"system.pedestrian.pace":previousPace}:{})},document=>(!restoreMirror||carriedSaved(previousMirror)(document))&&(!restorePace||document.system.pedestrian?.pace===previousPace),"The carried obstacle",unchanged);}
      catch{
        if(restoreMirror&&actor.system.carriedObstacle?.id===record.id)message+="; the character's carried-obstacle record was not cleared, so the GM must clear it with Put down";
        if(restorePace&&actor.system.pedestrian?.pace!==previousPace)message+=`; the character's previous pace (${previousPace}) was not restored`;
      }
    }
    try{await rollBack("pick-up",{[record.id]:entry},{[record.id]:resume},failed);}
    catch(rollback){message+=rollback instanceof TransferStopped?`; the GM's stored copy was left as it is, because ${rollback.reason}`:"; the GM's carried-obstacle record was not cleared, so pick the obstacle up again to finish the pick-up";}
    throw new Error(`${message}.`);
  };
  // Clear a finished or stale obstacle operation in the same write. The
  // carried record and the requested pace decide success; a leftover
  // operation is cleared by the phase that finishes it, or when the next
  // encounter starts.
  try{await writeCarried(record.id,entry,guard);}
  catch(error){if(error instanceof TransferStopped)throw error;return undo(error,error);}
  const pending=actor.system.personalOperation?.kind==="obstacleCarry"&&!newerMirror(actor,startAttempt);
  try{await confirmedUpdate(actor,{"system.carriedObstacle":replace(record),...pace,...(pending?{"system.personalOperation":replace({})}:{})},document=>carriedSaved(record)(document)&&(!pace["system.pedestrian.pace"]||document.system.pedestrian?.pace==="stationary"),"The carried obstacle",pending?mirrorClearing(guard,actor,startAttempt,"pick-up"):guard);}
  catch(error){return undo(error);}
  // Post-write checks; one that throws is rolled back like one that fails.
  const problem=checked(()=>{
    const current=token.parent.regions?.get(region.id);
    if(!current||JSON.stringify(current.toObject(true))!==snapshot)return "The obstacle Region changed during the pick-up; try again";
    // The counter may have moved meanwhile: it must still be this character's,
    // on this scene, with the obstacle in reach on its floor and level.
    const counter=token.parent.tokens?.get?.(token.id);
    if(!counter||counter.actor?.uuid!==actor.uuid||!reachableObstacles(counter,tokenPose).some(candidate=>candidate.id===region.id))return "The character moved out of reach during the pick-up";
  });
  if(problem)return undo(problem);
  let failure;
  try{await deleteRegions(token.parent,[region.id],guard);}catch(error){if(error instanceof TransferStopped)return undo(error);failure=error;}
  if(token.parent.regions?.get(region.id))return undo(failure??new Error("The obstacle Region was not removed"));
  let note=pending&&actor.system.personalOperation?.kind==="obstacleCarry"&&!newerMirror(actor,startAttempt)?" The character's earlier pending action still shows; it is cleared when next checked.":"";
  if(endOperation)try{await writeOperation(actor,null,guardOf("pick-up",()=>JSON.stringify(obstacleOperation(actor))===JSON.stringify(endOperation)?null:"a newer obstacle action was saved"));}catch{note+=" Its earlier obstacle action is cleared when the next encounter starts.";}
  return `${actor.name}: picked up ${record.name}. While carrying it, the character moves one square per turn and can't use weapons.${note}`;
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
const STALE_PLACEMENT="The stored obstacle was changed after an earlier put-down placed it, so the placed Region no longer matches it; both are kept, and once the GM removes the placed Region the obstacle can be put down again";

// Recreates the carried Region on the carrier's square, then consumes the
// GM's copy, then clears the carrier's mirrored record and any pending
// obstacle operation. The placed Region must be within the carrier's reach on
// its own floor and level. Consuming the copy is what completes the transfer,
// so a later failure can't leave a copy that would place a second Region.
// endOperation (a GM release) is the operation the release found; the write
// consuming the copy removes it only while it is unchanged, so a newer one
// and its mirror are kept.
async function completePutDown(actor,token,tokenPose,entry,{endOperation=null}={}) {
  if(!entry)throw new Error(MISSING_RECORD);
  const guard=tracked("put-down",entry.id,entry),key=OPERATION+actor.uuid;
  const unchanged=()=>JSON.stringify(rawStore()[key]??null)===JSON.stringify(endOperation);
  const consume=()=>{
    const ending=Boolean(endOperation)&&unchanged();
    const both=ending?{...guard,expect:()=>guard.expect()??(unchanged()?null:"another obstacle action was saved for this character during the release")}:guard;
    return writeStoreKeys({[entry.id]:null,...(ending?{[key]:null}:{})},"The GM's carried-obstacle record was not saved",both);
  };
  const scene=token.parent,shape=tokenPose(token);
  const data=placedObstacleData(entry,token,{x:shape.pose.x*shape.scale,y:shape.pose.y*shape.scale},shape.scale);
  data.flags[ID].placedFrom=entry.id;
  if(sourceBack(entry,scene))throw new Error(SOURCE_BACK);
  // An earlier, interrupted put-down already placed it: finish that one, if
  // that placement is exactly its saved destination, in this carrier's reach.
  const earlier=entryPlacements(entry,game.scenes?.contents??[scene]);
  if(earlier.length) {
    if(!entry.placing)throw new Error("An earlier put-down left a copy of this obstacle without saving its destination, so the GM must check it and remove one copy");
    if(!placingCurrent(entry))throw new Error(STALE_PLACEMENT);
    if(earlier.length!==1||scene.regions?.get(earlier[0].id)!==earlier[0]||!placementMatches(earlier[0],entry)||!reachableObstacles(token,tokenPose).some(candidate=>candidate.id===earlier[0].id))throw new Error("An earlier put-down left a misplaced copy of this obstacle, so the GM must remove it");
    await consume();
    return `${actor.name}: the obstacle was already put down.${await clearCarrier(actor,guard,entry.id)}`;
  }
  // Save the destination first (its id, scene and data), so the Region can
  // be found by id and checked against it even if creation is interrupted
  // or a hook removes the transfer marker. That write is reversible; the
  // Region is created only after it.
  const placing={id:foundry.utils.randomID(),scene:scene.id,data:structuredClone(data),source:obstacleFingerprint(entry)};
  try{await writeCarried(entry.id,{...entry,placing},guard);}
  catch(error){
    if(error instanceof TransferStopped)throw error;
    try{await rollBack("put-down",{[entry.id]:{...entry,placing}},{[entry.id]:entry},error);}
    catch(rollback){error.message+=rollback instanceof TransferStopped?`; the GM's stored copy was left as it is, because ${rollback.reason}`:"; the GM's stored copy could not be put back, so the GM must check it";}
    throw error;
  }
  // Removes copies this put-down made; returns why it couldn't, if it was
  // stopped. Once a copy is verified, it is removed only while it is still
  // exactly as verified, so an edit another GM made meanwhile is kept.
  let verified=null;
  const remove=async ids=>{
    const unchanged=verified?{...guard,expect:()=>guard.expect()??(ids.every(candidate=>JSON.stringify(scene.regions?.get(candidate)?.toObject(true)??null)===verified)?null:"the placed obstacle Region was edited during the put-down")}:guard;
    try{if(ids.length)await deleteRegions(scene,ids,unchanged);}catch(error){if(error instanceof TransferStopped)return error.message;}
    return "";
  };
  // A put-down that ends unfinished drops its destination once no placed
  // copy of it is left, so the obstacle can be handled again.
  const unplace=async error=>{
    try{await rollBack("put-down",{[entry.id]:{...entry,placing}},{[entry.id]:entry});}
    catch(rollback){error.message+=`; the GM's stored copy still records the put-down (${rollback.message.replace(/\.$/,"")}), so the GM must check it`;}
    throw error;
  };
  if(sourceBack(entry,scene))return unplace(new Error(SOURCE_BACK));
  let failure,created;
  // Creation gets its own copy: a hook editing the request in place can't
  // change what the result is checked against.
  try{created=await createRegion(scene,{...structuredClone(placing.data),_id:placing.id},guard);}catch(error){if(error instanceof TransferStopped)throw error;failure=error;}
  const ids=[...new Set([...(created??[]).map(region=>region?.id).filter(Boolean),...placedRegions(entry.id,[scene]).map(region=>region.id),...(scene.regions?.get(placing.id)?[placing.id]:[])])];
  const id=ids[0],document=id&&scene.regions?.get(id);
  const undo=async(error,leftover)=>{
    const stopped=await remove(leftover);
    if(stopped)throw new Error(`${error.message.replace(/\.$/,"")}; ${stopped.replace(/^The/,"the").replace(/\.$/,"")}, so the placed copy was left for the active GM to check against this character's carried obstacle`);
    if(leftover.some(candidate=>scene.regions?.get(candidate)))throw new Error(`${error.message.replace(/\.$/,"")}, and the placed copy was not removed, so the GM must remove it`);
    return unplace(error);
  };
  // The persisted Region must be the one asked for: obstacle terrain, its
  // transfer marker and the expected shape, in the carrier's reach.
  // A check that throws is rolled back like one that fails.
  const placed=checked(()=>{
    const persisted=document?.toObject(true);
    if(ids.length!==1||id!==placing.id||!document||persisted.flags?.[ID]?.terrain?.kind!=="obstacle"||persisted.flags?.[ID]?.placedFrom!==entry.id||!shapesEquivalent(persisted.shapes,placing.data.shapes)||!placedConfigMatches(persisted,placing.data)||!reachableObstacles(token,tokenPose).some(candidate=>candidate.id===id))return failure?.message??"The obstacle Region was not placed on the carrier's square";
    verified=JSON.stringify(persisted);
  });
  if(placed)return undo(placed,ids);
  // The counter may have moved, been removed or changed hands meanwhile: the
  // placement recomputed from it now must still be the one made.
  const moved=checked(()=>{
    const counter=scene.tokens?.get?.(token.id),now=counter?.actor?.uuid===actor.uuid?tokenPose(counter):null;
    const expected=now&&placedObstacleData(entry,counter,{x:now.pose.x*now.scale,y:now.pose.y*now.scale},now.scale);
    if(!expected||!shapesEquivalent(expected.shapes,placing.data.shapes)||JSON.stringify(expected.elevation??null)!==JSON.stringify(placing.data.elevation??null)||JSON.stringify(expected.levels??null)!==JSON.stringify(placing.data.levels??null))return "The character moved during the put-down";
  });
  if(moved)return undo(moved,[id]);
  if(sourceBack(entry,scene))return undo(new Error(SOURCE_BACK),[id]);
  try{await consume();}
  catch(error){
    if(error instanceof TransferStopped)throw new Error(`${error.message}; the placed obstacle Region was left for the active GM to check against this character's carried obstacle`);
    const stopped=await remove([id]);
    if(stopped)throw new Error(`${error.message.replace(/\.$/,"")}; ${stopped.replace(/^The/,"the").replace(/\.$/,"")}, so the placed copy was left for the active GM to check against this character's carried obstacle`);
    if(scene.regions?.get(id))throw new Error(`${error.message}; the placed obstacle Region was not removed, so the GM must remove one copy`);
    return unplace(error);
  }
  return `${actor.name}: put down ${entry.name||"the obstacle"} on the carrier's square.${await clearCarrier(actor,guard,entry.id)}`;
}

// Clears the mirrored record and any pending obstacle operation; returns a
// note when that write didn't save (the store already says nothing is held).
// The guard is the caller's: the write only happens while it still holds.
async function clearCarrier(actor,guard,recordId) {
  const live=obstacleOperation(actor),mirror=actor.system.personalOperation,seen=actor.system.carriedObstacle?.id;
  const unchanged={...guard,expect:()=>guard.expect?.()??(carriedEntry(actor,{gm:true})?"another obstacle was given to this character":![recordId,undefined,seen].includes(actor.system.carriedObstacle?.id)||JSON.stringify(obstacleOperation(actor))!==JSON.stringify(live)?"the character's record changed":null)};
  const pending=mirror?.kind==="obstacleCarry"&&!(live&&live.attempt===mirror.attempt);
  const operationCleared=document=>!pending||document.system.personalOperation?.kind!=="obstacleCarry";
  let failure;
  try{await confirmedUpdate(actor,{"system.carriedObstacle":replace({}),...(pending?{"system.personalOperation":replace({})}:{})},document=>carriedSaved({})(document)&&operationCleared(document),"The character's obstacle record",unchanged);return "";}
  catch(error){failure=error;}
  if(failure instanceof TransferStopped)return ` ${failure.message.replace(/\.$/,"")}; the character's record was left for the active GM to clear.`;
  const notes=[];
  if(!carriedSaved({})(actor))notes.push(`${failure.message.replace(/\.$/,"")}; put it down again to clear the character's record`);
  if(!operationCleared(actor))notes.push("The character's pending obstacle action was not cleared; it is cancelled when next checked");
  return notes.length?` ${notes.join(". ")}.`:"";
}

export async function obstacleAction(actor,action,payload,state,user,{tokenFor,tokenPose,assertMovementComplete}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to handle an obstacle.");
  if(action==="cancelObstaclePickUp")return cancelInterruptedPickUp(actor,payload,user);
  if(action==="adoptCarriedObstacle")return adoptCarriedObstacle(actor,payload,user);
  if(action==="reconcileObstaclePutDown")return reconcileOrphanedPutDown(actor,payload,user);
  if(state.active&&payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const kind=action==="pickUpObstacle"?"pickUp":"putDown";
  // The GM may set down an obstacle held by a carrier who can no longer act.
  const gmRelease=kind==="putDown"&&user.isGM&&payload.release===true;
  const entry=carriedEntry(actor,{gm:user.isGM}),system=authoritative(actor,entry);
  // A retry of an interrupted pick-up: by its carrier, or by the GM for an
  // orphaned copy, whose carrier is then rebound to this character.
  // The GM can also take over an orphaned reservation found by its source
  // Region, when the recreated carrier has no record of it.
  // On the named counter's scene, once it is checked to be this character's.
  const requested=kind==="pickUp"&&user.isGM&&!entry&&payload.tokenUuid?globalThis.foundry?.utils?.fromUuidSync?.(payload.tokenUuid):null;
  if(kind==="pickUp"&&user.isGM&&!entry&&payload.tokenUuid&&(requested?.documentName!=="Token"||requested.actor?.uuid!==actor.uuid))throw new Error("Select this character's owned scene token first.");
  const lookupScene=requested?.parent??correctionScene(actor);
  const orphanReservation=kind==="pickUp"&&user.isGM&&!entry?Object.values(carriedStore()).find(candidate=>candidate?.from?.region===payload.regionId&&candidate.from.scene===lookupScene?.id&&!globalThis.foundry?.utils?.fromUuidSync?.(candidate.carrier)&&sceneById(candidate.from.scene)?.regions?.get(payload.regionId))??null:null;
  const resumable=kind==="pickUp"&&entry&&entry.from?.region===payload.regionId&&sceneById(entry.from.scene)?.regions?.get(payload.regionId)?entry:orphanReservation;
  // Snapshot with the eligibility check; scheduling writes only over it.
  const key=OPERATION+actor.uuid,checkedOperation=rawStore()[key]??null;
  if(gmRelease) {
    if(!carryingObstacle(system))throw new Error("This character is not carrying an obstacle.");
    if(controlsAvailable(actor.system)&&actor.system.onFoot!==false)throw new Error("Only a carrier who can't act is released by the GM; the carrier puts it down.");
    if(actor.system.onFoot===false)throw new Error("Place this character's counter on foot before setting the obstacle down.");
  } else {
    // The GM's record, not the owner-editable mirror, says what is pending.
    if(state.active&&obstacleOperation(actor)?.committed===true&&obstacleOperation(actor).encounter===state.id)throw new Error("Finish the pending action before handling an obstacle.");
    // A retry of an interrupted pick-up isn't refused as already carrying.
    const resuming=Boolean(resumable);
    const refusal=obstacleHandlingRefusal({system:resuming?{...actor.system,carriedObstacle:{}}:system,state,participant:state.active&&state.participants.includes(actor.uuid),action:kind});
    if(refusal)throw new Error(refusal);
    if(state.active)await assertMovementComplete(state);
  }
  const token=await tokenFor(actor,payload.tokenUuid,user);
  if(!userCanViewScene(token.parent,user))throw new Error(SCENE_NOT_VISIBLE);
  if(state.active&&!onEncounterScene(token))throw new Error(OFF_ENCOUNTER_SCENE);
  const region=kind==="pickUp"?reachableRegion(token,payload.regionId,tokenPose,actor,resumable?.id):null;
  if(kind==="putDown"&&!entry) {
    // Cleared only while this character still has no stored copy of its own
    // and mirrors the same id; another live carrier's copy of that id (a
    // duplicated character) is left alone.
    const mirroredId=actor.system.carriedObstacle?.id;
    const unbacked=guardOf("put-down",()=>!carriedEntry(actor,{gm:user.isGM})&&actor.system.carriedObstacle?.id===mirroredId?null:"this character's carried obstacle changed during the put-down");
    if(placedRegions(actor.system.carriedObstacle?.id,game.scenes?.contents??[token.parent]).length)return `${actor.name}: the obstacle was already put down.${await clearCarrier(actor,unbacked,mirroredId)}`;
    if(user.isGM)return `${actor.name}: no stored obstacle matches this character's record, so the record was cleared. Recreate the obstacle if it should still exist.${await clearCarrier(actor,unbacked,mirroredId)}`;
    throw new Error(`${MISSING_RECORD}.`);
  }
  if(kind==="putDown"&&sourceBack(entry,token.parent))throw new Error(SOURCE_BACK);
  // Recovering an orphaned copy (a GM correction) and finishing an
  // interrupted pick-up complete at once.
  const resumed=resumable&&resumable.from?.scene===token.parent.id?resumable:null;
  const placedBefore=kind==="putDown"&&entry&&entryPlacements(entry,game.scenes?.contents??[token.parent]).length>0;
  if(!state.active||gmRelease||kind==="putDown"&&orphaned(actor,entry)||resumed||placedBefore) {
    // A put-down ends, with the copy, only the operation checked above: one a
    // GM release overrides, or one left from an earlier encounter.
    const superseded=gmRelease||checkedOperation&&!(state.active&&checkedOperation.committed===true&&checkedOperation.encounter===state.id);
    const attempt={original:checkedOperation,endOperation:superseded?checkedOperation:null};
    return kind==="pickUp"?completePickUp(actor,token,region,tokenPose,resumed,attempt):completePutDown(actor,token,tokenPose,entry,attempt);
  }
  const start=phaseStamp(state),operation=Object.freeze({kind:"obstacleCarry",action:kind,owner:actor.uuid,user:user.id,encounter:state.id,scene:token.parent.id,token:token.id,attempt:foundry.utils.randomID(),region:region?.id??"",entry:kind==="putDown"?entry.id:"",start,at:start+OBSTACLE_HANDLING_PHASES});
  // Saved uncommitted first, and committed only once the character's mirror
  // and pace are saved, so a command that fails can never run later.
  const uncommitted={...operation,committed:false},guard=tracked("obstacle command",key,checkedOperation);
  const previous={operation:structuredClone(actor.system.personalOperation??{}),pace:actor.system.pedestrian?.pace};
  // Both the mirror and the stationary pace must persist; each is checked
  // and, if this command fails, restored on its own.
  const mirrored=document=>JSON.stringify(document.system.personalOperation??{})===JSON.stringify(operation);
  const stationary=document=>document.system.pedestrian?.pace==="stationary";
  let sent=uncommitted;
  try{
    await writeOperation(actor,uncommitted,guard);
    await confirmedUpdate(actor,{"system.personalOperation":replace(operation),"system.pedestrian.pace":"stationary"},document=>mirrored(document)&&stationary(document),"The obstacle action",guard);
    sent={...operation,committed:true};
    await writeOperation(actor,sent,guard);
  }catch(error){
    // Without authority nothing more is changed; the uncommitted record and
    // any mirror are discarded by the active GM when next checked.
    if(!primaryGM())throw error;
    // This attempt's own record (as sent or as a hook saved it) goes back.
    let note="";
    const wrote=JSON.stringify(rawStore()[key]??null)===JSON.stringify(uncommitted)?uncommitted:sent;
    try{await rollBack("obstacle command",{[key]:wrote},{[key]:checkedOperation},error);}
    catch(rollback){
      // A record of this attempt (however a hook changed it) is still ended.
      const seen=rawStore()[key]??null;
      if(rollback instanceof TransferStopped&&seen?.attempt===operation.attempt)try{await rollBack("obstacle command",{[key]:seen},{[key]:checkedOperation});rollback=null;}catch(again){rollback=again;}
      if(rollback&&(seen?.attempt===operation.attempt||!(rollback instanceof TransferStopped)))note=`; its GM record could not be removed (${rollback.message.replace(/\.$/,"")}) and may still run, so cancel it as the GM`;
    }
    const restoreMirror=mirrored(actor),restorePace=Boolean(previous.pace)&&previous.pace!=="stationary"&&stationary(actor);
    // Put back only what this command wrote, while it is still there.
    const unchanged=guardOf("obstacle command",()=>(!restoreMirror||mirrored(actor))&&(!restorePace||stationary(actor))?null:"the character's record changed during the obstacle command");
    if(restoreMirror||restorePace) {
      const changes={...(restoreMirror?{"system.personalOperation":replace(previous.operation)}:{}),...(restorePace?{"system.pedestrian.pace":previous.pace}:{})};
      try{await confirmedUpdate(actor,changes,document=>(!restoreMirror||JSON.stringify(document.system.personalOperation??{})===JSON.stringify(previous.operation))&&(!restorePace||document.system.pedestrian?.pace===previous.pace),"The character's previous action",unchanged);}
      catch{
        // A mirror with no committed GM record is cleared at the next phase;
        // a pace that didn't come back is reported.
        if(restorePace&&actor.system.pedestrian?.pace!==previous.pace)throw new Error(`${error.message.replace(/\.$/,"")}; the character's previous pace (${previous.pace}) was not restored${note}.`);
      }
    }
    throw note?new Error(`${error.message.replace(/\.$/,"")}${note}.`):error;
  }
  return `${actor.name}: ${kind==="pickUp"?`picking up ${region.name}`:"putting the obstacle down"}; completes in ${OBSTACLE_HANDLING_PHASES} phases (one turn).`;
}

// Runs every authorised obstacle operation from the GM's record, whatever the
// characters' mirrors now say, and clears mirrors of `people` that no record
// backs. Each character is handled once per call, so an operation runs at
// most once a phase. An operation whose character is gone is dropped.
// Returns the reports.
export async function finishRecordedObstacleOperations(state,{reset=false,tokenPose,people=[]}={}) {
  const reports=[],known=new Map(people.filter(person=>person?.system?.personalOperation?.kind==="obstacleCarry").map(person=>[person.uuid,person]));
  for(const uuid of new Set([...obstacleOperationCarriers(),...known.keys()])) {
    // Operations are only consumed by the primary GM; the rest wait for it.
    if(!primaryGM()){reports.push("The active GM changed; the remaining obstacle actions are left for the active GM.");break;}
    const actor=known.get(uuid)??await fromUuid(uuid);
    if(!actor){try{await writeStoreKey(OPERATION+uuid,null,"The GM's obstacle-operation record was not saved",tracked("phase",OPERATION+uuid,rawStore()[OPERATION+uuid]));}catch(error){reports.push(`${error.message.replace(/\.$/,"")}; a departed character's obstacle operation is cleared when next checked.`);}continue;}
    const report=await finishObstacleHandling(actor,state,{reset,tokenPose});
    if(report)reports.push(report);
  }
  return reports;
}

// Completes or cancels a pending pick-up or put-down when its turn has passed.
export async function finishObstacleHandling(actor,state,{reset=false,tokenPose}={}) {
  const operation=obstacleOperation(actor),mirror=actor.system.personalOperation?.kind==="obstacleCarry";
  // Every write here expects the GM's operation record as this check found
  // it (and, once consumed, still empty), so a newer operation saved
  // meanwhile, or by a new primary GM, is never removed or its mirror erased.
  const guard=tracked("phase",OPERATION+actor.uuid,operation);
  const clearMirror=async report=>{
    try{if(actor.system.personalOperation?.kind==="obstacleCarry")await confirmedUpdate(actor,{"system.personalOperation":replace({})},document=>!document.system.personalOperation?.kind,"The finished obstacle action",guard);}
    catch(error){report+=error instanceof TransferStopped?` ${error.message.replace(/\.$/,"")}; the character's pending action was left as it is.`:` ${error.message.replace(/\.$/,"")}; it is cleared at the next phase.`;}
    return report;
  };
  if(!operation) {
    // A mirror with no GM record was never authorised: clear it.
    if(!mirror)return;
    return clearMirror(`${actor.name}: obstacle handling cancelled; the GM has no record of it.`);
  }
  // An operation whose command failed before committing never runs.
  if(operation.committed!==true) {
    let report=`${actor.name}: obstacle handling cancelled; its command didn't finish.`;
    try{await writeOperation(actor,null,guard);}
    catch(error){
      if(error instanceof TransferStopped)return `${actor.name}: obstacle handling left for the active GM; ${error.reason}.`;
      report+=` ${error.message.replace(/\.$/,"")}; it is discarded when next checked.`;
    }
    return clearMirror(report);
  }
  if(!reset&&operation.encounter===state.id&&operation.at>phaseStamp(state))return;
  // The GM's record is consumed before the operation runs, so it runs at
  // most once: if that write fails nothing happens and it is tried again
  // when next checked; once it succeeds, a cancellation or a failed later
  // write can never leave it to run again.
  try{await writeOperation(actor,null,guard);}
  catch(error){
    if(error instanceof TransferStopped)return `${actor.name}: obstacle ${operation.action==="pickUp"?"pick-up":"put-down"} left for the active GM; ${error.reason}.`;
    return `${actor.name}: obstacle ${operation.action==="pickUp"?"pick-up":"put-down"} waits; ${error.message.replace(/\.$/,"")}, so it is tried again when next checked.`;}
  let report;
  try{
    if(reset||operation.encounter!==state.id)throw new Error("unfinished obstacle handling cleared for a new encounter");
    if(!controlsAvailable(actor.system)||actor.system.onFoot===false)throw new Error("the character can no longer act");
    if(actor.system.pedestrian?.prone)throw new Error("the character is prone");
    if(!state.participants?.includes(actor.uuid))throw new Error("the character is no longer in the encounter");
    const token=globalThis.game?.scenes?.get?.(operation.scene)?.tokens?.get(operation.token)??actor.getActiveTokens(false,true).find(candidate=>candidate.parent?.id===operation.scene&&candidate.id===operation.token);
    if(token&&token.actor?.uuid!==actor.uuid)throw new Error("the character's counter is no longer on that scene");
    if(!token)throw new Error("the character's counter is no longer on that scene");
    // The counter, and so the Region it picks up or the square it puts down
    // on, must be on the scene the encounter runs on (see OFF_ENCOUNTER_SCENE).
    if(!onEncounterScene(token))throw new Error("the character's counter isn't on the scene the encounter is running on");
    // The player who asked must still own the character and see its scene.
    const requester=globalThis.game?.users?.get?.(operation.user);
    if(!requester||!actor.testUserPermission(requester,"OWNER"))throw new Error("the user who asked for it no longer owns the character");
    if(!userCanViewScene(token.parent,requester))throw new Error("the user who asked for it can no longer view that scene");
    if(operation.action==="pickUp") {
      // The GM's store, not the owner-editable mirror, says what is carried.
      if(carriedEntry(actor))throw new Error("the character is already carrying an obstacle");
      report=await completePickUp(actor,token,reachableRegion(token,operation.region,tokenPose,actor),tokenPose);
    } else {
      const entry=carriedEntry(actor);
      if(!entry)throw new Error("the character is no longer carrying an obstacle");
      // Only the obstacle the command named is put down.
      if(typeof operation.entry!=="string"||!operation.entry)throw new Error("the command was saved by an earlier version without the obstacle it names, so put it down again");
      if(entry.id!==operation.entry)throw new Error("the character now carries a different obstacle");
      report=await completePutDown(actor,token,tokenPose,entry);
    }
  }catch(error){report=`${actor.name}: obstacle ${operation.action==="pickUp"?"pick-up":"put-down"} cancelled; ${error.message.replace(/\.$/,"")}.`;}
  return clearMirror(report);
}
