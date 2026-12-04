// SPDX-License-Identifier: GPL-3.0-only
// P0 experiment only. Not registered with Foundry or included in install archives.
// A real adapter must prove its private storage and document/receipt semantics.
const copy=value=>structuredClone(value);
export function canonical(value) {
  if(value===null||typeof value==="string"||typeof value==="boolean")return JSON.stringify(value);
  if(typeof value==="number"&&Number.isFinite(value))return JSON.stringify(value);
  if(Array.isArray(value))return `[${value.map(canonical).join(",")}]`;
  if(value&&Object.getPrototypeOf(value)===Object.prototype)return `{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  throw new TypeError("The spike accepts finite JSON state only.");
}
export function prepareReplay({id,effects,random,initial,result}) {
  if(!id||!Array.isArray(effects)||!Array.isArray(random))throw new Error("An identified plan, effects and random transcript are required.");
  const plan=copy({version:1,id,profile:"legacy-alpha-unverified",effects:effects.map((effect,index)=>({...effect,id:`${id}:${index}`})),random,initial,result});
  canonical(plan);return plan;
}
export async function replayEffects(store,id,{reconcile=false}={}) {
  const journal=await store.load(id);
  if(!journal||journal.plan.version!==1)throw new Error("Unsupported or missing spike journal; no writes attempted.");
  if(journal.status==="complete"||journal.status==="blocked")return journal;
  if(journal.status==="recovery-required"&&!reconcile)return journal;
  const plan=journal.plan;
  let acknowledged=false;
  for(const effect of plan.effects) {
    const record=await store.read(effect.target);
    if(record?.receipts.includes(effect.id)){acknowledged=true;continue;}
    if(!record||canonical(record.value)!==canonical(effect.before)) {
      journal.status=acknowledged?"recovery-required":"blocked";
      journal.reason=`Expected prior state differs at ${effect.id}; explicit inspection required.`;
      await store.save(id,journal);return journal;
    }
    try {
      // This single-target write is an assumption of the experiment's store.
      // The receipt must be inseparable from the changed target fields.
      await store.write(effect.target,copy(effect.after),effect.id);
      acknowledged=true;
    } catch(error) {
      journal.status="recovery-required";journal.reason=`Uncertain write at ${effect.id}: ${error.message}`;
      await store.save(id,journal);return journal;
    }
  }
  journal.status="complete";delete journal.reason;
  await store.save(id,journal);return journal;
}
