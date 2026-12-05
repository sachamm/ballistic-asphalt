// SPDX-License-Identifier: GPL-3.0-only
// Unregistered eligibility only. A trusted native hook caller supplies its userId;
// arbitrary callers cannot establish authentication by passing a valid ID here.
import {admitCampaignRequest,bindCampaignRequest} from "../data-models/campaign-request.mjs";
import {assertCommandStoreSelectionCurrent,advanceCommandStoreSelection} from "./campaign-command-selection.mjs";
import {digestCampaignRequest} from "./campaign-request-digest.mjs";
const admissions=new WeakMap();
export class CampaignRequestAdmissionRejection extends Error {
  constructor(code,message){super(message);this.code=code;}
}
const fail=(code,message)=>{throw new CampaignRequestAdmissionRejection(code,message);};
const stale=()=>fail("request-admission-stale","A used requester or selected-store dependency changed; review eligibility again.");
function captureSubject(selection,incoming,hookUserId){
  const request=admitCampaignRequest(incoming),game=globalThis.game;
  if(typeof hookUserId!=="string"||!/^[A-Za-z0-9]{16}$/.test(hookUserId))fail("request-admission-subject","A separate authenticated hook User ID is required.");
  const subject=game.users.get(hookUserId);
  if(!subject||subject.id!==hookUserId||subject.uuid!==`User.${hookUserId}`||subject.documentName!=="User"||game.users.get(hookUserId)!==subject||!(subject.parent===null||subject.parent===undefined)||!(subject.pack===null||subject.pack===undefined)||!Number.isInteger(subject.role)||subject.role<1||subject.role>4||typeof subject.isGM!=="boolean"||subject.isGM!==(subject.role>=3))fail("request-admission-subject","The hook subject must be a canonical supported current world User.");
  const root=selection.store.store,entry=root.entries.find(row=>row.actorUuid===request.actorUuid);
  if(request.worldId!==selection.worldId||request.namespaceId!==selection.namespaceId||request.storageUserUuid!==selection.storageUserUuid||!entry||entry.calendarId!==request.calendarId)fail("request-admission-scope","The request must identify the selected world, storage, namespace, Driver and calendar.");
  const actorId=request.actorUuid.slice(6),actor=game.actors.get(actorId);
  if(!actor||actor.id!==actorId||actor.uuid!==request.actorUuid||actor.documentName!=="Actor"||actor.type!=="driver"||game.actors.get(actorId)!==actor||!(actor.parent===null||actor.parent===undefined)||!(actor.pack===null||actor.pack===undefined))fail("request-admission-scope","The current request target must be a canonical root Driver.");
  const source=actor.ownership,ownership={};
  if(source===null||typeof source!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(source)))fail("request-admission-permission","Current Driver ownership requires strict native data.");
  const keys=Reflect.ownKeys(source);
  if(keys.some(key=>typeof key!=="string"||(key!=="default"&&!/^[A-Za-z0-9]{16}$/.test(key))))fail("request-admission-permission","Unsupported current ownership identity.");
  for(const key of keys.sort()){
    const d=Object.getOwnPropertyDescriptor(source,key);
    if(!d?.enumerable||!Object.hasOwn(d,"value")||!Number.isInteger(d.value)||Object.is(d.value,-0)||d.value< -1||d.value>3)fail("request-admission-permission","Current Driver ownership requires own enumerable supported levels.");
    ownership[key]=d.value;
  }
  // Root INHERIT is NONE, not fallback to default. Capture strictly even for GM:
  // post-write validation cannot assume the old selection's ownership is current.
  const level=Object.hasOwn(ownership,hookUserId)?ownership[hookUserId]:Object.hasOwn(ownership,"default")?ownership.default:0;
  if(!subject.isGM&&level!==3)fail("request-admission-permission","The current hook subject requires OWNER permission over this Driver.");
  return {binding:bindCampaignRequest(request,hookUserId),game,subject,role:subject.role,actor,ownershipSignature:JSON.stringify(ownership)};
}
function capture(selection,incoming,hookUserId){assertCommandStoreSelectionCurrent(selection);return captureSubject(selection,incoming,hookUserId);}
const same=(a,b)=>a.game===b.game&&a.subject===b.subject&&a.role===b.role&&a.actor===b.actor&&a.ownershipSignature===b.ownershipSignature;
function issue(selection,captured,digest){const admission=Object.freeze({binding:captured.binding,digest});admissions.set(admission,{selection,captured});return admission;}
export async function admitPausedCampaignRequest(selection,incoming,hookUserId){
  const previous=capture(selection,incoming,hookUserId),digest=await digestCampaignRequest(previous.binding);
  let next;try{next=capture(selection,previous.binding.request,hookUserId);}catch{stale();}
  if(!same(previous,next))stale();
  return issue(selection,previous,digest);
}
export function assertCampaignRequestAdmissionCurrent(admission,selection){
  const retained=admissions.get(admission);
  if(!retained||retained.selection!==selection)fail("request-admission-token","Only the original eligibility token and its exact original selection can be checked.");
  let next;try{next=capture(selection,admission.binding.request,admission.binding.requesterId);}catch{stale();}
  if(!same(retained.captured,next))stale();return admission;
}
// Expected-byte advancement only; it neither writes nor proves write causation.
export async function advanceCampaignRequestAdmission(admission,expectedText){
  const retained=admissions.get(admission);
  if(!retained)fail("request-admission-token","Only an original eligibility token can advance.");
  let before;try{before=captureSubject(retained.selection,admission.binding.request,admission.binding.requesterId);}catch{stale();}
  if(!same(retained.captured,before))stale();
  const selection=await advanceCommandStoreSelection(retained.selection,expectedText);
  let after;try{after=capture(selection,admission.binding.request,admission.binding.requesterId);}catch{stale();}
  if(!same(retained.captured,after))stale();
  // Keep the original binding reference/bytes and its already verified digest.
  return Object.freeze({admission:issue(selection,{...after,binding:admission.binding},admission.digest),selection});
}
