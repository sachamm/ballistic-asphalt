# Ballistic Asphalt implementation plan · From playable alpha to verified play

**Decision for [#94](https://github.com/sachamm/ballistic-asphalt/issues/94).**
Follow the [Foundry responsibility map and trial](foundry-first.md) first.
Prove two consecutive moves and a simultaneous phase in a started Foundry
Combat before expanding custom recovery or the play interface. Keep the
playable alpha available. Build the trial in isolation. A player who returns after a disconnect must be able
to answer three questions without guessing. What changed? What is still due? Who acts next?

This plan starts at [7a07204](https://github.com/sachamm/ballistic-asphalt/tree/7a07204c7c145ca8a4878fcd84fdb9a4aec9e4c7).
It adds delivery order and stop conditions to the [reviewed design](../implementation-plan.md).
**Sacha selected standard Foundry permissions for trusted players.** This decision
replaces the earlier private-storage prerequisite in the council review. The
remaining acceptance scripts, matrices, budgets, release policy and ownership
table still apply. The responsibility map governs any conflicting design
or implementation order in the earlier plans. Use [implementation evidence](../implementation-status.md)
and the [original backlog](../todo.md) for prior work. Numbers below refer to
[existing issues](../../.github/BACKLOG_ISSUES.md), never new ownership or live status.
[Coordination](https://github.com/sachamm/ballistic-asphalt/issues/3) and each issue govern assignment.

## How the table plays

The GM sets document ownership, Token visibility and chat audiences in Foundry.
Players agree to use the supported interface. A player who can see a shared
document may receive more data than the sheet displays. Keep information that
must stay confidential outside the world. Explain this at setup.

The [local verification record](trusted-player-verification.md) identifies
the tested builds and results for permission changes, movement review and
the separate manual handoff experiment.

The [recovery and upgrade follow-up](recovery-upgrade-verification.md)
records the next local builds. On the alpha path, pause for a saved movement
or phase hold and use **Recovery review**. Run **Saved-data preflight**
before considering any change of version. Keep older chat receipts and
an offline backup. The separate sequence and archive experiments remain
outside the Foundry install. Continue to apply the activation gates below.

| Participant | Supported behavior | Check before shipping the workflow |
| --- | --- | --- |
| GM | Manage the encounter, inspect unresolved actions and apply authorized corrections. | Recheck GM authority after an interruption. Keep restricted details out of public summaries. |
| Owner | Use the permitted actions of an owned record. | Verify the source, linked records, scene and phase again before committing. Ownership of one record grants no access to another. |
| Observer | Read permitted details without changing the record. | Remove stale actions, drafts and announcements on a downgrade. A pending request cannot rely on the old permission. |
| Limited or no access | See only the supported Foundry presentation for that permission. | Do not supply inaccessible names or details through choices, messages, history or errors. |

**Development and acceptance.** Work can proceed in parallel wherever dependencies
are known. A disputed interpretation blocks the affected operation and its
dependents. A failed permission or persistence test blocks the affected path.
Keep unverified replacements disabled. Human sessions, screen-reader evidence
and independent source review remain acceptance checks. Missing observations
cannot become passing results or prevent unrelated engineering.

## 1. What to build first

**Next handoff.** Use the existing traces as controls for the
[Combat and movement experiment](foundry-first.md#next-experiment).
Compare the native lifecycle, system obligations and history before choosing
a data model. Keep one owner per field. A failed parity check leaves the
current alpha intact. The original work breakdown follows for traceability.

The [architecture experiment](../architecture-spike.md) reproduced allowance spent while
a counter stayed put, and damage applied twice after a lost reply. The [delivery probe](../data-visibility.md)
found private-looking fields on non-GM clients. More actions built on the same paths
would multiply both risks. A replacement engine would also discard working calculations
without resolving persistence. Retain native ES modules, the four data models, original
practice assets and ApplicationV2. Extract one planner and one writer incrementally.
Require the same golden fixtures against retained and replacement paths before choosing.

| Order and accountable discipline | Smallest reviewable change | Evidence that opens the next step |
| --- | --- | --- |
| A · Foundry + JavaScript, P0 #33 | In `tests/support` extend the [comparison](../../tests/architecture-spike.test.mjs). Trace an invalid and a legal move, two declarations and phase settlement, plus a conditional miss. Inventory every reader, writer, audience and persisted field. | Preserve the two failure traces above on the old adapter. Snapshot the ordered calls, rolls, effects and reloaded state. Demonstrate a test that catches an omitted Setting write and one that catches a second deduction. |
| B · Rules + referee, P1 #34 with #25 | In parallel with A, read the existing inventory without altering it. Propose the versioned register and negative fixtures in §2. Start with phase order, movement allowance and the first contact dependency. | Reproduce the baseline counts, run the conflict drill and agree which facts may enter the comparison. Discovery can overlap P0. P1 acceptance waits for P0. |
| C · JavaScript + Foundry, P0 | In `experiments/architecture` run the §3 plan against immutable saved snapshots, then a faulting in-memory store. No lifecycle registration, writes to the game, new dice or inclusion in the install. | A deterministic diff for every A case. Explain each mismatch as a defect, an independently signed correction or an open blocker. Keep characterization separate from source expectations. |
| D · Foundry + interface leads, P0 | Use disposable fixtures to test native permissions, writes, handoff, rendering and timing (§§3–5). Include access changes while a view or request is pending. | Record the decision per layer, tested roles, browser and hardware, limitations and failures. Reject unauthorized presentation or mutation. No private store is required. |
| E · Rules + gaming, P1 | Complete the selected inventory, adjudicate disputes and independently sign procedure contracts and expected results. Run the conformance harness on fixtures in isolation. | Freeze §2 baselines after P0. Require verified dependencies before enabling affected procedures. Keep broader certification open until the complete baseline is verified. |
| F · Foundry + JavaScript, P2 #35 | Test native writes and the smallest safe hold for each consequential operation. Compare straight movement, then simultaneous settlement. Keep general replay and archive experiments in the lab. | Every enabled dependency passes its fault matrix. A partially routed replacement encounter cannot start. Prove any stronger guarantees under §§4 and 7 before activation. |
| G · UX + HTML/CSS, P3 #36 | Prototype §5 on inert fixtures early. After P1/P2 run the real practice journey using exactly the same contracts. | Rules and gaming reviewers approve choice parity. Pass the native, accessible and human gates for the scope. P4 follows P1–P3. P5 can proceed beside P4 after P1/P2. |

**Original baseline handoff.** Start with A as a characterization-only change. Run
`node --test tests/architecture-spike.test.mjs tests/sheet-lifecycle.test.mjs` before and after.
Give B the snapshot shape and give C the saved inputs and failing traces. Keep each
increment green by asserting observed failures on the historical fixture and requiring safe
outcomes on the candidate. Never use an alpha failure as the desired result.
Estimate audit, build, review and verification separately after discovery. Re-estimate
from the first accepted slice in each family.

## 2. How a rule earns a place in play

### Preserve the denominator

Use the existing 2014 PDF and its applicable corrections as the first target.
The nine matched corrections are already reflected in that PDF. Track every
documented option separately, including its applicability and required evidence.
Do not infer physical printing equivalence or replay corrections twice.

Start at the external library's `LIBRARY.html` and its [coverage ledger](../coverage-ledger.md).
Use the [source manifest](../classic-source-manifest.json), [range map](../classic-inventory.md),
[worksheet](../classic-procedures.json), [unit policy](../classic-procedure-units.md) and
[pilot](../classic-unit-pilot.json). The 64 PDF indices and nine matching errata passages
do not prove physical printing equivalence. The 356 candidates, 16 partial mappings,
four typed open obligations and eight pilot groups with 17 facets give **no playable
percentage**. Keep the v1 validators and their rejection tests. A new register needs
a separately reviewed schema, loader, fixture corpus and reproducible diff.

1. Pin checksums for source, edition/printing, applicable official corrections,
   ledger revision, worksheet, policy, profile, promised options and equipment.
   An author and a different checker inspect rendered pages, printed/PDF mapping,
   completeness, signs, units, fractions, exceptions and table alignment. Record
   authority, retrieval date, affected printing, competing readings and precedence.
   OCR, previews, missing text and later reprints cannot resolve a conflict.
2. Give each obligation a stable ID, locators, variants, consumers and review
   disposition. Every operational facet, supporting calculation and automatic
   stage must resolve to exactly one canonical owning procedure, with links to
   other consumers. A pure catalogue value belongs to its entry. Checking the
   value never satisfies use, installation or replenishment. Reject a checked
   entry with orphaned use and reject standalone procedure credit for helpers.
   Preserve many-to-many candidate/facet links and split, alias and supersession history.
   A duplicate needs independently verified equivalence of eligibility, timing,
   restrictions, choices and outcomes. An exclusion needs a checked reason.
   Unresolved items remain visible and block dependent admission.
3. Distinguish prerequisite edges from interactions. Reject broken links, cycles in
   prerequisites, orphaned facets, competing owners, stale hashes and concealed
   variants. Represent a mutually dependent operation as a reviewed joint contract
   where appropriate. Interaction cycles are expected. On any change invalidate
   the affected closure, run adjacent boundary/failure pairs and higher-order
   scenarios, document selection and exclusions and retain old semantics for replay.
4. Independently sign separate versioned publication, section, procedure and
   catalogue baselines per target after complete enumeration and allocation.
   Report audited publications and reviewed sections over their respective known
   totals, checked entries over applicable entries, and **distinct fully verified,
   implemented and workflow-tested procedures over all applicable procedures**.
   Require all promised variants for each numerator. Publish counts and percentages
   only against frozen totals, with explicit scope diffs for additions. Unknown
   books remain unresolved buckets outside numeric estimates. A disabled option
   stays owed. Full coverage requires zero relevant gaps, conflicts and untested
   obligations, even when a rounded percentage would say 100%.

### Build an independent oracle before touching production

For each procedure freeze the source IDs, versions, applicability, state and units,
legal domain, authority and complete ordered choices, mandatory steps, timing,
interrupts, information audience, named conditional random domains, costs, expected
intermediate states, effects and final state. Rules and gaming sign the contract.
A referee independent of the author derives and signs expected values before code
changes. Compare every finite cell and boundary, the full applicable formula domain,
invalid inputs and interactions. Retain irregular values where necessary. A recorded
GM decision remains a decision. A house interpretation cannot certify the source.
Update [rules sources](../rules-sources.md) with each implementation and preserve
the disagreement record, checker, harness version and original fixtures.

| Try to invalidate the register | Required result |
| --- | --- |
| Count the approved rows in [the audit](../rule-audit.md) as a complete movement procedure. | Reject. Track the interpreted intermediate cases separately. Exercise equal-speed discretion, alternating increments, reverse eligibility and stop history before signing the workflow. |
| Choose one side of `classic.curb-hazard` (PDF 15 and 62) as a default. | Block `terrain.high-curb-contact`, `handling.hazard-classification` and affected dependents pending signed precedence. An unaffected domain needs an explicit dependency proof. |
| Fold [trip mass](../mass-precision-audit.md) into a live derived total, or infer all campaign rules from a [bounded settlement](../mechanic-stage-contract-review.md). | Keep raw design, completed load, departure value and retained modifier distinct. Reconcile the [advancement review](../skill-advancement-contract-review.md) and settlement evidence with the pilot facet by facet. No whole-procedure credit from a helper. |
| Change an option after a phase begins or silently upgrade an installed Item. | Reject the mixed context. Encounter profile, option set, definitions and rulings stay pinned. Only a reviewed, explicit between-encounter conversion may change semantics. |

Keep reference files, extracts, OCR, searches, worksheets and processing scripts
in the external library. Git may hold original specifications, tests, necessary
mechanical values and locators. Assess compilations and expressive entries
individually. Use original names, prose, examples, art and code throughout.

## 3. Contracts between workstreams

Proposed interfaces below belong to one implementation each. Keep experiments
outside runtime imports. After acceptance, promote tested behavior behind the existing
`module/services/gameplay.mjs` entry point. Coordinate shared registration, schema
and locale changes through one integration change per contract revision.

| Owner and proposed seam | Contract | Reject or stop when |
| --- | --- | --- |
| Rules · `module/rules` · `planAction(snapshot, intent, transcript)` | Return a rejected plan with field reasons, a required decision with its entitled actor, a named random request, or ordered absolute effects. Include rule IDs, costs, modifiers, timing and warnings. No Foundry globals, clock, writes or ambient RNG. | Unknown keys/versions, invalid units, unsupported precision, unsafe arithmetic, missing choice or unconsumed randomness must never yield success. |
| Foundry · `module/services` · `captureAction` | Copy a closed, versioned payload and authenticated initiating user from the native hook before awaiting. Bind world, encounter, requester and action ID to canonical payload, scene, phase, revision, UUIDs, profile/options and equipment. Capture every dependency actually read, including absence, collection membership, permissions, crew, visibility, geometry and resources. | Untrusted authorship, missing root, stale identity, non-owner, illegal action or incomplete dependency footprint. Check the whole context again after relevant awaits and before each write. |
| JavaScript · `module/services` · `resolveAction` | One handler for each rule-bearing change across views and macros. Serialize conflicting actions. Use native updates for ordinary edits. Persist only the evidence required by the supported recovery guarantee in §4. | Reject changed content under the same ID. Return retained status only after authorization. Reject stale, unknown or compacted attempts without re-execution. Only the replay experiment requires archival lookup. |
| UX · `module/sheets` · `projectAction` | Prepare role-filtered DTOs before serialization with stable control keys, legal choices, known consequences, reason codes, field associations, next actor and status. Preview and submission use the same planner. | A hidden dependency would leak through a choice, reason, path, count or report. Withhold the action or route to an authorized decision without disclosing the cause. |
| Data · `module/data-models` | Separate persisted facts from derived totals. Make schema, command, equipment, semantic profile, encodings and replay versions explicit. Route all mutations through owned Foundry document APIs. | Unknown semantics, mixed profiles, incompatible families or unresolved historical actions. Preserve original bytes/values for review and export. |

**Admission boundary.** Both old and new handlers reject mixed flags and refuse
the other mode. Require a single canonical root and native initiator. Register
in-flight work synchronously before queueing or hashing. Validate size, depth,
shape and types before copying or hashing. Accept only bounded inert data, rejecting
accessors, sparse arrays, ambiguous keys and lossy encodings. Compare canonical
bytes as well as digests. Test flag edits after enqueue, mutation during hashing,
duplicate listeners, changed world and a drain while digest calculation is pending.

**Numbers and order.** Keep a versioned registry of bounds, units, intermediate
precision, rule-specific rounding points and canonical encodings. Use bounded safe
integers or reduced rationals with checked arithmetic and lossless serialization.
Reject nonfinite values, zero denominators, overflow and lossy round trips. Keep
geometry tolerances separate. Sort unordered inputs by stable identity without
reordering source-defined sequences. Replay frozen inputs after serialization,
permuting collection insertion order, and compare every choice, reason, cost,
random request and effect. Test extreme legal and first illegal values.

**One straight move.** Use the selected saved Token and its actual Actor, including
synthetic identity. Two linked counters share resources but have different poses.
Ambiguous or vanished selections never fall back. Pin the viewed square/gridless
scene, feet scale (15 feet per tabletop inch), saved centre, dimensions independent
of texture, clockwise heading from north, bounds, walls, participants and hazards.
Compare the preview, native permitted path, rounded pixel patch and persisted pose
after hooks and animation. Require no pending core movement, unrepresented
refresh, contact, zone effects or conditional follow-on in this first fixture.
Permit only [proven inert Regions](../inert-regions-verification.md). Stop unsupported
moves before spending anything. Account for Actor turn state, Token patch **and**
encounter `movementStarted` Setting, recording an explicit no-op where applicable.

A [straight native check](../native-movement-verification.md) cannot establish a
turning sweep. Before widening support, justify tolerances against independently
derived first contact, edge grazing, narrow obstacles, reverse turns, rotations,
different scales and chains. Check intermediate swept footprints and final native
constraints. A drag, moved wall or deleted target invalidates the preview.
Keep the existing GM-positioned boundary visible until automated geometry passes.

## 4. A request that survives a disconnect

Apply the [operation-specific recovery choices](foundry-first.md#how-much-recovery-is-justified).
Access checks, no blind retry, no reroll and a visible stop on uncertainty
apply to every affected action. The full reservation, journal, archive and
suffix replay design below specifies tests for the stronger experimental
path. It is not a requirement to build a separate persistence service.

Keep the saved `informationMode: "public"` contract. It describes the delivery
assumption and grants no extra document rights. Preserve unsupported records
for review and refuse private-mode requests before transmission. Never change
world permissions or convert imported records to make a test pass.

Use synthetic data. For each field record authority, writer, intended audience
and retention. Exercise login, reconnect, import, access changes during an
action, archive and restore. Test authorization at execution and recheck the
rendered choices, chat audience, logs, errors, DOM and accessibility tree.
Record raw delivery findings as limits on confidentiality. Encryption, key
management and resistance to client inspection are outside this scope.

**State machine.** Preview and cancel create no request, roll or write. A local
pending indicator starts at submit. After reauthorization and durable reservation
the resolver owns the intent. An open question suspends dependent work and identifies
the decision owner. Revalidate that owner's answer under the same action and step,
deduplicate it and persist it once. Treat stale or conflicting answers as conflicts.

**Find the request again.** Reserve an authoritative, non-secret handle for each
attempt before sending executable intent. Use a stable obligation key (turn or
work step, subject and entitlement instance) and one serialized claim per obligation.
A lost reservation reply cannot authorize execution. The resolver must reject late
submissions to retired reservations. Across tabs and reconnect, query all open
obligations by authorized subject before enabling controls. A newer success cannot
hide an older unknown outcome. If discovery fails, keep equivalent submissions
locked across IDs and clients. Offer “Inspect status” and “Ask GM”. Closing a sheet
does not cancel a request. Test loss of the first reply, another tab, out-of-order
results, missing Chat and revoked permission. Suppress inaccessible details.

| Durable boundary | Required action | What the user may do |
| --- | --- | --- |
| Before execution | Confirm one resolver, capacity, permission, context and the full dependency set. Persist immutable intent and expected prior values. | Only a proven rejection before any possible draw or gameplay write can release a corrected request. Mark it blocked, explain the reason and retire the old identity first. |
| Running | Reserve each named conditional roll and domain before drawing. Record its actual result before continuing. Seal the ordered transcript, decisions, absolute writes and intended identities before the first dependent mutation. | Inspect progress. A missing result after a possible draw requires recovery. Never reroll or improvise a result. |
| Applying | Recheck the acknowledged prefix and untouched suffix, advancing preconditions only for verified own effects. Pair receipt and target patch where supported, read back both and checkpoint. Track stable create markers and retained delete tombstones. | Inspection only. A missing reply, canceled hook, partial batch, conflicting edit or uncertain identity pauses all affected writers and phase advancement. |
| Complete | Verify all effects and final state, then persist the result. A declaration receipt means queued. A separate phase action freezes the complete simultaneous batch, applies its effects and advances only after settlement. | Retrieve the authorized result after reload. Show what remains due. Never suppress an already entitled declaration because a participant is disabled during settlement. |
| Recovery required | Pause, drain, reload and compare intent, transcript, receipts and actual documents. Continue only a proven unapplied suffix under the same identity after explicit reconciliation and fresh validation. | Show the GM exact known effects and unresolved differences. Record any authorized correction separately with a reason and evidence. Ambiguity stays blocked. |

**A draw commits the decision.** Change a dependency after a known draw but
before the first gameplay write. Expect zero gameplay effects, a retained transcript
and a recovery stop under the recorded semantics. An authorized adjudication must
account for that draw. Never release a fresh ID to redraw the same decision.
A proven pre-write conflict always leaves game state untouched. Uncertainty takes
precedence over a blocked label, even when saving the pause itself fails.

**Identity and replay.** Version and length-delimit the full key including world,
authority incarnation, encounter or explicit non-encounter workspace, requester and
action ID. Bind every receipt, tombstone and archive entry to that key, immutable
plan bytes via a verified reference, effect ordinal and exact target. Reject changed
payloads, stale markers and wrong targets. Exercise two users and two encounters
reusing a raw ID against the same record.

Require one contiguous global prefix of effects with exactly one valid marker per
acknowledged step. Compare each target with its **latest** acknowledged value or
initial state if untouched. For writes A₁, B₁, A₂, test all four prefix lengths
including empty. Missing, duplicate, foreign, out-of-order or unverifiable evidence
stops recovery. Matching values alone prove nothing. Recheck history and state
after inspection and before resuming. Restart after a failed status save with zero
automatic gameplay writes. Use the [inspection experiment](../replay-state-inspection.md)
as a test seed, with stricter identity rules.

**No automatic takeover.** Start closed on reload. Stop old sessions and prove every
outstanding operation drained or incapable of arriving, then reload authoritative
records and reconcile before enabling one resolver. If drain cannot be proved, use
a controlled restart with old sessions excluded and admission still closed. If that
cannot be verified, remain paused. [Native writes](../recovery-write-barriers.md),
epochs, Web Locks, supplied IDs and [same-update markers](../receipt-storage-experiment.md)
do not guarantee atomicity or cross-device fencing. Owners are trusted to use
supported routes. Detect external edits and reconcile. If a concurrent write could
silently overwrite another, withhold that topology until prevented or reliably detected.

**Storage experiment and exit.** Start with a GM-controlled, public-data-only journal
in the lab. Prove canonical encoding, integrity after restart, retention quotas and
archive lookup. Verify a new archive and its index before pruning resolved entries.
Keep unresolved intent, necessary receipts, replay versions and permanent duplicate
identities discoverable across migration. Missing history, broken indices or capacity
exhaustion stop admission. Chat is a projection. A legacy [blocked or failed report](../action-feedback.md)
can follow writes. Treat an unconfirmed submission as unknown and offer inspection,
never a resend. Do not infer a clean result from a vanished message.

Inject faults before persistence, after persistence before reply, and after each
acknowledgment through finalization and archive. Include two GM users, two tabs,
delayed prior writes, player reconnect, changed ownership, replacement/deletion,
missing journal, stale obstacles and reload during a conditional roll. Repeat for
the move, queued mutual effects, Item plus crew, resources, fire, hazards, collisions,
campaign settlements and phase transitions as each enters scope. Inspect both clients
and cold persisted state. **Pass only the full ordered result with each action step
applied once, or a durable, visible stop with no unsafe retry.** Demonstrate normal completion and recovery of
known prefixes as well. A resolver that blocks every action fails.

## 5. Play the first encounter without the canvas

Use the same Foundry encounter and handlers for pointer and keyboard play.
“Cockpit” means a focused set of controls on the sheet or tracker. Keep
the practice page as a test fixture. Reuse chat, settings and application
parts for history, preferences and review. Test the framework's built-in
focus and scroll behavior before adding custom restoration.

Use an original two-car practice encounter. At P3 admit only fully routed pilot
capabilities. Keep unimplemented variants owed through P4/P5. Freeze a legal
GM/player fixture with two authenticated clients, both participants' obligations,
the decision owners and the independent referee's transcript. Use recorded draws
that yield a nonempty mutual batch for the failure drill. Include linked and
interruption variants when applicable. The cockpit always exposes the next
obligation, who can act, why a choice is unavailable, and how to inspect the last
result. The GM sees blockers and reconciliation controls. Observers get permitted
read-only information outside disabled controls.

1. **Prepare.** Check ownership, drivers, legality, profile, public disclosure,
   support and scale. Select a specific counter by keyboard or pointer. Show
   turn, phase, order, handling, available crew, remaining allowance and pending work.
2. **Choose.** Preview a path in text and on the map with coordinates, heading,
   known hazards and consequences. Cancel once. Preview again, change an obstacle
   remotely, reject the stale choice and explain how to refresh. Commit a fresh
   move once. A saved note may survive a rejected action, so report the two separately.
3. **Declare.** Follow the referee's order, completing both participants' due
   movement and choices before declaring in this fixture. Reject an early advance.
   Expose only authorized participants, targets, parts and options.
   Show costs, modifiers, choices and timing. Switch guided/compact views during
   selection and while pending. Preserve the draft, focus, status and valid choices.
   Show the two accepted declarations separately from their pending consequences.
4. **Resolve.** Check again for any outstanding obligations and resolve them
   in legal order before settlement. Fork identical fixtures. Run one
   uninterrupted and interrupt the other after the first persisted effect. Show both
   players the pause without private detail. Reconcile as GM, reconnect both
   clients, inspect the phase ledger, totals and next obligation. Repeat with a
   failed authority transfer. Compare both runs through the next phase, a turn
   boundary, end and reopen. End only when pending work is accounted for.
5. **Continue.** Reopen saved records. Clearly separate campaign work and its
   resource/time consequences from sandbox rebuild and refill. Use real permissions
   throughout. Repeat the journey with a nonvisual selector for every map operation,
   including ground points when supported. Compare exact legal choices, effects,
   disclosures and timing between paths.

Separately play to a predeclared objective with normal dice. Retain misses and empty
batches. Never use a bonus, waiver or forced result to manufacture the interruption.
Freeze one first attempt per participant per task for each scored round. Keep mode
repeats, scripted faults and extra drills separate. Skipped tasks cannot earn a
pass. An unavailable required workflow leaves the suite incomplete.

For GM corrections show an authorized before/after preview, affected records,
consequences and reason. Require deliberate confirmation and revalidation.
Cancel before submission without writing or rolling.

**Presentation contract.** Use semantic ApplicationV2 parts, native controls,
headings, labels, fieldsets, table headers, scoped theme tokens in `styles`,
escaped templates in `templates` and localized messages in `lang`. Link errors
to controls. Give each control an application/record/field identity. Keep one
polite transition region and persistent non-live history. Preserve focus, caret,
scroll and disclosure through remote updates. On removal focus a relevant status
or heading only if focus was affected. Give every drag a simple pointer alternative.
For drafts, save changed permitted fields only. Detect conflicts, preserve both
versions and offer review or explicit resolution. On reconnect revalidate identity,
permission and revision before restoring safe drafts. Discard obsolete previews.
Never retain inaccessible content in restored drafts or announcements.

**Falsify the render choice.** Open two sheets. Alternate five partial and five full
renders, deliver old preparation last, revoke ownership during a held save, switch
scenes, then close while a preview resolves. Expect unique IDs, zero late DOM or
focus changes and zero unauthorized requests. A newer focus choice, even in a
different sheet, always wins. Dispatch once per accepted submit gesture and never
from a render or remote update. Deduplicate live output across open views. Announce
each meaningful authorized change once in the active client. Test pending →
running → complete with duplicate callbacks and a permission change. Keep current
status readable but silence rerenders, stale responses and reconnect history.
Check actual NVDA speech. Unsubscribe on close. Recheck the [#93 chooser behavior](../sheet-verification.md)
in a real client with Tab and a screen reader. Compare full versus targeted render
against the same tests before selecting the simpler passing path.

Repeat with a sheet, tracker and native chat open together. Switch encounters
with work pending. The new encounter must never inherit the pending controls.
Return by keyboard and reopen the original action from the tracker. Compare
Token, obligation and hold on both views, including a direct path to review
for the GM. Run with the result delivered to chat and again with it missing.
Require one submission per gesture, one authorized announcement per meaningful
transition and no focus theft, including when the native card arrives.

### Measurements that decide acceptance

Apply the [complete test protocol](../implementation-plan.md#verification-and-playtesting-gates)
and [criterion checklist](../implementation-plan.md#html-css-and-accessibility) per scope.

| Evidence | Pass condition |
| --- | --- |
| Rendering and latency | Pin SHA, hardware, exact browser/OS/core and fixture hash. Time legality and preview separately at 12 vehicles/100 known hazards, cold and warm, 20 warm-ups and 200 measured per cell. Nearest-rank p95 ≤50 ms from normalized validation through filtered projection. Record raw samples, p50/p95, gathering, render and network separately. Stress 48/400 separately. Persistent local feedback ≤100 ms and progress before one second. Diagnose misses, repeat and record any measured budget decision. |
| Accessibility | Version the WCAG 2.2 A/AA matrix with independent UX review, reasoned exclusions, evidence and separate core limitations. Test both themes, keyboard and NVDA, reduced motion, spacing, 320 CSS px, real 200% text zoom, narrow and both desktop sizes, long translations and dense data across roles and states. Require visible unobscured focus, no color-only meaning, 4.5:1 ordinary text, 3:1 large text and applicable nontext, 24 px targets or documented exceptions, aim for 44 px primary actions. Any applicable system failure blocks the claim. |
| Two human rounds | Each has two novices, two experienced players and two GMs, keyboard operation and at least one AT user, at least two distinct AT users overall. Use the six prescribed tasks, ≥33/36 and ≥5/6 each per round. Both GMs pass every critical task. All explain timing. Zero irreversible mistakes. Keep first failures and assistance as failures. |
| Timing and auxiliary suites | Per-role nearest-rank active p90 ≤10 minutes setup and ≤60 seconds routine action, ≤3 submissions per experienced routine attempt. Keep raw and wall times with the original exclusions. Per round designer ≥38/42, campaign ≥27/30, ≥5/6 per task, both GMs pass each of four transactions. No averaging between suites. All applicable AT tasks count. |
| Play quality | Independently refereed fixed transcripts plus separate normal-dice duel, arena, road objective and campaign continuation as applicable. Include mixed families where allowed. Preserve incident, owner, severity, remedy and new-cohort retest. A wrong outcome, lost choice, privacy or persistence failure, or severe comprehension/access barrier vetoes acceptance regardless of averages. |

## 6. Beyond the first encounter

Each row expands into **one reviewable operation at a time**. Use §2 contracts,
then pure behavior, persistence and failure injection, accessible controls, native
multiplayer proof and coverage reconciliation. Each needs a rules owner and a
different referee alongside the layer owner. Existing completed issues supply
regressions. Check the [issue map](../../.github/backlog-issues.json) and current
discussion before claiming any residual scope.

| Stream and dependency order | Cross-check before enabling |
| --- | --- |
| P4 #37 · order and motion → handling and crash continuation → terrain #13 → advanced movement #12 → chained contact #22 | Audit the existing basics first. Resolve timing choices, reverse and rounding boundaries. Compare sampled paths, first contact, facing, retained mass, resulting poses and continuation through a second contact. Unverified regions stay adjudicated. |
| P4 · equipment audit #9 → assignments #11 → declarations and simultaneous resolution → protection, internal effects, persistent hazards and cleanup | Regress #10 load order and #30 browser evidence. Exercise lost dependencies, invalid assignments and a simultaneous change affecting resources and visibility. Keep unsupported actions unavailable with reasons. A generic success cannot satisfy a special case. |
| P4 · skills and pedestrians #15 → carried gear and timed actions #16 → movement and retrieval #17 → exposure #18/#19 | Regress #14 cycle/trike/sidecar, #20 equipment and #21 area workflows. Require checked distance, cover, visibility, occupant/rider classification, timing and persistent exposure history before connecting any proposal. Unknown never implies immunity. Test overlap, expiry and reconnect. |
| P5 #38 · checked entry → design draft → install, assign and validate → save/reopen → service #23 | Verify body/family, chassis, suspension, propulsion, tires, mounts, crew, cargo, armor, capacities, cost, mass and performance together. Show read-only totals and linked errors. Keep installed values stable. Test search, loading, empty, result count, sorting, paging, long names and focus. Virtualize only after measured need and keyboard/NVDA proof. |
| P4/P5 · character advancement, service and campaign | Trace [every authority route](../campaign-authority-routes.md), including indirect skill readers. Keep personal and vehicle balances distinct. Reconcile purchase, repair, reload, salvage, work, time, funds and advancement once across reconnect. The [candidate bridge](../campaign-command-bridge-contract.md) stays test-only until complete routing, independent review and explicit adoption. Never dual-write competing balances. |

**Profile gate.** Require P4 and P5 together for complete Classic play. Verify every
applicable unit, selection, family, option and entry against the frozen target,
including interactions and a full encounter. Keep `legacy-alpha` separate. No
Classic certification from construction alone, limited tests or a disabled preset.

**P6 #39 and P7 #40.** Research and acquisition #24/#25 can proceed independently.
After Classic conformance, reconcile the checked Compendium and 2035/36/38/39
catalogues, then Catalog from Hell (#26/#27). Compare editions as explicit profiles.
Preserve variants, optional and tournament restrictions and isolated novelty material.
After P6, take one fully sourced family at a time (#28). Start with trucks/trailers,
then propulsion and racing, boats/hovercraft, aircraft and military families, subject
to actual prerequisites. Verify design, movement, combat, damage, crew, terrain,
recovery and a full encounter per family. Audit unique guide, atlas, scenario and
magazine material (#29), then reconcile every remaining publication. Do not infer
rights or scope for other games or import their rules from related publications.

## 7. Switch, restore and verify

**Switch only at rest.** Keep the coordinator opt-in for isolated tests. Before
a supported cutover, prove a single authority for every enabled reader and writer,
including startup, import, correction and supported macros. Require a clean boundary
with no unresolved work. Freeze mode per encounter. Never fall through to the
legacy path on error. Before any new-format write a failed rehearsal can leave the
old system untouched. After mutation, pause and reconcile or restore a verified
backup, never toggle semantics under saved work.

**History continuity for resumable replay.** A backup can be internally consistent but old. Keep a
durable, non-reusable authority incarnation. Require an independently retained
continuity checkpoint outside the rollback domain to continue a history after
restart or replacement. Otherwise keep admission closed, drain and exclude old
writers, reconcile missing and outstanding work against independent evidence and
issue a fresh namespace before any resumed service. Require every client to rejoin
and reject all old requests. A fresh namespace alone cannot resolve lost effects.
If proof fails, remain paused. Test an old backup plus a delayed post-backup request,
[same-ID parent replacement and duplicate supplied IDs](../native-creation-audit.md),
and a missing archive. Check both encounter and campaign work.

**Migration #31.** Follow the [U1–U6 protocol](../saved-data-upgrade-plan.md).
[Internal tests](../saved-data-upgrade-failure-verification.md) on 14.371 do not
extend the manifest's 14.370 claim. Pin both commits, core, install and source
archive hashes, manifest and installed bytes even when both versions say 0.1.1.
A supported upgrade needs its actual supported predecessor and immutable artifacts.

- Use Foundry Setup for backups and restoration. Use model migration for
  compatible field changes and verify what persists after reload. Only
  convert data explicitly when a real system change needs it.
- Pause admission, verify cold backup restoration, inventory Actors, Items,
  synthetic and linked Tokens, Combats, Combatants, phase obligations,
  references to the former encounter setting, scene flags, hazards, journals,
  settings, imports and world packs. Require an explicit migrate, retain
  or reject decision per store. Record intent, dry-run differences,
  provenance and user confirmation.
  Interrupt the idle encounter conversion before and after each checkpoint.
  After restart, completion and separate restore, verify that exactly one
  format is authoritative for each encounter. If that cannot be determined,
  leave admission closed. Never advance a pending phase during conversion.
- Preserve [legacy admission](../rules-profiles.md) for versionless records within
  its exact limits. Retain opaque unsupported metadata and offer export. Resolve
  pending work under original semantics or stop. Never infer a conversion from
  a new preset. Checkpoint idempotent batches, interrupt before and after each,
  verify on restart and commit the world version last.
- Compare idle load, deliberate save, pending encounter, malformed/future probes,
  failed writes and separate cold restoration against predeclared expected diffs.
  Use target-only fixtures separately. A downgrade of code cannot undo data changes.

**P8 #41.** For each intended milestone record issue, scope and exclusions, SHA,
contract and fixture revisions, expected versus actual results, reviewer, build,
redacted evidence location, incident disposition and outstanding gates. Keep
automation, source, adapter, installed core, package, human and accessibility
results distinct. Run focused tests, `npm test`, `npm run check`, external prose
comparison and `node scripts/check-foundry.mjs <installed-app>` where applicable.
Run [project checks](../development.md) from a claimed task tree, inspect the diff
for secrets and use independent review on the exact changes. Preserve repository CI,
current review and integration requirements. No plan score authorizes a merge.

Package a clean, integrated candidate with `node scripts/package.mjs`. Inspect
the actual ZIP, source match, GPL-3.0-only notices, exclusions and hashes. Use
separate listener-checked task ports and disposable User Data only. Install that
archive in fresh and upgrade fixtures, test creation, ownership, save/reload,
multiplayer play and restoration. Never use campaign data or the play runtime.
Stop on any unresolved in-scope failure. Record the precise tested build, remaining
limitations and reproducible results. Follow [release policy](../releasing.md)
for versions, channels, assets and deviations. Hosting and automation #32,
publication, destructive migration and live actions require separate authorization.
