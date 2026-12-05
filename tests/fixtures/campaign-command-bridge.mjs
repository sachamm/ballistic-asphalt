// SPDX-License-Identifier: GPL-3.0-only
// Prepared transport and lifecycle policy; no new Mechanic rule outcomes.
import {COORDINATOR_INITIAL,COORDINATOR_PENDING,COORDINATOR_SETTLED,COORDINATOR_PENDING_TEXT,COORDINATOR_SETTLED_TEXT,COORDINATOR_REQUEST,COORDINATOR_SUBJECT,COORDINATOR_BINDING,COORDINATOR_DIGEST} from "./campaign-command-coordinator.mjs";
export const BRIDGE_INITIAL=COORDINATOR_INITIAL;
export const BRIDGE_PENDING=COORDINATOR_PENDING;
export const BRIDGE_SETTLED=COORDINATOR_SETTLED;
export const BRIDGE_PENDING_TEXT=COORDINATOR_PENDING_TEXT;
export const BRIDGE_SETTLED_TEXT=COORDINATOR_SETTLED_TEXT;
export const BRIDGE_REQUEST=COORDINATOR_REQUEST;
export const BRIDGE_SUBJECT=COORDINATOR_SUBJECT;
export const BRIDGE_BINDING=COORDINATOR_BINDING;
export const BRIDGE_DIGEST=COORDINATOR_DIGEST;
export const BRIDGE_GM_SUBJECT="NU5wyoRbnaYVDABp";
export const BRIDGE_GM_BINDING=Object.freeze({...BRIDGE_BINDING,requesterId:BRIDGE_GM_SUBJECT});
// Independently computed with Node SHA-256 over the declared full binding,
// before bridge implementation; no runtime digest/planner supplies expectations.
export const BRIDGE_GM_DIGEST="sha256-v1:4b5cf1127352f384adfd0e9a89efda2aa915a9ff00f159658412b0c7d5b6a713";
const gmText=text=>text.replaceAll(`"requesterId":"${BRIDGE_SUBJECT}"`,`"requesterId":"${BRIDGE_GM_SUBJECT}"`).replace(BRIDGE_DIGEST,BRIDGE_GM_DIGEST);
export const BRIDGE_GM_PENDING_TEXT=gmText(BRIDGE_PENDING_TEXT);
export const BRIDGE_GM_SETTLED_TEXT=gmText(BRIDGE_SETTLED_TEXT);
export const BRIDGE_DIAGNOSTIC_CODES=Object.freeze([
 "campaign-request-data","campaign-request-version","campaign-request-identity","campaign-request-number","campaign-request-text","campaign-request-canonical","campaign-request-reuse",
 "request-admission-subject","request-admission-scope","request-admission-permission","request-admission-stale","request-admission-token",
 "campaign-coordinator-busy","campaign-coordinator-closed","command-writer-result","command-writer-selection","command-writer-closed","command-selection-stale","command-store-digest"
]);
export const COMMAND_BRIDGE_CASES=Object.freeze([
 {case:"module-import-does-not-attach",expected:"no-handler"},
 {case:"factory-registers-one-handler",expected:"same-bridge"},
 {case:"old-selection-alias-retrieves-same-bridge",expected:"same-bridge"},
 {case:"drained-factory-cannot-reattach",expected:"closed"},
 {case:"new-bridge-refuses-closed-coordinator",expected:"closed"},
 {case:"factory-refuses-counterfeit-selection",expected:"refused"},
 {case:"factory-refuses-observer",expected:"refused"},
 {case:"factory-refuses-missing-hook-api",expected:"refused"},
 {case:"foreign-flag-ignored",calls:0,attempts:0},
 {case:"legacy-command-ignored",calls:0,attempts:0},
 {case:"missing-request-ignored",calls:0,attempts:0},
 {case:"present-empty-request-refused",calls:0,expected:"refused-open"},
 {case:"malformed-request-refused",calls:0,expected:"refused-open"},
 {case:"claimed-requester-field-refused",calls:0,expected:"refused-open"},
 {case:"owner-hook-two-writes",calls:2,expected:"settled"},
 {case:"gm-hook-owner-author-uses-gm",calls:2,expected:"gm-binding"},
 {case:"owner-hook-gm-author-uses-owner",calls:2,expected:"owner-binding"},
 {case:"message-author-getter-is-not-read",calls:2,expected:"settled"},
 {case:"later-request-mutation-cannot-redirect",calls:2,expected:"original-binding"},
 {case:"invalid-hook-subject-refused",calls:0,expected:"refused-open"},
 {case:"missing-hook-subject-refused",calls:0,expected:"refused-open"},
 {case:"nonowner-hook-subject-refused",calls:0,expected:"refused-open"},
 {case:"cloned-message-ignored",calls:0,attempts:0},
 {case:"foreign-collection-message-ignored",calls:0,attempts:0},
 {case:"wrong-message-uuid-ignored",calls:0,attempts:0},
 {case:"embedded-or-compendium-message-ignored",calls:0,attempts:0},
 {case:"concurrent-request-refused-as-busy",calls:2,expected:"first-settled"},
 {case:"exact-later-duplicate-is-zero-write",calls:2,expected:"two-settled"},
 {case:"changed-later-duplicate-refused",calls:2,expected:"original-settled"},
 {case:"other-subject-later-duplicate-refused",calls:2,expected:"original-settled"},
 {case:"drain-during-admission-detaches-and-waits",calls:0,expected:"closed"},
 {case:"reentrant-drain-before-admission-await",calls:0,expected:"closed"},
 {case:"drain-during-prepare-posthash-retains-pending",calls:1,expected:"pending-closed"},
 {case:"drain-during-commit-prehash-retains-pending",calls:1,expected:"pending-closed"},
 {case:"drain-during-commit-posthash-can-settle",calls:2,expected:"settled-closed"},
 {case:"prepare-cancellation-detaches",calls:1,expected:"initial-uncertain-closed"},
 {case:"commit-applied-rejection-detaches",calls:2,expected:"settled-uncertain-closed"},
 {case:"initial-falsy-refusal-is-handled",calls:0,expected:"refused-open"},
 {case:"postprepare-falsy-refusal-detaches",calls:1,expected:"pending-closed"},
 {case:"initial-subject-drift-can-remain-attached",calls:0,expected:"refused-open"},
 {case:"stale-retained-selection-detaches",calls:0,expected:"closed"},
 {case:"replaced-game-detaches-old-bridge",calls:0,expected:"closed"},
 {case:"captured-old-callback-after-drain-is-inert",calls:0,expected:"closed"},
 {case:"drain-detaches-captured-hook-registry",calls:0,expected:"closed"},
 {case:"attempt-capacity-closes-and-waits",expected:"closed-no-rollover"},
 {case:"error-code-getter-is-not-invoked",calls:0,expected:"handled-refusal"},
 {case:"diagnostic-snapshots-are-bounded-detached-frozen",expected:"no-store-or-request"},
 {case:"new-bridge-stale-known-alias-refuses-before-register",calls:0,setupCalls:1,expected:"no-handler"},
 {case:"old-bridge-factory-observes-replaced-game",calls:0,expected:"closed"},
 {case:"diagnostic-reflection-proxy-is-handled",calls:0,expected:"handled-refusal"},
 {case:"diagnostic-code-domain-omits-arbitrary-values",calls:0,expected:"known-literals-only"},
 {case:"completion-order-counts-are-explicit",calls:2,expected:"older-finishes-last"},
 {case:"foreign-messages-do-not-consume-attempt-capacity",calls:0,expected:"capacity-unchanged"}
].map(Object.freeze));
export const BRIDGE_TEARDOWN_REVIEW_CASES=Object.freeze([
 {case:"descriptor-trap-drain-joins-current-job",calls:0,expected:"handled-closed"},
 {case:"throwing-off-joins-held-job-before-rejecting",calls:0,expected:"original-error-closed-attached"},
 {case:"off-reentry-reuses-published-drain",calls:0,expected:"one-detach-same-promise"}
].map(Object.freeze));
