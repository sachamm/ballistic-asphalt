# P0 persisted receipt experiment

December 3, 2026; Foundry 14.370, Chromium 159.0.8154.6, Windows x64.
Only the `complete-plan` task's disposable world and runtime were used.
This is storage evidence for the architecture decision, not a runtime feature or
P2 acceptance. Neither experiment module is registered or included in installs.

`experiments/architecture/foundry-receipt-store.mjs` adapts the P0 replay store to
an explicitly configured set of persisted scalar fields. Each Actor, embedded
Item or Token update includes its absolute intended values and an effect receipt
in the same update. It verifies the observed values and receipts after return.
The plan and status live as JSON text in a separate public Journal flag. Existing
intent cannot be replaced under the same identity. Unknown versions/statuses,
invalid effect identities/sequences, unconfigured fields, inherited values and
malformed receipts stop processing. This is a deliberately small experimental
format, not the full command/read-set contract.

The first live run found that Foundry expanded dotted field-path keys inside the
plain object journal, even when the root used a replacement operator. Its loaded
plan then differed from the configured flat projection. JSON text preserves
those literal keys. The failed candidate was retained as evidence, not accepted.

## Observed persistence boundaries

The original probe has three ordered effects: Actor allowance/armor scalars,
embedded-Item ammunition and Token coordinates. These are storage probes, not a
claim that one gameplay command should combine these fields. Failure was injected
before each target call and after its successful response but before the replay
engine received acknowledgment: six cases total.

| Check | Actual result |
| --- | --- |
| Six target-boundary interruptions | Every journal became `recovery-required`. |
| Ordinary retry in each case | Zero target write calls; remained paused. |
| Explicit reconciliation | Intended values reached; exactly one receipt per target effect. |
| Task-server process restart and GM reconnect | All five completed journals and their values/receipts survived; the sixth uncertain journal remained uncertain. |
| Sixth case after restart | Ordinary retry stayed paused; explicit reconciliation completed with one receipt per effect. |
| Separate player reconnect | All probe journals and Actor/Item/Token receipts were delivered, as expected for public-information data. |
| Actual `preUpdateActor` hook cancellation | Target stayed unchanged, receipt absent, journal became recovery-required; later explicit reconciliation completed. |
| Actual `preUpdateJournalEntry` hook cancellation | Save rejected; persisted status stayed prepared; that adapter refused further replay. |

The task server's owning process and command line were verified before stopping
it. Only its own stale lock was removed after the listener closed. This controlled
restart is evidence of persisted probe state, not a general resolver-handoff test.

The first retry-count metric was invalid because the counter stopped incrementing
after the injected failure. Its raw file remains separate. All six cases were
rerun with an unconditional counter and a direct before/after ordinary-retry
measurement; all measured zero. After review corrections, all six were rerun
again with the final adapter and passed.

Raw task-runtime evidence: `receipt-storage-live-results.json`, its separately
retained initial file, and `receipt-canceled-live-results.json`. No world data,
runtime configuration or generated evidence is committed.

## Limits before runtime integration

The later [replay-state inspection](replay-state-inspection.md) rejects conflicting
known receipt placement/prefixes and target values before nonterminal replay,
then checks fresh suffix targets. Its native old/new comparison remains separate
from the interruption cases above. It does not repair the write-barrier or
durable-uncertainty limits below.

The [encoding correction](receipt-encoding-verification.md) rejects lossy sparse
arrays, unsupported properties/prototypes, accessors and cycles before new intent
is saved. Its committed modules have isolated native rejection/control/reload
evidence through transient imports; they remain outside runtime registration.
This is selected serialization admission, not the complete P2 journal schema.

The [shared envelope contract](experiment-journal-envelope.md) additionally admits
exact journal/plan/effect metadata before generic replay and Foundry save/load,
including terminal records. Unknown data is retained for inspection rather than
silently ignored. Its native evidence does not establish complete payload schemas,
target authority, monotonic statuses or a write barrier.

Its [store-local receipt/path checks](experiment-journal-envelope.md#store-receipt-and-path-array-validation)
now reject lossy array/configuration shapes before methods, copies and writes.
The native record separates persisted malformed JSON from local working flags;
it does not claim that JavaScript-only properties survive persistence.

The later [write-barrier audit](recovery-write-barriers.md) tests ordinary stale
payloads and public batch cancellation on the same installed build. Stale values,
receipt arrays and synthetic epochs can overwrite newer state. A false-return
client pre-update omits only that batch operation while others commit; a thrown
client-preflight exception stops the tested batch before changes. Neither result
adds a general expected-state predicate, crash transaction or handoff barrier.

Post-update inspection detects canceled or cleaned updates; it does not provide
server compare-and-swap. The observations do not prove crash atomicity at every
internal database write boundary. Receipts and intended fields were sent in one
document update; cross-document atomicity remains unavailable.

A failed journal save latches this adapter closed in memory. That latch does not
survive reload and provides no fencing against another tab, resolver or delayed
write. Never reopen processing merely because a fresh adapter can be constructed.
Production needs the plan's admission pause, drained-write barrier, persisted
inspection/reconciliation and handoff protocol. The experiment has no command
queue, requester/payload binding, complete asynchronous dependency read set,
creation/deletion/tombstone recovery, archive/compaction or migration support.
It cannot repair the legacy interrupted-move or phase-damage workflows in place.

Only public-information data is eligible. Restricted journal ownership does not
provide confidentiality on the tested core; private workflows remain unavailable.
The P0 browser/performance/visibility matrices and P1 source/profile gates still
apply before promoting the persistence candidate into runtime.
