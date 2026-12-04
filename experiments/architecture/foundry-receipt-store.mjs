// SPDX-License-Identifier: GPL-3.0-only
// P0 experiment, deliberately excluded from the install archive and lifecycle.
// Public-information data only. Neither ownership nor this flag provides secrecy.
import {canonical} from "./effect-replay.mjs";
const copy=value=>structuredClone(value);
const scope="ballistic-asphalt";
const journalKey="p0ReceiptJournal",receiptKey="p0EffectReceipts";
const scalar=value=>value===null||["string","boolean"].includes(typeof value)||typeof value==="number"&&Number.isFinite(value);
function field(data,path) {return path.split(".").reduce((value,key)=>value&&Object.hasOwn(value,key)?value[key]:undefined,data);}

export function foundryReceiptStore({journalDocument,resolve,pathsByTarget}) {
  if(typeof resolve!=="function"||!journalDocument?.update)throw new TypeError("An isolated journal and document resolver are required.");
  const targets=new Map(Object.entries(pathsByTarget).map(([target,paths])=>{
    if(!Array.isArray(paths)||!paths.length||new Set(paths).size!==paths.length||paths.some(path=>typeof path!=="string"||!path.split(".").every(key=>/^[A-Za-z][A-Za-z0-9]*$/.test(key)&&!["constructor","prototype"].includes(key))||path.startsWith("flags.")||path==="flags"))throw new TypeError("The experiment requires unique non-flag scalar paths.");
    return [target,[...paths]];
  }));
  function project(document,target) {
    const paths=targets.get(target);if(!paths)throw new Error("Target is outside the experiment's explicit read/write set.");
    const data=document.toObject(),value=Object.fromEntries(paths.map(path=>[path,field(data,path)]));
    if(!Object.values(value).every(scalar))throw new Error("Only persisted finite scalar fields are supported by this experiment.");
    return value;
  }
  function valuesFor(value,target) {
    const paths=targets.get(target);
    if(!paths||!value||Object.getPrototypeOf(value)!==Object.prototype||canonical(Object.keys(value).sort())!==canonical([...paths].sort())||!Object.values(value).every(scalar))throw new Error("The effect differs from its explicit scalar write set.");
  }
  function receiptsFor(document) {
    const receipts=document.getFlag(scope,receiptKey);
    if(receipts===undefined)return [];
    if(!Array.isArray(receipts)||receipts.some(id=>typeof id!=="string"||!id)||new Set(receipts).size!==receipts.length)throw new Error("Invalid experiment receipts; inspect instead of replaying.");
    return receipts;
  }
  function admit(id,journal) {
    canonical(journal);
    const plan=journal?.plan;
    if(typeof id!=="string"||!id||!["prepared","recovery-required","blocked","complete"].includes(journal?.status)||journal.reason!==undefined&&typeof journal.reason!=="string"||plan?.version!==1||plan.profile!=="legacy-alpha-unverified"||plan.id!==id||!Array.isArray(plan.effects)||!Array.isArray(plan.random)||!plan.initial)throw new Error("Unsupported experiment journal; inspect instead of replaying.");
    const prior=new Map();
    plan.effects.forEach((effect,index)=>{
      if(effect?.id!==`${id}:${index}`)throw new Error("Invalid experiment effect identity.");
      valuesFor(effect.before,effect.target);valuesFor(effect.after,effect.target);
      const before=prior.has(effect.target)?prior.get(effect.target):plan.initial[effect.target];
      valuesFor(before,effect.target);
      if(canonical(before)!==canonical(effect.before))throw new Error("Inconsistent experiment effect sequence.");
      prior.set(effect.target,effect.after);
    });
  }
  let journalUncertain=false;
  return {
    async load(id) {
      if(journalUncertain)throw new Error("Experiment journal persistence is uncertain; inspect before any further replay.");
      const stored=journalDocument.getFlag(scope,journalKey);if(stored===undefined)return undefined;
      if(typeof stored!=="string")throw new Error("Invalid experiment journal encoding; inspect instead of replaying.");
      const journal=JSON.parse(stored);admit(id,journal);
      return copy(journal);
    },
    async save(id,journal) {
      if(journalUncertain)throw new Error("Experiment journal persistence is uncertain; inspect before any further replay.");
      admit(id,journal);
      const existing=journalDocument.getFlag(scope,journalKey);
      if(existing!==undefined){const previous=JSON.parse(existing);admit(id,previous);if(canonical(previous.plan)!==canonical(journal.plan))throw new Error("Experiment journal intent cannot be replaced under the same identity.");}
      // Foundry expands dotted keys recursively inside plain object updates.
      // JSON text preserves the plan's literal field-path keys across persistence.
      const text=canonical(journal);
      try {
        await journalDocument.update({[`flags.${scope}.${journalKey}`]:text});
        if(journalDocument.getFlag(scope,journalKey)!==text)throw new Error("Journal update did not persist its intended text.");
      } catch(error) {journalUncertain=true;throw error;}
    },
    async read(target) {
      const document=await resolve(target);if(!document)return undefined;
      const receipts=receiptsFor(document);
      return {value:project(document,target),receipts:copy(receipts)};
    },
    async write(target,value,receipt) {
      if(journalUncertain)throw new Error("Experiment journal persistence is uncertain; inspect before any further replay.");
      const document=await resolve(target);if(!document)throw new Error("Missing experiment target.");
      project(document,target);valuesFor(value,target);
      const receipts=receiptsFor(document);
      if(typeof receipt!=="string"||!receipt||receipts.includes(receipt))throw new Error("Invalid or duplicate experiment receipt.");
      // Observed same-target update semantics still need actual core/reload tests.
      // This is not a compare-and-swap or a cross-document transaction.
      await document.update({...copy(value),[`flags.${scope}.${receiptKey}`]:[...receipts,receipt]});
      const persisted=await resolve(target);
      if(!persisted||canonical(project(persisted,target))!==canonical(value)||canonical(receiptsFor(persisted))!==canonical([...receipts,receipt]))throw new Error("Target update did not persist its intended values and receipt; inspection required.");
    }
  };
}
