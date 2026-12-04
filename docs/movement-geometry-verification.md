# Source geometry checkpoints: recorded verification

The [checkpoint contract](movement-geometry-checkpoints.md) rejects stale source
geometry at the ordinary Move/Preview preparation boundaries. It preserves the
earlier [pixel projection correction](token-position-verification.md). These are
local equality checks, not a complete read set or atomic execution.

## Source, archive and focused checks

Source `dcd9fe64b75db3a0d421cf4b1089aee5ac33c39b` has a verified 101-file system
archive and 306-entry / 285-file matching corresponding-source archive. System
SHA-256 is
`c83d58ab47326dafb1f4d710996b7258590018b302d8ec6f0eebfbdbde73caa4`;
source SHA-256 is
`2aa2a5b24ab3ea57f171262d089eac27e7360d7b231ae16b314059878310d7f4`.
This is internal verification, with no version, channel, release or deployment
change.

The required check reports six JSON files and 202 JavaScript modules. All 1,443
tests pass. Fifty new adapter cases cover eight captured fields at early/final
gather and consumer-return boundaries for Move, gather/return boundaries for
Preview, fresh capture/handling-refresh rebuilding and ignoring interpolated
display properties. The fields are saved X/Y/rotation/width/height, scene ID and
numeric grid size/distance. Installed-core model/template and 112 scalar-position,
constraint and non-idempotent-angle checks pass. The original-prose check passes
for 285 files at this source commit. No source-rule outcome is added.

Independent engineering and motion source review approved the scoped checks.
The pure planner and normalized snapshot shape are unchanged. A new capture
after handling refresh remains allowed; this does not pin the final plan to the
first preflight. Exported gathering/drawing stages are not independently fenced
consumers.

## Native before and after

The isolated `complete-plan` / `ba-p0-lab` runtime uses Foundry 14.370, Node
24.22.3 and Chromium 159.0.8154.6, with separate GM/owner clients at 1280×900.
The harness matches installed bytes to the identified archive and reloads both
clients with cache disabled before restoring normal cache behavior.

On the earlier `d99a8e1` archive, an actual owner Move request pauses at the
self-participant Actor lookup after the final source Token geometry capture.
An external Token update is acknowledged, moving X from 150 to 250. Releasing the
resolver completes movement at stale X=150, overwriting that acknowledged change.
One derived handling write precedes the pause; three observed writes follow
release: Actor movement state, Token placement and encounter Setting. No dice
are rolled. An earlier direct-GM reproduction is separately retained.

The checkpoint archive has 18 held cases:

- Fourteen direct GM Move cases change saved X, Y, rotation, width, height, grid
  size or grid distance at early/final participant-gather boundaries.
- Two actual owner Move requests change X at the same early/final boundaries.
- Two GM Preview cases change X or grid distance during gathering.

All reject with the new position/size/scene reason. Every post-injection fixture
snapshot is byte-equal after resolution, with zero observed post-release update
attempts or dice. The snapshot includes complete fixture Actor/Token/Drawing
records, the encounter and scene grid. The trace observes resolving-GM
Actor/Item/Token/Setting/Drawing hooks; the acknowledged external injection is
excluded before resetting the observation window. Early Move cases have zero
prior resolver writes; final cases have exactly one earlier derived handling
write. This is not a zero-write claim for the entire final-stage action.

Direct service promises are awaited to settlement. Owner requests wait for their
authenticated terminal message, with author/payload retained. Held wrappers are
released and settled before cleanup. Two healthy actual GM/owner requests still
complete at X=150/Y=400 with expenditure 1. Both clients restore original Actor,
encounter, active/viewed scene, pause, targets and controls state, and remove all
probe documents/globals. There are no page errors.

Native Preview previously rejected actual Token/scene changes through generation
invalidation. The new geometry reason occurs earlier here; these cases do not
establish a newly gained native Preview veto. Native coverage has seven mutable
geometry fields; scene identity and consumer-return microtask boundaries are
focused-adapter evidence only. This is not a native animation-on test.

## Projection regression and current performance

The complete earlier projection harness passes on this archive: eight exact
owner-sheet endpoints/patches, four GM grid/dimension/direction controls, both
rounding contact transitions and oil difficulty 1→3. Twenty-three local guards,
five completed held Preview handlers, 24 error/ring renders and 48 long-note
renders also pass, with both original client cleanups. It does not rerun the
general 72-cell sheet matrix or human/AT checks.

The archive-bound browser harness repeats all four GM/owner groups at 12
vehicles/100 known hazards and 48/400, with 20 warm-ups and 200 samples per seven
operation/input modes: 5,600 samples. All four retained projected inputs replay
as version 2 plans. The inert metadata checker passes; it remains a consistency
checker, not executable or source-conformance approval.

The table gives the largest observed p95 across an operation's fresh/reused
normalized-input modes, rounded to one decimal millisecond. Raw p50/p95 and all
samples remain retained.

| Fixture/client | Gather | Pure plan | Pure preview | CPU graphic | Full preview |
| --- | ---: | ---: | ---: | ---: | ---: |
| 12/100 GM | 0.2 | 1.9 | 1.9 | 0.1 | 2.2 |
| 12/100 owner | 0.3 | 1.9 | 1.9 | 0.1 | 2.2 |
| 48/400 GM | 0.5 | 7.6 | 7.4 | 0.1 | 8.1 |
| 48/400 owner | 0.5 | 7.4 | 7.5 | 0.1 | 7.9 |

Hardware is the same Intel Core i7-14700KF with 34,117,865,472 reported memory
bytes. Both clients' 101 served files match before/after measurement: 404 file
observations. Both benchmark baselines restore, with no page, postflight or
cleanup errors. These are public legacy-alpha warm-document measurements, with
no application movement cache. They do not establish cold-cache, network, GPU,
paint latency, private-projection or full performance-matrix results.

## Evidence and remaining limits

Raw files are retained under
`C:/Users/sacha/Projects/runtime/foundry/development/ballistic-asphalt/complete-plan`:

| File | SHA-256 |
| --- | --- |
| `movement-geometry-live-before-d99a8e1-results.json` | `0009408add9fcbf606c34c597d59bf68ec051f94ce92c15fba96bd66c5ee1c72` |
| `movement-geometry-live-after-dcd9fe6-results.json` | `8ccb6b3fd24a63345dd105cd596afb354d58a04137f961901313638d5032fa20` |
| `token-position-live-after-dcd9fe6-results.json` | `6db55f1122a222cd692e77b39856745b1469a41e6c195d7f287c3423514e0a04` |
| `browser-movement-dcd9fe6.json` | `e067791e9e8d6e67f0f90eb3d9bd6f67bcb93e1c379775ab8907254878db9b5a` |
| `build-movement-geometry-harness.mjs` | `8132ef930b25f377ceb7ceb58392cef09f2ef1dfee9e035dd0350da3d2d96b6c` |
| `movement-geometry-body.txt` | `bd109f0a829f9f8a1c602e8becec20c55a07c139701cf50a35b3b273b4581e5b` |

Independent engineering and motion artifact review matched all archive, committed
source and installed bytes, verified the before/after native barriers, prior-HC
versus post-release attribution, authenticated owner completion and cleanup.
Both independently replayed the fresh native contact/oil inputs and all four
retained version 2 benchmark plans without mutation, checked every p50/p95 and
table cell against 5,600 raw samples, and recomputed all 404 served-file hashes.
Projection controls, held handlers, render counts, source fingerprints and both
client cleanups match. All 42 pure rule modules remain unchanged. The new raw
inputs differ from the earlier archive in generated Token IDs and collection
ordering; each run reproduces its own retained input, and observed plans agree.
Cleanup flags verify the recorded documents/UI/globals and restored state;
message/hook/wrapper removals are awaited harness actions, not additional
identity or absence proofs.

The checkpoints detect current inequality, not changes which revert between
checks. Actor/local-state, obstacle, zone, schema and wider scene read sets remain
open. Geometry can still change during/after the subsequent asynchronous Actor
update. Native wall/bounds/region/history constraints, crash/later-special
placement, atomicity, durable recovery, source conformance and full P0/P3 gates
remain outside this approval.
