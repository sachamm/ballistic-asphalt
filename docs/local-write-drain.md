# Local outstanding-write accounting experiment

Source `3d8d7691d1f2e20d40991170f03d1f096d2dc2c8` adds
`experiments/architecture/local-write-drain.mjs` outside runtime registration and
the install archive. It is one component of the manual-drain investigation, not
a production recovery feature or a global write barrier.

`run(id, callback)` records a pending operation before invoking its callback.
`drain()` closes callback admission and fulfills only after every registered
returned promise has settled. An observed callback throw/rejection closes
admission immediately and retains that operation as uncertain while other
accepted operations remain tracked. Invalid-ID, duplicate-ID and capacity
admission errors do not themselves close the ledger. IDs cannot be reused during
the instance's lifetime; its bounded 1,024-entry history is not pruned. There is
no reopen, retry, timeout-as-success or cancellation-as-drain operation.

Snapshots contain immutable detached ID arrays, not callback results or error
messages. `acknowledged` means callback fulfillment, including `undefined` or
`false`; it does not establish a persisted target value or receipt. `uncertain`
records rejection, regardless of whether the underlying write applied. Callers
must handle the `run()` rejection separately from the fulfilling drain status,
return the full operation promise, and inspect persisted state afterward.
Unreturned asynchronous work is outside the guarantee. A callback that waits
for its own drain creates a circular dependency and will not settle; no deadlock
detection or scheduler termination guarantee is provided.

## Component checks and independent correction

Twenty-two focused cases cover five preimplementation scheduling fixtures,
reentrant closure, concurrent pending/rejected operations, synthetic lost
acknowledgment, synchronous throws, thenables, indefinite pending state, detached
snapshots, duplicate IDs, noncoercing admission, capacity and independent ledgers.
The full suite passes 2,251 tests; source checks cover six JSON files and 226
JavaScript modules. Installed-core and external prose checks also pass.

Independent engineering review reproduced a flaw in the initial uncommitted
`Promise.resolve(result).then(...)` implementation: decorated native Promises
could throw synchronously or invoke both handlers, stranding or changing an
entry. The committed candidate uses a fresh ordinary Promise to assimilate the
callback result with once-only resolution. Four regressions cover throwing own
constructor/then accessors and both duplicate-callback orders, including a throw
after settlement. Both source reviewers approved the corrected candidate. This
does not establish safety against arbitrary replacement of global Promise APIs.

## Native document observations

The task's isolated Foundry 14.370 world runs runtime archive `19236c5`; the new
committed experiment is copied to a unique temporary module directory, checked
against Git and served bytes, then transiently imported. No system lifecycle or
production command path imports it. Chromium 159.0.8154.6 connects actual GM and
owner users, whose literal IDs and roles 4/1 are asserted. A synthetic driver
Actor starts each case at health 3; its absolute update requests health 2.

Eight cases cover these four boundaries once per user:

| Boundary | Observation before release / final result |
| --- | --- |
| Held instance `_preUpdate` before the ordinary native update | Pending ledger, unchanged health 3 and zero traced Actor pre-update hook attempts. Release completes one attempt and health 2, then marks the callback acknowledged. |
| Held callback after the native update response | Health is already 2 with one attempt, but the ledger remains pending until the callback is released. |
| Synthetic exception after the native response | Health remains 2 with one attempt; the rejected callback is retained as uncertain. This injects application acknowledgment loss after a successful response, not a real network interruption. |
| Native instance `_preUpdate` returns false | The update fulfills with `undefined`, zero traced attempts and unchanged health 3. The ledger correctly records callback fulfillment; this is not evidence of a successful target mutation. |

Every case refuses a later callback before invoking it. Complete target source
JSON agrees with both clients after reload: sixteen target reload observations.
These are direct document API probes, not game commands or source-rule outcomes.
The pending checks are observations while a controlled promise is held, not a
proof that every possible later operation has been discovered. Mixed concurrent
operations and decorated Promise failures have component coverage only.

The native harness verifies all 104 installed runtime files and 208 served
runtime observations against the existing archive, SHA-256
`a18ae86edb22268aa8c8599de2f05b9fb66de8c2dc9009313e2f31b04e7a2915`.
The transient experiment has two served observations and source SHA-256
`4088732650c36998a26c4fe600e2c8b45bc587e6cddf2806c4f44ee602c7f651`.
No new install archive or performance/layout claim follows from this experiment.

External task-runtime artifact `local-write-drain-3d8d769-results.json` has
SHA-256 `b773ea6dfc392097ee93cbd5d8234830d4ae2ed7c3ebfe2fcc80975a08c313bf`.
Its accepted run has no captured page errors. Instance callback restoration is
explicitly checked in every case; hooks/globals are removed and clients reloaded.
Temporary module files and the fixture Actor are removed. Both sixteen-field
baseline comparisons pass: user/role/GM flag/world/build, complete
Actors/Items/Journals/Scenes, encounter, active/viewed scene, pause, targets,
controls and message IDs. This is not a complete hook-descriptor audit. Both independent reviewers approved
the bounded native evidence and final documentation.

## Remaining recovery boundary

A settled local ledger does not stop another ledger, tab, GM, owner, macro,
module or unregistered operation. It does not persist through reload or process
loss, authenticate a resolver, fence stale writes, compare expected values,
inspect receipts, or authorize reconciliation. A fresh instance starts empty and
cannot be used as evidence that an old worker drained. Fulfilled callbacks still
require target-state/receipt checks. Rejected operations remain uncertain even
when all returned promises have settled.

The [write-barrier audit](recovery-write-barriers.md) remains applicable. Production
needs durable paused admission and uncertainty, complete registered writer scope,
actual cross-resolver quiescence or the controlled restart fallback, authoritative
persisted-state inspection, and explicit reconciliation before new admission.
Private storage, complete action plans/read sets, creation/deletion history,
deduplication, migration/archive and human/AT workflow gates remain open.
