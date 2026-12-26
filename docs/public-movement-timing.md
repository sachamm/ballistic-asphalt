# Public movement projection measurements · #33 and #97

## Current planner at `a86bd140` (2026-12-26)

**All 48 reference cells per engine met the 50 ms p95 budget.** The highest
12/100 p95 was 1.27 ms in Node (water, owner cold preview) and 1.70 ms in
Chromium (terrain, GM cold legality). The eight 48/400 stress cells per engine
are reported separately. Their highest p95 was 4.56 ms and 6.50 ms respectively.

Both runs used clean commit `a86bd1407c7ee2ef34cd09bb3e91acc945f98639`
on Windows x64 10.0.26300, Intel Core i7-14700KF, 28 logical CPUs,
34,117,865,472 bytes RAM and Node 26.14.0. The browser run used Playwright
1.65.2 and headless Chromium 159.0.8154.6 (revision 1255) at 1280 x 900.

Immediately before each run, three one-second CPU samples averaged below 15%,
free memory exceeded 6 GiB and no TCP port in 30000-30200 was listening.

| Engine | Check time (UTC, 2026-12-26) | Mean CPU | Free memory | Listeners |
| --- | --- | --- | --- | --- |
| Node | 22:32:30 | 2.06% | 20.07 GiB | 0 |
| Chromium | 22:32:55 | 1.35% | 20.03 GiB | 0 |

### Scope and method

This measures synthetic public legality and preview calls only. Both call
the same planner. GM and owner receive availability, movement spent and
difficulty. Preview also returns the destination and sampled path. The lab
checks observer denial and compares each result with a Node reference outside
the timer. This checks repeatability. Independent expected results and native
permission checks require separate evidence. Input gathering, cloning, Foundry,
DOM work, rendering, network traffic and browser startup are excluded.

The baseline is a 15-degree bend with 12 vehicles and 100 hazard zones, also
run at 48/400. Five variants keep the 12/100 counts.

- **Terrain** straddles pavement and off-road ground on a left bank at the start.
- **Water** takes a 60-degree bend (base D4) just clear of water. The existing
  burning-oil zone adds two levels to the final difficulty.
- **Rubble** passes just beside rubble. Both near misses allow the full move.
  Tests shift the Regions onto the path to verify the matching refusals.
- **Jump** flies one inch straight over rubble, oil and a counter. The planner
  checks clearance against the jump arc. Straight moves skip the maneuver-only
  oil and ice scans, so the zone is present without a timed zone contact test.
- **Searchlight** blinds the driver on the baseline bend, adding three levels.

Run `node scripts/benchmark-public-movement.mjs` on a clean commit. For Chromium,
set `BA_PLAYWRIGHT_MODULE` to the external Playwright package directory and
`PLAYWRIGHT_BROWSERS_PATH` to its browser cache, then append `--chromium`.
Playwright serves the page and allowed tracked modules in memory. Each engine
writes format 3 JSON with scenario names on fixtures and runs to the ignored
`dist/benchmarks/` directory. An incomplete 12/100 matrix or a p95 above 50 ms
in any reference cell fails the run.

Each of 56 cells has 20 warm-ups and 200 observations (11,200 per engine).
Cold uses a fresh clone and warm reuses frozen input. Neither uses an
application cache. Fixed order and variable host load limit comparisons
between roles. Tables show nearest-rank **p50 / p95 in milliseconds** to two
decimals. Chromium's clock resolves about 0.1 ms.

### Node

| Scenario | Audience | Legality cold | Legality warm | Preview cold | Preview warm |
| --- | --- | --- | --- | --- | --- |
| baseline 12/100 | GM | 1.02 / 1.11 | 1.03 / 1.16 | 1.01 / 1.09 | 1.02 / 1.10 |
| baseline 12/100 | Owner | 1.03 / 1.14 | 1.02 / 1.14 | 1.02 / 1.12 | 1.03 / 1.13 |
| terrain 12/100 | GM | 1.15 / 1.27 | 1.10 / 1.27 | 1.08 / 1.21 | 1.08 / 1.20 |
| terrain 12/100 | Owner | 1.10 / 1.23 | 1.08 / 1.21 | 1.07 / 1.16 | 1.07 / 1.19 |
| water 12/100 | GM | 1.05 / 1.24 | 1.05 / 1.15 | 1.04 / 1.16 | 1.03 / 1.12 |
| water 12/100 | Owner | 1.04 / 1.16 | 1.06 / 1.16 | 1.13 / 1.27 | 1.11 / 1.20 |
| rubble 12/100 | GM | 1.10 / 1.22 | 1.03 / 1.10 | 1.04 / 1.17 | 1.02 / 1.10 |
| rubble 12/100 | Owner | 1.03 / 1.17 | 1.03 / 1.13 | 1.02 / 1.16 | 1.02 / 1.12 |
| jump 12/100 | GM | 0.14 / 0.17 | 0.13 / 0.16 | 0.13 / 0.15 | 0.13 / 0.15 |
| jump 12/100 | Owner | 0.13 / 0.15 | 0.13 / 0.32 | 0.13 / 0.15 | 0.13 / 0.14 |
| searchlight 12/100 | GM | 1.01 / 1.16 | 1.00 / 1.15 | 0.98 / 1.12 | 1.03 / 1.13 |
| searchlight 12/100 | Owner | 0.97 / 1.09 | 0.97 / 1.05 | 0.96 / 1.05 | 0.96 / 1.05 |
| baseline 48/400 stress | GM | 4.16 / 4.41 | 4.16 / 4.43 | 4.19 / 4.54 | 4.19 / 4.46 |
| baseline 48/400 stress | Owner | 4.21 / 4.56 | 4.14 / 4.50 | 4.14 / 4.35 | 4.17 / 4.40 |

### Isolated Chromium

| Scenario | Audience | Legality cold | Legality warm | Preview cold | Preview warm |
| --- | --- | --- | --- | --- | --- |
| baseline 12/100 | GM | 1.50 / 1.60 | 1.50 / 1.60 | 1.50 / 1.60 | 1.50 / 1.60 |
| baseline 12/100 | Owner | 1.50 / 1.60 | 1.50 / 1.60 | 1.50 / 1.60 | 1.50 / 1.60 |
| terrain 12/100 | GM | 1.60 / 1.70 | 1.60 / 1.70 | 1.60 / 1.70 | 1.60 / 1.70 |
| terrain 12/100 | Owner | 1.60 / 1.70 | 1.60 / 1.70 | 1.60 / 1.70 | 1.60 / 1.70 |
| water 12/100 | GM | 1.50 / 1.70 | 1.50 / 1.60 | 1.50 / 1.60 | 1.50 / 1.60 |
| water 12/100 | Owner | 1.50 / 1.70 | 1.50 / 1.60 | 1.50 / 1.60 | 1.50 / 1.60 |
| rubble 12/100 | GM | 1.50 / 1.60 | 1.50 / 1.60 | 1.50 / 1.60 | 1.50 / 1.60 |
| rubble 12/100 | Owner | 1.50 / 1.70 | 1.50 / 1.60 | 1.50 / 1.60 | 1.50 / 1.70 |
| jump 12/100 | GM | 0.40 / 0.40 | 0.40 / 0.40 | 0.40 / 0.40 | 0.40 / 0.40 |
| jump 12/100 | Owner | 0.40 / 0.50 | 0.40 / 0.50 | 0.30 / 0.40 | 0.40 / 0.40 |
| searchlight 12/100 | GM | 1.50 / 1.60 | 1.50 / 1.70 | 1.50 / 1.60 | 1.50 / 1.70 |
| searchlight 12/100 | Owner | 1.50 / 1.60 | 1.50 / 1.60 | 1.50 / 1.60 | 1.50 / 1.60 |
| baseline 48/400 stress | GM | 6.20 / 6.50 | 6.20 / 6.40 | 6.20 / 6.50 | 6.20 / 6.50 |
| baseline 48/400 stress | Owner | 6.20 / 6.50 | 6.00 / 6.20 | 6.20 / 6.50 | 6.10 / 6.30 |

### Retained evidence

Both raw files are outside Git under
`bench-results/ballistic-asphalt-33-public-movement/` in the workspace.
Each SHA-256 matched its original after copying.

| File | SHA-256 |
| --- | --- |
| `public-movement-node-a86bd1407c7ee2ef34cd09bb3e91acc945f98639-1798324368330.json` | `5e7da25294a51bfab6f0e05a4733ad68afd2bf34841a6dda10572ee990895676` |
| `public-movement-chromium-a86bd1407c7ee2ef34cd09bb3e91acc945f98639-1798324401358.json` | `bf28da86527233258a7480407366083673676ad659508484eb4e166ed6419f4e` |

Sorting each retained sample set independently reproduced every recorded p50
and p95 at ranks 100 and 190. Both engines agreed on all seven fixtures and
projections. Both baseline inputs and projections matched all four December 15
files. Their [original fixture SHA-256 values](architecture-spike.md) remain
`ed754e9ab1e61b23331aefa67b1f7d31dc7b963859fe407c9fd3892beb3576fa` (12/100)
and `4aaeaf3fda7ffe6257d7c247637e5aab187e2ee5e97f26ff1a24418bc5a21498` (48/400).

## Historical baseline only (2026-12-15, #97)

The following results and method describe the earlier planner at `f82811b8`,
`9b57ca3e` and `d77e8688`. Those runs used only the two baseline sizes.
On December 24, `ef30131a` also reproduced their inputs and projected results.

Both operations invoke the alpha planner on the original synthetic bend. The
timer includes its normalized movement checks, path calculations and a test-only
audience filter. GM and owner receive availability, spent movement and difficulty.
Preview adds only destination and path coordinates and headings. The harness
checks every result against a reference run outside timing and verifies observer
denial. The role is supplied by the lab. Agreement establishes repeatability.
It cannot establish correct game outcomes or native permissions.

Each cell has 20 untimed warm-ups and 200 observations. The planner has no
application cache. Cold uses a fresh clone per sample and warm reuses frozen
input. Unlike the earlier Node baseline, cloning is outside timing. Both modes
run in a warmed Node process. Gathering, browser, Foundry, rendering and network
are unmeasured here. See [browser measurements](browser-movement-benchmark.md)
for separately scoped older evidence.

Measured commit `f82811b87a35fda326db533df340e08acf9171b0`, Node 26.14.0,
Windows x64 10.0.26300, Intel i7-14700KF, 28 logical CPUs, 34,117,865,472 bytes RAM.
Fixture hashes match the [original Node fixtures](architecture-spike.md). The retained file
`public-movement-f82811b87a35fda326db533df340e08acf9171b0-1797394335602.json`
has SHA-256 `e06ca97c24d98e53a9b4ed97e58de040e809bad13443c995281a6046ce189ff1`.

Nearest-rank p50 / p95 in milliseconds, rounded to two decimals.

| Vehicles / hazards | Audience | Legality cold | Legality warm | Preview cold | Preview warm |
| --- | --- | --- | --- | --- | --- |
| 12 / 100 | GM | 1.02 / 1.17 | 1.04 / 1.11 | 1.10 / 1.25 | 1.04 / 1.17 |
| 12 / 100 | Owner | 1.05 / 1.13 | 1.05 / 1.16 | 1.05 / 1.20 | 1.07 / 1.24 |
| 48 / 400 stress | GM | 4.52 / 4.98 | 4.51 / 4.83 | 4.47 / 4.77 | 4.44 / 4.77 |
| 48 / 400 stress | Owner | 8.73 / 8.97 | 4.60 / 8.61 | 4.68 / 6.63 | 8.07 / 8.33 |

All eight reference cells met the proposed limit for this component. Stress is
reported separately. The fixed run order and uncontrolled host load preclude
attributing timing differences to roles. Native delivery, privacy, other
operations and the full P0 matrix remain open.

### Isolated Chromium and Node rerun

Use `node scripts/benchmark-public-movement.mjs --chromium` from a clean tree.
Set `BA_PLAYWRIGHT_MODULE` to an external Playwright package directory and
`PLAYWRIGHT_BROWSERS_PATH` to the matching installed browser cache. Omit
`--chromium` to run Node. No Foundry instance or application server is needed.

The script launches a fresh headless Chromium process. Playwright supplies
the page and allowed tracked modules in memory and aborts unexpected page
requests. The shared sampler uses the page's own clock and JavaScript engine.
Each cell receives a fresh serialized fixture and checks the projected result
against Node outside the timer on every call. The page must be visible at
cell entry. The viewport is 1280 × 900. This measures browser computation only.
Roles are synthetic. No DOM presentation, real authentication, Foundry APIs,
network latency or cold browser startup is measured.

Clean commit `9b57ca3ebf700984767ff6b947885a2a05f4518c` ran on the host and
Node version above with Playwright 1.65.2 and Chromium 159.0.8154.6. Both
format-2 JSON files retained identical fixtures and projected results. Fixture
hashes match the original 12/100 and 48/400 inputs. Recomputing nearest ranks
from all 6,400 retained observations reproduced every recorded median and p95.

| Engine and fixture | Operation | GM cold | GM warm | Owner cold | Owner warm |
| --- | --- | --- | --- | --- | --- |
| Chromium 12/100 | Legality | 2.60 / 2.80 | 2.40 / 2.60 | 2.60 / 2.80 | 2.60 / 2.80 |
| Chromium 12/100 | Preview | 2.60 / 2.80 | 2.50 / 2.70 | 2.60 / 2.80 | 2.50 / 2.70 |
| Chromium 48/400 | Legality | 11.00 / 11.40 | 10.90 / 11.20 | 10.80 / 11.30 | 6.40 / 6.80 |
| Chromium 48/400 | Preview | 6.30 / 6.60 | 6.40 / 10.80 | 10.20 / 10.90 | 6.30 / 6.60 |
| Node 12/100 | Legality | 1.06 / 1.18 | 1.04 / 1.14 | 1.08 / 1.21 | 1.08 / 1.20 |
| Node 12/100 | Preview | 1.06 / 1.29 | 1.03 / 1.13 | 1.04 / 1.16 | 1.04 / 1.18 |
| Node 48/400 | Legality | 4.76 / 8.54 | 8.01 / 8.29 | 4.64 / 4.98 | 4.54 / 4.80 |
| Node 48/400 | Preview | 4.58 / 4.84 | 4.87 / 8.39 | 8.02 / 8.78 | 4.53 / 8.14 |

All 12/100 cells met the proposed 50 ms p95 component budget. Interpret
Chromium p50 / p95 in ms with its observed 0.1 ms quantization.

A later Chromium run at `d77e8688`, after a fix to how the script finds
Playwright, had a worst p95 of 2.5 ms at 12/100 and 6.5 ms at 48/400.

All four raw files, including the first Node run, are kept outside Git in the
workspace's `bench-results/ballistic-asphalt-97-public-movement/` directory.

| File | SHA-256 |
| --- | --- |
| `public-movement-chromium-9b57ca3ebf700984767ff6b947885a2a05f4518c-1797394794896.json` | `a103ac345ed011be53d070a1ab0d673fe121f8029eac7ecad7b545be2812f765` |
| `public-movement-node-9b57ca3ebf700984767ff6b947885a2a05f4518c-1797394818983.json` | `2bbf638ded69369afa4c89065ad289c71ca2e0c712a443b40acd44a116030dd0` |
| `public-movement-chromium-d77e86881413830bbb76bf1d4c8e4b540d79ea63-1797395135492.json` | `550e185d0bb0feb065f8326873e44bdcc3d5221fe2ef39e592c476bda8af076e` |
