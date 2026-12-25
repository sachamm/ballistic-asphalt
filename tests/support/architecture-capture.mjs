// SPDX-License-Identifier: GPL-3.0-only
import {documents,saved} from "./gameplay-fixture.mjs";
import {prepareReplay} from "../../experiments/architecture/effect-replay.mjs";
const copy=value=>structuredClone(value);
// Match JSON document serialization: absent optional fields are not stored keys.
const persisted=value=>JSON.parse(JSON.stringify(value));
export function worldSnapshot() {
  return persisted(Object.fromEntries([...new Set(documents.values())].map(document=>[document.uuid,document.documentName==="Token"?{x:document.x,y:document.y,rotation:document.rotation,width:document.width,height:document.height}:{system:copy(document.system),flags:copy(document.flags??{})}]).concat([["Encounter",copy(saved)]]).sort(([a],[b])=>a.localeCompare(b))));
}
// With `events`, every write and roll is also appended there in order, so a
// caller that logs reads into the same list gets one ordered transcript.
// `interrupt(target,patch)` may return "failed" (the write never happens) or
// "lost" (the write is saved and its reply is then lost) or "cancelled" (the
// write saves nothing and returns undefined, as a cancelling hook leaves it).
export async function capture(id,task,{events,interrupt}={}) {
  const initial=worldSnapshot(),effects=[],random=[],restore=[];
  async function write(target,patch,commit) {
    const before=worldSnapshot(),fault=interrupt?.(target,patch);
    if(fault==="failed") {
      events?.push({type:"write",target,patch:persisted(patch),status:"failed"});
      throw new Error("injected write failure");
    }
    if(fault==="cancelled") {
      events?.push({type:"write",target,patch:persisted(patch),status:"cancelled"});
      return undefined;
    }
    const result=await commit(),after=worldSnapshot();
    // A parent update also changes its embedded documents: each changed record is an effect.
    for(const key of Object.keys(after))if(key===target||JSON.stringify(after[key])!==JSON.stringify(before[key])) {
      effects.push({target:key,before:before[key],after:after[key]});
      events?.push({type:"write",target:key,...(key===target?{patch:persisted(patch)}:{via:target}),before:before[key],after:after[key],status:fault??"saved"});
    }
    if(fault==="lost")throw new Error("injected lost reply");
    return result;
  }
  for(const document of new Set(documents.values())) {
    const update=document.update;
    document.update=function(...args){return write(document.uuid,args[0],()=>update.apply(this,args));};
    restore.push(()=>{document.update=update;});
  }
  const set=game.settings.set;
  game.settings.set=function(...args){return args[1]==="encounter"?write("Encounter",args[2],()=>set.apply(this,args)):set.apply(this,args);};
  restore.push(()=>{game.settings.set=set;});
  const BaseRoll=Roll;
  globalThis.Roll=class extends BaseRoll {async evaluate(){await super.evaluate();random.push({name:`random.${random.length+1}`,formula:this.formula,total:this.total,dice:copy(this.dice)});events?.push({type:"roll",formula:this.formula,total:this.total});return this;}};
  restore.push(()=>{globalThis.Roll=BaseRoll;});
  try {const result=await task();return {plan:prepareReplay({id,initial,effects,random,result}),final:worldSnapshot()};}
  finally {for(const callback of restore.reverse())callback();}
}
export function memoryStore(plan,{failAt=-1,after=false}={}) {
  const records=new Map(Object.entries(plan.initial).map(([key,value])=>[key,{value:copy(value),receipts:[]}])),journals=new Map([[plan.id,{status:"prepared",plan:copy(plan)}]]);
  let writes=0,failed=false;
  return {
    records,journals,get writes(){return writes;},
    async load(id){return copy(journals.get(id));},async save(id,journal){journals.set(id,copy(journal));},
    async read(id){return copy(records.get(id));},
    async write(target,value,receipt) {
      const boundary=writes++,interrupt=!failed&&boundary===failAt;
      if(interrupt&&!after){failed=true;throw new Error("injected before target write");}
      const previous=records.get(target);records.set(target,{value:copy(value),receipts:[...previous.receipts,receipt]});
      if(interrupt){failed=true;throw new Error("injected after target write, before acknowledgment");}
    },
    snapshot(){return Object.fromEntries([...records].map(([id,record])=>[id,copy(record.value)]));}
  };
}
