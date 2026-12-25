# Public movement projection measurement · #97

> **These timings are for old code.** They were taken on 2026-12-15 at commits
> `f82811b8`, `9b57ca3e` and `d77e8688`. The movement planner has since gained
> terrain, water, rubble, jump and searchlight checks. No timing has been taken
> on the newer planner, so none of the figures below shows that current code
> meets the 50 ms limit. Rerun the script on a quiet machine for that.
>
> On 2026-12-24 the planner on `main` at `ef30131a` still gave the same fixtures
> and the same projected results as every retained file. The fixture has no
> terrain Regions, water, rubble, jump or blinded driver, so neither the timings
> nor that comparison covers those checks.

Run `node scripts/benchmark-public-movement.mjs` on a clean commit. The script
prints the path to its ignored JSON file in `dist/benchmarks/`. Each file contains
the exact inputs, projected outputs, environment and all 3,200 measured samples.
Inspect every cell separately. Exit fails if any 12/100 p95 exceeds 50 ms.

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

## Isolated Chromium and Node rerun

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
