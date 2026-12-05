// SPDX-License-Identifier: GPL-3.0-only
// Original preimplementation selection-policy data, not authenticated game history.
import {WORK_BINDING_FIXTURE as binding,WORK_CALENDAR_FIXTURE as calendarId} from "./campaign-work.mjs";
const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export const REGISTRY_POINTER_FIXTURE=freeze({version:1,kind:"public-campaign-registry-pointer-candidate",worldId:binding.worldId,controllerUserId:"NU5wyoRbnaYVDABp",namespaceId:binding.namespaceId,registryUuid:"JournalEntry.ABCDabcd12345678",informationMode:"public",status:"paused"});
export const CAMPAIGN_REGISTRY_FIXTURE=freeze({version:1,kind:"public-campaign-registry-candidate",worldId:binding.worldId,namespaceId:binding.namespaceId,registryUuid:"JournalEntry.ABCDabcd12345678",informationMode:"public",status:"paused",revision:0,entries:[{actorUuid:binding.actorUuid,calendarId,settlementJournalUuid:"JournalEntry.EFGHefgh12345678"}]});
export const REGISTRY_CODEC_CASES=freeze([
  {case:"wrong-world",expected:"registry-binding"},
  {case:"wrong-controller",expected:"registry-binding"},
  {case:"wrong-registry-uuid",expected:"registry-binding"},
  {case:"duplicate-actor",expected:"registry-entry"},
  {case:"duplicate-settlement-journal",expected:"registry-entry"},
  {case:"entry-points-to-registry",expected:"registry-entry"},
  {case:"future-version",expected:"registry-version"},
  {case:"duplicate-raw-version",expected:"registry-canonical"},
  {case:"private-mode",expected:"registry-mode"},
  {case:"ready-status",expected:"registry-paused"},
  {case:"wrong-namespace",expected:"registry-binding"},
  {case:"entries-at-capacity",count:64,expected:"admitted"},
  {case:"entries-over-capacity",count:65,expected:"registry-capacity"},
  {case:"maximum-safe-revision",revision:9007199254740991,expected:"admitted"},
  {case:"negative-zero-revision",expected:"registry-number"},
  {case:"oversized-pointer-text",length:4097,expected:"registry-text"},
  {case:"oversized-registry-text",length:131073,expected:"registry-text"}
]);
export const REGISTRY_SELECTION_CASES=freeze([
  {case:"valid-paused-selection",expected:"selected"},
  {case:"non-gm-resolver",expected:"registry-controller"},
  {case:"different-active-gm",expected:"registry-controller"},
  {case:"unpaused-world",expected:"registry-paused"},
  {case:"active-encounter",expected:"registry-paused"},
  {case:"missing-pointer",expected:"registry-unavailable"},
  {case:"missing-selected-journal",expected:"registry-unavailable"},
  {case:"missing-registry-text",expected:"registry-unavailable"},
  {case:"missing-settlement-journal",expected:"registry-unavailable"},
  {case:"missing-settlement-text",expected:"registry-unavailable"},
  {case:"mismatched-settlement-binding",expected:"campaign-binding"},
  {case:"mismatched-settlement-calendar",expected:"work-calendar"},
  {case:"non-gm-journal-owner",expected:"registry-ownership"},
  {case:"unknown-journal-owner",expected:"registry-ownership"},
  {case:"unsupported-registry-ownership-level",expected:"registry-ownership"},
  {case:"unsupported-settlement-ownership-level",expected:"registry-ownership"},
  {case:"actor-not-enrolled",expected:"registry-entry"},
  {case:"missing-actor",expected:"registry-unavailable"},
  {case:"non-driver-actor",expected:"registry-actor"},
  {case:"changed-controller-after-selection",expected:"registry-stale"},
  {case:"changed-pause-after-selection",expected:"registry-stale"},
  {case:"changed-encounter-after-selection",expected:"registry-stale"},
  {case:"changed-pointer-after-selection",expected:"registry-stale"},
  {case:"changed-registry-after-selection",expected:"registry-stale"},
  {case:"changed-actor-after-selection",expected:"registry-stale"},
  {case:"changed-settlement-after-selection",expected:"registry-stale"},
  {case:"counterfeit-selection-token",expected:"registry-selection"},
  {case:"unchanged-selection-token",expected:"selected"},
  {case:"changed-explicit-journal-owner-role-after-selection",expected:"registry-stale"},
  {case:"replaced-canonical-document-after-selection",expected:"registry-stale"},
  {case:"changed-registry-ownership-after-selection",expected:"registry-stale"},
  {case:"changed-settlement-ownership-after-selection",expected:"registry-stale"},
  {case:"embedded-registry-identity",expected:"registry-document"},
  {case:"embedded-actor-identity",expected:"registry-document"},
  {case:"embedded-settlement-identity",expected:"registry-document"},
  {case:"restored-dependency-before-recheck",expected:"selected"}
]);
