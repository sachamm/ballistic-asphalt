# Speed admission: recorded verification

The [bounded contract](speed-admission.md) moves unchanged speed admission before
the derived handling refresh and rebuilds it afterward. It changes no numeric
rule, sheet/model, Token requirement, encounter checkpoint or later speed effect.

## Source and automated checks

Source `5a72cfd3d5650d91a23b2c76d7e9ee0e2008833d` has a byte-verified 98-file
internal install and matching 291-entry source archive on Foundry 14.370,
Node 24.22.3 and Chromium 159.0.8154.6. Both disposable GM/owner clients use
1280 × 900 viewports in the reserved task runtime.

- System ZIP SHA-256: `ddfa7bc365097fb02924a9e047049581560bddbc205adf74d21d4d2f0f97bfae`.
- Corresponding-source SHA-256: `1a4571e0f4e3470ad3d3fe9ffcf127de55c592c9a116b8f0afb09f470d08be47`.

Thirty-nine new characterization tests bring the full suite to 1,269: 24 initially
invalid requests assert full fixture state equality and zero writes/dice; nine
valid controls retain existing effects; five handling-hook losses stop after
the preceding derived write; one speed/direction hook verifies rebuilt braking
difficulty, tire formula and local direction. Valid edge cases include unchanged
targets, overspeed deceleration, full-stop reversal, fractional steps, braking
without a plant and operation without a Token. These are application regression
expectations, not newly refereed source-rule oracles.

Both independent engineering and motion/source reviewers compared the extracted
admission statements to the preceding branch and the effect statements to the
unchanged original. They confirmed exact equivalence, fresh local/speed use and
the absence of a new Token requirement. Required checks pass for six JSON files
and 195 modules, all tests, installed-core models/templates and external prose.
The old-service characterization runs the same 39 tests against `e69a22a`: fifteen
pass and all 24 initial rejection cases fail their no-write assertions. The
temporary script restores the exact current service in a finally block.

## Actual archive observations

`speed-admission-live-before-e69a22a-results.json` reproduces the ordering bug:
an owner request exceeding acceleration fails, but first changes handling class
three to four and equipment handling −1 to zero. It records one measured Actor
update, with no dice. The old archive remains identified separately.

`speed-admission-live-after-5a72cfd-results.json` compares every installed file
to the new archive. Initial client reloads disable HTTP cache and reject an active
service worker; normal cache behavior is restored. Disposable fixture resets
occur outside measured windows and do not represent legal consecutive play or
recovery. Requests use the actual chat command and GM resolver, with unforced dice.

| Case | Observation |
| --- | --- |
| 22 initial rejection windows | Eleven cases each for GM and owner cover acceleration, non-step target, power, driver, special maneuver, movement-started state, prior speed change, reversal, powered limit, deceleration and missing wheels. Each result has its expected rejection reason; measured GM Actor/Item/Token/Setting/Drawing updates, Drawing creations and dice are zero. Full fixture Actor/embedded Item, Token, Drawing and encounter JSON is unchanged. |
| Four healthy owner controls | Acceleration to 15, free braking to 10, rapid braking 35 to zero and an unchanged target all complete. Rapid braking records difficulty seven and two points of wear per tire. These high-handling fixture controls require no control die; numerical tire damage uses the existing dice adapter. |
| Three post-refresh losses | After acknowledged handling refresh is held, separate document updates empty power, lower acceleration or mark the turn's speed change. Raw pre-release traces contain the derived Actor update and one injected Actor update, with no dice. After release, each request rejects with no further measured game writes/dice and identical full fixture JSON. The preceding updates remain; this is not a zero-write command or rollback claim. |
| Rebuilt braking | A held refresh is followed by a separate speed 35→40 and last-direction −1 update. After release, braking uses difficulty nine and four actual 1d6 tire-wear rolls, stops at zero and retains direction −1. The three post-release Actor updates are control, speed and tire records. The actual rolls/outcomes remain in the raw record. |
| Owner reload and cleanup | The final speed, handling, turn state, tires and power match after owner reload. Both clients then restore original Actor JSON, encounter, viewed/active scene, pause, targets and controlled IDs; probe absence is asserted. Awaited cleanup removes disposable Actors/scene/messages and restores the GM update/dice hooks and wrappers, without a separate identity assertion. |

No page errors are recorded. The first successful new-archive run is retained as
`before-prerelease-trace`; the final rerun adds attribution of the preceding
handling/injected updates. No UI files changed, so the preceding grenade archive's
normal/error matrices are historical rather than relabeled as new measurements.

Old raw SHA-256:
`fd8b640cb71935db377bf099dc4abc2660cf8fc4ccc2230488b0aee3c6423720`.
Final new-archive raw SHA-256:
`4d8000f194ad638df4c55da0db1a643ed0cb0b30fc09d2f77c984ecb359c41e8`.

## Remaining limits

The command still uses captured encounter state. Its existing driver helper also
consults live encounter membership; those reads are not one fenced snapshot.
Speed is outside the movement/attack live authority checkpoints. Rapid braking
still awaits an inner handling refresh before control effects. Later updates,
equipment refresh and wear retain partial-failure windows. This increment grants
no complete read-set, atomicity, source conformance, durable recovery or P0/P2
completion credit.
