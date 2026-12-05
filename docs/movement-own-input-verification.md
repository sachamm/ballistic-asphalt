# Own movement inputs: recorded verification

The [input checkpoints](movement-own-input-checkpoints.md) compare the vehicle's
normalized planner inputs after gathering and at ordinary Move/Preview consumers.
This is structural application admission, with explicit data-shape limits, rather
than a raw revision fence or a complete read set.

## Identified source and archive

Source `6f3fda4222663912e4d0f11fd2acc3a8dfea848d` has a verified 102-file system
archive and matching 317-entry / 296-file corresponding-source archive. System
SHA-256 is
`c1bda73c982b0b7e1a485a6865919c9c32ef561e10837c47f3051afd78171921`;
source SHA-256 is
`33fce40f2db3594724ee9782b74dd84c34463519f12c7e9321031d8c80d01d0b`.
No version, channel, release or deployment changes.

All 1,722 tests pass: 140 new own-input/admission cases and 42 native-DTO shape
cases supplement the previous 1,540. The required check reports six JSON files
and 207 JavaScript modules; the external prose comparison passes for 296 files.
Both independent engineering and motion reviewers approve the source correction
and its working-data contract.

The focused cases distinguish gather-return and consumer-return boundaries,
initial and final Move preparation, Preview, before-capture/handling-refresh
controls, detached expectations, supported changes, unchanged inputs and
unsupported shapes. Descriptor-only copying preserves undefined/nonfinite/signed
zero/own-key distinctions and literal method-like keys without delegation.
Accessors are not invoked; unsupported loaded data is preserved by stopping.
An older-phase reset is deliberately normalized, so it can mask raw reset-field
changes. Driver identity/skill and tire/handling fields outside the compared frame
are not newly fenced for later control checks.

## Native DTO compatibility correction

The first archive, `d81fa3c1edc3c258f41ef61b38a6755d2c76cd3f`, was not integrated
into main. Its native fresh-input attempt timed out waiting for the intended
barrier because preparation had already failed with unsupported data. Diagnostic
output identifies stock nonenumerable `flags.exportSource` getters on all four
Item DTOs. Both cleanups passed and the error list was empty, but the run remained
`completed:false`; those cleanup observations do not establish command success.
The original result, diagnostic rerun and console logs remain outside Git.

Foundry 14.370 public Item `toObject()` applies document compatibility shims.
The dedicated Item adapter now omits only exact reserved shim shapes and paths
while retaining all canonical own data. Generic local/conditions admission stays
strict. Forty-two focused cases cover valid combinations, canonical-field
inequality, wrong descriptors/paths/targets and nullable-start boundaries. The
installed-core check constructs eight real BaseItem/embedded BaseActiveEffect
combinations with empty/nonempty changes, null/record start and null/record export
provenance. Their canonical copies match native cloning and the finite fixture
JSON shapes, with zero instrumented getter/setter calls and unchanged source
descriptors. This is DTO compatibility, not callback authentication, general
effect execution or certification of native API handling of arbitrary raw data.

## In-memory post-capture comparison

The old source is extracted from exact Git `e38cdd4` into an ignored task `dist`
directory; the extraction receipt pins its source/hash. Separate Node processes
run old and new adapters. A fake scalar-field validator queues a speed change to
zero after final own capture. On the old adapter the command still spends one
inch and moves Y=500 to 400; the recorded window has three traced updates. On the
new adapter it asks for a fresh preview, leaves spent=0/Y=500 and records zero
post-injection updates or dice with the complete captured Actor/Token/encounter
state unchanged. Each
has one earlier handling refresh write.

An independent reviewer found that the first probe destructured a mutable fixture
export before reset, omitting encounter state from its JSON. Those superseded
results and harness are retained with `superseded-omitted-encounter` names. The
corrected harness reads live fixture exports, includes encounter state explicitly
and reproduces the same old/new behavior. The hashes below identify this rerun.

This is explicitly an in-memory queued working-state mutation. The field is not
an installed Foundry field and there is no acknowledged native server update.
It demonstrates the checkpoint's adapter behavior, not a reproduced native
post-capture race. Other supported/unsupported changes and return boundaries are
focused-test evidence, not additional native rows.

## Native fresh-input and regression controls

The isolated `complete-plan` / `ba-p0-lab` runtime uses Foundry 14.370, Node
24.22.3 and Chromium 159.0.8154.6. GM and owner clients are 1280×900. The harness
matches all 102 installed files to the archive and reloads both clients with cache
disabled before restoring ordinary cache behavior.

Twelve actual requests alternate owner and GM. While final gathering awaits a
later participant, a real acknowledged update changes speed, body, budget,
additional local data, conditions, Item note/flags/sort, driver availability/busy
state, wheel eligibility, or adds a disabled embedded Item effect. This occurs
**before** the synchronous own frame. A separate read-only preparation sees the
fresh admitted values without changing full fixture state or tracing writes/dice.
The held original command then completes using the same fresh budget and Token
patch. All twelve have authenticated terminal receipts and zero dice. The effect
row retains its canonical nonempty changes and null start; it proves data
admission, not effect execution or legal driverless movement under Classic.

The geometry regression repeats 18 rejections and healthy GM/owner controls.
The participant regression repeats 13 rejections, harmless-note completion,
healthy GM/owner requests and a fresh-refresh control. The prepared-state suite
repeats five accepted capture-stage cases preserving acknowledged local marker,
trace prefix and maneuver maximum. Prior handling writes and acknowledged
injections stay outside post-release rejection windows; those windows have zero
traced update attempts/dice and unchanged full fixture state. Chat receipts are
outside that trace. Global Preview invalidation existed before these checkpoints.

Token projection repeats eight owner parity controls, four GM fractional/grid/
direction cases, two contact-boundary flips and the oil D1-to-D3 characterization.
The 23 unchanged local guards, five completed held Preview handlers, 24 narrow
error renders and 48 retained-note renders pass. These are bounded regressions,
not the complete normal-sheet, browser/keyboard/zoom or human/AT matrix.

Every native harness records both clients' original Actors, encounter, active and
viewed scene, pause, targets and controls restored, with probe documents/UI absent
and no page errors. The own-input, participant and prepared-state harnesses also
record matching own chat nodes/animations settled before deletion. Wrapper/hook/
message removals are awaited cleanup actions, not extra identity or
absence certifications. The observation does not establish a general chat fence.

## Fresh measurements

The archive-bound benchmark completes all four GM/owner 12-vehicle/100-hazard and
48/400 groups: 20 warm-ups and 200 retained samples for each of seven operation
modes, or 5,600 measured samples. There are 408 matching served-file observations
(102 files × two clients × pre/post), complete normalized input/output strings,
fixture data and both-client cleanup records. The inert checker verifies recorded
consistency; independent replay and statistical review are separate checks.

Both independent reviewers replayed all four retained input/output pairs through
the matching pure planner without input mutation. Each matches plan SHA-256
`094251e49b14bd6fc8b1bb5bad1008c9c441101e7604d1d9997f2209293c24a4`.
They recomputed all sample ranks and checked source/archive/served-file hashes,
fixture membership, within-size GM/owner equality and recorded cleanup. This
reproduces alpha characterizations; it does not independently derive rulebook
outcomes or reenact browser timing and cleanup.

| Audience / fixture | Gather p95 | Plan p95 | Preview-result p95 | Graphic submission p95 | Full-preview CPU p95 |
| --- | --- | --- | --- | --- | --- |
| GM 12/100 | 0.2 ms | 2.0 ms | 1.9 ms | 0.1 ms | 2.2 ms |
| Owner 12/100 | 0.4 ms | 1.9 ms | 1.9 ms | 0.1 ms | 2.2 ms |
| GM 48/400 | 0.5 ms | 7.5 ms | 7.6 ms | 0.1 ms | 8.3 ms |
| Owner 48/400 | 0.5 ms | 7.4 ms | 7.4 ms | 0.1 ms | 8.0 ms |

Plan and preview columns take the larger p95 of fresh/reused normalized-input
modes. Nearest-rank statistics use the retained samples. Separate operation
timings are not subtractable costs. Browser timer resolution limits small values.
There is no application cache; browser/Foundry are warm. No uniform speedup,
network/GPU/paint/cold-login budget or private requester projection is inferred.
The native integer-pixel fixture center remains 10.01 inches rather than the
intended 10; replay uses actual saved inputs. Pure formulas and normalized
snapshot fields are unchanged.

## Retained artifacts and limits

Raw task-only artifacts remain in the isolated runtime directory, outside Git:

| Artifact | SHA-256 |
| --- | --- |
| `own-input-return-before-e38cdd4.json` | `f046ed4fedd9977dac58566f2ab5848bbb9f6e1ec4f706d786b82c31eca33e9d` |
| `own-input-return-after-6f3fda4.json` | `9ae61b35c11e9cfc83f663d5cb1157d478388023ccbeba1e30886b78ad324935` |
| `own-input-fresh-live-after-6f3fda4-results.json` | `170701c7bf47b3df7d279fdc0205488fa37cc15895f49aa9f6a3cb2582603078` |
| `movement-geometry-live-after-6f3fda4-results.json` | `4262419cfa36960cc6059d112cf0c1520a03945a9b031650b761b67e8edc72fe` |
| `movement-participant-live-after-6f3fda4-results.json` | `52ba6f469bb437acd3ce09f902ae342e85f830f4eb4c2988cd2585e8d60a6d42` |
| `movement-prepared-state-live-after-6f3fda4-results.json` | `2274d416b6880b9aa77a7b907899c7ccecd7ddaaedb2dac065f92d934c08a821` |
| `token-position-live-after-6f3fda4-results.json` | `3acfe889475e63998f5d0f0e85304c5a3aa350fac0284164cb0b31a1f4ac28b1` |
| `browser-movement-6f3fda4.json` | `3a72f74e1429e4370f2715e3a5cb14e7e24adc9231967490fc90b941f4e168ba` |

Obstacles/hazards, complete control-check dependencies, native update constraints,
change-and-revert history, mutations after the last checkpoint/during writes,
atomicity, recovery, privacy and source conformance remain open. Lower gather/draw
exports do not supply their custom consumers' post-await admission. This work
does not close P0, P2, P3 or the complete reviewed plan.
