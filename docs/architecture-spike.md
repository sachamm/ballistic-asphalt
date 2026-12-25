# P0 architecture spike

December 3, 2026. Baseline: `b8db0d0`; reviewed plan: `b0b4dab`.
This bounded experiment characterizes the alpha. It is not a Classic rules oracle
or proof of Foundry persistence, privacy, accessibility or multiplayer recovery.

## Executable comparison

Run `node --test tests/architecture-spike.test.mjs tests/sheet-lifecycle.test.mjs`.
The shared document-adapter fixture now lives in `tests/support/`; the existing
gameplay suite uses the same fixture after extraction.

The comparison executes actual alpha commands against the in-memory document
adapter, recording ordered absolute target changes and actual conditional rolls.
It then replays that recorded plan into a fresh store initialized with the same
state. Both paths are checked against explicit observations: one inch of straight
movement at 10 mph, one ammunition unit per shot, two queued hits followed by
three damage to each front facing at phase end, and a natural-two miss that
consumes ammunition but requests no damage die. These observations are labeled
characterization, not independently refereed source expectations.

The candidate replaces the write/recovery adapter, retaining the existing rules.
It does not implement a second complete move/combat engine or a production dry-run
adapter. Capturing writes in an in-memory world is safe for this experiment only;
running live commands and undoing them is not an acceptable planning technique.
The experiment is outside the runtime package file list and has no lifecycle hook.

For each target-write boundary, inject failure both before persistence and after
persistence but before acknowledgment. Explicit reconciliation must finish at the
same saved state, retain each receipt once and use the recorded rolls. Ordinary
retry stops on uncertain outcomes. A conflicting external edit stops recovery
instead of overwriting it. This tests a store that writes target data and receipt
together; that assumption still needs verification against actual Foundry storage.

| Case | Observed result |
| --- | --- |
| Legal move, mutual-fire phase and conditional miss | Alpha and candidate snapshots agree. |
| Invalid move | No state change; no candidate plan produced. |
| Receipt candidate, before/after each target-write failure | Explicit reconciliation reaches the intended snapshot without rerolling. |
| Candidate, external prior-state change | Blocks before a first write; requires recovery after a partial action. |
| Alpha, Token update fails after Actor allowance update | Allowance spent, pose unchanged; ordinary retry failed for insufficient allowance. The move's writes are now read back (#98), so the allowance is restored and the retry is one ordinary move. |
| Alpha, damage applies but acknowledgment is lost | Pending hit remains; retry applied three damage again (20 → 17 → 14). A queued hit's step marker now saves with its damage, so the retry skips it (20 → 17). |

Do not describe the alpha's browser message-ID claim as recoverable execution.
It prevents some duplicate events, but does not identify which gameplay writes
completed. Never use blind retry as a recovery instruction for these failures.

## Retain, refactor or replace

| Layer | Decision and evidence | Remaining gate |
| --- | --- | --- |
| Deterministic helpers | Retain provisionally; audit independently before conformance claims. Existing adapters can reuse them. | P1 source-derived oracles and full table/boundary review. |
| Command admission | Refactor. Keep authenticated hook identity, add explicit versions, revisions, payload binding and read sets. | Real asynchronous ownership/resource/geometry conflict tests. |
| Persistence | Replace direct sequential mutation orchestration with durable plans and receipts, incrementally per workflow. The two reproduced interruption failures justify this change. | Private journal, real single-target receipts, conflict reconciliation and authority barrier. |
| Schemas | Retain four document types; add versioned metadata and explicit legacy state rather than rewriting alpha values. | Inventory/migrations and unsupported-version admission tests. |
| Sheets | Retain native controls and ApplicationV2; extract view preparation/components as cockpit prototype demonstrates need. No evidence supports a whole-system rewrite. | Real partial/full render, draft/focus/scroll/conflict tests. |
| Lifecycle binding | Replace accumulated per-render listeners with one abortable binding set; discard superseded/closed render continuations. | Installed-browser verification in addition to the focused adapter tests. |
| Styling | Retain original assets; scope the previously global error selector to the system. Chat errors now supply the system wrapper. | Both-theme contrast/reflow/focus matrix. |

The extraction demonstrates a lower-risk persistence path while preserving current
workflows. It does not justify keeping known incorrect rules or skipping remaining
P0 gates. No whole-engine replacement is selected on the evidence collected here.

## Evidence boundaries and storage decision queue

The [paused public campaign snapshot](campaign-state-verification.md) now has a
closed exact codec and native Journal storage/permission observations. An actual
Actor owner cannot update the Journal configured for observer access through the
tested authenticated request, while GM declaration and public readback work.
This supports one proposed editing boundary, not active campaign authority,
privacy, a trusted registry or a write barrier. Current Actor readers/writers
remain unchanged.

The [declared work register](campaign-work-verification.md) adds a separately
paused public history candidate. Matching IDs preserve data, fresh IDs cannot
conceal retained interval overlap, and exact raw decoding refuses unsupported
history. Native storage does not establish actual work, trusted selection or
status settlement. It remains separate from the resource snapshot and any active
action ledger; no revision or paused label supplies a write fence.

The [paused settlement chain](campaign-settlement-verification.md) now links
declared work and exact resources to retained intent/receipts in one canonical
Journal text. Native cancellation, post-response exception and both-client reload
retain distinct observed outcomes. The fixed candidate reconstructs its history
before returning a match; it supplies no authenticated registry, current authority,
CAS, private storage or old-writer barrier. Existing Actor services remain active.

The [native registry-pointer audit](registry-selection-audit.md) confirms that a
role-1 player explicitly granted settings permission can edit a custom world
Setting, while the server refuses its update to a different inactive GM User's
flag. A current-GM User flag is therefore an option for a future selected pointer,
within a trusted administration boundary that also includes assistant GMs.
The public-data audit supplies no selector, failover, content authentication or fence.

The [delegated Journal writer audit](registry-writer-audit.md) now shows that
`JOURNAL_CREATE` can replace a GM Journal at a supplied existing ID while stored
ownership still passes the proposed observer/no-non-GM-owner check. Ownership-only
Journal authority is excluded. The read-only proposal remains unimplemented;
evaluate another storage domain's create/update/delete boundaries before activating
resources. Other-GM User controls are bounded evidence, not an all-writer proof.

The [public User-store candidate](campaign-user-store-verification.md) now embeds
all selected Actor data/settlement histories in one typed root. Global ID checks,
one pending action and prospective revision/text headroom avoid local dead ends.
Actual other-GM User flag observations include an exact-limit record and owner
write denials, without selecting a native controller, introducing a writer or
claiming User lifecycle provenance, CAS, privacy or recovery barriers.

The [native read-only selector](campaign-user-selection-verification.md) now
binds explicit GM choices to canonical storage/Actor documents and retains local
used-dependency snapshots. Native zero-write windows and changed/restored records
show its observed freshness scope. Choice origin remains a caller obligation;
Actor gameplay data, persistent controller registration, command admission and
write fencing are not supplied. Test context restoration discloses native Setting
bookkeeping instead of claiming complete metadata identity.

The [bounded local writer](campaign-user-writer-verification.md) now shares the
unchanged local drain and derives each native User update from admitted pure
operations. Expected-text advancement preserves other used dependencies; exact
native-reference completion and readback checks precede acknowledgment. Nine
native scenarios show permanent local closure for uncertain callbacks and drain
waiting through native/response holds. Physical-flag session reservation applies
only to this loaded game/module realm. It supplies neither a registered command
path nor CAS, all-writer exclusion, safe handoff or production recovery.

The [read-only campaign review menu](campaign-review-verification.md) is now
registered independently of that writer. It keeps explicit GM choices, captured
raw-text export and current-context guards without adopting storage or admitting
actions. Native zero-write windows, exact downloads, supersession checks and
bounded layout/contrast evidence support inspection. Existing authority, safe
handoff, durable recovery and human/AT gates remain unchanged.

The [active campaign route audit](campaign-authority-routes.md) separates Driver
resources from vehicle service accounts and traces indirect skill reads, medical
awards, paid stock and Item effects. Three Mechanic reads now use the existing
pure skill resolver in place, preserving legacy values and evaluation timing.
The bounded map does not establish complete writer origins or activate conversion.

The [synthetic advancement receipt probe](skill-settlement-receipt.md) connects
the immutable source-checked candidate to one opaque public notes-state effect.
Native interruption/cancellation/conflict cases, both-client readbacks and
supervisor-observed controlled replacement retain explicit receipt/status
boundaries. This is not real campaign storage or production recovery; the store
and authority-barrier limits below remain.

The [local outstanding-write experiment](local-write-drain.md) closes callback
admission and waits for registered returned promises, retaining uncertainty
without retry. Native held-update/response and cancellation observations support
that narrow accounting role. It has no persistent/global barrier or permission
to reopen; the production manual handoff decision remains open.

The [replay-state inspector](replay-state-inspection.md) now checks complete
effect-target snapshots against receipt-prefix progress before experimental
replay. It rejects known history/value conflicts before target writes and checks
fresh suffix targets. Sequential snapshots and later drift still require the
separate barrier; no production recovery path is enabled.

The [native creation audit](native-creation-audit.md) rules out using supplied
root JournalEntry IDs alone for create-once storage. Embedded single-entry guard
observations remain conditional on call topology and parent lifetime: same-batch
duplicates and parent replacement lose distinct/history assumptions. Preserve
these constraints before selecting a recovery journal or creation receipt path.

The [command-intent binding experiment](command-intent-experiment.md) copies
inert command data before asynchronous hashing and compares exact canonical
content within requester/world/encounter namespaces. It remains outside runtime.
Pure/native-crypto component checks do not authenticate requesters, execute
actions, persist deduplication or establish a drained-write barrier.

The [exact quantity experiment](exact-quantity-experiment.md) evaluates a bounded
versioned rational/unit record outside runtime. Literal boundary/round-trip tests,
warm Node batch measurements and transient browser checks support retaining it
as a candidate. Source-wide precision, per-procedure rounding, registry selection
and legacy conversion remain open; existing Number-backed data is unchanged.

The subsequent [write-barrier investigation](recovery-write-barriers.md) traces
the installed public update path and tests stale payloads plus batch preflight.
Database serialization is not an expected-state comparison; tested cancellation
can omit one operation while other batch effects commit. Keep the receipt
experiment outside runtime until the complete recovery/barrier contract is met.

Current Actor/embedded-Item resources, crew state, finance and personal logs are
stored in their document system fields. Synthetic Actors can also carry them.
Document recipients may inspect all received fields; a collapsed sheet is not a
privacy boundary. Token pose/dimensions and scene Drawing hazard flags carry
physical state. The world encounter setting contains participants, queued hits,
projectiles and history. Chat currently carries requests, results and errors.
Browser storage holds a bounded list of attempted message IDs only.

Treat current play as trusted-owner, public-information alpha play. Do not place
secret journal plans, hidden equipment or private rolls in the encounter setting,
Actor flags or public chat and then claim that presentation filtering hides them.
P0/P2 must inspect actual non-GM collections, serialization, network delivery and
reconnect before selecting restricted journal storage. Journal ownership alone
has not yet been established as a sufficient server delivery boundary.

The eventual inventory must cover owner/nonowner/observer/GM audiences for every
field, authoritative writer and every delivered representation. This paragraph
is a storage inventory starting point, not a completed field-level audit.

The [live client-delivery investigation](data-visibility.md) now rejects restricted
Actor/Journal flags, Journal text, whispered content/flags and GM user settings
as plaintext private stores on the installed core. The first recovery adapter is
scoped to explicit public-information play; private workflows remain unavailable.

Live sheet testing used actual GM/player clients in the fresh disposable world:
five consecutive renders retained the 0.5-inch action draft, distance-control
focus, open disclosure and a 230-pixel scroll offset. One input event reached one
listener. A focused 15-mph edit survived a remote 20-mph update with a visible
conflict; close was rejected without changing 20. Choosing saved state retained
20. In another conflict, explicitly keeping a 25-mph edit replaced remote 30,
then closing retained 25. An owner could edit; an observer could open and close
without edits. No page errors occurred during the measured render sequence.
Original before-fix results lost action focus, reset scrolling and replaced the
unfinished named edit. These failures were retained separately in the runtime.

Ten actual partial `record` renders also retained focus, the 0.5-inch draft and
a 300-pixel scroll offset. A render held at asynchronous context preparation
was closed, then released after 100 ms: the application finished closed and
detached, with its listeners aborted. This is a controlled delay, not a broad
network/multiplayer fault matrix.

The system grids now collapse to one column as the sheet narrows. In the tested
GM vehicle sheet, both themes had `scrollWidth === clientWidth === 320` with
14-pixel and 28-pixel text and imposed line/letter/word/paragraph spacing. Visible
buttons measured at least 44 pixels tall. A light-sheet/dark-UI test exposed
incorrect inherited text color; the sheet now consumes Foundry's local form-label
token (tested light text color `rgb(34,34,34)`). Screenshots were inspected. These
are specific layout checks, not WCAG certification, screen-reader testing or
human task success. Long localization and every distinct sheet/state remain open.

## Shared movement planning

`module/rules/move-plan.mjs` now extracts the alpha's movement budget, geometry,
conditions, movement order and counter-contact checks into one pure planner.
Both the canvas preview and committed move gather state through
`prepareVehicleMove`. Invalid and old-phase previews reject before drawing;
failed replacement previews clear the previous graphic. Token, Actor, Item,
scene, wall, hazard and phase changes invalidate a displayed preview. These are
alpha semantics, explicitly labeled `legacy-alpha-unverified`, not a newly
certified profile. Frozen-input replay and document-adapter tests pass.

An actual 14.370 browser move previewed center `(7.75, 6)` and heading zero, then
committed that exact pose with one inch spent. A two-inch request rejected for
insufficient remaining allowance and cleared the old graphic. A committed move
also cleared its preview. This tests one live straight-move workflow, not every
maneuver or asynchronous read-set conflict.

`experiments/architecture/movement-fixture.mjs` defines the reproducible original
12-vehicle/100-known-hazard fixture and a 48/400 stress variant. Run
`node scripts/benchmark-movement.mjs`; raw samples and environment/commit/fixture
identity are written to ignored `dist/benchmarks/movement.json`. It takes 20
warm-ups and 200 measured samples per mode and uses nearest-rank percentiles.
There is no planner cache: cold includes a fresh snapshot clone and warm uses
the same frozen snapshot. This is a Node component baseline. It does not claim
the full browser legality/permission-projection target, rendering latency or
network latency. Initial measurements were on an i7-14700KF, 28 logical CPUs,
approximately 32 GiB RAM, Windows 10.0.26300 and Node 24.22.3.

A clean-commit run at `8d143a6` recorded p95 1.600 ms cold / 1.400 ms warm for
12/100, and 6.930 / 5.925 ms for the 48/400 stress case. Fixture SHA-256 identities
are `ed754e9ab1e61b23331aefa67b1f7d31dc7b963859fe407c9fd3892beb3576fa`
and `4aaeaf3fda7ffe6257d7c247637e5aab187e2ee5e97f26ff1a24418bc5a21498`.

The initial tested browser is Chromium 159.0.8154.6, with Foundry 14.370. The
broader browser/AT matrix, complete partial-render/delayed-preparation matrix,
full operation performance measurements and independent conformance fixtures
remain open. Record results before closing P0 or promoting the persistence
candidate into runtime.

The [browser movement measurement](browser-movement-benchmark.md) separates
actual admission/snapshot gathering, normalized shared planning, CPU graphic
submission and full preview. The reference run records 5,600 samples across
GM/owner 12/100 and 48/400 fixtures at 1280 × 900. Tested pure stages remain below
50ms p95; requester-filtered projection, full renderer/network budgets and other
P0 gates remain open. Recorded cache modes and cross-run snapshot qualifications
prevent treating these observations as cold-login or whole-system acceptance.

The [packaged sheet verification](sheet-verification.md) extends this evidence
to 48 ordinary-subtype/theme/text-size/audience cases, all four sheet conflict
paths and delayed closes. It also records the narrow-label correction and exact
archive identities. Its explicit exclusions remain P0/P3 acceptance gaps.

The subsequent [persisted receipt experiment](receipt-storage-experiment.md)
exercises real Actor, embedded-Item and Token updates, a public JSON-text journal,
uncertain acknowledgments, restart/reconnect and actual canceled-update hooks.
It closes specific storage observations and exposes the dotted-key encoding
issue; it does not connect the candidate to gameplay or close the remaining gates.

## Adapter traces

`node --test tests/adapter-traces.test.mjs` runs seven two-car cases through the
real command adapter (`execute`) on the in-memory document fixture and checks each
against a ledger written by hand in the test. They run against current code, so
they describe today's behavior, not the December 3 alpha.

| Case | What the ledger requires |
| --- | --- |
| `move` | One inch spent, the counter 100 pixels forward, the encounter marked as moving. Car, counter and encounter are written in that order. |
| `invalid` | A two-inch move with one inch allowed: reads only, no roll, no write. |
| `declaration` | One round and the pilot's shot spent, one hit queued. |
| `mutualFire` | Two declarations, then one phase advance: each car loses 3 front armor and one handling step, the queue empties and the phase becomes 2. |
| `miss` | A to-hit roll of 2: the round and the shot are spent, no damage die is rolled and nothing is queued. |
| `tokenFailure` | The counter write fails: the turn state is put back, nothing is spent, and the retry is one ordinary move (#98). |
| `lostReply` | An armor write saves and its reply is lost: the phase stops with both hits queued, and the retry neither takes the armor again nor rerolls the hit. |

Each transcript is plain JSON. It holds the fixture identities, the saved stores
before the first command, and for each command its request, its lookups and
permission checks, its rolls, each write with its patch and the store before and
after, the result or error, and the stores after a JSON round trip. Print one with:

```powershell
node --input-type=module -e "import {adapterTrace} from './tests/support/architecture-traces.mjs'; console.log(JSON.stringify(await adapterTrace('lostReply'),null,2))"
```

The check replays the logged writes from the starting stores and requires the
result to equal the reloaded stores, so a saved change with no logged write
fails. It then compares the spent and changed quantities (movement, counter
position, rounds, armor, handling, queue length, phase) with the ledger, and the
order of written stores and the rolls. Six controls run the adapter with one
fault each and must be rejected: a cancelled encounter write on a move, a
cancelled pilot write on a miss, a round charged twice, armor taken twice for one
hit, a failed counter write whose restore is also cancelled, and a transcript
with one write removed.

Limits:

- The ledger was written from the fixture's dice and the alpha profile as built.
  It is not checked against the printed rules; that is the separate oracle gate.
- Consecutive writes to one store count once, so the number of updates a hit or
  the encounter takes is not pinned. Identifiers that differ per run are not
  compared.
- Field reads and collection iteration are not method calls and are not logged.
- The GM-only hit journal and settings other than the encounter are not in the
  stores. The fixture is not Foundry: no chat transport, second client, hook or
  disk reload is exercised.
- GM is both requester and resolver. Everything saved is delivered to every
  client; see [delivery evidence](data-visibility.md).
