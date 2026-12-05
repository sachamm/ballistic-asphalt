// SPDX-License-Identifier: GPL-3.0-only
// Original preimplementation integration-policy expectations, not new rule oracles.
import {CAMPAIGN_STATE_FIXTURE} from "./campaign-state.mjs";
import {WORK_RETAINED_FIXTURE} from "./campaign-work.mjs";
const freeze=value=>{if(value&&typeof value==="object"){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
export const SETTLEMENT_INITIAL_FIXTURE=freeze({version:1,kind:"campaign-settlement-candidate",initial:{state:CAMPAIGN_STATE_FIXTURE,work:WORK_RETAINED_FIXTURE},receipts:[],pending:null});
export const SETTLEMENT_INTENT_FIXTURE=freeze({id:"mechanic-settlement-a",requesterId:"NU5wyoRbnaYVDABp",periodId:"mechanic-work-a",expectedStateRevision:0,expectedWorkRevision:1});
export const SETTLEMENT_PROJECTIONS=freeze({
  prepared:{disposition:"prepared",receiptCount:0,pendingId:"mechanic-settlement-a",stateRevision:0,workRevision:1,fundsDollars:"0.25",mechanicLevel:-1,periodStatus:"completed"},
  settled:{disposition:"settled",receiptCount:1,pendingId:null,stateRevision:1,workRevision:2,fundsDollars:"6000.25",mechanicLevel:0,periodStatus:"consumed"}
});
export const SETTLEMENT_RESOURCE_AFTER=freeze({...CAMPAIGN_STATE_FIXTURE.resources,fundsDollars:"6000.25",skills:CAMPAIGN_STATE_FIXTURE.resources.skills.map(row=>row.key==="mechanic"?{key:"mechanic",level:0}:row)});
export const SETTLEMENT_PERIOD_AFTER=freeze({...WORK_RETAINED_FIXTURE.periods[0],status:"consumed",income:"settled",levelAward:"settled",expenses:"net-settled"});
const beforePeriod={id:"mechanic-work-a",actorUuid:"Actor.ABCDEFGHIJKLMN12",fromLevel:-1,years:1,site:"arena",work:"full-time",status:"completed",income:"outstanding",levelAward:"outstanding",expenses:"net-unsettled"};
const before={level:-1,fundsDollars:"0.25",general:10,specific:0,availableMonths:120,prestige:5,clock:{turn:2,phase:3},period:beforePeriod};
export const SETTLEMENT_PLAN_FIXTURE=freeze({version:1,procedureId:"character.mechanic-skill",scope:"mechanic-full-time-stage-candidate",actorUuid:"Actor.ABCDEFGHIJKLMN12",kind:"learn",before,
  after:{...before,level:0,fundsDollars:"6000.25",period:{...beforePeriod,status:"consumed",income:"settled",levelAward:"settled",expenses:"net-settled"}},
  costs:{general:0,specific:0,ordinaryAcquisitionDollars:"0",completedYears:1},income:{annualNetDollars:"6000",stageNetDollars:"6000"},random:[]});
export const SETTLEMENT_PENDING_FIXTURE=freeze({...SETTLEMENT_INITIAL_FIXTURE,pending:{intent:SETTLEMENT_INTENT_FIXTURE,plan:SETTLEMENT_PLAN_FIXTURE}});
export const SETTLEMENT_COMMITTED_FIXTURE=freeze({...SETTLEMENT_INITIAL_FIXTURE,receipts:[{intent:SETTLEMENT_INTENT_FIXTURE,plan:SETTLEMENT_PLAN_FIXTURE}],pending:null});
export const SETTLEMENT_CAPACITY_FIXTURE=freeze({periods:[
  {...WORK_RETAINED_FIXTURE.periods[0],id:"stage-0",fromLevel:-1,years:1,interval:{start:0,end:10}},
  {...WORK_RETAINED_FIXTURE.periods[0],id:"stage-1",fromLevel:0,years:2,interval:{start:10,end:20}},
  {...WORK_RETAINED_FIXTURE.periods[0],id:"stage-2",fromLevel:1,years:3,interval:{start:20,end:30}},
  {...WORK_RETAINED_FIXTURE.periods[0],id:"stage-3",fromLevel:2,years:5,interval:{start:30,end:40}}
],initialWorkRevision:4,expectedStateRevision:4,expectedWorkRevision:8,expectedFundsDollars:"127000.25",expectedLevel:3});
export const SETTLEMENT_BOUNDARIES=freeze([
  {case:"matching-pending-retry",expected:"pending"},
  {case:"matching-settled-prepare",expected:"settled"},
  {case:"matching-settled-commit",expected:"settled"},
  {case:"changed-requester-reuse",expected:"settlement-id-reuse"},
  {case:"changed-period-reuse",expected:"settlement-id-reuse"},
  {case:"changed-revision-reuse",expected:"settlement-id-reuse"},
  {case:"new-action-while-pending",expected:"settlement-pending"},
  {case:"stale-new-state-revision",expected:"settlement-revision"},
  {case:"stale-new-work-revision",expected:"settlement-revision"},
  {case:"new-id-for-consumed-period",expected:"mechanic-period-review"},
  {case:"commit-without-intent",expected:"settlement-no-pending"},
  {case:"tampered-stored-plan",expected:"settlement-plan"},
  {case:"resource-revision-at-max",expected:"settlement-revision-limit"},
  {case:"work-revision-at-max",expected:"settlement-revision-limit"},
  {case:"new-at-capacity",expected:"settlement-capacity"},
  {case:"matching-at-capacity",expected:"settled"}
]);
export const SETTLEMENT_CHAIN_BOUNDARIES=freeze([
  {case:"duplicate-receipt-id",expected:"settlement-id-reuse"},
  {case:"receipt-pending-duplicate-id",expected:"settlement-id-reuse"},
  {case:"reordered-receipts",expected:"settlement-revision"},
  {case:"missing-prefix",expected:"settlement-revision"},
  {case:"pending-stale-derived-base",expected:"settlement-revision"},
  {case:"tampered-later-receipt-retry-earlier",expected:"settlement-plan"},
  {case:"tampered-pending-retry-earlier",expected:"settlement-plan"},
  {case:"settled-prepare-preserves-other-pending",expected:"settled"},
  {case:"settled-commit-preserves-other-pending",expected:"settled"}
]);
