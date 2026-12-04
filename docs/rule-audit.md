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
| `movement.phase-distance` | Speed magnitude, turn and phase; no die or discretionary phase choice. Distances use tabletop inches. | All 61 printed five-mph rows on p. 7 entered independently of the production generator; 60 intermediate 2.5-mph cases use p. 8's fractional instruction. Author checked; independent checker pending. |
| `collision.ram-dice` | Nonnegative relative collision speed; produces a damage formula before the actual damage roll. | All 61 printed p. 7 ram entries checked against the helper. Above-300 relative speeds and exact in-between collision-speed selection need their own p. 19 oracle. |
| `movement.reverse-eligibility` | Family, signed speed, powered limit, prior direction and completed stop interval; player declares speed before motion. | p. 14 author pass distinguishes clock magnitude from powered eligibility and cycle pushing. Existing schedule tests do not complete this workflow's certification. |
| `movement.phase-order` | Participating vehicles/pedestrians, current speed, reflex information, unspent increments and the entitled player's timing choice. | p. 8 grants a timing choice on equal vehicle speeds to the higher-reflex driver and permits alternating one-inch increments. Current equal-speed permissiveness and faster-car completion need explicit source-derived choice/interrupt fixtures. Do not replace discretion with an unconditional higher-reflex-first rule. |

The original numeric fixture is `tests/fixtures/classic-2014-motion.mjs`.
`tests/classic-motion-oracle.test.mjs` is separate from the alpha-characterization
suite. Its metadata includes profile, source hash/pages, harness version,
initial timing/units, absence of decisions/randomness, author check and an empty
independent-checker slot. Independent review is pending even when tests pass.
No production rule was modified to force this fixture to pass.

Phase-distance interactions selected for further review: speed changes at phase
boundaries, reverse travel, fractional moves, one-maneuver allowance, pending
crashes, equal-speed choices and high-speed alternating increments. Ram-dice
interactions: collision type, mass bands, speed rounding, opposing ram faces,
shared interior damage and control hazards. These lists are audit obligations,
not tests already run for every interaction.

## Coverage accounting

The candidate set above is not the denominator for Classic or any chapter.
Certified procedures: none claimed by this pass. Candidate numeric oracles cover
two finite-table procedures; neither has an independent referee signature yet.
Publication-section review and playable procedure coverage remain separate.
Unacquired publications remain unresolved-source buckets without invented counts.
