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
  if(Array.isArray(fresh)&&Array.isArray(ours)&&(base===undefined||Array.isArray(base)))return mergeList(base??[],fresh,ours,path);
  if(isPlain(fresh)&&isPlain(ours)&&(base===undefined||isPlain(base))) {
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
// a record one side deleted and the other changed is a conflict. Other entries
// are counted: what this command removed relative to its base is removed from
// the fresh list, and what it added is appended, so two equal entries added
// independently are both kept.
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
  const added=new Map([...plainOurs].map(([key,n])=>[key,n-(plainBase.get(key)??0)]).filter(([,n])=>n>0));
  const result=[];
  for(const item of fresh) {
    const id=identity(item);
    if(id===undefined){const key=json(item),n=removed.get(key)??0;if(n>0){removed.set(key,n-1);continue;}result.push(copy(item));continue;}
    const where=`${path} (${id})`;
    if(inOurs.has(id)){result.push(merge(inBase.get(id),item,inOurs.get(id),where));continue;}
    if(!inBase.has(id)){result.push(copy(item));continue;}
    // This command deleted the record; the other save must not have changed it.
    if(json(item)!==json(inBase.get(id)))throw new EncounterConflict(where,`${where} was changed by one save and removed by the other`);
  }
  for(const item of ours) {
    const id=identity(item);
    if(id===undefined){const key=json(item),n=added.get(key)??0;if(n>0){added.set(key,n-1);result.push(copy(item));}continue;}
    if(inFresh.has(id))continue;
    if(!inBase.has(id)){result.push(copy(item));continue;}
    // The other save deleted the record; this command must not have changed it.
    const where=`${path} (${id})`;
    if(json(item)!==json(inBase.get(id)))throw new EncounterConflict(where,`${where} was changed by one save and removed by the other`);
  }
  return result;
}

let queue=Promise.resolve();
const serialized=task=>{const run=queue.then(task);queue=run.catch(()=>{});return run;};
const activeGM=()=>Boolean(game.users?.activeGM)&&game.users.activeGM.id===game.user?.id;
const NOT_ACTIVE="Only the active GM saves encounter changes.";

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
    const current=readEncounter();
    const draft=copy(current),returned=await change(draft);
    const next=copy(returned===undefined?draft:returned)??{};
    next.revision=current.revision+1;next.writeId=newWriteId();
    // Authority and the base are checked again just before writing: the change
    // may have awaited, and only another client could have saved meanwhile.
    if(!activeGM())throw new Error(NOT_ACTIVE);
    if(writeIdOf(stored())!==current.writeId)throw new EncounterConflict("","another client saved the encounter");
    // A write that persisted and then reported an error still counts; any
    // other failure after the write started leaves its outcome uncertain.
    try{await game.settings.set(ID,KEY,next,options);}
    catch(error){if(json(stored())!==json(next))throw Object.assign(error,{writeAttempted:true});}
    if(json(stored())!==json(next))throw Object.assign(new Error("The encounter save could not be confirmed; refresh and check the encounter before continuing."),{code:"encounter-unconfirmed",writeAttempted:true});
    remember(next);
    return copy(next);
  });
}

/**
 * Saves a command's encounter snapshot. The snapshot keeps the write id it was
 * read at; its changes since then are re-applied to the fresh saved state (see
 * merge). A snapshot of a different encounter (one that has since ended and
 * been replaced) is refused. On success the snapshot is brought up to date in
 * place, so the command can keep using and saving it.
 */
// The encounter and point in it a snapshot belongs to. A stale snapshot from
// another encounter, phase or a since-ended encounter is refused: its action
// was decided against a state that no longer holds.
const epoch=state=>json([state.id??"",state.active===true,state.turn??null,state.phase??null]);
const strip=({revision:_r,writeId:_w,...rest})=>rest;
// Saves of one snapshot object run in order, each reading the snapshot once its
// predecessor has brought it up to date, so a later save never mistakes an
// earlier one for another writer.
const pendingSaves=new WeakMap();
export function saveEncounter(state,options) {
  const previous=pendingSaves.get(state)??Promise.resolve();
  const run=previous.catch(()=>{}).then(()=>saveSnapshot(state,options));
  pendingSaves.set(state,run);
  return run;
}
// A snapshot whose last save may or may not have landed, or whose edits could
// not be carried onto what was saved, is no longer a safe base: its next save
// is refused instead of replaying or duplicating what it holds.
const retire=state=>{state.writeId=`retired-${newWriteId()}`;};
async function saveSnapshot(state,options) {
  // What is saved is the snapshot as it stands when its turn comes; the
  // caller may keep editing it while the write is in progress.
  const submitted=copy(state),base=snapshots.get(submitted?.writeId);
  let saved;
  try {
    saved=await mutateEncounter(fresh=>{
      if(fresh.writeId===submitted.writeId)return copy(submitted);
      if(base===undefined)throw new EncounterConflict("","the state this action read is no longer known");
      const from=strip(JSON.parse(base)),now=strip(fresh),ours=strip(copy(submitted));
      if(epoch(from)!==epoch(now))throw new EncounterConflict("","the encounter this action read has moved to another phase, ended or been replaced");
      // Moving to another phase, ending or replacing the encounter must be
      // decided against the latest state, not merged over saves it never saw.
      if(epoch(ours)!==epoch(from))throw new EncounterConflict("","another save landed before this phase change, ending or new encounter");
      return merge(from,now,ours);
    },{options});
  } catch(error) {
    if(error.writeAttempted)retire(state);
    throw error;
  }
  // Bring the snapshot up to date, keeping any edit made to it during the save.
  let current;
  try{current=merge(strip(submitted),strip(saved),strip(copy(state)));}
  catch{retire(state);return saved;}
  for(const key of Object.keys(state))delete state[key];
  Object.assign(state,current,{revision:saved.revision,writeId:saved.writeId});
  return saved;
}
