# Movement-order checkpoints: recorded verification

The [participant contract](movement-participant-checkpoints.md) checks ordered
membership, canonical references and freshly derived movement contributions at
ordinary Move/Preview preparation boundaries. It adds to the
[source geometry checkpoints](movement-geometry-verification.md), without closing
general read sets or atomicity.

## Identified archive and source checks

Source `1cc172a45b2e82a9dfb12181e4e091d543708a51` has a verified 101-file system
archive and 309-entry / 288-file corresponding-source archive. System SHA-256 is
`14b311266684e9c01e2ec1c75c32ddb9365b358423f26cedf7dfb7cea55307c3`;
source SHA-256 is
`99be3428450447140dd798068b99068abe6c73f767a941d9a15c7b30a8a75872`.
This is internal verification; no version, channel, release or deployment changes.

All 1,536 tests pass, including 93 new participant characterizations. They cover
vehicle contribution changes at gather/consumer-return boundaries; pedestrian
pace, health, operation, on-foot state, spent movement, firing, prone state,
armor and skill changes; reference/presence/inclusion changes; unsupported included
graphs; same-phase membership and phase changes; duplicates and unchanged skipped
entries; exact nonfinite comparison; unrelated-note and fresh-refresh controls;
and detached conditions including unknown nested fields. These do not constitute
new source-rule outcomes or general malformed-record approval.

The required check reports six JSON files and 203 JavaScript modules. Installed
model/template, 112 scalar-position, constrained-field and tiny-angle checks pass.
The original-prose check passes for 288 files at this source commit. Independent
engineering and motion source review approved the bounded implementation.
Pure rule modules, formulas and normalized snapshot fields remain unchanged.
Cloning conditions removes the alias; it does not verify subsequent freshness.

## Native order race and checkpoint results

The isolated `complete-plan` / `ba-p0-lab` runtime uses Foundry 14.370, Node
24.22.3 and Chromium 159.0.8154.6, with separate GM/owner clients at 1280×900.
Installed archive bytes are checked and both clients reload with cache disabled
before restoring normal browser cache behavior.

The earlier `dcd9fe6` archive receives an actual owner Move request for a vehicle
at speed 10. The harness initializes earlier participant B at speed zero, then
pauses final gathering at later participant C's UUID lookup, after B's contribution
has been sampled. It acknowledges B's update to speed 20 with remaining movement,
without changing source geometry or encounter data. Releasing the resolver still
completes the acting vehicle's move with expenditure 1. One derived handling write
precedes the pause; three observed writes follow release: Actor budget, Token
placement and encounter Setting. No dice are rolled. This is a stale-order
characterization of the existing application, not an independently sourced rule
oracle.

The new archive records 13 held rejections: ten Moves (two actual owner speed
changes and eight direct GM remaining/restored/destroyed/name cases), two GM
Previews and one lower-stage preparation. All have exact post-injection fixture
Actor/Token/Drawing/encounter JSON equality and zero observed post-release updates
or dice. Early cases have zero prior resolver writes; final Move cases have one
earlier derived handling write. Traces are resolving-GM local
Actor/Item/Token/Setting/Drawing hooks and exclude the acknowledged injection and
ChatMessage writes. This is not a zero-write claim for an entire final-stage
action.

A held Move with an unrelated participant note change completes normally. Two
actual healthy GM/owner requests complete at X=150/Y=400 with expenditure 1.
A handling-refresh hook changing B from speed zero to 5 is acknowledged and the
fresh final capture also completes. The new checkpoints do not pin those fresh
inputs to the old preflight.

Direct execute/Preview/prepare promises settle before observation. Owner requests
wait for authenticated terminal messages with author/action/payload retained.
Both client baselines restore Actor/encounter/active-and-viewed-scene/pause/
targets/controls state and show probe documents/UI/globals absent. There are no
page errors in the accepted runs. Wrapper/hook/message removals are awaited
harness cleanup actions, not additional identity or absence proofs.

Native cases cover gathering boundaries and the named vehicle fields above.
Consumer-return, missing/replaced references, pedestrians, duplicates and metadata
are focused-adapter evidence here. Existing Actor/Setting update hooks already
invalidate native Previews; earlier order/membership rejection does not establish
a newly gained native Preview veto.

## Cleanup diagnostic

An initial old-archive run produced a late Foundry chat-notification `hidden`
null-element error in its console after its raw JSON had already finalized as
`completed:true` with `errors:[]`. That record is superseded as clean evidence;
both its JSON and console remain retained. It is not relabeled as an earlier
recorded failure or used as zero-error proof.

The harness now waits 500 ms, polls its matching chat nodes/animations to settle
before deleting fixture messages, and observes 150 ms after cleanup before
finalization. Accepted old/new runs report zero matching hidden nodes or active
animations and have clean console/result records. This is a bounded cleanup
observation, not a runtime chat fix or durable presentation fence.

## Fresh regressions and browser benchmark

Both fresh regressions pass: all 18 geometry rejections and healthy controls;
eight exact owner projection endpoints/patches, four GM geometry controls, both
contact transitions and oil difficulty 1→3; 23 local guards, five completed held
Preview handlers, 24 error/ring renders and 48 long-note renders. Both clients'
cleanups pass and both output logs contain one completed JSON result without
errors. The general 72-cell sheet matrix, human/AT and animation-on tests are not
repeated here.

The archive-bound benchmark repeats the four GM/owner groups at 12 vehicles/100
known hazards and 48/400. Twenty warm-ups and 200 samples per seven operation/input
modes yield 5,600 raw samples. All four retained projected inputs reproduce their
version 2 outputs. The inert metadata checker passes separately; it is not
executable or source-conformance approval.

The table reports the largest observed p95 across each operation's fresh/reused
normalized-input modes, rounded to one decimal millisecond. Raw p50/p95 values and
samples are retained.

| Fixture/client | Gather | Pure plan | Pure preview | CPU graphic | Full preview |
| --- | ---: | ---: | ---: | ---: | ---: |
| 12/100 GM | 0.2 | 1.9 | 1.9 | 0.1 | 3.1 |
| 12/100 owner | 0.4 | 2.9 | 1.9 | 0.1 | 2.2 |
| 48/400 GM | 0.6 | 7.6 | 7.6 | 0.1 | 8.2 |
| 48/400 owner | 0.6 | 7.5 | 7.7 | 0.1 | 8.1 |

Hardware is the same Intel Core i7-14700KF with 34,117,865,472 reported memory
bytes. All 404 served-file observations match: 101 files × two clients ×
before/after. Both baselines restore, with no page, postflight or cleanup errors.
These public legacy-alpha warm-document measurements do not show a uniform
speedup or establish cold-cache, network, GPU/paint, private-projection or complete
performance-matrix results. Generated Token IDs and array ordering differ across
archives; raw input-byte identity is not claimed.

## Retained evidence and limits

Raw files live under
`C:/Users/sacha/Projects/runtime/foundry/development/ballistic-asphalt/complete-plan`:

| File | SHA-256 |
| --- | --- |
| `movement-participant-live-before-dcd9fe6-results.json` | `93af484daa8788a8268a01fb5a5109890b3c83c8a40fe447492c1912830365a3` |
| `movement-participant-live-after-1cc172a-results.json` | `32c418be8c087f9e1a7c7d0a1fe2b11bcf1a72c61ca0b3aba453f2362d1e6823` |
| `movement-geometry-live-after-1cc172a-results.json` | `dbf785d77a122ad4cdeaba955ec0ffaff9ac9a59b01a76f565667ddc5e8db168` |
| `token-position-live-after-1cc172a-results.json` | `b0a7c257bb296470c23ce9b84f21b7928ae15f1b38de3851b1681d2b49f22759` |
| `browser-movement-1cc172a.json` | `3bbd010bda8be1c6e7866057bafb89e3632a636fb32ac5b1caf7d8bea109e1de` |
| `build-movement-participant-harness.mjs` | `3a8e417d2e9f6019d54df5aae3169f13b2ab75f69859a4c42efe206d202ceedc` |
| `movement-participant-body.txt` | `6ee7bdb03a4ca19fb4ee3f396019a81f8706d14fe5f36c1e58a2454310d77b9b` |

Independent engineering and motion native review matched the archive/install/
source bytes, before/after barriers, write attribution, controls and cleanup.
Independent engineering and motion regression/benchmark review reproduced the native
contact/oil calculations and all four retained version 2 benchmark outputs
without mutation, recomputed all 5,600 sample ranks and 404 served-file hashes,
matched source fingerprints and every table cell, and verified controls, render
counts and both client cleanups. The new inputs have the same normalized shape
and sorted fixture content as the prior archive after accounting for generated
IDs and collection ordering; each run replays its own retained bytes. Observed
benchmark outputs agree across these identified runs, without establishing a
uniform speedup.

Current equality does not detect change-and-revert histories. Own Actor, driver,
equipment, conditions freshness, obstacles, hazards and wider scene/native read
sets remain open. Geometry and contributions can still change during later Actor
writes. Native constraints, crash/later-special placement, durable recovery,
atomicity, privacy, source conformance and complete P0/P3 gates remain outside this
approval.
