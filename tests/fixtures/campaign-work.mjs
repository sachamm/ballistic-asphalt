// SPDX-License-Identifier: GPL-3.0-only
// Declared history-policy fixtures before a register implementation; not rule outcomes.
import {CAMPAIGN_BINDING_FIXTURE} from "./campaign-state.mjs";
export const WORK_BINDING_FIXTURE=CAMPAIGN_BINDING_FIXTURE;
export const WORK_CALENDAR_FIXTURE="original-calendar-a";
export const WORK_PERIOD_FIXTURE=Object.freeze({id:"mechanic-work-a",kind:"mechanic-stage-claim",issuerId:"NU5wyoRbnaYVDABp",actorUuid:"Actor.ABCDEFGHIJKLMN12",calendarId:WORK_CALENDAR_FIXTURE,
  fromLevel:-1,years:1,site:"arena",work:"full-time",status:"completed",income:"outstanding",levelAward:"outstanding",expenses:"net-unsettled",interval:Object.freeze({start:10,end:20})});
export const WORK_REGISTRY_FIXTURE=Object.freeze({version:1,kind:"campaign-work-candidate",binding:WORK_BINDING_FIXTURE,calendarId:WORK_CALENDAR_FIXTURE,informationMode:"public",status:"paused",revision:0,periods:Object.freeze([])});
export const WORK_RETAINED_FIXTURE=Object.freeze({...WORK_REGISTRY_FIXTURE,revision:1,periods:Object.freeze([WORK_PERIOD_FIXTURE])});
// Each independent interval case starts with WORK_RETAINED_FIXTURE, expectedRevision 1.
export const WORK_INSERTION_CASES=Object.freeze([
  {id:"adjacent-after",start:20,end:30,expected:"added"},
  {id:"adjacent-before",start:0,end:10,expected:"added"},
  {id:"overlap-inside",start:12,end:18,expected:"work-overlap-review"},
  {id:"overlap-left",start:5,end:15,expected:"work-overlap-review"},
  {id:"overlap-right",start:15,end:25,expected:"work-overlap-review"},
  {id:"contains-existing",start:0,end:30,expected:"work-overlap-review"},
  {id:"fresh-id-same-interval",start:10,end:20,expected:"work-overlap-review"}
].map(Object.freeze));
export const WORK_REGISTRATION_CASES=Object.freeze([
  {case:"matching-retry",expectedRevision:1,expected:"matching"},
  {case:"matching-stale-retry",expectedRevision:0,expected:"matching"},
  {case:"changed-content-reuse",expectedRevision:1,expected:"work-id-reuse"},
  {case:"fresh-stale-revision",expectedRevision:0,expected:"work-revision"},
  {case:"paid-overlap",expectedRevision:1,expected:"work-overlap-review"},
  {case:"matching-at-capacity",expectedRevision:0,expected:"matching"},
  {case:"new-at-capacity",expectedRevision:128,expected:"work-capacity"},
  {case:"matching-at-max-revision",expectedRevision:0,expected:"matching"},
  {case:"new-at-max-revision",expectedRevision:9007199254740991,expected:"work-revision-limit"},
  {case:"overlapping-retained-history",expectedRevision:1,expected:"work-overlap-review"}
].map(Object.freeze));
