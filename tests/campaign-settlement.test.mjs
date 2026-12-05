// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {admitSettlementRecord as admit,createSettlementRecord as create,viewSettlementRecord as view,prepareMechanicSettlement as prepare,commitMechanicSettlement as commit,encodeSettlementRecord as encode,decodeSettlementRecord as decode,CAMPAIGN_SETTLEMENT_LIMITS as limits} from "../module/data-models/campaign-settlement.mjs";
import {WORK_BINDING_FIXTURE as binding,WORK_CALENDAR_FIXTURE as calendarId} from "./fixtures/campaign-work.mjs";
import {SETTLEMENT_INITIAL_FIXTURE as initial,SETTLEMENT_INTENT_FIXTURE as intent,SETTLEMENT_PLAN_FIXTURE as plan,SETTLEMENT_PENDING_FIXTURE as pending,SETTLEMENT_COMMITTED_FIXTURE as settled,SETTLEMENT_RESOURCE_AFTER as resourcesAfter,SETTLEMENT_PERIOD_AFTER as periodAfter,SETTLEMENT_PROJECTIONS as projections,SETTLEMENT_CAPACITY_FIXTURE as cap,SETTLEMENT_BOUNDARIES as boundaries,SETTLEMENT_CHAIN_BOUNDARIES as chainCases} from "./fixtures/campaign-settlement.mjs";
const context=Object.freeze({binding,calendarId}),reason=code=>e=>e.code===code;
function chain(n=4,leavePending=false){let record=create(initial.initial.state,{...initial.initial.work,revision:cap.initialWorkRevision,periods:cap.periods},context);const intents=[];for(let i=0;i<n;i++){const action={...intent,id:`action-${i}`,periodId:`stage-${i}`,expectedStateRevision:i,expectedWorkRevision:4+i};intents.push(action);record=prepare(record,action,context).record;if(!leavePending||i<n-1)record=commit(record,action,context).record;}return {record,intents};}
function projection(result){const current=view(result.record,context);return {disposition:result.disposition,receiptCount:result.record.receipts.length,pendingId:result.record.pending?.intent.id??null,stateRevision:current.state.revision,workRevision:current.work.revision,fundsDollars:current.state.resources.fundsDollars,mechanicLevel:current.state.resources.skills.find(r=>r.key==="mechanic").level,periodStatus:current.work.periods[0].status};}
test("full prepared literal intent and receipt envelopes match without generated expectations",()=>{
  assert.deepEqual(create(initial.initial.state,initial.initial.work,context),initial);
  const prepared=prepare(initial,intent,context);assert.deepEqual(prepared.record,pending);assert.deepEqual(prepared.plan,plan);assert.deepEqual(projection(prepared),projections.prepared);assert.deepEqual(view(prepared.record,context),initial.initial);
  const committed=commit(prepared.record,intent,context);assert.deepEqual(committed.record,settled);assert.deepEqual(projection(committed),projections.settled);
  const current=view(committed.record,context);assert.deepEqual(current.state.resources,resourcesAfter);assert.deepEqual(current.work.periods,[periodAfter]);assert.equal(encode(settled,context),JSON.stringify(settled));assert.deepEqual(decode(JSON.stringify(pending),context),pending);
});
for(const c of boundaries)test(`prepared settlement boundary: ${c.case}`,()=>{
  let record=pending,action=intent,fn=prepare;
  switch(c.case){
    case "matching-settled-prepare":record=settled;break;
    case "matching-settled-commit":record=settled;fn=commit;break;
    case "changed-requester-reuse":action={...intent,requesterId:"aBlwivwKw60eagRF"};break;
    case "changed-period-reuse":action={...intent,periodId:"different"};break;
    case "changed-revision-reuse":action={...intent,expectedStateRevision:1};break;
    case "new-action-while-pending":action={...intent,id:"different"};break;
    case "stale-new-state-revision":record=settled;action={...intent,id:"different",expectedWorkRevision:2};break;
    case "stale-new-work-revision":record=settled;action={...intent,id:"different",expectedStateRevision:1};break;
    case "new-id-for-consumed-period":record=settled;action={...intent,id:"different",expectedStateRevision:1,expectedWorkRevision:2};break;
    case "commit-without-intent":record=initial;fn=commit;break;
    case "tampered-stored-plan":record=structuredClone(pending);record.pending.plan.after.fundsDollars="9999";break;
    case "resource-revision-at-max":record=structuredClone(initial);record.initial.state.revision=Number.MAX_SAFE_INTEGER;action={...intent,expectedStateRevision:Number.MAX_SAFE_INTEGER};break;
    case "work-revision-at-max":record=structuredClone(initial);record.initial.work.revision=Number.MAX_SAFE_INTEGER;action={...intent,expectedWorkRevision:Number.MAX_SAFE_INTEGER};break;
    case "new-at-capacity":record=chain().record;action={...intent,id:"new-at-capacity",expectedStateRevision:4,expectedWorkRevision:8};break;
    case "matching-at-capacity":{const c=chain();record=c.record;action=c.intents[0];break;}
  }
  const before=structuredClone(record);
  if(["pending","settled"].includes(c.expected)){const result=fn(record,action,context);assert.equal(result.disposition,c.expected);assert.deepEqual(result.record,record);}
  else assert.throws(()=>fn(record,action,context),reason(c.expected));assert.deepEqual(record,before);
});
for(const c of chainCases)test(`prepared retained-chain boundary: ${c.case}`,()=>{
  const complete=chain(2),open=chain(2,true);let record=structuredClone(complete.record),action=complete.intents[0],fn=prepare;
  switch(c.case){
    case "duplicate-receipt-id":record.receipts.push(structuredClone(record.receipts[0]));break;
    case "receipt-pending-duplicate-id":record.pending=structuredClone(record.receipts[0]);break;
    case "reordered-receipts":record.receipts.reverse();break;
    case "missing-prefix":record.receipts.shift();break;
    case "pending-stale-derived-base":record=structuredClone(open.record);record.pending.intent.expectedStateRevision=0;break;
    case "tampered-later-receipt-retry-earlier":record.receipts[1].plan.after.fundsDollars="9999";break;
    case "tampered-pending-retry-earlier":record=structuredClone(open.record);record.pending.plan.after.fundsDollars="9999";break;
    case "settled-prepare-preserves-other-pending":record=open.record;break;
    case "settled-commit-preserves-other-pending":record=open.record;fn=commit;break;
  }
  if(c.expected==="settled"){const result=fn(record,action,context);assert.equal(result.disposition,"settled");assert.deepEqual(result.record,record);assert.deepEqual(result.record.pending,open.record.pending);assert.deepEqual(result.plan,open.record.receipts[0].plan);}
  else assert.throws(()=>fn(record,action,context),reason(c.expected));
});
test("four source stages reach the retained capacity without extra levels or reset",()=>{
  const current=view(chain().record,context);assert.equal(current.state.revision,cap.expectedStateRevision);assert.equal(current.work.revision,cap.expectedWorkRevision);assert.equal(current.state.resources.fundsDollars,cap.expectedFundsDollars);assert.equal(current.state.resources.skills.find(r=>r.key==="mechanic").level,cap.expectedLevel);assert.deepEqual(current.state.resources.skillPoints,initial.initial.state.resources.skillPoints);assert.equal(current.work.periods.length,4);
});
test("wrong distinct commit preserves pending action and prior resources",()=>{
  assert.throws(()=>commit(pending,{...intent,id:"other-action"},context),reason("settlement-no-pending"));assert.deepEqual(view(pending,context),initial.initial);assert.deepEqual(pending.pending.plan,plan);
});
test("matching returns still validate full context and malformed incoming intent",()=>{
  for(const fn of [prepare,commit]){
    for(const expectedStateRevision of [undefined,null,-0,-1,1.5,NaN,Infinity,"0",Number.MAX_SAFE_INTEGER+1])assert.throws(()=>fn(settled,{...intent,expectedStateRevision},context),reason("settlement-number"));
    for(const key of ["worldId","namespaceId","actorUuid"]){const changed={...binding,[key]:key==="actorUuid"?"Actor.QRSTUVWXYZabcd34":"different"};assert.throws(()=>fn(settled,intent,{binding:changed,calendarId}));}
    assert.throws(()=>fn(settled,intent,{binding,calendarId:"different"}));assert.throws(()=>fn(settled,{...intent,extra:1},context),reason("settlement-data"));
  }
});
test("typed plan validation rejects aliases and foreign fields without invoking getters or methods",()=>{
  let calls=0;
  const changes=[p=>{p.costs.general=-0;},p=>{p.extra=undefined;},p=>Object.defineProperty(p,"hidden",{value:1}),p=>{p[Symbol("extra")]=1;},p=>{p.toJSON=()=>{calls++;return plan;};},p=>Object.setPrototypeOf(p,{}),p=>Object.defineProperty(p.after,"fundsDollars",{enumerable:true,get(){calls++;return "6000.25";}}),p=>{p.random.length=1;},p=>{p.random.extra=1;},p=>{p.random[Symbol("extra")]=1;},p=>{p.random=Object.assign(Object.create(null),{length:0});}];
  for(const change of changes){const r=structuredClone(pending);change(r.pending.plan);assert.throws(()=>prepare(r,intent,context),reason("settlement-plan"));}assert.equal(calls,0);
});
test("record and receipt admission requires dense own enumerable data",()=>{
  let calls=0;
  for(const change of [r=>{r.extra=1;},r=>Object.setPrototypeOf(r,{}),r=>{r[Symbol("extra")]=1;},r=>Object.defineProperty(r,"pending",{enumerable:true,get(){calls++;return null;}}),r=>Object.defineProperty(r.initial,"state",{enumerable:true,get(){calls++;return null;}}),r=>{r.receipts=[...r.receipts];delete r.receipts[0];},r=>{r.receipts.extra=1;},r=>Object.defineProperty(r.receipts[0],"intent",{enumerable:true,get(){calls++;return intent;}})]){const r=structuredClone(settled);change(r);assert.throws(()=>admit(r,context));}assert.equal(calls,0);
});
test("detached immutable output and raw canonical text preserve refused history",()=>{
  const input=structuredClone(pending),before=structuredClone(input),r=admit(input,context);assert.deepEqual(input,before);input.initial.state.resources.general=99;assert.equal(r.initial.state.resources.general,10);const inspect=v=>{if(v&&typeof v==="object"){assert(Object.isFrozen(v));Object.values(v).forEach(inspect);}};inspect(r);inspect(view(settled,context));
  const text=encode(pending,context);for(const raw of [text.replace('"version":1','"version":2,"version":1'),text.replace('"version":1','"ver\\u0073ion":1'),text+'\n',' '+text])assert.throws(()=>decode(raw,context),reason("settlement-canonical"));
  assert.throws(()=>decode(text.replace('"version":1','"version":2'),context),reason("settlement-version"));
  for(const raw of ["{","null","[]",null,{}," ".repeat(limits.maxTextLength+1)])assert.throws(()=>decode(raw,context));
});
