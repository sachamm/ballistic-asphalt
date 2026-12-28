// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 23 obstacle handling on scene terrain Regions. A pick-up stores a
// sanitised copy in a GM-only setting, records it on the carrier and removes
// the Region; a put-down recreates it on the carrier's square. Every write is
// read back, and a failure undoes only what persisted.
import {carryingObstacle,obstacleHandlingRefusal,obstacleSquare,obstacleInReach,obstacleRegionData,placedOutline,shapesCenteredAt,shapesEquivalent,placedConfigMatches,putDownRefusal,obstacleCarryable,carriedRegionLoss,NO_CARRIED_RECORD,obstacleHandlingPhases} from "../rules/obstacle-carrying.mjs";
import {conscious,controlsAvailable} from "../rules/personal-effects.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";
import {userCanViewScene,SCENE_NOT_VISIBLE} from "./scene-access.mjs";
import {privateFailure} from "./gm-notice.mjs";
import {encounterSceneId,encounterCounters,countersOn} from "./encounter-scene.mjs";

const ID="ballistic-asphalt";
export const CARRIED_OBSTACLES="carriedObstacles";
// During an encounter obstacles are handled only on the scene it runs on
// (encounterSceneId, #158): the scene recorded at its start, or for an
// encounter saved without one, the primary GM's viewed scene. Every client
// reads it the same way, so a sheet agrees with the command.
export const OFF_ENCOUNTER_SCENE="This counter isn't on the scene the encounter is running on. Use the character's counter on that scene to handle an obstacle.";
export {encounterSceneId};
const onEncounterScene=(token,state)=>Boolean(token?.parent?.id)&&token.parent.id===encounterSceneId(state);
// During an encounter, obstacles are handled only through a counter on its
// scene; the command and the sheet's availability both use this.
export const offEncounterScene=(token,state)=>Boolean(state?.active)&&!onEncounterScene(token,state);
// Shared with the sheet, so it explains the refusal the command gives.
export const RESUME_ON_OTHER_SCENE="This character's interrupted pick-up is of an obstacle on another scene; finish or cancel it there first.";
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
// null while the expected state holds, or the reason it doesn't. Transfers
// build theirs with tracked(), GM corrections with correctionWrite(). A test
// checks that no write in this file bypasses the guard.
class TransferStopped extends Error {
  constructor(what,reason,orphaned=false){super(`The ${what} stopped: ${reason}`);this.reason=reason;this.orphaned=orphaned;}
}
// How a rollback's TransferStopped reads: `kept` says what was left as it was.
const stoppedNote=(stop,kept)=>stop.orphaned?`the GM's records were put back, but ${stop.reason}`:`${kept}, because ${stop.reason}`;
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
// The guard of every transfer write: the stored value at `key` starts at
// `initial` and moves with the transfer's own writes to it, and the carrier
// holds no other stored obstacle, and `holds` (a GM takeover's conditions)
// still returns null.
const holdsOther=(carrier,key)=>Object.values(carriedStore()).some(other=>other?.carrier===carrier&&other.id!==key);
// Whether another stored copy was picked up from one of these source or
// placed Regions (scene and Region id) since `prior`, the store as it was
// before the write; saving `key` again would duplicate it. A copy that
// already came from there (by scene and Region id, whatever else of its
// source changed) is not a new pick-up.
const sourceOf=from=>from?.scene&&from.region?`${from.scene}/${from.region}`:null;
const twinsOf=(key,prior,...refs)=>{refs=refs.filter(ref=>ref?.region??ref?.id);return refs.length?Object.values(carriedStore()).filter(other=>other?.id!==key&&sourceOf(prior?.[other.id]?.from)!==sourceOf(other.from)&&refs.some(ref=>other?.from?.scene===ref.scene&&other.from.region===(ref.region??ref.id))):[];};
const twinned=(key,prior,...refs)=>twinsOf(key,prior,...refs).length>0;
function tracked(what,key,initial,carrier,holds=()=>null) {
  let expected=JSON.stringify(initial??null);
  return {what,expect:()=>JSON.stringify(rawStore()[key]??null)!==expected?`the GM's record of this obstacle changed during the ${what}`:holdsOther(carrier,key)?`another obstacle was given to this character during the ${what}`:holds(),moved:changes=>{if(key in changes)expected=JSON.stringify(changes[key]??null);}};
}

// Tolerates an error raised after the change persisted (for example by a
// hook); the read-back decides. A guard refusal is passed on as it is.
async function confirmedUpdate(document,changes,saved,label,guard) {
  let failure;
  try{await guardedWrite(guard,()=>WRITE.actor(document,changes));}catch(error){if(error instanceof TransferStopped)throw error;failure=error;}
  if(saved(document))return;
  throw failure?privateFailure(failure,`${label} was not saved`):new Error(`${label} was not saved`);
}
// The one way this module clears a character's field. `clears` maps each path
// to the value it must still hold (or a test of it), compared inside the
// guarded write, after every await, so a newer value saved meanwhile is kept
// rather than erased. `set` holds changes written with the clears. Throws as
// confirmedUpdate does when `saved(document,result)` fails on the read-back
// (by default, when a field it cleared didn't stay cleared); the error carries
// the result. Returns {cleared, kept, unsaved, prior}: the paths cleared,
// those left because they changed, those cleared that didn't persist, and
// what each cleared path held at the write.
const fieldAt=(document,path)=>path.split(".").reduce((value,key)=>value?.[key],document);
const stillAs=(document,path,expected)=>typeof expected==="function"?Boolean(expected(fieldAt(document,path))):JSON.stringify(fieldAt(document,path)??null)===JSON.stringify(expected??null);
async function clearIfUnchanged(document,clears,{set={},saved=(current,result)=>!result.unsaved.length,label,guard}) {
  let cleared=[],prior={},failure;
  try{await guardedWrite(guard,()=>{
    cleared=Object.entries(clears).filter(([path,expected])=>stillAs(document,path,expected)).map(([path])=>path);
    prior=Object.fromEntries(cleared.map(path=>[path,structuredClone(fieldAt(document,path)??{})]));
    const changes={...set,...Object.fromEntries(cleared.map(path=>[path,replace({})]))};
    return Object.keys(changes).length?WRITE.actor(document,changes):undefined;
  });}catch(error){if(error instanceof TransferStopped)throw error;failure=error;}
  const result={cleared,prior,kept:Object.keys(clears).filter(path=>!cleared.includes(path)),unsaved:cleared.filter(path=>Object.keys(fieldAt(document,path)??{}).length>0)};
  if(saved(document,result))return result;
  const error=failure?privateFailure(failure,`${label} was not saved`):new Error(`${label} was not saved`);error.result=result;throw error;
}
// What a correction left on the character, and how the GM clears it: a
// pending action that still shows is cleared at the next phase, and only then
// can Put down as GM clear a record that still names the copy. A character
// holding another stored obstacle has its record repaired instead.
// Giving an orphaned copy to a character and repairing a record are advised
// through these two helpers; the repair only while orphanHolds("repair") allows it.
const ADOPT_LATER="the GM can give it to a character with adoptCarriedObstacle";
const repairAdvice=(actor,held)=>{const why=orphanHolds(held,"repair",actor,correctionScene(actor));return why?`the GM must check it, as no repair is offered because ${why}`:`repair the record with adoptCarriedObstacle for ${held.id}`;};
// How the GM clears a character's record of `id` that no stored copy of its
// own backs, or null for Put down as GM. That put-down clears a record only
// when no stored copy is reached through it: one whose carrier is gone is put
// down through this character instead (refused once its source is back), so
// the correction the sheet offers for it is named, or a check when none is.
const RECORD_REMEDIES={
  cancel:id=>`cancel the interrupted pick-up of it with cancelObstaclePickUp for ${id}`,
  reconcile:id=>`finish the orphaned put-down of it with reconcileObstaclePutDown for ${id}`,
  adopt:id=>`give it to this character with adoptCarriedObstacle for ${id}`
};
export function recordRemedy(actor,id,scene=correctionScene(actor)) {
  const stored=carriedStore()[id];
  if(!stored||stored.carrier===actor.uuid||!carrierGone(stored))return null;
  const offered=obstacleCorrections(actor,scene).find(fix=>fix.entryId===id);
  return offered?RECORD_REMEDIES[offered.mode](id):`check it, as no correction of ${id} is offered`;
}
function leftOnCharacter(actor,recordId,pendingOf) {
  const record=Boolean(recordId)&&actor.system.carriedObstacle?.id===recordId,operation=Boolean(pendingOf?.(actor.system.personalOperation)),held=carriedEntry(actor,{gm:true});
  if(record&&held&&held.id!==recordId)return `the character's record still names it while the character holds ${held.name||"another obstacle"} (${held.id}); ${repairAdvice(actor,held)}${operation?", and its pending action is cleared at the next phase":""}`;
  const remedy=record?recordRemedy(actor,recordId):null;
  if(record&&operation)return `the character's record still names it and its pending action still shows; the pending action is cleared at the next phase, then ${remedy?`the GM must ${remedy}`:"use Put down as GM to clear the record"}`;
  if(record)return `the character's record still names it; ${remedy?`the GM must ${remedy}`:"use Put down as GM to clear it"}`;
  return operation?"its pending action still shows and is cleared at the next phase":"";
}

// The GM-only record of carried obstacles, keyed by record id. Each entry
// names its carrier's UUID, the sanitised Region (`region`) and where it was
// picked up (`from`: scene, Region id, elevation, level and grid scale); a
// put-down in progress adds its saved destination (`placing`). The store,
// not the owner-editable actor field, is the authority on what a character
// carries; the actor field mirrors it for display and the movement and weapon
// limits. The same setting also holds each authorised obstacle operation
// under "operation:<carrier UUID>"; the character's personalOperation only
// mirrors it, so editing that mirror can't create, shorten or complete an
// operation. (Other personal operations have their own records: personal-operations.mjs.)
const OPERATION="operation:";
// Every read of the setting comes through here, including each write's read-back:
// a failed read's own text goes to the GM's notice (issue #190).
const rawStore=()=>{
  let store;
  try{store=game.settings.get(ID,CARRIED_OBSTACLES);}catch(error){throw privateFailure(error,"The GM's carried-obstacle records could not be read");}
  return structuredClone(store??{});
};
const carriedStore=()=>Object.fromEntries(Object.entries(rawStore()).filter(([key])=>!key.startsWith(OPERATION)));
// Writes several keys in one setting update, then reads all of them back.
// A guard tracking one of these keys then expects the written value.
async function writeStoreKeys(changes,label,guard) {
  const store=rawStore();
  for(const [key,value] of Object.entries(changes))if(value)store[key]=structuredClone(value);else delete store[key];
  let failure;
  try{await guardedWrite(guard,()=>WRITE.store(store));}catch(error){if(error instanceof TransferStopped)throw error;failure=error;}
  const after=rawStore();
  if(Object.entries(changes).some(([key,value])=>JSON.stringify(after[key]??null)!==JSON.stringify(value??null))){const error=failure?privateFailure(failure,label):new Error(label);error.submitted=store;throw error;}
  guard.moved?.(changes);
}
// The one compare-and-swap rollback of a store write: each key written in
// `changes` goes back to its `before` value only while it still holds what
// this attempt wrote, or, after a failed write (`error.submitted`), what a
// hook altered that request to. A key already at its `before` value needs
// nothing. Any other value, say a GM correction saved meanwhile, is kept;
// once the rest is restored, a TransferStopped reports the conflict. Region
// removals get the same treatment in completePutDown's remove(). An entry is
// not put back while another stored copy was picked up from its source or
// placed Region since `prior` (twinned), which would duplicate it, nor then an
// operation of the same write. A key a hook
// deleted from the failed request counts as submitted. An entry whose carrier
// now holds another obstacle goes back without a carrier (ADOPT_LATER).
async function rollBack(what,changes,before,error=null,prior=null) {
  const holds=(key,value)=>JSON.stringify(rawStore()[key]??null)===JSON.stringify(value??null);
  // Only a missing entry can duplicate one; reverting a stored one can't.
  const twin=key=>!rawStore()[key]&&twinned(key,prior,before[key]?.from,before[key]?.placing);
  const own=key=>!holds(key,before[key])&&(holds(key,changes[key])||Boolean(error?.submitted)&&(key in error.submitted?holds(key,error.submitted[key]):!rawStore()[key]))&&!twin(key)&&!(key.startsWith(OPERATION)&&Object.keys(changes).some(twin));
  const conflict=Object.keys(changes).some(twin)?`another character picked up this obstacle's Region during the ${what}`:`the GM's record of this obstacle changed during the ${what}`,keys=Object.keys(changes).filter(own);
  const orphan=key=>Boolean(before[key]?.carrier)&&!carrierGone(before[key])&&holdsOther(before[key].carrier,key),orphans=keys.filter(orphan);
  if(keys.length)await writeStoreKeys(Object.fromEntries(keys.map(key=>[key,orphans.includes(key)?{...before[key],carrier:""}:before[key]??null])),"The GM's records were not put back",guardOf(what,()=>keys.every(key=>own(key)&&orphan(key)===orphans.includes(key))?null:conflict));
  if(Object.keys(changes).some(key=>!keys.includes(key)&&!holds(key,before[key])))throw new TransferStopped(what,conflict);
  if(orphans.length)throw new TransferStopped(what,`its carrier now holds another obstacle, so ${orphans.map(key=>`${before[key].name} (${key})`).join(", ")} went back without a carrier; ${ADOPT_LATER}`,true);
}
const writeStoreKey=(key,value,label,guard)=>writeStoreKeys({[key]:value},label,guard);
// The authorised pending obstacle operation for this character, or null.
export const obstacleOperation=actor=>rawStore()[OPERATION+actor.uuid]??null;
// Whether the mirror shows an operation saved after `startAttempt` (kept).
const newerMirror=(actor,startAttempt)=>{const live=obstacleOperation(actor),mirror=actor.system.personalOperation;return Boolean(live)&&live.attempt!==startAttempt&&mirror?.kind==="obstacleCarry"&&mirror.attempt===live.attempt;};
const writeOperation=(actor,operation,guard)=>writeStoreKey(OPERATION+actor.uuid,operation,"The GM's obstacle-operation record was not saved",guard);
// Carriers with an authorised pending obstacle operation.
export const obstacleOperationCarriers=()=>Object.keys(rawStore()).filter(key=>key.startsWith(OPERATION)).map(key=>key.slice(OPERATION.length));
// The carrier's entry; the GM also reaches an orphaned entry through the
// actor's mirrored id, never a live carrier's entry through another actor.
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
  if(source)return {entry,resume:{id:source.id,name:source.name||entry.name,scene:entry.from.scene}};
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
// configuration), saved from the stored copy as it still is. Recovery
// consumes the stored copy only for such a Region; a placement without a
// saved destination can't be verified, so it is left for the GM.
function placementMatches(region,entry) {
  const source=region.toObject(true),data=entry.placing?.data;
  if(!data||!placingCurrent(entry)||source.flags?.[ID]?.terrain?.kind!=="obstacle"||source.flags?.[ID]?.placedFrom!==entry.id)return false;
  return region.id===entry.placing.id&&region.parent?.id===entry.placing.scene&&placedConfigMatches(source,data)&&shapesEquivalent(source.shapes,data.shapes);
}

// Movable obstacle Regions overlapping the token's or an adjacent square.
export function reachableObstacles(token,tokenPose) {
  const shape=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),shape.scale);
  return regions.filter(region=>obstacleCarryable(region)&&obstacleInReach(shape.pose,region.points));
}

const sceneById=id=>globalThis.game?.scenes?.get?.(id)??(globalThis.canvas?.scene?.id===id?globalThis.canvas.scene:null);
// A stored copy whose pick-up never removed its source Region.
const unfinishedPickUp=(scene,regionId)=>Object.values(carriedStore()).find(entry=>entry?.from?.scene===scene?.id&&entry.from.region===regionId)??null;
const UNFINISHED_PUT_DOWN="This obstacle's last put-down isn't finished; its carrier must put it down again first.";
const ORPHANED_PUT_DOWN="This obstacle's last put-down isn't finished and its carrier no longer exists; the GM must finish the orphaned put-down with reconcileObstaclePutDown, or remove this Region if it no longer matches the stored obstacle.";
const OTHER_PICK_UP="Another character's pick-up of this obstacle isn't finished; that character must pick it up again first.";
const ORPHANED_PICK_UP="Another character's pick-up of this obstacle isn't finished and that character no longer exists; the GM can take it over by picking it up through a character, or cancel it with cancelObstaclePickUp.";

// Transfer and data-loss refusals shared by the pick-up and the sheet's list.
const carrierGone=entry=>!globalThis.foundry?.utils?.fromUuidSync?.(entry.carrier);
// A stored obstacle copy (not an operation record) whose carrier is gone or
// was cleared (""): the orphan the GM's corrections are offered for, so the
// sheet refresh uses this same test.
export const orphanedEntry=entry=>Boolean(entry?.id)&&!("owner" in entry)&&carrierGone(entry);
// A departed carrier's pending operation on this copy ({key: record} or {}),
// ended with any recovery of the copy by another character; others stay.
const formerOperation=(entry,actor)=>{const key=OPERATION+entry?.carrier,live=rawStore()[key];return entry&&entry.carrier!==actor.uuid&&carrierGone(entry)&&live?.kind==="obstacleCarry"&&(live.entry===entry.id||live.region===entry.from?.region&&live.scene===entry.from?.scene)?{[key]:live}:{};};
// Whether the GM record a mirrored operation copies is gone or still that
// attempt; a newer one saved meanwhile means the old mirror is not restored.
const notSuperseded=(operation,actor)=>[operation?.owner,actor?.uuid].every(owner=>{const live=rawStore()[OPERATION+owner];return !live||live.attempt===operation?.attempt;});
// Tests a mirror for being a recreated carrier's copy of that operation (the
// same attempt); applied when the mirror is cleared, not before.
const copyOf=former=>{const live=Object.values(former)[0];return mirror=>Boolean(live)&&mirror?.kind==="obstacleCarry"&&mirror.owner===live.owner&&mirror.attempt===live.attempt;};
const ended=records=>Object.fromEntries(Object.keys(records).map(key=>[key,null]));
const stillHeld=records=>Object.entries(records).every(([key,value])=>JSON.stringify(rawStore()[key]??null)===JSON.stringify(value));
// Whether a reservation may be taken over: its carrier is gone and it could be
// cancelled (orphanHolds), so the GM's choices and the takeover agree.
const takeable=(entry,actor,scene)=>carrierGone(entry)&&!orphanHolds(entry,"cancel",actor,scene);
function transferRefusal(scene,region,actor,resumeId="",gm=false) {
  const source=region.toObject(true),placedFrom=source.flags?.[ID]?.placedFrom;
  const putDown=placedFrom&&carriedStore()[placedFrom]||savedDestination(region);
  if(putDown)return carrierGone(putDown)?ORPHANED_PUT_DOWN:UNFINISHED_PUT_DOWN;
  const pending=unfinishedPickUp(scene,region.id);
  // The GM may take over a reservation whose carrier no longer exists.
  if(pending&&pending.carrier!==actor?.uuid&&pending.id!==resumeId&&!(gm&&takeable(pending,actor,scene)))return takeable(pending,actor,scene)?ORPHANED_PICK_UP:OTHER_PICK_UP;
  const loss=carriedRegionLoss(source);
  return loss?`This obstacle can't be carried: ${loss}.`:null;
}
// Layer display alone does not restrict handling a plain obstacle. Respect
// hidden, GM-only, observer-only and explicit user restrictions in both
// the sheet and the command, even when the active GM acts for a player.
export function availableTo(region,user,gm) {
  if(gm)return true;
  const source=region.toObject(true),access=source.ownership?.[user?.id];
  if(source.hidden||region.hidden||source.visibility===1||access<=0)return false;
  return source.visibility!==3||Boolean(region.testUserPermission?.(user,"OBSERVER"));
}
// Movable obstacles within reach that this character could pick up now.
export function pickUpChoices(token,tokenPose,{gm=false,user=game.user}={}) {
  return reachableObstacles(token,tokenPose).filter(candidate=>{
    const region=token.parent.regions?.get(candidate.id);
    return region&&availableTo(region,user,gm)&&!transferRefusal(token.parent,region,token.actor,"",gm)&&!placementRefusal(token,region,tokenPose);
  });
}
// The exact put-down placement at the carrier's centre and scale, shared by the
// pick-up and the sheet's list: only what can be put down here is taken.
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
// Where each offered obstacle is, for the sheet to tell same-named ones apart:
// a pick-up choice's scene and grid square, and a correction's source scene,
// the square it was picked up from and a short record id. A player sees the
// scene's navigation name, which a GM may set to hide its real one.
export function locatedChoices(choices,scene) {
  return choices.map(choice=>({...choice,sceneId:scene?.id??"",scene:(globalThis.game?.user?.isGM?scene?.name:scene?.navName||scene?.name)??"",square:obstacleSquare(scene?.regions?.get(choice.id)?.toObject?.(true)?.shapes,scene?.grid?.size)}));
}
export function locatedCorrections(corrections) {
  const store=carriedStore();
  return corrections.map(fix=>{
    const entry=store[fix.entryId],source=sceneById(entry?.from?.scene);
    // Measured in inches at the scale recorded at the pick-up, so resizing the
    // scene's grid later doesn't move the label.
    return {...fix,scene:source?.name??"",inches:obstacleSquare(entry?.region?.shapes,entry?.from?.scale),record:String(fix.entryId).split(".").pop().slice(0,6)};
  });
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
  // Whether the recipient holds another obstacle scans the store, so only adopt and repair ask.
  const other=()=>{const held=carriedEntry(actor,{gm:true});return Object.values(carriedStore()).some(copy=>copy?.carrier===actor.uuid&&copy.id!==entry.id)||Boolean(held)&&held.id!==entry.id;};
  if(kind==="repair")return entry.carrier!==actor.uuid?"it no longer belongs to this character":placed.length?"a placed copy of it exists":other()?"another obstacle was given to this character meanwhile":null;
  if(!carrierGone(entry))return "its carrier exists again";
  if(kind==="reconcile")return placed.length===1&&placementMatches(placed[0],entry)?null:"the placed Region changed or was removed";
  if(placed.length)return "a placed copy of it exists";
  if(other())return "another obstacle was given to this character meanwhile";
  return unableToCarry(actor);
}
// A carrier is on foot and can't sprint or crawl, so neither can a recipient.
const unableToCarry=actor=>actor.system.onFoot===false?"the character is not on foot":["sprint","crawl"].includes(actor.system.pedestrian?.pace)?"the character is sprinting or crawling":null;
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
    try{await rollBack(what,changes,before,failed,before);return `${head}; the GM's records were put back.`;}
    catch(error){return `${head}; ${error instanceof TransferStopped?stoppedNote(error,"the GM's records it still held were put back and the others left as they are"):"the GM's records could not be put back, so the GM must check them"}.`;}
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
  // The attempt being cancelled, fixed before the write from the GM's record
  // (or the carrier's own mirror): a copy of it that appears meanwhile is
  // cleared too, and a mirror saved for another attempt is kept.
  const attempt=matches(live)?live.attempt:owner&&mirror?.kind==="obstacleCarry"&&matches(mirror)?mirror.attempt:null;
  const cancelled=operation=>attempt!==null&&operation?.kind==="obstacleCarry"&&matches(operation)&&operation.attempt===attempt;
  // The original Region must still be there, or cancelling would lose both copies.
  return settled(actor,()=>entry,"cancellation",scene,async()=>{
    const guard=await correctionWrite("cancellation",removals,()=>orphanHolds(entry,"cancel",actor,scene));
    return `${actor.name}: interrupted pick-up of ${entry.name} cancelled; the obstacle stays where it is.${await clearCorrected(actor,guard,entry,cancelled,"cancellation")}`;
  },true);
}

// Clears the character's record of `entry` and a pending action `pendingOf`
// accepts, each only while it still is that (clearIfUnchanged), after a
// correction consumed or released the stored copy. Returns a note naming
// what was left and its remedy. Settles the correction: if that puts the
// stored copy back, the cleared fields go back too.
async function clearCorrected(actor,guard,entry,pendingOf,what) {
  const before={carried:structuredClone(actor.system.carriedObstacle??{}),operation:structuredClone(actor.system.personalOperation??{})};
  let note="",cleared=[];
  try{({cleared}=await clearIfUnchanged(actor,{"system.carriedObstacle":value=>value?.id===entry.id,"system.personalOperation":value=>pendingOf(value)},{label:"The character's obstacle record",guard}));}
  catch(error){cleared=error.result?.cleared??[];const left=leftOnCharacter(actor,entry.id,pendingOf);note=` ${error.message.replace(/\.$/,"")}${left?`; ${left}`:""}.`;}
  // Another obstacle this character holds is reported by settled().
  await settleFields(actor,guard,cleared,before,entry,what);
  return note;
}

// Settles a correction that cleared the character's fields at the `cleared` paths; if
// that puts the stored copy back, those fields go back too, while they are
// still as it left them.
async function settleFields(actor,guard,cleared,before,entry,what) {
  try{await guard.settle();}
  catch(error){
    const changes=Object.fromEntries(cleared.map(path=>[path,true]));
    const restore={...(changes["system.carriedObstacle"]&&!actor.system.carriedObstacle?.id&&!holdsOther(actor.uuid,entry.id)?{"system.carriedObstacle":replace(before.carried)}:{}),...(changes["system.personalOperation"]&&!actor.system.personalOperation?.kind&&notSuperseded(before.operation,actor)?{"system.personalOperation":replace(before.operation)}:{})};
    if(JSON.stringify(rawStore()[entry.id]??null)===JSON.stringify(entry)&&Object.keys(restore).length) {
      const still=guardOf(what,()=>(!restore["system.carriedObstacle"]||!actor.system.carriedObstacle?.id)&&(!restore["system.personalOperation"]||!actor.system.personalOperation?.kind&&notSuperseded(before.operation,actor))?null:"the character's record changed");
      const head=error.message.replace(/\.$/,"");
      try{await confirmedUpdate(actor,restore,document=>(!restore["system.carriedObstacle"]||restoredMatches(before.carried,document.system.carriedObstacle))&&(!restore["system.personalOperation"]||restoredMatches(before.operation,document.system.personalOperation)),"The character's previous record",still);error.message=`${head}; the character's record was put back too.`;}
      catch(restoreError){error.message=`${head}; the character's record was not put back (${restoreError.message.replace(/\.$/,"")}), so the GM must check it.`;}
    }
    throw error;
  }
}

// GM correction: finish an orphaned put-down that already placed its Region,
// by consuming the stored copy. The placed Region stays.
async function reconcileOrphanedPutDown(actor,payload,user) {
  if(!user.isGM)throw new Error("Only the GM can finish an orphaned put-down.");
  const scene=requestedScene(actor,payload),target=obstacleCorrections(actor,scene).find(candidate=>candidate.mode==="reconcile"&&candidate.entryId===payload.entryId);
  const entry=target&&carriedStore()[target.entryId];
  if(!entry)throw new Error("No orphaned put-down with that record can be finished.");
  // The placed Region must still be the stored obstacle, or the last copy goes.
  // The departed carrier's pending put-down of it ends with it; others stay.
  const former=formerOperation(entry,actor);
  return settled(actor,()=>entry,"correction",scene,async()=>{
    const guard=await correctionWrite("correction",{[entry.id]:null,...ended(former)},()=>orphanHolds(entry,"reconcile",actor,scene));
    // A recreated carrier still mirroring this record, or a copy of the ended
    // operation of the same attempt, is cleared too, as each is at the write.
    return `${target.name}: the interrupted put-down was finished; the obstacle stays where it was placed.${await clearCorrected(actor,guard,entry,copyOf(former),"correction")}`;
  },true);
}

// GM correction: this character takes over the orphaned carried obstacle
// stored as `payload.entryId`.
async function adoptCarriedObstacle(actor,payload,user) {
  if(!user.isGM)throw new Error("Only the GM can give a character an orphaned obstacle.");
  const scene=requestedScene(actor,payload),target=obstacleCorrections(actor,scene).find(candidate=>candidate.mode==="adopt"&&candidate.entryId===payload.entryId);
  const entry=target&&carriedStore()[target.entryId];
  if(!entry)throw new Error("No orphaned obstacle with that record can be given to this character.");
  // What the adoption wrote to the record, so settling never clears another's.
  const wrote={record:null};
  return settled(actor,()=>entry,"adoption",scene,()=>adopt(actor,entry,scene,wrote),false,wrote);
}
async function adopt(actor,entry,scene,wrote={}) {
  // A destination left by an earlier put-down is dropped: no placed copy of
  // it exists (orphanHolds), and a stale one would block the record repair.
  const {placing,...unplaced}=entry,record={id:entry.id,name:entry.name},previous=structuredClone(actor.system.carriedObstacle??{}),adopted={...unplaced,carrier:actor.uuid};
  const originalOperation=structuredClone(actor.system.personalOperation??{});
  // Already this character's: only its record is written, while the stored
  // copy, the record and orphanHolds("repair") all hold, rechecked once written.
  if(entry.carrier===actor.uuid) {
    const copy=JSON.stringify(entry),held=()=>JSON.stringify(carriedStore()[entry.id]??null)===copy?orphanHolds(entry,"repair",actor,scene):"the GM's record of this obstacle changed";
    const unchanged=guardOf("record repair",()=>held()??(JSON.stringify(actor.system.carriedObstacle??{})===JSON.stringify(previous)?null:"the character's record changed"));
    await confirmedUpdate(actor,{"system.carriedObstacle":replace(record)},document=>document.system.carriedObstacle?.id===entry.id,"The carried obstacle",unchanged);
    // Only the exact record it meant to write is claimed as its own.
    wrote.record=carriedSaved(record)(actor)?structuredClone(record):null;
    const late=checked(held);
    if(!late)return `${actor.name}: the record of carrying ${entry.name} was restored.`;
    // The copy changed while the record was written: settled() reconciles the
    // record with the stored copy as it ends up.
    throw new Error(`The record repair stopped: ${late.message}`);
  }
  // orphanHolds("adopt"), and the recipient's record still as it was (or,
  // once this adoption wrote it, naming this copy): checked before each
  // write and after the last.
  let written=false;
  const free=()=>JSON.stringify(actor.system.carriedObstacle??{})!==JSON.stringify(previous)&&!(written&&actor.system.carriedObstacle?.id===entry.id)?"another obstacle was given to this character meanwhile":orphanHolds(entry,"adopt",actor,scene);
  // Every key it writes is snapshotted here, before the first await: the
  // stored copy and the departed carrier's pending operation on it.
  const former=formerOperation(entry,actor),changes={[entry.id]:adopted,...ended(former)},before={[entry.id]:entry,...former},snapshot=rawStore();
  const copied=copyOf(former);
  const same=values=>Object.keys(changes).every(key=>JSON.stringify(rawStore()[key]??null)===JSON.stringify(values[key]??null)),changed="the GM's record of this obstacle changed during the adoption";
  const guard=guardOf("adoption",()=>same(changes)?free():changed);
  // Every adoption write (the store write, the character write and each
  // rollback write) ends in this one handler: the store is rolled back, then
  // what this adoption wrote on the character, and the outcome is read back.
  let failure,cleared=[],prior={},stored=false;
  try{
    await writeStoreKeys(changes,"The GM's carried-obstacle record was not saved",guardOf("adoption",()=>same(snapshot)?free():changed));stored=true;
    const early=checked(free);if(early)throw new Error(`The adoption stopped: ${early.message}`);
    written=true;
    // A copy of the ended operation is cleared only if the mirror still is one at the write.
    ({cleared,prior}=await clearIfUnchanged(actor,{"system.personalOperation":copied},{set:{"system.carriedObstacle":replace(record)},saved:(document,result)=>carriedSaved(record)(document)&&!result.unsaved.length,label:"The carried obstacle",guard}));
    wrote.record=structuredClone(actor.system.carriedObstacle);
    const reason=checked(guard.expect);
    if(!reason)return `${actor.name}: now carries ${entry.name}.`;
    failure=new Error(`The adoption stopped: ${reason.message}`);
  }catch(error){
    // Refused before its first write: nothing to undo.
    if(error instanceof TransferStopped&&!stored)throw error;
    failure=error;cleared=error.result?.cleared??cleared;prior=error.result?.prior??prior;
  }
  // The mirror this adoption cleared, as it was at that write.
  const previousOperation=prior["system.personalOperation"]??{};
  // What this adoption wrote, read at its write: its record, only while it
  // reads back exactly as written and differs from before, and whether it
  // cleared the mirror. Only those may be restored, each while it still holds
  // the value written (compared at the write). A record changed by a hook or
  // another GM, even naming this obstacle, can't be told from a concurrent
  // edit, so it is reported, never overwritten.
  const wroteRecord=written&&!(failure instanceof TransferStopped)&&carriedSaved(record)(actor)&&!restoredMatches(previous,record);
  const ourRecord=wroteRecord?structuredClone(actor.system.carriedObstacle):null,changedOperation=cleared.includes("system.personalOperation");
  wrote.record=ourRecord;
  // Only this adoption is undone, and only while it still holds: first the
  // stored copy, through rollBack; then, once the copy no longer names this
  // character (put back, lost or given to someone else), the record this
  // adoption wrote; and the mirror it cleared only once every stored key
  // reads back as before.
  const head=failure.message.replace(/\.$/,"");
  let mirrorError="",storeError=null;
  try{await rollBack("adoption",changes,before,failure,snapshot);}catch(rollback){storeError=rollback;}
  const released=!keptFor(entry,actor),ours=()=>restoredMatches(ourRecord,actor.system.carriedObstacle);
  const storeRestored=Object.entries(before).every(([key,value])=>restoredMatches(value,rawStore()[key]));
  const restoreRecord=released&&wroteRecord&&ours(),restoreOperation=released&&storeRestored&&changedOperation&&!occupied(previousOperation,actor);
  if(!(failure instanceof TransferStopped)&&(restoreRecord||restoreOperation)) {
    const unchanged=guardOf("adoption",()=>(!restoreRecord||ours())&&(!restoreOperation||!occupied(previousOperation,actor))&&!keptFor(entry,actor)?null:"the character's record changed during the adoption");
    try{await confirmedUpdate(actor,{...(restoreRecord?{"system.carriedObstacle":replace(previous)}:{}),...(restoreOperation?{"system.personalOperation":replace(previousOperation)}:{})},document=>(!restoreRecord||carriedSaved(previous)(document))&&(!restoreOperation||restoredMatches(previousOperation,document.system.personalOperation)),"The character's previous record",unchanged);}
    catch(rollback){mirrorError=` (${rollback.message.replace(/\.$/,"")})`;}
  }
  if(!restoredMatches(ourRecord,actor.system.carriedObstacle))wrote.record=null;
  throw adoptionOutcome({actor,entry,scene,head,before,snapshot,previous,original:originalOperation,operation:changedOperation?previousOperation:null,ourRecord,copied,errors:{store:storeError,mirror:mirrorError}});
}
// A cleared mirror isn't put back over any action now shown, nor once the GM's
// records hold a newer attempt; it is reported as kept back by a newer one
// only when that action is another attempt.
const occupied=(operation,actor)=>Boolean(actor.system.personalOperation?.kind)||!notSuperseded(operation,actor);
const newerOperation=(operation,actor)=>{const live=actor.system.personalOperation;return Boolean(live?.kind)&&live.attempt!==operation?.attempt||!notSuperseded(operation,actor);};
// Whether the stored copy still names this character: the one predicate that
// decides, in adopt and in its outcome, whether the character is judged
// against the adopted state or against the snapshot taken before it.
const keptFor=(entry,actor)=>rawStore()[entry.id]?.carrier===actor.uuid;
// A failed adoption's outcome, decided only from a read-back of every field
// it touches. While the stored copy names this character (`kept`), the
// character is judged against the adopted state: a former carrier's pending
// action back in the store, a record naming another obstacle, another copy
// picked up meanwhile (copiesOf) or what orphanHolds("repair") reports blocks it, and the adoption stands only when
// nothing does. Otherwise every field is compared, unconditionally, with the
// snapshot taken before it: the stored copy and the departed carrier's
// pending action (`before`), the character's record (`previous`) and its
// pending action (`original`, or `operation` when this adoption cleared it).
// Every branch is decided from a read-back taken here, after the last write.
// What the adoption itself wrote (`ourRecord`, `operation`) only picks the
// reason given; a store conflict (a GM edit kept) only changes how the stored
// copy is described. It says "undone" exactly when none is left unconfirmed.
// A stored copy gone while another copy of the obstacle exists (copiesOf) is
// named, never called lost. A retry is advised only while the sheet would
// offer it: the same adopt correction the command requires.
function adoptionOutcome({actor,entry,scene,head,before,snapshot,previous,original,operation,ourRecord,copied,errors}) {
  // Everything below is decided from this final read-back.
  const kept=keptFor(entry,actor),store=rawStore(),stored=store[entry.id],record=actor.system.carriedObstacle,names=record?.id===entry.id,name=entry.name||"the obstacle";
  const why=error=>error?` (${error.message.replace(/\.$/,"")})`:"",storeWhy=why(errors.store),conflict=errors.store instanceof TransferStopped;
  const storeReason=conflict?stoppedNote(errors.store,"the stored copy was left as it is"):errors.store||!kept?`the stored copy could not be put back${storeWhy}`:"the GM's record of this obstacle names this character again";
  if(kept) {
    // Kept, the adoption must still be one it could make: the recipient able
    // to carry it and its former carrier still gone.
    const holds=orphanHolds(stored,"repair",actor,scene)??unableToCarry(actor)??(carrierGone(entry)?null:"its former carrier exists again"),{twins}=copiesOf(entry,scene,snapshot);
    const blocking=[...(holds?[`this character still holds ${name} in the GM's records, but ${holds}`]:[]),
      ...twins.map(twin=>`another copy of it was picked up meanwhile (${twin.id})`),
      ...Object.keys(before).filter(key=>key!==entry.id&&store[key]).map(()=>"the former carrier's pending action was put back without the stored copy"),
      ...(!holds&&record?.id&&!names?["the character's record changed during the adoption and names another obstacle"]:[])];
    const pending=copied(actor.system.personalOperation)?["the character's pending action still shows and is cleared at the next phase"]:[];
    if(blocking.length)return new Error(`${head}; ${[storeReason,...blocking,...pending].join("; ")}, so the GM must check ${blocking.length>1?"them":"it"}.`);
    return new Error(`${head}; ${[storeReason,...pending].join("; ")}${names?`, so the adoption stands: this character now carries ${name}`:`, so the adoption stands and only the character's record is missing; ${repairAdvice(actor,stored)}`}.`);
  }
  // A copy picked up meanwhile (copiesOf) is reported even when the stored
  // copy is back, and rules out a retry.
  const {twins}=copiesOf(entry,scene,snapshot);
  const unconfirmed=[],heldBack=Object.entries(before).every(([key,value])=>restoredMatches(value,store[key]))?"":restoredMatches(before[entry.id],stored)?"the former carrier's pending action":"the stored copy";
  for(const [key,value] of Object.entries(before))if(!restoredMatches(value,store[key])) {
    if(key!==entry.id)unconfirmed.push(`the former carrier's pending action could not be put back${storeWhy}`);
    // A lost copy (no other copy of it left) is reported before a conflict,
    // never hidden behind it.
    else if(!stored){const left=copiesLeft(entry,actor,scene,snapshot);unconfirmed.push(left?`the stored copy is gone${storeWhy}, but ${left}, so the GM must check it`:`the stored copy is gone${storeWhy}, so the GM must check it and recreate ${name} if it should still exist`);}
    else unconfirmed.push(storeReason);
  }
  if(stored)for(const twin of twins)unconfirmed.push(`another copy of it was picked up meanwhile (${twin.id}), so the GM must check it`);
  // A record changed by someone else (not exactly what this adoption wrote)
  // is reported, and never advised as a retry.
  const foreign=!restoredMatches(previous,record)&&!(ourRecord&&restoredMatches(ourRecord,record));
  if(!restoredMatches(previous,record))unconfirmed.push(foreign?`the character's record changed during the adoption and was not put back${ourRecord?errors.mirror:""}`:`the character's record ${names?"still names the obstacle":"was not put back"}${errors.mirror}`);
  // The pending action is checked against what this adoption cleared at its
  // write (newer than the snapshot if saved meanwhile), else the snapshot; a
  // restore skipped on purpose says why.
  if(!restoredMatches(operation??original,actor.system.personalOperation))unconfirmed.push(!operation?"the character's pending action changed during the adoption":newerOperation(operation,actor)?"the character's pending action wasn't restored because a newer one is there":heldBack?`the character's pending action wasn't restored because ${heldBack} wasn't put back`:`the character's pending action could not be put back${unconfirmed.some(text=>text.includes(errors.mirror))?"":errors.mirror}`);
  // The remedy follows the state left: a retry, or a check by the GM. A retry
  // needs the stored copy as before, so it is never this character's.
  const offered=obstacleCorrections(actor,scene).some(candidate=>candidate.mode==="adopt"&&candidate.entryId===entry.id);
  const retry=restoredMatches(entry,stored)&&names&&!foreign&&!twins.length?(offered?", so give the obstacle to this character again to finish the adoption":`; it can't be given again because ${orphanHolds(entry,"adopt",actor,scene)??"this character's record names another obstacle"}, so the GM must check this character's record`):"";
  // Everything read back as it was: a record that named the copy before still does.
  if(!unconfirmed.length)return new Error(`${head}; the adoption was undone${retry?`; the character's record still names the obstacle${retry}`:""}.`);
  const remedy=retry||(unconfirmed.at(-1).includes("the GM must")?"":`, so the GM must check ${unconfirmed.length>1?"them":"it"}`);
  return new Error(`${head}; ${unconfirmed.join("; ")}${remedy}.`);
}

function reachableRegion(token,regionId,tokenPose,actor,user,resumeId="") {
  const region=token.parent.regions?.get(regionId);
  if(!region||!availableTo(region,user,user.isGM))throw new Error(!regionId&&!pickUpChoices(token,tokenPose,{user,gm:user.isGM}).length?NO_OBSTACLE_IN_REACH:"Choose an obstacle Region on this character's scene.");
  const source=region.toObject(true),terrain=source.flags?.[ID]?.terrain;
  if(terrain?.kind!=="obstacle")throw new Error("Only obstacle Regions can be picked up.");
  if(terrain.immovable===true)throw new Error("This obstacle can't be moved.");
  // Refuse first a shape that couldn't be put down again here.
  const transfer=transferRefusal(token.parent,region,actor,resumeId);
  if(transfer)throw new Error(transfer);
  const placement=placementRefusal(token,region,tokenPose);
  if(placement)throw new Error(placement);
  if(!reachableObstacles(token,tokenPose).some(entry=>entry.id===region.id))throw new Error("Stand in or beside the obstacle to pick it up.");
  return region;
}

// Runs post-write checks: an Error for one that fails or throws, else null.
function checked(check) {
  try{const failed=check();return failed?new Error(failed):null;}
  catch(error){return error instanceof Error?error:new Error(String(error));}
}
const carriedSaved=record=>document=>JSON.stringify(document.system.carriedObstacle??{})===JSON.stringify(record);
// A restored field reads back as the saved value, whole: not just its id or attempt.
const restoredMatches=(saved,live)=>JSON.stringify(live??{})===JSON.stringify(saved??{});

// Stores the sanitised Region, records it on the carrier, then removes it.
// `attempt`: the operation the command found and the one a completion ends.
const SOURCE_BACK="The original obstacle Region is still on its scene; pick it up again to finish the pick-up";
const sourceBack=(entry,scene)=>Boolean(game.scenes?.get?.(entry.from?.scene)?.regions?.get(entry.from?.region)??(entry.from?.scene===scene.id?scene.regions?.get(entry.from?.region):null));
async function completePickUp(actor,token,region,tokenPose,resumeEntry=null,options={}) {
  let entry=null;
  return settled(actor,()=>entry,"pick-up",token.parent,()=>pickUp(actor,token,region,tokenPose,resumeEntry,options,value=>{entry=value;}));
}
async function pickUp(actor,token,region,tokenPose,resumeEntry,{original=null,endOperation=null,former:given=null},own) {
  // A retry finishes an interrupted pick-up from the Region as it is now.
  const held=resumeEntry??carriedEntry(actor),resume=held&&held.from?.scene===token.parent.id&&held.from?.region===region.id?held:null;
  if(held&&!resume)throw new Error("This character is already carrying an obstacle.");
  if(resume?.placing)throw new Error(UNFINISHED_PUT_DOWN);
  const snapshot=JSON.stringify(region.toObject(true)),former=given??formerOperation(resume,actor);
  const data=obstacleRegionData(region.toObject(true)),position=token.toObject(true);
  const record={id:resume?.id??`${token.parent.id}.${region.id}.${foundry.utils.randomID()}`,name:data.name};
  const entry={...record,carrier:actor.uuid,region:data,from:{scene:token.parent.id,region:region.id,elevation:position.elevation??0,level:position.level??null,scale:tokenPose(token).scale}};own(entry);
  // Writes in reversible order: the stored copy, the character's record and
  // pace, and only then the destructive removal of the Region.
  // A takeover of a departed carrier's reservation holds only while that
  // carrier is still gone and its pending operation unchanged, at every write.
  const takeover=()=>(resume&&resume.carrier!==actor.uuid?orphanHolds(resume,"cancel",actor,token.parent):null)??(stillHeld(former)?null:"the former carrier's pending action changed");
  // Once the source Region is removed, "cancel" can no longer hold: ending the
  // former carrier's operation needs that carrier still gone, its operation
  // unchanged and this pick-up's stored record still as written.
  const transferred=()=>resume&&resume.carrier!==actor.uuid&&!carrierGone(resume)?"its carrier exists again":!stillHeld(former)?"the former carrier's pending action changed":JSON.stringify(rawStore()[record.id]??null)!==JSON.stringify(entry)?"the GM's record of this obstacle changed":null;
  const guard=tracked("pick-up",record.id,resume,actor.uuid,takeover),startAttempt=original?.attempt,previousMirror=structuredClone(actor.system.carriedObstacle??{});
  // A saved sprint or crawl would otherwise carry into the next encounter.
  const previousPace=actor.system.pedestrian?.pace,pace=["sprint","crawl"].includes(previousPace)?{"system.pedestrian.pace":"stationary"}:{};
  // Undo only what this pick-up wrote, while it still has authority, saying
  // which parts the GM must clear. `failed`: see rollBack.
  const undo=async(error,failed=null)=>{
    let message=error.message.replace(/\.$/,"");
    if(!primaryGM())throw new Error(`${message}; nothing more was changed, so the active GM must check this character's carried obstacle and the obstacle Region.`);
    // Known by its id even if a hook changed the rest; restored only if changed.
    const restoreMirror=JSON.stringify(previousMirror)!==JSON.stringify(record)&&actor.system.carriedObstacle?.id===record.id,restorePace=Boolean(pace["system.pedestrian.pace"])&&actor.system.pedestrian?.pace==="stationary";
    if(restoreMirror||restorePace) {
      const unchanged=guardOf("pick-up",()=>(!restoreMirror||actor.system.carriedObstacle?.id===record.id)&&(!restorePace||actor.system.pedestrian?.pace==="stationary")?null:"the character's record changed during the pick-up");
      try{await confirmedUpdate(actor,{...(restoreMirror?{"system.carriedObstacle":replace(previousMirror)}:{}),...(restorePace?{"system.pedestrian.pace":previousPace}:{})},document=>(!restoreMirror||carriedSaved(previousMirror)(document))&&(!restorePace||document.system.pedestrian?.pace===previousPace),"The carried obstacle",unchanged);}
      catch{
        if(restoreMirror&&actor.system.carriedObstacle?.id===record.id)message+="; the character's carried-obstacle record was not cleared, so the GM must clear it with Put down";
        if(restorePace&&actor.system.pedestrian?.pace!==previousPace)message+=`; the character's previous pace (${previousPace}) was not restored`;
      }
    }
    try{await rollBack("pick-up",{[record.id]:entry},{[record.id]:resume},failed,prior);}
    catch(rollback){message+=rollback instanceof TransferStopped?`; ${stoppedNote(rollback,"the GM's stored copy was left as it is")}`:"; the GM's carried-obstacle record was not cleared, so pick the obstacle up again to finish the pick-up";}
    throw new Error(`${message}.`);
  };
  // Clear a finished or stale obstacle operation in the same write.
  const prior=rawStore();
  try{await writeCarried(record.id,entry,guard);}
  catch(error){if(error instanceof TransferStopped)throw error;return undo(error,error);}
  // A finished or stale obstacle action's mirror is cleared, not one saved
  // for a newer attempt (both judged at the write); its not clearing is noted.
  const stale=value=>value?.kind==="obstacleCarry"&&!newerMirror(actor,startAttempt);
  let cleared=[];
  try{({cleared}=await clearIfUnchanged(actor,{"system.personalOperation":stale},{set:{"system.carriedObstacle":replace(record),...pace},saved:document=>carriedSaved(record)(document)&&(!pace["system.pedestrian.pace"]||document.system.pedestrian?.pace==="stationary"),label:"The carried obstacle",guard}));}
  catch(error){return undo(error);}
  // Post-write checks; one that throws is rolled back like one that fails.
  const problem=checked(()=>{
    const current=token.parent.regions?.get(region.id);
    if(!current||JSON.stringify(current.toObject(true))!==snapshot)return "The obstacle Region changed during the pick-up; try again";
    // The counter must still be this character's, with the obstacle in reach.
    const counter=token.parent.tokens?.get?.(token.id);
    if(!counter||counter.actor?.uuid!==actor.uuid||!reachableObstacles(counter,tokenPose).some(candidate=>candidate.id===region.id))return "The character moved out of reach during the pick-up";
  });
  if(problem)return undo(problem);
  // The store as it was before the Region goes (unplaced).
  let failure;const present=rawStore();
  try{await deleteRegions(token.parent,[region.id],guard);}catch(error){if(error instanceof TransferStopped)return undo(error);failure=error;}
  if(token.parent.regions?.get(region.id))return undo(failure?privateFailure(failure,"The obstacle Region was not removed"):new Error("The obstacle Region was not removed"));
  let note=cleared.includes("system.personalOperation")&&stale(actor.system.personalOperation)?" The character's earlier pending action still shows; it is cleared when next checked.":"";
  // The Region is gone, so this pick-up's copy is the obstacle's last. A
  // copy removed meanwhile (not placed elsewhere, nor picked up from this
  // Region under another id: unplaced) is saved again as last seen, after the
  // Region removal and again after the cleanup writes, while still so. Who
  // holds it, and a second obstacle held, are settled once the pick-up ends
  // (settleOwnership).
  const unplaced=()=>!placedRegions(record.id,game.scenes?.contents??[token.parent]).length&&!twinned(record.id,present,entry.from)&&!sourceBack(entry,token.parent);
  let last=entry;
  const resave=async when=>{
    const now=rawStore()[record.id];if(now)last=now;
    if(now||!unplaced())return "";
    try{await writeCarried(record.id,last,guardOf("pick-up",()=>rawStore()[record.id]||!unplaced()?"the GM's records changed meanwhile":null));return ` The GM's record of ${record.name} was removed while ${when}, so it was saved again from this pick-up; the GM must check which character carries it.`;}
    catch(error){return ` Saving ${record.name} (${record.id}) again failed (${error.message.replace(/\.$/,"")}).`;}
  };
  const stored=rawStore()[record.id]??null,lostRecord=JSON.stringify(stored)!==JSON.stringify(entry);
  // The latest stored value is kept on every path, so a later resave keeps a GM correction.
  if(stored)last=stored;
  note+=stored?.carrier===actor.uuid&&lostRecord?` The GM's record of ${record.name} changed while its Region was removed, so the GM must check which character carries it.`:await resave("its Region was removed");
  // The departed carrier's pending operation ends only while the takeover
  // still holds; a carrier back meanwhile keeps it, and the GM is told.
  if(Object.keys(former).length)try{await writeStoreKeys(ended(former),"The former carrier's obstacle action was not cleared",guardOf("pick-up",transferred));}catch(error){note+=error instanceof TransferStopped&&resume&&!carrierGone(resume)?` The character it was reserved for exists again, so that character's pending action was kept; the GM must check which character carries ${record.name}.`:lostRecord?"":" The former carrier's pending action is cleared when the next encounter starts.";}
  else if(resume&&resume.carrier!==actor.uuid&&!carrierGone(resume))note+=` The character it was reserved for exists again; the GM must check which character carries ${record.name}.`;
  if(endOperation)try{await writeOperation(actor,null,guardOf("pick-up",()=>JSON.stringify(obstacleOperation(actor))===JSON.stringify(endOperation)?null:"a newer obstacle action was saved"));}catch{note+=" Its earlier obstacle action is cleared when the next encounter starts.";}
  return `${actor.name}: picked up ${record.name}. While carrying it, the character moves one square per turn and can't use weapons.${note}${await resave("the former carrier's pending action was cleared")}`;
}

// The carried Region's data on the carrier's square, floor and level, scaled
// to this scene, elevation shifted by the carrier's change since the pick-up.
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
// obstacle operation. In order:
// 1. an interrupted earlier put-down whose placement is exactly its saved
//    destination, in reach, is finished instead of placing a second copy;
// 2. the destination (Region id, scene, data) is saved on the stored copy
//    before creation, so the Region can be found and checked by id even if
//    creation is interrupted or a hook removes the transfer marker;
// 3. the Region is created with that id and checked: obstacle terrain, the
//    marker, the expected shape and configuration, in the carrier's reach on
//    its floor and level, with no other copy placed meanwhile on any scene;
// 4. consuming the stored copy completes the transfer, so a later failure
//    can't leave a copy that would place a second Region.
// A failure before 4 removes only this attempt's Regions, each only while it
// is unchanged since creation, then drops the saved destination.
// endOperation (a GM release or superseded operation) is removed with the
// copy only while it is unchanged, so a newer one and its mirror are kept.
async function completePutDown(actor,token,tokenPose,entry,options={}) {
  if(!entry)throw new Error(MISSING_RECORD);
  // Once its destination is saved, a copy picked up from the placed Region is its twin.
  let current=entry;
  return settled(actor,()=>current,"put-down",token.parent,()=>putDown(actor,token,tokenPose,entry,options,value=>{current=value;}),true);
}
async function putDown(actor,token,tokenPose,entry,{endOperation=null,former:given=null,released=null,record=null},own) {
  // Through a recreated carrier, every write up to the consuming one needs the
  // departed carrier still gone and its pending operation still as found
  // (none included: one saved meanwhile stops it too).
  const former=given??formerOperation(entry,actor),watched=Object.keys(former).length||entry.carrier===actor.uuid?former:{[OPERATION+entry.carrier]:null};let consumed=false;
  // A GM release also needs the carrier still unable to act (`released`).
  // The carrier's record as the command decided on it, unchanged at every
  // write before consuming (a GM correction passes none: as read here).
  const held=structuredClone(record??actor.system.carriedObstacle??{}),recordHeld=()=>restoredMatches(held,actor.system.carriedObstacle)?null:"the character's record changed during the put-down";
  // Who may still put it down, at every write and once consumed: a GM
  // release's own condition, else a carrier still on foot.
  const eligible=()=>released?released():actor.system.onFoot===false?"the carrier is no longer on foot":null;
  const guard=tracked("put-down",entry.id,entry,actor.uuid,()=>consumed?null:recordHeld()??eligible()??(orphaned(actor,entry)&&!carrierGone(entry)?"its carrier exists again":stillHeld(watched)?null:"the former carrier's pending action changed during the put-down")),key=OPERATION+actor.uuid,start=rawStore();
  const unchanged=()=>JSON.stringify(rawStore()[key]??null)===JSON.stringify(endOperation);
  let consumedWrite=null;
  const consume=async()=>{
    const ending=Boolean(endOperation)&&unchanged();
    const both=ending?{...guard,expect:()=>guard.expect()??(unchanged()?null:"another obstacle action was saved for this character during the release")}:guard;
    const written={[entry.id]:null,...ended(former),...(ending?{[key]:null}:{})},store=rawStore();
    consumedWrite={written,store,prior:Object.fromEntries(Object.keys(written).map(name=>[name,store[name]??null]))};
    await writeStoreKeys(written,"The GM's carried-obstacle record was not saved",both);consumed=true;
  };
  // The GM's obstacle operations the consuming write removed, as they were:
  // cleanup clears only a mirror naming one of them.
  const consumedOperations=()=>Object.entries(consumedWrite?.prior??{}).filter(([name,value])=>name!==entry.id&&value?.kind==="obstacleCarry").map(([,value])=>value);
  // Puts back every key the consuming write changed, through rollBack's
  // per-key compare-and-swap (a partly saved write included); returns a note
  // when some key couldn't be.
  const reverseConsume=async(failed=null)=>{
    if(!consumedWrite)return "";
    try{await rollBack("put-down",consumedWrite.written,consumedWrite.prior,failed,consumedWrite.store);consumed=false;return "";}
    catch(rollback){return rollback instanceof TransferStopped?`; ${stoppedNote(rollback,"the GM's records it still held were put back and the others left as they are")}`:"; the GM's records could not all be put back, so the GM must check them";}
  };
  // Once consumed, the placed copy must still be there as checked, a
  // departed carrier still gone and a released carrier still unable to act;
  // otherwise the consuming write is reversed and a copy this put-down
  // created is undone.
  const confirmPlaced=async(present,created=null)=>{
    const lost=checked(()=>{const stopped=eligible();return stopped?`The ${released?"release":"put-down"} stopped: ${stopped}`:orphaned(actor,entry)&&!carrierGone(entry)?"The put-down stopped: its carrier exists again":sourceBack(entry,scene)?"The put-down stopped: the original obstacle Region is back on its scene":placedRegions(entry.id,game.scenes?.contents??[scene]).length>1?"The put-down stopped: another copy of this obstacle was placed meanwhile":present()?null:"The put-down stopped: the placed obstacle Region changed or was removed meanwhile";});
    if(!lost)return;
    const note=await reverseConsume();
    if(note)throw new Error(`${lost.message}${note}`);
    if(created)return undo(lost,[created]);
    throw new Error(`${lost.message}; the GM's stored copy was put back`);
  };
  const scene=token.parent,shape=tokenPose(token);
  const data=placedObstacleData(entry,token,{x:shape.pose.x*shape.scale,y:shape.pose.y*shape.scale},shape.scale);
  data.flags[ID].placedFrom=entry.id;
  if(sourceBack(entry,scene))throw new Error(SOURCE_BACK);
  // Finish an interrupted put-down whose placement is exactly its destination.
  const earlier=entryPlacements(entry,game.scenes?.contents??[scene]);
  if(earlier.length) {
    if(!entry.placing)throw new Error("An earlier put-down left a copy of this obstacle without saving its destination, so the GM must check it and remove one copy");
    if(!placingCurrent(entry))throw new Error(STALE_PLACEMENT);
    if(earlier.length!==1||scene.regions?.get(earlier[0].id)!==earlier[0]||!placementMatches(earlier[0],entry))throw new Error("An earlier put-down left a misplaced copy of this obstacle, so the GM must remove it");
    if(!reachableObstacles(token,tokenPose).some(candidate=>candidate.id===earlier[0].id))throw new Error("An earlier put-down already placed this obstacle out of this character's reach; move back into reach and put it down again to finish");
    try{await consume();}
    catch(error){if(error instanceof TransferStopped&&!primaryGM())throw error;throw new Error(`${error.message.replace(/\.$/,"")}${await reverseConsume(error)}.`);}
    await confirmPlaced(()=>scene.regions?.get(earlier[0].id)===earlier[0]&&placementMatches(earlier[0],entry));
    return `${actor.name}: the obstacle was already put down.${await clearCarrier(actor,guard,entry.id,held.id,consumedOperations())}`;
  }
  // Save the destination first, so the Region can be found by id and checked
  // even if creation is interrupted; only then create it.
  const placing={id:foundry.utils.randomID(),scene:scene.id,data:structuredClone(data),source:obstacleFingerprint(entry)};
  own({...entry,placing});
  try{await writeCarried(entry.id,{...entry,placing},guard);}
  catch(error){
    if(error instanceof TransferStopped)throw error;
    try{await rollBack("put-down",{[entry.id]:{...entry,placing}},{[entry.id]:entry},error,start);}
    catch(rollback){error.message+=rollback instanceof TransferStopped?`; ${stoppedNote(rollback,"the GM's stored copy was left as it is")}`:"; the GM's stored copy could not be put back, so the GM must check it";}
    throw error;
  }
  // Region compare-and-swap: a placed copy is removed only while it is as this
  // attempt found it after creation; a changed one is kept and reported. As a
  // rollback it needs the primary GM's authority and the stored copy still
  // holding this attempt's destination (so the last copy is never removed),
  // not the transfer's forward conditions.
  let snaps={};
  const remove=async candidates=>{const ids=candidates.filter(candidate=>scene.regions?.get(candidate));try{if(ids.length)await deleteRegions(scene,ids,guardOf(guard.what,()=>JSON.stringify(rawStore()[entry.id]??null)!==JSON.stringify({...entry,placing})?`the GM's stored copy changed during the ${guard.what}`:(ids.some(id=>JSON.stringify(scene.regions?.get(id)?.toObject(true)??null)!==snaps[id])?`the placed copy changed during the ${guard.what}`:null)));}catch(error){if(error instanceof TransferStopped)return error.message;}return "";};
  // An unfinished put-down drops its destination once no placed copy is left.
  const unplace=async error=>{
    try{await rollBack("put-down",{[entry.id]:{...entry,placing}},{[entry.id]:entry},null,start);}
    catch(rollback){error.message+=`; the GM's stored copy still records the put-down (${rollback.message.replace(/\.$/,"")}), so the GM must check it`;}
    throw error;
  };
  if(sourceBack(entry,scene))return unplace(new Error(SOURCE_BACK));
  let failure,created;
  // Creation gets its own copy, so a hook editing the request can't change the check.
  try{created=await createRegion(scene,{...structuredClone(placing.data),_id:placing.id},guard);}catch(error){if(error instanceof TransferStopped)return primaryGM()?unplace(error):Promise.reject(error);failure=error;}
  // Only this attempt's Regions are ever removed; other copies go to the GM.
  const ids=[...new Set([...(created??[]).map(region=>region?.id).filter(Boolean),...(scene.regions?.get(placing.id)?[placing.id]:[])])];
  snaps=Object.fromEntries(ids.map(id=>[id,JSON.stringify(scene.regions?.get(id)?.toObject(true)??null)]));
  const others=placedRegions(entry.id,game.scenes?.contents??[scene]).filter(region=>!ids.includes(region.id));
  const id=ids[0],document=id&&scene.regions?.get(id);
  const undo=async(error,leftover)=>{
    const stopped=await remove(leftover);
    if(stopped)throw new Error(`${error.message.replace(/\.$/,"")}; ${stopped.replace(/^The/,"the").replace(/\.$/,"")}, so the placed copy was left for the active GM to check against this character's carried obstacle`);
    if(leftover.some(candidate=>scene.regions?.get(candidate)))throw new Error(`${error.message.replace(/\.$/,"")}, and the placed copy was not removed, so the GM must remove it`);
    return unplace(error);
  };
  // The persisted Region must be the one asked for, in the carrier's reach.
  const placed=checked(()=>{
    if(others.length)return "Another copy of this obstacle was placed meanwhile, so it was left for the GM to check";
    const persisted=document?.toObject(true);
    if(ids.length!==1||id!==placing.id||!document||persisted.flags?.[ID]?.terrain?.kind!=="obstacle"||persisted.flags?.[ID]?.placedFrom!==entry.id||!shapesEquivalent(persisted.shapes,placing.data.shapes)||!placedConfigMatches(persisted,placing.data)||!reachableObstacles(token,tokenPose).some(candidate=>candidate.id===id))return failure?privateFailure(failure,"The obstacle Region was not placed").message:"The obstacle Region was not placed on the carrier's square";
  });
  if(placed)return undo(placed,ids);
  // The counter may have moved or changed hands meanwhile.
  const moved=checked(()=>{
    const counter=scene.tokens?.get?.(token.id),now=counter?.actor?.uuid===actor.uuid?tokenPose(counter):null;
    const expected=now&&placedObstacleData(entry,counter,{x:now.pose.x*now.scale,y:now.pose.y*now.scale},now.scale);
    if(!expected||!shapesEquivalent(expected.shapes,placing.data.shapes)||JSON.stringify(expected.elevation??null)!==JSON.stringify(placing.data.elevation??null)||JSON.stringify(expected.levels??null)!==JSON.stringify(placing.data.levels??null))return "The character moved during the put-down";
  });
  if(moved)return undo(moved,[id]);
  if(sourceBack(entry,scene))return undo(new Error(SOURCE_BACK),[id]);
  try{await consume();}
  catch(error){
    if(error instanceof TransferStopped&&!primaryGM())throw new Error(`${error.message}; the placed obstacle Region was left for the active GM to check against this character's carried obstacle`);
    const note=await reverseConsume(error);
    if(note)throw new Error(`${error.message.replace(/\.$/,"")}${note}; the placed copy was left for the active GM to check against this character's carried obstacle`);
    const stopped=await remove([id]);
    if(stopped)throw new Error(`${error.message.replace(/\.$/,"")}; ${stopped.replace(/^The/,"the").replace(/\.$/,"")}, so the placed copy was left for the active GM to check against this character's carried obstacle`);
    if(scene.regions?.get(id))throw new Error(`${error.message}; the placed obstacle Region was not removed, so the GM must remove one copy`);
    return unplace(error);
  }
  await confirmPlaced(()=>JSON.stringify(scene.regions?.get(id)?.toObject(true)??null)===snaps[id],id);
  return `${actor.name}: put down ${entry.name||"the obstacle"} on the carrier's square.${await clearCarrier(actor,guard,entry.id,held.id,consumedOperations())}`;
}

// Every copy of the obstacle `entry` is, read now: its stored copy, another
// stored copy picked up since `before` from its source or placement, each
// placed Region and its source Region. A command ends as intended only when
// exactly one copy is left, where the command meant it to be.
function copiesOf(entry,scene,before) {
  const stored=rawStore()[entry.id]??null,twins=twinsOf(entry.id,before,entry.from,entry.placing),placed=entryPlacements(entry,scenesOf(scene)).length,source=sourceBack(entry,scene);
  return {stored,twins,placed,source,count:(stored?1:0)+twins.length+placed+(source?1:0)};
}
// Each consuming command's intended end state, read after its last write.
// Placed: consumed, with exactly one placed Region matching it and no source.
const placedOnce=(entry,actor,scene)=>{const placed=entryPlacements(entry,scenesOf(scene));return !rawStore()[entry.id]&&placed.length===1&&placementMatches(placed[0],entry)&&!sourceBack(entry,scene);};
const INTENDED={
  "pick-up":(entry,actor,scene)=>rawStore()[entry.id]?.carrier===actor.uuid&&actor.system.carriedObstacle?.id===entry.id&&!sourceBack(entry,scene),
  "put-down":placedOnce,
  "cancellation":(entry,actor,scene)=>!rawStore()[entry.id]&&sourceBack(entry,scene),
  "correction":placedOnce,
};
// An adoption, or a record repair, ends as a pick-up does.
INTENDED.adoption=INTENDED["pick-up"];
// What is left of `entry`, as read now, for the GM to check.
// The copies of `entry` that exist besides its stored copy, in words ("" if none).
function copiesLeft(entry,actor,scene,before) {
  const {twins,placed,source}=copiesOf(entry,scene,before),whose=carrier=>carrier===actor.uuid?"this character":carrier?"another character":"no character";
  return [...twins.map(twin=>`a copy picked up meanwhile (${twin.id}) names ${whose(twin.carrier)}`),...(placed?[`${placed} placed Region${placed>1?"s":""} of it exist${placed>1?"":"s"}`]:[]),...(source?["its source Region is back"]:[])].join(" and ");
}
// A single copy elsewhere is named, never called lost; two or more are a
// conflict for the GM, and none of them is removed.
function observed(entry,actor,scene,before) {
  const {stored,twins,placed,source,count}=copiesOf(entry,scene,before),whose=carrier=>carrier===actor.uuid?"this character":carrier?"another character":"no character";
  const copies=[stored?`its stored copy names ${whose(stored.carrier)}`:"no stored copy",...twins.map(twin=>`a copy picked up meanwhile (${twin.id}) names ${whose(twin.carrier)}`),placed?`${placed} placed Region${placed>1?"s":""}`:"no placed Region",source?"its source Region":"no source Region"];
  const name=entry.name||"the obstacle",check=!count?`check ${name} and recreate it if it should still exist`:count>1?`check ${name} and keep only one of its ${count} copies, as none was removed`:`check ${name}`;
  return `${copies.join(", ")}, and this character's record ${actor.system.carriedObstacle?.id===entry.id?"names it":"doesn't name it"}; the GM must ${check}`;
}
// Settles every consuming command (pick-up, put-down, cancel, reconcile, adoption),
// failed or not, on the primary GM. `entry()` is its stored copy (null before
// it is known). It succeeds only if its INTENDED state holds; else it reports
// what is left. `before` and `recorded` (the store and record when it began)
// only judge what is safe to clear. From the final store:
// - the copy and another both this character's: if both were before, nothing
//   is changed and the GM told; else the copy is stored without a carrier;
// - its record names a copy given to another carrier (or none), or one gone
//   while the obstacle still exists: the record is cleared while still as read
//   (`consumed`: a successful put-down or correction clears it itself);
// - gone with no copy left: the record is kept and the GM told;
// - a stored obstacle this character holds that its record doesn't name is
//   reported with the repair, never cleared or moved.
async function settled(actor,entry,what,scene,run,consumed=false,wrote=null) {
  const before=rawStore(),recorded=actor.system.carriedObstacle?.id;let result,failure;
  try{result=await run();}catch(error){failure=error;}
  const copy=entry();
  const missed=!failure&&copy&&primaryGM()&&!(copiesOf(copy,scene,before).count===1&&INTENDED[what](copy,actor,scene));
  let {note="",refuse=false}=primaryGM()?await settleOwnership(actor,before,recorded,copy,what,scene,consumed&&!failure&&!missed,wrote):{};
  if(missed)failure=new Error(`The ${what} did not finish as intended: ${observed(copy,actor,scene,before)}.`);
  const held=primaryGM()&&!refuse&&Object.values(rawStore()).find(copy=>copy?.carrier===actor.uuid);
  const advice=held&&actor.system.carriedObstacle?.id!==held.id&&repairAdvice(actor,held);
  // Said once, even when the command already advised it.
  if(advice&&!`${failure?.message??result}${note}`.includes(advice))note+=` The character holds ${held.name||"another obstacle"} (${held.id}) but its record doesn't name it; ${advice}.`;
  if(failure){if(note)failure.message=`${failure.message.replace(/\.?$/,".")}${note}`;throw failure;}
  if(refuse)throw new Error(`${result}${note}`);
  return `${result}${note}`;
}
async function settleOwnership(actor,before,recorded,entry,what,scene,consumed,wrote=null) {
  const id=entry?.id;if(!id)return {};
  const store=rawStore(),now=store[id]??null,name=entry.name||"the obstacle",record=structuredClone(actor.system.carriedObstacle??{});
  const others=Object.values(store).filter(copy=>copy?.carrier===actor.uuid&&copy.id!==id);
  // Two copies stored for this character before the command began aren't
  // its doing: reported, never changed.
  if(now?.carrier===actor.uuid&&others.some(copy=>before[copy.id]?.carrier===actor.uuid)&&before[id]?.carrier===actor.uuid)return {refuse:true,note:` This character already held ${id} and ${others[0].id} in the GM's records, so nothing was changed; the GM must edit the stored records so only one names it.`};
  if(now?.carrier===actor.uuid&&others.length) {
    // Stored without a carrier while still so; a write that lost it (a hook)
    // saves it once more while it is still missing, then reports what persisted.
    const orphan=async expect=>writeCarried(id,{...now,carrier:""},guardOf(what,()=>JSON.stringify(rawStore()[id]??null)!==JSON.stringify(expect)||!holdsOther(actor.uuid,id)?"the GM's records changed meanwhile":null));
    try{await orphan(now);}
    catch(error){
      let why=`storing ${name} without a carrier failed (${error.message.replace(/\.$/,"")})`;
      const gone=()=>!rawStore()[id]&&!twinned(id,before,entry.from,entry.placing)&&!entryPlacements(entry,scenesOf(scene)).length;
      try{if(!gone())throw null;await orphan(null);}catch(again){
        if(again)why+=`, and saving ${name} (${id}) again failed (${again.message.replace(/\.$/,"")})`;
        return {refuse:true,note:` This character holds another obstacle, ${why}${gone()?"; the GM must recreate it if it should still exist":rawStore()[id]?.carrier===actor.uuid?`; ${id} and ${others[0].id} are both stored for this character, so the GM must edit the stored record to remove one carrier`:`, so the GM must check which character carries ${name}`}.`};
      }
    }
    return {refuse:true,note:` This character now holds another obstacle, so ${name} was stored without a carrier; ${ADOPT_LATER}.${record.id===id?` The character's record still names it; ${repairAdvice(actor,others[0])}.`:""}`};
  }
  if(record.id!==id||now?.carrier===actor.uuid)return {};
  // A record this command wrote, or a copy reassigned meanwhile, isn't this character's.
  const whose=now?.carrier?"another character":"no character",lost=now?(now.carrier!==before[id]?.carrier?`The GM's record of ${name} was given to ${whose} meanwhile`:recorded!==id?`The GM's record of ${name} names ${whose}`:null)
    :consumed?null:twinned(id,before,entry.from,entry.placing)?`Another character picked up ${name} from its Region meanwhile`
    :entryPlacements(entry,scenesOf(scene)).length?`${name} was placed meanwhile`:sourceBack(entry,scene)?`The GM's record of ${name} was removed meanwhile, and its Region is still on its scene`:"";
  // A command that says which record it wrote (`wrote`) has any other record
  // naming the copy kept and reported: it was saved by someone else meanwhile.
  if(lost&&wrote&&!restoredMatches(wrote.record,record))return {note:` ${lost}; this character's record names it but wasn't written by this ${what}, so it was kept; the GM must check it.`};
  if(lost==="")return {note:` The GM's record of ${name} is gone and no copy of it is left, so the character's record was kept; the GM must check which character carries it and recreate the obstacle if it should still exist.`};
  if(!lost)return {};
  try{await clearIfUnchanged(actor,{"system.carriedObstacle":value=>JSON.stringify(value??{})===JSON.stringify(record)},{label:"The character's obstacle record",guard:guardOf(what,()=>holdsOther(actor.uuid,null)?"another obstacle was given to this character":null)});}catch{}
  // Kept while another obstacle is held: settled() advises the repair.
  const left=actor.system.carriedObstacle?.id;
  return {note:` ${lost}; this character no longer carries it, ${!left?"so its record was cleared":left!==id||holdsOther(actor.uuid,null)?"and its record was kept":`but its record was not cleared, so the GM must ${recordRemedy(actor,id,scene)??"clear it with Put down as GM"}`}.`};
}

// Clears the mirror and any pending operation under the caller's guard,
// while the record still names `recordId` or `seen` (as captured before the
// consuming write); returns a note when that write didn't save.
async function clearCarrier(actor,guard,recordId,seen,consumedOps) {
  const live=obstacleOperation(actor),mirror=actor.system.personalOperation;
  const unchanged={...guard,expect:()=>guard.expect?.()??(carriedEntry(actor,{gm:true})?"another obstacle was given to this character":![recordId,undefined,seen].includes(actor.system.carriedObstacle?.id)||JSON.stringify(obstacleOperation(actor))!==JSON.stringify(live)?"the character's record changed":null)};
  // An obstacle action's mirror that no live GM record backs, as it is at the
  // write, and (given `consumedOps`, a put-down's) naming exactly an operation
  // the consuming write removed, by owner and attempt: any other is kept,
  // whenever it arrived.
  const pending=value=>value?.kind==="obstacleCarry"&&!(live&&live.attempt===value.attempt)&&(consumedOps===undefined||consumedOps.some(operation=>operation.owner===value.owner&&operation.attempt===value.attempt));
  let failure,cleared=pending(mirror)?["system.personalOperation"]:[];
  const operationCleared=document=>!cleared.includes("system.personalOperation")||document.system.personalOperation?.kind!=="obstacleCarry";
  try{({cleared}=await clearIfUnchanged(actor,{"system.carriedObstacle":()=>true,"system.personalOperation":pending},{saved:document=>carriedSaved({})(document)&&operationCleared(document),label:"The character's obstacle record",guard:unchanged}));return "";}
  catch(error){failure=error;cleared=error.result?.cleared??cleared;}
  // Advice that clears the record or puts down again is not given while the
  // character holds another obstacle: settled() advises the repair.
  const why=failure.message.replace(/\.$/,""),other=holdsOther(actor.uuid,recordId);
  if(failure instanceof TransferStopped)return ` ${why}${other?"":"; the character's record was left for the active GM to clear"}.`;
  const notes=[];
  if(!carriedSaved({})(actor))notes.push(`${why}${other?"":"; put it down again to clear the character's record"}`);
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
  if(kind==="putDown"&&payload.release===true&&!user.isGM)throw new Error("Only the GM sets down an obstacle for a carrier who can't act.");
  const ruleset=activeRuleset(state);
  const gmRelease=kind==="putDown"&&user.isGM&&payload.release===true;
  // Released by the GM: a carrier who can't act, or a conscious one lying prone.
  const releasable=()=>!controlsAvailable(actor.system,{ruleset})||Boolean(actor.system.pedestrian?.prone);
  const entry=carriedEntry(actor,{gm:user.isGM}),system=authoritative(actor,entry);
  // A retry of an interrupted pick-up: by its carrier, or by the GM for an
  // orphaned copy, whose carrier is then rebound to this character.
  // The GM can also take over an orphaned reservation found by its source
  // Region, when the recreated carrier has no record of it.
  // On the named counter's scene, once it is checked to be this character's.
  const requested=kind==="pickUp"&&user.isGM&&!entry&&payload.tokenUuid?globalThis.foundry?.utils?.fromUuidSync?.(payload.tokenUuid):null;
  if(kind==="pickUp"&&user.isGM&&!entry&&payload.tokenUuid&&(requested?.documentName!=="Token"||requested.actor?.uuid!==actor.uuid))throw new Error("Select this character's owned scene token first.");
  const lookupScene=requested?.parent??correctionScene(actor);
  const orphanReservation=kind==="pickUp"&&user.isGM&&!entry?Object.values(carriedStore()).find(candidate=>candidate?.from?.region===payload.regionId&&candidate.from.scene===lookupScene?.id&&!candidate.placing&&!globalThis.foundry?.utils?.fromUuidSync?.(candidate.carrier)&&sceneById(candidate.from.scene)?.regions?.get(payload.regionId))??null:null;
  const resumable=kind==="pickUp"&&entry&&entry.from?.region===payload.regionId&&sceneById(entry.from.scene)?.regions?.get(payload.regionId)?entry:orphanReservation;
  // Snapshot with the eligibility check; scheduling writes only over it.
  const key=OPERATION+actor.uuid,checkedOperation=rawStore()[key]??null,former=formerOperation(kind==="putDown"?entry:resumable,actor);
  // The stored copy and the character's record the command decides on, read
  // once before its first await: checked again once the awaits return, and
  // (the record) at every write before a put-down consumes the copy. A newer
  // operation or mirror is handled by the writes themselves (endOperation,
  // clearCarrier's consumed operations).
  const inputs=()=>JSON.stringify([carriedEntry(actor,{gm:user.isGM})??null,actor.system.carriedObstacle??{}]),decidedOn=inputs(),record=structuredClone(actor.system.carriedObstacle??{});
  if(gmRelease) {
    if(!carryingObstacle(system))throw new Error("This character is not carrying an obstacle.");
    if(!releasable()&&actor.system.onFoot!==false)throw new Error("Only a carrier who can't act or is prone is released by the GM; the carrier puts it down.");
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
  if(inputs()!==decidedOn)throw new Error("This character's obstacle records changed while its counter was found; try again.");
  if(!userCanViewScene(token.parent,user))throw new Error(SCENE_NOT_VISIBLE);
  if(offEncounterScene(token,state))throw new Error(OFF_ENCOUNTER_SCENE);
  // A retry is of the reservation on this counter's own scene only.
  // A choice made from the sheet names its scene: a stale one, sent after the
  // counter changed scene, is refused rather than meeting a same-id Region.
  // An interrupted pick-up on another scene is named first: choosing again can't fix it.
  if(kind==="pickUp"&&resumable&&resumable.from?.scene!==token.parent.id)throw new Error(RESUME_ON_OTHER_SCENE);
  if(kind==="pickUp"&&typeof payload.sceneId==="string"&&payload.sceneId!==token.parent.id)throw new Error("This obstacle was chosen on another scene; choose it again from this character's sheet.");
  const region=kind==="pickUp"?reachableRegion(token,payload.regionId,tokenPose,actor,user,resumable?.id):null;
  if(kind==="putDown"&&!entry) {
    // A departed carrier's stored copy is resolved only by a GM correction.
    const backing=carriedStore()[actor.system.carriedObstacle?.id];
    if(!user.isGM&&backing&&carrierGone(backing))throw new Error("This character's obstacle record belongs to a stored copy whose carrier no longer exists; the GM must finish or correct it with a GM correction (cancelObstaclePickUp, reconcileObstaclePutDown or adoptCarriedObstacle).");
    // Cleared only while this character has no stored copy and mirrors this id.
    const mirroredId=actor.system.carriedObstacle?.id;
    const unbacked=guardOf("put-down",()=>!carriedEntry(actor,{gm:user.isGM})&&actor.system.carriedObstacle?.id===mirroredId?null:"this character's carried obstacle changed during the put-down");
    if(placedRegions(actor.system.carriedObstacle?.id,game.scenes?.contents??[token.parent]).length)return `${actor.name}: the obstacle was already put down.${await clearCarrier(actor,unbacked,mirroredId,mirroredId)}`;
    if(user.isGM)return `${actor.name}: no stored obstacle matches this character's record, so the record was cleared. Recreate the obstacle if it should still exist.${await clearCarrier(actor,unbacked,mirroredId,mirroredId)}`;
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
    // A GM release holds only while the carrier still can't act, on foot,
    // checked again at every write before the copy is consumed.
    const released=gmRelease?()=>actor.system.onFoot===false?"the carrier is no longer on foot":!releasable()?"the carrier can act again, so it puts the obstacle down itself":null:null;
    const attempt={original:checkedOperation,endOperation:superseded?checkedOperation:null,former,released,record};
    return kind==="pickUp"?completePickUp(actor,token,region,tokenPose,resumed,attempt):completePutDown(actor,token,tokenPose,entry,attempt);
  }
  const start=phaseStamp(state),handlingPhases=obstacleHandlingPhases(ruleset),operation=Object.freeze({kind:"obstacleCarry",action:kind,owner:actor.uuid,user:user.id,encounter:state.id,scene:token.parent.id,token:token.id,attempt:foundry.utils.randomID(),region:region?.id??"",entry:kind==="putDown"?entry.id:"",start,at:start+handlingPhases});
  // Saved uncommitted, and committed once mirror and pace are saved.
  const uncommitted={...operation,committed:false},guard=tracked("obstacle command",key,checkedOperation);
  const previous={operation:structuredClone(actor.system.personalOperation??{}),pace:actor.system.pedestrian?.pace};
    // The mirror and the stationary pace must both persist.
  const mirrored=document=>JSON.stringify(document.system.personalOperation??{})===JSON.stringify(operation);
  const stationary=document=>document.system.pedestrian?.pace==="stationary";
  let sent=uncommitted;
  try{
    await writeOperation(actor,uncommitted,guard);
    await confirmedUpdate(actor,{"system.personalOperation":replace(operation),"system.pedestrian.pace":"stationary"},document=>mirrored(document)&&stationary(document),"The obstacle action",guard);
    sent={...operation,committed:true};
    await writeOperation(actor,sent,guard);
  }catch(error){
    // Without authority nothing more changes; the active GM discards the rest.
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
  return `${actor.name}: ${kind==="pickUp"?`picking up ${region.name}`:"putting the obstacle down"}; completes in ${handlingPhases} phases (one turn).`;
}

// Runs every authorised obstacle operation from the GM record and clears
// mirrors of `people` that no record backs; each runs at most once a phase.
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

// A carrier who is unconscious or dead drops the obstacle in their own square (Sacha, 2026-12-25). Read from the GM's
// store, so a carrier who was already out in a world saved before the rule drops it too. It is the GM's release, done
// without being asked: the same one-time put-down, stopped if the carrier comes round before the copy is consumed. One
// aboard a vehicle, with no single counter to drop it from, or whose pick-up never finished, keeps it.
export async function dropFromHelpless(state,{tokenPose}) {
  const reports=[],failures=[];
  for(const entry of Object.values(carriedStore())) {
    if(!entry?.carrier||!primaryGM())continue;
    const actor=await fromUuid(entry.carrier).catch(()=>null);
    if(actor?.type!=="driver"||conscious(actor.system)||actor.system.onFoot===false||carriedEntry(actor)?.id!==entry.id)continue;
    const counters=state?.active?encounterCounters(actor,state):scenesOf(globalThis.canvas?.scene).flatMap(scene=>countersOn(actor,scene));
    if(counters.length!==1||offEncounterScene(counters[0],state)||sourceBack(entry,counters[0].parent))continue;
    const released=()=>actor.system.onFoot===false?"the carrier is no longer on foot":conscious(actor.system)?"the carrier has come round":null;
    try{reports.push(`${actor.name} is unconscious or dead and drops the obstacle. ${await completePutDown(actor,counters[0],tokenPose,entry,{endOperation:obstacleOperation(actor),released,record:structuredClone(actor.system.carriedObstacle??{})})}`);}
    // One who came round or got aboard meanwhile keeps it: nothing failed.
    catch(error){if(!released())failures.push({name:actor.name,error});}
  }
  return {reports,failures};
}

// Completes or cancels a pending pick-up or put-down when its turn has passed.
export async function finishObstacleHandling(actor,state,{reset=false,tokenPose}={}) {
  const operation=obstacleOperation(actor),mirror=actor.system.personalOperation?.kind==="obstacleCarry";
  // Every write expects the GM record as found, so a newer one is kept.
  const guard=tracked("phase",OPERATION+actor.uuid,operation);
  const clearMirror=async report=>{
    try{await clearIfUnchanged(actor,{"system.personalOperation":value=>value?.kind==="obstacleCarry"},{label:"The finished obstacle action",guard});}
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
  const ruleset=activeRuleset(state);
  if(!reset&&operation.encounter===state.id&&operation.at>phaseStamp(state))return;
  // The record is consumed first, so the operation runs at most once.
  try{await writeOperation(actor,null,guard);}
  catch(error){
    if(error instanceof TransferStopped)return `${actor.name}: obstacle ${operation.action==="pickUp"?"pick-up":"put-down"} left for the active GM; ${error.reason}.`;
    return `${actor.name}: obstacle ${operation.action==="pickUp"?"pick-up":"put-down"} waits; ${error.message.replace(/\.$/,"")}, so it is tried again when next checked.`;}
  let report;
  try{
    if(reset||operation.encounter!==state.id)throw new Error("unfinished obstacle handling cleared for a new encounter");
    if(!controlsAvailable(actor.system,{ruleset})||actor.system.onFoot===false)throw new Error("the character can no longer act");
    if(actor.system.pedestrian?.prone)throw new Error("the character is prone");
    if(!state.participants?.includes(actor.uuid))throw new Error("the character is no longer in the encounter");
    const token=globalThis.game?.scenes?.get?.(operation.scene)?.tokens?.get(operation.token)??actor.getActiveTokens(false,true).find(candidate=>candidate.parent?.id===operation.scene&&candidate.id===operation.token);
    if(token&&token.actor?.uuid!==actor.uuid)throw new Error("the character's counter is no longer on that scene");
    if(!token)throw new Error("the character's counter is no longer on that scene");
    // The counter must be on the encounter's scene (see OFF_ENCOUNTER_SCENE).
    if(!onEncounterScene(token,state))throw new Error("the character's counter isn't on the scene the encounter is running on");
    // The player who asked must still own the character and see its scene.
    const requester=globalThis.game?.users?.get?.(operation.user);
    if(!requester||!actor.testUserPermission(requester,"OWNER"))throw new Error("the user who asked for it no longer owns the character");
    if(!userCanViewScene(token.parent,requester))throw new Error("the user who asked for it can no longer view that scene");
    if(operation.action==="pickUp") {
      // The GM's store, not the owner-editable mirror, says what is carried.
      if(carriedEntry(actor))throw new Error("the character is already carrying an obstacle");
      report=await completePickUp(actor,token,reachableRegion(token,operation.region,tokenPose,actor,requester),tokenPose);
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
