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
// Each hit's progress record lives in its own slot, keyed by the hit's key,
// so overlapping hits on one document never overwrite each other's record.
// Besides the damage marker, a record lists the hit's follow-up steps
// (injuries, hazards, tire-loss events) as started and done. The record is
// cleared once the hit leaves its queue.
const ID="ballistic-asphalt",FLAG="hitProgress";
export const HIT_PROGRESS_PATH=`flags.${ID}.${FLAG}`;
// A slot name safe in a document update path: the key's characters in hex.
export const progressSlot=key=>[...key].map(character=>character.codePointAt(0).toString(16).padStart(4,"0")).join("");
const slot=progressSlot;
export const progressPath=key=>`${HIT_PROGRESS_PATH}.${slot(key)}`;
const progressOf=(document,key)=>document?.flags?.[ID]?.[FLAG]?.[slot(key)];
const slotsMalformed=document=>{const slots=document?.flags?.[ID]?.[FLAG];return slots!==undefined&&!plain(slots);};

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
  const malformed=()=>new Error(`The progress marker on ${document.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
  if(slotsMalformed(document))throw malformed();
  const raw=progressOf(document,key);
  if(raw===undefined)return null;
  if(!plain(raw)||raw.key!==key||!isSteps(raw.steps))throw malformed();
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
export function recordedMissing(saved,marker,label) {
  const missing=missingFields(saved,marker.from,marker.to);
  if(!missing)throw conflictError(label,saved,marker);
  return missing;
}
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
export const markerUpdate=marker=>({[progressPath(marker.key)]:new foundry.data.operators.ForcedReplacement(marker)});
// Whether exactly this marker saved. A write that leaves the values unchanged,
// such as a turret hit on bare armor, is confirmed only by its marker. The
// whole marker is compared, so a same-key marker left by an earlier failed
// attempt does not confirm a cancelled write.
const same=(a,b)=>a===b||(Boolean(a)&&Boolean(b)&&typeof a==="object"&&typeof b==="object"&&Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(key=>Object.hasOwn(a,key)&&same(a[key],b[key])));
export const markerSaved=(document,marker)=>same(progressOf(document,marker.key),marker);

// A record's steps: absent, or step names each listed once.
const isSteps=value=>value===undefined||(Array.isArray(value)&&value.every(isText)&&new Set(value).size===value.length);
const stepsOf=(document,key)=>progressOf(document,key)?.steps??[];
async function writeSteps(document,key,steps,what) {
  let error=null;
  try{await document.update({[`${progressPath(key)}.steps`]:steps});}catch(caught){error=caught;}
  if(!same(stepsOf(document,key),steps))throw new Error(`${document.name}: the progress of this hit (${what}) was not saved${error?` (${error.message})`:""}; the hit stays pending for GM review.`);
}
// Runs one follow-up step of a keyed hit at most once, from its saved record.
// A step marked done is not run again. A step marked started but not done may
// or may not have applied: it is never run again, and the result says so for
// the GM to reconcile. Otherwise the step is marked started, run, then marked
// done, each mark confirmed by read-back. A step that throws is left marked
// started unless `untouched` confirms by read-back that it changed nothing;
// then the mark is removed and a retry runs it cleanly. Without a record (a
// hook dropped the marker) the step just runs.
export async function runHitStep(document,key,step,run,untouched=()=>false) {
  if(!plain(progressOf(document,key)))return {status:"ran",value:await run()};
  const steps=stepsOf(document,key);
  if(steps.includes(`done:${step}`))return {status:"done"};
  if(steps.includes(`start:${step}`))return {status:"unknown"};
  await writeSteps(document,key,[...steps,`start:${step}`],`${step} started`);
  let value;
  try{value=await run();}
  catch(error) {
    if(untouched())await writeSteps(document,key,stepsOf(document,key).filter(entry=>entry!==`start:${step}`),`${step} not applied`);
    throw error;
  }
  await writeSteps(document,key,[...stepsOf(document,key),`done:${step}`],`${step} done`);
  return {status:"ran",value};
}
export const stepNote=(status,label)=>status==="done"?`${label} already applied`:status==="unknown"?`${label} was interrupted and may or may not have applied; it is not repeated, and the GM reconciles it`:"";
// Removes a settled hit's record from a document (and its items). Best effort:
// a record left behind names a key that is never used again.
export async function clearHitProgress(actor,key) {
  for(const document of [actor,...(actor?.items??[])]) {
    if(progressOf(document,key)===undefined)continue;
    try{await document.update({[progressPath(key)]:new foundry.data.operators.ForcedDeletion()});}catch(error){console.warn("ballistic-asphalt | hit progress not cleared",error);}
  }
}

// Tire-loss events recorded with a tire hit, so the retry can still run them.
export const isTireEvents=value=>plain(value)&&Number.isSafeInteger(value.classChange)&&typeof value.handlingLost==="boolean"&&typeof value.forcedCrash==="boolean"&&Array.isArray(value.hazards)&&value.hazards.every(hazard=>plain(hazard)&&isText(hazard.corner)&&isCount(hazard.difficulty));
// Turret weapon records: each names a turret weapon of this vehicle once, with
// matching durability (and, for a rocket pod, rockets) before and after.
// A recorded weapon that is no longer installed is not malformed: the caller
// reports it, since the armor damage may already be saved.
export const isTurretItems=actor=>isHitItems(actor,{turret:true});
// Any keyed armor hit's item records: as for a turret hit, but any installed
// item, and an airfoil may also record its cumulative impact damage.
export const isHitItems=(actor,{turret=false}={})=>value=>Array.isArray(value)&&new Set(value.map(entry=>entry?.id)).size===value.length&&value.every(entry=>{
  if(!plain(entry)||!isText(entry.id))return false;
  const item=actor.items.get(entry.id),pod=plain(entry.from)&&Object.hasOwn(entry.from,"rockets"),impact=!turret&&plain(entry.from)&&Object.hasOwn(entry.from,"impactDamage");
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
