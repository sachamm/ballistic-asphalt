// SPDX-License-Identifier: GPL-3.0-only
// P0 experiment only. Not registered with Foundry or included in install archives.
// A real adapter must prove its private storage and document/receipt semantics.
const copy=value=>structuredClone(value);
export function canonical(value) {
  const active=new Set(),invalid=()=>{throw new TypeError("The spike accepts finite JSON state with dense arrays and enumerable data properties only.");};
  const encode=value=>{
    if(value===null||typeof value==="string"||typeof value==="boolean")return JSON.stringify(value);
    if(typeof value==="number"&&Number.isFinite(value))return JSON.stringify(value);
    if(!value||typeof value!=="object"||Object.getPrototypeOf(value)!==(Array.isArray(value)?Array.prototype:Object.prototype))invalid();
    if(active.has(value))invalid();active.add(value);
    const keys=Reflect.ownKeys(value),entries=[];
    const data=key=>{const descriptor=Object.getOwnPropertyDescriptor(value,key);if(!descriptor?.enumerable||!Object.hasOwn(descriptor,"value"))invalid();return encode(descriptor.value);};
    if(Array.isArray(value)) {
      const length=Object.getOwnPropertyDescriptor(value,"length").value;
      if(keys.length!==length+1)invalid();
      for(let i=0;i<length;i++)entries.push(data(String(i)));
      active.delete(value);return `[${entries.join(",")}]`;
    }
    if(keys.some(key=>typeof key!=="string"))invalid();
    for(const key of keys.sort())entries.push(`${JSON.stringify(key)}:${data(key)}`);
    active.delete(value);return `{${entries.join(",")}}`;
  };
  return encode(value);
}
const plain=value=>value!==null&&typeof value==="object"&&Object.getPrototypeOf(value)===Object.prototype;
const unsupported=kind=>{throw new Error(`Unsupported experiment ${kind}; preserve/export before replaying.`);};
function fields(value,required,optional=[],kind="metadata fields") {
  if(!plain(value)||required.some(key=>!Object.hasOwn(value,key))||Object.keys(value).some(key=>![...required,...optional].includes(key)))unsupported(kind);
}
function admitPlan(id,plan) {
  fields(plan,["version","id","profile","effects","random","initial","result"],[],"plan fields");
  if(typeof id!=="string"||!id||plan.id!==id||plan.version!==1||plan.profile!=="legacy-alpha-unverified"||!Array.isArray(plan.effects)||!Array.isArray(plan.random)||!plain(plan.initial))unsupported("plan identity or format");
  const prior=new Map();
  plan.effects.forEach((effect,index)=>{
    fields(effect,["id","target","before","after"],[],"effect fields");
    if(effect.id!==`${id}:${index}`||typeof effect.target!=="string"||!effect.target||!Object.hasOwn(plan.initial,effect.target))unsupported("effect identity or baseline");
    const before=prior.has(effect.target)?prior.get(effect.target):plan.initial[effect.target];
    if(canonical(before)!==canonical(effect.before))unsupported("effect continuity");
    prior.set(effect.target,effect.after);
  });
}
export function validateReplayJournal(id,journal) {
  canonical(journal);
  fields(journal,["status","plan"],["reason"],"journal fields");
  if(!["prepared","recovery-required","blocked","complete"].includes(journal.status)||Object.hasOwn(journal,"reason")&&typeof journal.reason!=="string")unsupported("journal status or reason");
  admitPlan(id,journal.plan);return journal;
}
export function prepareReplay(input) {
  // Validate before copying/spreading: structuredClone evaluates accessors and
  // can drop unsupported array properties before a later validation sees them.
  canonical(input);
  fields(input,["id","effects","random","initial","result"],["version","profile"],"constructor fields");
  const {id,effects,random,initial,result}=input;
  if(typeof id!=="string"||!id||!Array.isArray(effects)||!Array.isArray(random)||Object.hasOwn(input,"version")&&input.version!==1||Object.hasOwn(input,"profile")&&input.profile!=="legacy-alpha-unverified")unsupported("constructor identity or format");
  for(const effect of effects){fields(effect,["target","before","after"],["id"],"constructor effect fields");if(Object.hasOwn(effect,"id")&&(typeof effect.id!=="string"||!effect.id))unsupported("constructor effect identity");}
  const plan=copy({version:1,id,profile:"legacy-alpha-unverified",effects:effects.map((effect,index)=>({...effect,id:`${id}:${index}`})),random,initial,result});
  admitPlan(id,plan);return plan;
}
export async function replayEffects(store,id,{reconcile=false}={}) {
  const journal=await store.load(id);
  if(!journal)throw new Error("Unsupported or missing spike journal; no writes attempted.");
  validateReplayJournal(id,journal);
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
