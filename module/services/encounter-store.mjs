// SPDX-License-Identifier: GPL-3.0-only
// The single write path for the encounter world setting (issue #149). Every
// encounter change goes through mutateEncounter, which runs on the active GM,
// one change at a time, against the saved state it has just read, and saves it
// with the next revision. The write is read back before it counts.
//
// Commands still work on an encounter snapshot and save it whole through
// saveEncounter. That save is re-applied against the fresh saved state: only
// what the command changed relative to the revision it read is carried over,
// so a stale snapshot never saves over a newer save. If both changed the same
// value differently, the save is refused and nothing is written.

const ID="ballistic-asphalt",KEY="encounter";
const isPlain=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
const json=value=>JSON.stringify(value===undefined?null:value);
const copy=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
const revisionOf=state=>Number.isSafeInteger(state?.revision)&&state.revision>=0?state.revision:0;

export class EncounterConflict extends Error {
  constructor(path){super(`The encounter changed while this action was resolved, and both changed ${path||"the encounter"}. Nothing was saved; refresh and try again.`);this.code="encounter-conflict";this.path=path;}
}

// Saved states by revision, so a stale snapshot can be compared with the
// revision it was read from. Only recent revisions are kept.
const SNAPSHOTS=64,snapshots=new Map();
function remember(state) {
  const revision=revisionOf(state);
  snapshots.delete(revision);snapshots.set(revision,json(state));
  while(snapshots.size>SNAPSHOTS)snapshots.delete(snapshots.keys().next().value);
}
const stored=()=>game.settings.get(ID,KEY);

/** A private copy of the saved encounter, remembered as the base for its revision. */
export function readEncounter() {
  const state=copy(stored())??{};
  state.revision=revisionOf(state);
  remember(state);
  return state;
}

// Three-way merge of a command's snapshot (ours) into the fresh saved state,
// relative to the revision the snapshot was read from (base).
function merge(base,fresh,ours,path="") {
  const [b,f,o]=[json(base),json(fresh),json(ours)];
  if(o===b||o===f)return copy(fresh);
  if(f===b)return copy(ours);
  if(isPlain(base)&&isPlain(fresh)&&isPlain(ours)) {
    const result={};
    for(const key of new Set([...Object.keys(fresh),...Object.keys(ours)])) {
      const value=merge(base[key],fresh[key],ours[key],path?`${path}.${key}`:key);
      if(value!==undefined)result[key]=value;
    }
    return result;
  }
  if(Array.isArray(base)&&Array.isArray(fresh)&&Array.isArray(ours))return mergeList(base,fresh,ours,path);
  throw new EncounterConflict(path);
}
// Lists merge as collections: what this command removed relative to its base
// is removed from the fresh list, and what it added is appended. Keyed
// entries (records with a key or id) must stay unique.
function mergeList(base,fresh,ours,path) {
  const count=list=>{const counts=new Map();for(const item of list){const key=json(item);counts.set(key,(counts.get(key)??0)+1);}return counts;};
  const [inBase,inOurs]=[count(base),count(ours)];
  const removed=new Map([...inBase].map(([key,n])=>[key,n-(inOurs.get(key)??0)]).filter(([,n])=>n>0));
  const result=[];
  for(const item of fresh){const key=json(item),n=removed.get(key)??0;if(n>0){removed.set(key,n-1);continue;}result.push(copy(item));}
  const added=new Map([...inOurs].map(([key,n])=>[key,n-(inBase.get(key)??0)]).filter(([,n])=>n>0));
  for(const item of ours){const key=json(item),n=added.get(key)??0;if(n>0){added.set(key,n-1);result.push(copy(item));}}
  const identity=item=>isPlain(item)?item.key??item.id:undefined,seen=new Set();
  for(const item of result){const id=identity(item);if(typeof id!=="string")continue;if(seen.has(id))throw new EncounterConflict(`${path} (${id})`);seen.add(id);}
  return result;
}

let queue=Promise.resolve();
const serialized=task=>{const run=queue.then(task);queue=run.catch(()=>{});return run;};
const activeGM=()=>Boolean(game.users?.activeGM)&&game.users.activeGM.id===game.user?.id;

/**
 * Applies `change` to a fresh copy of the saved encounter and saves it with
 * the next revision. `change` may edit the copy in place or return a new
 * state. Runs on the active GM, queued behind every other encounter change on
 * this client, and confirms the saved value. Returns the saved state.
 */
export function mutateEncounter(change,{options={}}={}) {
  return serialized(async()=>{
    if(!activeGM())throw new Error("Only the active GM saves encounter changes.");
    const current=readEncounter(),revision=current.revision;
    const draft=copy(current),returned=await change(draft);
    const next=copy(returned===undefined?draft:returned)??{};
    next.revision=revision+1;
    // Another save could only land here from a second client; the read-back
    // and the revision catch it.
    if(revisionOf(stored())!==revision)throw new EncounterConflict("");
    await game.settings.set(ID,KEY,next,options);
    if(json(stored())!==json(next))throw Object.assign(new Error("The encounter save could not be confirmed; refresh and check the encounter before continuing."),{code:"encounter-unconfirmed"});
    remember(next);
    return copy(next);
  });
}

/**
 * Saves a command's encounter snapshot. The snapshot keeps the revision it
 * was read at; its changes since then are re-applied to the fresh saved state
 * (see merge). On success the snapshot is brought up to date in place, so the
 * command can keep using and saving it.
 */
export async function saveEncounter(state,options) {
  const base=snapshots.get(revisionOf(state));
  const saved=await mutateEncounter(fresh=>{
    if(revisionOf(fresh)===revisionOf(state))return copy(state);
    if(base===undefined)throw new EncounterConflict("");
    const {revision:_r,...ours}=copy(state),{revision:_b,...from}=JSON.parse(base),{revision:_f,...now}=fresh;
    return merge(from,now,ours);
  },{options});
  for(const key of Object.keys(state))if(!(key in saved))delete state[key];
  Object.assign(state,saved);
  return saved;
}
