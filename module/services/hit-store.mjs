// SPDX-License-Identifier: GPL-3.0-only
// Hit-progress records (a hit's inputs, rolls and steps) live in GM-only
// storage: a flag on a hidden journal entry whose default ownership is none,
// so players' clients never receive it. The primary GM, who resolves every
// queued hit, alone reads and writes it; the encounter setting keeps the queue
// and, as its only trace of the store, the store's journal id (hitStore).
import {readEncounter,mutateEncounter,assertActiveGM} from "./encounter-store.mjs";
const SCOPE="ballistic-asphalt",NONE=0;
const missing=()=>new Error("The GM-only hit-progress store is missing or no longer GM-only; nothing was applied. The hit stays pending for GM review (restore the journal entry, or discard the hit).");
// GM-only: no ownership above none but a GM's, so no player can edit or read it.
const gmOnly=entry=>Object.entries(entry.ownership??{}).every(([id,level])=>level<=NONE||(id!=="default"&&game.users?.get(id)?.isGM===true));
// The store the encounter names; null before one is made. A named store that
// is gone or not GM-only stops every hit that needs it.
function store() {
  const id=readEncounter().hitStore;
  if(id===undefined)return null;
  const entry=game.journal?.get(id);
  if(!entry||!gmOnly(entry)||entry.getFlag(SCOPE,"hitStore")!==true)throw missing();
  return entry;
}
// A copy of the saved records; undefined while no store is named. A named
// store is made with its records (ensureHitStore), so one without them lost
// them: it stops every hit for the GM, never reading as empty.
export function readProgress() {
  const entry=store();
  if(!entry)return undefined;
  const value=entry.getFlag(SCOPE,"hitProgress");
  if(value===undefined)throw missing();
  return structuredClone(value);
}
// Makes a store and names it in the encounter, before an advance reads the
// encounter (so no hit's save is rebased over it): when none is named yet, or,
// replace, in place of one the GM discarded a hit over (hitStoreRepair).
// True when it wrote.
// One at a time, and named only over the store it read: a store another
// call named meanwhile (which may already hold progress) is kept, and this
// call's own entry removed (also when the naming save fails). Active GM only.
let making=Promise.resolve();
export function ensureHitStore({replace=false}={}) {
  const run=making.then(async()=>{
    assertActiveGM();
    const now=readEncounter();
    if(!now.active||(!replace&&now.hitStore!==undefined)||(replace&&now.hitStoreRepair!==true))return false;
    const entry=await JournalEntry.create({name:"Ballistic Asphalt hit progress (GM only)",ownership:{default:NONE},flags:{[SCOPE]:{hitStore:true,hitProgress:{}}}});
    try{await mutateEncounter(draft=>{if(draft.id!==now.id||draft.hitStore!==now.hitStore)return;draft.hitStore=entry.id;delete draft.hitStoreRepair;});}
    catch(error){let named=false;try{named=readEncounter().hitStore===entry.id;}catch{}if(!named)await entry.delete?.().catch(()=>{});throw error;}
    if(readEncounter().hitStore!==entry.id){await entry.delete?.();if(readEncounter().id===now.id&&readEncounter().hitStore!==now.hitStore)return false;throw new Error("The GM-only hit-progress store could not be named in the encounter.");}
    return true;
  });
  making=run.catch(()=>{});
  return run;
}
// Saves change(latest records) whole, one change at a time, only on the
// active GM; guard (the caller's own checks, such as its hit still being the
// queue head) runs inside the same turn, just before the write. The write gets
// its own deep copy, and the caller a separate frozen copy of what it asked
// for, so a hook editing the payload in place can never edit the expectation
// it is read back against.
const deepFreeze=value=>{if(value&&typeof value==="object"){Object.freeze(value);for(const inner of Object.values(value))deepFreeze(inner);}return value;};
let queue=Promise.resolve();
export function updateProgress(change,guard=()=>{}) {
  const run=queue.then(async()=>{
    assertActiveGM();guard();
    const entry=store();
    if(!entry||entry.getFlag(SCOPE,"hitProgress")===undefined)throw missing();
    const next=change(structuredClone(entry.getFlag(SCOPE,"hitProgress"))),expected=deepFreeze(structuredClone(next));
    await entry.update({[`flags.${SCOPE}.hitProgress`]:new foundry.data.operators.ForcedReplacement(structuredClone(next))});
    return expected;
  });
  queue=run.catch(()=>{});
  return run;
}
