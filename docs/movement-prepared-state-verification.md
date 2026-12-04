# Prepared turn state: recorded verification

The [coherence correction](movement-prepared-state.md) makes the ordinary Move
write use the same final prepared local state as its expenditure calculation.
It changes the replacement base, maneuver maximum and trace prefix, without
adding a read-set or concurrency fence.

## Identified source and archive

Source `e38cdd411a3bce16320e0fd0fba7b8aa36206556` has a verified 101-file system
archive and matching 312-entry / 291-file corresponding-source archive. System
SHA-256 is
`2efab713fc0472a408f75c96b7403be31efdc8ef98ba2097320344f4614228f6`;
source SHA-256 is
`6fa631b4be510200c9034b7c64e007c0c248691d2ccc2421ec90bac86098b61c`.
There is no version, channel, release or deployment change.

All 1,540 tests pass, including four new before/initial-gather/handling-refresh/
final-gather characterizations. They retain acknowledged additional data,
maneuver value and trace prefix, while using the fresh expenditure and committing
the expected pose. The required check reports six JSON files and 204 JavaScript
modules; the original-prose check passes for 291 files at this source commit.
Independent engineering and motion source review approved the two-line service
correction. Pure rule helpers and the gather/Preview implementations are unchanged.

## Native acknowledged state before and after

The isolated `complete-plan` / `ba-p0-lab` runtime uses Foundry 14.370, Node
24.22.3 and Chromium 159.0.8154.6, with GM/owner clients at 1280×900. The harness
checks installed archive bytes and reloads both clients with cache disabled
before restoring normal browser cache behavior.

An actual owner request on `1cc172a` pauses final gathering at a later participant
lookup. An acknowledged Actor update saves spent movement 0.25, maneuver maximum
2, an existing trace point and an additional marker object. The final plan uses
the fresh spent value and commits expenditure 1.25, but the older merge base
drops the marker/trace prefix and writes maneuver 0. This demonstrates mixed
prepared state in the existing application, not a newly sourced rule outcome.

Five actual requests on the corrected archive cover state acknowledged before
capture (GM), during initial gathering (owner), during handling refresh (GM), and
during final gathering (owner and GM). All complete with expenditure 1.25 and
maneuver 2. The saved marker and existing trace prefix exactly equal their
acknowledged native source values; the new path follows that prefix. The final
trace pose is X=1.75/Y=4.5/rotation=0 and the saved Token is X=150/Y=400. No dice
are rolled.

The injection awaits a real Actor update before copying saved source state and
releasing the lookup, or returning from the refresh wrapper. Actual authenticated
terminal messages retain author/action/payload. These are successful mutations,
not zero-write cases. Earlier injection stages can have a later handling write;
refresh/final observation windows begin after the acknowledged update.

Both clients restore original Actor/encounter/active-and-viewed-scene/pause/
targets/controls state and show probe documents/UI/globals absent. Own matching
chat nodes/animations settle before fixture-message deletion; the bounded
post-cleanup observation reports no page errors. Wrapper/hook/message removals
are awaited cleanup actions, not additional identity/absence proofs.

## Fresh regressions and measurement boundary

The geometry suite repeats all 18 held rejections and healthy controls. The
participant suite repeats all 13 rejections, harmless-note completion, healthy
GM/owner requests and fresh-refresh control. Their existing prior-handling versus
post-release traced-update/dice distinctions remain unchanged; Chat receipts are
outside those traces.

The projection suite repeats eight exact owner endpoints/patches, four GM scalar
controls, both contact transitions and oil difficulty 1→3. Its 23 local guards,
five settled held Preview handlers, 24 error/ring renders and 48 long-note renders
pass. Each suite restores both client baselines, with a single completed result
log and no errors. No general 72-cell, human/AT or animation-on rerun is claimed.

No new benchmark is run for this correction. The timed pure, gathering, Preview
and prepared-graphic implementations are unchanged; the changed ordinary Move
write is outside the [identified `1cc172a` measurements](movement-participant-verification.md#fresh-regressions-and-browser-benchmark).
Those measurements retain their exact archive identity. No current Move-write
latency, causal speedup or full performance-matrix claim follows.

## Evidence and remaining limits

Files are retained under
`C:/Users/sacha/Projects/runtime/foundry/development/ballistic-asphalt/complete-plan`:

| File | SHA-256 |
| --- | --- |
| `movement-prepared-state-live-before-1cc172a-results.json` | `2ce74d47a126c5663bdc0ebb8dc5e2c835d55d062d4d36cca1057c888c9909be` |
| `movement-prepared-state-live-after-e38cdd4-results.json` | `9b1806d043b4f922247235317eea882e53156e8327f04b77a812510c71315cb6` |
| `movement-geometry-live-after-e38cdd4-results.json` | `cc486c44e941dbd89770dec2bb92cd9f879e3354d93fc0a3caa8b6448d4c762e` |
| `movement-participant-live-after-e38cdd4-results.json` | `cc0843de9f1f1716ab2407203fdb6d418b3e692acf993db75022ea0f87f5e4c9` |
| `token-position-live-after-e38cdd4-results.json` | `cc24609de784d433ac5a637e06ff8810785349576e70dcac2c75810d59f48017` |
| `build-movement-prepared-state-harness.mjs` | `5c5ba5462c92c52d18a3ae52feb19631cf39853c11296b34cce704a4a7875b6f` |
| `movement-prepared-state-body.txt` | `dd4f2f5f49bc9e089262138145e018b8d99648443a5dab826cc9ead266b236a5` |

Independent engineering and motion native review matched archive/install/source
bytes, acknowledged source values, authenticated receipts, exact trace paths,
retained fields, dice and cleanup. Both also verified the fresh geometry and
participant rejection/healthy-control records, recomputed scalar projections,
replayed the contact/oil plans without mutation, and matched projection controls,
guard/held-handler/render counts, hashes, single-result logs and both cleanups.
All five complete acknowledged-prefix-plus-swept-path traces were independently
recomputed and matched their saved values.

This retains values present at the final local capture. Changes after that
capture or during/after the subsequent Actor update remain outside the fix.
Own-input freshness, complete read sets, native wall/bounds/region/history
constraints, crash/later-special placement, atomicity, durable recovery, privacy,
source conformance and full P0/P3 gates remain open.
