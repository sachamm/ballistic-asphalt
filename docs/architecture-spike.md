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
| Alpha, Token update fails after Actor allowance update | Allowance spent, pose unchanged; ordinary retry fails for insufficient allowance. |
| Alpha, damage applies but acknowledgment is lost | Pending hit remains; retry applies three damage again (20 → 17 → 14). |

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

The installed core is 14.370 and the automated baseline used Node 24.22.3 on
Windows x64. Supported browser versions, reference hardware, the reproducible
12-vehicle/100-hazard fixture, cold/warm benchmark samples, installed-browser
partial-render/delayed-preparation matrix and independent conformance fixtures remain open.
Record measured results before closing P0 or promoting this candidate into runtime.
