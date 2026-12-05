// SPDX-License-Identifier: GPL-3.0-only
// Pure public/paused GM User storage candidate; no native writer or authority.
import {admitSettlementRecord,admitSettlementIntent,prepareMechanicSettlement,commitMechanicSettlement,viewSettlementRecord} from "./campaign-settlement.mjs";
export const USER_STORE_LIMITS=Object.freeze({version:1,maxEntries:16,maxTextLength:262144});
export class UserStoreRejection extends Error {
  constructor(code,message,field=null){super(message);this.code=code;this.field=field;}
}
const fail=(code,message,field=null)=>{throw new UserStoreRejection(code,message,field);};
function fields(value,names,field=null) {
  if(value===null||typeof value!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail("user-store-data","An ordinary campaign store data record is required.",field);
  const keys=Reflect.ownKeys(value);
  if(keys.length!==names.length||keys.some(k=>typeof k!=="string"||!names.includes(k)))fail("user-store-data","Unsupported campaign store fields.",field);
  const out={};for(const k of keys){const d=Object.getOwnPropertyDescriptor(value,k);if(!d?.enumerable||!Object.hasOwn(d,"value"))fail("user-store-data","Store fields require enumerable data.",field);out[k]=d.value;}return out;
}
function integer(value,field){if(!Number.isSafeInteger(value)||Object.is(value,-0)||value<0)fail("user-store-number","A safe nonnegative whole revision is required.",field);}
function token(value,field){if(typeof value!=="string"||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value))fail("user-store-identity","A bounded declared identifier is required.",field);return value;}
function actorId(value){if(typeof value!=="string"||!/^Actor\.[A-Za-z0-9]{16}$/.test(value))fail("user-store-identity","An explicit world Actor UUID is required.","actorUuid");}
function contextCopy(value) {
  const d=fields(value,["worldId","namespaceId","storageUserUuid"],"context");token(d.worldId,"context.worldId");token(d.namespaceId,"context.namespaceId");
  if(typeof d.storageUserUuid!=="string"||!/^User\.[A-Za-z0-9]{16}$/.test(d.storageUserUuid))fail("user-store-identity","An explicit storage User UUID is required.","context.storageUserUuid");
  return Object.freeze({worldId:d.worldId,namespaceId:d.namespaceId,storageUserUuid:d.storageUserUuid});
}
const entryContext=(store,entry)=>({binding:{worldId:store.worldId,namespaceId:store.namespaceId,actorUuid:entry.actorUuid},calendarId:entry.calendarId});
function textBound(store) {if(JSON.stringify(store).length>USER_STORE_LIMITS.maxTextLength)fail("user-store-text","Retain the store at its text bound; no history is truncated.");}
function replaceEntry(store,index,settlement) {
  return Object.freeze({...store,revision:store.revision+1,entries:Object.freeze(store.entries.map((entry,i)=>i===index?Object.freeze({...entry,settlement}):entry))});
}
// Only called with a fully validated pending entry and one safe root increment.
// This invokes the existing nested transition, never public User-store admission.
function committedStore(store,index) {
  const entry=store.entries[index],result=commitMechanicSettlement(entry.settlement,entry.settlement.pending.intent,entryContext(store,entry));
  return replaceEntry(store,index,result.record);
}
function inspect(input,expectedContext) {
  const context=contextCopy(expectedContext),d=fields(input,["version","kind","worldId","namespaceId","storageUserUuid","informationMode","status","revision","entries"]);
  if(d.version!==1||d.kind!=="public-campaign-user-store-candidate")fail("user-store-version","Unsupported store semantics; preserve raw data for review.");
  const actual=contextCopy({worldId:d.worldId,namespaceId:d.namespaceId,storageUserUuid:d.storageUserUuid});
  for(const key of ["worldId","namespaceId","storageUserUuid"])if(actual[key]!==context[key])fail("user-store-binding","The store differs from the expected declared context.",key);
  if(d.informationMode!=="public")fail("user-store-mode","This store candidate admits public information only.","informationMode");
  if(d.status!=="paused")fail("user-store-paused","This candidate has no live admission or recovery protocol.","status");integer(d.revision,"revision");
  const rows=d.entries;
  if(!Array.isArray(rows)||Object.getPrototypeOf(rows)!==Array.prototype||Reflect.ownKeys(rows).length!==rows.length+1)fail("user-store-data","Store entries require a dense native data array.","entries");
  if(rows.length>USER_STORE_LIMITS.maxEntries)fail("user-store-capacity","Preserve entries at the store capacity; no pruning is available.","entries");
  const entries=[],actors=new Set();
  for(let i=0;i<rows.length;i++){
    const descriptor=Object.getOwnPropertyDescriptor(rows,String(i));if(!descriptor?.enumerable||!Object.hasOwn(descriptor,"value"))fail("user-store-data","Entry rows require enumerable data.","entries");
    const row=fields(descriptor.value,["actorUuid","calendarId","settlement"],"entry");actorId(row.actorUuid);token(row.calendarId,"entry.calendarId");
    if(actors.has(row.actorUuid))fail("user-store-entry","Actor identities must be unique within the store.","entry.actorUuid");actors.add(row.actorUuid);
    entries.push(Object.freeze({actorUuid:row.actorUuid,calendarId:row.calendarId,settlement:admitSettlementRecord(row.settlement,entryContext(context,row))}));
  }
  entries.sort((a,b)=>a.actorUuid<b.actorUuid?-1:a.actorUuid>b.actorUuid?1:0);
  const ids=new Map();let pendingIndex=null;
  for(let i=0;i<entries.length;i++){
    const entry=entries[i];
    for(const [phase,records]of [["settled",entry.settlement.receipts],["pending",entry.settlement.pending?[entry.settlement.pending]:[]]])for(const record of records){
      if(ids.has(record.intent.id))fail("user-store-id-reuse","Action identity is already retained elsewhere in this store.","intent.id");
      ids.set(record.intent.id,{index:i,phase,record});
      if(phase==="pending"){if(pendingIndex!==null)fail("user-store-pending","The store can retain only one pending action.","pending");pendingIndex=i;}
    }
  }
  const store=Object.freeze({version:1,kind:"public-campaign-user-store-candidate",...context,informationMode:"public",status:"paused",revision:d.revision,entries:Object.freeze(entries)});textBound(store);
  if(pendingIndex!==null){if(store.revision===Number.MAX_SAFE_INTEGER)fail("user-store-revision-limit","Pending work requires one safe root increment.","revision");textBound(committedStore(store,pendingIndex));}
  return {store,ids,pendingIndex,context};
}
export function admitUserStore(input,context){return inspect(input,context).store;}
export function createUserStore(context,entries){return admitUserStore({version:1,kind:"public-campaign-user-store-candidate",...contextCopy(context),informationMode:"public",status:"paused",revision:0,entries},context);}
export function viewUserStore(input,context) {
  const store=admitUserStore(input,context);
  return Object.freeze({revision:store.revision,entries:Object.freeze(store.entries.map(entry=>Object.freeze({actorUuid:entry.actorUuid,calendarId:entry.calendarId,...viewSettlementRecord(entry.settlement,entryContext(store,entry))})))});
}
function operationCopy(value) {
  const d=fields(value,["actorUuid","intent","expectedStoreRevision"],"operation");actorId(d.actorUuid);integer(d.expectedStoreRevision,"operation.expectedStoreRevision");
  return {actorUuid:d.actorUuid,intent:admitSettlementIntent(d.intent),expectedStoreRevision:d.expectedStoreRevision};
}
function knownEntry(admitted,operation) {
  const known=admitted.ids.get(operation.intent.id),index=admitted.store.entries.findIndex(entry=>entry.actorUuid===operation.actorUuid);
  if(known&&admitted.store.entries[known.index].actorUuid!==operation.actorUuid)fail("user-store-id-reuse","That action identity belongs to a different Actor.","operation.actorUuid");
  if(index<0)fail("user-store-entry","The Actor is not present in this explicitly declared store.","operation.actorUuid");
  return {known,index,entry:admitted.store.entries[index]};
}
function revisionMatch(store,operation){if(store.revision!==operation.expectedStoreRevision)fail("user-store-revision","A new state change requires the current diagnostic store revision.","operation.expectedStoreRevision");}
export function prepareUserStoreMechanic(input,declaredOperation,context) {
  const admitted=inspect(input,context),operation=operationCopy(declaredOperation),{known,index,entry}=knownEntry(admitted,operation);
  if(known){const result=prepareMechanicSettlement(entry.settlement,operation.intent,entryContext(admitted.store,entry));return Object.freeze({disposition:result.disposition,store:admitted.store,plan:result.plan});}
  if(admitted.pendingIndex!==null)fail("user-store-pending","Resolve the retained pending action before preparing another.","pending");revisionMatch(admitted.store,operation);
  if(admitted.store.revision>Number.MAX_SAFE_INTEGER-2)fail("user-store-revision-limit","Preparation needs safe root increments for intent and receipt.","revision");
  const result=prepareMechanicSettlement(entry.settlement,operation.intent,entryContext(admitted.store,entry)),store=admitUserStore(replaceEntry(admitted.store,index,result.record),admitted.context);
  return Object.freeze({disposition:result.disposition,store,plan:result.plan});
}
export function commitUserStoreMechanic(input,declaredOperation,context) {
  const admitted=inspect(input,context),operation=operationCopy(declaredOperation),{known,index,entry}=knownEntry(admitted,operation);
  if(known?.phase==="settled"){const result=commitMechanicSettlement(entry.settlement,operation.intent,entryContext(admitted.store,entry));return Object.freeze({disposition:result.disposition,store:admitted.store,plan:result.plan});}
  revisionMatch(admitted.store,operation);
  const result=commitMechanicSettlement(entry.settlement,operation.intent,entryContext(admitted.store,entry));
  if(!known||known.phase!=="pending")fail("user-store-pending","Commit requires this Actor's retained pending action.","pending");
  const store=replaceEntry(admitted.store,index,result.record);textBound(store);
  return Object.freeze({disposition:"settled",store,plan:result.plan});
}
export function encodeUserStore(input,context){return JSON.stringify(admitUserStore(input,context));}
export function decodeUserStore(text,context) {
  if(typeof text!=="string"||text.length>USER_STORE_LIMITS.maxTextLength)fail("user-store-text","A bounded canonical store text is required.");
  let parsed;try{parsed=JSON.parse(text);}catch{fail("user-store-text","Malformed store text; preserve it for review.");}
  const store=admitUserStore(parsed,context);
  if(JSON.stringify(store)!==text)fail("user-store-canonical","Noncanonical store text, including possible duplicate keys; preserve it for review.");return store;
}
