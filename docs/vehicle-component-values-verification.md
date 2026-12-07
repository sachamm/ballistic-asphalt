# Selected component numeric audit

Coordinator-owned #9 slice, 7 December 2026. No production file changed and no
numeric discrepancy was found. The [prepared contract](vehicle-component-values-contract.md)
defines the exact source domain and exclusions. This record does not close the
broader equipment audit or certify catalogue, profile or native workflows.

## Source and code checks

Independent reviewer `/root/review_upgrade_evidence` approved the literal fixture
and selected arithmetic after reading the six original source pages, before the
comparison tests were authored. Source/fixture commit:
`a506a1f48e60a03d33cc390d63b1397a31a72929`. Fixture SHA-256:
`b5c9dd1fa356d4a4518afa376f11a13c772253a18d5650028dbf4735fc31d0eb`.

All 49 focused tests passed: one scope/shape check, twenty listed component rows,
three frame increments, ten aerodynamic increments, five front reinforcement
increments and ten car wheelguard cases. Three overweight guards were rejected
with the expected construction-limit error. The static actuator accounting case
does not pretend an unconfigured actuator is a legal installed pair. Unknown
durability values, other defaults and operational effects are not source asserts.

The full task-branch suite passed all 3,555 tests. It starts from main `8d0c9f6`,
without unmerged PR #58 and its seventy planner tests. Required source checks,
external Classic twelve-word prose comparison and installed-core model/template
validation passed. These are ordinary Node/core checks, not a new multiplayer
Foundry test. Existing native evidence remains attached to its actual input.

## Identified package replay

The clean comparison candidate is
`c76dadbc85ba78c80280a8888fc846ccfefe5050`. The project's unchanged packaging script
produced the internal install ZIP and matching corresponding-source ZIP:

| Artifact | SHA-256 |
| --- | --- |
| Install | `2123ac7493635b665c4d3ada4fd7eefb676b7704e2e1387a9395ea552dd060f5` |
| Corresponding source | `034a2cedc54963a7083fd0994536acd729bf0ac65a25b81bd56c226fe0c94af2` |

All 131 install entries matched the identified Git commit, corresponding source
and fresh extracted install bytes. Both archives passed ZIP integrity checks.
The frozen fixture matched its approved checksum in the source archive. The
forty-nine focused tests passed against the extracted install modules, using the
source-archive test and fixture. Only the two module-import paths were redirected;
assertions and fixture bytes were unchanged. The source test SHA-256 is
`0bf1283761144c85acfd3ea8a3fa97ee0cbea7a8d223603b31f0ace0cc776827`.

The install checksum is identical to the earlier unchanged runtime payload;
this audit does not create new runtime behavior or silently include PR #58.
All package files, extraction, scripts and logs are retained outside Git in
`C:\Users\sacha\Projects\runtime\foundry\development\ballistic-asphalt\9-component-values-audit\evidence`.
No server, browser, User Data or world was launched or modified for this audit.
Reference files/renders remain only in the external reference library.

## Remaining gates

The broader #9 communications, special-action, source/operating-rule and catalogue
obligations remain open. The selected integral car-material and medium-cycle
frame cases do not settle all construction domains, refit prices, rounding,
eligibility, crew assignments, interception, destruction or encounter timing.
No source inventory mapping, denominator, release, compatibility or human/AT
acceptance changes. Final exact-head independent review and current CI are
recorded on the PR; subsequent integration must retain the live queue gates.
