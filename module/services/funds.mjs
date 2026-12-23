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
// message again meets its own recorded ids and is refused (see
// applyFundsTransaction) rather than charging twice. Commands are
// resolved one at a time; scopes are also queued here, so two scopes never
// overlap and one command cannot take another's ids. Not reentrant: a task
// must not open another scope.
let scope=null,fallback=0,queue=Promise.resolve();
export function withFundsScope(scopeId,task) {
  const run=queue.then(async()=>{
    const id=String(scopeId??"").replace(/[^A-Za-z0-9_-]/g,"").slice(0,48);
    scope=id?{id,next:0}:null;
    try{return await task();}finally{scope=null;}
  });
  queue=run.catch(()=>{});
  return run;
}
// Whether a command scope is open: inside one, a zero change still records a ledger marker.
export const inFundsScope=()=>Boolean(scope?.id);
export function nextTransactionId() {
  if(scope?.id)return validTransactionId(`${scope.id}-${++scope.next}`);
  return validTransactionId(`${foundry.utils.randomID(16)}-${(++fallback).toString(36)}`);
}

// A command already resolved for this actor: any ledger key from the current
// command scope, including a zero-change marker. execute checks this before a
// command touches anything, so a replay rolls no dice and writes nothing.
export function assertCommandFresh(actor) {
  if(!scope?.id||!ROOT[actor?.type])return;
  const ledger=actor.system?.[ROOT[actor.type]]?.ledger;
  if(!plainObject(ledger))return;
  const prefix=`${scope.id}-`,seen=Object.keys(ledger).find(key=>key.startsWith(prefix)&&/^[1-9]\d*$/.test(key.slice(prefix.length)));
  if(seen)throw replayed(seen);
}
// The ids this command takes next must still be free: a key of its scope past the ones it took means the command
// was resolved meanwhile. Services check it synchronously right before each write after execute's first check.
export function assertScopeFree(actor) {
  if(!scope?.id||!ROOT[actor?.type])return;
  const ledger=actor.system?.[ROOT[actor.type]]?.ledger;
  if(!plainObject(ledger))return;
  const prefix=`${scope.id}-`,seen=Object.keys(ledger).find(key=>key.startsWith(prefix)&&/^[1-9]\d*$/.test(key.slice(prefix.length))&&Number(key.slice(prefix.length))>scope.next);
  if(seen)throw replayed(seen);
}
// The current command's id, written into the log entry a service saves with its effects; and the refusal of a command
// whose log entry for this operation is already saved. A stripped ledger marker can't hide a resolved command then.
export const commandId=()=>scope?.id||null;
export function assertUnlogged(log,operation) {
  if(scope?.id&&(Array.isArray(log)?log:[]).some(entry=>entry?.operation===operation&&entry.command===scope.id))throw new FundsRefusal(`This command was already resolved: its ${operation} is in the service log. Review the record before submitting it again.`,"funds-replayed");
}
const plainObject=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
const replayed=txId=>new FundsRefusal(`Funds transaction ${txId} is already recorded: this command was already resolved. Review the record before submitting it again.`,"funds-replayed");

// Every write on this client runs one at a time: a transaction plans against
// the balance its predecessor left, so two debits cannot both pass the same
// affordability check here. Writes from a second GM client are not ordered
// with these; keep one responding GM client (see docs/architecture.md).
let writes=Promise.resolve();
const serialized=task=>{const run=writes.then(task);writes=run.catch(()=>{});return run;};

// Applies one funds change. `effects` are actor update paths written in the
// same update as the ledger entry. A whole funds-record object in `effects` has
// its funds fields removed: the ledger is written only under its own key.
// Returns the plan and new balance.
// An explicit txId that is already recorded is an idempotent no-op that
// writes nothing (its same-update effects were applied with the entry).
// A command-scoped id that is already recorded means the same command
// message is being resolved again; services cannot safely resume their item
// steps or dice from that point, so the replay is refused before any write.
// Inside a command scope a zero change also records a zero-delta marker, so a
// replay of unpaid work is detected too. Outside a scope it writes the effects
// alone. A malformed ledger is never written: unpaid work then proceeds
// without a marker, and paid work is refused.
// at: the entry's time, fixed by a caller that reads the entry back (Date.now() otherwise).
export async function applyFundsTransaction(actor,{txId,delta,kind,label="",insufficient,at},effects={}) {
  // inScope is fixed now: the scope may change while this write waits its turn.
  const root=fundsRoot(actor),path=`system.${root}`,auto=txId===undefined,inScope=auto&&Boolean(scope?.id);
  txId??=nextTransactionId();
  const update={...effects};
  const operator=key=>/(^|\.)(-=|==)/.test(key);
  if(update.system!==undefined||Object.keys(update).some(key=>key.startsWith("system")&&operator(key)||/^(-=|==)/.test(key)))throw new Error("Pass plain actor update paths, not a nested system object or operator.");
  if(update[path]!==undefined) {
    if(!plainObject(update[path])||Object.keys(update[path]).some(key=>/^(-=|==)/.test(key)||key.includes(".")))throw new Error("Funds change only through their ledger entry.");
    update[path]=withoutFunds(update[path]);
  }
  for(const key of Object.keys(update))if(key.startsWith(`${path}.funds`)||key.startsWith(`${path}.ledger`)||key.startsWith(`${path}.-=`))throw new Error("Funds change only through their ledger entry.");
  return serialized(async()=>{
    const recorded=actor.system[root]?.ledger,wellFormed=plainObject(recorded);
    if(inScope&&wellFormed&&Object.hasOwn(recorded,txId))throw replayed(txId);
    // An explicit id always goes through planning, so it is validated,
    // recorded and idempotent even for a zero change.
    if(delta===0&&auto) {
      let balance=null;try{balance=actorFunds(actor);}catch(error){if(!(error instanceof FundsRefusal))throw error;}
      // A scoped zero change still records a marker so a replay is refused.
      if(!(inScope&&balance!==null)) {
        if(Object.keys(update).length)await actor.update(update);
        return {duplicate:false,txId:null,entry:null,before:balance,after:balance};
      }
    }
    const plan=planFundsTransaction(actor.system[root],{txId,delta,kind,label,at:at??Date.now()},insufficient);
    if(plan.duplicate)return plan;
    update[`${path}.ledger.${plan.txId}`]=plan.entry;
    await actor.update(update);
    const ledger=actor.system[root]?.ledger,written=plainObject(ledger)&&Object.hasOwn(ledger,plan.txId)?ledger[plan.txId]:undefined;
    if(written?.delta!==plan.entry.delta||written?.kind!==plan.entry.kind)throw new FundsRefusal(`Funds transaction ${plan.txId} was not confirmed; review the ledger before retrying.`,"funds-unconfirmed");
    return {...plan,after:actorFunds(actor)};
  });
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
