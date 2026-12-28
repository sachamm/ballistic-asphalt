// SPDX-License-Identifier: GPL-3.0-only
// Retry safety for queued hits (docs/rules-sources.md): each step is one update of one document writing absolute values from its GM-only store record plus the marker flags.ballistic-asphalt.hits.<step token> (tokens live only in the store, so no sheet shows another step's). Foundry v14 saves a document and its embedded items in one batch, so a present marker means the step landed (skipped) and an absent one means none of it did (applied again); update() resolving undefined means cancelled, and each keyed write adds a marker, so its diff is never empty.
import {saveEncounter} from "./encounter-store.mjs";
import {addStepToken,keepRecordResult,saveHitRecord} from "./hit-store.mjs";
import {grenadePhaseStatus} from "../rules/grenades.mjs";
import {activeRuleset} from "./ruleset.mjs";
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

// What every stop of a queued hit tells the GM to do: reconcile all of the hit's remaining effects, not only the step that stopped.
export const RECONCILE="The hit stays pending for GM review: apply by hand every effect of it not yet applied (each remaining crew injury, airfoil damage, the damage hazard, any tire or light effect), then discard the hit.";
// progress: a queued hit's {key, hitId, record}, or null for an unkeyed hit (a collision, a GM command) that writes without markers.
const tokenOf=(progress,step)=>progress?.record?.steps?.[step];
// Whether a step's marker is on this document (true), else undefined; owners can edit markers, so a retry reads data only from the GM-only record (stepResult).
export const stepDone=(document,progress,step)=>{const token=tokenOf(progress,step);return token&&document?.flags?.[ID]?.hits?.[token]!==undefined?true:undefined;};
// What a step worked out, kept in the GM-only record (addStepToken).
export const stepResult=(progress,step)=>{const results=progress?.record?.results;return plain(results)?results[step]:undefined;};
// Keeps a result in the record without a document write (a location roll).
export const keepResult=(progress,step,result)=>keepRecordResult(progress,step,result);
// A step's dice, rolled once: kept in the GM-only record before its write (save(); [] when none) and replayed in order on a retry; asking for other dice stops for GM review. roll: formula => {total, dice}.
// A kept roll matches its formula (n dice of f faces, no modifier): each die within its faces, the total their sum.
const isRoll=value=>{
  const match=plain(value)&&isText(value.formula)?/^([1-9]\d?)d([1-9]\d{0,2})$/.exec(value.formula):null;
  return Boolean(match)&&Array.isArray(value.dice)&&value.dice.length===Number(match[1])&&value.dice.every(die=>Number.isSafeInteger(die)&&die>=1&&die<=Number(match[2]))&&value.total===value.dice.reduce((sum,die)=>sum+die,0);
};
export function stepDice(progress,step,roll) {
  if(!progress)return Object.assign(formula=>roll(formula),{save:async()=>{}});
  const key=`dice:${step}`,kept=stepResult(progress,key);
  // Dice are saved with their step's plan, so a plan without them is malformed.
  if((kept!==undefined&&!(Array.isArray(kept)&&kept.every(isRoll)))||(kept===undefined&&["plan","base"].some(name=>stepResult(progress,`${name}:${step}`)!==undefined)))throw new Error("The pending hit's progress record is malformed; nothing was applied. The hit stays pending for GM review.");
  const dice=kept?structuredClone(kept):[];let next=0;
  const changed=()=>new Error(`The target of the pending hit changed since its dice were rolled; nothing more was applied. ${RECONCILE}`);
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
// A step's marker entry; it replaces the document's markers with this hit's alone, so settled hits' markers drop off.
export function markStep(document,progress,step,value=true) {
  const tokens=new Set(Object.values(progress.record.steps)),hits=document.flags?.[ID]?.hits,kept={};
  for(const [token,saved] of Object.entries(plain(hits)?hits:{}))if(tokens.has(token))kept[token]=saved;
  kept[tokenOf(progress,step)]=value;
  return {[`flags.${ID}.hits`]:new foundry.data.operators.ForcedReplacement(kept)};
}
// JSON with sorted keys, so saved and recomputed plans compare by value.
const canonical=value=>JSON.stringify(value,(key,entry)=>plain(entry)?Object.fromEntries(Object.keys(entry).sort().map(name=>[name,entry[name]])):entry);
// An unkeyed update's entries that change something (ForcedReplacement unwrapped): Foundry resolves a no-op update to undefined, which reads as cancelled.
const replacement=value=>{const Replacement=foundry.data?.operators?.ForcedReplacement;return Boolean(Replacement)&&value instanceof Replacement;};
const unwrapped=value=>{if(!replacement(value))return value;const Replacement=foundry.data.operators.ForcedReplacement;return typeof Replacement.get==="function"?Replacement.get(value):value.value;};
const savedAt=(source,path)=>path.split(".").reduce((target,key)=>target?.[key],source);
const savedSame=(value,saved)=>JSON.stringify(unwrapped(value))===JSON.stringify(saved);
const changeLeaves=(data,prefix="")=>Object.entries(data).flatMap(([key,value])=>!prefix&&key==="_id"?[]:plain(value)&&!replacement(value)?changeLeaves(value,`${prefix}${key}.`):[[`${prefix}${key}`,value]]);
// Every value a step writes with the value it found (items by id), saved before the write: a retry writing other values, or over others, stops (first plan wins).
// The document as a step's patch is worked out from, taken before its first wait (stepBase): stepUpdate records these as found values, so a change during the waits stops it.
// inputs(document): every other fact its outcome depends on, saved with the plan.
const plainCopy=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
export const sameFacts=(a,b)=>canonical(a)===canonical(b);
export function stepBase(document,inputs=null) {
  const items=new Map((document.items?.contents??[]).map(item=>[item.id,{system:plainCopy(item.system)}]));
  return {system:plainCopy(document.system),items:{get:id=>items.get(id)},inputs,seen:plainCopy(inputs?.(document))};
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
// A step's update, marked when keyed; landed only when update() returns the document.
// result: what the step worked out, kept in the GM-only record before it writes.
const mechanical=value=>plain(value)?Object.fromEntries(Object.entries(value).filter(([key])=>key!=="reports"&&key!=="summary")):value;
export async function stepUpdate(document,progress,step,update,what,result=undefined,found=null) {
  // Values already saved are left out, so a no-op unkeyed write is skipped, not read as cancelled.
  if(!progress)update=changedOnly(document,update);
  if(!progress&&!Object.keys(update).length)return undefined;
  const changed=()=>new Error(`${what}: the target changed since this hit's plan was saved; nothing more was applied. ${RECONCILE}`),live=()=>({...writtenPlan(document,update),...(found?.inputs?{inputs:plainCopy(found.inputs(document))}:{})});
  // An unforeseen step gets its token first, saved with its result and staged dice in one write; the first plan wins, so a retry working out another result stops for the GM.
  // Compared by its mechanical facts only: report text (reports, summary) may change with a renamed item.
  if(progress&&result!==undefined&&stepResult(progress,step)!==undefined&&!sameFacts(mechanical(stepResult(progress,step)),mechanical(result)))throw changed();
  if(progress) {
    const plan={...writtenPlan(document,update,found),...(found?.inputs?{inputs:found.seen}:{})},saved=stepResult(progress,`plan:${step}`);
    if(saved!==undefined&&!sameFacts(saved,plan))throw changed();
    // A first plan the document no longer matches (changed during the step's waits) is not saved; its staged dice are, with the values and inputs it read (base:<step>), so every retry stops until the GM restores them.
    const base=value=>Object.fromEntries(Object.entries(value).map(([path,entry])=>[path,path==="inputs"?entry:entry[0]])),kept=stepResult(progress,`base:${step}`);
    // A saved base is compared by its own paths (the raw values found) and inputs, never by the paths a recomputed outcome writes.
    const now=key=>{if(key==="inputs")return plainCopy(found?.inputs?.(document));const [head,id,...field]=key.split("."),source=head==="items"?document.items?.get?.(id):document;return plainCopy(source?savedAt(source,head==="items"?field.join("."):key)??null:null);};
    if(kept!==undefined&&!sameFacts(Object.fromEntries(Object.keys(kept).map(key=>[key,now(key)])),kept))throw changed();
    if(saved===undefined&&!sameFacts(live(),plan)){progress.staged=false;progress.record={...progress.record,results:{...progress.record.results,[`base:${step}`]:base(plan)}};await saveHitRecord(progress.key,progress.record);throw changed();}
    if(saved===undefined){const results=plain(progress.record.results)?progress.record.results:{};progress.record={...progress.record,results:{...results,[`plan:${step}`]:plan}};progress.staged=true;}
  }
  // A token, result and plan already saved are not written again.
  if(progress&&(!tokenOf(progress,step)||progress.staged||(result!==undefined&&stepResult(progress,step)===undefined))){await addStepToken(progress,step,result);progress.staged=false;}
  // With no wait before the write, the plan's found values and inputs are reread after the store writes.
  if(progress&&!sameFacts(live(),stepResult(progress,`plan:${step}`)))throw changed();
  // So are the inputs an earlier step recorded that this one depends on (progress.route: a trike's route), for every later step of the hit.
  if(progress?.route&&!sameFacts(progress.route.read(),progress.route.seen))throw changed();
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
  if(state.hitRecords===true||state.legacyHitsBefore!==undefined)return false;
  // A grenade bursting at this phase end may be one whose hits the earlier
  // version applied before its first queue save: held whatever is queued, and
  // whatever the hit counter holds.
  const ruleset=activeRuleset(state);
  const hold=state.legacyGrenadeHold===undefined&&(state.grenades??[]).some(grenade=>{try{return grenadePhaseStatus(grenade,state,{endPhase:true,ruleset}).shouldDetonate;}catch{return true;}});
  if(hold)state.legacyGrenadeHold=`${state.id}:grenades`;
  // A malformed counter saves no cutoff; it is taken once the counter is repaired.
  if(state.resolvedHits!==undefined&&!isCount(state.resolvedHits))return hold;
  // The earlier version stopped at the first failing hit, so only the queue
  // head can have been interrupted.
  state.legacyHitsBefore=(state.resolvedHits===undefined?0:state.resolvedHits)+(state.pending?.length?1:0);
  return true;
}
// For an encounter from before light and tire steps (no stepHits mark), records its queue head (null for none), the only hit an earlier version could have part-applied; true when newly set.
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
// Whether a light or tire hit is the head an encounter from before light and tire steps (no stepHits mark) had at the upgrade (legacyStepHead).
function legacyStepHit(state,key,hit) {
  if(hit?.tire===undefined&&!hit?.searchlight)return false;
  const head=state.legacyStepHead;
  if(head!==undefined&&head!==null&&!isText(head))throw new Error("The encounter's pending-hit progress record is malformed; no damage was applied. The hit stays pending for GM review.");
  return state.stepHits!==true&&(head===undefined||head===key);
}
// Whether the queue head may be partly applied by an earlier version: one whose records left the encounter (legacyHold), that legacy light or tire head, or, from before hit records, an armor or turret hit (no record kept). A gone target is held either way.
export function legacyHeld(state,key,hit,actor) {
  if(state.legacyHold===key)return true;
  const component=hit?.tire!==undefined||Boolean(hit?.searchlight);
  // An earlier version could save a light or tire write without its marker (a hook stripped it), so no document tells whether that head applied: it is always held.
  if(legacyStepHit(state,key,hit))return true;
  if(!legacyHit(state,key))return false;
  return !component||!actor;
}
// Such a hit waits on a stored GM note and applies in full once the GM undoes any applied part and acknowledges it (or discards it); released only by the recorded acknowledgment, never a missing note.
export async function holdLegacyHit(state,actor,key,hit) {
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

// Adds a GM reconciliation note (once per id), saved with the state; hit: the queue head's key, so the note leaves when it settles.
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
