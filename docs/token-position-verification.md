# Token pixel projection: recorded verification

The [adapter contract](token-position-projection.md) corrects integer-pixel
endpoint preparation for ordinary Move under stable geometry and unconstrained
stock Token updates. It does not close general native geometry parity or P0.

## Identified archive and source checks

Source `d99a8e18eef48465be51b43340107d9b4eacf90e` has a byte-verified 101-file
system archive and matching 303-entry / 282-file corresponding-source archive.
System SHA-256 is
`64b1a5f961a731245ba7913b74d5af3c8adc64218d826d6aeb110c7d964ccb39`;
source SHA-256 is
`c1688b9cab9f71f65c34430c76dd7a414960a5716b2ab9ab9f96bd80b8f6e998`.
No release, version, channel or deployment action is part of this verification.

The required check reports six JSON files and 201 JavaScript modules. All 1,393
tests pass, including 39 new scalar/adapter characterizations. Installed Foundry
14.370 checks cover 112 positions with negative/positive half-pixel ties, alternate
grids, fractional dimensions and angle wraps. Validation-only choice, read-only,
GM-only and custom-validator field constraints reject admission. The native
tiny-negative-angle case cleans to 360 then 0; the projector rejects that
non-idempotent case. The original-prose check passes for 282 files.

Tests cover unchanged declared expenditure/base difficulty, exact path endpoint,
JSON replay, unsupported schemas, mismatching scalar cleaning, invalid field
validation and no-effect contact rejection. These are engineering
characterizations, not source-derived movement oracles. Existing historical pure
inputs without projection still produce the version 1 continuous result.

## Native placement, contact and oil checks

The isolated `complete-plan` / `ba-p0-lab` runtime uses Foundry 14.370, Node
24.22.3 and Chromium 159.0.8154.6, with GM and owner clients at 1280×900. The
harness verifies installed bytes against the identified archive and reloads both
clients with browser cache disabled before restoring normal cache behavior.

Eight owner-sheet controls submit straight, 31.25° bend, fractional drift, zero
pivot, initial bootlegger/T-stop, controlled swerve and a bend with road modifier.
Their full-precision saved centers/headings equal the Preview feedback, prepared
endpoint and final path sample by exact JSON equality. Saved X/Y/rotation equal
the prepared patch. All eight have zero endpoint pixel delta; the three earlier
fractional differences are corrected for these controls. Expenditure agrees.

Four additional GM service controls cover fractional counter dimensions on an
83-pixel/12-foot grid, positive half-pixel movement, a half-pixel move in the
negative direction and a reverse fractional bend. Preparation is read-only;
saved patches and centers exactly match their plans. Signed negative-coordinate
rounding is covered by the scalar/installed-core cases, not claimed as another
native scene placement case.

Two deliberately small counter fixtures place a boundary between continuous and
stored endpoints. At declared distance 0.256, continuous geometry misses but the
projected path contacts: the actual command rejects with zero writes/dice and
unchanged full fixture state. At 0.254, continuous geometry contacts but the
projected path misses: the command completes at the prepared patch. These are
explicit rounding corrections, not tolerance-based contact approval.

A native one-pixel filled oil Drawing lies beside a fractional drift endpoint.
The retained continuous calculation has difficulty 1; projected geometry has
difficulty 3. The command uses the projected patch and retains the projected
endpoint in its trace. This verifies path selection, not a new oil-rule oracle.

The inherited movement UI checks also pass: 23 local guards, five held original
Preview handlers, 24 error/ring renders and 48 long-help/note renders, early-render
draft and sibling-value checks, unavailable controls and presentation fallbacks.
This rerun does not repeat the full 72-cell general sheet matrix. Both clients
restore original Actor/encounter/active-and-viewed-scene/pause/targets/controls
state; probe documents, sheets and globals are absent. There are no page errors.

Initial oil-fixture attempts were invalid Drawings: fractional dimensions cleaned
to zero; then a one-pixel shape was smaller than its stroke. Console diagnostics
identified native joint validation. The corrected fixture uses integer one-pixel
dimensions, visible fill and zero stroke. Failed raw records and console output
remain retained, with successful cleanup. They are not counted as passing oil
evidence. No runtime source change was needed for those fixture corrections.

## Projected-input browser benchmark

The existing archive-bound format-2 harness runs four groups: GM/owner at 12
vehicles/100 known hazards and 48/400. Each of seven operation/input modes has 20
warm-ups and 200 samples: 5,600 measured samples total. All four inputs retain the
serialized position policy and all observed plans are version 2. Complete raw
inputs, output JSON, samples, file hashes, source fixtures and cleanup are retained.
The metadata checker remains an inert consistency check, not executable approval.

The table reports the largest observed p95 across each indicated operation's
fresh/reused modes, in milliseconds, rounded to one decimal. Raw p50/p95 values
remain in the evidence file; zero/0.1 graphic timings reflect timer resolution.

| Fixture/client | Gather | Pure plan | Pure preview | CPU graphic | Full preview |
| --- | ---: | ---: | ---: | ---: | ---: |
| 12/100 GM | 0.2 | 2.0 | 1.9 | 0.1 | 2.2 |
| 12/100 owner | 0.2 | 1.9 | 1.9 | 0.1 | 2.1 |
| 48/400 GM | 0.6 | 7.5 | 7.6 | 0.1 | 8.0 |
| 48/400 owner | 0.5 | 7.5 | 7.5 | 0.1 | 8.5 |

Hardware is an Intel Core i7-14700KF with 34,117,865,472 reported memory bytes.
The run verifies 404 served-file observations: 101 files × two clients ×
before/after. Both client baselines are restored with no page, postflight or
cleanup errors. The public legacy-alpha fixture is not a private projection.
There is no application movement cache: fresh/reused applies to normalized
inputs, while Foundry/browser caches remain warm. No cold-cache, network, GPU,
paint latency, source-conformance or complete performance-matrix claim follows.

## Retained evidence and limits

Raw records live under
`C:/Users/sacha/Projects/runtime/foundry/development/ballistic-asphalt/complete-plan`:

| File | SHA-256 |
| --- | --- |
| `token-position-live-after-d99a8e1-results.json` | `c5ce8a85e8096b866d9a9739002a6effc37219184f57a97823e04ddd2ca97603` |
| `browser-movement-d99a8e1.json` | `02f67d3d85d00482a9c1d39ec3b3c5a60ff20889a353b91156fa4d5897b7b0c6` |
| `build-token-position-harness.mjs` | `44a4df42eb054ff0a7ac9d2b12859ec345546fd1358c2ddd14a1f6ee85690190` |
| `token-position-extra.txt` | `e51c4adbacf0c237402cb0ec8ad960a605cef46d6c4ddcf9c06510646a7ce9d9` |

Independent source review found and verified corrections for validation-only
constraints and non-idempotent angles. Motion review approves the scalar scope
and explicitly identifies the remaining native update boundary. Independent
engineering and motion artifact review matched all archive/installed/source bytes and raw hashes,
replayed the native contact/oil inputs without mutation, reproduced the four
retained benchmark plans byte-for-byte and recomputed every sample rank and
served-file hash. Source fixture membership, native Token association and GM/owner
input equality were checked. The four observed benchmark plans share SHA-256
`094251e49b14bd6fc8b1bb5bad1008c9c441101e7604d1d9997f2209293c24a4`.

Scene bounds, walls, regions/terrain, native movement history/continuations,
hooks/modules and joint document validation can still prevent or alter actual
Token updates. Animation-on exact parity, geometry/grid changes across awaits,
crash and later special-maneuver placement, read sets, atomicity and recovery
remain outside this evidence. Human/AT, source conformance and full P0/P3 gates
remain open. A scalar-cleaned patch is not a complete native movement plan.
