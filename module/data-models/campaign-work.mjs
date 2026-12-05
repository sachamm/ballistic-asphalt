// SPDX-License-Identifier: GPL-3.0-only
// Declared paused/public history only: no authority, settlement or write fence.
import {admitCampaignBinding} from "./campaign-state.mjs";
export const CAMPAIGN_WORK_LIMITS=Object.freeze({version:1,maxPeriods:128,maxTextLength:262144});
export class CampaignWorkRejection extends Error {
  constructor(code,message,field=null){super(message);this.code=code;this.field=field;}
}
const fail=(code,message,field=null)=>{throw new CampaignWorkRejection(code,message,field);};
function fields(value,names,field=null) {
  if(value===null||typeof value!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail("work-data","An ordinary declared work record is required.",field);
  const keys=Reflect.ownKeys(value);
  if(keys.length!==names.length||keys.some(key=>typeof key!=="string"||!names.includes(key)))fail("work-data","Unsupported declared work fields.",field);
  const out={};
  for(const key of keys){const d=Object.getOwnPropertyDescriptor(value,key);if(!d?.enumerable||!Object.hasOwn(d,"value"))fail("work-data","Work fields require enumerable data.",field);out[key]=d.value;}
  return out;
}
function integer(value,field,min=0) {
  if(!Number.isSafeInteger(value)||Object.is(value,-0)||value<min)fail("work-number","A supported whole-count work value is required.",field);
}
function token(value,field,max=64) {
  if(typeof value!=="string"||value.length>max||!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value))fail("work-identity","A bounded declared identifier or label is required.",field);
  return value;
}
function contextCopy(input,withRevision=false) {
  const data=fields(input,withRevision?["binding","calendarId","expectedRevision"]:["binding","calendarId"],"context");
  const binding=admitCampaignBinding(data.binding),calendarId=token(data.calendarId,"context.calendarId");
  if(withRevision)integer(data.expectedRevision,"context.expectedRevision");
  return {binding,calendarId,expectedRevision:data.expectedRevision};
}
function periodCopy(input,context) {
  const data=fields(input,["id","kind","issuerId","actorUuid","calendarId","fromLevel","years","site","work","status","income","levelAward","expenses","interval"],"period");
  token(data.id,"period.id",128);
  if(data.kind!=="mechanic-stage-claim")fail("work-kind","Unsupported declared work kind.","period.kind");
  if(typeof data.issuerId!=="string"||!/^[A-Za-z0-9]{16}$/.test(data.issuerId))fail("work-identity","An explicit issuer identifier is required.","period.issuerId");
  if(data.actorUuid!==context.binding.actorUuid)fail("work-binding","Work differs from the expected character.","period.actorUuid");
  if(data.calendarId!==context.calendarId)fail("work-calendar","Work differs from the declared calendar.","period.calendarId");
  integer(data.fromLevel,"period.fromLevel",-1);integer(data.years,"period.years");
  for(const key of ["site","work","status","income","levelAward","expenses"])token(data[key],`period.${key}`);
  const interval=fields(data.interval,["start","end"],"period.interval");
  integer(interval.start,"period.interval.start");integer(interval.end,"period.interval.end");
  if(interval.start>=interval.end)fail("work-interval","A nonempty forward interval is required.","period.interval");
  return Object.freeze({id:data.id,kind:data.kind,issuerId:data.issuerId,actorUuid:data.actorUuid,calendarId:data.calendarId,fromLevel:data.fromLevel,years:data.years,site:data.site,work:data.work,status:data.status,income:data.income,levelAward:data.levelAward,expenses:data.expenses,interval:Object.freeze({start:interval.start,end:interval.end})});
}
const compare=(a,b)=>a<b?-1:a>b?1:0;
function registryCopy(input,context) {
  const data=fields(input,["version","kind","binding","calendarId","informationMode","status","revision","periods"]);
  if(data.version!==1||data.kind!=="campaign-work-candidate")fail("work-version","Unsupported work format; retain raw history for review.");
  const binding=admitCampaignBinding(data.binding);
  for(const key of ["worldId","namespaceId","actorUuid"])if(binding[key]!==context.binding[key])fail("work-binding","Work registry differs from the expected declared binding.",`binding.${key}`);
  if(data.calendarId!==context.calendarId)fail("work-calendar","Work registry differs from the declared calendar.","calendarId");
  if(data.informationMode!=="public")fail("work-mode","This candidate admits public information only.","informationMode");
  if(data.status!=="paused")fail("work-paused","This candidate has no action-admission protocol.","status");
  integer(data.revision,"revision");
  const rows=data.periods;
  if(!Array.isArray(rows)||Object.getPrototypeOf(rows)!==Array.prototype||Reflect.ownKeys(rows).length!==rows.length+1)fail("work-data","Work history requires a dense data array.","periods");
  if(rows.length>CAMPAIGN_WORK_LIMITS.maxPeriods)fail("work-capacity","Work history is at capacity; preserve it for review.","periods");
  const ids=new Set(),periods=[];
  for(let i=0;i<rows.length;i++){
    const d=Object.getOwnPropertyDescriptor(rows,String(i));if(!d?.enumerable||!Object.hasOwn(d,"value"))fail("work-data","History requires dense enumerable data rows.","periods");
    const period=periodCopy(d.value,context);
    if(ids.has(period.id))fail("work-id-reuse","Retained work identifiers must be unique.","period.id");
    ids.add(period.id);periods.push(period);
  }
  periods.sort((a,b)=>compare(a.interval.start,b.interval.start)||compare(a.interval.end,b.interval.end)||compare(a.id,b.id));
  for(let i=1;i<periods.length;i++)if(periods[i-1].interval.end>periods[i].interval.start)fail("work-overlap-review","Overlapping declared work requires review; preserve the history.","period.interval");
  return Object.freeze({version:1,kind:"campaign-work-candidate",binding,calendarId:context.calendarId,informationMode:"public",status:"paused",revision:data.revision,periods:Object.freeze(periods)});
}
export function admitWorkRegistry(input,context) {return registryCopy(input,contextCopy(context));}
export function createWorkRegistry(binding,calendarId) {
  return admitWorkRegistry({version:1,kind:"campaign-work-candidate",binding,calendarId,informationMode:"public",status:"paused",revision:0,periods:[]},{binding,calendarId});
}
export function registerWorkPeriod(input,period,context) {
  const expected=contextCopy(context,true),registry=registryCopy(input,expected),incoming=periodCopy(period,expected),existing=registry.periods.find(row=>row.id===incoming.id);
  if(existing){
    if(JSON.stringify(existing)!==JSON.stringify(incoming))fail("work-id-reuse","That work identifier already retains different content.","period.id");
    return Object.freeze({disposition:"matching",registry});
  }
  if(registry.revision!==expected.expectedRevision)fail("work-revision","New work requires the retained diagnostic revision.","context.expectedRevision");
  if(registry.periods.length>=CAMPAIGN_WORK_LIMITS.maxPeriods)fail("work-capacity","Work history is at capacity; preserve it for review.","periods");
  if(registry.revision===Number.MAX_SAFE_INTEGER)fail("work-revision-limit","Work revision cannot be safely incremented.","revision");
  return Object.freeze({disposition:"added",registry:registryCopy({...registry,revision:registry.revision+1,periods:[...registry.periods,incoming]},expected)});
}
export function encodeWorkRegistry(input,context) {
  const text=JSON.stringify(admitWorkRegistry(input,context));
  if(text.length>CAMPAIGN_WORK_LIMITS.maxTextLength)fail("work-text","Work text exceeds its candidate bound.");
  return text;
}
export function decodeWorkRegistry(text,context) {
  if(typeof text!=="string"||text.length>CAMPAIGN_WORK_LIMITS.maxTextLength)fail("work-text","A bounded canonical work text is required.");
  let parsed;try{parsed=JSON.parse(text);}catch{fail("work-text","Malformed work text; preserve it for review.");}
  const registry=admitWorkRegistry(parsed,context);
  if(JSON.stringify(registry)!==text)fail("work-canonical","Noncanonical work text, including possible duplicate keys; preserve it for review.");
  return registry;
}
