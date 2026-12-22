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
import {addStepToken,keepRecordResult} from "./hit-store.mjs";
import {grenadePhaseStatus} from "../rules/grenades.mjs";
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
// Whether a step's marker is on this document (true), else undefined. A
// marker is only a completion token: an owner can edit it, so it carries no
// data a retry reads (stepResult does, from the GM-only record).
export const stepDone=(document,progress,step)=>{const token=tokenOf(progress,step);return token&&document?.flags?.[ID]?.hits?.[token]!==undefined?true:undefined;};
// What a step worked out, kept in the GM-only record (addStepToken).
export const stepResult=(progress,step)=>{const results=progress?.record?.results;return plain(results)?results[step]:undefined;};
// Keeps a result in the record without a document write (a location roll).
export const keepResult=(progress,step,result)=>keepRecordResult(progress,step,result);
// A step's dice, rolled once. A keyed step's first attempt keeps them in the
// GM-only record before it writes (save(), an empty list when it rolled
// none); every later attempt replays them in order, whether or not its marker
// saved, so a cancelled or failed write is retried with the same dice. The
// marker only says the step landed. A retry that asks for other dice than
// were kept, more or fewer (the target changed since), stops for GM review. An unkeyed step rolls as before. roll: formula => {total, dice}.
// A kept roll is checked against its formula (n dice of f faces, no modifier):
// each die within its faces and the total their sum.
const isRoll=value=>{
  const match=plain(value)&&isText(value.formula)?/^([1-9]\d?)d([1-9]\d{0,2})$/.exec(value.formula):null;
  return Boolean(match)&&Array.isArray(value.dice)&&value.dice.length===Number(match[1])&&value.dice.every(die=>Number.isSafeInteger(die)&&die>=1&&die<=Number(match[2]))&&value.total===value.dice.reduce((sum,die)=>sum+die,0);
};
export function stepDice(progress,step,roll) {
  if(!progress)return Object.assign(formula=>roll(formula),{save:async()=>{}});
  const key=`dice:${step}`,kept=stepResult(progress,key);
  // Dice are saved with their step's plan, so a plan without them is malformed.
  if((kept!==undefined&&!(Array.isArray(kept)&&kept.every(isRoll)))||(kept===undefined&&stepResult(progress,`plan:${step}`)!==undefined))throw new Error("The pending hit's progress record is malformed; nothing was applied. The hit stays pending for GM review.");
  const dice=kept?structuredClone(kept):[];let next=0;
  const changed=()=>new Error("The target of the pending hit changed since its dice were rolled; nothing more was applied. The hit stays pending for GM review: apply the rest by hand, then discard the hit.");
  const recorded=async formula=>{
    if(next<dice.length){const saved=dice[next++];if(saved.formula!==formula)throw changed();return {total:saved.total,dice:[...saved.dice]};}
    if(kept!==undefined)throw changed();
    const result=await roll(formula);dice.push({formula,total:result.total,dice:[...result.dice]});next++;return result;
  };
  // Staged in the record, saved with the step's outcome in one write (stepUpdate).
  recorded.save=async()=>{
    if(next<dice.length)throw changed();
    if(kept===undefined){const results=plain(progress.record.results)?progress.record.results:{};progress.record={...progress.record,results:{...results,[key]:dice}};progress.staged=true;}
  };
  return recorded;
}
// The update entry for a step's marker. It replaces the document's markers
// with this hit's alone, so markers of settled hits drop off as it writes.
export function markStep(document,progress,step,value=true) {
  const tokens=new Set(Object.values(progress.record.steps)),hits=document.flags?.[ID]?.hits,kept={};
  for(const [token,saved] of Object.entries(plain(hits)?hits:{}))if(tokens.has(token))kept[token]=saved;
  kept[tokenOf(progress,step)]=value;
  return {[`flags.${ID}.hits`]:new foundry.data.operators.ForcedReplacement(kept)};
}
// JSON with sorted keys, so saved and recomputed plans compare by value.
const canonical=value=>JSON.stringify(value,(key,entry)=>plain(entry)?Object.fromEntries(Object.keys(entry).sort().map(name=>[name,entry[name]])):entry);
// An unkeyed update's entries that would change something: a field whose
// value (a ForcedReplacement unwrapped) differs from the saved one, and each
// embedded item change with any such field. Foundry resolves an update that
// changes nothing to undefined, which would read as cancelled.
const replacement=value=>{const Replacement=foundry.data?.operators?.ForcedReplacement;return Boolean(Replacement)&&value instanceof Replacement;};
const unwrapped=value=>{if(!replacement(value))return value;const Replacement=foundry.data.operators.ForcedReplacement;return typeof Replacement.get==="function"?Replacement.get(value):value.value;};
const savedAt=(source,path)=>path.split(".").reduce((target,key)=>target?.[key],source);
const savedSame=(value,saved)=>JSON.stringify(unwrapped(value))===JSON.stringify(saved);
const changeLeaves=(data,prefix="")=>Object.entries(data).flatMap(([key,value])=>!prefix&&key==="_id"?[]:plain(value)&&!replacement(value)?changeLeaves(value,`${prefix}${key}.`):[[`${prefix}${key}`,value]]);
// Every value a step writes, with the value it found there (items by id):
// saved with the step before it writes, so a retry that would write other
// values, or over other values, stops (first plan wins).
// The document as a step's patch is worked out from (stepBase), taken before
// the step's first wait (dice, a store write): stepUpdate records its values as
// the plan's found values, so any change made during those waits stops it.
const plainCopy=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
export function stepBase(document) {
  const items=new Map((document.items?.contents??[]).map(item=>[item.id,{system:plainCopy(item.system)}]));
  return {system:plainCopy(document.system),items:{get:id=>items.get(id)}};
}
// found: the step's base (stepBase); the live document otherwise.
function writtenPlan(document,update,found=null) {
  const plan={},from=found??document;
  for(const [path,value] of Object.entries(update)) {
    if(path!=="items"){plan[path]=[savedAt(path.startsWith("system.")?from:document,path)??null,unwrapped(value)??null];continue;}
    for(const change of Array.isArray(value)?value:[]){const item=from.items?.get?.(change?._id);for(const [field,entry] of changeLeaves(change))plan[`items.${change._id}.${field}`]=[item?savedAt(item,field)??null:null,unwrapped(entry)??null];}
  }
  return JSON.parse(JSON.stringify(plan));
}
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
// result: what the step worked out, kept in the GM-only record before it writes.
export async function stepUpdate(document,progress,step,update,what,result=undefined,found=null) {
  // An unkeyed update leaves out values already saved, so a write that would
  // change nothing is skipped rather than read as cancelled.
  if(!progress)update=changedOnly(document,update);
  if(!progress&&!Object.keys(update).length)return undefined;
  // A step the record has no token for (one not foreseen when it was made)
  // gets one first, saved with its result and staged dice in one write. The
  // first plan saved wins: a retry that works out another result (the target
  // changed since) stops for the GM instead of rewriting it.
  if(progress&&result!==undefined&&stepResult(progress,step)!==undefined&&canonical(stepResult(progress,step))!==canonical(result))throw new Error(`${what}: the target changed since this hit's plan was saved; nothing more was applied. The hit stays pending for GM review: apply the rest by hand, then discard the hit.`);
  if(progress) {
    const plan=writtenPlan(document,update,found),saved=stepResult(progress,`plan:${step}`);
    if(saved!==undefined&&canonical(saved)!==canonical(plan))throw new Error(`${what}: the target changed since this hit's plan was saved; nothing more was applied. The hit stays pending for GM review: apply the rest by hand, then discard the hit.`);
    if(saved===undefined){const results=plain(progress.record.results)?progress.record.results:{};progress.record={...progress.record,results:{...results,[`plan:${step}`]:plan}};progress.staged=true;}
  }
  // A token, result and plan already saved are not written again.
  if(progress&&(!tokenOf(progress,step)||progress.staged||(result!==undefined&&stepResult(progress,step)===undefined))){await addStepToken(progress,step,result);progress.staged=false;}
  // With no wait before the write, the values the plan found are read again,
  // with the hit's own check (an injury's protection), after the store writes.
  if(progress){progress.recheck?.();if(canonical(writtenPlan(document,update))!==canonical(stepResult(progress,`plan:${step}`)))throw new Error(`${what}: the target changed since this hit's plan was saved; nothing more was applied. The hit stays pending for GM review: apply the rest by hand, then discard the hit.`);}
  const saved=await document.update(progress?{...update,...markStep(document,progress,step)}:update);
  if(saved===undefined&&!progress)throw new Error(`${what} was cancelled before it saved (a hook or the server refused the update); nothing of it was applied.`);
  if(saved===undefined)throw new Error(`${what} was cancelled before it saved (a hook or the server refused the update); nothing of it was applied. The hit stays pending: advance again to retry, or discard the hit.`);
  return saved;
}
// An embedded item change in nested form, as the parent's update carries it.
export function itemChange(id,paths) {
  const change={_id:id};
  for(const [path,value] of Object.entries(paths)){const keys=path.split(".");let target=change;for(const key of keys.slice(0,-1))target=target[key]??={};target[keys.at(-1)]=value;}
  return change;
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
  // A grenade bursting at this phase end may be one whose hits the earlier
  // version applied before its first queue save: held whatever is queued.
  if((state.grenades??[]).some(grenade=>{try{return grenadePhaseStatus(grenade,state,{endPhase:true}).shouldDetonate;}catch{return true;}}))state.legacyGrenadeHold=`${state.id}:grenades`;
  return true;
}
// For an encounter from before light and tire steps (no stepHits mark),
// records the queue head then (null for none): the only hit an earlier
// version could have left part-applied. True when newly set, to be saved.
export function legacyStepCutoff(state) {
  if(state.stepHits===true||state.legacyStepHead!==undefined)return false;
  if(!state.pending?.length){state.legacyStepHead=null;return true;}
  let key;try{key=pendingHitKey(state);}catch{return false;}
  state.legacyStepHead=key;return true;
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
// whose records were moved out of the encounter (legacyHold); a light or tire
// hit whose old flag marker (componentHit, kept by every earlier version,
// with or without hitRecords) names it, in an encounter started before light
// and tire steps (no stepHits mark), so a marker an owner adds later holds
// nothing; a light hit on a light already destroyed in such an encounter
// (an earlier version wrote neither DP nor marker when it absorbed nothing,
// so whether its hazard applied cannot be told); or, from before hit records, an armor or turret hit (which kept no
// record). A gone target is held either way.
// Whether a light or tire hit is the head an encounter from before light and
// tire steps had at the upgrade (legacyStepHead), the only one an earlier
// version could have left part-applied.
function legacyStepHit(state,key,hit) {
  if(hit?.tire===undefined&&!hit?.searchlight)return false;
  const head=state.legacyStepHead;
  if(head!==undefined&&head!==null&&!isText(head))throw new Error("The encounter's pending-hit progress record is malformed; no damage was applied. The hit stays pending for GM review.");
  return state.stepHits!==true&&(head===undefined||head===key);
}
// The hold decision for that head, made once from its documents before any
// effect of this version (legacyStepDecision), so a light this version
// destroys is never taken for one the earlier version did.
const stepDecision=(state,key)=>plain(state.legacyStepDecision)&&state.legacyStepDecision.key===key&&typeof state.legacyStepDecision.held==="boolean"?state.legacyStepDecision.held:undefined;
const earlierStepApplied=(key,hit,actor)=>[actor,...(actor.items??[])].some(document=>document?.flags?.[ID]?.componentHit?.key===key)||(Boolean(hit?.searchlight)&&actor.items?.get?.(hit.searchlight)?.system?.durability?.value===0);
export function legacyHeld(state,key,hit,actor) {
  if(state.legacyHold===key)return true;
  const component=hit?.tire!==undefined||Boolean(hit?.searchlight);
  if(legacyStepHit(state,key,hit)&&(stepDecision(state,key)??(actor?earlierStepApplied(key,hit,actor):false)))return true;
  if(!legacyHit(state,key))return false;
  return !component||!actor;
}
// Such a hit waits on a stored GM note; once the GM has undone any part
// already applied and acknowledged it, the hit applies in full (or the GM
// discards it). Released only by the recorded acknowledgment, never by a
// missing note (one dropped by a partial write is saved again).
export async function holdLegacyHit(state,actor,key,hit) {
  if(legacyStepHit(state,key,hit)&&stepDecision(state,key)===undefined){state.legacyStepDecision={key,held:earlierStepApplied(key,hit,actor)};await saveEncounter(state);}
  if(!legacyHeld(state,key,hit,actor))return;
  const id=`legacy:${key}`,open=(state.reconcile??[]).some(note=>note?.id===id);
  if(state.legacyHold===key&&!open&&holdAcknowledged(state,id))return;
  // Generic: the encounter every client reads names no target.
  const text=`Pending hit ${key} was queued before an upgrade and may be partly applied; undo any part already applied, then acknowledge this note, and the hit applies in full (or discard the hit)`;
  // upgrade: the sheet labels its button as the release it is.
  if(!open){state.legacyHold=key;noteForGM(state,id,text,key);state.reconcile.at(-1).upgrade=true;await saveEncounter(state);}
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
