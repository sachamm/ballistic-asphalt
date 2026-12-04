# P0 browser movement measurement

`scripts/benchmark-foundry-movement.mjs` uses the original versioned fixture from
`experiments/architecture/movement-fixture.mjs`. It creates its own synthetic
scene, driver, vehicles and known hazard Drawings in an explicitly named
disposable `ba-p0-*` world, measures separate GM/owner clients, then restores the
original encounter/scene and removes the created documents. Never use a campaign
world. Run from a clean task worktree with its source installed in the isolated
runtime and GM/player clients already joined through separate loopback hostnames.

Provide `BA_PLAYWRIGHT_MODULE` as the local Playwright module path and
`BA_BENCHMARK_CDP_URL` as that task browser's loopback CDP address, then run:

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
Raw task cleanup evidence: `browser-movement-cleanup.json`.

All 87 installed files matched the actual package; matching source, GPL notices
and archive checks passed. Internal system ZIP SHA-256:
`a9207adc1a53942399f254f19cc4fe7230bfbc1ec7ef41c904c6284d24e26734`.
These CPU observations do not establish full P0 timing, permission-projection,
frame presentation, network or source-conformance acceptance.
