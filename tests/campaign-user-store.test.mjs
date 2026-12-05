// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {admitUserStore as admit,createUserStore as create,viewUserStore as view,prepareUserStoreMechanic as prepare,commitUserStoreMechanic as commit,encodeUserStore as encode,decodeUserStore as decode} from "../module/data-models/campaign-user-store.mjs";
import {prepareMechanicSettlement,commitMechanicSettlement} from "../module/data-models/campaign-settlement.mjs";
import {USER_STORE_CONTEXT as context,USER_STORE_INITIAL as initial,USER_STORE_PENDING as pending,USER_STORE_SETTLED as settled,USER_STORE_PROJECTIONS as projections,USER_STORE_BOUNDARIES as cases,USER_STORE_TEXT_CASES as textCases,USER_STORE_LATER_PENDING as laterPending,USER_STORE_LATER_SETTLED as laterSettled,preparedUserStoreText as padded} from "./fixtures/campaign-user-store.mjs";
import {SETTLEMENT_INTENT_FIXTURE as intent,SETTLEMENT_CAPACITY_FIXTURE as cap} from "./fixtures/campaign-settlement.mjs";
const actor=initial.entries[0].actorUuid,other="Actor.QRSTUVWXYZabcd34",reason=code=>e=>e.code===code;
const op=(revision=0,declaredIntent=intent,actorUuid=actor)=>({actorUuid,intent:declaredIntent,expectedStoreRevision:revision});
function rebind(value,actorUuid){if(value===actor)return actorUuid;if(Array.isArray(value))return value.map(v=>rebind(v,actorUuid));if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,rebind(v,actorUuid)]));return value;}
function extraEntry(base,kind="empty") {const e=rebind(base.entries[0],other);if(kind!=="empty"){const row=e.settlement.pending??e.settlement.receipts[0];row.intent.id="other-action";}return e;}
function multi(base,extra){return {...base,revision:3,entries:[base.entries[0],extra]};}
function completedStages(){let record=structuredClone(initial.entries[0].settlement);record.initial.work={...record.initial.work,revision:4,periods:cap.periods};const ctx={binding:record.initial.state.binding,calendarId:initial.entries[0].calendarId},intents=[];for(let i=0;i<4;i++){const action={...intent,id:`cap-${i}`,periodId:`stage-${i}`,expectedStateRevision:i,expectedWorkRevision:4+i};intents.push(action);record=prepareMechanicSettlement(record,action,ctx).record;record=commitMechanicSettlement(record,action,ctx).record;}return {store:{...initial,revision:8,entries:[{...initial.entries[0],settlement:record}]},intent:intents[0]};}
function projection(result){const current=view(result.store,context).entries[0];return {storeRevision:result.store.revision,nestedStateRevision:current.state.revision,nestedWorkRevision:current.work.revision,fundsDollars:current.state.resources.fundsDollars,level:current.state.resources.skills.find(r=>r.key==="mechanic").level,pending:result.store.entries.filter(e=>e.settlement.pending).length,receipts:result.store.entries[0].settlement.receipts.length};}
function beforePending(store){const copy=structuredClone(store);copy.revision--;copy.entries[0].settlement.pending=null;return copy;}
test("complete literal store graphs and projections agree without generated expectations",()=>{
  assert.deepEqual(create(context,initial.entries),initial);assert.equal(encode(initial,context),JSON.stringify(initial));
  const p=prepare(initial,op(),context);assert.deepEqual(p.store,pending);assert.deepEqual(projection(p),projections.prepared);
  const c=commit(p.store,op(1),context);assert.deepEqual(c.store,settled);assert.deepEqual(projection(c),projections.settled);assert.deepEqual(decode(JSON.stringify(settled),context),settled);
  assert.deepEqual(prepare(beforePending(laterPending),op(8,laterPending.entries[0].settlement.pending.intent),context).store,laterPending);assert.deepEqual(commit(laterPending,op(9,laterPending.entries[0].settlement.pending.intent),context).store,laterSettled);
});
for(const c of cases)test(`prepared User-store boundary: ${c.case}`,()=>{
  let value=pending,operation=op(),ctx=context,fn=prepare,raw;
  switch(c.case){
    case "matching-settled-stale-root-prepare":value=settled;break;
    case "matching-settled-stale-root-commit":value=settled;fn=commit;break;
    case "stale-pending-commit":fn=commit;break;
    case "stale-new-prepare":value={...initial,revision:1};break;
    case "malformed-revision-on-matching-retry":operation=op(-0);break;
    case "same-action-id-other-actor-prepare":value=multi(settled,extraEntry(initial));operation=op(3,intent,other);break;
    case "same-action-id-other-actor-commit":value=multi(settled,extraEntry(initial));operation=op(3,intent,other);fn=commit;break;
    case "new-action-other-actor-while-pending":value=multi(pending,extraEntry(initial));operation=op(3,{...intent,id:"other-action"},other);break;
    case "old-settled-prepare-preserves-other-actor-pending":value=multi(settled,extraEntry(pending,"pending"));break;
    case "old-settled-commit-preserves-other-actor-pending":value=multi(settled,extraEntry(pending,"pending"));fn=commit;break;
    case "duplicate-action-id-across-retained-actors":value=multi(settled,rebind(settled.entries[0],other));fn=admit;break;
    case "two-retained-pending-actors":value=multi(pending,extraEntry(pending,"pending"));fn=admit;break;
    case "tampered-unrelated-actor-before-matching-retry":{const entry=extraEntry(settled,"settled");entry.settlement.receipts[0].plan.after.fundsDollars="9999";value=multi(settled,entry);break;}
    case "duplicate-actor-entry":value={...initial,entries:[...initial.entries,...initial.entries]};fn=admit;break;
    case "actor-not-enrolled":value=initial;operation=op(0,intent,other);break;
    case "entries-at-capacity":case "entries-over-capacity":value={...initial,entries:Array.from({length:c.count},(_,i)=>rebind(initial.entries[0],`Actor.A${String(i).padStart(15,"0")}`))};fn=admit;break;
    case "new-prepare-root-max-minus-one":value={...initial,revision:Number.MAX_SAFE_INTEGER-1};operation=op(value.revision);break;
    case "new-prepare-root-max-minus-two":value={...initial,revision:Number.MAX_SAFE_INTEGER-2};operation=op(value.revision);break;
    case "matching-pending-prepare-root-max-minus-one":value={...pending,revision:Number.MAX_SAFE_INTEGER-1};break;
    case "pending-commit-root-max-minus-one":value={...pending,revision:Number.MAX_SAFE_INTEGER-1};operation=op(value.revision);fn=commit;break;
    case "admit-pending-root-max":value={...pending,revision:Number.MAX_SAFE_INTEGER};fn=admit;break;
    case "matching-settled-root-max":value={...settled,revision:Number.MAX_SAFE_INTEGER};break;
    case "new-prepare-on-complete-four-stage-actor":{const done=completedStages();value=done.store;operation=op(8,{...intent,id:"new-at-capacity",expectedStateRevision:4,expectedWorkRevision:8});break;}
    case "matching-settled-on-complete-four-stage-actor":{const done=completedStages();value=done.store;operation=op(0,done.intent);break;}
    case "prepare-pending-fits-but-commit-text-does-not":value=beforePending(padded(262141));break;
    case "admit-pending-fits-but-commit-text-does-not":value=padded(262141);fn=admit;break;
    case "oversized-root-text":raw=" ".repeat(c.length);fn=decode;break;
    case "wrong-storage-user":ctx={...context,storageUserUuid:"User.QRSTUVWXYZabcd34"};fn=admit;break;
    case "wrong-world":ctx={...context,worldId:"different"};fn=admit;break;
    case "wrong-namespace":ctx={...context,namespaceId:"different"};fn=admit;break;
    case "future-version":value={...initial,version:2};fn=admit;break;
    case "duplicate-raw-version":raw=JSON.stringify(initial).replace('"version":1','"version":2,"version":1');fn=decode;break;
    case "private-mode":value={...initial,informationMode:"private"};fn=admit;break;
    case "ready-status":value={...initial,status:"ready"};fn=admit;break;
  }
  const before=structuredClone(value),run=()=>fn===admit?admit(value,ctx):fn===decode?decode(raw,ctx):fn(value,operation,ctx);
  if(c.expected==="admitted"){const result=run();assert.equal(result.entries.length,c.count);}
  else if(["prepared","pending","settled"].includes(c.expected)){
    const result=run();assert.equal(result.disposition,c.expected);
    if(c.case==="new-prepare-root-max-minus-two"){assert.equal(result.store.revision,Number.MAX_SAFE_INTEGER-1);assert.equal(view(result.store,context).entries[0].state.resources.fundsDollars,"0.25");}
    else if(c.case==="pending-commit-root-max-minus-one"){assert.equal(result.store.revision,Number.MAX_SAFE_INTEGER);assert.equal(result.store.entries[0].settlement.pending,null);assert.equal(prepare(result.store,op(),context).disposition,"settled");}
    else assert.deepEqual(result.store,value);
  }else assert.throws(run,reason(c.expected));assert.deepEqual(value,before);
});
for(const c of textCases)test(`prepared exact text headroom: ${c.case}`,()=>{
  const base=c.later?laterPending:pending,large=padded(c.pendingLength,base),action=base.entries[0].settlement.pending.intent,raw=JSON.stringify(large),before=beforePending(large);
  assert.equal(raw.length,c.pendingLength);
  if(c.expected==="admitted"){
    assert.equal(encode(admit(large,context),context),raw);const prepared=prepare(before,op(before.revision,action),context);assert.equal(encode(prepared.store,context),raw);
    const committed=commit(large,op(large.revision,action),context);assert.equal(encode(committed.store,context).length,c.committedLength);assert.equal(c.committedLength,262144);assert.deepEqual(decode(encode(committed.store,context),context),committed.store);
  }else{assert.throws(()=>admit(large,context),reason(c.expected));assert.throws(()=>decode(raw,context),reason(c.expected));assert.throws(()=>prepare(before,op(before.revision,action),context),reason(c.expected));}
  assert.equal(JSON.stringify(large),raw);
});
test("store transitions preserve all unrelated resources, work and Actor entries",()=>{
  const input=multi(initial,extraEntry(initial)),prepared=prepare(input,op(3),context),result=commit(prepared.store,op(4),context),current=view(result.store,context).entries;
  assert.deepEqual(result.store.entries[1],input.entries[1]);assert.deepEqual(current[0].state.resources.skillPoints,initial.entries[0].settlement.initial.state.resources.skillPoints);assert.equal(current[0].state.resources.general,10);assert.equal(current[0].state.resources.availableMonths,120);assert.equal(current[1].state.resources.fundsDollars,"0.25");assert.equal(current[1].work.periods[0].status,"completed");assert.equal(result.store.revision,5);
});
test("changed requester/payload under retained identity refuses at both entry points",()=>{
  for(const fn of [prepare,commit])for(const patch of [{requesterId:"aBlwivwKw60eagRF"},{periodId:"different"},{expectedStateRevision:1}])assert.throws(()=>fn(settled,op(0,{...intent,...patch}),context),reason("settlement-id-reuse"));
});
test("whole-store typed validation precedes every matching return without coercion",()=>{
  let calls=0;
  for(const fn of [prepare,commit]){
    for(const revision of [-0,-1,1.5,NaN,Infinity,"0",null,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>fn(settled,op(revision),context),reason("user-store-number"));
    for(const mutate of [s=>Object.defineProperty(s,"entries",{enumerable:true,get(){calls++;return [];} }),s=>{s.entries[0].settlement.receipts[0].plan.costs.general=-0;},s=>{s.entries[0].settlement.receipts[0].plan[Symbol("extra")]=1;},s=>Object.defineProperty(s.entries[0].settlement.receipts[0].plan,"toJSON",{value(){calls++;return {};},enumerable:false})]){const s=structuredClone(settled);mutate(s);assert.throws(()=>fn(s,op(),context));}
  }
  const bad={toString(){calls++;return actor;}};assert.throws(()=>prepare(initial,op(0,intent,bad),context),reason("user-store-identity"));assert.equal(calls,0);
});
test("strict own data, arrays, context and identities cannot be defaulted or aliased",()=>{
  let calls=0;
  for(const mutate of [s=>{s.extra=1;},s=>Object.setPrototypeOf(s,{}),s=>{s[Symbol("extra")]=1;},s=>{delete s.entries[0];},s=>{s.entries.extra=1;},s=>Object.defineProperty(s.entries,"0",{get(){calls++;return null;},enumerable:true}),s=>Object.defineProperty(s.entries[0],"calendarId",{get(){calls++;return "x";},enumerable:true}),s=>{s.revision=-0;}]){const s=structuredClone(initial);mutate(s);assert.throws(()=>admit(s,context));}
  const ctx={...context};Object.defineProperty(ctx,"worldId",{get(){calls++;return context.worldId;},enumerable:true});assert.throws(()=>admit(initial,ctx),reason("user-store-data"));assert.throws(()=>admit(initial),reason("user-store-data"));assert.equal(calls,0);
  for(const storageUserUuid of [actor,"User.short",12])assert.throws(()=>create({...context,storageUserUuid},[]),reason("user-store-identity"));
  const nullPrototype=Object.assign(Object.create(null),initial);assert.deepEqual(admit(nullPrototype,context),initial);
});
test("canonical ordering and detached frozen copies do not rewrite raw or caller data",()=>{
  const input=structuredClone(multi(initial,extraEntry(initial)));input.entries.reverse();const before=structuredClone(input),store=admit(input,context);assert.deepEqual(input,before);assert.equal(store.entries[0].actorUuid,actor);assert.throws(()=>decode(JSON.stringify(input),context),reason("user-store-canonical"));
  input.entries[1].settlement.initial.state.resources.general=99;assert.equal(store.entries[0].settlement.initial.state.resources.general,10);const inspect=v=>{if(v&&typeof v==="object"){assert(Object.isFrozen(v));Object.values(v).forEach(inspect);}};inspect(store);inspect(view(store,context));
  const text=JSON.stringify(initial);for(const raw of [text+'\n',' '+text,text.replace('"revision":0','"revision":0e0'),text.replace('"version":1','"ver\\u0073ion":1')])assert.throws(()=>decode(raw,context),reason("user-store-canonical"));for(const raw of ["{","null","[]",null,{}])assert.throws(()=>decode(raw,context));
});
