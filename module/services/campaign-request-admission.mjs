// SPDX-License-Identifier: GPL-3.0-only
// Unregistered eligibility only. A trusted native hook caller supplies its userId;
// arbitrary callers cannot establish authentication by passing a valid ID here.
import {admitCampaignRequest,bindCampaignRequest} from "../data-models/campaign-request.mjs";
import {assertCommandStoreSelectionCurrent} from "./campaign-command-selection.mjs";
import {digestCampaignRequest} from "./campaign-request-digest.mjs";
const admissions=new WeakMap();
export class CampaignRequestAdmissionRejection extends Error {
  constructor(code,message){super(message);this.code=code;}
}
const fail=(code,message)=>{throw new CampaignRequestAdmissionRejection(code,message);};
const stale=()=>fail("request-admission-stale","A used requester or selected-store dependency changed; review eligibility again.");
function capture(selection,incoming,hookUserId){
  assertCommandStoreSelectionCurrent(selection);
  const request=admitCampaignRequest(incoming),game=globalThis.game;
  if(typeof hookUserId!=="string"||!/^[A-Za-z0-9]{16}$/.test(hookUserId))fail("request-admission-subject","A separate authenticated hook User ID is required.");
  const subject=game.users.get(hookUserId);
  if(!subject||subject.id!==hookUserId||subject.uuid!==`User.${hookUserId}`||subject.documentName!=="User"||game.users.get(hookUserId)!==subject||!(subject.parent===null||subject.parent===undefined)||!(subject.pack===null||subject.pack===undefined)||!Number.isInteger(subject.role)||subject.role<1||subject.role>4||typeof subject.isGM!=="boolean"||subject.isGM!==(subject.role>=3))fail("request-admission-subject","The hook subject must be a canonical supported current world User.");
  const root=selection.store.store,entry=root.entries.find(row=>row.actorUuid===request.actorUuid);
  if(request.worldId!==selection.worldId||request.namespaceId!==selection.namespaceId||request.storageUserUuid!==selection.storageUserUuid||!entry||entry.calendarId!==request.calendarId)fail("request-admission-scope","The request must identify the selected world, storage, namespace, Driver and calendar.");
  const actor=game.actors.get(request.actorUuid.slice(6)),ownership=actor.ownership;
  // Selection validates this entire own-data ownership record. Root INHERIT is
  // NONE, not a second lookup of default (Foundry v14 Document.getUserLevel).
  const level=Object.hasOwn(ownership,hookUserId)?ownership[hookUserId]:Object.hasOwn(ownership,"default")?ownership.default:0;
  if(!subject.isGM&&level!==3)fail("request-admission-permission","The current hook subject requires OWNER permission over this Driver.");
  return {binding:bindCampaignRequest(request,hookUserId),game,subject,role:subject.role};
}
const same=(a,b)=>a.game===b.game&&a.subject===b.subject&&a.role===b.role;
export async function admitPausedCampaignRequest(selection,incoming,hookUserId){
  const previous=capture(selection,incoming,hookUserId),digest=await digestCampaignRequest(previous.binding);
  let next;try{next=capture(selection,previous.binding.request,hookUserId);}catch{stale();}
  if(!same(previous,next))stale();
  const admission=Object.freeze({binding:previous.binding,digest});
  admissions.set(admission,{selection,captured:previous});return admission;
}
export function assertCampaignRequestAdmissionCurrent(admission,selection){
  const retained=admissions.get(admission);
  if(!retained||retained.selection!==selection)fail("request-admission-token","Only the original eligibility token and its exact original selection can be checked.");
  let next;try{next=capture(selection,admission.binding.request,admission.binding.requesterId);}catch{stale();}
  if(!same(retained.captured,next))stale();return admission;
}
