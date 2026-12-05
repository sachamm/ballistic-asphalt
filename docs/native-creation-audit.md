# Native supplied-ID creation audit

This bounded P0/P2 investigation uses public synthetic data in the isolated
`complete-plan` / `ba-p0-lab` world on loopback port 30146. The source checkout is
`6153f5ab99071f7753a5610b589f1b6869945d1a`; the existing task runtime uses the
previously identified `e9a5e54` installation. Foundry is 14.370, with the existing
Node 24.22.3 / Chromium 159.0.8154.6 test environment. No product code, data model,
rule, version, compatibility claim or runtime registration changes.

The [intent binding candidate](command-intent-experiment.md) verifies copied
content, not persistence. The [write-barrier audit](recovery-write-barriers.md)
already excludes treating ordinary updates or tested batches as conditional
expected-state writes. This investigation asks a separate question: what does
native supplied-ID creation actually preserve or reject?

## Inspected API and source boundary

The installed `DatabaseCreateOperation` defines `keepId` as retaining supplied
IDs rather than generating new ones. The traced server creation path checks
existing IDs in an embedded parent collection during preparation. A corresponding
root existence check is absent at that point in the inspected path. Fresh entries
within one batch can pass the same preparation check before later materialization.
These source observations motivate tests; they are not a universal uniqueness,
transaction or server-fencing guarantee.

The first two raw records retain SHA-256 and byte lengths for six inspected
files: common Document/backend/operation types, client backend, server backend
and sublevel database. Independent reviewers compare these with the installed
build. The two-GM probe verifies the client build/roles and does not independently
fingerprint those files again. No Foundry implementation is copied into the
project, and no core file or database is directly modified.

## Root JournalEntry observations

These are world JournalEntry creations, not a general test of every root type.
All requested fixture IDs are initially unused. Test payloads contain distinct
public A/B markers so replacement is visible.

| Operation | Observed result on this build |
| --- | --- |
| First single create with `keepId:true` | Requested ID retained. |
| Second single create with that existing ID | Both calls fulfill; B replaces A at the same ID. |
| Two overlapping calls from one GM client | Both fulfill with that ID; B is saved in this run. |
| Two fresh same-ID entries in one batch | Native result contains two entries with the same ID; one B record is saved. |
| Default `keepId:false` with a supplied ID | A different generated ID is returned. |
| Delete followed by same-ID creation | ID reuse succeeds with the new content. |
| Actual client pre-create cancellation | Call fulfills without a document; requested ID remains absent. |

Another case throws a deliberate caller exception **after** the native create
promise has resolved. A later same-ID create replaces the acknowledged A record
with B. This is a wrapper-failure observation, not an actual dropped network
acknowledgment, disconnected resolver or server/process crash.

The first harness normalizes null/undefined absent results to `returned:null`
and derives its own `ids` list. It does not establish that native single-create
cancellation returns null or an array. The later embedded harness explicitly
records native return type, array identity and length.

After reconnecting both GM and owner clients, all six surviving fixture journals
retain the recorded final content. The separate sequential embedded Item control
rejects its existing ID and retains the exact child source. That control does
not extend the root result or establish all embedded call modes.

## Embedded Items, pages and drawings

The next probe uses an Actor/Item, JournalEntry/JournalEntryPage and Scene/Drawing
pair, each with owned synthetic parent and child IDs. Each type has five cases:

| Operation | Item / JournalEntryPage / Drawing result |
| --- | --- |
| Sequential creation at an existing child ID | First fulfills; duplicate rejects; exact child source remains unchanged. |
| Two overlapping single-entry calls from one GM client | A fulfills and B rejects in this run; A remains. |
| Two fresh same-ID entries in one embedded batch | Native array has length two with duplicate IDs; one B child is saved. |
| Delete then recreate the child ID | Reuse succeeds with the new content. |
| Actual client pre-create cancellation | Native result is an empty array and the ID is absent. |

All twelve final child sources match both reloaded GM/owner views. The three
complete parent sources match between those clients after reload; a full parent
DTO immediately before that reload was not separately retained. The observed
single-entry existing-parent guard must not be generalized to duplicate IDs
within a batch, deleted identities, replaced parents or all possible races.

## Two authenticated GM clients and parent replacement

A temporary role-4 User joins through a separate browser context using the
native join screen. Its ID differs from the existing GM's, and both clients'
actual IDs/roles are recorded. The original owner remains a third observer.
The fixture account and its documents are removed afterward; no credentials are
recorded and no original user's role is changed.

For each of Root JournalEntry, embedded Item, JournalEntryPage and Drawing, both
clients' scoped `_preCreate` methods wait after the original method returns a
non-false result. Later hooks, operation-level and server checks still follow.
Both requests are pending at their gates before either is released. The gates
are released and both native promises settle before method/own-descriptor
restoration. The raw record retains those restoration comparisons.
This establishes overlapping client API requests from two real GM users; it does
not prove simultaneous execution inside a server critical section.

Root JournalEntry calls both fulfill, leaving GM-B in this run. For each tested
embedded type, GM-A fulfills and GM-B rejects, leaving A at that point. The winner
and ordering are observations of this workload, not a general first-sender rule,
distributed lock, handoff or durable-uniqueness promise.

A further call recreates the owned journal parent with its existing root ID.
Its immediately captured source changes from one page to zero. Creating a page
with the former child ID then succeeds. The retained `after` DTO is the immediate
empty-parent observation; the returned replacement object is serialized later
and can reflect the subsequent recreated page. Three clients reload the final
state, which includes the recreated page rather than the earlier GM-A page.
An unchanged parent UUID therefore does not establish preserved embedded history.

## Cleanup and evidence limits

All three probes complete with no captured page errors and restore original
Actors, Journals, encounter, active/viewed scene, pause, targets and controlled
Tokens on the original GM/owner clients. The embedded and two-GM probes also
compare the complete original Scene inventory. The two-GM record restores User
IDs/names/roles; it does not claim full User-document or credential equality.
Probe globals are absent. Scoped prototype restoration in the two-GM cases is
observed before reload; hook removals and closing/deleting fixtures are awaited
cleanup actions, not additional identity proofs. A bounded post-cleanup error
observation follows.

All test data is public synthetic content. Non-GM reload observations do not
establish private storage. There are no game actions, conditional game rolls,
actual network loss, process/disk failures, automatic failover, resolver handoff,
server restart or archive/retention tests here.

Raw task-only artifacts remain outside Git in the isolated runtime:

| Artifact | SHA-256 |
| --- | --- |
| `stable-creation-live-6153f5a-results.json` | `040345d7a09b09eec06a33d693d09b18410681aa47d29c4906e4f7dfe083bb16` |
| `embedded-creation-live-6153f5a-results.json` | `d0c32ff42b445d9f46e36cb9fddb3ac224c83be12aba731cab6a4d28c4149717` |
| `two-gm-creation-live-6153f5a-results.json` | `44ed8824e3e21c02efeb5b1a8ce3941cfc5472455958a068300bacfaba11ca89` |

## Consequences for the recovery design

Do not implement a root-journal create-once guarantee from `keepId` alone. Native
promise fulfillment and result length also cannot certify one distinct persisted
record per requested entry. A future embedded-record experiment must explicitly
reject duplicate IDs before dispatch, constrain its call topology, verify exact
identity/content/markers and account for parent replacement and deletion.
The tested delete/recreate paths permit ID reuse and provide no demonstrated
tombstone-based rejection.

These findings leave parent provisioning/identity, immutable intent storage,
retention/tombstones, uncertain creation/deletion, authorized writers, complete
read sets and a verified drained-write barrier as explicit contract gates.
Missing or replaced history must not silently become a new action eligible for
blind retry. Existing direct-update receipt limitations remain. No creation path
is selected for production recovery by this audit; P0/P1/P2 and full plan gates
stay open.
