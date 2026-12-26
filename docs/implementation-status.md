# Reviewed plan execution

<!-- github-backlog-index -->
GitHub issues now track ownership and execution status. The [linked issue index](../.github/BACKLOG_ISSUES.md) maps these original entries to their issues, including any work owned by a related repository. Original scope, completion evidence and generated inventories are preserved below; use the linked issue before creating another task.
<!-- /github-backlog-index -->

Started December 3, 2026, from `b8db0d0`, with the reviewed plan at `b0b4dab`.
The [reviewed plan](implementation-plan.md) and its frozen review snapshots remain
the acceptance criteria. This record separates delivered work from remaining gates.
Sacha authorized committing, pushing and integrating completed slices, and asked
for an experience suitable for all ages and abilities. This does not supply human
playtest observations or waive source, privacy, recovery or release requirements.

The [system implementation plan](planning/system-implementation.md) gives the current
order and decisions, and what `main` had delivered per package on December 24, 2026.
Where it differs from the table below, which keeps the original wording, the plan is
the newer record.

| Package | State | Evidence / next gate |
| --- | --- | --- |
| P0 Baseline and architecture | In progress | [Spike and decisions](architecture-spike.md), shared movement planner, [12/100 and 48/400 browser measurements](browser-movement-benchmark.md), actual GM/player draft/render checks, [client-delivery evidence](data-visibility.md) and [adapter traces](architecture-spike.md#adapter-traces) with a hand-written ledger. The [December 26 Node and Chromium matrix](public-movement-timing.md) passed all 48 reference cells per engine at `a86bd140`. [Live trace, partial-render and rendering checks](https://github.com/sachamm/ballistic-asphalt/issues/33#issuecomment-8084828132) passed within their recorded scope. Broader movement/geometry parity, independent oracle sign-off and the decision on `codex/33-baseline-traces` remain open. |
| P1 Inventory and profiles | Started, gates open | Existing external ledger retained with a [reviewed unfrozen source-range map](classic-inventory.md) and a [discovery register](classic-register-v2.md) that links candidates, open obligations and rulings without granting credit; [bounded procedure/oracle records](rule-audit.md) and [explicit legacy admission](rules-profiles.md). The [independent check](rules-check-results.json) covers all 335 counted items in the [approved grouping](rules-check-proposal.md) at `72e371e3` (2026-12-26). The December 25 sample covered the first pass. Human confirmation for this snapshot, complete enumeration and individual contract approval remain separate gates. |
| P2 Command recovery | Pending | [Persisted receipt experiment](receipt-storage-experiment.md) and [native write-barrier audit](recovery-write-barriers.md) remain outside runtime; full admission/read sets, durable failure barriers, handoff, archive/migration and private storage remain. |
| P3 Accessible cockpit | Done, with checks tracked elsewhere | Focused controls on the existing sheet and chat (see [system implementation plan](planning/system-implementation.md#p3--accessible-play-36)): draft conflict choices, changed-field saves, keyboard focus, [session-local save-error recovery](sheet-verification.md#persistent-record-save-recovery), [heading/button theme contrast](sheet-verification.md#heading-and-button-contrast), [noncanvas scene targeting](sheet-verification.md#noncanvas-scene-targets), [text movement previews](sheet-verification.md#text-movement-previews), [practice setup request state](sheet-verification.md#practice-setup-request-state), [forced-colors and reflow styling](sheet-verification.md#forced-colors-and-zoom-styling), [vehicle weapon command explanations with a window height cap](sheet-verification.md#weapon-command-explanations-and-window-height), encounter-time action explanations and phase summaries (#198–#201, #301, #352, #380–#394, #460, #503), and [rendered sheet verification](rendered-sheet-verification.md). Command recovery closed in #35 (historical P2 row above predates the newer plan). The live Foundry 14.371 two-client acceptance run on `origin/main` `8d4cebba` ([#36 live checks, part 6](https://github.com/sachamm/ballistic-asphalt/issues/36#issuecomment-8087273853), #186) passed stale-preview refusal, early phase-advance refusal, interrupted-write reconnect/retry parity, and keyboard activation of tested controls. Still tracked elsewhere: human/AT sessions, screen-reader checks, real Windows High Contrast, and real zoom checks remain deferred in #454; broader movement/geometry parity remains under P0 (#33). |
| P4 Complete Classic | Pending | Alpha workflows are not a complete source-conformance claim. See the [TODO list](todo.md). |
| P5 Designer/catalogue | Done, with checks tracked elsewhere | Every catalogue entry [compared with its page image](catalogue-check.md) and taken through design, installation, crew, save, reopening and service in tests. The designer's totals and linked problems follow unsaved edits, and the designer and equipment search are [checked by keyboard in a browser](rendered-sheet-verification.md). Still open in their own issues: the independent rules check (#34), use with a real screen reader by a person (#454), and live Foundry checks (#186). |
| P6 Compendium/catalogues | Pending | Depends on Classic conformance and checked printing reconciliation. |
| P7 Families/bibliography | Pending | Acquisition gaps remain in the external ledger; no preview closes a full-book gap. |
| P8 Verification/release | Pending | Existing 14.370 evidence is historical; new acceptance gates and human UX rounds remain. No publication requested by source integration. |

The baseline passed 454 automated tests and `node scripts/check.mjs` before source
changes. These are characterization, adapter, source and packaging checks; they do
not establish that every expected rule agrees with the selected source.

The [independent implementation review](planning/implementation-review.md) records
limited source, engineering and accessibility approvals, corrections and actual
GM/player regressions. The current source passes 3,433 tests plus source, installed
core and external prose checks. Neither those results nor agent review substitutes
for the plan's remaining human/AT/gameplay evidence.

The [explicit personal injury form](personal-injury-input-verification.md) now
requires a deliberate incoming amount before saving/requesting, preserves zero,
and retains associated errors through replacement. Its wrapping current-kind
label survives narrow/enlarged layouts and notes focus/scroll restoration.
Independent review, exact-archive GM/owner commands and bounded contrast checks
pass. Damage remains GM-adjudicated; the personal height-to-damage source contract,
complete protection conformance and human/AT acceptance remain open.

The [portable-kit advance help](portable-medical-kit-help-verification.md) now
explains current position/bulk and the existing two-second change before activation.
Distinct labels and full-row name targets pass the identified-archive checks,
including 32 layout cells, 64 focus observations, sixteen notes replacements and
two real between-encounter changes. A native target-width diagnostic was corrected
and rerun. Source rules, timed combat completion, broader equipment task #9 and
human/AT acceptance remain open; no inventory status changes.

The [selected vehicle-weapon numeric oracle](vehicle-weapon-values-verification.md)
now checks 25 existing base entries, sixteen printed loaded/magazine totals and
four infrared derivations. Thirty new tests and read-only installed Node/GM/owner
component replay pass without a numeric correction. Source omissions, pod/mine/
projected-spike damage scope and a retained fixture newline distinction are explicit.
This adds no production mechanic or inventory promotion; weapon operations,
unsupported grenade launchers and full catalogue/source conformance remain open.

The [seat/door advance help](safety-seat-help-verification.md) now explains existing
timing, harness protection and pending-action limits before activation. The native
checkbox has a visible frame/check and forced-color focus. Exact-archive checks
pass 32 layout cells, eight notes replacements, eight canceled GM/owner requests
and 64 separately labeled synthetic appearance states, with strict world cleanup.
Timed boarding, the complete cockpit and human/AT acceptance remain open; issue #11
and all source inventory gates remain open.

The [ordinary mechanism-link workflow](nonweapon-link-verification.md) now starts
installed guard actuators and concealed turrets with one crew action and their
existing five-phase timers. Seventy-three new tests and independently reviewed
native GM/owner starts, configurations, completion, refusals, reloads and scoped
UI checks pass. Mixed weapon/mechanism graphs, smart mechanism links, other
equipment, full source conformance and durable recovery remain open. This partial
result leaves broader issue #11 open and changes no inventory status.

The worksheet contains 356 unfrozen candidates and sixteen partial mappings.
The first [point-based advancement settlement contract](skill-advancement-contract-review.md)
now has independent bounded source/design review and frozen preimplementation
expectations. Runtime activation, registry selection, training/payment storage and final
unit allocation remain pending; no inventory status or denominator changes.

Its [exact pure settlement planner](skill-advancement-planner.md) now passes the
frozen source/policy cases and actual-archive Node/GM/owner component replay.
The unused packaged module returns immutable chosen costs/state without changing
the existing campaign workflow. Authority/training provenance, saved settlement,
legacy conversion, accessible UI and recovery remain separate integration work.

The separate [Mechanic full-time stage contract](mechanic-stage-contract-review.md)
now has bounded source/design approval and frozen preimplementation expectations.
Its net-income and learning settlement remains distinct from ordinary points and
continuing employment. Runtime, authenticated work/payment history, numeric and
recovery gates remain open; no inventory status or denominator changes.

Its [pure completed-stage planner](mechanic-stage-planner.md) now passes the
frozen outcomes and actual-archive Node/GM/owner component replay. It preserves
unrelated resources and distinguishes history review from numeric admission.
Authoritative work/payment history, exact campaign storage, accessible commands
and durable recovery remain separate; the current alpha workflow is unchanged.
The independently reviewed reconciliation extends selected source facts in 26
existing records. Four former dangling IDs are
aliases to existing records; four are now typed open source/workflow obligations.
Zero undeclared procedure references does not establish complete enumeration.
Recent source-fact inventory passes
retain pending complete contracts. The selected extinguisher fire-source correction
has a bounded partial implementation, oracle and actual-archive workflow mapping.
The preceding pass added 22 accessory candidates and extended two records; earlier
ramplate contact evidence was not promoted to new construction/lifecycle coverage.
These are enumeration obligations, not an implemented-procedure count or a Classic
coverage percentage.

The selected [paired-wheel correction](rule-audit.md#paired-wheel-loss) adds bounded
partial mappings for wheel loss and active suspension. Source-derived expectations,
adapter regressions and exact-archive native/reconnect checks cover the corrected
coefficient and active hazard. Timing, batching, immobilization and historical
migration remain separate; the complete contracts and Classic profile stay open.

Explicit GM [departure-mass recording](trip-mass-verification.md) now preserves
ordinary-collision modifiers across encounters and later ammunition changes.
Strict raw-metadata preservation, both-participant preflight, native commands,
owner reconnect and the final 72-cell archive matrix have bounded evidence.
Vault association, complete load/trip lifecycle, durable recovery and the
complete collision contract remain open; the partial-mapping count stays sixteen.

The [rules-metadata correction](rules-metadata-verification.md) preserves malformed
raw values across all four models and stops partial patches against unsupported
contexts. Exact-archive rejection, unsupported-sheet closing and owner reconnect
checks pass. Previously coerced/saved values still need historical review; this
does not complete P2 conversion, recovery or writer admission.

[Legacy vault preflight](vault-preflight-verification.md) now rejects unsupported
design input before its resolver refreshes handling, moves or rolls. Exact-archive
owner/GM rejection and native landing/reconnect checks preserve the alpha behavior.
Source review leaves the landing multiplier and initial-speed capture unresolved;
no new vault formula, snapshot, mapping or complete contract is inferred.

[Movement admission and saved geometry](movement-admission-verification.md) now
reject initially illegal moves before handling refresh and recheck after it.
Token animation no longer supplies the shared reader's rule geometry. The exact
archive has owner rejection/race/native movement/reconnect checks and refreshed
GM/owner browser measurements. Full read-set fencing, renderer/network budgets,
complete source contracts and P2 remain open.

The experimental [journal encoder](receipt-encoding-verification.md) now rejects
lossy or unreadable JSON shapes before saving. Sixteen native malformed-admission
checks and a healthy save/reload control pass through transient experiment imports.
The experiment remains outside runtime; full journal schemas and write barriers
still gate P2.

A shared [experimental envelope guard](experiment-journal-envelope.md) now rejects
unknown/missing metadata and broken identity/continuity before target access or
terminal returns. Its 96 native rejection calls preserve raw text; a healthy
save/reload control still passes. This remains an experiment outside runtime,
with complete payload schemas, status protocols and fencing unresolved.

The store's [receipt/path-array guards](experiment-journal-envelope.md#store-receipt-and-path-array-validation)
also reject malformed shapes before copying or writing. Native evidence separates
four persisted JSON cases from six working-flag cases, with a healthy append/reload
control. This strengthens the excluded experiment and adds no runtime recovery claim.

## Completion accounting

[Consumed movement inputs](movement-input-verification.md) now share Preview/Commit
field admission, preserve inactive drafts and provide local attempt-bound Preview
errors without replacing another sheet's graphic or gameplay history. Exact-archive
guards, healthy controls, held handlers, seeded long-help/note rendering, unavailable
presentation fallbacks and shared regressions have bounded evidence. Native controls
also exposed the integer-pixel saved-position gap. The later
[scalar projection increment](token-position-verification.md) corrects those
fractional endpoints before ordinary Move path/contact/oil checks, with bounded
native controls and retained projected-input browser measurements. Native
wall/bounds/region constraints, animation-on parity, other movement paths and
geometry changes during writes remain P0 work; no general parity or P3 completion
is inferred. [Source geometry checkpoints](movement-geometry-verification.md)
now reject changed source position/dimensions/grid after gathering and at ordinary
Move/Preview consumption boundaries. The old acknowledged-position overwrite is
reproduced and blocked at those checkpoints, without claiming a complete read set
or atomic execution.

[Movement-order checkpoints](movement-participant-verification.md) now recheck
ordered membership, canonical participant references and derived movement
contributions before ordinary Move/Preview use. The later-participant await race
is reproduced and blocked, with preserved skipped/duplicate semantics, detached
conditions, healthy fresh-capture controls and current archive measurements.
This leaves own-input/condition freshness, wider read sets and during-write
changes open.

[Final prepared turn-state coherence](movement-prepared-state-verification.md)
now retains the trace, maneuver maximum and additional fields acknowledged
before the final local capture. The old mixed-budget/older-merge loss is
reproduced and corrected through actual GM/owner requests. This preserves one
prepared result consistently; it adds no after-capture freshness or write fence.

The bounded [braking-classification reread](rule-audit.md#braking-and-declaration-bookkeeping)
clarifies at-most-one optional declaration and required Table 1 classification
after control loss even when declared speed is zero. Two mocked branch checks
record classification/firing metadata without certifying a numeric crash result,
ordinary crash-speed basis, wear sequence or physical start. The source timing
conflict remains open; no runtime mechanic, mapping count, complete contract or
denominator changes. The provisional unit pilot only refreshes its inventory hash.

[Explicit speed input and visible errors](speed-input-verification.md) now keep
blank/incomplete entries from becoming unintended zero requests. The old archive
reproduces stopping and tire wear; the corrected archive has unchanged local
guards, literal requests, independent movement, held rendering and owner/fault
checks. Shared error scrolling shows the focused field and full short explanation
with measured ring clearance across 24 narrow renders. Source/grenade replay and
the normal 72-cell matrix pass. Long text, human/AT acceptance and the remaining
cockpit, service admission and recovery gates retain their stated boundaries.

[Speed admission ordering](speed-admission-verification.md) now checks existing
speed constraints before derived handling updates and rebuilds fresh Actor/local
results afterward. The old archive reproduces a rejected request's handling write;
the corrected archive has 22 unchanged GM/owner rejection windows, valid controls,
attributed refresh-hook changes, rebuilt braking and owner reload evidence. The
captured-encounter, inner control-refresh and later partial-write gaps remain.

[Relevant grenade inputs and early action drafts](grenade-input-verification.md)
now reject consumed invalid fields before saving or sending, preserve unused-field
independence and show individual saved timer/fuse identity. The old archive
reproduces incomplete-coordinate coercion and resource use. The corrected archive
has nine unchanged local rejection windows, genuine placement/timer controls,
held action/text-selection checks, 24 populated-error renders, the source-counter
replay and 72-cell normal matrix. Shared early rendering now projects draft values
before actions can read defaults and preserves newer text selections. Full cockpit,
AT/human evidence, driver source defaults and durable recovery remain open.

[Explicit vehicle source selection](scene-source-verification.md) now replaces
silent first-counter fallback in the listed sheet map actions. Exact-archive
keyboard choice, second-counter preview/move/fire, source-loss guards, interrupted
saves, held rendering, synthetic binding, restored availability and read-only
states have bounded evidence, including 24 populated-error renders and the normal
72-cell matrix. Duplicate local source notifications no longer obscure the field.
Driver/API defaults, complete cockpit/keyboard/AT and human acceptance remain open.

[Live movement/attack checkpoints](live-action-admission-verification.md) now
recheck current authority, canonical source identity and the full encounter before
the measured first effects. The old archive reproduces phase rollback and lost
same-phase pending damage; twelve held native requests reject without further
writes/dice, with unlinked synthetic Actor and healthy volley/reload controls.
This remains local application admission, with mid-volley, general input/read-set,
persistence races and durable recovery gates open.

[Complete attack admission before handling refresh](attack-admission-verification.md)
now rejects initially invalid volleys before the derived handling write. The exact
archive has twelve GM/owner rejection windows, three valid controls, three
refresh-hook changes and owner reload evidence. The old archive reproduces the
unwanted write. Full asynchronous admission, mid-volley fencing, source contracts
and durable recovery remain open.

[Archive-bound movement measurements](movement-benchmark-verification.md) now
retain complete normalized inputs, observed outputs and served-file checks. A
healthy 5,600-sample run has independent replay/statistical review and clean client
restoration; three negative probes remain explicitly incomplete. This improves
P0 evidence reproducibility without closing source-oracle, projection, rendering,
network or recovery gates.

[Relevant attack errors and contextual firing names](attack-inputs-verification.md)
now validate consumed numeric controls before record saves or requests. Native
typing confirms incomplete entries survive replacement without becoming zero;
guard windows preserve draft and gameplay state, and valid paths retain unused
inputs. Names, narrow error renders and the normal-sheet matrix have bounded
evidence. Complete input explanations, keyboard/AT and human acceptance remain.

[Last-request feedback](action-feedback-verification.md) now preserves in-sheet
saving/submission/report status and exact visible report access. Independent source
review, adapter checks and the corrected exact archive cover GM/owner keyboard
activation, queue ordering, read-only rendering, report loss, phase timing text,
narrow renders and the 72-cell normal-sheet regression matrix. It is local to an
open sheet; durable recovery, full keyboard/AT and human acceptance remain open.

The [procedure-unit policy and provisional pilot](classic-procedure-units.md)
separate source sections, playable units and catalogue values. Eight review groups
retain seventeen facets and unresolved ownership without modifying the 356
candidate identities or existing evidence. Independent reviews approve this
bounded approach; twenty-eight metadata checks enforce claim/reference/hash
limits. Complete fact allocation, contracts, final grouping and denominator
approval remain P1 gates.

Do not derive a percentage from checked TODO boxes or count the existing tests as
independently checked procedures. Publication/section and procedure denominators
are not frozen yet. The external library's known acquisition gaps remain separate
unresolved-source buckets. New fixtures explicitly label alpha characterization.

[Own movement-input checkpoints](movement-own-input-verification.md) now compare
the normalized vehicle frame at gathering and ordinary consumers. Strict
structural copying retains unusual primitive/own-key distinctions; narrow native
Item DTO compatibility preserves canonical metadata without invoking aliases.
The first archive's native admission failure is retained and corrected before
integration. Unit post-capture rejections, twelve actual native fresh-capture
controls, geometry/participant/prepared/projection regressions and fresh
5,600-sample measurements remain distinct evidence. Full read sets, later control
dependencies, during-write races, native constraints and complete gates stay open.

[Movement scene-input checkpoints](movement-scene-input-verification.md) now
compare the existing normalized scene-obstacle and effective-zone frame at
gathering and ordinary consumers. Unit post-capture rejections, sixteen actual
native fresh-capture controls, five fresh regressions and new 5,600-sample timings
have separate evidence. Native chat-cleanup failure and corrected task-harness
sequencing remain recorded. Higher full-preview p95 is reported without an
isolated-cost or speedup claim. Identity/revisions, full hazard/control read sets,
during-write races and complete gates remain open.

The [exact quantity representation experiment](exact-quantity-experiment.md)
adds a bounded canonical rational/unit candidate outside runtime. Its 84 focused
cases distinguish constructor/import policy from source legality and keep rounding
explicit. Clean-source warm Node batches and transient browser checks have
separate records. Runtime bytes remain identical; no legacy conversion, universal
registry, source-precision or complete-procedure claim follows.

[Construction/departure precision reconciliation](mass-precision-audit.md)
connects five existing candidates and the provisional trip facet. It preserves
the page-52 instruction under Modifying Vehicles while retaining unresolved
applicability, stage and half-tie questions. Canonical external pointers now pin
the reviewed metadata; IDs, known effects/evidence, sixteen partial mappings and
all unfrozen/null coverage claims remain unchanged. Only the packaged departure
note changes; no runtime rounding policy is selected.

[Immutable intent binding](command-intent-experiment.md) now has an isolated
candidate with strict closed copies, scoped identities, verified digests and
exact-content comparison. Its 63 tests and source-bound Node/browser component
cases keep requester labels separate from authentication and binding separate
from execution/storage. Runtime bytes are unchanged. Actual command schemas,
complete rules/read sets, durable deduplication and recovery remain open.

Human observations, NVDA outcomes, independent rule-referee signatures and
ordinary-play results must record actual participants and environments. Simulated
users and test doubles do not supply those results. Automated checks may improve
the implementation while these evidence gates remain open.

The [native supplied-ID creation audit](native-creation-audit.md) distinguishes
root replacement from embedded single-entry rejection, duplicate IDs in one
batch and reuse after deletion or parent replacement. Three isolated probes,
including two authenticated GM users, have independent artifact review. Client
overlap does not prove server critical-section concurrency. No production store,
immutable history, durable deduplication or recovery guarantee is selected.

[Replay-state inspection](replay-state-inspection.md) now checks every effect
target against known receipt-prefix progress before experimental replay, then
checks fresh suffix targets and advances its own receipt expectations. The 57
new tests and native GM/owner old/new comparison retain both conflicts and valid
prefix controls, exact reloads and restoration. Runtime bytes remain unchanged;
sequential-read freshness, late writers, durable uncertainty and complete recovery
remain open. The prototype is still excluded from gameplay.

[Driver input intent and immediate focus](driver-input-verification.md) reject
consumed unfinished running/exit numbers before saving or requesting actions,
preserve genuine blank-pair automatic placement and retain unused drafts. The
27 new tests, native canceled-request captures, held renders, narrow errors and
ordinary/populated matrices have separate evidence. Pixel review exposed
transparent initial focus and insufficient clearance; the final stronger two-tone
rings and label gaps pass measured native/raster checks. Full sequential keyboard,
human/AT, source conformance and recovery gates remain open.

[Contextual weapon and spare names](item-labels-verification.md) distinguish
covered repeated controls while retaining document IDs and eligibility. Thirteen
new helper tests, native GM/owner rendered names and canceled payload captures,
owner replacement/long-choice checks and a fresh ordinary matrix have bounded
evidence. Grenade names remain compatible. Component actions, post-save dependency
changes, full keyboard/AT/human workflows and complete cockpit acceptance remain
open.

[Explicit reload choices](reload-choice-verification.md) prevent a lost or stale
spare from silently selecting another clip. Per-row admission, correction and
seeded errors retain independent draft choices. Native before/after captures,
rejection windows, repeated narrow error/notes renders and held newer scrolling
have bounded evidence; the probe also exposed and corrected focused text's
internal-scroll reset. The ordinary matrix passes. Post-save dependency changes,
full legal-action explanations, human/AT and complete cockpit gates stay open.
Configured links' Fire link and Raise/Lower all linked mechanisms buttons also
[explain encounter refusals](sheet-verification.md#link-command-explanations)
in advance, as does a weapon row's [Fire linked group](sheet-verification.md#fire-linked-group-explanations)
button. The selected Firer and the target are still checked only after sending.
Vehicle Fire weapon and Start auto buttons now [explain weapon-level
refusals](sheet-verification.md#weapon-command-explanations-and-window-height)
in advance. Other commands still report refusals only after they are sent.
A character's Fire personal weapon, Start reload and Roll skill check buttons
[explain character- and weapon-level refusals](sheet-verification.md#personal-combat-command-explanations)
the same way.
Strike adjacent target and the GM's Attempt first aid also [explain
character-level and selection refusals](sheet-verification.md#melee-and-first-aid-command-explanations)
in advance. The melee target, method and held item are still checked only after sending.

Concealed turret and retractable wheelguard pair buttons also [explain
mechanism-level refusals](sheet-verification.md#crew-mechanism-command-explanations)
in advance. The selected crew member is still checked only after sending.

The GM's Campaign service Attempt service button also [explains the current
selection's refusal](sheet-verification.md#campaign-service-explanations)
in advance. The campaign Buy weapon and Buy accessory buttons also [explain
the current selection's refusal](sheet-verification.md#campaign-purchase-explanations)
in advance. Paid armor purchases are not covered.

Select feed, Use extinguisher on target and Start/Switch off targeted vehicle
also [explain encounter refusals](sheet-verification.md#utility-command-explanations)
in advance. The target and unfinished movement are still checked only after sending.

[Native movement admission](native-movement-verification.md) now rejects ordinary
endpoints constrained by Foundry before allowance writes. Actual wall/bounds
substitutions are reproduced and blocked; clear controls, Preview, refreshed-wall
changes, consecutive moves, inherited scalar/UI checks and fresh browser timings
have bounded evidence. The initial guard excluded all native Regions; the
annotation-only relaxation below follows it. History, this Token's started core
combat, pending movement and unsupported Token contexts still reject. Later hooks,
post-allowance changes, other adapters, full geometry parity and recovery remain
open; the new compatibility limits are explicit.

Vehicle Change speed, Commit movement, maneuver and hazard controls now
[explain refusals in advance](sheet-verification.md#movement-and-hazard-command-explanations)
that depend only on the vehicle, its driver and the current phase. Movement
order, typed values and scene contacts are still reported only after sending.
Continue special maneuver, Resolve next crash movement and Waive remaining
movement [explain their refusals the same way](sheet-verification.md#pending-movement-command-explanations);
movement order and scene contacts are still reported only after sending.

[Inert annotation Regions](inert-regions-verification.md) now pass that native
gate when prepared/stored behavior, attachment and restriction checks agree.
Real entry/exit/crossing, both-client membership and owner reload observations,
unsupported controls, Preview and fresh preparation/standard timings have bounded
evidence. Native containment updates remain expected. Region automation, later
write races, full source/keyboard/human/AT and recovery gates remain open.

[Unknown command admission](unknown-command-verification.md) now rejects unsupported
remaining encounter actions before shared handling refresh. Native old requests
reproduce one unwanted derived update; fourteen corrected refusals preserve exact
fixture sources, while two known moves retain normal behavior. Twenty-five new
tests cover membership/non-coercion and priority boundaries. Supported-action
payload admission, complete schemas/read sets and recovery remain separate work.

[Hazard/waiver preflight](phase-preflight-verification.md) now applies existing
numeric and GM-permission checks before handling refresh, with original consumer
rechecks retained. Five native baseline rejections reproduce prior derived
updates; eleven candidate refusals preserve fixture sources and three healthy
controls retain their behavior. UI difficulty intent, other phase-action
admission, canonical authority changes and complete read-set/recovery gates
remain open.

[Explicit hazard difficulty](hazard-input-verification.md) now retains blank and
unfinished entry intent before requests while accepting explicit zero. Packaged
GM/owner guards, canceled payload controls, seeded errors, narrow replacement
renders, newer drafts, close and owner-loss checks pass; the ordinary matrix
also passes. This raises the passing suite to 2,229 tests. Complete cockpit,
source conformance, late dependency changes and human/AT gates remain open.

The [local outstanding-write experiment](local-write-drain.md) now tracks accepted
callbacks before invocation and waits for their returned promises after closure.
Eight direct native document probes distinguish held writes, held responses,
applied-then-rejected callbacks and fulfilled cancellation. It remains outside
runtime; no durable pause, global quiescence, handoff, fencing or replay authority
is established. P0/P2 recovery gates remain open.

The [synthetic settlement receipt experiment](skill-settlement-receipt.md) now
pairs a canonical advancement tuple with one receipt in disposable Actor notes.
Five native cases, both-client readbacks, supervisor-observed controlled restart
and explicit reconciliation preserve the recorded uncertainty/conflict boundaries.
This adds no real campaign storage, command activation, production barrier,
privacy, migration or accessible recovery workflow; P0/P2 gates stay open.

The [shared exact-dollar candidate](dollar-text-verification.md) now supports
checked positive credit and the ordinary planner's existing debit. Frozen
ordinary cases and actual-archive Node/GM/owner component replay retain identical
plans/error codes. It adds no current campaign activation, schema conversion,
global currency policy or Mechanic workflow; those integration gates stay open.

**Retired on 2026-12-25.** The campaign candidate, store, selector, writer,
review, coordinator and bridge entries from here to the end of this group
describe code that has been removed; see
[the retirement record](campaign-commands-retired.md). They are kept as history.

The [paused public campaign snapshot candidate](campaign-state-verification.md)
now admits explicit exact records without default filling or silent raw-text
normalization. Native socket request/acknowledgment evidence confirms the tested
Journal edit denial for an Actor owner, alongside GM updates, storage separation
and preserved unknown records. A trusted registry, live authority routing,
authenticated work history, admission/recovery and accessible projections remain
open; no current Actor or campaign command is converted.

The [declared work register](campaign-work-verification.md) now retains bounded
public paused history with exact text, matching retries and interval-overlap
refusals, including paid/incomplete claims. Seventeen prepared data-policy cases
agree across Node/GM/owner; native Journal storage and raw preservation pass.
Declared labels remain unverified. Trusted selection, authenticated actual work,
status settlement, command admission, writer fencing and accessible recovery
remain open; existing alpha authority is unchanged.

The [paused settlement chain](campaign-settlement-verification.md) now records
Mechanic intent before its resource effect, retains the linked receipt and
recognizes matching retries after reload. Native cancellation and an exception
after native update fulfillment preserve distinct inspection outcomes. This is
one public Journal candidate, without active authority, requester authentication,
writer fencing, conversion, production recovery or UI acceptance.

The [registry-pointer editing audit](registry-selection-audit.md) now distinguishes
ordinary world settings from another GM User's flag under actual authenticated
requests, including a temporary role-1 settings delegate. It supports the tested
editing boundary while preserving public-delivery and broader GM-role limits.
Trusted pointer selection/adoption and complete authority routing remain open.

The [delegated writer audit](registry-writer-audit.md) found that a role-1 Journal
creator can replace a GM Journal while retaining policy-looking ownership.
Journal ownership alone is therefore excluded as the campaign authority boundary.
Prepared selection fixtures remain read-only/unimplemented. A stronger tested
storage domain, full writer-origin checks and existing recovery gates are required
before activating the candidate resource/work/receipt records.

The [paused public User-store candidate](campaign-user-store-verification.md)
now keeps complete Actor settlement records together with global action identity,
one pending intent and reserved commit headroom. Actual GM User flag tests retain
owner write denial, cancellation/post-response distinctions, matching retries and
exact-limit text after both-client reload. This adds no native writer or selected
controller. User lifecycle/history provenance, admission, full authority routing,
barriers/recovery, conversion, archive and UI/AT gates remain open.

The [read-only User-store selector](campaign-user-selection-verification.md)
now validates explicit GM choices and complete native Actor relationships, with
local same-object freshness checks. Twenty-one measured native windows make no
writes; restored-value, unused-field and lifecycle limitations remain explicit.
This registers no controller, admits no command and converts no authority. The
native test restores the original encounter value with disclosed Setting bookkeeping.

The [bounded local User-store writer](campaign-user-writer-verification.md) now
derives native prepare/commit writes, advances expected selection after checked
completion and closes permanently on uncertain callbacks. Nine native scenarios
cover cancellation, applied-then-thrown response, readback/dependency conflicts,
held drains and zero-write preflight refusals, with both-client reloads. This
unregistered adapter supplies local accounting only. Command admission, safe
handoff, all-writer routing, adoption/conversion and accessible recovery remain open.

The [read-only campaign review screen](campaign-review-verification.md) now lets
a GM inspect declared intent/receipts and preserve reviewed text, including
unsupported data and deleted-account snapshots. Seventy new adapter/lifecycle
tests, forty-eight native zero-write windows, eleven exact downloads and sixteen
scoped layout cells support this registered inspection tool. Measured contrast,
focus, error association and announcement-node behavior remain distinct from
human/AT, whole-Foundry narrow-screen and formal accessibility acceptance. This
does not register the candidate writer or convert campaign authority.

The [active campaign route audit](campaign-authority-routes.md) records separate
personal/vehicle accounts, helper awards and multi-document purchase/service
effects. Three direct Mechanic reads now use the shared legacy skill resolver;
existing behavior and the 2,717-test suite are preserved. Complete Actor-aware
read sets, writer routing, conversion and recovery remain open.

The [canonical campaign request candidate](campaign-request-verification.md) now
binds complete declared request bytes and original preconditions, with strict
retained matching and domain-separated hashing. Sixty-one new tests and thirty-five
Node/GM/owner component vectors pass without native writes. This has no registered
caller or authentication; separately versioned persistence, admission, routing,
adoption and recovery gates remain open.

The [identity-retaining command store](campaign-command-store-verification.md)
now pairs complete original requests and verified digests with the bounded
settlement chain. Sixty-four new tests and thirty-one Node/GM/owner vectors cover
strict matching, full-history verification, separate commit guards, the sixty-fourth
commit and total-text headroom. It has no native storage caller or command
admission. Selection/adoption, v1 conversion, archive, routing and recovery remain
separate gates; current alpha authority is unchanged.

The [read-only verified native selector](campaign-command-selection-verification.md)
now checks the separate v2 flag and recaptures used native dependencies after
hashing. Eighty-eight new tests preserve the existing v1 adapters; twenty-two
native zero-write windows and six held-hash scenarios distinguish deliberate
injections, restored-value limits and a disclosed Setting timestamp change.
It registers no caller/writer and performs no adoption or authority conversion.

The [bounded complete-request native writer](campaign-command-writer-verification.md)
now preserves original identity through prepare/commit and verifies expected-text
advancement inside local callback accounting. Seventy-six new tests and thirteen
native scenarios cover hashing, drains, cancellation, uncertain responses and
zero-write preflight refusals, with twenty-six paired reload states.
It remains unregistered; authenticated admission, lifecycle/adoption, durable
recovery, routing and authority conversion remain open.

The [complete-request review screen](campaign-command-review-verification.md)
now inspects either fixed public record kind, verifies full request history and
guards asynchronous reads, rendering, focus and captured downloads. The 209 focused
review checks and final archive's 105 zero-write windows, 26 exact downloads,
32 layout cells and 224 focus observations include native clipping/readability
corrections. Scoped contrast and independent review supply no human/AT or formal
AAA certification. No writer, command admission or authority conversion is activated.

The [native requester eligibility candidate](campaign-request-admission-verification.md)
now checks a separately supplied trusted hook subject, current Driver permission
and complete selected-store freshness before/after hashing. Sixty-five new tests
and 27 native zero-write windows include three actual callback/author comparisons
and six held-hash cases. Retained diagnostics distinguish author normalization,
fixture rescue and encounter-only bookkeeping. Token issuance remains unregistered;
the guarded writer integration below adds no production command admission.
Adoption, routing and durable recovery remain open.

The [eligibility-guarded writer](campaign-eligible-writer-verification.md) now
rechecks the original requester token after asynchronous derivation and through
post-write hash/selection advancement inside local drain accounting. Fifty-nine
new tests and fourteen native scenarios distinguish zero-callback refusal,
post-write uncertainty, same-role subject replacement, current token advancement
and declared/guarded interoperability. Its 58 client observations retain exact
saved text and bounded cleanup evidence. Production admission, administrative
adoption, all-writer routing, durable recovery and conversion remain open.

The [checked Mechanic coordinator](campaign-command-coordinator-verification.md)
now composes requester admission and both guarded writes while retaining original
identity and one whole-operation busy/drain lifetime. Forty-five new tests and
seventeen native scenarios distinguish initial refusal, retained pending effects,
verified settlement and local closure. The 68 client observations preserve exact
saved text; this unregistered component supplies no production hook, adoption,
authority conversion or durable recovery.

The [explicit native Chat bridge](campaign-command-bridge-verification.md) now
connects actual server-delivered callback subjects to checked candidate writes.
Fifty-six new tests and nineteen native scenarios distinguish author normalization,
duplicate/refused jobs, pending/settled data and local teardown. The 76 client
observations compare full fixture text/Actor/message sources. Attachment stays
explicit; startup, administrative adoption, Actor authority, global quiescence,
durable recovery and production activation remain open.
