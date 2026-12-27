// SPDX-License-Identifier: GPL-3.0-only
// The single write path for the encounter world setting (issue #149). Every
// encounter change goes through mutateEncounter, which runs on the active GM,
// one change at a time, against the saved state it has just read, and saves it
// with the next revision and a new write id. The write is read back before it
// counts.
//
// Commands still work on an encounter snapshot and save it whole through
// saveEncounter. That save is re-applied against the fresh saved state: only
// what the command changed relative to the write it read is carried over, so a
// stale snapshot never saves over a newer save. If both changed the same value
// differently, the save is refused and nothing is written.

const ID="ballistic-asphalt",KEY="encounter";
const isPlain=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
// A missing value and an explicit null compare as different.
const MISSING="\u0000missing";
const json=value=>value===undefined?MISSING:JSON.stringify(value);
const copy=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
const revisionOf=state=>Number.isSafeInteger(state?.revision)&&state.revision>=0?state.revision:0;

export class EncounterConflict extends Error {
  constructor(path,reason){super(`The encounter changed while this action was resolved${reason?`: ${reason}`:`, and both changed ${path||"the encounter"}`}. Nothing was saved; refresh and try again.`);this.code="encounter-conflict";this.path=path;}
}

// Each saved state has a write id, so two different states that share a
// revision (possible only across clients) are never mistaken for each other.
// A legacy state without one is identified by its content.
let writes=0;
const newWriteId=()=>`${Date.now().toString(36)}-${(++writes).toString(36)}-${Math.random().toString(36).slice(2,10)}`;
function contentId(text) {
  let hash=0x811c9dc5;
  for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,0x01000193)>>>0;}
  return `legacy-${hash.toString(36)}-${text.length.toString(36)}`;
}
const writeIdOf=state=>typeof state?.writeId==="string"&&state.writeId?state.writeId:contentId(json(state??null));

// Saved states by write id: the base a stale snapshot is compared with. Only
// recent writes are kept; an unknown base is refused, never guessed.
const SNAPSHOTS=64,snapshots=new Map();
function remember(state) {
  snapshots.delete(state.writeId);snapshots.set(state.writeId,json(state));
  while(snapshots.size>SNAPSHOTS)snapshots.delete(snapshots.keys().next().value);
}
const stored=()=>game.settings.get(ID,KEY);

/** A private copy of the saved encounter, remembered as the base for its write. */
export function readEncounter() {
  const raw=stored(),state=copy(raw)??{};
  state.revision=revisionOf(raw);state.writeId=writeIdOf(raw);
  remember(state);
  return state;
}

// Three-way merge of a command's snapshot (ours) into the fresh saved state,
// relative to the state the snapshot was read from (base). A value only one
// side changed takes that side's value; the same scalar from both is kept.
// Objects merge by field and lists as collections (mergeList).
function merge(base,fresh,ours,path="") {
  const [b,f,o]=[json(base),json(fresh),json(ours)];
  if(o===b)return copy(fresh);
  if(f===b)return copy(ours);
  // A collection that was missing or null merges from an empty one.
  if(Array.isArray(fresh)&&Array.isArray(ours)&&(base==null||Array.isArray(base)))return mergeList(base??[],fresh,ours,path);
  if(isPlain(fresh)&&isPlain(ours)&&(base==null||isPlain(base))) {
    const from=base??{},result={};
    for(const key of new Set([...Object.keys(fresh),...Object.keys(ours)])) {
      const value=merge(from[key],fresh[key],ours[key],path?`${path}.${key}`:key);
      if(value!==undefined)result[key]=value;
    }
    return result;
  }
  if(o===f)return copy(fresh);
  throw new EncounterConflict(path);
}
// Records with a string key or id are matched by it and merged field by field;
// a record one side deleted and the other changed is a conflict, and so is a
// record both added (two claims to the same contact, for example). Other
// entries are counted: what this command added is appended in its own order, so
// two equal entries added independently are both kept. A stale save may not
// remove such an entry (see assertNoUnkeyedRemovals).
const identity=item=>{if(!isPlain(item))return undefined;const id=item.key??item.id;return typeof id==="string"&&id?id:undefined;};
function byIdentity(list,path) {
  const map=new Map();
  for(const item of list){const id=identity(item);if(id===undefined)continue;if(map.has(id))throw new EncounterConflict(`${path} (${id})`,`${path} holds two records for ${id}`);map.set(id,item);}
  return map;
}
function mergeList(base,fresh,ours,path) {
  const [inBase,inFresh,inOurs]=[base,fresh,ours].map(list=>byIdentity(list,path));
  const count=list=>{const counts=new Map();for(const item of list)if(identity(item)===undefined){const key=json(item);counts.set(key,(counts.get(key)??0)+1);}return counts;};
  const [plainBase,plainOurs]=[count(base),count(ours)];
  const removed=new Map([...plainBase].map(([key,n])=>[key,n-(plainOurs.get(key)??0)]).filter(([,n])=>n>0));
  // Entries of ours matched against the base in order; the rest are additions.
  const unmatched=new Map(plainBase);
  const result=[];
  for(const item of fresh) {
    const id=identity(item);
    if(id===undefined){const key=json(item),n=removed.get(key)??0;if(n>0){removed.set(key,n-1);continue;}result.push(copy(item));continue;}
    const where=`${path} (${id})`;
    if(inOurs.has(id)){
      if(!inBase.has(id))throw new EncounterConflict(where,`${where} was added by both saves`);
      result.push(merge(inBase.get(id),item,inOurs.get(id),where));continue;
    }
    if(!inBase.has(id)){result.push(copy(item));continue;}
    // This command deleted the record; the other save must not have changed it.
    if(json(item)!==json(inBase.get(id)))throw new EncounterConflict(where,`${where} was changed by one save and removed by the other`);
  }
  for(const item of ours) {
    const id=identity(item);
    if(id===undefined){const key=json(item),n=unmatched.get(key)??0;if(n>0)unmatched.set(key,n-1);else result.push(copy(item));continue;}
    if(inFresh.has(id))continue;
    if(!inBase.has(id)){result.push(copy(item));continue;}
    // The other save deleted the record; this command must not have changed it.
    const where=`${path} (${id})`;
    if(json(item)!==json(inBase.get(id)))throw new EncounterConflict(where,`${where} was changed by one save and removed by the other`);
  }
  return result;
}

// Entries without a key or id cannot be told apart from an equal entry added
// since: removing one from a stale snapshot could remove someone else's (a
// hit consumed and then queued again, for example). A stale save that removes
// any is refused.
function assertNoUnkeyedRemovals(base,ours,path="") {
  if(Array.isArray(base)) {
    const list=Array.isArray(ours)?ours:[],have=new Map();
    for(const item of list)if(identity(item)===undefined){const key=json(item);have.set(key,(have.get(key)??0)+1);}
    for(const item of base) {
      const id=identity(item);
      if(id!==undefined){assertNoUnkeyedRemovals(item,list.find(other=>identity(other)===id),`${path} (${id})`);continue;}
      const key=json(item),n=have.get(key)??0;
      if(n<1)throw new EncounterConflict(path,`${path||"a list"} lost an entry that another save may have queued again`);
      have.set(key,n-1);
    }
    return;
  }
  // An object replaced by anything else (null, a value, nothing) loses its lists.
  if(isPlain(base))for(const key of Object.keys(base))assertNoUnkeyedRemovals(base[key],isPlain(ours)?ours[key]:undefined,path?`${path}.${key}`:key);
}

// The fight record (fight-record.mjs) is part of the encounter, but no command edits it: it is worked out again for each
// write, from the state saved before it and the one about to be saved. Snapshots are compared and merged without it.
let recorder=null;
export const setFightRecorder=fn=>{recorder=fn;};

let queue=Promise.resolve();
const serialized=task=>{const run=queue.then(task);queue=run.catch(()=>{});return run;};
const activeGM=()=>Boolean(game.users?.activeGM)&&game.users.activeGM.id===game.user?.id;
const NOT_ACTIVE="Only the active GM saves encounter changes.";

// Writes `next` over `current` (just read) with the next revision and a new
// write id. Authority and the base are checked again just before the write,
// since the caller may have awaited. The write counts only once the saved
// value reads back equal; a write that persisted and then reported an error
// still counts. Any other failure after the write began leaves its outcome
// uncertain and is marked writeAttempted.
async function write(current,state,options) {
  const next=copy(state)??{};
  next.revision=current.revision+1;next.writeId=newWriteId();
  const record=recorder?.(current,next);
  if(record){if(record.fight===undefined)delete next.fight;else next.fight=copy(record.fight);}
  if(!activeGM())throw new Error(NOT_ACTIVE);
  if(writeIdOf(stored())!==current.writeId)throw new EncounterConflict("","another client saved the encounter");
  let writeError=null,confirmed=false;
  try{await game.settings.set(ID,KEY,next,options);}catch(error){writeError=error;}
  try{confirmed=json(stored())===json(next);}
  catch(readError){throw Object.assign(writeError??readError,{writeAttempted:true});}
  if(!confirmed)throw Object.assign(writeError??Object.assign(new Error("The encounter save could not be confirmed; refresh and check the encounter before continuing."),{code:"encounter-unconfirmed"}),{writeAttempted:true});
  remember(next);record?.saved?.();
  return next;
}

/**
 * Applies `change` to a fresh copy of the saved encounter and saves it with
 * the next revision and a new write id. `change` may edit the copy in place or
 * return a new state. Runs on the active GM, queued behind every other
 * encounter change on this client, and confirms the saved value. Returns the
 * saved state.
 */
export function mutateEncounter(change,{options={}}={}) {
  return serialized(async()=>{
    if(!activeGM())throw new Error(NOT_ACTIVE);
    const current=readEncounter(),draft=copy(current),returned=await change(draft);
    return copy(await write(current,returned===undefined?draft:returned,options));
  });
}

// The encounter and point in it a snapshot belongs to.
const epoch=state=>json([state.id??"",state.active===true,state.turn??null,state.phase??null,state.rules?.ruleset??null]);
const strip=({revision:_r,writeId:_w,fight:_f,...rest})=>rest;
// A snapshot whose last save may or may not have landed, or whose edits could
// not be carried onto what was saved, is no longer a safe base: its next save
// is refused instead of replaying or duplicating what it holds.
const retire=state=>{state.writeId=`retired-${newWriteId()}`;};

/**
 * Saves a command's encounter snapshot. It takes its place in the queue when
 * called, and is read when its turn comes. The snapshot keeps the write id it
 * was read at; its changes since then are re-applied to the fresh saved state
 * (see merge). A stale snapshot is refused when the encounter has since moved
 * to another turn or phase, ended or been replaced, and when it itself makes
 * such a change. On success the snapshot is brought up to date in place,
 * keeping any edit made to it while the write was in progress.
 */
export function saveEncounter(state,options) {
  return serialized(async()=>{
    if(!activeGM())throw new Error(NOT_ACTIVE);
    const current=readEncounter(),submitted=copy(state),rebased=current.writeId!==submitted?.writeId;
    let next=submitted;
    if(rebased) {
      const base=snapshots.get(submitted?.writeId);
      if(base===undefined)throw new EncounterConflict("","the state this action read is no longer known");
      const from=strip(JSON.parse(base)),now=strip(current),ours=strip(submitted);
      if(epoch(from)!==epoch(now))throw new EncounterConflict("","the encounter this action read has moved to another phase, ended or been replaced");
      // Moving to another phase, ending or replacing the encounter must be
      // decided against the latest state, not merged over saves it never saw.
      if(epoch(ours)!==epoch(from))throw new EncounterConflict("","another save landed before this phase change, ending or new encounter");
      assertNoUnkeyedRemovals(from,ours);
      next=merge(from,now,ours);
    }
    let saved;
    try{saved=await write(current,next,options);}
    catch(error){if(error.writeAttempted)retire(state);throw error;}
    // Carry edits made during the write onto what was saved. A rebased save
    // whose in-flight edits change the epoch would let that change skip the
    // stale-transition check, so the snapshot is retired instead. Any failure
    // here (an edit that cannot be serialised, for example) also retires it:
    // the write has landed, so the old base must not be reused.
    try{return reconcile(state,submitted,saved,rebased);}
    catch{retire(state);return copy(saved);}
  });
}
const fightOf=saved=>saved.fight===undefined?{}:{fight:copy(saved.fight)};
function reconcile(state,submitted,saved,rebased) {
  {
    const edited=strip(copy(state));
    // An uncontested save with no edit made meanwhile keeps the caller's nested
    // objects, so a record held across the save can still be edited.
    if(!rebased&&json(edited)===json(strip(submitted))){delete state.fight;Object.assign(state,fightOf(saved),{revision:saved.revision,writeId:saved.writeId});return copy(saved);}
    if(rebased&&epoch(edited)!==epoch(strip(submitted))){retire(state);return copy(saved);}
    // The same holds for removing an entry without identity: once carried onto
    // the latest write it would skip the stale-removal check.
    if(rebased){try{assertNoUnkeyedRemovals(strip(submitted),edited);}catch{retire(state);return copy(saved);}}
    let carried;
    try{carried=merge(strip(submitted),strip(saved),edited);}
    catch{retire(state);return copy(saved);}
    for(const key of Object.keys(state))delete state[key];
    Object.assign(state,carried,fightOf(saved),{revision:saved.revision,writeId:saved.writeId});
    return copy(saved);
  }
}
