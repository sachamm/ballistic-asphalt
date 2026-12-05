// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {planMechanicStage as plan,MECHANIC_STAGE_REQUIREMENTS as requirements} from "../module/rules/mechanic-stage.mjs";
import {MECHANIC_STAGES as stages,MECHANIC_STAGE_INVARIANTS as invariants} from "./fixtures/classic-2014-mechanic-stages.mjs";
import {MECHANIC_SETTLEMENT_POLICY as policy,MECHANIC_CASH_CASES as cashCases,MECHANIC_POLICY_REFUSALS as refusals} from "./fixtures/mechanic-stage-policy.mjs";
const input=()=>({version:1,...structuredClone(policy.input)});
const reason=(code,field)=>error=>error.code===code&&(field===undefined||error.field===field);
const freeze=value=>{if(value&&typeof value==="object"){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
for(const [level,next,years,annual,total]of stages)test(`frozen source stage ${level} → ${next}: ${years} additional years`,()=>{
  const state=input();state.level=level;state.period.fromLevel=level;state.period.years=years;
  const result=plan(freeze(state));assert.equal(result.after.level,next);assert.equal(result.costs.completedYears,years);assert.equal(result.income.annualNetDollars,String(annual));assert.equal(result.income.stageNetDollars,String(total));
  assert.equal(result.costs.general,invariants.generalPointsSpent);assert.equal(result.costs.specific,invariants.specificPointsSpent);assert.equal(result.costs.ordinaryAcquisitionDollars,String(invariants.ordinaryAcquisitionDollars));assert.equal(result.random.length,invariants.learningDice);
  for(const key of ["general","specific","availableMonths","prestige","clock"])assert.deepEqual(result.after[key],state[key]);
});
test("frozen full settlement policy matches cash, level, period and every unrelated resource",()=>{
  const result=plan(freeze(input())),expected=policy.expected;
  for(const key of ["level","fundsDollars","general","specific","availableMonths","prestige","clock"])assert.deepEqual(result.after[key],expected[key]);
  assert.equal(result.after.period.id,expected.periodId);assert.equal(result.after.period.status,expected.periodStatus);assert.equal(result.after.period.income,expected.income);assert.equal(result.after.period.levelAward,expected.levelAward);assert.equal(result.after.period.expenses,expected.expenses);assert.equal(result.income.stageNetDollars,expected.netDollars);
});
for(const row of cashCases)test(`frozen exact cash settlement at stage ${row.level}`,()=>{
  const state=input();state.level=row.level;state.fundsDollars=row.before;Object.assign(state.period,{fromLevel:row.level,years:row.years,site:row.site});
  const result=plan(freeze(state));assert.equal(result.after.fundsDollars,row.after);assert.equal(result.income.stageNetDollars,row.net);
});
for(const row of refusals)test(`frozen application review context: ${row.id}`,()=>{
  const state=input();if(row.periodPatch)Object.assign(state.period,row.periodPatch);if(Object.hasOwn(row,"period"))state.period=row.period;if(Object.hasOwn(row,"level"))state.level=row.level;
  const before=structuredClone(state);assert.throws(()=>plan(freeze(state)),reason(row.reason));assert.deepEqual(state,before);
});
test("positive credit overflow refuses a plan while retaining the caller's funds and period",()=>{
  const state=input();state.fundsDollars="9223372036854775807";const before=structuredClone(state);assert.throws(()=>plan(state),reason("mechanic-money","fundsDollars"));assert.deepEqual(state,before);
  state.fundsDollars="9223372036854769807";assert.equal(plan(state).after.fundsDollars,"9223372036854775807");
  // The input fraction fits, but 6000 + 10^-18 has an oversized reduced numerator.
  state.fundsDollars="0.000000000000000001";assert.throws(()=>plan(state),reason("mechanic-money","fundsDollars"));
});
test("exact tiny fractions and stage-specific net income have no prestige bonus or upkeep debit",()=>{
  for(const prestige of [-7,25,100]){const state=input();state.prestige=prestige;state.fundsDollars="0.000000000000001";const result=plan(state);assert.equal(result.after.fundsDollars,"6000.000000000000001");assert.equal(result.after.prestige,prestige);assert.equal(result.costs.ordinaryAcquisitionDollars,"0");}
});
test("each next stage uses a fresh period; consumed references refuse rather than grant retrospective income",()=>{
  const first=plan(input()),again=input();again.period={...first.after.period};assert.throws(()=>plan(again),reason("mechanic-period-review","period.status"));
  again.level=first.after.level;assert.throws(()=>plan(again),reason("mechanic-period-review","period.fromLevel"));
  // Distinct IDs alone cannot authenticate distinct work: upstream history must.
});
test("complete successive stages compose the four frozen total incomes without spending the month bank",()=>{
  let state=input();for(const [level,,years]of stages){state.level=level;Object.assign(state.period,{id:"stage-"+(level+1),fromLevel:level,years,status:"completed",income:"outstanding",levelAward:"outstanding",expenses:"net-unsettled"});const result=plan(state);state={version:1,actorUuid:state.actorUuid,...structuredClone(result.after)};}
  assert.equal(state.level,3);assert.equal(state.fundsDollars,"127000.25");assert.equal(state.availableMonths,120);assert.equal(state.general,10);assert.equal(state.specific,7);assert.deepEqual(state.clock,{turn:2,phase:3});
});
test("plans and exported stage definitions are detached, deeply frozen and property-order stable",()=>{
  const state=input(),before=structuredClone(state),result=plan(state),reverse=Object.fromEntries(Object.entries(state).reverse());reverse.period=Object.fromEntries(Object.entries(state.period).reverse());reverse.clock=Object.fromEntries(Object.entries(state.clock).reverse());
  assert.equal(JSON.stringify(plan(reverse)),JSON.stringify(result));assert.deepEqual(state,before);state.period.id="other";state.clock.turn=99;assert.equal(result.before.period.id,"mechanic-period-a");assert.equal(result.after.clock.turn,2);
  const inspect=value=>{if(value&&typeof value==="object"){assert(Object.isFrozen(value));for(const child of Object.values(value))inspect(child);}};inspect(result);inspect(requirements);
});
test("null-prototype data records have the same admitted meaning",()=>{
  const state=Object.assign(Object.create(null),input());state.period=Object.assign(Object.create(null),state.period);state.clock=Object.assign(Object.create(null),state.clock);assert.deepEqual(plan(state),plan(input()));
});
for(const field of ["level","general","specific","availableMonths","prestige"])test(`whole-count admission for ${field}`,()=>{
  for(const value of [NaN,Infinity,-Infinity,-0,1.5,Number.MAX_SAFE_INTEGER+1,"1",null,undefined])assert.throws(()=>plan({...input(),[field]:value}),reason("mechanic-number",field));
});
test("reason fields identify wrong period, history and representation inputs without leaking their values",()=>{
  for(const [patch,field]of [[{actorUuid:"Actor.QRSTUVWXYZabcd34"},"period.actorUuid"],[{years:2},"period.years"],[{income:"already-paid"},"period.income"],[{levelAward:"uncertain"},"period.levelAward"],[{expenses:"separately-charged"},"period.expenses"]])assert.throws(()=>plan({...input(),period:{...input().period,...patch}}),error=>error.field===field);
  assert.throws(()=>plan({...input(),fundsDollars:"unparsed-private-input"}),error=>error.code==="mechanic-money"&&error.field==="fundsDollars"&&!error.message.includes("unparsed-private-input"));
});
test("only the selected closed version/identity/clock domain is admitted",()=>{
  assert.throws(()=>plan({...input(),version:2}),reason("mechanic-version"));
  for(const actorUuid of [null,1,{},Symbol("actor"),"Actor.short"])assert.throws(()=>plan({...input(),actorUuid}),reason("mechanic-identity","actorUuid"));
  for(const clock of [{turn:0,phase:1},{turn:1,phase:0},{turn:1,phase:6},{turn:1,phase:1,future:true}])assert.throws(()=>plan({...input(),clock}));
});
test("inert closed shapes reject getters, foreign prototypes and hidden fields without coercion",()=>{
  let reads=0;for(const key of ["period","clock","fundsDollars"]){const state=input();Object.defineProperty(state,key,{enumerable:true,get(){reads++;return null;}});assert.throws(()=>plan(state),reason("mechanic-data"));}
  const period=input();Object.defineProperty(period.period,"income",{enumerable:true,get(){reads++;return "outstanding";}});assert.throws(()=>plan(period),reason("mechanic-data","period"));
  for(const mutate of [s=>{s.extra=1;},s=>{delete s.clock;},s=>{s[Symbol("hidden")]=1;},s=>Object.defineProperty(s,"hidden",{value:1}),s=>Object.setPrototypeOf(s,{})]){const state=input();mutate(state);assert.throws(()=>plan(state),reason("mechanic-data"));}
  assert.equal(reads,0);
});
