// SPDX-License-Identifier: GPL-3.0-only
// Retry safety for queued (phase-end) hits. Each queue head has a record in
// the GM-only hit store (hit-store.mjs): a hitId, a random token for each
// step, and, for an armor hit, the inputs and rolls its damage is computed
// from, saved before its first effect. Each effect step is one update of one
// document. It writes absolute values worked out from that record and, in the
// same update, the step's marker flags.ballistic-asphalt.hits.<step token>;
// tokens are kept only in the store, so no marker shown on a sheet reveals another (this guards what the UI shows, not the client's data; hit-store.mjs). Foundry v14 saves one update
// of a document and its embedded items as a single database batch
// (common/data/fields.mjs, EmbeddedCollectionField#_updateDiff), so the
// marker is saved exactly when the step's values are. On retry a present
// marker means the step landed and is skipped; an absent one means none of it
// did, and it is applied again. A marker under any other key is ignored. update() resolves to undefined when a hook or the server cancels it
// (common/abstract/document.mjs#update), and every step's update writes a new
// marker, so its diff is never empty: undefined means cancelled, a throw
// means failed, and either way the hit stays pending. The rules are in
// docs/rules-sources.md (retry safety).
import {saveEncounter} from "./encounter-store.mjs";
import {addStepToken} from "./hit-store.mjs";
const ID="ballistic-asphalt";

export const isCount=value=>Number.isSafeInteger(value)&&value>=0;
export const isText=value=>typeof value==="string";
export const plain=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);

// The pending queue head's key: the encounter id and how many hits it has
// resolved. The count is saved with the queue shift, so the key is stable
// across retries and never reused within the encounter. No extra write.
export function pendingHitKey(state) {
  // Only an encounter saved before the count existed lacks it; null is malformed.
  const count=state.resolvedHits===undefined?0:state.resolvedHits;
  if(!isText(state.id)||!state.id||!isCount(count))throw new Error("The encounter's pending-hit progress record is malformed; no damage was applied. The hit stays pending for GM review.");
  return `${state.id}:${count}`;
}

// progress: a queued hit's {key, hitId, record}, or null for an unkeyed hit
// (a collision, a GM command), whose steps write without markers, as before.
const tokenOf=(progress,step)=>progress?.record?.steps?.[step];
// The value a step's marker holds on this document, else undefined.
export const stepDone=(document,progress,step)=>{const token=tokenOf(progress,step);return token?document?.flags?.[ID]?.hits?.[token]:undefined;};
// The update entry for a step's marker. It replaces the document's markers
// with this hit's alone, so markers of settled hits drop off as it writes.
export function markStep(document,progress,step,value=true) {
  const tokens=new Set(Object.values(progress.record.steps)),hits=document.flags?.[ID]?.hits,kept={};
  for(const [token,saved] of Object.entries(plain(hits)?hits:{}))if(tokens.has(token))kept[token]=saved;
  kept[tokenOf(progress,step)]=value;
  return {[`flags.${ID}.hits`]:new foundry.data.operators.ForcedReplacement(kept)};
}
// An unkeyed update's entries that would change something: a field whose
// value (a ForcedReplacement unwrapped) differs from the saved one, and each
// embedded item change with any such field. Foundry resolves an update that
// changes nothing to undefined, which would read as cancelled.
const replacement=value=>{const Replacement=foundry.data?.operators?.ForcedReplacement;return Boolean(Replacement)&&value instanceof Replacement;};
const unwrapped=value=>{if(!replacement(value))return value;const Replacement=foundry.data.operators.ForcedReplacement;return typeof Replacement.get==="function"?Replacement.get(value):value.value;};
const savedAt=(source,path)=>path.split(".").reduce((target,key)=>target?.[key],source);
const savedSame=(value,saved)=>JSON.stringify(unwrapped(value))===JSON.stringify(saved);
const changeLeaves=(data,prefix="")=>Object.entries(data).flatMap(([key,value])=>!prefix&&key==="_id"?[]:plain(value)&&!replacement(value)?changeLeaves(value,`${prefix}${key}.`):[[`${prefix}${key}`,value]]);
function changedOnly(document,update) {
  const kept={};
  for(const [path,value] of Object.entries(update)) {
    if(path!=="items"){if(!savedSame(value,savedAt(document,path)))kept[path]=value;continue;}
    const items=(Array.isArray(value)?value:[]).filter(change=>{const item=document.items?.get?.(change?._id);return !item||changeLeaves(change).some(([field,entry])=>!savedSame(entry,savedAt(item,field)));});
    if(items.length)kept.items=items;
  }
  return kept;
}
// A step's update: with its marker when keyed, and landed only when update()
// returns the document. An unkeyed update (none when empty) gets the same
// check, without a marker or retry.
export async function stepUpdate(document,progress,step,update,what,value=true) {
  // An unkeyed update leaves out values already saved, so a write that would
  // change nothing is skipped rather than read as cancelled.
  if(!progress)update=changedOnly(document,update);
  if(!progress&&!Object.keys(update).length)return undefined;
  // A step the record has no token for (one not foreseen when it was made) gets one first.
  if(progress&&!tokenOf(progress,step))await addStepToken(progress,step);
  const result=await document.update(progress?{...update,...markStep(document,progress,step,value)}:update);
  if(result===undefined&&!progress)throw new Error(`${what} was cancelled before it saved (a hook or the server refused the update); nothing of it was applied.`);
  if(result===undefined)throw new Error(`${what} was cancelled before it saved (a hook or the server refused the update); nothing of it was applied. The hit stays pending: advance again to retry, or discard the hit.`);
  return result;
}
// An embedded item change in nested form, as the parent's update carries it.
export function itemChange(id,paths) {
  const change={_id:id};
  for(const [path,value] of Object.entries(paths)){const keys=path.split(".");let target=change;for(const key of keys.slice(0,-1))target=target[key]??={};target[keys.at(-1)]=value;}
  return change;
}

// Light and tire hits keep the earlier per-component marker
// (flags.ballistic-asphalt.componentHit), written with their damage. It
// records the written values before the hit (from) and after it (to); a retry
// writes the recorded "to" for each field still at "from", and anything else
// is a conflict that stops for GM review. A malformed marker stops before any
// effect.
const FLAG="componentHit",HIT_MARKER_PATH=`flags.${ID}.${FLAG}`;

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
export const markerUpdate=marker=>({[HIT_MARKER_PATH]:new foundry.data.operators.ForcedReplacement(marker)});
// Whether exactly this marker saved. A write that leaves the values unchanged,
// such as a turret hit on bare armor, is confirmed only by its marker. The
// whole marker is compared, so a same-key marker left by an earlier failed
// attempt does not confirm a cancelled write.
const same=(a,b)=>a===b||(Boolean(a)&&Boolean(b)&&typeof a==="object"&&typeof b==="object"&&Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(key=>Object.hasOwn(a,key)&&same(a[key],b[key])));
export const markerSaved=(document,marker)=>same(document?.flags?.[ID]?.[FLAG],marker);

// Tire-loss events recorded with a tire hit, so the retry can still run them.
export const isTireEvents=value=>plain(value)&&Number.isSafeInteger(value.classChange)&&typeof value.handlingLost==="boolean"&&typeof value.forcedCrash==="boolean"&&Array.isArray(value.hazards)&&value.hazards.every(hazard=>plain(hazard)&&isText(hazard.corner)&&isCount(hazard.difficulty));
// Damage only lowers recorded values and only sets loss flags. A record that
// raises a value, or clears a flag, is malformed.
// Fields in `set` are assigned a fixed value rather than lowered, and are only
// required to be present on both sides.
export const lowers=(record,set=[])=>plain(record?.from)&&plain(record?.to)&&Object.keys(record.from).length===Object.keys(record.to).length&&Object.keys(record.to).every(field=>Object.hasOwn(record.from,field)&&(set.includes(field)||(typeof record.to[field]==="boolean"?!(record.from[field]&&!record.to[field]):record.to[field]<=record.from[field])));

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
// Whether the queue head may be partly applied by an earlier version: one
// whose records were moved out of the encounter (legacyHold), or, from before
// hit records, an armor or turret hit (which kept no record; a light or tire
// hit keeps its marker). A gone target is held either way.
export function legacyHeld(state,key,hit,actor) {
  if(state.legacyHold===key)return true;
  const component=hit?.tire!==undefined||Boolean(hit?.searchlight);
  if(!legacyHit(state,key))return false;
  return !component||!actor;
}
// Such a hit waits on a stored GM note; once the GM has undone any part
// already applied and acknowledged it, the hit applies in full (or the GM
// discards it). Released only by the recorded acknowledgment, never by a
// missing note (one dropped by a partial write is saved again).
export async function holdLegacyHit(state,actor,key,hit) {
  if(!legacyHeld(state,key,hit,actor))return;
  const id=`legacy:${key}`,open=(state.reconcile??[]).some(note=>note?.id===id);
  if(state.legacyHold===key&&!open&&holdAcknowledged(state,id))return;
  // Generic: the encounter every client reads names no target.
  const text=`Pending hit ${key} was queued before an upgrade and may be partly applied; undo any part already applied, then acknowledge this note, and the hit applies in full (or discard the hit)`;
  if(!open){state.legacyHold=key;noteForGM(state,id,text,key);await saveEncounter(state);}
  throw Object.assign(new Error(`${actor.name}: ${text.replace(/^Pending hit/,"hit")}. Nothing was applied.`),{held:true,publicMessage:`${text}.`});
}
// Whether the GM acknowledged a hold's note (acknowledgeReconciliation records it).
export const holdAcknowledged=(state,id)=>Array.isArray(state.holdAcks)&&state.holdAcks.includes(id);

// Adds a GM reconciliation note (once per id) to the state, saved with it.
// hit: the queue head's key, for a note that leaves when the hit settles.
export function noteForGM(state,id,text,hit=null) {
  const notes=state.reconcile=Array.isArray(state.reconcile)?state.reconcile:[];
  if(!notes.some(note=>note?.id===id))notes.push({id,text,...(hit?{hit}:{})});
}
// A settled or discarded hit's notes (its stops, a legacy hold) leave with it.
export function settleHitNotes(state,key) {
  if(Array.isArray(state.reconcile))state.reconcile=state.reconcile.filter(note=>note?.hit!==key);
}
// The GM's unacknowledged reconciliation notes, for each phase-advance report.
export const reconciliationNotes=state=>(Array.isArray(state.reconcile)?state.reconcile:[]).filter(note=>isText(note?.id)&&isText(note.text)).map(note=>`GM to reconcile (acknowledge when done): ${note.text}`);
