// SPDX-License-Identifier: GPL-3.0-only
// Unregistered verified data transitions. No authentication or native writes.
import {admitCommandStoreData,decodeCommandStoreData,storeContext,CommandStoreRejection} from "../data-models/campaign-command-store.mjs";
import {admitCampaignRequestBinding,matchRetainedCampaignRequest} from "../data-models/campaign-request.mjs";
import {createUserStore,prepareUserStoreMechanic,commitUserStoreMechanic} from "../data-models/campaign-user-store.mjs";
import {digestCampaignRequest} from "./campaign-request-digest.mjs";
const fail=(code,message)=>{throw new CommandStoreRejection(code,message);};
async function verify(data){
  await Promise.all(data.requests.map(async row=>{if(await digestCampaignRequest(row.binding)!==row.digest)fail("command-store-digest","A saved digest differs from the complete admitted request bytes.");}));return data;
}
export async function admitCommandStore(input,context){return verify(admitCommandStoreData(input,context));}
export async function createCommandStore(context,entries){return admitCommandStore({version:2,kind:"public-campaign-command-store-candidate",store:createUserStore(context,entries),requests:[]},context);}
export async function encodeCommandStore(input,context){return JSON.stringify(await admitCommandStore(input,context));}
export async function decodeCommandStore(text,context){return verify(decodeCommandStoreData(text,context));}
function operation(binding,revision){const r=binding.request;return {actorUuid:r.actorUuid,intent:{id:r.id,requesterId:binding.requesterId,...r.payload},expectedStoreRevision:revision};}
function result(transition,store,retained){return Object.freeze({disposition:transition.disposition,store,plan:transition.plan,binding:retained.binding,digest:retained.digest});}
function known(data,binding){
  const row=data.requests.find(row=>row.binding.request.id===binding.request.id);if(row)matchRetainedCampaignRequest(row.binding,binding);return row;
}
function newBinding(data,binding){
  const r=binding.request,s=data.store;
  if(r.worldId!==s.worldId||r.namespaceId!==s.namespaceId||r.storageUserUuid!==s.storageUserUuid)fail("command-store-binding","The new request differs from the explicit store scope.");
  const entry=s.entries.find(e=>e.actorUuid===r.actorUuid);if(entry&&entry.calendarId!==r.calendarId)fail("command-store-binding","The new request differs from the declared Actor calendar.");
}
export async function prepareCommandStoreMechanic(input,declaredBinding,context){
  // Capture every caller-controlled value before hashing can yield.
  const binding=admitCampaignRequestBinding(declaredBinding),data=await admitCommandStore(input,context),ctx=storeContext(data.store),retained=known(data,binding);
  if(retained){const transition=prepareUserStoreMechanic(data.store,operation(binding,binding.request.expectedStoreRevision),ctx);return result(transition,data,retained);}
  newBinding(data,binding);
  const transition=prepareUserStoreMechanic(data.store,operation(binding,binding.request.expectedStoreRevision),ctx),row=Object.freeze({binding,digest:await digestCampaignRequest(binding)}),store=admitCommandStoreData({...data,store:transition.store,requests:[...data.requests,row]},ctx);
  return result(transition,store,row);
}
export async function commitCommandStoreMechanic(input,declaredBinding,expectedCurrentStoreRevision,context){
  const binding=admitCampaignRequestBinding(declaredBinding);
  if(!Number.isSafeInteger(expectedCurrentStoreRevision)||Object.is(expectedCurrentStoreRevision,-0)||expectedCurrentStoreRevision<0)fail("command-store-guard","An explicit safe current commit guard is required.");
  const guard=expectedCurrentStoreRevision,data=await admitCommandStore(input,context),ctx=storeContext(data.store),retained=known(data,binding);
  if(!retained)fail("command-store-request","Commit requires the original retained request.");
  const isPending=data.store.entries.some(e=>e.settlement.pending?.intent.id===binding.request.id);
  if(isPending&&guard!==data.store.revision)fail("command-store-guard","Pending commit requires the current internal store revision.");
  const transition=commitUserStoreMechanic(data.store,operation(binding,guard),ctx),store=transition.store===data.store?data:admitCommandStoreData({...data,store:transition.store},ctx);
  return result(transition,store,retained);
}
