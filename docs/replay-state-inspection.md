# Replay receipt and target-state inspection

This P0/P2 experiment changes `experiments/architecture/effect-replay.mjs` at
`16a885320cd078e7efb1db9bda9897e67b12fed9`. It remains outside runtime registration
and install archives. It improves the existing public-information receipt
prototype; it does not enable gameplay recovery or establish a write barrier.

## Contract and implementation

`inspectReplayState(id, journal, records)` performs no I/O or mutation. Existing
journal/plan admission runs first. The records dictionary must contain exactly
the distinct effect targets, each an exact `{value, receipts}` record or explicit
null for a missing target. Unused entries in `plan.initial` are not effect targets.
Unsupported metadata, prototypes, accessors, sparse arrays and non-finite data
reject before interpretation. Existing finite-JSON canonical equality is retained,
including its equivalence of positive and negative zero.

Receipt lists must contain unique nonempty strings. An exact known effect ID must
appear on its assigned target. Known IDs collectively must form a prefix of the
plan's sequential effects. Receipt-array order is not treated as provenance.
Opaque unrelated strings may appear on different targets; the legacy format
admits colons in action IDs, so prefix-shaped unknown strings cannot reliably be
classified as this action's effects. No new namespace guarantee is invented.

For every target, inspection advances the initial value through that prefix's
effects, then compares the actual value with the resulting expectation. Repeated
effects on one target therefore compare with its latest acknowledged value,
rather than an earlier intermediate state. Missing targets, invalid receipts,
wrong targets, non-prefix histories and value mismatches return a conflict.
The frozen result reports `status`, `acknowledged`, `total` and `reason`.

| Consistent snapshot | Status / acknowledged |
| --- | --- |
| No effects observed, with effects remaining | `ready` / zero |
| A proper nonempty prefix | `partial` / prefix length |
| Every effect observed, including an empty plan | `applied` / effect count |
| A content/history conflict | `conflict` / null |

These statuses describe supplied snapshot consistency. They are not permission
to resume a paused action. Existing complete/blocked returns and ordinary
recovery-required pauses still precede all target reads. Nonterminal replay
reads all effect targets, validating and copying each result before its next
await. Upfront read/shape errors propagate without target writes or status saves.
A content conflict attempts one journal status save and makes no target writes.
Known receipts or an existing recovery pause retain recovery-required; an initial
prepared conflict without known markers becomes blocked.

Only the unacknowledged suffix then executes. Fresh target reads verify values
and the expected set of known receipts, advanced after this attempt's successful
writes. Newly appearing, missing or misplaced known receipts stop processing
rather than being skipped. Fresh-read failures and uncertain writes attempt a
recovery pause and make no further target writes; earlier suffix writes can
already exist. A failed pause save propagates without an automatic second save.

## Specified fixtures and checks

The literal A/B/A three-effect fixture and four expected prefixes were pinned
before inspector implementation, with an external absence/hash record. Both
independent reviewers checked those expectations before source changes. Its
SHA-256 remains
`6bbc43ca1037fbc38a82f6f745252b41dbe1bf88bafd65bcc862690d016e8b85`.
These are synthetic persistence expectations, not source-derived game outcomes.

There are 57 new focused tests. Together with retained regressions, they cover
repeated targets, wrong/missing and
duplicate receipts, closed shapes, zero effects, literal special keys, accessor
avoidance, terminal gates, suffix progress, later read/history changes and one
attempt on failed pause saves. All 2,023 tests, the source check and installed-core
check pass. The external prose check passes for 313 files at the identified source
commit. An independent reviewer enumerated 768 marker-placement/value snapshots
and admitted exactly the four specified prefixes.

## Native comparison and cleanup

The old source is `adec45a943caca87fc024687017d4af8d655de35`. Both versions run
through unmodified, transiently served experiment modules with normal relative
imports in the isolated `ba-p0-lab` world. The existing installed system remains
`e9a5e54`; no replacement installation occurs. Foundry is 14.370, Node 24.22.3
and Chromium 159.0.8154.6. Each run retains four HTTP observations with source
hashes, byte counts, status, request/response URLs and disabled redirects.

Each version has eighteen native cases: the same five negative states and four
valid prefixes under both the actual GM and owner. Owned synthetic Actor health,
embedded Item ammunition and journal text are persisted through document APIs.
The plan writes Actor, Item, then Actor. Test values are set **before** replay;
these are not held asynchronous mutation, network-loss or crash cases.

| Initial negative state | Old status / target write calls | New status / target write calls |
| --- | --- | --- |
| All receipts, acknowledged Actor value changed | complete / 0 | recovery-required / 0 |
| Later Actor receipt with intermediate Item receipt absent | complete / 1 | recovery-required / 0 |
| Later Item value differs before any receipts | recovery-required / 1 | blocked / 0 |
| Actor effect receipt placed on Item | complete / 3 | recovery-required / 0 |
| Later Item missing | recovery-required / 1 | blocked / 0 |

All ten candidate negative windows retain exact Actor sources, including their
embedded Items, and observe no native Actor/Item update attempt. Journal status
saves remain expected. Each prefix control completes with only its suffix's
3/2/1/0 target write calls, final values and separate receipts. No rolls occur.
Both clients reload all eighteen final fixtures. Full Actor sources and journal
text match retained results; full Actor/Journal sources match between clients.
Cleanup compares the original complete Actor, Journal
and Scene inventories, encounter, active/viewed scene, pause, targets and controlled
Tokens. Probe globals and the identified temporary directory are absent. Both
accepted runs have no captured page errors.

The first old-source attempt is explicitly incomplete: the task harness called
an unsupported method on an HTTP API response before creating any fixtures.
Cleanup then stopped on an uncaptured second baseline. The failed harness, raw
record and log remain retained. Its two exact helper files and verified empty
task directory were removed separately, with a later absence record. The corrected
harness captures both baselines before serving, uses the supported response API
and runs file cleanup separately. Both complete comparisons use that correction.

| External artifact | SHA-256 |
| --- | --- |
| `replay-inspection-fixture-pin.json` | `5e90363956d873056750abb8b40341ea271edb5e187e83a4bcfbd003db2c3977` |
| `replay-inspection-before-adec45a.json` | `67556491f837b86829ab6a47d7fbd526b54ebf66adecf248dce51a3b63af0efc` |
| `replay-inspection-after-16a8853.json` | `356436a620e830df5dd0f98ba9d4f7bf473e35319f0e8851e792e17e0da08c51` |
| `replay-inspection-live-adec45a-results.json` | `5e9fa871683fd5739ab18e6af3afdfeb0479505f264671a1f5b4c8e9722e4795` |
| `replay-inspection-live-16a8853-results.json` | `220dc4c9fc422c1b2d387e242d0e0b6d0c17223713d9e1508bf0a88ac0a37089` |
| `replay-inspection-live-adec45a-first-results.json` | `1fba1155a19ec459c4c1976a769b9c8a0058d7caf84a8ad7a7ca709f8ffa0a22` |
| `replay-inspection-first-cleanup.json` | `75d7841b2bbfceda39f2f63ba554afe521853845b780e291aee51ea1a8b9b78e` |

The identified source archive has 334 entries / 313 files, SHA-256
`6e4717f01e8ccc0fd262863324f280c5885b6d2966d62f7e67b263fb155e1f68`.
The 102-file runtime archive remains byte-identical to `b0c2f15` / `45f57d5`,
SHA-256 `58fed54106c2a94ac88138d0f2e3fcfc0d3d4f1f661ad5a18d225c60f6b6bd5b`.

## Remaining boundaries

Sequential reads are not an atomic snapshot. Already inspected or acknowledged
targets can drift afterward, and checking before writing does not fence a late
writer. Generic stores still supply the experiment's acknowledgement semantics.
A complete rollback erasing both receipt and value can resemble an initial state.
Receipts do not authenticate their history, bind an immutable plan or supply
missing tombstones. Terminal completed results are not revalidated against later
gameplay changes. The [write-barrier](recovery-write-barriers.md),
[creation](native-creation-audit.md) and public-delivery constraints still apply.
No full read set, production identity, durable uncertainty/handoff, privacy,
source-conformance, benchmark or complete P0/P1/P2 acceptance follows.
