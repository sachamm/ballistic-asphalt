// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {planPointAdvancement as plan,ADVANCEMENT_DOMAIN} from "../module/rules/skill-advancement.mjs";
import {SKILL_ADVANCEMENT_BANDS as bands,SKILL_ADVANCEMENT_SETTLEMENTS as settlements,SKILL_ADVANCEMENT_REFUSALS as refusals} from "./fixtures/classic-2014-skill-advancement.mjs";
import {ACQUISITION_SETTLEMENT_POLICY as acquisition,ACQUISITION_POLICY_REFUSALS as policyRefusals} from "./fixtures/skill-advancement-policy.mjs";
const input=()=>({version:1,skill:"gunnery",level:0,general:20,specific:20,generalSpent:10,specificSpent:0,fundsDollars:"1500.25",availableMonths:12,training:null});
const learning=()=>({version:1,...structuredClone(acquisition.input)});
const reason=code=>error=>error.code===code;
const freeze=value=>{if(value&&typeof value==="object"){for(const part of Object.values(value))freeze(part);Object.freeze(value);}return value;};

for(const [level,next,points,dollars,months]of bands)test(`source-derived ordinary level ${level} → ${next}, ${points} points`,()=>{
  const state={...input(),level,general:points,generalSpent:points};
  if(level<0)state.training={...learning().training,skill:state.skill};
  freeze(state);const result=plan(state);
  assert.equal(result.after.level,next);assert.equal(result.costs.points,points);assert.equal(result.costs.acquisitionDollars,String(dollars));assert.equal(result.costs.completedTrainingMonths,months);
  assert.equal(result.after.general,0);assert.equal(result.after.specific,20);assert.equal(result.after.fundsDollars,level<0?"500.25":"1500.25");assert.equal(result.after.availableMonths,12);assert.deepEqual(result.random,[]);
});

for(const row of settlements)test(`source-derived chosen settlement: ${row.id}`,()=>{
  const state={...input(),skill:row.skill,level:row.level,general:row.general,specific:row.specific,generalSpent:row.generalSpent,specificSpent:row.specificSpent};
  if(row.level<0){state.training={...learning().training,skill:row.skill};state.fundsDollars=String(row.fundsDollars);}
  const result=plan(freeze(state));assert.equal(result.after.level,row.nextLevel);assert.equal(result.after.general,row.generalAfter);assert.equal(result.after.specific,row.specificAfter);
  assert.equal(result.after.fundsDollars,row.fundsDollarsAfter===undefined?state.fundsDollars:String(row.fundsDollarsAfter));assert.equal(result.after.availableMonths,state.availableMonths);
  assert.equal(result.after.training?.status??null,row.level<0?"consumed":null);
});

for(const row of refusals)test(`source-context refusal: ${row.id}`,()=>{
  const {id,reason:code,...values}=row;assert.throws(()=>plan(freeze({...input(),...values})),reason(code));
});

test("separately prepared exact acquisition accounting policy matches every expected field",()=>{
  const result=plan(freeze(learning())),expected=acquisition.expected;
  for(const key of ["level","general","specific","fundsDollars","availableMonths"])assert.equal(result.after[key],expected[key]);
  assert.equal(result.after.training.id,expected.trainingId);assert.equal(result.after.training.status,expected.trainingStatus);assert.equal(result.after.training.money,"settled");assert.equal(result.after.training.points,"settled");
  assert.equal(result.costs.acquisitionDollars,expected.acquisitionDollars);assert.equal(result.costs.points,expected.pointsSpent);
});

for(const row of policyRefusals)test(`application acquisition refusal: ${row.id}`,()=>{
  const state=learning();if(row.trainingPatch)Object.assign(state.training,row.trainingPatch);if(Object.hasOwn(row,"training"))state.training=row.training;if(Object.hasOwn(row,"fundsDollars"))state.fundsDollars=row.fundsDollars;
  assert.throws(()=>plan(freeze(state)),reason(row.reason));
});

test("matching hypothetical old Running points are retained when only general points are chosen",()=>{
  const state={...input(),skill:"running",level:2,specific:99};const result=plan(state);assert.equal(result.after.specific,99);assert.equal(result.after.general,10);assert.equal(result.after.level,3);
});

test("new learning is rejected without inventing a free-skill acquisition",()=>{
  for(const skill of ["running","climbing","areaKnowledge"])assert.throws(()=>plan({...learning(),skill,training:{...learning().training,skill}}),reason("advancement-baseline"));
});

test("training completion remains a separate required identity and is not inferred from a month bank",()=>{
  const state=learning();state.training=null;state.availableMonths=Number.MAX_SAFE_INTEGER;assert.throws(()=>plan(state),reason("training-review-required"));
  const existing=input();existing.training=learning().training;assert.throws(()=>plan(existing),reason("advancement-training"));
});

test("plans are detached/deeply frozen, deterministic and leave caller state unchanged",()=>{
  const state=learning(),before=structuredClone(state),first=plan(state),second=plan(freeze(structuredClone(state)));assert.deepEqual(first,second);assert.deepEqual(state,before);
  state.training.id="different";state.fundsDollars="0";assert.equal(first.before.training.id,"completed-training-a");assert.equal(first.before.fundsDollars,"1500.25");
  const inspect=value=>{if(value&&typeof value==="object"){assert(Object.isFrozen(value));for(const part of Object.values(value))inspect(part);}};inspect(first);
  assert.throws(()=>{first.after.training.status="completed";});assert.equal(first.before.training.status,"completed");
});

test("the consumed completion reference cannot be used to prepare a second acquisition",()=>{
  const first=plan(learning());const again=learning();again.training={...first.after.training};assert.throws(()=>plan(again),reason("training-review-required"));
  // This is local planner admission, not persisted idempotency or a replay fence.
});

test("null-prototype input records carry the same explicit data without mutation",()=>{
  const state=Object.assign(Object.create(null),learning());state.training=Object.assign(Object.create(null),state.training);assert.deepEqual(plan(state),plan(learning()));
});

test("input property ordering does not change the plan's serialized field ordering",()=>{
  const state=learning(),reversed=Object.fromEntries(Object.entries(state).reverse());reversed.training=Object.fromEntries(Object.entries(state.training).reverse());
  assert.equal(JSON.stringify(plan(reversed)),JSON.stringify(plan(state)));
});

for(const key of ["level","general","specific","generalSpent","specificSpent","availableMonths"])test(`whole-count representation admission for ${key}`,()=>{
  for(const value of [NaN,Infinity,-Infinity,-0,1.5,Number.MAX_SAFE_INTEGER+1,"10",null,undefined])assert.throws(()=>plan({...input(),[key]:value}),reason("advancement-number"));
  assert.throws(()=>plan({...input(),[key]:key==="level"?-2:-1}),reason("advancement-number"));
});

test("unsafe derived levels/costs and unsafe point sums do not silently round",()=>{
  assert.throws(()=>plan({...input(),level:Number.MAX_SAFE_INTEGER}),reason("advancement-limit"));
  assert.throws(()=>plan({...input(),level:Math.floor(Number.MAX_SAFE_INTEGER/2)}),reason("advancement-limit"));
  assert.throws(()=>plan({...input(),general:Number.MAX_SAFE_INTEGER,specific:Number.MAX_SAFE_INTEGER,generalSpent:Number.MAX_SAFE_INTEGER,specificSpent:Number.MAX_SAFE_INTEGER}),reason("incorrect-point-total"));
});

test("canonical dollar text admits exact tiny fractions and the reduced-component boundary",()=>{
  const state=learning();state.fundsDollars="1000.000000000000001";assert.equal(plan(state).after.fundsDollars,"0.000000000000001");
  state.fundsDollars="1000";assert.equal(plan(state).after.fundsDollars,"0");
  const large=input();large.fundsDollars=ADVANCEMENT_DOMAIN.maxMoneyComponent;assert.equal(plan(large).after.fundsDollars,"9223372036854775807");
  large.fundsDollars="0.000000000000000001";assert.equal(plan(large).after.fundsDollars,large.fundsDollars);
});

for(const text of ["-1","-0","00","01","1.0","0.00",".5","1.","1e3"," 1000","1000 ","NaN","Infinity","1/2","0.0000000000000000001","9223372036854775808","1".repeat(41),1000,null,{},undefined])test(`refuse unsupported money representation ${String(text)}`,()=>{
  assert.throws(()=>plan({...input(),fundsDollars:text}),reason("advancement-money"));
});

test("closed input and training shapes reject accessors without invoking or coercing them",()=>{
  let reads=0;const state=input();Object.defineProperty(state,"general",{enumerable:true,get(){reads++;return 20;}});assert.throws(()=>plan(state),reason("advancement-data"));
  const other=learning();Object.defineProperty(other.training,"money",{enumerable:true,get(){reads++;return "outstanding";}});assert.throws(()=>plan(other),reason("advancement-data"));
  const coercion={toString(){reads++;return "gunnery";}};assert.throws(()=>plan({...input(),skill:coercion}),reason("advancement-skill"));assert.equal(reads,0);
  for(const mutation of [s=>{s.extra=1;},s=>{s[Symbol("hidden")]=1;},s=>{delete s.training;},s=>Object.defineProperty(s,"hidden",{value:1}),s=>Object.setPrototypeOf(s,{version:1})]){const next=input();mutation(next);assert.throws(()=>plan(next),reason("advancement-data"));}
});

test("unknown version, skill and bounded training identity/state never produce a plan",()=>{
  assert.throws(()=>plan({...input(),version:2}),reason("advancement-version"));assert.throws(()=>plan({...input(),skill:"future"}),reason("advancement-skill"));
  for(const patch of [{id:""},{id:"x".repeat(129)},{id:Symbol("id")},{skill:"future"},{months:3.5},{status:""},{money:"x".repeat(65)},{points:1}])assert.throws(()=>plan({...learning(),training:{...learning().training,...patch}}));
});
