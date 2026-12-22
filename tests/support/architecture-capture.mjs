// SPDX-License-Identifier: GPL-3.0-only
import {documents,saved} from "./gameplay-fixture.mjs";
import {prepareReplay} from "../../experiments/architecture/effect-replay.mjs";
const copy=value=>structuredClone(value);
// Match JSON document serialization: absent optional fields are not stored keys.
const persisted=value=>JSON.parse(JSON.stringify(value));
export function worldSnapshot() {
  return persisted(Object.fromEntries([...new Set(documents.values())].map(document=>[document.uuid,document.documentName==="Token"?{x:document.x,y:document.y,rotation:document.rotation,width:document.width,height:document.height}:{system:copy(document.system),flags:copy(document.flags??{})}]).concat([["Encounter",copy(saved)]]).sort(([a],[b])=>a.localeCompare(b))));
}
export async function capture(id,task) {
  const initial=worldSnapshot(),effects=[],random=[],restore=[];
  for(const document of new Set(documents.values())) {
    const update=document.update;
    // A parent update also changes its embedded documents: each changed record is an effect.
    document.update=async function(...args){const before=worldSnapshot(),result=await update.apply(this,args),after=worldSnapshot();for(const target of Object.keys(after))if(target===document.uuid||JSON.stringify(after[target])!==JSON.stringify(before[target]))effects.push({target,before:before[target],after:after[target]});return result;};
    restore.push(()=>{document.update=update;});
  }
  const set=game.settings.set;
  game.settings.set=async function(...args){const before=persisted(saved),result=await set.apply(this,args);effects.push({target:"Encounter",before,after:persisted(saved)});return result;};
  restore.push(()=>{game.settings.set=set;});
  const BaseRoll=Roll;
  globalThis.Roll=class extends BaseRoll {async evaluate(){await super.evaluate();random.push({name:`random.${random.length+1}`,formula:this.formula,total:this.total,dice:copy(this.dice)});return this;}};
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
