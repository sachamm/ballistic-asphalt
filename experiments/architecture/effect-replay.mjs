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
const validReceipts=receipts=>Array.isArray(receipts)&&receipts.every(id=>typeof id==="string"&&id)&&new Set(receipts).size===receipts.length;
function admitRecord(record) {
  if(record===null)return;
  fields(record,["value","receipts"],[],"target record fields");
}
export function inspectReplayState(id,journal,records) {
  validateReplayJournal(id,journal);canonical(records);
  const {plan}=journal,targets=[...new Set(plan.effects.map(effect=>effect.target))];
  fields(records,targets,[],"inspection target set");
  const result=(status,acknowledged,reason=null)=>Object.freeze({status,acknowledged,total:plan.effects.length,reason});
  // Check every shape before interpreting content, even if an earlier target
  // already supplies a conflict. No malformed later record is silently ignored.
  for(const target of targets)admitRecord(records[target]);
  if(targets.some(target=>records[target]===null))return result("conflict",null,"missing-target");
  if(targets.some(target=>!validReceipts(records[target].receipts)))return result("conflict",null,"invalid-receipts");
  const effects=new Map(plan.effects.map(effect=>[effect.id,effect])),seen=new Set();
  for(const target of targets)for(const receipt of records[target].receipts){
    const effect=effects.get(receipt);if(!effect)continue;
    if(effect.target!==target)return result("conflict",null,"wrong-target");
    seen.add(receipt);
  }
  let acknowledged=0;
  while(acknowledged<plan.effects.length&&seen.has(plan.effects[acknowledged].id))acknowledged++;
  if(seen.size!==acknowledged)return result("conflict",null,"non-prefix");
  const expected=new Map(targets.map(target=>[target,plan.initial[target]]));
  for(const effect of plan.effects.slice(0,acknowledged))expected.set(effect.target,effect.after);
  if(targets.some(target=>canonical(records[target].value)!==canonical(expected.get(target))))return result("conflict",null,"state-mismatch");
  return result(acknowledged===plan.effects.length?"applied":acknowledged?"partial":"ready",acknowledged);
}
function snapshotRecord(record) {
  if(record===undefined||record===null)return null;
  canonical(record);admitRecord(record);return copy(record);
}
export async function replayEffects(store,id,{reconcile=false}={}) {
  const journal=await store.load(id);
  if(!journal)throw new Error("Unsupported or missing spike journal; no writes attempted.");
  validateReplayJournal(id,journal);
  if(journal.status==="complete"||journal.status==="blocked")return journal;
  if(journal.status==="recovery-required"&&!reconcile)return journal;
  const plan=journal.plan;
  const records=Object.fromEntries([...new Set(plan.effects.map(effect=>effect.target))].map(target=>[target,null]));
  // Each result is validated/copied before the next await. These are sequential
  // observations, not an atomic snapshot or a drained-writer barrier.
  for(const target of Object.keys(records))records[target]=snapshotRecord(await store.read(target));
  const inspection=inspectReplayState(id,journal,records),known=new Set(plan.effects.map(effect=>effect.id));
  let acknowledged=Object.values(records).some(record=>Array.isArray(record?.receipts)&&record.receipts.some(receipt=>known.has(receipt)));
  const pause=async(reason,uncertain=acknowledged||journal.status==="recovery-required")=>{
    journal.status=uncertain?"recovery-required":"blocked";journal.reason=reason;
    await store.save(id,journal);return journal;
  };
  if(inspection.status==="conflict")return pause(`Replay inspection found ${inspection.reason}; explicit inspection required.`);
  const expectedReceipts=new Map(Object.keys(records).map(target=>[target,new Set(records[target].receipts.filter(receipt=>known.has(receipt)))]));
  for(const effect of plan.effects.slice(inspection.acknowledged)) {
    let record;
    try {
      record=snapshotRecord(await store.read(effect.target));
      if(record&&!validReceipts(record.receipts))throw new Error("Invalid experiment receipts during fresh target read.");
    }catch(error){return pause(`Uncertain target read at ${effect.id}: ${error.message}`,true);}
    if(record){
      const present=new Set(record.receipts.filter(receipt=>known.has(receipt))),expected=expectedReceipts.get(effect.target);
      if(present.size!==expected.size||[...present].some(receipt=>!expected.has(receipt)))return pause(`Unexpected receipt history at ${effect.id}; explicit inspection required.`,true);
    }
    if(!record||canonical(record.value)!==canonical(effect.before))return pause(`Expected prior state differs at ${effect.id}; explicit inspection required.`);
    try {
      // This single-target write is an assumption of the experiment's store.
      // The receipt must be inseparable from the changed target fields.
      await store.write(effect.target,copy(effect.after),effect.id);
      acknowledged=true;expectedReceipts.get(effect.target).add(effect.id);
    } catch(error) {
      journal.status="recovery-required";journal.reason=`Uncertain write at ${effect.id}: ${error.message}`;
      await store.save(id,journal);return journal;
    }
  }
  journal.status="complete";delete journal.reason;
  await store.save(id,journal);return journal;
}
