// SPDX-License-Identifier: GPL-3.0-only
// Prepared native eligibility policy; no new game-rule outcomes.
import {CAMPAIGN_REQUEST,CAMPAIGN_REQUEST_BINDING,CAMPAIGN_REQUEST_SUBJECT} from "./campaign-request.mjs";
const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export const REQUEST_ADMISSION_INPUT=CAMPAIGN_REQUEST;
export const REQUEST_ADMISSION_SUBJECT=CAMPAIGN_REQUEST_SUBJECT;
export const REQUEST_ADMISSION_BINDING=CAMPAIGN_REQUEST_BINDING;
export const REQUEST_ADMISSION_DIGEST="sha256-v1:d2f6121ff447866ce56db5d1babfccbd9f18be56ac0516fa436eaed1190df530";
export const REQUEST_ADMISSION_CASES=freeze([
 {case:"explicit-owner",expected:"eligible"},
 {case:"default-owner-without-subject-key",expected:"eligible"},
 {case:"explicit-owner-over-default-none",expected:"eligible"},
 {case:"explicit-none-over-default-owner",expected:"request-admission-permission"},
 {case:"root-explicit-inherit-over-default-owner",expected:"request-admission-permission"},
 {case:"root-default-inherit",expected:"request-admission-permission"},
 {case:"observer",expected:"request-admission-permission"},
 {case:"missing-ownership-default",expected:"request-admission-permission"},
 {case:"assistant-gm-subject",expected:"eligible"},
 {case:"gm-subject-with-no-actor-permission",expected:"eligible"},
 {case:"trusted-player-owner",expected:"eligible"},
 {case:"inactive-owner-subject",expected:"eligible"},
 {case:"missing-hook-subject",expected:"request-admission-subject"},
 {case:"uuid-instead-of-bare-subject",expected:"request-admission-subject"},
 {case:"coercible-hook-subject",expected:"request-admission-subject"},
 {case:"unknown-hook-subject",expected:"request-admission-subject"},
 {case:"banned-subject",expected:"request-admission-subject"},
 {case:"unsupported-subject-role",expected:"request-admission-subject"},
 {case:"inconsistent-subject-gm",expected:"request-admission-subject"},
 {case:"noncanonical-subject-uuid",expected:"request-admission-subject"},
 {case:"embedded-subject",expected:"request-admission-subject"},
 {case:"packed-subject",expected:"request-admission-subject"},
 {case:"foreign-world",expected:"request-admission-scope"},
 {case:"foreign-namespace",expected:"request-admission-scope"},
 {case:"foreign-storage",expected:"request-admission-scope"},
 {case:"absent-actor-entry",expected:"request-admission-scope"},
 {case:"foreign-calendar",expected:"request-admission-scope"},
 {case:"claimed-requester-extra",expected:"campaign-request-data"},
 {case:"claimed-author-extra",expected:"campaign-request-data"},
 {case:"bound-envelope-instead-of-request",expected:"campaign-request-data"},
 {case:"caller-provided-hash-extra",expected:"campaign-request-data"},
 {case:"request-accessor-not-invoked",expected:"campaign-request-data"},
 {case:"stale-revisions-remain-transition-duty",expected:"eligible"},
 {case:"unavailable-period-remains-transition-duty",expected:"eligible"},
 {case:"counterfeit-selection",expected:"command-selection-token"},
 {case:"v1-selection",expected:"command-selection-token"},
 {case:"immutable-detached-result",expected:"eligible"}
]);
export const REQUEST_ADMISSION_ASYNC_CASES=freeze([
 {case:"unchanged-digest-completion",expected:"eligible"},
 {case:"caller-request-mutated-during-hash",expected:"original-binding"},
 {case:"default-owner-role-changed-during-hash",expected:"request-admission-stale"},
 {case:"gm-role-four-to-three-during-hash",expected:"request-admission-stale"},
 {case:"subject-replaced-during-hash",expected:"request-admission-stale"},
 {case:"subject-deleted-during-hash",expected:"request-admission-stale"},
 {case:"permission-lost-during-hash",expected:"request-admission-stale"},
 {case:"selected-text-changed-during-hash",expected:"request-admission-stale"},
 {case:"world-unpaused-during-hash",expected:"request-admission-stale"},
 {case:"controller-changed-during-hash",expected:"request-admission-stale"},
 {case:"game-replaced-during-hash",expected:"request-admission-stale"},
 {case:"subject-name-or-active-changed-during-hash",expected:"eligible"},
 {case:"unrelated-user-changed-during-hash",expected:"eligible"},
 {case:"restored-subject-role-before-recapture",expected:"eligible"},
 {case:"crypto-unavailable",expected:"rejected"},
 {case:"crypto-falsy-rejection",expected:"rejected"}
]);
export const REQUEST_ADMISSION_FRESHNESS_CASES=freeze([
 {case:"original-token-current",expected:"current"},
 {case:"clone-token",expected:"request-admission-token"},
 {case:"selection-as-admission",expected:"request-admission-token"},
 {case:"different-genuine-selection",expected:"request-admission-token"},
 {case:"subject-role-changed-still-supported",expected:"request-admission-stale"},
 {case:"default-owner-subject-replaced",expected:"request-admission-stale"},
 {case:"subject-removed",expected:"request-admission-stale"},
 {case:"actor-permission-changed",expected:"request-admission-stale"},
 {case:"raw-store-changed",expected:"request-admission-stale"},
 {case:"requester-name-changed",expected:"current"},
 {case:"restored-read-set",expected:"current"},
 {case:"failure-does-not-consume-token",expected:"current"}
]);
