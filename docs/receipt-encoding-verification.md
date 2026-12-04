# Recovery experiment JSON encoding

Commit `ca35cee31acbb99f7b95b3cf000a94496d9c0566` hardens the original P0
experiment's finite-JSON boundary. The experiment remains excluded from the
runtime package and lifecycle. This does not fix the native stale-write/batch
limits in the [write-barrier audit](recovery-write-barriers.md) or complete P2.

## Corrected data-loss cases

The previous encoder transformed a one-hole array into an empty array, emitted
unreadable JSON for two holes and omitted extra array properties. It also read
accessors and overflowed the stack on cycles. Ten new checks failed before the
correction, retained externally in `journal-encoding-before-tests.txt`.

The encoder now requires finite primitive values, plain objects and ordinary
dense arrays with enumerable own data properties. It rejects holes, extra array
keys, symbol/nonenumerable properties, accessors, cycles and nonstandard array
prototypes. It reads property descriptors rather than invoking getters. An active
recursion-path set rejects cycles while allowing shared finite references. Object
keys still sort deterministically; supported dense data retains readable JSON.

Plan construction validates before destructuring, mapping, spreading or copying.
Independent review found an additional first-draft gap: an inherited custom-array
`map` getter could replace the effect list after validation. The regression in
`journal-encoding-before-prototype-guard-tests.txt` failed that draft; the final
ordinary-prototype guard rejects it before the getter runs or effects disappear.
This is a data-shape boundary, not a sandbox against arbitrary executable proxies,
modified global intrinsics or every extreme nesting/resource-exhaustion case.

Twelve new tests bring the full suite to 866 passing checks. They include empty
and healthy journal preservation, zero write attempts for malformed arrays,
deterministic dense round trips, shared references, descriptor/cycle rejection
and construction before copying. Existing replay/failure-boundary checks remain
passing. Required source and external-prose checks pass. No game-rule outcome or
persisted format version changes.

Previously lost array information cannot be reconstructed. Unreadable existing
journal text still stops loading for explicit inspection; no guessed migration
or automatic replay is introduced.

## Transient native experiment

`journal-encoding-live-ca35cee-results.json` records the completed isolated run:
Foundry 14.370, Node 24.22.3 and Chromium 159.0.8154.6, separate authenticated GM
and owner clients in `ba-p0-lab`. The installed runtime remains the exact 95-file
`7facba6` archive. The test reads the two experiment modules from the identified
Git commit, then imports them through browser data URLs. Only the store's relative
import specifier is redirected to the pinned replay-module URL; the loaded-store
hash is recorded separately. No experiment file is copied into the system install
and no automatic lifecycle registration is added.

| Committed module | SHA-256 |
| --- | --- |
| `experiments/architecture/effect-replay.mjs` | `e2e10fad8e8176a8488e807854aebe3ab31b71183d8e7d7211db09392ae7fc2e` |
| `experiments/architecture/foundry-receipt-store.mjs` | `6ec3b59af8542f932745957899443b3a45d136ffafc36b3cc047fa8d40357cef` |

Eight malformed shapes are tested against both an empty journal and a healthy
completed journal: sixteen save-admission cases. Every case throws TypeError with
zero getter calls, zero locally measured Actor/Item/Token/Setting/Journal update
attempts and no dice. Full serialized probe Actor and Journal sources stay
unchanged. These are storage-adapter calls with synthetic public data, not native
game-rule commands or a source oracle.
The malformed custom-prototype browser case tests store admission; rejection
before plan construction's inherited map getter is exercised by the unit regression.

The healthy control saves prepared intent, applies one Actor scalar plus its
receipt, and saves complete status: three measured update attempts. Health changes
three to two, one effect receipt is retained and the journal is readable JSON.
Owner reload retains health two, that receipt, complete status, zero random entries
and the intended before/after values three/two. This confirms the selected ordinary
save/reload path; no process-crash, concurrent-writer or automatic-recovery claim
is inferred.

No page errors are captured. The final harness checks both clients' original Actor
JSON, encounter, viewed/active scene and pause state after removing its synthetic
Actor/Journal, callbacks and probe global. All cleanup flags pass. Browser module
imports are transient experiment execution, not runtime deployment or a claim that
ES module caches are explicitly unloaded.

## Remaining gates

This correction does not supply a complete journal/command/randomness schema,
immutable read sets, monotonic status enforcement, CAS/fencing, durable uncertainty,
handoff, archive/migration or private storage. It adds no rule/procedure mapping
or denominator. Human/AT, source conformance and full-plan acceptance remain open.
No release, channel, license or compatibility claim changes.
