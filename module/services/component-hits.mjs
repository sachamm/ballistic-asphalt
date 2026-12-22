// SPDX-License-Identifier: GPL-3.0-only
// Retry safety for keyed hits (light, tire, wheelguard, turret and armor):
// per-hit progress records in GM-only storage (hit-store.mjs), keyed
// by actor UUID, hit key and part. A record's values before the hit (from) and
// after it (to) are compared with saved values, field by field: equal to "to"
// is applied, equal to "from" is still missing, and anything else is a
// conflict that stops for GM review. The rules are in docs/rules-sources.md
// (retry safety).
import {readEncounter,saveEncounter,mutateEncounter,assertActiveGM} from "./encounter-store.mjs";
import {readProgress,updateProgress,ensureHitStore} from "./hit-store.mjs";

export const isCount=value=>Number.isSafeInteger(value)&&value>=0;
export const isText=value=>typeof value==="string";
const plain=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);

// The pending queue head's key: the encounter id and how many hits it has
// resolved. The count is saved with the queue shift, so the key is stable
// across retries and never reused within the encounter. No extra write.
export function pendingHitKey(state) {
  // Only an encounter saved before the count existed lacks it; null is malformed.
  const count=state.resolvedHits===undefined?0:state.resolvedHits;
  if(!isText(state.id)||!state.id||!isCount(count))throw new Error("The encounter's pending-hit progress record is malformed; no damage was applied. The hit stays pending for GM review.");
  return `${state.id}:${count}`;
}

// The from/to records of one written document: the same counted fields.
// Every field a damage write sets is recorded, so a retry can complete exactly
// the ones that did not save. check defaults to a count.
export const isValues=(fields,check=isCount)=>value=>plain(value)&&Object.keys(value).length===fields.length&&fields.every(field=>check(value[field]));

// The one comparison rule. Returns the fields still missing, or null for a
// conflict: a saved value that is neither the value before nor after the hit.
export function missingFields(saved,from,to) {
  const missing=[];
  for(const field of Object.keys(to)) {
    if(saved[field]===to[field])continue;
    if(saved[field]!==from[field])return null;
    missing.push(field);
  }
  return missing;
}
const values=(record,fields)=>fields.map(field=>record?.[field]).join("/");
export const conflictError=(label,saved,marker)=>{const fields=Object.keys(marker.to);return new Error(`${label} is ${values(saved,fields)}, neither its value before this hit (${values(marker.from,fields)}) nor after it (${values(marker.to,fields)}); nothing more was applied and the saved value is kept. The hit stays pending for GM review.`);};

// On retry, a record for this hit: the fields still to write with the
// recorded "to" (none when applied; some when partly or not saved), or a
// thrown conflict.
// record: the state of a validated GM encounter record ({written}), the only
// kind whose written mark ends the check; a flag marker passes none. A record
// not marked written whose change is already (even partly) saved holds for
// the GM: that value may be this hit's unconfirmed write or another write's.
export function recordedMissing(saved,marker,label,record=null) {
  if(record?.written)return [];
  const missing=missingFields(saved,marker.from,marker.to);
  if(!missing)throw conflictError(label,saved,marker);
  if(record&&missing.length<Object.keys(marker.to).filter(field=>marker.from[field]!==marker.to[field]).length)throw unconfirmedChange(label);
  return missing;
}
// How a stop ends: a queued hit stays pending; a direct command keeps nothing to retry.
export const stopText=queued=>queued?"The hit stays pending for GM review.":"Nothing is pending for a retry: check the vehicle, then apply the damage again if needed.";
export const unconfirmedChange=label=>new Error(`${label} already shows this hit's damage, but its write was never confirmed, so it may be this hit's or another write's; nothing more was applied. Check it, then restore the value before the hit and advance again, or discard the hit. The hit stays pending for GM review.`);
// Structural equality: arrays in order, objects whatever their key order.
export const same=(a,b)=>a===b||(Boolean(a)&&Boolean(b)&&typeof a==="object"&&typeof b==="object"&&Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(key=>Object.hasOwn(a,key)&&same(a[key],b[key])));
// Tire-loss events recorded with a tire hit, so the retry can still run them.
export const isTireEvents=value=>plain(value)&&Number.isSafeInteger(value.classChange)&&typeof value.handlingLost==="boolean"&&typeof value.forcedCrash==="boolean"&&Array.isArray(value.hazards)&&value.hazards.every(hazard=>plain(hazard)&&isText(hazard.corner)&&isCount(hazard.difficulty));
// A turret hit's fire effect carries the hit's key, so a retry finds this
// hit's effect by id, never by an identical modifier and expiry.
export const isFireEffect=key=>value=>value===null||(plain(value)&&Object.keys(value).length===3&&value.hit===key&&Number.isSafeInteger(value.modifier)&&Number.isSafeInteger(value.expires));
// Whether the recorded fire effect saved: true when exactly one effect has its
// id and its contents; false when none has its id. Any other effect with the
// id (changed contents or a duplicate) is a conflict for GM review.
export function fireSaved(actor,fire) {
  const found=(actor.system.turnState?.fireEffects??[]).filter(effect=>effect?.hit===fire.hit);
  if(!found.length)return false;
  if(found.length===1&&found[0].modifier===fire.modifier&&found[0].expires===fire.expires)return true;
  throw new Error(`${actor.name}: the fire effect saved for this hit differs from the one recorded (modifier ${fire.modifier}, expires ${fire.expires}); nothing more was applied. The hit stays pending for GM review.`);
}
// Damage only lowers recorded values and only sets loss flags. A record that
// raises a value, or clears a flag, is malformed.
// Fields in `set` are assigned a fixed value rather than lowered, and are only
// required to be present on both sides.
export const lowers=(record,set=[])=>plain(record?.from)&&plain(record?.to)&&Object.keys(record.from).length===Object.keys(record.to).length&&Object.keys(record.to).every(field=>Object.hasOwn(record.from,field)&&(set.includes(field)||(typeof record.to[field]==="boolean"?!(record.from[field]&&!record.to[field]):record.to[field]<=record.from[field])));

// Per-hit progress records in the GM's encounter state.
export const recordId=(actor,key,part)=>`${actor.uuid}|${key}|${part}`;
const malformedRecord=actor=>new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
function records(state,actor) {
  const all=readProgress();
  if(all!==undefined&&!plain(all))throw malformedRecord(actor);
  return all??{};
}
// planned: saved before its write; written: its armor and fire writes
// confirmed. No other status is ever written, so any other is malformed.
const STATUSES=["planned","written"];

// This hit's stored record marker, else null; `written` once its write was
// confirmed. Flag markers are never read (see holdLegacyHit).
export function recordMarker(state,actor,key,part,fields,consistent=()=>true) {
  // The hit's steps record is checked too, before any effect.
  stepsOf(state,actor,key);hitRecordIds(state,actor,key,partKind(part));
  const raw=records(state,actor)[recordId(actor,key,part)];
  if(raw===undefined)return null;
  if(!plain(raw)||raw.actor!==actor.uuid||raw.key!==key||raw.part!==part||!STATUSES.includes(raw.status)||!plain(raw.marker)||raw.marker.key!==key)throw malformedRecord(actor);
  const marker=raw.marker,written=raw.status==="written";
  for(const [field,check] of Object.entries(fields))if(!check(marker[field]))throw malformedRecord(actor);
  if(!consistent(marker))throw malformedRecord(actor);
  // migrated: saved by the version before item issue marks (migrateHitStore).
  return {...marker,written,migrated:raw.migrated===true};
}

// The record parts each kind of keyed hit (armor or turret; tire; light; a
// queued pedestrian's injury) may carry, beside its steps and any conflict
// hold; the damage record whose write every follow-up step comes after
// (steps beside that record unwritten, or without it, are malformed); the
// first record it saves, which alone releases a legacy hold; and the upgrade
// cutoff it is held by. A pedestrian hit keeps no damage record: its one step
// is its injury. One table for every record read (recordMarker) and the
// legacy-hold check (holdLegacyHit).
// injured: the people a hit of the kind may injure, with what the GM needs to
// finish each by hand ({id, name, entry}: entry is its damage and dice): a
// crew member's from the written armor record, a queued pedestrian's from
// the hit's own amount.
// requires: what the record set must hold given which records are there
// (has(part), or has("guard:") for any guard record), its saved target and
// whether the hit can meet a wheelguard (eligible). A tire hit's steps come
// only after its tire record, a tire or guard record only after its target,
// and a tire record whose target names a guard on a guard-eligible hit only
// beside that guard's record (an interception or a bypass is recorded before it).
const HIT_KINDS={
  armor:{parts:part=>part==="armor",damage:"armor",first:"armor",cutoff:"armor",injured:({all,prefix})=>{const record=all?.[`${prefix}armor`];return record?.status==="written"&&Array.isArray(record.marker?.crew)?record.marker.crew.filter(plain).map(member=>({id:member.id,name:game.actors?.get?.(member.id)?.name??member.id,entry:member})):[];}},
  tire:{parts:part=>["target","tire"].includes(part)||/^guard:[A-Za-z0-9]+$/.test(part),damage:"tire",first:"target",cutoff:"tire",injured:()=>[],requires:({has,target,eligible})=>(!has("steps")||has("tire"))&&(!(has("tire")||has("guard:"))||Boolean(target))&&!(has("tire")&&eligible&&target?.guard&&!has("guard:"))},
  light:{parts:part=>part==="light",damage:"light",first:"light",cutoff:"light",injured:()=>[]},
  pedestrian:{parts:()=>false,damage:null,first:null,cutoff:"armor",injured:({hit,actor,actorId})=>hit&&isCount(hit.amount)?[{id:actorId,name:actor.name,entry:{received:hit.amount}}]:[]}
};
// A queued hit's kind (HIT_KINDS); target is its actor, when known.
export const hitKind=(hit,target=null)=>target?.type==="driver"?"pedestrian":hit?.tire!==undefined?"tire":hit?.searchlight?"light":"armor";
// A crew member found no longer aboard when their injury step ran
// (injureCrew): recorded with the hit, apart from the GM's note, so settling
// never reads it as an interrupted injury, even once the note is acknowledged.
const DEPARTURE=/^aboard:[A-Za-z0-9]+$/;
// It keeps the GM's note text and whether that note was saved (noted), so
// settling recreates a note whose save failed instead of losing the injury.
// This hit's saved departure for one crew member: its marker, null if none.
// Once saved, their injury is the GM's (the note), never applied, even if a
// failed note save left their step unapplied and they have since rejoined.
export function departureOf(state,actor,key,id) {
  const raw=records(state,actor)[recordId(actor,key,`aboard:${id}`)];
  if(raw===undefined)return null;
  if(raw?.status!=="written"||raw.marker?.key!==key||raw.marker?.person!==id||!isText(raw.marker?.text)||typeof raw.marker?.noted!=="boolean"||!["undefined","boolean"].includes(typeof raw.marker?.acknowledged))throw malformedRecord(actor);
  return raw.marker;
}
// acknowledged: the GM acknowledged its note (acknowledgeDeparture), so it is
// never recreated, even if the write marking it noted failed.
export const recordDeparture=(state,actor,key,id,text,noted,acknowledged=false)=>saveRecord(state,actor,recordId(actor,key,`aboard:${id}`),{actor:actor.uuid,key,part:`aboard:${id}`,status:"written",marker:{key,person:id,text,noted,...acknowledged?{acknowledged:true}:{}}},"crew departure");
// The GM acknowledging a departure note (its id names the actor, hit and
// person) marks the hit's departure record acknowledged first, while the hit
// is the queue head and the record is there; a failed mark leaves the note open.
const DEPARTURE_NOTE=/^(.+)\|([^|]+)\|aboard:([A-Za-z0-9]+)$/;
export async function acknowledgeDeparture(state,noteId) {
  const match=DEPARTURE_NOTE.exec(noteId??"");
  if(!match)return;
  const [,uuid,key,id]=match;
  if(!state.active||!state.pending?.length||pendingHitKey(state)!==key)return;
  const actor=await Promise.resolve().then(()=>fromUuid(uuid)).catch(()=>null)??{uuid,name:"A removed actor"};
  const left=departureOf(state,actor,key,id);
  if(left&&left.acknowledged!==true)await recordDeparture(state,actor,key,id,left.text,left.noted,true);
}
const partKind=part=>part==="armor"||part==="light"?part:"tire";
// The hit's whole record set, checked before any write a hit path makes
// (its target included): its steps, parts and HIT_KINDS requirements.
export function checkHitRecords(state,actor,key,kind,context={}) {
  stepsOf(state,actor,key);
  const prefix=recordId(actor,key,""),parts=hitRecordIds(state,actor,key,kind).map(id=>id.slice(prefix.length));
  const has=name=>name.endsWith(":")?parts.some(part=>part.startsWith(name)):parts.includes(name);
  const target=parts.includes("target")?savedTarget(state,actor,key):null;
  if(!(HIT_KINDS[kind].requires?.({has,target,...context})??true))throw malformedRecord(actor);
}
function hitRecordIds(state,actor,key,kind) {
  const prefix=recordId(actor,key,""),all=records(state,actor),ids=Object.keys(all).filter(id=>id.startsWith(prefix));
  if(ids.some(id=>{const part=id.slice(prefix.length);return !["steps","conflict"].includes(part)&&!DEPARTURE.test(part)&&!HIT_KINDS[kind].parts(part);}))throw malformedRecord(actor);
  if(HIT_KINDS[kind].damage&&ids.includes(prefix+"steps")&&all[prefix+HIT_KINDS[kind].damage]?.status!=="written")throw malformedRecord(actor);
  return ids;
}
// The one check before every progress write and every effect that follows
// it: this client is the active GM, and the hit is still the saved
// encounter's queue head, so a stale or handed-over resolution stops.
export function assertResolver(state,actor,key) {
  assertActiveGM();
  const now=readEncounter();
  if(now.id!==state.id||!now.pending?.length||pendingHitKey(now)!==key)throw new Error(`${actor.name}: hit ${key} is no longer this encounter's queue head; nothing more was saved or applied.`);
}
// Saves one record change and confirms it in the GM-only store; the resolver
// is checked before, inside the serialized write, and after the read-back.
async function saveRecord(state,actor,id,value,what,{hold=true}={}) {
  // Stamped per save, so another client's equal record is never read back as ours.
  if(value!==undefined)value={...value,attempt:foundry.utils.randomID()};
  const expected=structuredClone(value),before=structuredClone(records(state,actor)[id]);
  const key=id.split("|")[1],check=()=>assertResolver(state,actor,key);
  check();
  let error=null;
  try{await updateProgress(latest=>{const all=plain(latest)?latest:{};if(value===undefined)delete all[id];else all[id]=value;return all;},check);}catch(caught){error=caught;}
  let found,readable=true;try{found=readProgress()?.[id];}catch{readable=false;}
  if(!readable||!sameValue(found,expected)) {
    const failed=new Error(`${actor.name}: the progress of this hit (${what}) was not saved${error?` (${error.message})`:""}; the hit stays pending for GM review.`);
    // A record saved changed (by another write), or one that was there before
    // this save and is gone after it, could change what a retry does with this
    // hit (a lost record would let it apply again), so the hit is held for the
    // GM, never resumed from it (an unreadable store shows neither).
    if(hold&&readable&&!sameValue(found,before)) {
      const {held}=await holdHit(state,actor,key,`${actor.name}: the progress of hit ${key} was saved changed by another write, so a retry cannot rely on it; undo any part of the hit already applied, then acknowledge this note, and the hit applies in full (or discard the hit)`);
      if(held){failed.message+=" The hit is held for the GM.";failed.held=true;}
    }
    throw failed;
  }
  check();
}
// Saves a marker as planned before its write; refused while another hit on the
// actor is unconfirmed. If `unchanged` fails (or throws its own refusal) after
// the save, the plan is withdrawn, or the hit held if that cannot be saved.
// withdrawn: run once a refused plan's record is withdrawn, still within the
// withdrawal (its failure holds the hit like a failed withdrawal).
export async function planHit(state,actor,key,part,marker,unchanged=null,withdrawn=null) {
  const waiting=Object.values(records(state,actor)).some(entry=>entry?.actor===actor.uuid&&entry.key!==key&&entry.status==="planned");
  if(waiting)throw new Error(`${actor.name}: an earlier interrupted hit on it is resolved first; this hit waits for it. Nothing was applied.`);
  const id=recordId(actor,key,part);
  await saveRecord(state,actor,id,{actor:actor.uuid,key,part,status:"planned",marker},"planned damage");
  let error=null;
  try{if(unchanged&&!unchanged())error=new Error(`${actor.name} changed while this hit's damage was being recorded; nothing was applied, and the retry recomputes the hit.`);}
  catch(refusal){error=refusal;}
  if(error) {
    await withdrawOrHold(state,actor,key,async()=>{await saveRecord(state,actor,id,undefined,"plan withdrawn");if(withdrawn)await withdrawn();},"planned damage",error);
    throw error;
  }
}
// A tire as a hit identifies it: label, maximum, DP and loss flags.
export const tireIdentity=tire=>[tire?.label??"",tire?.max??null,tire?.value,Boolean(tire?.wheelLost),Boolean(tire?.missing)];
// A tire's identity for a hit (gameplay.mjs struckTire): its corner, place
// among that corner's tires (same), and their identities; the struck tire's
// own DP and flags, which this hit changes, are left out (its flags are
// saved apart, and checked before its write).
export const tireSpec=(tire,struck)=>JSON.stringify(struck?[tire.label??"",tire.max??null,null]:tireIdentity(tire));
export const lossFlags=tire=>[Boolean(tire?.wheelLost),Boolean(tire?.missing)];
export function tireTarget(actor,index,key) {
  const corner=actor.system.tires[index]?.corner,same=actor.system.tires.flatMap((tire,other)=>tire.corner===corner?[other]:[]),nth=same.indexOf(index);
  return {key,corner,nth,tires:same.map((other,place)=>tireSpec(actor.system.tires[other],place===nth)),flags:lossFlags(actor.system.tires[index]),dp:actor.system.tires[index]?.value,same};
}
// A keyed tire hit's saved target, and its text as tire and guard records name it.
export const savedTarget=(state,actor,key)=>recordMarker(state,actor,key,"target",{corner:isText,nth:isCount,tires:value=>Array.isArray(value)&&value.every(isText),flags:value=>Array.isArray(value)&&value.length===2&&value.every(flag=>typeof flag==="boolean"),dp:isCount,guard:value=>value===null||(plain(value)&&Object.keys(value).length===4&&isText(value.id)&&isCount(value.plastic)&&isCount(value.metal)&&isCount(value.durability))},raw=>raw.nth<raw.tires.length);
export const targetText=target=>JSON.stringify([target.corner,target.nth,target.tires,target.flags,target.dp,target.guard]);
// A hit's target identity (gameplay.mjs struckTire), saved before any plan.
export const recordHitTarget=(state,actor,key,{same:_,...marker})=>saveRecord(state,actor,recordId(actor,key,"target"),{actor:actor.uuid,key,part:"target",status:"written",marker},"struck tire");
// After a guard plan is withdrawn (nothing written), the target's guard
// snapshot takes the guard as it now is, so the retry recomputes the hit.
export async function refreshTargetGuard(state,actor,key,guard) {
  const id=recordId(actor,key,"target"),raw=records(state,actor)[id];
  if(!plain(raw)||!plain(raw.marker))throw malformedRecord(actor);
  await saveRecord(state,actor,id,{...raw,marker:{...raw.marker,guard}},"struck tire");
}
// The parts with a record for this hit whose name starts with prefix.
export const recordedParts=(state,actor,key,prefix)=>Object.keys(records(state,actor)).filter(id=>id.startsWith(`${actor.uuid}|${key}|${prefix}`)).map(id=>id.slice(`${actor.uuid}|${key}|`.length));
// Withdraws a plan or issue mark whose write was refused. If that save fails,
// the hit is held for the GM by a conflict record and note saved together on
// the latest encounter (the failed save retires this action's copy); if that
// fails too, the mark stays, and a retry finding its change saved
// without confirmation holds the hit (recordedMissing, markedItemWrites).
// Holds a hit for the GM by either of two independent saves, only while it is
// still this encounter's queue head: a hold record in the store, and its note
// in the encounter (holdConflictedHit holds on either; a note lost after the
// record is saved is saved again on retry). Each hold has its own note id.
async function holdHit(state,actor,key,text) {
  const id=recordId(actor,key,"conflict"),hold=foundry.utils.randomID(),noteId=`conflict:${key}:${hold}`;
  let holdError=null;
  try{await saveRecord(state,actor,id,{actor:actor.uuid,key,part:"conflict",status:"written",marker:{key,hold}},"hold",{hold:false});}catch(caught){holdError=caught;}
  await mutateEncounter(draft=>{
    if(draft.id!==state.id||!draft.pending?.length||pendingHitKey(draft)!==key)return;
    draft.reconcile=(draft.reconcile??[]).filter(note=>note?.id!==`stop:${key}`);
    noteForGM(draft,noteId,text,key);
  }).catch(()=>{});
  return {held:!holdError||(readEncounter().reconcile??[]).some(note=>note?.id===noteId),holdError};
}
async function withdrawOrHold(state,actor,key,withdraw,what,error) {
  try{await withdraw();return;}
  catch(withdrawError) {
    const {held,holdError}=await holdHit(state,actor,key,`${actor.name}: hit ${key} was refused after its ${what} was saved, and that mark could not be withdrawn; undo any part of the hit already applied, then acknowledge this note, and the hit applies in full (or discard the hit)`);
    if(held) {
      error.message=`${error.message} The ${what} could not be withdrawn (${withdrawError.message}), so the hit is held for the GM.`;
      // The hold's own note is the hit's one note.
      error.held=true;
    } else error.message=`${error.message} The ${what} could not be withdrawn (${withdrawError.message}) nor the hit held (${holdError.message}); the retry stops for the GM if that change is found saved.`;
  }
}
// A hit write another edit landed during (verified-write.mjs) is held: that
// edit may have been written over, so neither the write nor a retry is relied on.
export async function holdWriteConflict(state,actor,key,error) {
  try {
    const {held}=await holdHit(state,actor,key,`${error.message}; check that edit and undo any part of hit ${key} already applied, then acknowledge this note, and the hit applies in full (or discard the hit)`);
    if(held){error.message+=". The hit is held for the GM.";error.held=true;}
  } catch {}
}
// A hit held by a conflict record waits on its GM note; once the GM has
// undone any part applied and acknowledged it, the hit's records are cleared
// and it applies in full.
export async function holdConflictedHit(state,actor,key) {
  const id=recordId(actor,key,"conflict"),raw=records(state,actor)[id];
  let hold;
  if(raw!==undefined) {
    // Checked in full, so an incomplete entry never clears the hit's records.
    if(!plain(raw)||Object.keys(raw).some(field=>!["actor","key","part","status","marker","attempt"].includes(field))||raw.actor!==actor.uuid||raw.key!==key||raw.part!=="conflict"||raw.status!=="written"||!plain(raw.marker)||Object.keys(raw.marker).length!==2||raw.marker.key!==key||!isText(raw.marker.hold))throw malformedRecord(actor);
    hold=raw.marker.hold;
  } else {
    // A hold whose record could not be saved is kept by its note alone.
    const prefix=`conflict:${key}:`,held=[...(state.reconcile??[]).map(note=>note?.id),...(Array.isArray(state.holdAcks)?state.holdAcks:[])].find(entry=>isText(entry)&&entry.startsWith(prefix));
    if(held===undefined)return;
    hold=held.slice(prefix.length);
  }
  const noteId=`conflict:${key}:${hold}`,note=(state.reconcile??[]).find(entry=>entry?.id===noteId);
  if(note)throw Object.assign(new Error(`${note.text}. Nothing was applied.`),{held:true});
  // Released only by the GM's recorded acknowledgment; a note lost without one
  // is saved again and the hit stays held.
  if(!holdAcknowledged(state,noteId)) {
    const text=`${actor.name}: hit ${key} is held because a refused write's mark could not be withdrawn; undo any part of the hit already applied, then acknowledge this note, and the hit applies in full (or discard the hit)`;
    await saveNoteForGM(state,noteId,text,key);
    throw Object.assign(new Error(`${text}. Nothing was applied.`),{held:true});
  }
  const prefix=`${actor.uuid}|${key}|`;
  // The records go first (every hit keeps its progress there, never in a flag
  // marker), and the acknowledgment is consumed only once they read back gone
  // (a clearance cancelled without an error keeps it); one left by a failed
  // save names this hold's own note, so it never releases a later one.
  let error=null;
  const check=()=>assertResolver(state,actor,key);
  try{await updateProgress(latest=>{const all=plain(latest)?latest:{};for(const entry of Object.keys(all))if(entry.startsWith(prefix))delete all[entry];return all;},check);}catch(caught){error=caught;}
  const cleared=()=>{try{return !Object.keys(readProgress()??{}).some(entry=>entry.startsWith(prefix));}catch{return false;}};
  if(!error&&cleared()){state.holdAcks=state.holdAcks.filter(entry=>entry!==noteId);try{await saveEncounter(state);}catch(caught){if(!caught.writeAttempted)throw caught;error=caught;}}
  if(!cleared()||holdAcknowledged(readEncounter(),noteId))throw new Error(`${actor.name}: the acknowledged hold on hit ${key} could not be cleared${error?` (${error.message})`:""}; the hit stays pending for GM review.`);
}
// Whether the GM acknowledged a hold's note (acknowledgeReconciliation records it).
export const holdAcknowledged=(state,id)=>Array.isArray(state.holdAcks)&&state.holdAcks.includes(id);
// Whether this hit has a record for part, whatever its contents.
export const hasRecord=(state,actor,key,part)=>records(state,actor)[recordId(actor,key,part)]!==undefined;
// Withdraws a plan the retry finds stale before any of its change was saved.
export const withdrawPlan=(state,actor,key,part)=>saveRecord(state,actor,recordId(actor,key,part),undefined,"stale plan withdrawn");
// Records that the damage write was confirmed (status "written").
export async function markWritten(state,actor,key,part) {
  const id=recordId(actor,key,part),entry=records(state,actor)[id];
  if(entry&&entry.status!=="written")await saveRecord(state,actor,id,{...entry,status:"written"},"damage written");
}
// For an encounter from before hit records (no hitRecords mark), counts the
// hits up to the queue head (legacyHitsBefore). True when newly set, for the
// caller to save in one write before any hit.
// hitRecords: true kept armor and turret progress here; 2 tire hits too; 3
// light hits too. An older encounter's queue head may have its progress in
// flags for each kind added since, so each gets its own cutoff.
const RECORDS=3,recordsLevel=state=>state.hitRecords===true?1:[2,3].includes(state.hitRecords)?state.hitRecords:0;
const CUTOFFS={armor:["legacyHitsBefore",1],tire:["legacyTiresBefore",2],light:["legacyLightsBefore",3]};
export function legacyHitCutoff(state) {
  // A malformed counter saves no cutoff; it is taken once the counter is repaired.
  if(recordsLevel(state)===RECORDS||(state.resolvedHits!==undefined&&!isCount(state.resolvedHits)))return false;
  // The earlier version stopped at the first failing hit, so only the queue
  // head can have been interrupted.
  const cutoff=(state.resolvedHits===undefined?0:state.resolvedHits)+(state.pending?.length?1:0);
  let changed=false;
  for(const [field,from] of Object.values(CUTOFFS))if(recordsLevel(state)<from&&state[field]===undefined){state[field]=cutoff;changed=true;}
  return changed;
}
function legacyHit(state,key,part) {
  const [field,from]=CUTOFFS[part],before=recordsLevel(state)<from?state[field]:undefined;
  // A cutoff that applies but cannot be read fails closed.
  if(before!==undefined&&!isCount(before))throw new Error("The encounter's pending-hit progress record is malformed; no damage was applied. The hit stays pending for GM review.");
  if(!isCount(before)||!isText(key)||!key.startsWith(`${state.id}:`))return false;
  const count=Number(key.slice(state.id.length+1));
  return isCount(count)&&String(count)===key.slice(state.id.length+1)&&count<before;
}
// Fails closed for that queue head: the earlier version kept its progress in
// owner-editable flags, which are never read, so without a record here the
// hit may be partly applied. It waits on a stored GM note; once the GM has
// undone any part already applied and acknowledged it, the hit applies in full
// (or the GM discards it).
// A legacy head of any kind, acknowledged or not: one whose target is gone
// waits for the GM to discard it, never settling unapplied.
export const legacyHeld=(state,key,hit)=>legacyHit(state,key,HIT_KINDS[hitKind(hit)].cutoff);
export async function holdLegacyHit(state,actor,key,hit) {
  // Only this version's own first record for the hit (a record object for an
  // armor hit's armor part, a tire hit's target or a light hit's light,
  // saved before any other) releases the hold; its contents are checked when
  // the hit resumes.
  const kind=hitKind(hit,actor),part=HIT_KINDS[kind].first;
  if(!legacyHit(state,key,HIT_KINDS[kind].cutoff))return;
  const ids=hitRecordIds(state,actor,key,kind),first=part&&records(state,actor)[recordId(actor,key,part)];
  if(ids.length&&plain(first)&&first.part===part)return;
  const id=`legacy:${key}`,open=(state.reconcile??[]).some(note=>note?.id===id);
  // Released only by the GM's recorded acknowledgment, never by a missing note
  // (one dropped by a partial write is saved again).
  if(state.legacyHold===key&&!open&&holdAcknowledged(state,id))return;
  const text=`${actor.name}: hit ${key} was queued before an upgrade and may be partly applied; undo any part already applied, then acknowledge this note, and the hit applies in full (or discard the hit)`;
  if(!open){state.legacyHold=key;await saveNoteForGM(state,id,text,key);}
  throw Object.assign(new Error(`${text}. Nothing was applied.`),{held:true});
}

// After a write: null when every field reads back as its recorded value.
export function unconfirmedRecord(saved,marker) {
  const missing=missingFields(saved,marker.from,marker.to);
  return !missing||missing.length?`saved ${values(saved,Object.keys(marker.to))}, expected ${values(marker.to,Object.keys(marker.to))}`:null;
}

export const sameValue=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// A steps record must name this actor, hit and part, and list each step's
// start before its done, each once.
const STEP=/^(start|done):.+$/;
export const stepsOf=(state,actor,key)=>{
  const raw=records(state,actor)[recordId(actor,key,"steps")];
  if(raw===undefined)return [];
  const steps=raw?.steps;
  if(!plain(raw)||raw.actor!==actor.uuid||raw.key!==key||raw.part!=="steps"||!Array.isArray(steps)||!steps.every(step=>isText(step)&&STEP.test(step))||new Set(steps).size!==steps.length)throw malformedRecord(actor);
  if(steps.some((step,index)=>step.startsWith("done:")&&!steps.slice(0,index).includes(`start:${step.slice(5)}`)))throw malformedRecord(actor);
  return steps;
};
const writeSteps=(state,actor,key,steps,what)=>saveRecord(state,actor,recordId(actor,key,"steps"),{actor:actor.uuid,key,part:"steps",steps},what);
// Runs one follow-up step of a keyed hit at most once (started, then done).
// A step left started is never rerun (the GM reconciles it) unless
// `untouched` confirms by read-back that its throw changed nothing.
export async function runHitStep(state,actor,key,step,run,untouched=()=>false) {
  const steps=stepsOf(state,actor,key);
  if(steps.includes(`done:${step}`))return {status:"done"};
  if(steps.includes(`start:${step}`))return {status:"unknown"};
  await writeSteps(state,actor,key,[...steps,`start:${step}`],`${step} started`);
  let value;
  try{value=await run();}
  catch(error) {
    if(untouched())await writeSteps(state,actor,key,stepsOf(state,actor,key).filter(entry=>entry!==`start:${step}`),`${step} not applied`);
    throw error;
  }
  await writeSteps(state,actor,key,[...stepsOf(state,actor,key),`done:${step}`],`${step} done`);
  return {status:"ran",value};
}
// Marks a step started (an item write issued) or done, once.
export async function markStep(state,actor,key,step,mark) {
  const steps=stepsOf(state,actor,key);
  if(!steps.includes(`${mark}:${step}`))await writeSteps(state,actor,key,[...steps,`${mark}:${step}`],`${step} ${mark==="start"?"issued":"done"}`);
}
// Whether this hit's step is marked (start, or done).
export const stepIssued=(state,actor,key,step,mark="start")=>stepsOf(state,actor,key).includes(`${mark}:${step}`);
export const stepNote=(status,label)=>status==="done"?`${label} already applied`:status==="unknown"?`${label} was interrupted and may or may not have applied; it is not repeated, and the GM reconciles it`:"";
const stepLabel=step=>step.startsWith("injury:")?`${game.actors?.get?.(step.slice(7))?.name??"a crew member"}'s injury`:step==="hazard"?"the damage hazard":step==="tireCrash"?"the wheel-loss crash":step.startsWith("tireHazard:")?"a tire-loss hazard":step==="aero"?"the airfoil damage":step;
// Takes a settled hit's records out of the state, turning each step left
// started into a GM reconciliation note (state.reconcile); the caller saves
// it in the same write that removes the hit from its queue.
export function settleHitProgress(state,actor,key,hit=null) {
  // Notes held for this hit (its stops, a legacy hold) leave with it.
  if(Array.isArray(state.reconcile))state.reconcile=state.reconcile.filter(note=>note?.hit!==key);
  const prefix=`${actor.uuid}|${key}|`;let all;
  try{all=readProgress();}catch{all=null;}
  if(all===undefined||(plain(all)&&!Object.keys(all).some(id=>id.startsWith(prefix))))return;
  // An unreadable step history leaves every injury uncertain, never unstarted.
  let steps,readable=true;
  try{steps=stepsOf(state,actor,key);}catch{steps=["start:progress record"];readable=false;}
  // An injury's note keeps its recorded damage and interception dice, the
  // only record the GM has to finish it without rolling again.
  // A crew member's comes from the armor record; a queued pedestrian's is the hit's.
  // A removed target settles under a stand-in that has only its UUID, whose last part is its ID.
  const crew=all?.[`${prefix}armor`]?.marker?.crew,actorId=actor.id??String(actor.uuid).split(".").at(-1),detail=step=>{
    // The earlier one-step version's injuries: every recorded person's, or the pedestrian's.
    if(step==="injuries")return Array.isArray(crew)&&crew.length?` (${crew.filter(plain).map(member=>`${game.actors?.get?.(member.id)?.name??member.id} ${injuryDetail(member)}`).join(", ")})`:hit&&isCount(hit.amount)?` (${hit.amount} damage)`:"";
    if(!step.startsWith("injury:"))return "";
    const id=step.slice(7),entry=(Array.isArray(crew)?crew.find(member=>member?.id===id):null)??(hit&&id===actorId&&isCount(hit.amount)?{received:hit.amount}:null);
    return entry?` ${injuryDetail(entry)}`:"";
  };
  // A person found gone has the departure record and note (injureCrew): the
  // injury was never applied, so no interrupted note contradicts it, even
  // after the GM acknowledged the departure note.
  const departed=step=>step.startsWith("injury:")&&(all?.[`${prefix}aboard:${step.slice(7)}`]?.status==="written"||(Array.isArray(state.reconcile)?state.reconcile:[]).some(note=>note?.id===`${prefix}aboard:${step.slice(7)}`));
  // A departure whose note was never saved gets it now, from its record.
  // One the GM acknowledged is done: it is never recreated.
  for(const [id,raw] of Object.entries(all??{}))if(id.startsWith(`${prefix}aboard:`)&&raw?.status==="written"&&raw.marker?.noted!==true&&raw.marker?.acknowledged!==true&&isText(raw.marker?.text))noteForGM(state,id,raw.marker.text);
  for(const step of steps.filter(step=>step.startsWith("start:")&&!steps.includes(`done:${step.slice(6)}`)).map(step=>step.slice(6)).filter(step=>!departed(step)))noteForGM(state,`${prefix}${step}`,`${actor.name}: ${stepLabel(step)} from hit ${key}${detail(step)} was interrupted and may or may not have applied`);
  // A written hit discarded with recorded injuries never started (its run
  // stopped first) notes each, with its damage and dice, so none is lost.
  // The people this kind of hit may injure (HIT_KINDS): a crew member's
  // recorded injury, or, over an unreadable history, a queued pedestrian's
  // (the hit's own amount; a removed one's stand-in has no type, but its hit
  // names no side, tire or light).
  const kind=actor.type===undefined&&hit&&hit.side===undefined&&hit.tire===undefined&&!hit.searchlight?"pedestrian":hitKind(hit,actor);
  const people=kind==="pedestrian"&&readable?[]:HIT_KINDS[kind].injured({all,prefix,hit,actor,actorId});
  if(!steps.includes("start:injuries"))for(const person of people)if(!steps.includes(`start:injury:${person.id}`)&&!departed(`injury:${person.id}`))noteForGM(state,`${prefix}injury:${person.id}`,`${actor.name}: ${person.name}'s injury from hit ${key} ${injuryDetail(person.entry)} ${readable?"was not applied; the GM applies or waives it":"may or may not have been applied (the hit's progress could not be read); the GM checks it, then applies or waives what is missing"}`);
}
// After the save that settles a hit, removes every record but the saved
// encounter's queue head's (a removal that fails is retried before the next hit).
export async function clearSettledRecords() {
  const now=readEncounter();
  let head=null;
  try{head=now.active&&now.pending?.length?pendingHitKey(now):null;}catch{return;}
  const all=readProgress();
  if(all===undefined||!plain(all)||Object.keys(all).every(id=>id.split("|")[1]===head))return;
  await updateProgress(latest=>{const kept=plain(latest)?latest:{};for(const id of Object.keys(kept))if(id.split("|")[1]!==head)delete kept[id];return kept;});
}
// Before an advance or discard reads the encounter (primary GM): moves records
// an earlier version kept there, and makes the GM-only store, a new one when
// the GM discarded a hit over a malformed or missing store (hitStoreRepair,
// saved with that discard's queue shift).
export async function prepareHitStore() {
  const moved=await migrateHitStore();
  return await ensureHitStore({replace:readEncounter().hitStoreRepair===true})||moved;
}
// True when it wrote.
// Moves records an earlier version kept in the encounter setting into the
// GM-only store (primary GM), removing them from the setting only once the
// store reads back exactly the merged records. A conflicting or malformed
// store stops for the GM. Moved records are marked migrated: that version
// wrote items without an issue mark.
// Only a written armor record needs the earlier version's item semantics;
// every other record moves unchanged.
const moved=entry=>plain(entry)&&entry.part==="armor"&&entry.status==="written"?{...entry,migrated:true}:entry;
export async function migrateHitStore() {
  const legacy=readEncounter().hitProgress;
  if(legacy===undefined)return false;
  const current=readProgress();
  if(!plain(legacy)||(current!==undefined&&!plain(current))||Object.keys(legacy).some(id=>current?.[id]!==undefined&&!sameValue(current[id],moved(legacy[id]))))throw new Error("The hit-progress records in the encounter could not be moved to GM-only storage (malformed, or conflicting with records already there); nothing was applied. The hit stays pending for GM review.");
  await ensureHitStore();
  // Merged against the latest records, in the store's own turn.
  let merged;
  try{merged=await updateProgress(latest=>{
    if(latest!==undefined&&!plain(latest)||Object.keys(legacy).some(id=>latest?.[id]!==undefined&&!sameValue(latest[id],moved(legacy[id]))))throw new Error("conflict");
    return {...latest,...Object.fromEntries(Object.entries(legacy).map(([id,entry])=>[id,moved(entry)]))};
  });}catch{}
  if(merged===undefined||!sameValue(readProgress(),merged))throw new Error("The hit-progress records in the encounter could not be moved to GM-only storage; they stay there, and nothing was applied. The hit stays pending for GM review.");
  // Only if the encounter's records are still the ones moved: newer ones
  // stay (and the next attempt moves them too).
  const id=readEncounter().id;let removed=false;
  await mutateEncounter(draft=>{if(draft.id!==id||!sameValue(draft.hitProgress,legacy))return;delete draft.hitProgress;removed=true;});
  if(!removed)throw new Error("The hit-progress records in the encounter changed while they were moved to GM-only storage; nothing was applied. The hit stays pending, and the next advance moves them again.");
  return true;
}
// Withdraws a step's start mark after the check that follows its save failed,
// so the retry never takes a change made meanwhile as this hit's. If that
// fails, the hit is held for the GM.
export async function withdrawStart(state,actor,key,step,error) {
  await withdrawOrHold(state,actor,key,()=>writeSteps(state,actor,key,stepsOf(state,actor,key).filter(entry=>entry!==`start:${step}`),`${step} withdrawn`),`${step} mark`,error);
}
// An injury's recorded damage and interception dice, for a GM note.
export const injuryDetail=({received,kit=null,vest=null})=>`(${received} damage${kit!=null?`, kit die ${kit}`:""}${vest!=null?`, vest die ${vest}`:""})`;
// Adds a GM reconciliation note (once per id) to the state, saved with it.
// hit: the queue head's key, for a note the GM can answer by discarding it.
export function noteForGM(state,id,text,hit=null) {
  const notes=state.reconcile=Array.isArray(state.reconcile)?state.reconcile:[];
  if(!notes.some(note=>note?.id===id))notes.push({id,text,...(hit?{hit}:{})});
}
// Saves a note at once, confirmed by read-back.
export async function saveNoteForGM(state,id,text,hit=null) {
  noteForGM(state,id,text,hit);
  let error=null;
  try{await saveEncounter(state);}catch(caught){if(!caught.writeAttempted)throw caught;error=caught;}
  if(!(readEncounter().reconcile??[]).some(note=>note?.id===id))throw new Error(`A note for the GM (${text}) was not saved${error?` (${error.message})`:""}; the hit stays pending for GM review.`);
}
// The GM's unacknowledged reconciliation notes, for each phase-advance report.
export const reconciliationNotes=state=>(Array.isArray(state.reconcile)?state.reconcile:[]).filter(note=>isText(note?.id)&&isText(note.text)).map(note=>`GM to reconcile (acknowledge when done): ${note.text}`);
