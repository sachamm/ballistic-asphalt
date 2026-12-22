// SPDX-License-Identifier: GPL-3.0-only
// Retry safety for phase-end component hits (light, tire, turret). Each hit's
// damage write carries a progress marker in the same document update. The
// marker records the written values before the hit (from) and after it (to).
// One rule compares saved values with them, field by field, after the write
// and again on retry: equal to "to" is applied, equal to "from" is still
// missing, and anything else is a conflict that stops for GM review without
// overwriting it. If a later step throws, the hit stays pending and the retry
// writes the recorded "to" for each missing field; with a marker it never
// recomputes the damage. A malformed marker stops before any effect.
// Turret and armor hits instead keep per-hit progress records in GM-only
// storage (hit-store.mjs); light and tire hits keep their flag
// markers until they move there too. The record rules are in
// docs/rules-sources.md (retry safety).
import {readEncounter,saveEncounter,mutateEncounter,assertActiveGM} from "./encounter-store.mjs";
import {readProgress,updateProgress,ensureHitStore} from "./hit-store.mjs";
const ID="ballistic-asphalt",FLAG="componentHit";
export const HIT_MARKER_PATH=`flags.${ID}.${FLAG}`;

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

// The stored marker when it belongs to this hit, else null. Fields maps each
// required field to its check; consistent checks the record as a whole.
export function hitMarker(document,key,fields,consistent=()=>true) {
  const raw=document?.flags?.[ID]?.[FLAG];
  if(raw===undefined)return null;
  const malformed=()=>new Error(`The progress marker on ${document.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
  if(!plain(raw)||!isText(raw.key))throw malformed();
  if(raw.key!==key)return null;
  for(const [field,check] of Object.entries(fields))if(!check(raw[field]))throw malformed();
  if(!consistent(raw))throw malformed();
  return raw;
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
const changes=marker=>Object.keys(marker.to).some(field=>marker.from[field]!==marker.to[field]);
const values=(record,fields)=>fields.map(field=>record?.[field]).join("/");
export const conflictError=(label,saved,marker)=>{const fields=Object.keys(marker.to);return new Error(`${label} is ${values(saved,fields)}, neither its value before this hit (${values(marker.from,fields)}) nor after it (${values(marker.to,fields)}); nothing more was applied and the saved value is kept. The hit stays pending for GM review.`);};

// On retry, a marker for this hit: the fields still to write with the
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
export const unconfirmedChange=label=>new Error(`${label} already shows this hit's damage, but its write was never confirmed, so it may be this hit's or another write's; nothing more was applied. Check it, then restore the value before the hit and advance again, or discard the hit. The hit stays pending for GM review.`);
// After a write: null when confirmed, else why it was not. A changed value
// confirms itself; a hit that changes nothing is confirmed only by its whole
// saved marker, so a cancelled write is never taken as applied.
// changed: another value the same write set and that was read back (a turret
// hit's fire effect), which confirms the write like a changed field.
export function unconfirmedWrite(document,saved,marker,changed=false) {
  const missing=missingFields(saved,marker.from,marker.to);
  if(!missing||missing.length)return `saved ${values(saved,Object.keys(marker.to))}, expected ${values(marker.to,Object.keys(marker.to))}`;
  return changed||changes(marker)||markerSaved(document,marker)?null:"progress marker not saved";
}

// The update entry for a marker. It replaces the whole flag, so no field of an
// earlier hit's marker lingers in it.
export const markerUpdate=marker=>({[HIT_MARKER_PATH]:new foundry.data.operators.ForcedReplacement(marker)});
// Whether exactly this marker saved. A write that leaves the values unchanged,
// such as a turret hit on bare armor, is confirmed only by its marker. The
// whole marker is compared, so a same-key marker left by an earlier failed
// attempt does not confirm a cancelled write.
export const same=(a,b)=>a===b||(Boolean(a)&&Boolean(b)&&typeof a==="object"&&typeof b==="object"&&Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(key=>Object.hasOwn(a,key)&&same(a[key],b[key])));
export const markerSaved=(document,marker)=>same(document?.flags?.[ID]?.[FLAG],marker);

// Tire-loss events recorded with a tire hit, so the retry can still run them.
export const isTireEvents=value=>plain(value)&&Number.isSafeInteger(value.classChange)&&typeof value.handlingLost==="boolean"&&typeof value.forcedCrash==="boolean"&&Array.isArray(value.hazards)&&value.hazards.every(hazard=>plain(hazard)&&isText(hazard.corner)&&isCount(hazard.difficulty));
// Turret weapon records: each names a turret weapon of this vehicle once, with
// matching durability (and, for a rocket pod, rockets) before and after.
// A recorded weapon that is no longer installed is not malformed: the caller
// reports it, since the armor damage may already be saved.
export const isTurretItems=actor=>value=>Array.isArray(value)&&new Set(value.map(entry=>entry?.id)).size===value.length&&value.every(entry=>{
  if(!plain(entry)||!isText(entry.id))return false;
  const item=actor.items.get(entry.id),pod=plain(entry.from)&&Object.hasOwn(entry.from,"rockets");
  const fields=pod?["durability","rockets"]:["durability"];
  return (!item||(item.type==="weapon"&&item.system.mount==="turret"&&Boolean(item.system.rocketPod)===pod))&&isValues(fields)(entry.from)&&isValues(fields)(entry.to);
});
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
// planned: saved before its write; applied: its first write confirmed, later
// writes outstanding; written: every write confirmed.
const STATUSES=["planned","applied","written"];

// This hit's stored record marker, else null; `written` once its write was
// confirmed. (Flag markers of light and tire hits: hitMarker, above.)
export function recordMarker(state,actor,key,part,fields,consistent=()=>true) {
  // The hit's steps record is checked too, before any effect.
  stepsOf(state,actor,key);hitRecordIds(state,actor,key);
  const raw=records(state,actor)[recordId(actor,key,part)];
  if(raw===undefined)return null;
  if(!plain(raw)||raw.actor!==actor.uuid||raw.key!==key||raw.part!==part||!STATUSES.includes(raw.status)||!plain(raw.marker)||raw.marker.key!==key)throw malformedRecord(actor);
  const marker=raw.marker,written=raw.status==="written",applied=raw.status!=="planned";
  for(const [field,check] of Object.entries(fields))if(!check(marker[field]))throw malformedRecord(actor);
  if(!consistent(marker))throw malformedRecord(actor);
  return {...marker,written,applied,migrated:raw.migrated===true};
}

// This hit's record ids; one naming a part this version never writes is malformed.
const PARTS=["armor","steps","conflict"];
function hitRecordIds(state,actor,key) {
  const prefix=recordId(actor,key,""),ids=Object.keys(records(state,actor)).filter(id=>id.startsWith(prefix));
  if(ids.some(id=>!PARTS.includes(id.slice(prefix.length))))throw malformedRecord(actor);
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
// actor is unconfirmed. If `unchanged` fails after the save, the plan is withdrawn.
export async function planHit(state,actor,key,part,marker,unchanged=null) {
  const waiting=Object.values(records(state,actor)).some(entry=>entry?.actor===actor.uuid&&entry.key!==key&&["planned","applied"].includes(entry.status));
  if(waiting)throw new Error(`${actor.name}: an earlier interrupted hit on it is resolved first; this hit waits for it. Nothing was applied.`);
  const id=recordId(actor,key,part);
  await saveRecord(state,actor,id,{actor:actor.uuid,key,part,status:"planned",marker},"planned damage");
  if(unchanged&&!unchanged()) {
    const error=new Error(`${actor.name} changed while this hit's damage was being recorded; nothing was applied, and the retry recomputes the hit.`);
    await withdrawOrHold(state,actor,key,()=>saveRecord(state,actor,id,undefined,"plan withdrawn"),"planned damage",error);
    throw error;
  }
}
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
  // The records go first, then the hit's flag markers (which would resume
  // from values the GM has since corrected); the acknowledgment is consumed only
  // once both read back gone (a clearance cancelled without an error keeps it);
  // one left by a failed save names this hold's own note, so it never releases a later one.
  let error=null;
  const check=()=>assertResolver(state,actor,key);
  try{await updateProgress(latest=>{const all=plain(latest)?latest:{};for(const entry of Object.keys(all))if(entry.startsWith(prefix))delete all[entry];return all;},check);}catch(caught){error=caught;}
  const marked=()=>[actor,...(actor.items?.contents??[])].filter(document=>document?.flags?.[ID]?.[FLAG]?.key===key);
  if(!error)for(const document of marked()){try{check();if(document.flags?.[ID]?.[FLAG]?.key===key)await document.update({[HIT_MARKER_PATH]:new foundry.data.operators.ForcedDeletion()});}catch(caught){error??=caught;}}
  const cleared=()=>{try{return !Object.keys(readProgress()??{}).some(entry=>entry.startsWith(prefix))&&!marked().length;}catch{return false;}};
  if(!error&&cleared()){state.holdAcks=state.holdAcks.filter(entry=>entry!==noteId);try{await saveEncounter(state);}catch(caught){if(!caught.writeAttempted)throw caught;error=caught;}}
  if(!cleared()||holdAcknowledged(readEncounter(),noteId))throw new Error(`${actor.name}: the acknowledged hold on hit ${key} could not be cleared${error?` (${error.message})`:""}; the hit stays pending for GM review.`);
}
// Whether the GM acknowledged a hold's note (acknowledgeReconciliation records it).
export const holdAcknowledged=(state,id)=>Array.isArray(state.holdAcks)&&state.holdAcks.includes(id);
// Whether this hit has a record for part, whatever its contents.
export const hasRecord=(state,actor,key,part)=>records(state,actor)[recordId(actor,key,part)]!==undefined;
// Withdraws a plan the retry finds stale before any of its change was saved.
export const withdrawPlan=(state,actor,key,part)=>saveRecord(state,actor,recordId(actor,key,part),undefined,"stale plan withdrawn");
// Records that the damage write was confirmed (status "written"), or only its
// first write, with later writes outstanding ("applied").
export async function markWritten(state,actor,key,part,status="written") {
  const id=recordId(actor,key,part),entry=records(state,actor)[id];
  if(entry&&entry.status!==status)await saveRecord(state,actor,id,{...entry,status},status==="written"?"damage written":"damage applied");
}
// For an encounter from before hit records (no hitRecords mark), counts the
// hits up to the queue head (legacyHitsBefore). True when newly set, for the
// caller to save in one write before any hit.
export function legacyHitCutoff(state) {
  // A malformed counter saves no cutoff; it is taken once the counter is repaired.
  if(state.hitRecords===true||state.legacyHitsBefore!==undefined||(state.resolvedHits!==undefined&&!isCount(state.resolvedHits)))return false;
  // The earlier version stopped at the first failing hit, so only the queue
  // head can have been interrupted.
  state.legacyHitsBefore=(state.resolvedHits===undefined?0:state.resolvedHits)+(state.pending?.length?1:0);
  return true;
}
function legacyHit(state,key) {
  if(state.hitRecords===true||state.legacyHitsBefore===undefined)return false;
  // A saved cutoff that cannot be read fails closed: the head stops as malformed.
  if(!isCount(state.legacyHitsBefore))throw new Error("The encounter's pending-hit progress record is malformed; no damage was applied. The hit stays pending for GM review.");
  if(!isText(key)||!key.startsWith(`${state.id}:`))return false;
  const count=Number(key.slice(state.id.length+1));
  return isCount(count)&&String(count)===key.slice(state.id.length+1)&&count<state.legacyHitsBefore;
}
// Fails closed for that queue head: the earlier version kept its progress in
// owner-editable flags, which turret and armor hits no longer read, so without a record here the
// hit may be partly applied. It waits on a stored GM note; once the GM has
// undone any part already applied and acknowledged it, the hit applies in full
// (or the GM discards it). Light and tire hits still use their flag markers.
// A legacy armor or turret head, acknowledged or not: one whose target is gone
// waits for the GM to discard it, never settling unapplied.
export const legacyHeld=(state,key,hit)=>hit?.tire===undefined&&!hit?.searchlight&&legacyHit(state,key);
export async function holdLegacyHit(state,actor,key,hit) {
  // Only this version's own damage record (a record object for the hit's
  // armor part) releases the hold; its contents are checked when the hit resumes.
  if(hit?.tire!==undefined||hit?.searchlight||!legacyHit(state,key))return;
  const ids=hitRecordIds(state,actor,key),damage=records(state,actor)[recordId(actor,key,"armor")];
  if(ids.length&&plain(damage)&&damage.part==="armor")return;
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
// A write marked issued before it is sent (start) and done once confirmed:
// a value already at its recorded result with no write issued was set by
// another write, not this hit.
export const stepIssued=(state,actor,key,step,mark="start")=>stepsOf(state,actor,key).includes(`${mark}:${step}`);
async function issueStep(state,actor,key,step) {
  const steps=stepsOf(state,actor,key);
  if(!steps.includes(`start:${step}`))await writeSteps(state,actor,key,[...steps,`start:${step}`],`${step} issued`);
}
// Withdraws an issue mark when the write was refused before it was sent; if
// that save fails, the error says so and the GM reconciles the step.
// send(writes) dispatches the write: it is called in the same synchronous
// turn as the final check, with no await between them, so no other write can
// land after the check and be overwritten by this one.
export async function issuedWrite(state,actor,key,step,check,send) {
  await issueStep(state,actor,key,step);
  let writes;
  try{writes=check();}
  catch(error) {
    await withdrawOrHold(state,actor,key,()=>writeSteps(state,actor,key,stepsOf(state,actor,key).filter(entry=>entry!==`start:${step}`),`${step} not sent`),`issue mark for ${stepLabel(step)}`,error);
    throw error;
  }
  return send(writes);
}
export async function finishStep(state,actor,key,step) {
  const steps=stepsOf(state,actor,key);
  if(!steps.includes(`done:${step}`))await writeSteps(state,actor,key,[...steps,`done:${step}`],`${step} done`);
}
export const stepNote=(status,label)=>status==="done"?`${label} already applied`:status==="unknown"?`${label} was interrupted and may or may not have applied; it is not repeated, and the GM reconciles it`:"";
const stepLabel=step=>step.startsWith("injury:")?`${game.actors?.get?.(step.slice(7))?.name??"a crew member"}'s injury`:step==="hazard"?"the damage hazard":step==="tireCrash"?"the wheel-loss crash":step.startsWith("tireHazard:")?"a tire-loss hazard":step==="items"?"the item damage write":step;
// Takes a settled hit's records out of the state, turning each step left
// started into a GM reconciliation note (state.reconcile); the caller saves
// it in the same write that removes the hit from its queue.
export function settleHitProgress(state,actor,key) {
  // Notes held for this hit (its stops, a legacy hold) leave with it.
  if(Array.isArray(state.reconcile))state.reconcile=state.reconcile.filter(note=>note?.hit!==key);
  const prefix=`${actor.uuid}|${key}|`;let all;
  try{all=readProgress();}catch{all=null;}
  if(all===undefined||(plain(all)&&!Object.keys(all).some(id=>id.startsWith(prefix))))return;
  let steps;
  try{steps=stepsOf(state,actor,key);}catch{steps=["start:progress record"];}
  for(const step of steps.filter(step=>step.startsWith("start:")&&!steps.includes(`done:${step.slice(6)}`)).map(step=>step.slice(6)))noteForGM(state,`${prefix}${step}`,`${actor.name}: ${stepLabel(step)} from hit ${key} was interrupted and may or may not have applied`);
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
// Adds a GM reconciliation note (once per id) to the state, saved with it.
// hit: the queue head's key, for a note the GM can answer by discarding it.
export function noteForGM(state,id,text,hit=null) {
  const notes=state.reconcile=Array.isArray(state.reconcile)?state.reconcile:[];
  if(!notes.some(note=>note?.id===id))notes.push({id,text,...(hit?{hit}:{})});
}
// Saves a note at once, confirmed by read-back.
async function saveNoteForGM(state,id,text,hit=null) {
  noteForGM(state,id,text,hit);
  let error=null;
  try{await saveEncounter(state);}catch(caught){if(!caught.writeAttempted)throw caught;error=caught;}
  if(!(readEncounter().reconcile??[]).some(note=>note?.id===id))throw new Error(`A note for the GM (${text}) was not saved${error?` (${error.message})`:""}; the hit stays pending for GM review.`);
}
// The GM's unacknowledged reconciliation notes, for each phase-advance report.
export const reconciliationNotes=state=>(Array.isArray(state.reconcile)?state.reconcile:[]).filter(note=>isText(note?.id)&&isText(note.text)).map(note=>`GM to reconcile (acknowledge when done): ${note.text}`);

// Where an item sits (type, kind, location, sidecar) and an airfoil's metal
// setting: one changed is reconfigured.
export const placeOf=item=>[item.type,item.system.kind??null,item.system.location??null,Boolean(item.system.onSidecar),Boolean(item.system.aeroMetal)].join(":");
// Any keyed armor hit's item records: as for a turret hit, but any installed
// item, still where it was struck, and an airfoil may also record its
// cumulative impact damage.
// live=false checks the records' shape only (a completed record's items may
// since have been removed or remounted).
// A weapon's mount as hit records keep it: unset or empty (a weapon carried
// as cargo) is no mount. One rule for hit inputs, plans, records and checks.
export const weaponMount=(type,mount)=>type==="weapon"&&isText(mount)&&mount?mount:undefined;
// Whether an installed item is still the one a recorded entry struck: for a
// turret hit still a turret weapon, on the same mount, with the same rocket-pod
// setting and placement. One rule before, after and on retry of every write.
export const itemMatches=(item,entry,turret)=>(turret?item.type==="weapon"&&item.system.mount==="turret":true)&&weaponMount(item.type,item.system.mount)===entry.mount&&Boolean(item.system.rocketPod)===(plain(entry.from)&&Object.hasOwn(entry.from,"rockets"))&&placeOf(item)===entry.at;
export const isHitItems=(actor,{turret=false,live=true,present=false}={})=>value=>Array.isArray(value)&&new Set(value.map(entry=>entry?.id)).size===value.length&&value.every(entry=>{
  // A weapon record keeps its mount, so a remounted weapon is never damaged as struck.
  // Every damaged item is captured with its placement, so one without it fails closed.
  // A turret record names a turret weapon, whatever the live item (live:false).
  if(!plain(entry)||!isText(entry.id)||!isText(entry.at)||(entry.mount!==undefined&&weaponMount("weapon",entry.mount)!==entry.mount)||(turret&&entry.mount!=="turret"))return false;
  const item=live?actor.items.get(entry.id):null,pod=plain(entry.from)&&Object.hasOwn(entry.from,"rockets"),impact=!turret&&plain(entry.from)&&Object.hasOwn(entry.from,"impactDamage");
  const fields=[...(pod?["durability","rockets"]:["durability"]),...(impact?["impactDamage"]:[])];
  if(present&&!item)return false;
  return (!item||itemMatches(item,entry,turret))&&isValues(fields)(entry.from)&&isValues(fields)(entry.to);
});
