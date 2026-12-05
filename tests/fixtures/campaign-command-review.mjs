// SPDX-License-Identifier: GPL-3.0-only
// Prepared read-only review and async UI policy; no game-rule outcomes.
import {CAMPAIGN_REVIEW_CASES,CAMPAIGN_REVIEW_UI_CASES} from "./campaign-review.mjs";
import {COMMAND_SELECTION_INPUT,COMMAND_SELECTION_INITIAL,COMMAND_SELECTION_PENDING,COMMAND_SELECTION_MULTI_PENDING,COMMAND_SELECTION_INITIAL_TEXT,COMMAND_SELECTION_PENDING_TEXT,COMMAND_SELECTION_MULTI_PENDING_TEXT} from "./campaign-command-selection.mjs";
import {COMMAND_WRITER_SETTLED,COMMAND_WRITER_SETTLED_TEXT} from "./campaign-command-writer.mjs";
const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
export const COMMAND_REVIEW_CHOICE=freeze({...COMMAND_SELECTION_INPUT,recordKind:"commands"});
export const COMMAND_REVIEW_ROOTS=freeze({initial:COMMAND_SELECTION_INITIAL,pending:COMMAND_SELECTION_PENDING,multi:COMMAND_SELECTION_MULTI_PENDING,settled:COMMAND_WRITER_SETTLED});
export const COMMAND_REVIEW_TEXTS=freeze({initial:COMMAND_SELECTION_INITIAL_TEXT,pending:COMMAND_SELECTION_PENDING_TEXT,multi:COMMAND_SELECTION_MULTI_PENDING_TEXT,settled:COMMAND_WRITER_SETTLED_TEXT});
export const COMMAND_REVIEW_CASES=freeze([
 ...CAMPAIGN_REVIEW_CASES,
 {case:"unknown-record-kind",expected:"review-choice"},
 {case:"missing-record-kind",expected:"review-choice"},
 {case:"record-kind-coercion-refused",expected:"review-choice"},
 {case:"kind-aware-choice-accessors-refused",expected:"review-choice"},
 {case:"kind-aware-choice-extras-refused",expected:"review-choice"},
 {case:"settlement-kind-reads-only-settlement-flag",expected:"supported"},
 {case:"commands-kind-reads-only-command-flag",expected:"supported"},
 {case:"missing-selected-flag-never-falls-back",expected:"missing"},
 {case:"complete-original-request-metadata",expected:"verified-declared",originalStoreRevision:0,currentStoreRevision:1},
 {case:"bad-digest-retains-raw-no-projection",expected:"unsupported"},
 {case:"crypto-unavailable-retains-raw",expected:"unsupported"},
 {case:"crypto-rejected-retains-raw",expected:"unsupported"},
 {case:"empty-envelope-without-crypto",expected:"supported"},
 {case:"flag-changed-during-hash-retains-captured-text",expected:"captured"},
 {case:"storage-deleted-during-hash-retains-snapshot",expected:"captured"},
 {case:"storage-demoted-during-hash-retains-snapshot",expected:"captured"},
 {case:"actor-name-changed-during-hash-retains-label",expected:"captured"},
 {case:"recorded-requester-absent",expected:"retained-id"},
 {case:"current-gm-lost-during-hash",expected:"review-controller"},
 {case:"current-gm-reference-changed-during-hash",expected:"review-context"},
 {case:"world-changed-during-hash",expected:"review-context"},
 {case:"game-replaced-during-hash",expected:"review-context"},
 {case:"disconnected-during-hash",expected:"review-context"},
 {case:"sixty-four-requests-retained-in-order",expected:"supported",count:64},
 {case:"requester-renamed-during-hash-retains-label",expected:"captured"},
 {case:"requester-deleted-during-hash-retains-label",expected:"captured"},
 {case:"current-gm-loss-with-crypto-rejection",expected:"review-controller"},
 {case:"same-reference-supported-role-change-during-hash",expected:"captured"},
 {case:"inspection-admission-state-changed-during-hash",expected:"captured"}
]);
export const COMMAND_REVIEW_UI_CASES=freeze([
 ...CAMPAIGN_REVIEW_UI_CASES,
 "visible-settlement-default-and-explicit-command-choice",
 "kind-change-clears-prior-result-and-export",
 "kind-dom-change-without-input-refuses-old-download",
 "unknown-kind-associated-error-and-kind-focus",
 "immediate-export-clear-during-held-digest",
 "choice-change-during-held-digest-suppresses-completion",
 "newer-review-supersedes-older-held-digest-success",
 "older-digest-rejection-cannot-clear-newer-success",
 "newer-focus-during-held-digest-is-preserved",
 "same-input-blur-refocus-during-digest-is-preserved",
 "close-or-context-loss-during-digest-refuses-export",
 "command-request-metadata-escaped-and-wrapped",
 "command-raw-exact-download-and-surrogate-preservation",
 "new-kind-control-theme-focus-target-and-reflow",
 "immediate-progress-announcement-during-held-digest",
 "current-gm-reference-change-during-render-refuses-old-outcome",
 "world-change-during-render-refuses-old-outcome",
 "game-replacement-during-render-refuses-old-outcome",
 "invalid-kind-remains-blank-after-error-render-and-next-review"
]);
export const COMMAND_REVIEW_RENDER_CONTEXT_CASES=freeze(
 ["gm-reference","world","game"].flatMap(change=>["supported","missing","unsupported","empty"].map(outcome=>({change,outcome,expected:"refused"})))
);
