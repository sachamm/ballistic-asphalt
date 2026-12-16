# Public Node projection measurement · #97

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
