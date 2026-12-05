// SPDX-License-Identifier: GPL-3.0-only
// Original preimplementation store-policy expectations; no new rule oracles.
import {WORK_BINDING_FIXTURE as binding,WORK_CALENDAR_FIXTURE as calendarId} from "./campaign-work.mjs";
import {SETTLEMENT_INITIAL_FIXTURE,SETTLEMENT_PENDING_FIXTURE,SETTLEMENT_COMMITTED_FIXTURE,SETTLEMENT_PLAN_FIXTURE,SETTLEMENT_INTENT_FIXTURE} from "./campaign-settlement.mjs";
const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export const USER_STORE_CONTEXT=freeze({worldId:binding.worldId,namespaceId:binding.namespaceId,storageUserUuid:"User.NU5wyoRbnaYVDABp"});
export const USER_STORE_INITIAL=freeze({version:1,kind:"public-campaign-user-store-candidate",...USER_STORE_CONTEXT,informationMode:"public",status:"paused",revision:0,entries:[{actorUuid:binding.actorUuid,calendarId,settlement:SETTLEMENT_INITIAL_FIXTURE}]});
export const USER_STORE_PENDING=freeze({...USER_STORE_INITIAL,revision:1,entries:[{actorUuid:binding.actorUuid,calendarId,settlement:SETTLEMENT_PENDING_FIXTURE}]});
export const USER_STORE_SETTLED=freeze({...USER_STORE_INITIAL,revision:2,entries:[{actorUuid:binding.actorUuid,calendarId,settlement:SETTLEMENT_COMMITTED_FIXTURE}]});
export const USER_STORE_PROJECTIONS=freeze({prepared:{storeRevision:1,nestedStateRevision:0,nestedWorkRevision:1,fundsDollars:"0.25",level:-1,pending:1,receipts:0},settled:{storeRevision:2,nestedStateRevision:1,nestedWorkRevision:2,fundsDollars:"6000.25",level:0,pending:0,receipts:1}});
const nextPeriod={id:"mechanic-work-b",actorUuid:binding.actorUuid,fromLevel:0,years:2,site:"garage",work:"full-time",status:"completed",income:"outstanding",levelAward:"outstanding",expenses:"net-unsettled"};
const nextBefore={...SETTLEMENT_PLAN_FIXTURE.after,period:nextPeriod};
const nextPlan={version:1,procedureId:"character.mechanic-skill",scope:"mechanic-full-time-stage-candidate",actorUuid:binding.actorUuid,kind:"improve",before:nextBefore,
  after:{...nextBefore,level:1,fundsDollars:"22000.25",period:{...nextPeriod,status:"consumed",income:"settled",levelAward:"settled",expenses:"net-settled"}},
  costs:{general:0,specific:0,ordinaryAcquisitionDollars:"0",completedYears:2},income:{annualNetDollars:"8000",stageNetDollars:"16000"},random:[]};
const laterInitial={state:SETTLEMENT_INITIAL_FIXTURE.initial.state,work:{...SETTLEMENT_INITIAL_FIXTURE.initial.work,revision:2,periods:[...SETTLEMENT_INITIAL_FIXTURE.initial.work.periods,{...SETTLEMENT_INITIAL_FIXTURE.initial.work.periods[0],...nextPeriod,interval:{start:20,end:40}}]}};
const firstReceipt={intent:{...SETTLEMENT_INTENT_FIXTURE,expectedWorkRevision:2},plan:SETTLEMENT_PLAN_FIXTURE};
const nextPending={intent:{...SETTLEMENT_INTENT_FIXTURE,id:"mechanic-settlement-b",periodId:"mechanic-work-b",expectedStateRevision:1,expectedWorkRevision:3},plan:nextPlan};
const laterRecord={...SETTLEMENT_INITIAL_FIXTURE,initial:laterInitial,receipts:[firstReceipt],pending:nextPending};
export const USER_STORE_LATER_PENDING=freeze({...USER_STORE_INITIAL,revision:9,entries:[{actorUuid:binding.actorUuid,calendarId,settlement:laterRecord}]});
export const USER_STORE_LATER_SETTLED=freeze({...USER_STORE_INITIAL,revision:10,entries:[{actorUuid:binding.actorUuid,calendarId,settlement:{...laterRecord,receipts:[firstReceipt,nextPending],pending:null}}]});
export const USER_STORE_BOUNDARIES=freeze([
  {case:"matching-pending-stale-root-retry",expected:"pending"},
  {case:"matching-settled-stale-root-prepare",expected:"settled"},
  {case:"matching-settled-stale-root-commit",expected:"settled"},
  {case:"stale-pending-commit",expected:"user-store-revision"},
  {case:"stale-new-prepare",expected:"user-store-revision"},
  {case:"malformed-revision-on-matching-retry",expected:"user-store-number"},
  {case:"same-action-id-other-actor-prepare",expected:"user-store-id-reuse"},
  {case:"same-action-id-other-actor-commit",expected:"user-store-id-reuse"},
  {case:"new-action-other-actor-while-pending",expected:"user-store-pending"},
  {case:"old-settled-prepare-preserves-other-actor-pending",expected:"settled"},
  {case:"old-settled-commit-preserves-other-actor-pending",expected:"settled"},
  {case:"duplicate-action-id-across-retained-actors",expected:"user-store-id-reuse"},
  {case:"two-retained-pending-actors",expected:"user-store-pending"},
  {case:"tampered-unrelated-actor-before-matching-retry",expected:"settlement-plan"},
  {case:"duplicate-actor-entry",expected:"user-store-entry"},
  {case:"actor-not-enrolled",expected:"user-store-entry"},
  {case:"entries-at-capacity",count:16,expected:"admitted"},
  {case:"entries-over-capacity",count:17,expected:"user-store-capacity"},
  {case:"new-prepare-root-max-minus-one",expected:"user-store-revision-limit"},
  {case:"new-prepare-root-max-minus-two",expected:"prepared"},
  {case:"matching-pending-prepare-root-max-minus-one",expected:"pending"},
  {case:"pending-commit-root-max-minus-one",expected:"settled"},
  {case:"admit-pending-root-max",expected:"user-store-revision-limit"},
  {case:"matching-settled-root-max",expected:"settled"},
  {case:"new-prepare-on-complete-four-stage-actor",expected:"settlement-capacity"},
  {case:"matching-settled-on-complete-four-stage-actor",expected:"settled"},
  {case:"prepare-pending-fits-but-commit-text-does-not",expected:"user-store-text"},
  {case:"admit-pending-fits-but-commit-text-does-not",expected:"user-store-text"},
  {case:"oversized-root-text",length:262145,expected:"user-store-text"},
  {case:"wrong-storage-user",expected:"user-store-binding"},
  {case:"wrong-world",expected:"user-store-binding"},
  {case:"wrong-namespace",expected:"user-store-binding"},
  {case:"future-version",expected:"user-store-version"},
  {case:"duplicate-raw-version",expected:"user-store-canonical"},
  {case:"private-mode",expected:"user-store-mode"},
  {case:"ready-status",expected:"user-store-paused"}
]);
export const USER_STORE_TEXT_CASES=freeze([
  {case:"pending-and-commit-exactly-fit",pendingLength:262140,committedLength:262144,expected:"admitted"},
  {case:"pending-fits-commit-overflows",pendingLength:262141,committedLength:262145,expected:"user-store-text"},
  {case:"later-receipt-digit-carry-exactly-fits",pendingLength:262138,committedLength:262144,later:true,expected:"admitted"},
  {case:"later-receipt-digit-carry-overflows",pendingLength:262139,committedLength:262145,later:true,expected:"user-store-text"}
]);
// Fill declared, source-ineligible historical labels, without using store code.
// Exact ASCII padding exercises representation headroom, not work or wage truth.
export function preparedUserStoreText(targetLength,baseStore=USER_STORE_PENDING) {
  const store=structuredClone(baseStore),base=SETTLEMENT_INITIAL_FIXTURE;
  for(let n=1;n<=3;n++){
    const actorUuid=`Actor.Z${String(n).padStart(15,"0")}`,settlement=structuredClone(base);
    settlement.initial.state.binding.actorUuid=actorUuid;settlement.initial.work.binding.actorUuid=actorUuid;
    settlement.initial.work.revision=128;
    settlement.initial.work.periods=Array.from({length:128},(_,i)=>({...base.initial.work.periods[0],actorUuid,id:`history-${i}`,fromLevel:9,years:0,site:"u",work:"u",status:"u",income:"u",levelAward:"u",expenses:"u",interval:{start:i*2,end:i*2+1}}));
    store.entries.push({actorUuid,calendarId,settlement});
  }
  let remaining=targetLength-JSON.stringify(store).length;
  if(!Number.isSafeInteger(targetLength)||remaining<0)throw Error("Unsupported prepared text length");
  for(const entry of store.entries.slice(1))for(const period of entry.settlement.initial.work.periods)for(const key of ["site","work","status","income","levelAward","expenses","id"]){const growth=Math.min(remaining,(key==="id"?128:64)-period[key].length);period[key]+="x".repeat(growth);remaining-=growth;}
  if(remaining!==0||JSON.stringify(store).length!==targetLength)throw Error("Prepared text padding failed");
  return freeze(store);
}
