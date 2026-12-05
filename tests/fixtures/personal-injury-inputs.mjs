// SPDX-License-Identifier: GPL-3.0-only
// Prepared local UI intent policy; no new damage or protection outcomes.
export const PERSONAL_INJURY_INPUT_CASES=Object.freeze([
 {case:"injurePerson-only-consumes-injuryAmount",expected:"scoped"},
 {case:"kind-and-aim-do-not-hide-required-amount",expected:"scoped"},
 {case:"blank-amount",submits:0,requests:0,expected:"injury-input"},
 {case:"native-incomplete-amount",submits:0,requests:0,expected:"injury-input"},
 {case:"negative-amount",submits:0,requests:0,expected:"injury-input"},
 {case:"fractional-amount",submits:0,requests:0,expected:"injury-input"},
 {case:"replaced-incomplete-control",submits:0,requests:0,expected:"injury-input"},
 {case:"explicit-zero",payloadAmount:0,expected:"submitted"},
 {case:"positive-amount",payloadAmount:5,expected:"submitted"},
 {case:"kind-and-bypass-payload-preserved",expected:"submitted"},
 {case:"payload-amount-replaced-by-validated-control",expected:"submitted"},
 {case:"current-associated-error-focus",expected:"focused"},
 {case:"missing-control",submits:0,requests:0,expected:"fallback"},
 {case:"disabled-control",submits:0,requests:0,expected:"fallback"},
 {case:"edit-clears-only-injury-error",expected:"retained-sibling"},
 {case:"invalid-injury-does-not-block-unrelated-action",expected:"submitted"},
 {case:"invalid-injury-does-not-block-close",expected:"closed"},
 {case:"draft-during-held-render",expected:"current-draft"},
 {case:"amount-during-held-save",expected:"captured-original"},
 {case:"programmatic-amount-change-during-held-save",expected:"captured-original"},
 {case:"older-injury-error-does-not-refocus-newer-action",expected:"current-action"},
 {case:"hidden-error-fallback",expected:"notified"},
 {case:"disconnected-error-fallback",expected:"notified"},
 {case:"unassociated-error-fallback",expected:"notified"},
 {case:"save-failure-retains-notification",expected:"notified"},
 {case:"request-failure-retains-notification",expected:"notified"},
 {case:"ownership-loss-hides-error",expected:"unavailable"}
].map(Object.freeze));
export const PERSONAL_INJURY_KIND_READOUT_CASES=Object.freeze([
 {case:"kind-readout-all-five-labels",expected:"current-label"},
 {case:"kind-readout-initial-cache-and-notes-scroll",expected:"seeded-current"},
 {case:"kind-readout-follows-current-projection",expected:"current-label"},
 {case:"kind-readout-keeps-newer-held-choice",expected:"current-label"},
 {case:"kind-readout-readonly-or-unsupported-projection",expected:"authoritative-label"},
 {case:"kind-readout-unknown-or-empty-choice",expected:"choose-prompt"}
].map(Object.freeze));
export const PERSONAL_INJURY_KIND_LABELS=Object.freeze([
 {value:"ordinary",label:"Ordinary injury"},
 {value:"impact",label:"Fall / collision"},
 {value:"environmentalFire",label:"One turn of oil / building fire"},
 {value:"vehicleFire",label:"One turn of vehicle fire"},
 {value:"flamethrower",label:"Flame-weapon hit"}
].map(Object.freeze));
