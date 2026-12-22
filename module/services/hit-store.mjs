// SPDX-License-Identifier: GPL-3.0-only
// Hit-progress records (a hit's inputs, rolls and steps) live in GM-only
// storage: a flag on a hidden journal entry whose default ownership is none,
// so players' clients never receive it. The primary GM, who resolves every
// queued hit, alone reads and writes it; the encounter setting keeps the queue.
const SCOPE="ballistic-asphalt",NONE=0;
const store=()=>game.journal?.find(entry=>entry.getFlag?.(SCOPE,"hitStore")===true)??null;
// A copy of the saved records; undefined when none were ever saved.
export function readProgress() {
  const value=store()?.getFlag(SCOPE,"hitProgress");
  return value===undefined?undefined:structuredClone(value);
}
// Saves change(latest records) whole, one change at a time, creating the
// store on first use.
let queue=Promise.resolve();
export function updateProgress(change) {
  const run=queue.then(async()=>{
    const next=change(readProgress());
    const entry=store()??await JournalEntry.create({name:"Ballistic Asphalt hit progress (GM only)",ownership:{default:NONE},flags:{[SCOPE]:{hitStore:true}}});
    await entry.update({[`flags.${SCOPE}.hitProgress`]:new foundry.data.operators.ForcedReplacement(next)});
  });
  queue=run.catch(()=>{});
  return run;
}
