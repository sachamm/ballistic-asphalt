// SPDX-License-Identifier: GPL-3.0-only
// Hit-progress records (a hit's inputs, rolls and steps) live in GM-only
// storage: a flag on a hidden journal entry whose default ownership is none,
// so players' clients never receive it. The primary GM, who resolves every
// queued hit, alone reads and writes it; the encounter setting keeps the queue
// and, as its only trace of the store, the store's journal id (hitStore).
import {readEncounter,mutateEncounter} from "./encounter-store.mjs";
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
// A copy of the saved records; undefined when none were ever saved.
export function readProgress() {
  const value=store()?.getFlag(SCOPE,"hitProgress");
  return value===undefined?undefined:structuredClone(value);
}
// Makes a store and names it in the encounter, before an advance reads the
// encounter (so no hit's save is rebased over it): when none is named yet, or,
// replace, in place of one the GM discarded a hit over (hitStoreRepair).
// True when it wrote.
export async function ensureHitStore({replace=false}={}) {
  const now=readEncounter();
  if(!now.active||(!replace&&now.hitStore!==undefined))return false;
  const entry=await JournalEntry.create({name:"Ballistic Asphalt hit progress (GM only)",ownership:{default:NONE},flags:{[SCOPE]:{hitStore:true,hitProgress:{}}}});
  await mutateEncounter(draft=>{draft.hitStore=entry.id;delete draft.hitStoreRepair;});
  if(readEncounter().hitStore!==entry.id)throw new Error("The GM-only hit-progress store could not be named in the encounter.");
  return true;
}
// Saves change(latest records) whole, one change at a time.
let queue=Promise.resolve();
export function updateProgress(change) {
  const run=queue.then(async()=>{
    const entry=store();
    if(!entry)throw missing();
    await entry.update({[`flags.${SCOPE}.hitProgress`]:new foundry.data.operators.ForcedReplacement(change(structuredClone(entry.getFlag(SCOPE,"hitProgress"))))});
  });
  queue=run.catch(()=>{});
  return run;
}
