// SPDX-License-Identifier: GPL-3.0-only
// Prepared integration policy, rebinding existing original synthetic outcomes.
import {COMMAND_WRITER_PENDING_TEXT,COMMAND_WRITER_SETTLED_TEXT,COMMAND_WRITER_INITIAL,COMMAND_WRITER_DIGEST} from "./campaign-command-writer.mjs";
import {REQUEST_ADMISSION_INPUT,REQUEST_ADMISSION_SUBJECT,REQUEST_ADMISSION_BINDING,REQUEST_ADMISSION_DIGEST} from "./campaign-request-admission.mjs";
const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export const ELIGIBLE_WRITER_INITIAL=COMMAND_WRITER_INITIAL;
export const ELIGIBLE_WRITER_REQUEST=REQUEST_ADMISSION_INPUT;
export const ELIGIBLE_WRITER_SUBJECT=REQUEST_ADMISSION_SUBJECT;
export const ELIGIBLE_WRITER_BINDING=REQUEST_ADMISSION_BINDING;
export const ELIGIBLE_WRITER_DIGEST=REQUEST_ADMISSION_DIGEST;
const rebind=text=>text.replaceAll('"mechanic-settlement-a"','"mechanic-request-a"').replaceAll('"requesterId":"NU5wyoRbnaYVDABp"','"requesterId":"aBlwivwKw60eagRF"').replace(COMMAND_WRITER_DIGEST,REQUEST_ADMISSION_DIGEST);
export const ELIGIBLE_WRITER_PENDING_TEXT=rebind(COMMAND_WRITER_PENDING_TEXT);
export const ELIGIBLE_WRITER_SETTLED_TEXT=rebind(COMMAND_WRITER_SETTLED_TEXT);
export const ELIGIBLE_WRITER_PENDING=freeze(JSON.parse(ELIGIBLE_WRITER_PENDING_TEXT));
export const ELIGIBLE_WRITER_SETTLED=freeze(JSON.parse(ELIGIBLE_WRITER_SETTLED_TEXT));
export const ELIGIBLE_WRITER_CASES=freeze([
 {case:"healthy-original-owner-prepare-commit",nativeCalls:2,expected:"acknowledged"},
 {case:"matching-pending-noop",nativeCalls:0,expected:"pending"},
 {case:"matching-settled-prepare-noop",nativeCalls:0,expected:"settled"},
 {case:"matching-settled-commit-noop",nativeCalls:0,expected:"settled"},
 {case:"plain-binding-instead-of-token",nativeCalls:0,expected:"request-admission-token"},
 {case:"clone-token",nativeCalls:0,expected:"request-admission-token"},
 {case:"missing-token",nativeCalls:0,expected:"request-admission-token"},
 {case:"selection-instead-of-token",nativeCalls:0,expected:"request-admission-token"},
 {case:"different-genuine-selection-token",nativeCalls:0,expected:"request-admission-token"},
 {case:"old-token-after-prepare",additionalNativeCalls:0,expected:"request-admission-token"},
 {case:"invalid-token-does-not-close-current-session",nativeCalls:0,expected:"open"},
 {case:"default-owner-role-changed-at-entry",nativeCalls:0,expected:"closed"},
 {case:"default-owner-replaced-at-entry",nativeCalls:0,expected:"closed"},
 {case:"ownership-changed-at-entry",nativeCalls:0,expected:"closed"},
 {case:"subject-role-changed-during-new-request-hash",nativeCalls:0,expected:"closed"},
 {case:"subject-replaced-during-encoding-hash",nativeCalls:0,expected:"closed"},
 {case:"subject-role-changed-during-noop-hash",nativeCalls:0,expected:"closed"},
 {case:"drain-during-encoding-hash",nativeCalls:0,expected:"closed"},
 {case:"drain-during-noop-hash",nativeCalls:0,expected:"closed"},
 {case:"declared-call-busy-during-guarded-hash",additionalNativeCalls:0,expected:"command-writer-busy"},
 {case:"guarded-call-busy-during-declared-hash",additionalNativeCalls:0,expected:"command-writer-busy"},
 {case:"declared-prepare-fresh-admission-guarded-commit",nativeCalls:2,expected:"acknowledged"},
 {case:"pre-write-crypto-rejection",nativeCalls:0,expected:"open"},
 {case:"native-cancellation",nativeCalls:1,expected:"uncertain"},
 {case:"native-applied-then-rejected",nativeCalls:1,expected:"uncertain"},
 {case:"native-wrong-reference",nativeCalls:1,expected:"uncertain"},
 {case:"subject-role-changed-at-native-fulfillment",nativeCalls:1,expected:"uncertain"},
 {case:"subject-replaced-at-native-fulfillment",nativeCalls:1,expected:"uncertain"},
 {case:"ownership-lost-at-native-fulfillment",nativeCalls:1,expected:"uncertain"},
 {case:"unexpected-post-write-raw-text",nativeCalls:1,expected:"uncertain"},
 {case:"held-post-write-digest-drain",nativeCalls:1,expected:"acknowledged-closed"},
 {case:"subject-role-changed-during-post-write-digest",nativeCalls:1,expected:"uncertain"},
 {case:"same-role-default-owner-replaced-during-post-write-digest",nativeCalls:1,expected:"uncertain"},
 {case:"post-write-crypto-falsy-rejection",nativeCalls:1,expected:"uncertain"},
 {case:"closed-session-cannot-reopen-with-fresh-token",additionalNativeCalls:0,expected:"same-closed-session"},
 {case:"new-genuine-same-scope-token-cannot-refresh-session",additionalNativeCalls:0,expected:"request-admission-token"},
 {case:"guarded-result-contains-original-binding-digest",expected:"immutable"},
 {case:"declared-result-shape-unchanged",expected:"compatible"}
]);
export const ELIGIBILITY_ADVANCEMENT_CASES=freeze([
 {case:"expected-pending-text",expected:"advanced"},
 {case:"original-binding-digest-unchanged",expected:"advanced"},
 {case:"old-admission-stays-unchanged",expected:"advanced"},
 {case:"counterfeit-admission",expected:"request-admission-token"},
 {case:"wrong-expected-text",expected:"command-selection-stale"},
 {case:"nontext-expected-text",expected:"command-selection-stale"},
 {case:"subject-role-changed-before-post-write-hash",expected:"request-admission-stale"},
 {case:"subject-replaced-before-post-write-hash",expected:"request-admission-stale"},
 {case:"subject-deleted-before-post-write-hash",expected:"request-admission-stale"},
 {case:"permission-lost-before-post-write-hash",expected:"request-admission-stale"},
 {case:"current-ownership-accessor-before-post-write-hash",expected:"request-admission-stale"},
 {case:"current-actor-replaced-before-post-write-hash",expected:"request-admission-stale"},
 {case:"non-first-actor-changed",expected:"command-selection-stale"},
 {case:"subject-role-changed-during-post-write-hash",expected:"request-admission-stale"},
 {case:"same-role-default-owner-replaced-during-post-write-hash",expected:"request-admission-stale"},
 {case:"raw-text-changed-during-post-write-hash",expected:"command-selection-stale"},
 {case:"bad-saved-digest",expected:"command-store-digest"},
 {case:"crypto-rejection",expected:"rejected"},
 {case:"restored-subject-role-before-observation",expected:"advanced"},
 {case:"subject-display-or-active-change",expected:"advanced"},
 {case:"helper-performs-no-write",expected:"advanced"}
]);
