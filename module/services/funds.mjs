// SPDX-License-Identifier: GPL-3.0-only
// The single write path for funds (issue #141). Every service that changes a
// vehicle's service funds or a character's campaign funds calls
// applyFundsTransaction, which writes one keyed ledger entry, in the same
// document update as the actor-level effect it pays for, and reads it back.
import {fundsBalance,planFundsTransaction,validTransactionId,withoutFunds,FundsRefusal} from "../rules/funds-ledger.mjs";
import {finite} from "../rules/validation.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";

const ROOT={vehicle:"service",driver:"campaign"};
export function fundsRoot(actor) {
  const root=ROOT[actor?.type];if(!root)throw new Error("Only vehicles and characters hold funds.");
  return root;
}
export const actorFunds=actor=>fundsBalance(actor?.system?.[fundsRoot(actor)]);

// Transaction ids. While the GM resolves a shared command, ids derive from the
// command's chat message id and their order within it, so resolving the same
// message again reuses the same ids and cannot charge twice. Commands are
// resolved one at a time; scopes are also queued here, so two scopes never
// overlap and one command cannot take another's ids. Not reentrant: a task
// must not open another scope.
let scope=null,fallback=0,queue=Promise.resolve();
export function withFundsScope(scopeId,task) {
  const run=queue.then(async()=>{
    scope=scopeId?{id:String(scopeId).replace(/[^A-Za-z0-9_-]/g,"").slice(0,48),next:0}:null;
    try{return await task();}finally{scope=null;}
  });
  queue=run.catch(()=>{});
  return run;
}
export function nextTransactionId() {
  if(scope?.id)return validTransactionId(`${scope.id}-${++scope.next}`);
  return validTransactionId(`${foundry.utils.randomID(16)}-${(++fallback).toString(36)}`);
}

// Applies one funds change. `effects` are actor update paths written in the
// same update as the ledger entry. A whole funds-record object in `effects` has
// its funds fields removed: the ledger is written only under its own key.
// A zero change writes the effects alone. Returns the plan and new balance.
// A duplicate (the id is already recorded) writes nothing: its same-update
// effects were applied with the entry. Callers' later item effects still run,
// so a retried command whose item step failed completes without a new charge.
export async function applyFundsTransaction(actor,{txId=nextTransactionId(),delta,kind,label="",insufficient},effects={}) {
  const root=fundsRoot(actor),path=`system.${root}`;
  const update={...effects};
  if(update[path])update[path]=withoutFunds(update[path]);
  for(const key of Object.keys(update))if(key.startsWith(`${path}.funds`)||key.startsWith(`${path}.ledger`))throw new Error("Funds change only through their ledger entry.");
  if(delta===0) {
    // Unpaid work does not depend on the ledger, so it proceeds even when a
    // malformed ledger leaves the balance unavailable (null).
    if(Object.keys(update).length)await actor.update(update);
    let balance=null;try{balance=actorFunds(actor);}catch(error){if(!(error instanceof FundsRefusal))throw error;}
    return {duplicate:false,txId:null,entry:null,before:balance,after:balance};
  }
  const plan=planFundsTransaction(actor.system[root],{txId,delta,kind,label,at:Date.now()},insufficient);
  if(plan.duplicate)return plan;
  update[`${path}.ledger.${plan.txId}`]=plan.entry;
  await actor.update(update);
  const ledger=actor.system[root]?.ledger,written=ledger&&Object.hasOwn(ledger,plan.txId)?ledger[plan.txId]:undefined;
  if(written?.delta!==plan.entry.delta||written?.kind!==plan.entry.kind)throw new FundsRefusal(`Funds transaction ${plan.txId} was not confirmed; review the ledger before retrying.`,"funds-unconfirmed");
  return {...plan,after:actorFunds(actor)};
}

// A character's campaign purchase: debits `cost` and appends the campaign log
// entry in the same update as the ledger entry.
export function chargeCampaign(actor,{cost,kind,name,insufficient}) {
  const log=[...(actor.system.campaign?.log??[]),{kind,name,amount:-cost}];
  return applyFundsTransaction(actor,{delta:-cost,kind,label:name,insufficient},{"system.campaign.log":log});
}

// GM adjustment of a vehicle's service funds, replacing the old direct edit
// of the stored total. Records the reason in the service log.
export async function adjustServiceFunds(actor,payload,state,user) {
  if(!user.isGM)throw new Error("Only the GM adjusts service funds.");
  if(actor?.type!=="vehicle")throw new Error("Choose a vehicle to adjust its service funds.");
  if(state.active)throw new Error("Adjust service funds between encounters.");
  assertSupportedRecord(actor);
  const amount=finite(payload.amount,"Amount");if(amount===0)throw new Error("Enter a nonzero amount.");
  const note=String(payload.note??"").trim();if(!note)throw new Error("Describe the service funds adjustment.");
  const log=[...(actor.system.service?.log??[]),{operation:"fundsAdjustment",target:note,amount,success:true,minutes:0}];
  const result=await applyFundsTransaction(actor,{delta:amount,kind:"adjustment",label:note,insufficient:"The service funds balance cannot be negative."},{"system.service.log":log});
  return `${actor.name}: service funds ${amount>0?"credited":"debited"} $${Math.abs(amount)}; balance $${result.after}.`;
}
