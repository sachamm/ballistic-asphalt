// SPDX-License-Identifier: GPL-3.0-only
// Declared data consistency only. No authentication, authorization or storage.
export const CAMPAIGN_REQUEST_LIMITS=Object.freeze({version:1,maxTextLength:4096});
export class CampaignRequestRejection extends Error {
  constructor(code,message,field=null){super(message);this.code=code;this.field=field;}
}
const fail=(code,message,field=null)=>{throw new CampaignRequestRejection(code,message,field);};
function fields(value,names,field){
  if(value===null||typeof value!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail("campaign-request-data","An ordinary request data record is required.",field);
  const keys=Reflect.ownKeys(value),out={};
  if(keys.length!==names.length||keys.some(k=>typeof k!=="string"||!names.includes(k)))fail("campaign-request-data","Unsupported or missing request fields.",field);
  for(const name of names){const d=Object.getOwnPropertyDescriptor(value,name);if(!d?.enumerable||!Object.hasOwn(d,"value"))fail("campaign-request-data","Request fields require own enumerable data.",`${field}.${name}`);out[name]=d.value;}
  return out;
}
function token(value,max,field){if(typeof value!=="string"||value.length<1||value.length>max||!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value))fail("campaign-request-identity","A bounded explicit request identifier is required.",field);return value;}
function subject(value){if(typeof value!=="string"||!/^[A-Za-z0-9]{16}$/.test(value))fail("campaign-request-identity","A declared bare native User ID is required.","requesterId");return value;}
function uuid(value,kind,field){if(typeof value!=="string"||!new RegExp(`^${kind}\\.[A-Za-z0-9]{16}$`).test(value))fail("campaign-request-identity","A complete world document UUID is required.",field);return value;}
function revision(value,field){if(!Number.isSafeInteger(value)||Object.is(value,-0)||value<0)fail("campaign-request-number","An explicit safe nonnegative revision is required.",field);return value;}
export function admitCampaignRequest(value){
  const d=fields(value,["version","action","id","worldId","namespaceId","storageUserUuid","actorUuid","calendarId","expectedStoreRevision","payload"],"request");
  if(d.version!==1||d.action!=="mechanicStage")fail("campaign-request-version","Unsupported campaign request version or action.","request.version");
  const id=token(d.id,128,"request.id"),worldId=token(d.worldId,64,"request.worldId"),namespaceId=token(d.namespaceId,64,"request.namespaceId"),storageUserUuid=uuid(d.storageUserUuid,"User","request.storageUserUuid"),actorUuid=uuid(d.actorUuid,"Actor","request.actorUuid"),calendarId=token(d.calendarId,64,"request.calendarId"),expectedStoreRevision=revision(d.expectedStoreRevision,"request.expectedStoreRevision"),p=fields(d.payload,["periodId","expectedStateRevision","expectedWorkRevision"],"request.payload");
  const payload=Object.freeze({periodId:token(p.periodId,128,"request.payload.periodId"),expectedStateRevision:revision(p.expectedStateRevision,"request.payload.expectedStateRevision"),expectedWorkRevision:revision(p.expectedWorkRevision,"request.payload.expectedWorkRevision")});
  return Object.freeze({version:1,action:"mechanicStage",id,worldId,namespaceId,storageUserUuid,actorUuid,calendarId,expectedStoreRevision,payload});
}
// The caller must supply an actual authenticated hook subject. This pure function
// cannot establish that provenance, even when its output is immutable and hashed.
export function bindCampaignRequest(request,requesterId){return admitCampaignRequestBinding({version:1,kind:"bound-campaign-request-candidate",requesterId,request});}
export function admitCampaignRequestBinding(value){
  const d=fields(value,["version","kind","requesterId","request"],"binding");
  if(d.version!==1||d.kind!=="bound-campaign-request-candidate")fail("campaign-request-version","Unsupported request binding semantics.","binding.version");
  const binding=Object.freeze({version:1,kind:"bound-campaign-request-candidate",requesterId:subject(d.requesterId),request:admitCampaignRequest(d.request)});
  if(JSON.stringify(binding).length>CAMPAIGN_REQUEST_LIMITS.maxTextLength)fail("campaign-request-text","The complete request exceeds its text bound.");return binding;
}
export function encodeCampaignRequestBinding(value){return JSON.stringify(admitCampaignRequestBinding(value));}
export function decodeCampaignRequestBinding(text){
  if(typeof text!=="string"||text.length>CAMPAIGN_REQUEST_LIMITS.maxTextLength)fail("campaign-request-text","A bounded canonical binding text is required.");
  let value;try{value=JSON.parse(text);}catch{fail("campaign-request-text","Malformed request binding text; retain it for review.");}
  const binding=admitCampaignRequestBinding(value);if(JSON.stringify(binding)!==text)fail("campaign-request-canonical","Noncanonical binding text, including possible duplicate keys; retain it for review.");return binding;
}
export function campaignRequestKey(value){const b=admitCampaignRequestBinding(value),r=b.request;return JSON.stringify([r.worldId,r.namespaceId,b.requesterId,r.id]);}
export function matchRetainedCampaignRequest(retained,incoming){
  const previous=admitCampaignRequestBinding(retained),next=admitCampaignRequestBinding(incoming);
  if(JSON.stringify(previous)!==JSON.stringify(next))fail("campaign-request-reuse","This specific retained request has different bound data.");return previous;
}
