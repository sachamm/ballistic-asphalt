// SPDX-License-Identifier: GPL-3.0-only
// Structural declared data only. Saved hashes are not verified by this module.
import {admitUserStore,commitUserStoreMechanic} from "./campaign-user-store.mjs";
import {admitCampaignRequestBinding} from "./campaign-request.mjs";
export const COMMAND_STORE_LIMITS=Object.freeze({version:2,maxRequests:64,maxTextLength:262144});
export class CommandStoreRejection extends Error {
  constructor(code,message,field=null){super(message);this.code=code;this.field=field;}
}
const fail=(code,message,field=null)=>{throw new CommandStoreRejection(code,message,field);};
function fields(value,names,field){
  if(value===null||typeof value!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail("command-store-data","An ordinary command-store record is required.",field);
  const keys=Reflect.ownKeys(value),out={};
  if(keys.length!==names.length||keys.some(k=>typeof k!=="string"||!names.includes(k)))fail("command-store-data","Unsupported or missing command-store fields.",field);
  for(const name of names){const d=Object.getOwnPropertyDescriptor(value,name);if(!d?.enumerable||!Object.hasOwn(d,"value"))fail("command-store-data","Command-store fields require own enumerable data.",field);out[name]=d.value;}return out;
}
function requestsCopy(value){
  if(!Array.isArray(value)||Object.getPrototypeOf(value)!==Array.prototype||Reflect.ownKeys(value).length!==value.length+1)fail("command-store-data","Requests require a dense native data array.","requests");
  if(value.length>COMMAND_STORE_LIMITS.maxRequests)fail("command-store-capacity","Preserve request identities at capacity; no pruning is available.","requests");
  const out=[];for(let i=0;i<value.length;i++){
    const d=Object.getOwnPropertyDescriptor(value,String(i));if(!d?.enumerable||!Object.hasOwn(d,"value"))fail("command-store-data","Request rows require own enumerable data.","requests");
    const row=fields(d.value,["binding","digest"],"request"),binding=admitCampaignRequestBinding(row.binding);
    if(typeof row.digest!=="string"||!/^sha256-v1:[a-f0-9]{64}$/.test(row.digest))fail("command-store-digest","A complete declared SHA-256 value is required.","digest");out.push(Object.freeze({binding,digest:row.digest}));
  }return Object.freeze(out);
}
function textBound(value){if(JSON.stringify(value).length>COMMAND_STORE_LIMITS.maxTextLength)fail("command-store-text","The complete command store exceeds its bound; preserve history without truncation.");}
export function admitCommandStoreData(input,context){
  const d=fields(input,["version","kind","store","requests"],"commandStore");
  if(d.version!==2||d.kind!=="public-campaign-command-store-candidate")fail("command-store-version","Unsupported command-store semantics; retain the raw record.");
  const requests=requestsCopy(d.requests),store=admitUserStore(d.store,context),intents=new Map(),orders=[];let pending=null,receipts=0;
  for(const entry of store.entries){
    const order=[];for(const row of entry.settlement.receipts){intents.set(row.intent.id,{entry,intent:row.intent});order.push(row.intent.id);receipts++;}
    if(entry.settlement.pending){const intent=entry.settlement.pending.intent;intents.set(intent.id,{entry,intent});order.push(intent.id);pending=intent.id;}
    orders.push(order);
  }
  if(requests.length!==intents.size||store.revision!==receipts*2+(pending===null?0:1))fail("command-store-history","Complete identity metadata and the declared revision sequence are required.");
  const indexes=new Map();
  for(let i=0;i<requests.length;i++){
    const b=requests[i].binding,r=b.request,known=intents.get(r.id);
    if(!known||indexes.has(r.id))fail("command-store-history","Each retained intent requires exactly one complete request.");indexes.set(r.id,i);
    if(r.worldId!==store.worldId||r.namespaceId!==store.namespaceId||r.storageUserUuid!==store.storageUserUuid||r.actorUuid!==known.entry.actorUuid||r.calendarId!==known.entry.calendarId||r.expectedStoreRevision!==i*2)fail("command-store-history","Retained request scope or acceptance sequence differs.");
    const intent={id:r.id,requesterId:b.requesterId,...r.payload};if(JSON.stringify(intent)!==JSON.stringify(known.intent))fail("command-store-history","Complete request metadata differs from its retained intent.");
  }
  for(const order of orders)for(let i=1;i<order.length;i++)if(indexes.get(order[i-1])>=indexes.get(order[i]))fail("command-store-history","Actor receipts must follow declared acceptance order.");
  if(pending!==null&&indexes.get(pending)!==requests.length-1)fail("command-store-history","The only pending request must be last.");
  const record=Object.freeze({version:2,kind:"public-campaign-command-store-candidate",store,requests});textBound(record);
  if(pending!==null){
    const {entry,intent}=intents.get(pending),after=commitUserStoreMechanic(store,{actorUuid:entry.actorUuid,intent,expectedStoreRevision:store.revision},storeContext(store));textBound({...record,store:after.store});
  }return record;
}
export function storeContext(store){return Object.freeze({worldId:store.worldId,namespaceId:store.namespaceId,storageUserUuid:store.storageUserUuid});}
export function encodeCommandStoreData(input,context){return JSON.stringify(admitCommandStoreData(input,context));}
export function decodeCommandStoreData(text,context){
  if(typeof text!=="string"||text.length>COMMAND_STORE_LIMITS.maxTextLength)fail("command-store-text","A bounded canonical command-store text is required.");
  let data;try{data=JSON.parse(text);}catch{fail("command-store-text","Malformed command-store text; preserve it for review.");}
  const admitted=admitCommandStoreData(data,context);if(JSON.stringify(admitted)!==text)fail("command-store-canonical","Noncanonical command-store text, including possible duplicate keys; retain it for review.");return admitted;
}
