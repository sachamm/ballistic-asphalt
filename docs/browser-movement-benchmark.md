# P0 browser movement measurement

The [scene-input checkpoint rerun](movement-scene-input-verification.md#scene-reread-measurements)
records archive `e9a5e54`, including normalized obstacle/zone copying and rereads,
with four retained-input groups and 5,600 samples. Added work and higher observed
full-preview p95 remain explicit; there is no speedup or isolated-cost claim.

The [own-input checkpoint rerun](movement-own-input-verification.md#fresh-measurements)
records archive `6f3fda4`, including structural snapshot admission and native Item
DTO compatibility, with four retained-input groups and 5,600 samples.

The [movement-order checkpoint rerun](movement-participant-verification.md#fresh-regressions-and-browser-benchmark)
records archive `1cc172a`, including its additional participant checks and
detached conditions, with four retained-input groups and 5,600 samples.

The [source geometry checkpoint rerun](movement-geometry-verification.md#projection-regression-and-current-performance)
records archive `dcd9fe6` after adding saved-geometry reads, with the same four
groups, complete retained inputs and 5,600 samples.

The later [Token scalar projection run](token-position-verification.md#projected-input-browser-benchmark)
records archive `d99a8e1`, full version 2 projected inputs and 5,600 raw samples.
It retains the same warm-document/public-fixture timing boundaries below.

The [archive-bound format-2 verification](movement-benchmark-verification.md)
records the `f821d40` harness's retained-input run and failure probes. The earlier
[saved-geometry increment](movement-admission-verification.md#browser-performance)
records the `7facba6` archive's rerun. Historical tables below retain their exact
identified commits and evidence limits.

The [public projection measurement](public-movement-timing.md) times the planner
behind a test-only audience filter in Node and an isolated Chromium page, without
Foundry. Its timings are for the older commits named there.

`scripts/benchmark-foundry-movement.mjs` uses the original versioned fixture from
`experiments/architecture/movement-fixture.mjs`. It creates its own synthetic
scene, driver, vehicles and known hazard Drawings in an explicitly named
disposable `ba-p0-*` world, measures separate GM/owner clients, then restores the
original encounter/scene and removes the created documents. Never use a campaign
world. Run from a clean task worktree with its source installed in the isolated
runtime and GM/player clients already joined through separate loopback hostnames.

Provide `BA_PLAYWRIGHT_MODULE` as the local Playwright module path,
`BA_BENCHMARK_CDP_URL` as that task browser's loopback CDP address and
`BA_BENCHMARK_PACKAGE` as an identified ZIP built from the same clean commit as
the benchmark harness, then run:

```powershell
node scripts/benchmark-foundry-movement.mjs ba-p0-lab
```

No new runtime dependency, build step or public browser endpoint is introduced.
The tool rejects a different world/system, non-loopback CDP URL, unexpected client
roles and dirty source. Its synthetic world-state preparation is a benchmark
fixture, not an ordinary-play session or rule-derived encounter outcome.
Both clients must initially view the active test scene; otherwise the tool rejects
before creating its fixture, preserving the original active/viewed-scene state.

## Operations and boundaries

| Operation | Timed work |
| --- | --- |
| Admission and snapshot gathering | Existing ownership/profile/encounter/phase/Token checks and live participant, resource, geometry and hazard snapshot gathering. |
| Normalized plan | Existing pure movement planner, including validation, legality, geometry, hazards and counter contacts. |
| Normalized preview result | The same pure planner followed by selecting its preview pose. The alpha has one shared planner, not a distinct second preview rules engine. |
| CPU graphic submission | Actual production PIXI graphic creation and submission using the already prepared result. No GPU completion or displayed-frame latency claim. |
| Full preview | Actual production preview call, including admission/gathering, planning, generation/scene gates and CPU canvas commands. No network or complete display latency claim. |

Twenty unmeasured warm-ups precede 200 raw samples per operation/input mode.
Percentiles use nearest rank. Pure operations compare a freshly cloned normalized
snapshot with the same frozen snapshot. No movement application cache exists.
Foundry document resolution and browser caches remain warm; this is not a cold
login/database or network-cache measurement. Gathering/full preview always read
documents; CPU submission always uses the same prepared input. Graphics are
cleared outside CPU-submission samples. Full-preview samples include the existing
production replacement/destruction path. A browser frame is awaited outside the
CPU measurement, preventing graphics accumulation without claiming display time.
The measured page is brought to the foreground and its visible state recorded;
hidden pages or frame waits exceeding two seconds fail the run.
The reference viewport is explicitly set to 1280 × 900 for both clients and
checked after each measurement group.

Raw ignored output `dist/benchmarks/browser-movement.json` pins source commit,
completion/failure status, hardware/OS/Node/browser/Foundry, sample counts,
viewport, source-fixture checksum and normalized-snapshot checksum. It records
the 12-vehicle/100-hazard case separately from 48/400 stress. The nonowner is
checked by reducing the source permission to observer after timing; fixtures are
then removed. Owner/GM timings and observer rejection do not certify secrecy:
this is the explicit public-information alpha. The future permission-filtered
shared result contract and private modes remain separate P0/P2 obligations.

## Format 2 evidence protocol

The format-2 harness verifies the package and matching source through the existing
archive checker. Its harness, source-fixture and inert-checker bytes must match
that pinned source archive. Both loopback clients must use the same server port
and protocol. Each reload disables browser HTTP caching and rejects a controlling
service worker, then restores normal caching before warm-ups. Every system asset
is fetched with redirects disallowed and compared to the archive on both origins
before fixtures and after cleanup. These are observed byte-check windows; they
do not fence mid-run changes or prove arbitrary future cache behavior.

Each audience/fixture group retains the exact JSON string hashed for the full
normalized snapshot and complete payload, including Token/phase identity, in
production collection order. It also retains source-fixture JSON and the observed
plan JSON/hash. The producer parses and reruns that input before timing, comparing
the observed result, then checks that measured inputs remain unchanged. This is
characterization agreement, not an independently derived rule oracle. The meaning
of the normalized hash is expanded from older projected-payload records; do not
compare hashes across formats as if their inputs were identical.
For each size the public GM and owner fixture, normalized input and observed plan
must agree exactly. Created scene/Actor/Token identities are retained with typed
links to their measurement groups; they are not inferred from display names.

An explicit incomplete attempt is written before package preflight so an early
failure cannot leave an earlier success labeled as the new result. Completion
requires both client baselines and cleanup, zero recorded page errors, served-byte
postchecks and a final clean-HEAD/source-hash check. Original Actor JSON, encounter,
viewed/active scene and pause state are compared; created IDs and preview/global
cleanup are checked separately. This does not certify recovery from killing the
benchmark process or restoring arbitrary open-sheet/browser state.
Cleanup observations are attempted for both established baselines even after a
timing, setup or served-byte failure. Partial created IDs and separate cleanup
errors are retained; a cleanup error cannot replace the original measured failure.

Validate a retained format-2 result with:

```powershell
node scripts/check-movement-benchmark.mjs dist/benchmarks/browser-movement.json
```

The checker reads only the explicitly supplied JSON file. It independently checks
hashes, file/role/mode identities, raw sample counts, nearest-rank statistics and
recorded completion/cleanup limits. It never follows result-linked paths/URLs,
imports recorded code, runs the planner or evaluates recorded content. Passing
it proves internal evidence consistency; replay agreement and cleanup remain
producer observations to review against the identified harness and artifacts.
The protocol adds no cold-cache, requester-projection, renderer/network or full
P0 acceptance claim. Historical runs below keep their original evidence limits.

`gatherVehicleMove` and `drawVehicleMovePreview` expose existing adapter stages for
measurement. Their composition preserves the existing prepared result and preview
gates. Gathered contexts retain document references, not P2 immutable plans or
durable receipts. Source conformance, asynchronously conflicting reads and full
renderer/network budgets remain outside these measurements.

## Initial measured run

Clean commit `d1e71f968a939c2fc1d29127b0334b898f6433cd` completed all four
GM/owner fixture groups: seven operation/input modes each, with 200 samples and
twenty warm-ups. Foundry 14.370, Chromium 159.0.8154.6, Node 24.22.3,
Windows 10.0.26300, i7-14700KF (28 logical CPUs), 34,117,865,472 bytes of RAM.
Its measured viewport was 764 × 429. This first run records that actual size;
the harness subsequently sets the reference viewport explicitly. The initial
complete raw file is retained as
`dist/benchmarks/browser-movement-d1e71f9-764x429.json`.

| Fixture | Worst GM/owner pure plan/preview-result p95 | Worst full-preview CPU p95 | Gather p95 | Graphic submission p95 |
| --- | --- | --- | --- | --- |
| 12 vehicles / 100 hazards | 2.5ms | 2.4ms | 0.1ms | 0.1ms |
| 48 vehicles / 400 hazards | 9.0ms | 9.1ms | 0.2ms | 0.1ms |

Sub-0.1ms observations are limited by browser timer precision; zero-valued
samples do not mean no work occurred. GM/owner normalized snapshot hashes match
within each fixture. Observer admission rejects for both fixture sizes. Both
clients returned to the active/viewed Practice arena with the original encounter,
no benchmark Actors/Scenes/global state and no preview graphic remaining.
Raw task cleanup evidence: `browser-movement-d1e71f9-cleanup.json`.

All 87 installed files matched the actual package; matching source, GPL notices
and archive checks passed. Internal system ZIP SHA-256:
`a9207adc1a53942399f254f19cc4fe7230bfbc1ec7ef41c904c6284d24e26734`.
These CPU observations do not establish full P0 timing, permission-projection,
frame presentation, network or source-conformance acceptance.

## Reference viewport run

Commit `765ad34b4034892804fb7eead24f0f469d11cbe5` completed a second set of
5,600 samples with both clients visible at the explicitly checked 1280 × 900
viewport. Runtime file bytes are unchanged from `d1e71f9`; all 87 installed files
again matched its system ZIP (same SHA-256 above). Its matching corresponding
source ZIP SHA-256 is
`28bfa7f9bac453318dec64e324583e32211cd9e06c810698b7246069800582fc`.
The same environment, warm-ups, sample counts and percentile method apply.

| Fixture | Pure plan p95 | Preview-result p95 | Full-preview CPU p95 | Gather p95 | Graphic submission p95 |
| --- | --- | --- | --- | --- | --- |
| 12 vehicles / 100 hazards | 2.3ms | 3.4ms | 2.5ms | 0.1ms | 0.1ms |
| 48 vehicles / 400 hazards | 9.2ms | 9.1ms | 9.0ms | 0.2ms | 0.1ms |

Each value is the worst observed p95 across the tested audiences/input modes.
Separate operation timings are samples, not quantities to subtract from one
another. Both observer tests rejected; GM/owner normalized hashes match within
each fixture. Source fixture hashes match the initial run. Normalized snapshot
hashes differ between runs; the initial full normalized snapshots were not saved,
so no cross-run byte-identity or exact cause is claimed. Collection ordering and
model-derived fields need explicit capture/canonicalization before such a claim.
Timing changes are not attributed solely to the viewport.

The measured pure stages are below the proposed 50ms computation budget for this
public alpha workload. This closes these particular measurements, not the future
requester-filtered result contract, complete P0 performance matrix or UI/network/
GPU targets. Complete raw samples are in `dist/benchmarks/browser-movement.json`;
both-client restoration and artifact removal were checked again in
`browser-movement-cleanup.json`. The initial cleanup record is retained as
`browser-movement-d1e71f9-cleanup.json`.
