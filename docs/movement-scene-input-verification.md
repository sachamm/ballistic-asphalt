# Movement scene inputs: recorded verification

The [scene-input checkpoints](movement-scene-input-checkpoints.md) compare the
existing normalized obstacle and effective road-zone arrays after gathering and
at ordinary Move/Preview consumers. They preserve planner fields, collection
ordering and pure formulas. This is normalized-input admission, not document
identity/revision validation or a complete collision/hazard read set.

## Identified source and checks

Source `e9a5e541231f5e8c14056c2545137bd23a62dcfe` has a verified 102-file system
archive and matching 320-entry / 299-file corresponding-source archive. System
SHA-256 is
`2607ea5dee5f6aa7984819df21b93ace74adb88bfc3a7277b892dc214618996a`;
source SHA-256 is
`d35740b0d74573252adf940040c9f53b61936008bcd7988b55f6e69bbffe4459`.
There is no version, channel, release or deployment change.

All 1,819 tests pass, including 97 new scene-input cases. Twenty changes cover
obstacle geometry/name/inclusion/order and zone geometry/effective kind/expiry/
inclusion/order at initial/final gather-return and consumer-return boundaries.
Eight Preview cases, detached-copy checks, fresh before-capture/handling-refresh
controls and unchanged-contribution cases remain distinct. An existing own-input
test injection now uses source UUID lookup stage and a once-only trigger, so
additional obstacle verification reads do not shift its intended boundary.

Independent engineering and motion source review approved the implementation
and limited contract. The required check reports six JSON files and 208 JavaScript
modules; the external prose check passes for 299 files at this source. Installed
core/model, 112 scalar projections/constraints and eight native Item DTO cases
remain passing. These checks do not certify complete source-rule outcomes.

## In-memory return-gap comparison

The exact prior `89399bd` module tree, fixture and license are extracted into an
ignored task `dist` directory: 88 files, archive SHA-256
`7f893c0ad93638cf0bf5171a089e66e92c78eaebc5d253ba3f867debc98a5930`.
Separate Node processes exercise old and new adapters. A fake scalar validator
queues another vehicle counter into the source's intended endpoint after final
preparation. The old adapter still spends one inch and moves Y=500 to 400 through
that new obstacle, recording three post-injection updates. The new adapter asks
for a fresh preview and leaves spent=0/Y=500 with zero post-injection updates or
dice and exact captured state equality. Each has one earlier handling write.

The captured state explicitly includes all four fixture Actors, all Tokens,
Drawings and the live encounter export. This probe uses a queued in-memory
working-state mutation and a fake field; it is neither an installed native field
nor an acknowledged native server update. The initial targeted test diagnostic
also remains retained: old Move lacked the new rejection, while old Preview
reached an incomplete fake graphic API. That Preview failure is not promoted as
a successful browser flow or a native race reproduction.

## Native fresh capture

The isolated `complete-plan` / `ba-p0-lab` runtime uses Foundry 14.370, Node
24.22.3 and Chromium 159.0.8154.6. Both 1280×900 GM/owner clients reload the exact
archive with cache disabled before ordinary browser cache behavior is restored.
All 102 installed file bytes match the source-bound system archive.

Sixteen actual requests alternate eight owner and eight GM actions. While final
gathering waits on a later participant, real acknowledged Token/Drawing APIs
change obstacle X/Y/angle/width/height/name, add or remove an obstacle, change
zone X/Y/angle/width/height/effective kind, or add/remove a zone. These updates
occur **before** synchronous scene capture. Each uses a separate read-only
preparation while the original command remains held. Exact acknowledged and
after-prepare Actor/Token/Drawing/encounter strings are retained and equal, with
zero traced updates/dice during that preparation. The expected scene frame
contains the changed contribution. The original command then completes with its
fresh planned budget and Token patch, with zero dice.
Successful commands still perform normal Actor/Token/encounter and, when present,
Drawing hazard-bookkeeping writes; these are not zero-write rejection windows.

These controls deliberately place geometry away from the path. They prove fresh
data capture and ordinary successful transport; they do not independently verify
Classic collision/hazard rules or demonstrate a native post-capture rejection.
Token document names, rather than nameplate visibility policy, participate.

## Fresh regressions and cleanup diagnosis

The own-input suite repeats twelve native fresh-capture controls, including the
disabled embedded Item effect. Geometry repeats 18 rejections and healthy
GM/owner controls. Participants repeat 13 rejections, a harmless-note completion,
healthy GM/owner requests and fresh handling-refresh control. Prepared state
repeats five accepted cases preserving acknowledged marker/trace/manoeuvre data.
Their prior handling writes and acknowledged injections stay separate from
post-release rejection windows: zero traced updates/dice and unchanged captured
fixture state. Chat receipts remain outside those update traces.

Token projection repeats eight owner parity controls, four GM scalar/grid cases,
two contact-boundary flips and the oil D1-to-D3 characterization. Its 23 unchanged
local guards, five completed held handlers, 24 narrow populated-error renders and
48 retained-note renders pass. These are bounded regressions, not a full browser,
normal-sheet, keyboard/zoom or human/AT acceptance matrix.

The first geometry run passed its movement assertions but retained two native
`#postNotification` null/hidden page errors during fixture chat cleanup, leaving
`completed:false`. Its raw result/log and old harness are preserved separately.
The task-only geometry and Token harnesses now use the existing bounded wait for
matching fixture chat nodes/animations, followed by a 150 ms post-cleanup error
observation. Both reruns have clean results. This is fixture sequencing, not a
runtime chat fix, a general chat fence or grounds to erase the failed run.

All six accepted native harnesses retain two-client baseline restoration for
original Actors, encounter, active/viewed scene, pause, targets and controls,
with probe documents/UI absent and no page errors. They record their bounded
chat presentation observations. Wrapper/hook/message removal is awaited cleanup,
not additional identity/absence certification.

## Scene reread measurements

The exact-archive benchmark retains four GM/owner groups for 12 vehicles/100
hazards and 48/400. Each of seven operation modes has 20 warm-ups and 200 measured
samples: 5,600 samples total, with 408 matching pre/post served-file observations.
Complete normalized inputs, outputs, source fixture data and both-client cleanup
records remain available. The inert checker validates recorded consistency;
independent executable replay and statistical review are separate checks.

Both independent reviewers replayed all four retained input/output pairs without
input mutation. Each matches plan SHA-256
`094251e49b14bd6fc8b1bb5bad1008c9c441101e7604d1d9997f2209293c24a4`.
They reconstructed fixture membership/order, checked within-size GM/owner equality,
source/archive/served-file hashes and recorded cleanup, and recomputed all sample
ranks. This reproduces alpha characterization, not independently derived source
outcomes or a reenactment of timing/cleanup observations.

| Audience / fixture | Gather p95 | Plan p95 | Preview-result p95 | Graphic submission p95 | Full-preview CPU p95 |
| --- | --- | --- | --- | --- | --- |
| GM 12/100 | 0.5 ms | 1.9 ms | 1.9 ms | 0.1 ms | 6.1 ms |
| Owner 12/100 | 1.1 ms | 1.9 ms | 1.9 ms | 0.1 ms | 3.5 ms |
| GM 48/400 | 1.9 ms | 7.5 ms | 7.4 ms | 0.1 ms | 13.3 ms |
| Owner 48/400 | 1.9 ms | 7.4 ms | 7.5 ms | 0.1 ms | 13.1 ms |

Plan/result columns take the greater p95 across fresh/reused normalized-input
modes. Full-preview p95 is higher than the prior `6f3fda4` observations. Scene
copying and verification add work, but independent operation timings cannot be
subtracted to establish an isolated cost or causal delta. No speedup is claimed.
Browser timer precision limits small samples. There is no application cache;
Foundry/browser are warm. Network/GPU/paint/cold-login/private-projection budgets
and complete P0 acceptance remain open. The native integer-pixel fixture center
is still 10.01 rather than intended 10 inches; replay uses saved input.

## Retained artifacts and limits

Raw task-only records remain outside Git in the isolated runtime directory:

| Artifact | SHA-256 |
| --- | --- |
| `scene-input-return-before-89399bd.json` | `862f93e3df0c9a069611416f0121f9eaf3a947a808487cd662038e81b9739164` |
| `scene-input-return-after-e9a5e54.json` | `b1d342444b2a6743473d755af4016ef13e517a3c08ad8752faa1f98a8a3d07b0` |
| `scene-input-fresh-live-after-e9a5e54-results.json` | `85d659fd668a4bb112fedd127700e432a2c566d2b1348633607180178e50dd8d` |
| `own-input-fresh-live-after-e9a5e54-results.json` | `24982ffa5d2a355d5a2aa131477634466479208e7ba1bfc81386582b5048cf42` |
| `movement-geometry-live-after-e9a5e54-results.json` | `f666f5c32e59b6b244d2f47309a0f1baf7eecfb4a28503cb1f66582967f9d23f` |
| `movement-participant-live-after-e9a5e54-results.json` | `bf9891162887e52cd91c77f60c8660f9497e28bd873dd1b7e6c3cabc211ccc52` |
| `movement-prepared-state-live-after-e9a5e54-results.json` | `520103e7925b464293767c15b57f8631cc62c7eaae37b26d53afd506870b42a1` |
| `token-position-live-after-e9a5e54-results.json` | `a3885c7b1052b152936e227443725a138343a6a9cda5ca8f1bf215d5ffd6eebb` |
| `browser-movement-e9a5e54.json` | `3a3eed925792e14b83a20ace84a17cf8c8dad31b01e98511b0c5f20c5c5ea09c` |

Equal normalized replacement documents, raw hazard bookkeeping and fields not
consumed by this planner remain outside the frame. Complete hazard/control-check
read sets, native update constraints, change-and-revert detection, mutations
after the final checkpoint/during writes, atomicity, recovery, privacy, source
conformance and full plan/UX gates remain open. Lower gather/draw exports do not
provide custom consumers with post-await admission.
