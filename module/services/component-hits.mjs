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
// Turret and armor hits instead keep per-hit progress records in the GM's
// encounter state (`hitProgress`, below); light and tire hits keep their flag
// markers until they move there too. The record rules are in
// docs/rules-sources.md (retry safety).
import {readEncounter,saveEncounter,mutateEncounter} from "./encounter-store.mjs";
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
const same=(a,b)=>a===b||(Boolean(a)&&Boolean(b)&&typeof a==="object"&&typeof b==="object"&&Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(key=>Object.hasOwn(a,key)&&same(a[key],b[key])));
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
  const all=state.hitProgress;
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
  stepsOf(state,actor,key);
  const raw=records(state,actor)[recordId(actor,key,part)];
  if(raw===undefined)return null;
  if(!plain(raw)||raw.actor!==actor.uuid||raw.key!==key||raw.part!==part||!STATUSES.includes(raw.status)||!plain(raw.marker)||raw.marker.key!==key)throw malformedRecord(actor);
  const marker=raw.marker,written=raw.status==="written",applied=raw.status!=="planned";
  for(const [field,check] of Object.entries(fields))if(!check(marker[field]))throw malformedRecord(actor);
  if(!consistent(marker))throw malformedRecord(actor);
  return {...marker,written,applied};
}

// Saves one record change and confirms it in the saved encounter.
async function saveRecord(state,actor,id,value,what) {
  // Stamped per save, so another client's equal record is never read back as ours.
  if(value!==undefined)value={...value,attempt:foundry.utils.randomID()};
  const all=records(state,actor);
  if(value===undefined)delete all[id];else all[id]=value;
  state.hitProgress=all;
  let error=null;
  // A save refused before writing (a stale snapshot) is never taken as ours.
  try{await saveEncounter(state);}catch(caught){if(!caught.writeAttempted)throw caught;error=caught;}
  if(!sameValue(readEncounter().hitProgress?.[id],value))throw new Error(`${actor.name}: the progress of this hit (${what}) was not saved${error?` (${error.message})`:""}; the hit stays pending for GM review.`);
}
// Saves a marker as planned before its write; refused while another hit on the
// actor is unconfirmed. If `unchanged` fails (or throws its own refusal) after
// the save, the plan is withdrawn, or the hit held if that cannot be saved.
export async function planHit(state,actor,key,part,marker,unchanged=null) {
  const waiting=Object.values(records(state,actor)).some(entry=>entry?.actor===actor.uuid&&entry.key!==key&&["planned","applied"].includes(entry.status));
  if(waiting)throw new Error(`${actor.name}: an earlier interrupted hit on it is resolved first; this hit waits for it. Nothing was applied.`);
  const id=recordId(actor,key,part);
  await saveRecord(state,actor,id,{actor:actor.uuid,key,part,status:"planned",marker},"planned damage");
  let error=null;
  try{if(unchanged&&!unchanged())error=new Error(`${actor.name} changed while this hit's damage was being recorded; nothing was applied, and the retry recomputes the hit.`);}
  catch(refusal){error=refusal;}
  if(error) {
    await withdrawOrHold(state,actor,key,()=>saveRecord(state,actor,id,undefined,"plan withdrawn"),"planned damage",error);
    throw error;
  }
}
// A tire's identity for a hit (gameplay.mjs struckTire): its corner, place
// among that corner's tires (same), and their labels, maximums and DP (but its own).
export const tireSpec=(tire,struck)=>JSON.stringify([tire.label??"",tire.max??null,struck?null:tire.value]);
export function tireTarget(actor,index,key) {
  const corner=actor.system.tires[index]?.corner,same=actor.system.tires.flatMap((tire,other)=>tire.corner===corner?[other]:[]),nth=same.indexOf(index);
  return {key,corner,nth,tires:same.map((other,place)=>tireSpec(actor.system.tires[other],place===nth)),same};
}
// A hit's target identity (gameplay.mjs struckTire), saved before any plan.
export const recordHitTarget=(state,actor,key,{same:_,...marker})=>saveRecord(state,actor,recordId(actor,key,"target"),{actor:actor.uuid,key,part:"target",status:"written",marker},"struck tire");
// The parts with a record for this hit whose name starts with prefix.
export const recordedParts=(state,actor,key,prefix)=>Object.keys(records(state,actor)).filter(id=>id.startsWith(`${actor.uuid}|${key}|${prefix}`)).map(id=>id.slice(`${actor.uuid}|${key}|`.length));
// Withdraws a plan or issue mark whose write was refused. If that save fails,
// the hit is held for the GM by a conflict record and note saved together on
// the latest encounter (the failed save retires this action's copy); if that
// fails too, the mark stays, and a retry finding its change saved
// without confirmation holds the hit (recordedMissing, markedItemWrites).
async function withdrawOrHold(state,actor,key,withdraw,what,error) {
  try{await withdraw();return;}
  catch(withdrawError) {
    const text=`${actor.name}: hit ${key} was refused after its ${what} was saved, and that mark could not be withdrawn; undo any part of the hit already applied, then acknowledge this note, and the hit applies in full (or discard the hit)`;
    // Each hold has its own note id.
    const id=recordId(actor,key,"conflict"),hold=foundry.utils.randomID();
    try {
      await mutateEncounter(draft=>{
        // Only while this hit is still this encounter's queue head.
        if(draft.id!==state.id||!draft.pending?.length||pendingHitKey(draft)!==key)return;
        draft.reconcile=(draft.reconcile??[]).filter(note=>note?.id!==`stop:${key}`);
        noteForGM(draft,`conflict:${key}:${hold}`,text,key);
        draft.hitProgress={...(plain(draft.hitProgress)?draft.hitProgress:{}),[id]:{actor:actor.uuid,key,part:"conflict",status:"written",marker:{key,hold}}};
      });
      if(!readEncounter().hitProgress?.[id])throw new Error("the hold did not read back");
      error.message=`${error.message} The ${what} could not be withdrawn (${withdrawError.message}), so the hit is held for the GM.`;
      // The hold's own note is the hit's one note.
      error.held=true;
    } catch(holdError){error.message=`${error.message} The ${what} could not be withdrawn (${withdrawError.message}) nor the hit held (${holdError.message}); the retry stops for the GM if that change is found saved.`;}
  }
}
// A hit held by a conflict record waits on its GM note; once the GM has
// undone any part applied and acknowledged it, the hit's records are cleared
// and it applies in full.
export async function holdConflictedHit(state,actor,key) {
  const id=recordId(actor,key,"conflict"),raw=records(state,actor)[id];
  if(raw===undefined)return;
  // Checked in full, so an incomplete entry never clears the hit's records.
  if(!plain(raw)||Object.keys(raw).some(field=>!["actor","key","part","status","marker","attempt"].includes(field))||raw.actor!==actor.uuid||raw.key!==key||raw.part!=="conflict"||raw.status!=="written"||!plain(raw.marker)||Object.keys(raw.marker).length!==2||raw.marker.key!==key||!isText(raw.marker.hold))throw malformedRecord(actor);
  const noteId=`conflict:${key}:${raw.marker.hold}`,note=(state.reconcile??[]).find(entry=>entry?.id===noteId);
  if(note)throw Object.assign(new Error(`${note.text}. Nothing was applied.`),{held:true});
  // Released only by the GM's recorded acknowledgment; a note lost without one
  // is saved again and the hit stays held.
  if(!holdAcknowledged(state,noteId)) {
    const text=`${actor.name}: hit ${key} is held because a refused write's mark could not be withdrawn; undo any part of the hit already applied, then acknowledge this note, and the hit applies in full (or discard the hit)`;
    await saveNoteForGM(state,noteId,text,key);
    throw Object.assign(new Error(`${text}. Nothing was applied.`),{held:true});
  }
  const all=records(state,actor),prefix=`${actor.uuid}|${key}|`;
  for(const entry of Object.keys(all))if(entry.startsWith(prefix))delete all[entry];
  // The acknowledgment is consumed in the same save, so it never releases a later hold.
  state.hitProgress=all;state.holdAcks=state.holdAcks.filter(entry=>entry!==noteId);
  let error=null;
  try{await saveEncounter(state);}catch(caught){if(!caught.writeAttempted)throw caught;error=caught;}
  if(Object.keys(readEncounter().hitProgress??{}).some(entry=>entry.startsWith(prefix))||holdAcknowledged(readEncounter(),noteId))throw new Error(`${actor.name}: the acknowledged hold on hit ${key} could not be cleared${error?` (${error.message})`:""}; the hit stays pending for GM review.`);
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
  if(state.hitRecords===2||(state.resolvedHits!==undefined&&!isCount(state.resolvedHits)))return false;
  // The earlier version stopped at the first failing hit, so only the queue
  // head can have been interrupted. Tire hits kept flag markers until
  // hitRecords 2, so an encounter marked `true` gets a tire cutoff only.
  const cutoff=(state.resolvedHits===undefined?0:state.resolvedHits)+(state.pending?.length?1:0);
  let changed=false;
  if(state.hitRecords!==true&&state.legacyHitsBefore===undefined){state.legacyHitsBefore=cutoff;changed=true;}
  if(state.legacyTiresBefore===undefined){state.legacyTiresBefore=cutoff;changed=true;}
  return changed;
}
function legacyHit(state,key,tire) {
  const before=state.hitRecords===2?undefined:tire?state.legacyTiresBefore:state.hitRecords===true?undefined:state.legacyHitsBefore;
  if(!isCount(before)||!isText(key)||!key.startsWith(`${state.id}:`))return false;
  const count=Number(key.slice(state.id.length+1));
  return isCount(count)&&String(count)===key.slice(state.id.length+1)&&count<before;
}
// Fails closed for that queue head: the earlier version kept its progress in
// owner-editable flags, which turret and armor hits no longer read, so without a record here the
// hit may be partly applied. It waits on a stored GM note; once the GM has
// undone any part already applied and acknowledged it, the hit applies in full
// (or the GM discards it). Light hits still use their flag markers.
export async function holdLegacyHit(state,actor,key,hit) {
  if(hit?.searchlight||!legacyHit(state,key,hit?.tire!==undefined)||Object.keys(records(state,actor)).some(id=>id.startsWith(`${actor.uuid}|${key}|`)))return;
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
export async function issuedWrite(state,actor,key,step,check) {
  await issueStep(state,actor,key,step);
  try{return check();}
  catch(error) {
    await withdrawOrHold(state,actor,key,()=>writeSteps(state,actor,key,stepsOf(state,actor,key).filter(entry=>entry!==`start:${step}`),`${step} not sent`),`issue mark for ${stepLabel(step)}`,error);
    throw error;
  }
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
  const prefix=`${actor.uuid}|${key}|`,all=state.hitProgress;
  if(!plain(all)||!Object.keys(all).some(id=>id.startsWith(prefix)))return;
  let steps;
  try{steps=stepsOf(state,actor,key);}catch{steps=["start:progress record"];}
  for(const step of steps.filter(step=>step.startsWith("start:")&&!steps.includes(`done:${step.slice(6)}`)).map(step=>step.slice(6)))noteForGM(state,`${prefix}${step}`,`${actor.name}: ${stepLabel(step)} from hit ${key} was interrupted and may or may not have applied`);
  for(const id of Object.keys(all))if(id.startsWith(prefix))delete all[id];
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

// Any keyed armor hit's item records: as for a turret hit, but any installed
// item, and an airfoil may also record its cumulative impact damage.
// live=false checks the records' shape only (a completed record's items may
// since have been removed or remounted).
export const isHitItems=(actor,{turret=false,live=true,present=false}={})=>value=>Array.isArray(value)&&new Set(value.map(entry=>entry?.id)).size===value.length&&value.every(entry=>{
  // A weapon record keeps its mount, so a remounted weapon is never damaged as struck.
  if(!plain(entry)||!isText(entry.id)||(entry.mount!==undefined&&!isText(entry.mount)))return false;
  const item=live?actor.items.get(entry.id):null,pod=plain(entry.from)&&Object.hasOwn(entry.from,"rockets"),impact=!turret&&plain(entry.from)&&Object.hasOwn(entry.from,"impactDamage");
  const fields=[...(pod?["durability","rockets"]:["durability"]),...(impact?["impactDamage"]:[])];
  if(present&&!item)return false;
  return (!item||((turret?item.type==="weapon"&&item.system.mount==="turret":true)&&(item.type==="weapon"?item.system.mount===entry.mount:entry.mount===undefined)&&Boolean(item.system.rocketPod)===pod))&&isValues(fields)(entry.from)&&isValues(fields)(entry.to);
});
