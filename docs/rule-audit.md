# Procedure audit starting point

The reviewed plan requires complete enumeration and independent source checking.
This file records the first bounded author pass. It does not freeze the full
Classic denominator or certify the profile. The existing external publication
ledger remains canonical; no replacement book inventory is introduced here.

## Source identity

The local Classic PDF has SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`.
Its 64 PDF pages have been structurally accounted for in the external library.
Rendered pages 7, 8 and 14 show matching printed page numbers. The publication
is identified as Classic 2014; its copyright page also lists 2015. That is a
printing-identification qualification, not evidence of a separate rules edition.
Physical printing reconciliation remains open.

## Candidate procedure records

| Stable ID | Inputs, choices and timing | Evidence / outstanding work |
| --- | --- | --- |
| `movement.phase-distance` | Speed magnitude, turn and phase; no die or discretionary phase choice. Distances use tabletop inches. | All 61 printed five-mph rows independently checked against p. 7; 30 intermediate cases replace an explicit half-entry with a quarter. The other 30 intermediate cases retain a documented interpolation interpretation pending source clarification. |
| `collision.ram-dice` | Nonnegative relative collision speed; produces a damage formula before the actual damage roll. | All 61 printed p. 7 ram entries independently checked against the helper. Above-300 relative speeds and exact in-between collision-speed selection need their own p. 19 oracle. |
| `movement.reverse-eligibility` | Family, signed speed, powered limit, prior direction and completed stop interval; player declares speed before motion. | p. 14 author pass distinguishes clock magnitude from powered eligibility and cycle pushing. Existing schedule tests do not complete this workflow's certification. |
| `movement.phase-order` | Participating vehicles/pedestrians, current speed, reflex information, unspent increments and the entitled player's timing choice. | p. 8 grants a timing choice on equal vehicle speeds to the higher-reflex driver and permits alternating one-inch increments. Current equal-speed permissiveness and faster-car completion need explicit source-derived choice/interrupt fixtures. Do not replace discretion with an unconditional higher-reflex-first rule. |
| `handling.control-threshold` | Speed band, post-difficulty handling floored at −6; no die for safe/automatic loss, one actual d6 for a numeric threshold. | All 420 printed p. 10 cells independently approved. Service previously consumed an unnecessary control die for safe and automatic loss; corrected after the oracle was agreed. Below-five and between-band speed extensions remain interpretation domains. |
| `handling.crash-speed-modifier` | Current speed; signed additive modifier supplied to a separately rolled crash procedure. | All 30 printed p. 10 modifiers independently approved at both band edges. This does not certify crash outcome mapping or speed quantization outside the bands. |

The original numeric fixture is `tests/fixtures/classic-2014-motion.mjs`.
`tests/classic-motion-oracle.test.mjs` is separate from the alpha-characterization
suite. Its metadata includes profile, source hash/pages, harness version,
initial timing/units, absence of decisions/randomness, author check and independent
review identity. The independent review agent approved all 61 printed numeric
rows on December 3, 2026 with the stated matching PDF hash. It separately confirmed
the signed schedule property for all 121 supported magnitudes. This is an agent
review, not a human referee or gameplay session. The reviewer qualified the
intermediate-speed interpretation; tests now separate the 30 clear half-entry
cases from 30 interpolation cases. Those unresolved cases block an unqualified
whole-procedure conformance claim.
No production rule was modified to force this fixture to pass.

Phase-distance interactions selected for further review: speed changes at phase
boundaries, reverse travel, fractional moves, one-maneuver allowance, pending
crashes, equal-speed choices and high-speed alternating increments. Ram-dice
interactions: collision type, mass bands, speed rounding, opposing ram faces,
shared interior damage and control hazards. These lists are audit obligations,
not tests already run for every interaction.

## Coverage accounting

The candidate set above is not the denominator for Classic or any chapter.
Certified procedures: none claimed by this pass. The finite printed outcomes for
two procedures have independent agent signoff; procedure-wide domains, eligibility,
timing interactions and applicable interpretations remain separate open gates.
Publication-section review and playable procedure coverage remain separate.
Unacquired publications remain unresolved-source buckets without invented counts.

## Conditional control-dice correction

The second independent oracle covers p. 10's complete printed handling grid and
speed modifier column. The fixture predates the production correction and uses
complete rows entered from the rendered page, independently of the compressed
production table. An independent source reviewer approved all 420 cells, all 30
band bounds and all 30 modifiers. An engineering reviewer then approved the small
requirement/check extraction and conditional service roll; 311 focused rules and
workflow tests passed independently.

`controlRequirement` returns the deterministic handling/threshold before any die
request. Safe and unavoidable-loss cells no longer consume a fictitious control
die. Numeric cells consume one d6; crashes, follow-ups and direction remain their
own required decisions. The feedback test formerly expecting a control die in an
automatic-loss case was intentionally corrected to the source-derived behavior.
Numeric thresholds and persisted condition values are unchanged. Newly resolved
actions have corrected random transcripts; old outcomes are not rerolled, and no
historical deterministic replay guarantee is introduced by this change.

Actual Foundry 14.370 rolls in the disposable world produced: safe `[]`; numeric
`[1d6=5]`; unavoidable loss `[2d6=10, 2d6=7, 1d6=6]` for crash, follow-up and
direction, with no preceding control die. These were observed dice, not prescribed
successes. Raw transcript: task runtime `control-dice-live-results.json`.
