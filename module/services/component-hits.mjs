// SPDX-License-Identifier: GPL-3.0-only
// Retry safety for keyed hits: phase-end component hits (light, tire,
// wheelguard, turret) and armor hits. Each hit's progress is a record in the
// GM-controlled encounter state (`hitProgress`), keyed by the actor's UUID,
// the hit's key and the component part, so overlapping hits never overwrite
// each other and an actor's owner cannot edit it.
//
// The damage marker is saved as "planned" before the damage write and
// "written" once the write is confirmed by read-back. It records the written
// values before the hit (from) and after it (to). A written record's damage is
// never applied again, whatever later hits do to the same component. For a
// planned record one rule compares saved values with it, field by field: equal
// to "to" is applied, equal to "from" is still missing, and anything else is a
// conflict that stops for GM review without overwriting it. A retry writes the
// recorded "to" for each missing field and never recomputes the damage. While
// one hit's damage write is unconfirmed, a new keyed hit on the same actor
// waits (it is refused, and its queue resolves it later), so hits on one
// component are applied in order.
//
// Follow-up steps (injuries, hazards, tire-loss events) are tracked in the
// same state as started and done. The records are cleared once the hit leaves
// its queue. A malformed record stops before any effect.
// Records are read from and saved through the encounter snapshot the hit is
// resolved with (the queue's own state), each save confirmed by read-back.
import {readEncounter,saveEncounter} from "./encounter-store.mjs";

const ID="ballistic-asphalt",LEGACY="componentHit";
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

export const recordId=(actor,key,part)=>`${actor.uuid}|${key}|${part}`;
const malformedRecord=actor=>new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
function records(state,actor) {
  const all=state.hitProgress;
  if(all!==undefined&&!plain(all))throw malformedRecord(actor);
  return all??{};
}
const STATUSES=["planned","written"];

// This hit's stored marker, else null. Fields maps each required field to its
// check; consistent checks the marker as a whole. The result carries
// `written` when the damage write was confirmed. `legacy`: the document that
// may hold a marker an earlier version saved in its flags with the damage
// write. It is read only for a hit already queued when the upgraded version
// first advanced the phase of an encounter started before it (legacyHitCutoff),
// and never as written: its fields are reconciled one by one, as that version
// did, since a later write of the same hit (a turret weapon's damage) may not
// have saved. Once reconciled it is copied into the encounter (markWritten).
export function hitMarker(state,actor,key,part,fields,consistent=()=>true,legacy=null) {
  // The hit's steps record is checked too, before any effect.
  stepsOf(state,actor,key);
  const raw=records(state,actor)[recordId(actor,key,part)];
  let marker,written;
  if(raw===undefined) {
    const old=legacyHit(state,key)?legacy?.flags?.[ID]?.[LEGACY]:undefined;
    if(old===undefined)return null;
    if(!plain(old)||!isText(old.key))throw malformedRecord(actor);
    if(old.key!==key)return null;
    marker={...old,legacy:true};written=false;
  } else {
    if(!plain(raw)||raw.actor!==actor.uuid||raw.key!==key||raw.part!==part||!STATUSES.includes(raw.status)||!plain(raw.marker)||raw.marker.key!==key)throw malformedRecord(actor);
    marker=raw.marker;written=raw.status==="written";
  }
  for(const [field,check] of Object.entries(fields))if(!check(marker[field]))throw malformedRecord(actor);
  if(!consistent(marker))throw malformedRecord(actor);
  return {...marker,written};
}

// Saves a hit's marker as planned, before its damage write. Refused while
// another hit on this actor has an unconfirmed damage write, so damage to
// one component is never applied out of order.
// Saves one record change and confirms it in the saved encounter.
async function saveRecord(state,actor,id,value,what) {
  const all=records(state,actor);
  if(value===undefined)delete all[id];else all[id]=value;
  state.hitProgress=all;
  let error=null;
  try{await saveEncounter(state);}catch(caught){error=caught;}
  if(!same(readEncounter().hitProgress?.[id],value))throw new Error(`${actor.name}: the progress of this hit (${what}) was not saved${error?` (${error.message})`:""}; the hit stays pending for GM review.`);
}
// `unchanged` confirms the values the marker records as "from" still hold: if
// another write changed them while the plan saved, the plan is withdrawn and nothing is
// written, so a stale value never overwrites that change; a retry recomputes.
export async function planHit(state,actor,key,part,marker,unchanged=null) {
  const waiting=Object.values(records(state,actor)).some(entry=>entry?.actor===actor.uuid&&entry.key!==key&&entry.status==="planned");
  if(waiting)throw new Error(`${actor.name}: an earlier interrupted hit on it is resolved first; this hit waits for it. Nothing was applied.`);
  const id=recordId(actor,key,part);
  await saveRecord(state,actor,id,{actor:actor.uuid,key,part,status:"planned",marker},"planned damage");
  if(unchanged&&!unchanged()) {
    await saveRecord(state,actor,id,undefined,"plan withdrawn");
    throw new Error(`${actor.name} changed while this hit's damage was being recorded; nothing was applied, and the retry recomputes the hit.`);
  }
}
// The parts with a record for this hit whose name starts with prefix.
export const recordedParts=(state,actor,key,prefix)=>Object.keys(records(state,actor)).filter(id=>id.startsWith(`${actor.uuid}|${key}|${prefix}`)).map(id=>id.slice(`${actor.uuid}|${key}|`.length));
// Records that the damage write was confirmed. A legacy flag marker
// (recorded) becomes an encounter record, so the flag is never read again.
export async function markWritten(state,actor,key,part,recorded=null) {
  const id=recordId(actor,key,part);
  let entry=records(state,actor)[id];
  if(!entry&&recorded?.legacy) {
    const {written,legacy,...marker}=recorded;entry={actor:actor.uuid,key,part,marker};
    // A flag marker cannot be authenticated (an owner can edit it): the GM checks it.
    const notes=state.reconcile=Array.isArray(state.reconcile)?state.reconcile:[],id=`${actor.uuid}|${key}|legacy:${part}`;
    if(!notes.some(note=>note?.id===id))notes.push({id,text:`${actor.name}: hit ${key} was completed from a progress marker an earlier version saved in owner-editable flags; check that its damage is right`});
  }
  if(entry)await saveRecord(state,actor,id,{...entry,status:"written"},"damage written");
}
// An encounter started before hit records moved to the encounter (no
// hitRecords mark) reads flag markers only for the hit at the queue's head
// when a GM first loaded this version (before it accepts any new hit):
// legacyHitsBefore counts the hits up to it, saved once. Returns whether it was newly set (and needs saving).
export function legacyHitCutoff(state) {
  if(state.hitRecords===true||state.legacyHitsBefore!==undefined)return false;
  // The earlier version stopped at the first failing hit, so only the queue
  // head can have been interrupted with a marker saved.
  state.legacyHitsBefore=(state.resolvedHits===undefined?0:state.resolvedHits)+(state.pending?.length?1:0);
  return true;
}
function legacyHit(state,key) {
  if(state.hitRecords===true||!isCount(state.legacyHitsBefore)||!isText(key)||!key.startsWith(`${state.id}:`))return false;
  const count=Number(key.slice(state.id.length+1));
  return isCount(count)&&String(count)===key.slice(state.id.length+1)&&count<state.legacyHitsBefore;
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

// On retry, a marker for this hit: the fields still to write with the
// recorded "to" (none when applied or already written; some when partly or
// not saved), or a thrown conflict.
export function recordedMissing(saved,marker,label) {
  if(marker.written)return [];
  const missing=missingFields(saved,marker.from,marker.to);
  if(!missing)throw conflictError(label,saved,marker);
  return missing;
}
// After a write: null when every field reads back as its recorded value.
export function unconfirmedWrite(saved,marker) {
  const missing=missingFields(saved,marker.from,marker.to);
  return !missing||missing.length?`saved ${values(saved,Object.keys(marker.to))}, expected ${values(marker.to,Object.keys(marker.to))}`:null;
}

export const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// A steps record must name this actor, hit and part, and list each step's
// start before its done, each once.
const STEP=/^(start|done):.+$/;
const stepsOf=(state,actor,key)=>{
  const raw=records(state,actor)[recordId(actor,key,"steps")];
  if(raw===undefined)return [];
  const steps=raw?.steps;
  if(!plain(raw)||raw.actor!==actor.uuid||raw.key!==key||raw.part!=="steps"||!Array.isArray(steps)||!steps.every(step=>isText(step)&&STEP.test(step))||new Set(steps).size!==steps.length)throw malformedRecord(actor);
  if(steps.some((step,index)=>step.startsWith("done:")&&!steps.slice(0,index).includes(`start:${step.slice(5)}`)))throw malformedRecord(actor);
  return steps;
};
const writeSteps=(state,actor,key,steps,what)=>saveRecord(state,actor,recordId(actor,key,"steps"),{actor:actor.uuid,key,part:"steps",steps},what);
// Runs one follow-up step of a keyed hit at most once. A step marked done is
// not run again. A step marked started but not done may or may not have
// applied: it is never run again, and the result says so for the GM to
// reconcile. Otherwise the step is marked started, run, then marked done. A
// step that throws stays marked started unless `untouched` confirms by
// read-back that it changed nothing; then the mark is removed and a retry
// runs it cleanly.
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
export const stepIssued=(state,actor,key,step)=>stepsOf(state,actor,key).includes(`start:${step}`);
export async function issueStep(state,actor,key,step) {
  const steps=stepsOf(state,actor,key);
  if(!steps.includes(`start:${step}`))await writeSteps(state,actor,key,[...steps,`start:${step}`],`${step} issued`);
}
// Withdraws an issue mark when the write was refused before it was sent; if
// that save fails, the error says so and the GM reconciles the step.
export async function issuedWrite(state,actor,key,step,check) {
  await issueStep(state,actor,key,step);
  try{return check();}
  catch(error) {
    try{await writeSteps(state,actor,key,stepsOf(state,actor,key).filter(entry=>entry!==`start:${step}`),`${step} not sent`);}
    catch(withdrawError){error.message=`${error.message} Its issue mark could not be withdrawn (${withdrawError.message}), so the GM reconciles ${stepLabel(step)}.`;}
    throw error;
  }
}
export async function finishStep(state,actor,key,step) {
  const steps=stepsOf(state,actor,key);
  if(!steps.includes(`done:${step}`))await writeSteps(state,actor,key,[...steps,`done:${step}`],`${step} done`);
}
export const stepNote=(status,label)=>status==="done"?`${label} already applied`:status==="unknown"?`${label} was interrupted and may or may not have applied; it is not repeated, and the GM reconciles it`:"";
const stepLabel=step=>step.startsWith("injury:")?`${game.actors?.get?.(step.slice(7))?.name??"a crew member"}'s injury`:step==="hazard"?"the damage hazard":step==="tireCrash"?"the wheel-loss crash":step.startsWith("tireHazard:")?"a tire-loss hazard":step==="items"?"the item damage write":step;
// Takes a settled hit's records out of the encounter. A step left started but
// not done becomes a GM reconciliation note (state.reconcile), shown with
// every phase advance until the GM acknowledges it. Changes the state only:
// the caller saves it in the same write that removes the hit from its queue,
// so the note and the removal never diverge.
export function settleHitProgress(state,actor,key) {
  const prefix=`${actor.uuid}|${key}|`,all=state.hitProgress;
  if(!plain(all)||!Object.keys(all).some(id=>id.startsWith(prefix)))return;
  let steps;
  try{steps=stepsOf(state,actor,key);}catch{steps=["start:progress record"];}
  const notes=state.reconcile=Array.isArray(state.reconcile)?state.reconcile:[];
  for(const step of steps.filter(step=>step.startsWith("start:")&&!steps.includes(`done:${step.slice(6)}`)).map(step=>step.slice(6))) {
    const id=`${prefix}${step}`;
    if(!notes.some(note=>note?.id===id))notes.push({id,text:`${actor.name}: ${stepLabel(step)} from hit ${key} was interrupted and may or may not have applied`});
  }
  for(const id of Object.keys(all))if(id.startsWith(prefix))delete all[id];
}
// The GM's unacknowledged reconciliation notes, for each phase-advance report.
export const reconciliationNotes=state=>(Array.isArray(state.reconcile)?state.reconcile:[]).filter(note=>isText(note?.id)&&isText(note.text)).map(note=>`GM to reconcile (acknowledge when done): ${note.text}`);

// Tire-loss events recorded with a tire hit, so the retry can still run them.
export const isTireEvents=value=>plain(value)&&Number.isSafeInteger(value.classChange)&&typeof value.handlingLost==="boolean"&&typeof value.forcedCrash==="boolean"&&Array.isArray(value.hazards)&&value.hazards.every(hazard=>plain(hazard)&&isText(hazard.corner)&&isCount(hazard.difficulty));
// Turret weapon records: each names a turret weapon of this vehicle once, with
// matching durability (and, for a rocket pod, rockets) before and after.
// A recorded weapon that is no longer installed is not malformed: the caller
// reports it, since the armor damage may already be saved.
export const isTurretItems=actor=>isHitItems(actor,{turret:true});
// Any keyed armor hit's item records: as for a turret hit, but any installed
// item, and an airfoil may also record its cumulative impact damage.
// live=false checks the records' shape only (a completed record's items may
// since have been removed or remounted).
export const isHitItems=(actor,{turret=false,live=true}={})=>value=>Array.isArray(value)&&new Set(value.map(entry=>entry?.id)).size===value.length&&value.every(entry=>{
  if(!plain(entry)||!isText(entry.id))return false;
  const item=live?actor.items.get(entry.id):null,pod=plain(entry.from)&&Object.hasOwn(entry.from,"rockets"),impact=!turret&&plain(entry.from)&&Object.hasOwn(entry.from,"impactDamage");
  const fields=[...(pod?["durability","rockets"]:["durability"]),...(impact?["impactDamage"]:[])];
  return (!item||((turret?item.type==="weapon"&&item.system.mount==="turret":true)&&Boolean(item.system.rocketPod)===pod))&&isValues(fields)(entry.from)&&isValues(fields)(entry.to);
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
