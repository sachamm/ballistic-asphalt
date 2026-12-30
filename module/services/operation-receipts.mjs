// SPDX-License-Identifier: GPL-3.0-only
// Durable pre-write receipts for changes that take more than one database write (UI/UX Workbench spec §4.3, #965).
// A receipt is kept on the target Actor, keyed by {targetActorUuid, operationId}, and saved before the first change. It
// lists every step as data (which Items are created, which fields go from what to what), so a later page can tell from the
// live records alone whether each step was applied. Nothing is repeated automatically: an interrupted change is closed by
// itself only when the records show all of it or none of it; anything between waits for an explicit reconciliation.
//
// Everything here runs on the active GM's client, inside the one GM queue (services/gameplay.mjs serialGM).
import {confirmedWrite} from "./evening-out.mjs";
import {failureText} from "./gm-notice.mjs";
import {resizeVehicleCounters,vehicleCountersMatch} from "./counters.mjs";

const ID="ballistic-asphalt",PATH=`flags.${ID}.operations`;
export const RECEIPT_VERSION=1;
// Finished receipts kept per record, so a lost answer or a repeated request still finds its result.
export const RECEIPTS_KEPT=24;
export const RECEIPT_STATUSES=Object.freeze(["applying","partial","complete","refused"]);
export const VERSION_CHANGED="The record changed since this request was prepared. Review it, then try again.";
export const OPERATION_ID_REUSED="This request's id was already used for a different change. Send it again as a new request.";
export const operationBlocks=(name,label)=>`${name}: an earlier change (${label}) was only partly saved. Use Finish or accept that change before anything else is changed, deployed or started.`;

const replace=value=>new foundry.data.operators.ForcedReplacement(value);
const plain=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
const canonical=value=>Array.isArray(value)?value.map(canonical):plain(value)
  ?Object.fromEntries(Object.keys(value).filter(key=>value[key]!==undefined).sort().map(key=>[key,canonical(value[key])])):value??null;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));

// Two 32-bit hashes side by side: a change detector, not a security measure.
function digest(text,prefix) {
  let h1=0x811c9dc5,h2=0x9e3779b9;
  for(let i=0;i<text.length;i++) {
    const code=text.charCodeAt(i);
    h1=Math.imul(h1^code,0x01000193)>>>0;h2=Math.imul(h2^((code+i)&0xffff),0x85ebca6b)>>>0;
  }
  return `${prefix}:${h1.toString(16).padStart(8,"0")}${h2.toString(16).padStart(8,"0")}`;
}
const itemSource=item=>{
  const data=item.toObject?.()??item;
  return {_id:item.id??data._id,type:data.type,name:data.name,system:data.system,flags:data.flags?.[ID]??{}};
};
// A record's version: its own source and every embedded Item, read the same on every client. Flags are left out (this
// store lives there), as are fields with no part in play (folder, sorting, permissions, timestamps).
export function actorVersion(actor) {
  const data=actor.toObject?.()??actor;
  const items=[...(actor.items?.contents??actor.items??[])].map(itemSource).sort((a,b)=>a._id<b._id?-1:a._id>b._id?1:0);
  return digest(JSON.stringify(canonical({type:data.type,name:data.name,system:data.system,items})),"av1");
}
export const proposalDigest=proposal=>digest(JSON.stringify(canonical(proposal)),"op1");

export const validOperationId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{8,64}$/.test(id);
function requireOperationId(id) {
  if(!validOperationId(id))throw new Error("This request needs its own operation id.");
  return id;
}

// A receipt copied with a duplicated or imported record names another target, and is ignored.
export function receiptsOf(actor) {
  const stored=actor?.flags?.[ID]?.operations;
  return plain(stored)?Object.values(stored).filter(receipt=>plain(receipt)&&receipt.targetActorUuid===actor.uuid&&validOperationId(receipt.operationId)&&RECEIPT_STATUSES.includes(receipt.status)):[];
}
export const receiptOf=(actor,operationId)=>receiptsOf(actor).find(receipt=>receipt.operationId===operationId)??null;
const open=receipt=>["applying","partial"].includes(receipt.status);

// --- Steps -------------------------------------------------------------------------------------------------------------
// {id, label, kind:"create", items:[{_id, name, type, system, ...}]}
// {id, label, kind:"update", fields:[{path, before, after}], items:[{_id, fields:[{path, before, after}]}]}
// {id, label, kind:"counters", body} follows the body update and derives geometry from each current grid.
const read=(document,path)=>path.split(".").reduce((value,key)=>value?.[key],document);
const holds=(document,fields,side)=>Boolean(document)&&(fields??[]).every(field=>same(read(document,field.path)??"",field[side]??""));
const updated=(step,actor,side)=>holds(actor,step.fields,side)&&(step.items??[]).every(row=>holds(actor.items.get(row._id),row.fields,side));
const created=(step,actor)=>step.items.filter(item=>actor.items.get(item._id));
export const stepApplied=(step,actor)=>step.kind==="counters"?vehicleCountersMatch(actor,step.body):
  step.kind==="create"?created(step,actor).length===step.items.length:updated(step,actor,"after");
export const stepUntouched=(step,actor)=>step.kind==="counters"?actor.system.design.body!==step.body:
  step.kind==="create"?created(step,actor).length===0:updated(step,actor,"before");
function runStep(step,actor) {
  if(step.kind==="counters"){
    if(actor.system.design.body!==step.body)throw new Error(VERSION_CHANGED);
    return resizeVehicleCounters(actor);
  }
  if(step.kind==="create")return actor.createEmbeddedDocuments("Item",structuredClone(step.items.filter(item=>!actor.items.get(item._id))),{keepId:true});
  const values=fields=>Object.fromEntries(fields.map(field=>[field.path,field.replace?replace(structuredClone(field.after)):structuredClone(field.after)]));
  return actor.update({...values(step.fields??[]),...(step.items?.length?{items:step.items.map(row=>({_id:row._id,...values(row.fields)}))}:{})});
}

// What the records say about an unfinished receipt: "applied" (all of it), "untouched" (none of it) or "between".
export function receiptProgress(receipt,actor) {
  const steps=receipt.steps??[];
  if(steps.length&&steps.every(step=>stepApplied(step,actor)))return "applied";
  return steps.length&&steps.every(step=>stepUntouched(step,actor))?"untouched":"between";
}
// The first receipt that stops further changes: unfinished, and neither wholly saved nor wholly unsaved. Reads only.
export const blockingReceipt=actor=>receiptsOf(actor).find(receipt=>open(receipt)&&receiptProgress(receipt,actor)==="between")??null;
export function assertNoOpenOperation(actor) {
  const receipt=blockingReceipt(actor);
  if(receipt)throw new Error(operationBlocks(actor.name,receipt.label));
}

// Called before anything else changes the record. A receipt whose change was wholly saved or not begun is closed first: a
// later change would otherwise make it look half saved. Throws when one is half saved, or cannot be closed.
export async function clearForChange(actor) {
  assertNoOpenOperation(actor);
  if(!receiptsOf(actor).some(open))return;
  await settleReceipts(actor);
  const left=receiptsOf(actor).find(open);
  if(left)throw new Error(`${actor.name}: the record of an earlier change (${left.label}) could not be closed, so nothing else was changed. Try again.`);
}

// --- Saving ------------------------------------------------------------------------------------------------------------
async function save(actor,receipt) {
  const stored=()=>same(receiptOf(actor,receipt.operationId),receipt);
  return confirmedWrite(()=>actor.update({[`${PATH}.${receipt.operationId}`]:replace(receipt)}),stored);
}
// A finished receipt keeps its identity and result; the step data is no longer needed.
function closed(receipt,status,result) {
  const {steps,recovery,...rest}=receipt;
  return {...rest,status,steps:steps.map(({id,label})=>({id,label})),result:JSON.parse(JSON.stringify(result))};
}
async function prune(actor) {
  const finished=receiptsOf(actor).filter(receipt=>!open(receipt)).sort((a,b)=>(a.at??0)-(b.at??0));
  const spare=finished.slice(0,Math.max(0,finished.length-RECEIPTS_KEPT));
  if(!spare.length)return;
  const Deletion=foundry.data.operators.ForcedDeletion;
  try{await actor.update(Object.fromEntries(spare.map(receipt=>[`${PATH}.${receipt.operationId}`,new Deletion()])));}
  catch(error){console.warn("ballistic-asphalt | old operation receipts were not removed",error);}
}
// Saves a receipt's end. The change itself is already decided, so a refused save is only logged: the receipt stays open,
// and the records then show all or none of it, which settles it the next time it is read.
async function finish(actor,receipt,status,result) {
  const saved=await save(actor,closed(receipt,status,result));
  if(!saved.saved)console.warn("ballistic-asphalt | operation receipt could not be closed",receipt.operationId,saved.error);
  else await prune(actor);
  return {...result,status:status==="refused"?"failed":status,operationId:receipt.operationId};
}
const done=(actor,text,extra={})=>({text,resultingActorVersion:actorVersion(actor),...extra});

// Closes unfinished receipts whose outcome the records already show. Applies nothing.
export async function settleReceipts(actor) {
  for(const receipt of receiptsOf(actor).filter(open)) {
    const progress=receiptProgress(receipt,actor);
    if(progress==="applied")await finish(actor,receipt,"complete",done(actor,receipt.text));
    else if(progress==="untouched")await finish(actor,receipt,"refused",done(actor,`${receipt.label}: nothing was saved.`));
  }
}

// The public card of a change, kept with its receipt so a repeated request names it instead of posting another.
export async function recordReceiptMessage(actor,operationId,messageId,cardStatus) {
  const receipt=messageId?receiptOf(actor,operationId):null;
  if(!receipt)return;
  const saved=await save(actor,{...receipt,messageId,...(cardStatus?{cardStatus}:{})});
  if(!saved.saved)console.warn("ballistic-asphalt | a receipt's card was not recorded",operationId,saved.error);
}
const cardOf=receipt=>receipt.messageId?{messageId:receipt.messageId}:{};

function partialResult(actor,receipt,reason) {
  const missing=receipt.steps.filter(step=>!stepApplied(step,actor)).map(step=>step.label);
  return {status:"partial",operationId:receipt.operationId,label:receipt.label,remaining:missing,...cardOf(receipt),
    text:`${actor.name}: ${receipt.label} was only partly saved${reason?` (${reason})`:""}. Not saved: ${missing.join("; ")}. Recovery required: finish the change, or the GM accepts the record as it is.`,
    resultingActorVersion:actorVersion(actor)};
}
// The stored answer to a request already received, or null when it is new. An unfinished one is reported, never repeated.
async function earlierAnswer(actor,{operationId,proposal}) {
  let receipt=receiptOf(actor,operationId);
  if(!receipt)return null;
  if(receipt.proposal!==proposalDigest(proposal))throw new Error(OPERATION_ID_REUSED);
  if(open(receipt)){await settleReceipts(actor);receipt=receiptOf(actor,operationId)??receipt;}
  return {...(open(receipt)?partialResult(actor,receipt):{...receipt.result,status:receipt.status==="refused"?"failed":"complete",operationId}),...cardOf(receipt),repeated:true};
}

/**
 * Runs a change of several writes under a receipt.
 * operation: {operationId, action, label, text, requester, proposal, baseActorVersion, prepare}. `prepare()` checks the
 * rules and returns the steps; it runs only for a new request, after the version check.
 * Returns {status:"complete"|"partial"|"failed", text, resultingActorVersion, failure?, repeated?}. "failed" means nothing
 * was saved. Refusals made before anything is written throw.
 */
export async function runOperation(actor,operation) {
  const {operationId,action,requester,proposal,baseActorVersion}=operation;
  requireOperationId(operationId);
  const earlier=await earlierAnswer(actor,operation);
  if(earlier)return earlier;
  await clearForChange(actor);
  if(baseActorVersion!==undefined&&baseActorVersion!==actorVersion(actor))throw new Error(VERSION_CHANGED);
  const {steps,label,text,recovery,card}=await operation.prepare();
  const base=actorVersion(actor);
  if(recovery&&base!==baseActorVersion)throw new Error(VERSION_CHANGED);
  const receipt=JSON.parse(JSON.stringify({version:RECEIPT_VERSION,operationId,targetActorUuid:actor.uuid,action,label,text,
    requester:requester?.id??"",proposal:proposalDigest(proposal),baseActorVersion:base,at:Date.now(),status:"applying",steps,recovery,card}));
  const opened=await save(actor,receipt);
  if(!opened.saved)throw Object.assign(new Error(`${actor.name}: the record of this change could not be saved (${opened.error?failureText(opened.error):"the update was refused"}); nothing changed.`),{publicMessage:`${actor.name}: the record of this change could not be saved; nothing changed.`});
  if(recovery&&actorVersion(actor)!==base)return finish(actor,receipt,"refused",done(actor,VERSION_CHANGED));
  const stopped=await applySteps(actor,receipt);
  if(!stopped)return finish(actor,receipt,"complete",done(actor,text));
  const failure=stopped.failure,publicReason="the GM has the reason";
  // Nothing saved: the request is over and may be sent again as a new one.
  if(receiptProgress(receipt,actor)==="untouched")
    return {...await finish(actor,receipt,"refused",done(actor,`${actor.name}: ${stopped.step.label} could not be saved (${failure?publicReason:"the update was refused"}); nothing changed.`)),failure,failedStep:stopped.step.id};
  await save(actor,{...receipt,status:"partial"});
  return {...partialResult(actor,receipt,failure?publicReason:"an update was refused"),failure,failedStep:stopped.step.id};
}
async function applySteps(actor,receipt) {
  for(const step of receipt.steps) {
    if(stepApplied(step,actor))continue;
    // Someone else changed what this step was about to change: stop instead of writing over it.
    if(step.kind==="update"&&!stepUntouched(step,actor))return {step,failure:new Error(VERSION_CHANGED)};
    const result=await confirmedWrite(()=>runStep(step,actor),()=>stepApplied(step,actor));
    if(!result.saved)return {step,failure:result.error};
    if(result.error)console.warn("ballistic-asphalt | a step was saved with an error",result.error);
  }
  return null;
}
// Ends an operation its caller has undone.
export async function closeUndone(actor,operationId,text) {
  const receipt=receiptOf(actor,operationId);
  if(receipt&&open(receipt)&&receiptProgress(receipt,actor)==="untouched")await finish(actor,receipt,"refused",done(actor,text));
}

/**
 * Reconciles one earlier request. mode "check" reports it, "finish" applies only what is still missing (the caller's
 * `revalidate(receipt)` checks the rules again first), "accept" (GM) closes it with the record as it stands.
 */
export async function reconcileOperation(actor,{operationId,mode="check"},user,{revalidate=()=>{}}={}) {
  requireOperationId(operationId);
  if(!["check","finish","accept"].includes(mode))throw new Error("Choose whether to check, finish or accept the earlier change.");
  await settleReceipts(actor);
  const receipt=receiptOf(actor,operationId);
  if(!receipt)return {status:"complete",outcome:"not-found",operationId,...done(actor,`${actor.name}: this record holds no such request, so it changed nothing.`)};
  if(!open(receipt))return {...receipt.result,status:"complete",outcome:receipt.status,operationId,...cardOf(receipt)};
  if(mode==="check")return {...partialResult(actor,receipt),outcome:"recovery-required"};
  if(mode==="accept") {
    if(!user?.isGM)throw new Error("Only the GM accepts a partly saved change as it is.");
    return {...await finish(actor,receipt,"complete",done(actor,`${actor.name}: ${receipt.label} closed by the GM with the record as it is.`)),outcome:"accepted"};
  }
  for(const step of receipt.steps)if(!stepApplied(step,actor)&&!stepUntouched(step,actor)&&step.kind==="update")throw new Error(`${actor.name}: ${step.label} can no longer be finished, because the record has changed since. The GM accepts it as it is.`);
  await revalidate(receipt);
  const stopped=await applySteps(actor,receipt);
  if(stopped)return {...partialResult(actor,receipt,stopped.failure?"the GM has the reason":"an update was refused"),outcome:"recovery-required",failure:stopped.failure,failedStep:stopped.step.id};
  return {...await finish(actor,receipt,"complete",done(actor,receipt.text)),outcome:"complete"};
}
