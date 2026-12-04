# Movement admission and saved Token geometry

This engineering increment rejects initially illegal vehicle moves before derived
handling writes and reads saved Token geometry independently of display animation.
It changes no pure movement formula, source-derived rule outcome or certified
profile. Full asynchronous read sets, fencing and durable recovery remain open.

## Regressions and independent review

`bce2c62` adds read-only preparation before generic equipment handling refresh.
Eleven adapter cases previously reached a write before rejecting budget, maneuver,
ownership, order, contact, driver, wheel, pending-operation or maneuver-slot errors.
Their failures remain in `movement-preflight-before-tests.txt`.

The first draft reused that plan after refresh. Independent review showed that a
callback during refresh could spend the budget while the stale plan still moved.
`movement-preflight-before-refresh-check-tests.txt` records that failed draft.
The final code also prepares again after refresh, preserving the former fresh
post-refresh calculation. Initially illegal moves have zero gameplay update
attempts/dice; a move made illegal during refresh may retain that derived write.
Legal commits intentionally prepare twice. No full concurrency guarantee follows.

Native testing of the first identified archive then exposed a separate existing
boundary: saved target coordinates were 150/400 pixels while its live properties
were still interpolating from 1000/1000. The planner read that display position and
missed contact. Distinct `movement-preflight-live-bce2c62-*-results.json` diagnostics
and the final failed `movement-preflight-live-bce2c62-results.json` retain this
finding. Some earlier attempts also captured Foundry `#postNotification` exceptions;
the final failed diagnostic had no page errors but still missed contact. None of
those attempts is promoted to a successful archive check.

Code `7facba6` reads X/Y, rotation and width/height from public
`TokenDocument.toObject(true)` in the shared geometry reader. Commit conversion
also uses saved dimensions. Queued weapon impacts, collision control consequences,
dropped-field orientation and the wheel-loss fallback use the corresponding saved
or already admitted heading. Independent review checked Foundry 14.370's animation
implementation and these consumer boundaries. Other services' geometry, Drawing
animation and complete read-set consistency are not certified here.

Two saved-versus-displayed geometry tests failed the earlier code
(`movement-source-geometry-before-tests.txt`). The source-counter test diverges all
five geometry fields and verifies commit offset conversion. Three additional
adapter characterizations cover queued impact, collision and dropped-field
headings. The full source passes 854 tests, required source/installed-core checks
and the external-prose check. These are engineering checks, not new Classic oracles.

## Identified archive and native checks

The final clean commit is `7facba61e1443bb0306e547106f932768ff74d91`. Its archive
contains 95 runtime/notice files; `internal-7facba6-install.json` confirms exact
installed bytes and no extra system files.

| Artifact | SHA-256 |
| --- | --- |
| `internal-7facba6.zip` | `696f8e8e0380c26ead1141c94b3798b47d53a887d2b4454b1c513059379d7fa4` |
| `internal-7facba6-source.zip` | `e9ea706d8bb912a1b246cb92232dfda32d15fb47f01d1b31d67d5ad4fc01e1e7` |

`movement-preflight-live-7facba6-results.json` records the completed task-only run
on Foundry 14.370, Node 24.22.3 and Chromium 159.0.8154.6 with separate GM/owner
clients in `ba-p0-lab`. Four real owner chat requests reject excess distance, zero
bend, movement order and contact with zero locally observed Actor/Item/Token/
Setting update attempts and no dice. All probe Actors, Token sources and encounter
remain unchanged. Failed chat receipts and fixture setup/restoration are outside
that zero-gameplay-attempt window.

Default Token animation remains enabled in the contact fixture. The final gather
records the saved target center 1.75/4.5 inches; it does not separately measure
instantaneous display divergence in that final sample. Earlier native diagnostics
and the focused divergence tests establish the identified boundary.

A wrapped actual Actor update injects persisted movement spending during handling
refresh. The command rejects for insufficient budget, keeps Token Y at 500 and
rolls no dice. Its two Actor update attempts are the derived refresh and injected
spending; this is not a zero-write case. No Token update is attempted.

Native owner Space activation of Preview and Commit then produces the same
center 1.75/4.5 inches: Token 150/400 pixels, rotation zero and one inch spent.
The deliberately stale equipment bonus changes from minus one to zero and HC
three to four. Owner reload retains full measured pose, budget, HC/equipment
state and completed receipt status. It does not compare the entire report text.
No page errors were captured. Both clients' original Actor JSON, encounter,
viewed/active scene and pause state are restored with no probe Actors/scenes.
The final harness waits for a ready canvas before fixture preparation. No new
sheet layout, screen-reader, human-round or overall accessibility claim follows.

## Browser performance

The existing benchmark was rerun against this same clean, installed commit at
1280 × 900 with visible GM/owner pages. Twenty warm-ups precede each set of 200
raw samples: four fixture/audience groups, seven operation/input modes and 5,600
samples total. The source-fixture checksum is checked; recorded snapshot hashes
agree between roles. Normalized snapshots are not retained for independent
rehashing. Both
post-timing observer probes reject. Hardware remains i7-14700KF, 28 logical CPUs,
34,117,865,472 bytes RAM and Windows 10.0.26300.

| Vehicles / hazards | Worst role gather p95 | Worst pure plan/result p95 | Worst full-preview CPU p95 | Graphic submission p95 |
| --- | ---: | ---: | ---: | ---: |
| 12 / 100 | 0.3 ms | 2.3 ms | 2.4 ms | 0.1 ms |
| 48 / 400 | 1.0 ms | 9.2 ms | 9.8 ms | 0.1 ms |

`browser-movement-7facba6.json` retains all samples;
`browser-movement-verification-7facba6.json` recomputes nearest-rank p50/p95 and
checks both clients against the original native baselines after benchmark cleanup.
All percentiles and cleanup flags pass, with no benchmark global, scene or preview
left. The first read-only verifier assumed an object viewport; it was corrected
to the benchmark's recorded array format without rerunning the measurement.

Saved-source reads clone Token data; no new application cache is introduced.
These warm browser CPU measurements do not time network/database latency, GPU
completion, displayed frames, cold login or the commit path's two preparations.
Earlier measurements retain their original commit attribution. Full performance,
privacy/projection, writer admission, P2, source-conformance and human/AT gates
remain open. Inventory identities/mappings are unchanged and no release occurs.
