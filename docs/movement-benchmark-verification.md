# Archive-bound movement benchmark: recorded verification

The [format-2 protocol](browser-movement-benchmark.md#format-2-evidence-protocol)
retains complete measured inputs and binds the benchmark to identified served
files. This is public legacy-alpha engineering characterization. It does not
change movement, certify source rules, add private projection or complete P0.

## Source, archive and environment

Harness commit: `f821d40738be73a873e012f8a559157cf046f8e7`.
Its 97-file runtime ZIP is byte-identical to the existing `6511619` install;
no runtime reinstall or behavior change was needed. The new matching source
archive includes the benchmark protocol and checker:

- System ZIP SHA-256: `f32f00d12089f8926e916850f2e2db07a7c80001878fa9cb2aa7cba4d31ef45f`.
- Source ZIP SHA-256: `32cd3488f65e0350f851e647f528d95e5e7fb9bc59cbad203ed9024176c9d991`.
- Healthy raw artifact `browser-movement-f821d40.json` SHA-256:
  `59963f3be6933ffbf52ff7c98601c4a18d4d2a0b3e95aff79b4c88571605a492`.

Foundry 14.370, Chromium 159.0.8154.6, Node 24.22.3, Windows 10.0.26300,
Intel i7-14700KF with 28 logical CPUs and 34,117,865,472 bytes RAM were recorded.
Both dummy clients used the task's reserved `ba-p0-lab` world at 1280 × 900.
Original scene/encounter data was restored; no campaign world was used.

Thirty-five new inert evidence checks bring the full suite to 1,012 passing tests.
Required source checks pass for six JSON files and 190 modules; external prose
checks pass for 256 files. Runtime model/template
bytes remain identical to the previously checked archive. These counts are not
procedure coverage or new installed-core compatibility claims.

## Healthy measurement

All four GM/owner fixture groups completed seven operation/input modes, twenty
unmeasured warm-ups and 200 recorded samples per mode: 5,600 samples total.
Nearest-rank p50/p95 values were independently recomputed from every raw array.
The table rounds the worst observed p95 across the tested audiences/input modes:

| Vehicles / known hazards | Gather | Pure plan | Preview-result | Graphic submission CPU | Full-preview CPU |
| --- | --- | --- | --- | --- | --- |
| 12 / 100 | 0.3 ms | 2.3 ms | 2.3 ms | 0.1 ms | 3.9 ms |
| 48 / 400 | 0.5 ms | 9.1 ms | 9.1 ms | 0.1 ms | 9.6 ms |

The measured pure stages meet the proposed 50 ms budget for these public alpha
fixtures. Fresh/reused normalized snapshots are not cold/warm browser-cache
measurements. Foundry/browser caches are warm during timing; the reload-only HTTP
cache override is restored before warm-ups. Graphic submission excludes GPU/display
completion. Full preview excludes network and complete rendering latency, and
does not measure the commit path's second preparation after handling refresh.
Timer precision also limits sub-0.1 ms observations.

Every one of the 97 served assets matches the archive on each origin before and
after measurement: 388 correct file observations, with no redirects or page
errors. Both reloads record HTTP cache bypass and no controlling service worker.
Both observer preparations reject. Source HEAD, clean state and the three checked
harness/fixture/checker hashes remain unchanged at the final source check. These
are observed windows, not a fence against arbitrary mid-run changes.

Each retained normalized JSON string includes the entire snapshot and complete
payload. GM/owner input, source-fixture and observed-plan strings match exactly
within each size. The independent reviewer matched all 97 package/worktree/
installed files and 255 source files, then replayed all four retained pairs through
the matching pure modules. Every observed plan matched byte-for-byte, with output
SHA-256 `dc80cadddf40845a8d6f4f1e9b4367e7b279706c4f6ddd6483f29dda2cb721be`.
This is independent reproduction of a recorded characterization, not independent
derivation of correct source outcomes.

Retaining the data exposes a source/native geometry distinction: the intended
source counter center X is 10 inches, while integer-pixel rounding saves native
X as 10.01 inches. Replay uses the actual saved input. Obstacle/zone membership,
counts and retained production ordering were independently checked; the source
fixture and native normalized geometry are not described as byte-identical.

Both client cleanup records confirm unchanged original Actor JSON, encounter,
viewed/active scene and pause state, with preview, tracked created IDs and probe
global absent. The inert checker confirms recorded consistency; the independent
reviewer did not reenact browser timing, cache behavior or cleanup.

## Failure probes

These task-only probes are distinct from the healthy run. None changes server or
repository source. Their measured timings are not promoted as passing benchmarks.

| Artifact | Injected condition and recorded result |
| --- | --- |
| `browser-movement-f821d40-preflight-mismatch.json` | Passing an older archive fails the clean-harness-commit check before browser connection. A new `completed:false` attempt replaces the prior output's completion claim. |
| `browser-movement-f821d40-capture-failure.json` | One Node-side `Page.evaluate` metadata-capture call throws before executing its read. After two groups/2,800 samples, the original capture failure remains recorded. Actual fixture cleanup still runs, and both client baselines match. |
| `browser-movement-f821d40-postflight-failure.json` | A Node-side API response wrapper substitutes bytes for the third LICENSE response, the GM postflight read. All four groups/5,600 samples finish, but the mismatch leaves completion false. The other 387 file observations match, and both client cleanup records still pass. This is a client-response fault, not a server-file mutation. |

`benchmark-fault-probe.mjs` and the two corresponding `*-failure-observation.json`
records retain the explicit wrapper/injection details outside Git. Node prototypes
are restored. Failure observations preserve the original error separately from
cleanup errors; none claims server crash recovery or a durable write barrier.

The full rendering/network/performance matrix, requester-filtered projection,
source-derived oracles, complete contracts, human/AT and P2 recovery gates remain
open. There is no public release or compatibility expansion with this increment.
