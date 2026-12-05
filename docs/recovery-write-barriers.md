# Public recovery write-barrier audit

The later [native supplied-ID creation audit](native-creation-audit.md) separates
root JournalEntry replacement, embedded single-entry/batch behavior, two-GM
client overlap and parent replacement. Supplied IDs do not add a universal
create-once or retained-history guarantee. Its exact topology and fault limits
remain separate from the update/batch observations below.

December 4, 2026, Foundry 14.370. This bounded API/storage investigation follows
the [persisted receipt experiment](receipt-storage-experiment.md); it does not
activate that experiment or complete P2. The source checkout is
`284497274e55cf52a58a064f52585b9bbee1f6d3`, with its previously identified runtime
archive `7facba61e1443bb0306e547106f932768ff74d91` installed. The intervening commit
contains documentation only. All probes use public synthetic data in the isolated
task world `ba-p0-lab`, separate authenticated GM and owner clients, Node 24.22.3
and Chromium 159.0.8154.6. No campaign or private data is used.

## Inspected API boundary

The installed `common/abstract/document.mjs`, `backend.mjs` and `_types.mjs`
define ordinary document updates. The declared operation includes IDs, diff/
recursive options and operation timing, but no expected-revision or expected-value
predicate. Common configuration assigns `modifiedTime` as operation metadata.
The traced server update path resolves IDs, cleans data, checks permission and
pre-update admission, updates the source and writes its database batch. Its
database semaphore serializes operations; it does not compare a client's old
expectation with current values.

This finding is restricted to the inspected ordinary update path and declared
contract. It does not prove that every Foundry extension or internal database
facility lacks conditional operations. The internal query/update helper is not
an exposed expected-state parameter on the traced public document API. No core
files or server implementation were changed. Seven inspected-file hashes and
byte lengths remain in external `write-barrier-api-14.370.json`.

## Ordinary stale-payload observation

`write-barrier-live-7facba6-results.json` records this actual sequence:

| Step | Health | Synthetic receipts | Synthetic writer epoch |
| --- | ---: | --- | ---: |
| Both clients read the initial document | 3 | Empty | 1 |
| Authorized owner A updates value and receipt together | 2 | A | 2 |
| GM submits an intentionally stale payload | 1 | B | 1 |
| Owner reload | 1 | B | 1 |

The GM collection already contained A's newer result before B was submitted.
This is a stale intent/payload test, not a disconnected-client or two-GM handoff
test. B's ordinary update supplies the earlier operation `modifiedTime`; it is
accepted, receives a new modification timestamp and replaces A's receipt list.
Normal API configuration replaces the operation timestamp; the test does not
send an old revision as a server-side comparison condition.
The synthetic epoch is ordinary data and also regresses. No unsupported CAS
option is invented or treated as a documented precondition.

Same-document values and receipts being submitted together does not prevent a
later stale writer from replacing them. A successful immediate readback cannot
prove that no older request will arrive afterward. Public ownership and GM role
are update authority, not stale-writer fencing. The prototype's read/check/write
sequence therefore remains a time-of-check/time-of-use boundary.

## Public batch candidate

The installed public `foundry.documents.modifyBatch` documentation describes
ordered modifications and an all-or-none outcome on cancellation or exceptions.
Independent review identified filtering in the client preflight and sequential
server execution, so the candidate was tested rather than promoted from that
description. `batch-barrier-live-7facba6-results.json` uses four update operations:
Actor health, embedded component durability, Token X and a public Journal flag.

The control applies all four changes. Each of the four probe instances then has
its own client `_preUpdate` temporarily wrapped, restored after the call:

| Injected client preflight behavior | Actual result across four target cases |
| --- | --- |
| Return `false` for one operation | That operation is omitted; the other three commit. The promise resolves with three operation results. |
| Throw an exception | Client preflight rejects; full serialized sources of all four targets remain unchanged. |

The false-return cases produce mixed saved state on this build. They do not
support an unconditional cancellation-rolls-back-the-batch promise. The throwing
cases establish only the tested client-preflight boundary; no server failure,
process crash, disk interruption or rollback after an applied operation is tested.

A further case holds the final Journal pre-update callback after an earlier
Actor change has been prepared. The separate authorized owner changes that
Actor's health to one. The GM collection sees this write before the callback is
released; the batch still writes its earlier intended health two. Owner reload
confirms the four resulting values. Batching does not add an expected-prior-state
predicate in this tested path.

These results characterize this four-operation sequence and build, not every
batch topology, creation/deletion path or internal transaction facility. Related
document grouping may reduce boundaries, and `diff:false` may prevent client
no-op elision, but neither has been established here as a recovery or fencing
solution. No new adapter is routed into runtime.

## Cleanup and design consequences

Both probes complete with no captured page errors. Each asserts both clients'
original Actor JSON, encounter, viewed/active scene and pause state after deleting
its synthetic documents. The batch probe also checks its Scene/Journal absence
and removes temporary callbacks/globals. All recorded cleanup flags pass. This
evidence uses direct public document APIs, not game-rule commands or ordinary
human play, and adds no private-delivery claim.

Before production recovery, the plan still needs complete admission/read sets,
bound immutable intent and randomness, receipts that cannot silently regress,
durable uncertainty and deduplication, archive/migration handling and a verified
write barrier. A manual drain protocol must stop new admission, account for all
known outstanding/late writes, quiesce other supported writers and inspect fresh
persisted state before explicit reconciliation. Merely reloading a resolver,
checking current values, setting an epoch flag or switching the active GM does
not establish that barrier on this evidence.

The prototype's in-memory uncertainty latch does not survive reload or fence
another client. The current tests do not supply a complete manual handoff or
server-enforced exclusion protocol. Public-information scope remains mandatory;
the prior plaintext private-store failures stand. P0/P1/P2 and overall completion
gates remain open, with no new procedure mapping, release or compatibility claim.
