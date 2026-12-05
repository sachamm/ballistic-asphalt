// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {admitWorkRegistry as admit,createWorkRegistry as create,registerWorkPeriod as register,encodeWorkRegistry as encode,decodeWorkRegistry as decode,CAMPAIGN_WORK_LIMITS as limits} from "../module/data-models/campaign-work.mjs";
import {WORK_BINDING_FIXTURE as binding,WORK_CALENDAR_FIXTURE as calendarId,WORK_PERIOD_FIXTURE as period,WORK_REGISTRY_FIXTURE as empty,WORK_RETAINED_FIXTURE as retained,WORK_INSERTION_CASES as intervals,WORK_REGISTRATION_CASES as boundaries} from "./fixtures/campaign-work.mjs";
const context=Object.freeze({binding,calendarId}),ctx=expectedRevision=>({...context,expectedRevision}),reason=(code,field)=>e=>e.code===code&&(field===undefined||e.field===field);
const full=()=>({...empty,revision:128,periods:Array.from({length:128},(_,i)=>({...period,id:`retained-${i}`,interval:{start:i*2,end:i*2+1}}))});
const adjacent=()=>({...period,id:"new-adjacent",interval:{start:20,end:30}});
test("prepared empty and retained records admit and round-trip without defaults",()=>{
  assert.deepEqual(create(binding,calendarId),empty);assert.deepEqual(admit(retained,context),retained);
  assert.equal(encode(empty,context),JSON.stringify(empty));assert.deepEqual(decode(JSON.stringify(retained),context),retained);
  const first=register(empty,period,ctx(0));assert.equal(first.disposition,"added");assert.deepEqual(first.registry,retained);
});
for(const c of intervals)test(`prepared interval boundary: ${c.id}`,()=>{
  const incoming={...period,id:c.id,interval:{start:c.start,end:c.end}};
  if(c.expected==="added"){const r=register(retained,incoming,ctx(1));assert.equal(r.disposition,c.expected);assert.equal(r.registry.revision,2);assert.equal(r.registry.periods.length,2);}
  else assert.throws(()=>register(retained,incoming,ctx(1)),reason(c.expected));
});
for(const c of boundaries)test(`prepared registration boundary: ${c.case}`,()=>{
  let registry=retained,incoming=period;
  switch(c.case){
    case "changed-content-reuse":incoming={...period,years:2};break;
    case "fresh-stale-revision":incoming=adjacent();break;
    case "paid-overlap":registry={...retained,periods:[{...period,income:"paid"}]};incoming={...period,id:"fresh-id"};break;
    case "matching-at-capacity":registry=full();incoming=registry.periods[0];break;
    case "new-at-capacity":registry=full();incoming={...adjacent(),interval:{start:256,end:257}};break;
    case "matching-at-max-revision":registry={...retained,revision:Number.MAX_SAFE_INTEGER};break;
    case "new-at-max-revision":registry={...retained,revision:Number.MAX_SAFE_INTEGER};incoming=adjacent();break;
    case "overlapping-retained-history":registry={...retained,periods:[period,{...period,id:"other",interval:{start:12,end:18}}]};break;
  }
  if(c.expected==="matching"){const r=register(registry,incoming,ctx(c.expectedRevision));assert.equal(r.disposition,c.expected);assert.deepEqual(r.registry,registry);assert.equal(encode(r.registry,context),encode(registry,context));}
  else assert.throws(()=>register(registry,incoming,ctx(c.expectedRevision)),reason(c.expected));
});
test("matching retry validates expected revision, binding, calendar, full history and incoming data",()=>{
  for(const expectedRevision of [undefined,null,-1,-0,NaN,Infinity,1.5,"1",Number.MAX_SAFE_INTEGER+1])assert.throws(()=>register(retained,period,ctx(expectedRevision)),reason("work-number","context.expectedRevision"));
  for(const bindingKey of ["worldId","namespaceId","actorUuid"]){const changed={...binding,[bindingKey]:bindingKey==="actorUuid"?"Actor.QRSTUVWXYZabcd34":"different"};assert.throws(()=>register(retained,period,{binding:changed,calendarId,expectedRevision:0}),reason("work-binding"));}
  assert.throws(()=>register(retained,period,{...ctx(0),calendarId:"other"}),reason("work-calendar"));
  assert.throws(()=>register({...retained,revision:-1},period,ctx(0)),reason("work-number","revision"));
  assert.throws(()=>register(retained,{...period,extra:true},ctx(0)),reason("work-data"));
});
test("historical labels and source-ineligible counts remain explicit unverified declarations",()=>{
  const historical={...period,fromLevel:9,years:0,site:"unverified-site",work:"interrupted",status:"incomplete",income:"partially-paid",levelAward:"uncertain",expenses:"unknown"};
  const r=register(empty,historical,ctx(0)).registry;assert.deepEqual(decode(encode(r,context),context).periods[0],historical);
  assert.throws(()=>register(r,{...period,id:"new-id"},ctx(1)),reason("work-overlap-review"));
});
test("canonical interval sorting is detached and leaves caller order unchanged",()=>{
  const input={...retained,periods:[adjacent(),{...period,id:"earlier",interval:{start:0,end:10}},period]},before=structuredClone(input);
  const r=admit(input,context);assert.deepEqual(r.periods.map(p=>p.id),["earlier",period.id,"new-adjacent"]);assert.deepEqual(input,before);
  assert.throws(()=>decode(JSON.stringify(input),context),reason("work-canonical"));
  const inspect=v=>{if(v&&typeof v==="object"){assert(Object.isFrozen(v));for(const child of Object.values(v))inspect(child);}};inspect(r);
  input.periods[0].interval.start=21;assert.equal(r.periods[2].interval.start,20);
});
test("overlap and duplicate retained identifiers refuse instead of silently repairing history",()=>{
  for(const periods of [[period,period],[period,{...period,years:2}]])assert.throws(()=>admit({...retained,periods},context),reason("work-id-reuse"));
  const raw=JSON.stringify({...retained,periods:[period,{...period,id:"overlap"}]});assert.throws(()=>decode(raw,context),reason("work-overlap-review"));assert(raw.includes('"id":"overlap"'));
});
test("all record fields require ordinary own enumerable data without getters or coercion",()=>{
  let calls=0;
  for(const key of ["binding","calendarId","periods"]){const r=structuredClone(retained);Object.defineProperty(r,key,{enumerable:true,get(){calls++;throw Error("read");}});assert.throws(()=>admit(r,context),reason("work-data"));}
  for(const target of ["context","period","interval"]){const r=structuredClone(retained),c={...ctx(1)},incoming=structuredClone(period),obj=target==="context"?c:target==="period"?incoming:incoming.interval,key=target==="context"?"calendarId":target==="period"?"years":"start";Object.defineProperty(obj,key,{enumerable:true,get(){calls++;throw Error("read");}});assert.throws(()=>register(r,incoming,c),reason("work-data"));}
  const bad={toString(){calls++;return calendarId;}};assert.throws(()=>admit(retained,{binding,calendarId:bad}),reason("work-identity"));assert.equal(calls,0);
  for(const r of [Object.assign(Object.create({}),retained),{...retained,extra:1},Object.defineProperty({...retained},"revision",{value:1,enumerable:false}),{...retained,[Symbol("extra")]:1}])assert.throws(()=>admit(r,context),reason("work-data"));
  assert.deepEqual(admit(Object.assign(Object.create(null),retained),context),retained);
});
test("history arrays require native dense enumerable data rows",()=>{
  for(const change of [a=>{delete a[0];},a=>{a.extra=1;},a=>{a[Symbol("extra")]=1;},a=>Object.setPrototypeOf(a,{}),a=>Object.defineProperty(a,"0",{get(){throw Error("getter");},enumerable:true}),a=>Object.defineProperty(a,"0",{value:period,enumerable:false})]){const rows=[period];change(rows);assert.throws(()=>admit({...retained,periods:rows},context),reason("work-data"));}
  assert.throws(()=>admit({...retained,periods:[...full().periods,adjacent()]},context),reason("work-capacity"));
});
test("explicit schema and public paused mode have no fallback",()=>{
  for(const [key,value,code]of [["version",2,"work-version"],["kind","future","work-version"],["informationMode","private","work-mode"],["status","ready","work-paused"]])assert.throws(()=>admit({...empty,[key]:value},context),reason(code));
  for(const key of Object.keys(empty)){const r={...empty};delete r[key];assert.throws(()=>admit(r,context));}
  assert.throws(()=>register(empty,{...period,kind:"other-work"},ctx(0)),reason("work-kind"));
});
test("period identities, labels, counts and nonempty interval bounds are strict",()=>{
  for(const key of ["id","issuerId","site","work","status","income","levelAward","expenses"])for(const value of [null,12,"","é","two words","x".repeat(key==="id"?129:65)])assert.throws(()=>register(empty,{...period,[key]:value},ctx(0)),reason("work-identity"));
  for(const key of ["years","fromLevel"])for(const value of [-2,-0,1.5,"1",NaN,Infinity,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>register(empty,{...period,[key]:value},ctx(0)),reason("work-number"));
  for(const interval of [{start:1,end:1},{start:2,end:1},{start:-1,end:1},{start:-0,end:1},{start:0,end:1.5},{start:0,end:"1"},{start:0,end:Number.MAX_SAFE_INTEGER+1}])assert.throws(()=>register(empty,{...period,interval},ctx(0)));
  assert.equal(register(empty,{...period,fromLevel:Number.MAX_SAFE_INTEGER,years:Number.MAX_SAFE_INTEGER,interval:{start:Number.MAX_SAFE_INTEGER-1,end:Number.MAX_SAFE_INTEGER}},ctx(0)).registry.periods[0].interval.end,Number.MAX_SAFE_INTEGER);
  for(const change of [{actorUuid:"Actor.QRSTUVWXYZabcd34"},{calendarId:"other"}])assert.throws(()=>register(empty,{...period,...change},ctx(0)));
});
test("canonical decoding preserves refusal of duplicate keys, aliases and unknown raw versions",()=>{
  const text=encode(retained,context);
  for(const raw of [text.replace('"version":1','"version":2,"version":1'),text.replace('"version":1','"ver\\u0073ion":1'),text.replace('"revision":1','"revision":1e0'),text.replace('"start":10','"start":9,"start":10'),text+'\n',' '+text])assert.throws(()=>decode(raw,context),reason("work-canonical"));
  for(const raw of ["{","null","[]",12,{}," ".repeat(limits.maxTextLength+1)])assert.throws(()=>decode(raw,context));
  assert.throws(()=>decode(text.replace('"version":1','"version":2'),context),reason("work-version"));
});
