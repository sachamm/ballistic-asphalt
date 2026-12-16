# Car Wars rules and Foundry experience implementation plan

The [Foundry council review](planning/foundry-first.md) governs system
boundaries and the next experiment. Use the [delivery plan](planning/system-implementation.md)
for sequencing. Earlier proposals for universal replay apply only to the
experimental recovery path. Keep one source of truth in Foundry.

Ballistic Asphalt will reproduce classic Car Wars mechanics in independently
written code for Foundry VTT v14, with an interface that makes tactical choices,
legal actions and their consequences understandable. Complete and verify Classic
2014 first, then extend coverage through explicit edition profiles and playable
sourcebook increments. This is an implementation plan; proposed tests and UX
targets below are completion gates, not results already achieved.

## Starting point and architectural choices

The planning baseline is commit `b2710ad`. The repository has a playable car-duel
alpha, native ES modules, four persisted data models, deterministic rules modules,
ApplicationV2 sheets, original practice content and documented Foundry 14.370
verification. New equipment has automated checks but awaits live multiplayer
verification. Cycle/trike construction is further along than their gameplay.
See [roadmap](roadmap.md), [TODO](todo.md) and [live verification](live-verification.md).

Treat the alpha as evidence and reusable material. Retain, refactor or replace
each subsystem according to fidelity, maintainability, UX, recovery complexity
and migration cost. Characterization tests protect understood behavior; they do
not establish that behavior agrees with a source. Correct independently verified
rule mismatches even when an old test expects the previous behavior.

Before broad expansion, run a bounded architecture spike using one move and one
mutual-fire phase, including an interrupted write. Compare extracting the current
service and sheets with replacing those components. Record a decision per rules
helper, command layer, persistence layer, schema and screen. Prefer incremental
extraction when it meets the same gates with lower risk; replacement is justified
when it demonstrably improves those gates. Preserve recoverable saved data and
working vertical workflows during either approach. A project-wide rewrite needs
evidence that smaller replacements cannot meet the requirements.
Run the same executable golden suite against retained and replacement adapters:
legal/invalid movement, mutual phase-end damage, conditional randomness and
interrupted persistence. Label source-conformance fixtures separately from
characterization fixtures; never regenerate expectations from replacement code.
Record intentional corrections and saved-data consequences.

## Rules scope and edition policy

Use `classic-2014` as the first conformance profile. Profile identity and version,
optional rules, equipment definition versions and rulings are distinct concepts.
Freeze the selected profile and options for an encounter. Do not silently combine
Pocket Box, Deluxe, Compendium or later catalogue procedures with Classic 2014.

The destination includes all applicable mechanics in the classic bibliography
tracked in [sourcebooks](sourcebooks.md): owned core editions, Compendia,
catalogues, vehicle-family supplements, guides, atlases, scenarios and magazines,
followed by the remaining inventoried classic material. Later game systems and
GURPS rules require separate scope decisions; their presence in an atlas is not
permission to mix their mechanics into Classic.

| Coverage stream | Required outcome |
| --- | --- |
| Timing and movement | Phase order and ties, speed changes, reverse travel, all applicable maneuvers, handling, terrain, obstacles, jumps/falls and complete crash continuation. |
| Contact and collision | Counter geometry, contact point/facing, collision type and mass, damage, post-impact speed, conforming movement and chained consequences. |
| Combat and effects | Crew eligibility, arcs and visibility, all modifiers, firing limits, linked/automatic fire, ammunition variants, magazines, reloads, special attacks and simultaneous phase-end damage. |
| Damage and hazards | Armor interactions, internal compartments, tires, equipment dependencies, occupants, fire/explosion, dropped weapons, smoke/paint and persistent terrain effects. |
| Construction | Body/family restrictions, chassis, suspension, propulsion, tires, armor, mounts, crew, cargo, ammunition, weight/space/cost and performance. |
| Characters and campaign | Pedestrians, personal equipment, skills, advancement, repair/salvage, resources, finances and campaign records. |
| Additional families | Complete cycles/trikes/sidecars, trucks/trailers, gasoline/racing, boats/hovercraft, aircraft and military vehicles with their prerequisites. |
| Optional and historical material | Explicit compatible profiles, optional-rule settings, tournament restrictions and isolated joke equipment where applicable. |

A family is supported only when construction, movement, combat, damage, crew,
terrain, recovery and a representative encounter work together. An adjudication
tool keeps games moving but does not count as full automation of a missing rule.
Follow source-defined tie resolution and preserve any discretion it grants,
ammunition selection, firer/link assignments, targeting and collision decisions
requiring adjudication. Automate mandatory bookkeeping where the source prescribes
a unique outcome; do not invent choices to make a workflow more interactive.

## Source verification and fidelity

Start research at the external library's `LIBRARY.html` under
`C:\Users\sacha\Projects\references\ballistic-asphalt`. Reuse its
`coverage/ledger.json` and page audit queue rather than creating a competing
source inventory. Existing statuses are `unreviewed`, `duplicate`, `implemented`,
`awaiting mechanics` and `excluded`. Acquisition, OCR, structural integrity,
visual completeness, checked numbers and implemented gameplay are separate facts.
The current library does not certify visual completeness.
Version the publication/printing manifest separately from the procedure inventory.
Freeze each target's denominators and record additions as explicit scope changes.
Report publication/section and procedure counts separately, with percentages.
Unavailable publications remain unresolved-source buckets; do not invent unknown
section/procedure counts. All-sourcebook completion requires closing those buckets
through acquisition and audit. Each known procedure records profile, promised
option, vehicle family and dependency applicability. Disabling a promised option
does not remove its delivery obligation. Duplicate status requires equivalent
outcomes, restrictions, eligibility, choices and timing within that profile and a
checked canonical reference; differences remain variants or conflicts.

The rules owner and an independent checker will enumerate all source sections
and applicable procedures, assign stable procedure IDs, and connect each to its
profile, prerequisites, implementation, behavioral checks and user workflow.
Keep source PDFs, extracts, OCR, search records and reference processing scripts
in the external library. Only original specifications, necessary mechanical
values, test cases and publication/page locators belong in Git.

For every accepted rule/value, inspect the original page for edition/printing,
PDF versus printed page mapping, signs, units, fractions, column association,
restrictions and exceptions. Record checksum, locator, interpretation and checker.
Do not turn OCR output directly into runtime data. Resolve conflicts using the
selected printing and applicable official errata; record both sources, chosen
behavior and reason. An unresolved conflict blocks that procedure's conformance
claim. A later catalogue value never silently replaces an older profile's value.
The profile manifest records each erratum's publisher/source identity, locator,
retrieval date, checksum or identifiable revision, affected printing, procedure
and precedence rationale. Authenticate official status; a repost's label is not
enough. Uncertain authenticity, applicability or conflicting precedence remains
an unresolved candidate correction and cannot silently alter the profile.

Prioritize existing high-risk relationships: generated movement schedules,
control thresholds, crash mapping, braking, collision mass bands and temporary
speed rounding, armor/internal damage, loaded construction and performance.
These are audit targets, not established bugs. Independently derive expected
outcomes before modifying production functions. Compare every finite table entry
and its boundaries; test formulas against the full applicable source domain.
Use original numeric structures when a formula cannot reproduce irregular entries.
Property tests supplement these oracles; total-distance conservation alone does
not establish correct phase timing. Update [rules sources](rules-sources.md) as
mechanics are implemented.
Before implementation, rules and gaming owners sign each procedure's preconditions,
decision owner, legal choices, mandatory bookkeeping, named randomness, public and
hidden inputs, declaration/effect timing, interrupts, costs and consequences.
UX consumes that contract without manufacturing choices or removing discretion.

Each oracle artifact records checked source/printing locators, profile/options,
procedure/equipment and harness versions, complete initial state, geometry/units,
ordered choices and authority, named random inputs/domains, expected intermediate
and final states, checker and disagreement/resolution status. Derive expected
results before production changes; rule author and independent referee sign
separately. Keep reference worksheets external and original fixtures/provenance
in Git. A disputed applicable procedure stays blocked; exclusion cannot close it.

Maintain a procedure dependency/interaction graph for eligibility, timing, choices,
resources and effects. Every changed rule or equipment entry triggers review of
adjacent procedures and selected pairwise boundary/failure scenarios; add higher
order cases when three or more effects interact. Rules/gaming owners record
selected interactions, justified exclusions and regressions before slice acceptance.
Examples include destroyed equipment disabling links, movement altering attacks
and campaign changes affecting construction legality. Repeat affected scenarios
when rules, equipment or profiles change.

Measure publication audit coverage as reviewed sections / enumerated sections,
and playable rule coverage as verified, implemented, workflow-tested applicable
procedures / all applicable procedures. Duplicates point to canonical procedures;
exclusions need specific reasons and cannot conceal unimplemented mechanics.
An all-classic completion claim requires the declared bibliography to have no
unreviewed applicable sections or unimplemented applicable procedures.

Current acquisition gaps include original Pocket Box, first Compendium, exact
Crash City, Boat Wars, Aeroduel, Best of ADQ 1, atlases 5/7 and expansion sets 7/8.
Acquisition and printing reconciliation are dependencies; previews and related
earlier books do not close those gaps.

## Rules engine and saved data

Keep deterministic mechanics in `module/rules`, independent of Foundry globals.
Pure procedures accept validated state, choices, effective profile and explicit
random inputs, and return legal outcomes, required decisions, costs, effects,
reason codes and rule IDs. Templates and sheets consume these results; they do
not implement a second legality engine. Guided and compact interfaces use the
same procedures.
The shared result contract includes legal choices, coded reasons and field
associations, costs, modifiers, warnings, projected effects, rule references and a
revision token. Apply requester-specific information filtering before serialization.

Choose canonical integer or rational representations for tabletop distances,
money, weight, spaces and angles after auditing source precision. Define units,
conversion boundaries and each rule's rounding order explicitly; do not introduce
one global rounding rule. Treat source-required randomness as recorded input.
The Foundry adapter resolves each named random decision once, persists its
formula or selection domain before dependent mutation, then
supplies those results to the pure engine. Recovery never rerolls.
Preparation may discover conditional random decisions; persist the completed
transcript and intended effects before their first dependent write, and replay
under the recorded profile/version rather than current presets.
Keep exact game quantities separate from geometric coordinates. Centralize and
justify contact/arc tolerances, and assess sampled swept paths against turning,
narrow hazards and first-contact fixtures before treating sampling as adequate.
Replay identical versioned state, choices and named randomness into identical
ordered effects, reasons, costs and required choices, without input mutation,
clocks, ambient randomness or Foundry globals. Specify stable ordering wherever
collection iteration affects outcomes, and freeze inputs in replay tests.
The numeric registry defines legal bounds, source-driven precision, intermediate
and final representational limits, and versioned canonical serialization. Use
safe integers or explicitly encoded rationals/large integers; reject nonfinite
values, unsafe arithmetic, overflow and unsupported precision. Test exact state
and transcript round-trips, extreme legal values, invalid fractions and migrations.

Persist user decisions, resources and authoritative state through Foundry document
APIs. Keep derived totals calculated. Introduce explicit schema, command, profile
and equipment versions. Existing installed Items keep their values when presets
change; conversion is deliberate, reports changes and retains a recoverable
original. Reject incompatible equipment/family/profile combinations before play.
Mixed-profile encounters must be converted deliberately or rejected.

Migrations must be idempotent, versioned and tested on disposable previous-release
world copies, including Actors, embedded Items, linked/unlinked Tokens and missing
references. Interrupt and rerun them. Back up before migration and test restoration
from that copy; installing old code does not reverse transformed saved data.
Pause command admission, verify a restorable backup, record migration intent and
batch checkpoints, and advance the world schema version only after all batches
succeed. Inventory Actors, embedded Items, synthetic Actors, Token/scene flags,
hazards, encounter settings and journals; decide explicitly how world compendia
and imported old records are handled. Preserve alpha values, provenance and
historical semantic versions in explicitly labelled legacy compatibility state,
with a separate verified/unverified/nonconformant status. Preservation is not
current Classic certification. A deliberate conversion reports corrected fields
and behavioral changes and retains a recoverable original. Unknown semantics
block admission to a certified-profile encounter. Reconcile pending legacy work
under its recorded semantics before conversion; unavailable historical resolution
blocks for GM decision instead of replaying under newer rules. Test legacy
preservation/recovery separately from current-profile conformance.
Newer or unsupported schema, command, profile or equipment versions stop mutation
and show an explanatory recovery/export route rather than destructive normalization.

## Foundry command authority and recovery

Use **standard Foundry permissions with trusted players**. The GM assigns
document ownership and visibility. Players agree to use the supported controls.
The system must honor access restrictions in every action and view. Foundry
may send underlying records to clients even when they are hidden in the UI.
Tell the group to keep confidential material outside the world. Preserve the
existing public-information profile, including its refusal of unsupported modes.

Extract `module/services/gameplay.mjs` into command admission, pure action planning,
dice, persistence, scene geometry and user-specific presentation modules as the
architecture spike justifies. Serialize conflicting rule-bearing operations
through their shared handler. Use normal owned document updates for routine
edits. The following stronger guarantees apply to consequential actions
and any proposed resumable path as specified in the council review.

Requests carry action ID, command version, encounter/scene/phase identity, expected
revision, Actor/Token UUIDs and validated action-specific inputs. Obtain requester
identity from Foundry's authenticated hook context, never from a claimed author or
payload. Validate authority, ownership, crew, token relationships, phase/revision,
resources and legality before mutation and after relevant asynchronous boundaries.
Bind IDs to the authenticated requester and a normalized payload digest. Reject
mismatched requester or payload reuse. Return a matching result only if retained
and authorized. Reject stale or unverifiable attempts after reconnect or
compaction. Only the replay experiment requires historical result retrieval.
Scope action identity to requester and encounter, and authorize result retrieval
so knowledge of another user's action ID cannot reveal private results.

Prepare immutable plans against a complete dependency read set: Actor/Item and
crew state, Token pose/dimensions, scene scale/geometry, hazards, profile/options,
equipment versions, permissions and relevant visibility. Persist fingerprints and
each effect's expected prior state. Revalidate after relevant asynchronous work
and before dependent writes. A mismatch before any possible draw or effect
rejects cleanly. After a possible draw, preserve known results and pause even
if gameplay values have not changed. Partial effects require recovery. Fingerprints detect
conflicts but do not make checking and writing atomic. Inject owner resource,
hazard, permission and Token/scene changes while rolls or persistence are pending;
no stale plan may silently overwrite those changes.
Advance expected preconditions through the action's own acknowledged effects and
receipts so its earlier writes do not falsely invalidate later steps. Unknown
acknowledgments require receipt/state inspection. Fingerprints cover the actual
fields read, not merely whole-document timestamps or encounter revision.

Foundry's active GM selection and an in-memory queue are not a distributed lock.
Persist resolver identity/generation for diagnostics and stale-worker checks;
initially support pause, finish or reconcile, then manual handoff. Do not promise
automatic failover or atomic fencing from an epoch field. An uncertain write or
resolver loss pauses the encounter in recovery-required state. Test two GM users,
multiple tabs, disconnects and a returning former resolver.
The handoff checklist pauses admission and phase advancement, stops old workers,
and establishes that all outstanding writes have drained or cannot later occur.
Then reload authoritative records, reconcile uncertain effects, and enable one
replacement resolver. An acknowledgment covers the drained queue and outstanding
operations. Lost contact or delayed acknowledgment is not proof of quiescence.
The fallback is a controlled world/server restart with old resolver sessions closed
or reinitialized under paused admission, followed by persisted-state inspection
and reconciliation. Remain recovery-required if a safe barrier cannot be established.
Test delayed writes/acknowledgments, old-tab return and new admission at every stage.
Generation/revision fields are defensive checks, not fencing or compare-and-swap.

For the optional replay experiment, test a GM-controlled action journal
against native updates plus a bounded hold. Record validated intent, dice,
expected revisions, ordered absolute intended writes and effect receipts. Where
possible, write a receipt and its changed fields together in the target document.
Verify the supported single-document persistence behavior; an Actor and its
embedded Items must not be presumed to share an atomic update. Creation and
deletion need stable effect markers, discoverable intended identities and retained
receipt/tombstone evidence so uncertain hazard creation cannot be retried blindly.
Cross-document operations remain nontransactional. Reconciliation compares intent,
receipts and actual document state; it never blindly repeats relative damage or
resource deductions. Missing documents, conflicting external edits and uncertain
acknowledgments require explicit GM reconciliation. Corrections are new recorded
actions with reasons; universal undo is not promised. Chat projects command status
and outcomes rather than serving as the only authoritative journal.
P0/P2 must test journal write authority, read projections and recovery using
standard Foundry controls. Minimize saved details. Only store data suitable
for delivery to the trusted group. A separate confidential journal, encryption
and external key custody are outside the current implementation scope.
Define bounded active-journal retention and an archive/compaction policy that
preserves unresolved intent, deduplication identities, necessary receipts and
migration/recovery evidence. Routine cleanup must leave old duplicate requests harmless.
P0/P2 also inventories each gameplay field's audience, authoritative storage,
writer, retention and delivered representations across Actors, embedded Items,
synthetic Actors, Tokens, scenes/hazards, settings, journals, receipts and chat.
Cover owner, nonowner, observer and GM. Test reconnect, import, revoked access,
hidden Tokens and stale drafts. Separate the raw delivery inventory from the
permissions applied to views and commands. A raw field reaching a client
documents a platform limitation. An inappropriate disclosure through a supported
view, or an unauthorized write, blocks that workflow.

Define the authoritative writer per field. Gameplay, designer/campaign commits,
GM tools and supported macros share the relevant handler. Treat changes from
unsupported direct edits, third-party modules and unsupported macros as
external changes that require
detection/reconciliation before affected processing continues. This single-writer
contract relies on the documented trusted-owner model.

Inject failures before and after each persistence boundary. Verify ammunition,
power, queued mutual damage, collision participants, fire/crew, hazards and phase
transitions reconcile to one intended result or remain clearly blocked. Require
reload/reconnect on both GM and player clients during these tests.

Foundry document ownership grants broader editing rights than the command
vocabulary. Normal sheets disable encounter-state edits and route actions through
the resolver, but this architecture trusts owners not to bypass the interface.
Adversarial owner protection would require GM-owned state and delegated controls
as a separate architecture decision. Authorization tests remain required for all
supported command paths.

Build public and GM-only projections separately. Target selectors and explanations
must not reveal hidden Tokens, obstacles, resources, equipment or private rolls.
Permission-aware UI is also required for observer and nonowner views.
Assert restricted fields are absent from player DTOs, DOM, accessibility tree and
public logs; CSS hiding, collapsed sections and disabled fields do not provide secrecy.

## Scene geometry and physical play

Pin encounter scene, profile and counter identity. Retain center-based poses,
clockwise headings and tabletop inches with the documented 15-foot conversion.
Test native Combat, movement and history together under the
[council protocol](planning/foundry-first.md#next-experiment).
Validate scene distance units and counter dimensions independently of texture
scale. Initially support square and gridless scenes; gate unsupported geometry.
Specify identity behavior for linked Actors and unlinked synthetic Actors, and
reject ambiguous selection when a linked vehicle appears more than once.

Preview and commit use the same pure geometry. Invalidate previews when pose,
phase, revision, profile or relevant obstacles change. Commit through Token
document updates. Handle direct dragging as a detected external state change
requiring revalidation or GM correction, never free extra movement.

Test reverse travel, rotations, rectangular counters, edge contact, swept
collision, different scene scales, deleted targets and scene changes. Develop
conforming movement and chained collisions with source-derived geometry fixtures.
Until verified, clearly label the current GM-positioned collision boundary.

## Player and GM experience

Replace the long all-purpose form where the prototype demonstrates a better flow.
Retain useful semantic inputs and original assets. The following tasks share
Foundry surfaces. Combine the cockpit and action panel on the sheet or tracker.
Keep design and campaign tasks on their records, and use GM controls for
exceptional decisions. Avoid independent workspaces and a second chat log.

| Interface | Primary responsibilities |
| --- | --- |
| Encounter cockpit | Profile/turn/phase, movement order and remaining allowance, handling, crew availability, pending attacks/crashes, legal next actions and explanations. |
| Vehicle designer | Draft design, searchable equipment, mounts/crew, armor allocation, live totals and linked validation failures; derived totals are read-only. |
| Action panel | Choose, preview, commit and inspect authoritative movement/attack/collision results with costs, modifier ledger and timing. |
| Tracker and GM review menu | Readiness, participants, required decisions, phase blockers, queued effects, failed commands, recovery and recorded rulings. |
| Campaign actions on Actor and Item sheets | Distinct repairs, salvage, purchases, reloads, advancement and finances. Separate these from sandbox rebuild and refill. |

Practice setup checks ownership, drivers, design legality, profile/equipment
support and scene scale. Use original practice encounters and a guided sequence
that executes the real rules. For movement, select vehicle and maneuver using
canvas or accessible selectors, preview final pose/path/known consequences,
then commit. Cancelling a preview changes no state. For firing, choose firer,
weapon/link, target and target part; show modifiers and expenditure. Clearly
separate declaration from phase-end damage and explain the full simultaneous
batch. Do not automate away tactical decisions or disputed geometry.
Switching guided/compact modes preserves drafts, focus, selected legal options
and command status without committing or rerolling. Revalidate stale choices and
explain any changes; demonstrate this in the P3 prototype.

Expose pending, running, complete, blocked and recovery-required states in a
persistent action area. Preserve safe drafts on reconnect; invalidate stale
previews. Unknown outcomes offer status inspection and reconciliation rather than
a blind retry. Keep inline errors associated with fields and link validation
failures to the field that needs correction. Explain legal restrictions in plain
language, with source detail available on demand.
Define `blocked` as rejected before gameplay writes and `recovery-required` as
partial or uncertain mutation. Preserve this distinction after reload, including
the reason admission is paused for migration or handoff.

## HTML CSS and accessibility

Use ApplicationV2/Handlebars components for sheet and tracker controls and
native chat for results. Separate view preparation from markup. Scope all styles to
the system, use Foundry-compatible theme tokens and define spacing/type/status
tokens. Maintain one component vocabulary rather than page-specific styling.
Localize user-visible strings, including error/reason codes and dynamic labels.
Escape user data in HTML and avoid inserting untrusted rich content.
Keep controllers in `module/sheets`, components in `templates`, tokens/layout in
`styles` and interface strings in `lang`, with contracts agreed before splitting.
Validate targeted ApplicationV2 part rendering in the architecture spike. Use
stable semantic control keys and unique IDs containing application/record identity.
Keep one polite live region for command transitions, rather than making the whole
log live. If a focused control disappears, focus a meaningful nearby heading or
status. Fix global selector leakage such as the current unscoped `.ba-error`.
Foundry/JavaScript owners and an HTML/CSS checker exercise repeated full/partial
renders, rapid remote updates, delayed asynchronous view preparation and close/
reopen cycles. Bind dispatch once per application lifecycle and clean up listeners
and subscriptions on close. One gesture dispatches one command after any number
of renders. Discard superseded preparation using authoritative revision and local
draft generation; a closed application receives no late DOM/focus/announcement.
Verify current draft, selection, disclosure, scroll, conflict warnings and focus.
These tests gate P0 rendering selection and P3 completion.

Target WCAG 2.2 AA for system-owned interfaces; record Foundry-core limitations
separately. Provide semantic headings, labels, fieldsets, table headers, native
buttons, visible unobscured focus, error association and persistent status
announcements. Never convey handling, armor or command state by color alone.
Support 200% text zoom, reduced motion and 320 CSS-pixel reflow for ordinary
controls. Pointer targets meet the 24-pixel criterion or its permitted exceptions;
major action targets aim for 44 pixels.
HTML/CSS owns a versioned WCAG 2.2 A/AA applicability checklist with independent
UX checking. Each criterion records pass, fail or justified not-applicable status,
workflow/state, environment and evidence. Any applicable failure blocks the
system-owned accessibility completion claim regardless of severity. Core Foundry
limitations receive a separate boundary, workaround and owner and cannot excuse
system-owned failures. Measure text contrast (4.5:1 normally, 3:1 for large text)
and applicable nontext contrast (3:1) in both themes; test text-spacing overrides
alongside keyboard/focus, labels/errors, target sizes, reflow and announcements.

Every system-created drag operation has a simple pointer alternative. Supported
canvas actions also have keyboard-operable target/vehicle selectors, maneuver
inputs, pose/path summaries, known hazard lists and phase logs. A screen-reader
user must be able to perform the supported encounter workflow without interpreting
canvas pixels. Preserve focus, selection, drafts, disclosure state and scroll
during synchronized updates; announce meaningful outcomes without repeating the
entire form. Read-only information remains readable outside disabled controls.
When remote state changes a field being edited, preserve the draft, flag the
conflict and submit only changed permitted fields. Closing must not overwrite
newer authoritative state. Include focused edit, remote phase/document update,
submit and immediate close in the rendering spike.
Catalogue search exposes accessible result counts, empty/loading states and
keyboard selection. Preserve search focus and valid selection while filtering;
sorting/paging keeps predictable focus and announces meaningful changes. Prefer
native controls or semantic lists. Add virtualization only for measured need and
after keyboard/NVDA testing across unloaded results, long names and localization.

## Delivery packages and ownership

Owners below are accountable disciplines for future implementation, rather than
staffing or calendar promises. Rules and gaming specialists co-own the outcome of
each vertical slice; engineering and presentation specialists own their layers.

The dependencies below govern acceptance and activation. Continue independent
engineering, testing and disabled experiments in parallel. Keep disputed rules
and affected dependents out of verified play until resolved. Leave human and
assistive-technology checks open until observed.

| Package | Accountable owner and partners | Dependencies and acceptance |
| --- | --- | --- |
| P0 Baseline and architecture spike | JavaScript + Foundry, all specialists | Characterization/evidence matrix, retain/refactor/replace decisions, one move and mutual-fire recovery spike; no scope claims based solely on old tests. |
| P1 Rule inventory and profile contracts | Car Wars + gaming/JavaScript | P0; complete Classic section inventory, checked provenance/oracles, stable IDs, profile/option/capability contracts. |
| P2 Command recovery foundation | Foundry + JavaScript/UX | P0/P1. Prove the native write path and bounded recovery for consequential changes, including draw retention, handoff, fault, permission, reconnect and migration tests. |
| P3 Play cockpit and accessible actions | UI/UX + HTML/CSS, Foundry/rules | P1/P2; prototype approved by rules/gaming, preview/commit parity, legal actions, timing explanations, keyboard/noncanvas equivalence. |
| P4 Complete Classic mechanics | Car Wars + all disciplines | P1-P3; advanced movement/crashes/collisions, special attacks/ammunition, protection/damage, cycle/trike/pedestrian and campaign workflows in dependency order. |
| P5 Designer and catalogue | JavaScript + rules/UX/HTML | P1/P2, incrementally alongside P4; searchable verified entries, compatibility gates, installed-item preservation, explicit repair/refill/reload separation. |
| P6 Compendium and catalogues | Car Wars + gaming/engineering | Classic conformance plus acquired checked sources; reconcile Compendium and 2035/36/38/39, then Catalog from Hell, with explicit conflicts and prerequisite mechanics. |
| P7 Family and bibliography expansion | Car Wars + all disciplines | P6 and family-specific references; complete vertical family workflows, then unique guide/atlas/scenario/magazine mechanics; all inventory gaps remain visible. |
| P8 Verification and release preparation | Foundry + gaming, all specialists | Each intended release scope completes rules, persistence, UX, accessibility, upgrade and packaged multiplayer gates under existing release policy. |

Implement in slices small enough to review and commit independently: source
decision and oracle, pure mechanics, schema/service persistence, accessible UI,
live workflow and coverage update. Unimplemented special ammunition or equipment
must be unavailable with an explanation, never generic successful behavior.
Estimate each slice after P0/P1 discovery, including source audit, implementation,
review and verification; re-estimate after the first completed slice per family.

## Verification and playtesting gates

Maintain separate evidence for source conformance, deterministic engine behavior,
document-adapter workflows, installed-core checks, packaged multiplayer behavior,
accessibility and game experience. A passing category does not substitute for
another. Every implementation slice updates its rule references and tests.

Use an independent referee's checked expected outcomes for original scripted
scenarios: phase/tie/reverse movement; legal and illegal maneuvers with crashes;
arcs/visibility and special ammunition; linked/automatic and mutual disabling
attacks; armor/internal/fire interactions; each collision type and chained contact;
construction boundaries; pedestrians/cycle/trike; repair/reload/salvage; and one
complete encounter per expanded family. Preserve dice and decision transcripts.
Compare intermediate state as well as final totals. Unmodified gameplay tests
remain separate from accelerated tests using disclosed manual bonuses.

Run two formative UX rounds with six participants each: two novices, two experienced
Car Wars players and two GMs. Include at least two assistive-technology users
across the rounds, with at least one in each round and at least two distinct users,
who may overlap these groups, and keyboard-only operation in each round. Use new
participants where practical and record returnees. This
discovers defects, not statistical proof. Each participant attempts practice
readiness, legal movement, correcting an illegal/cancelled action, an attack,
phase-end resolution and reconnecting to authoritative state. Include linked fire
and interrupted-command recovery in the scripted variants.
Use role-appropriate scripts within those six task families: players inspect
readiness and phase results; GMs configure and advance. Never grant extra
permissions to make a test pass. Extra GM tasks are start/advance/end, inspecting
blockers, correction, interrupted-command reconciliation and authority transfer;
both GMs pass each applicable task separately from the 36 core attempts.

Each round has 36 core attempts. Pass at least 33/36 overall and 5/6 per task;
facilitator assistance counts as failure. Additionally every participant must
explain when declared damage takes effect, all critical GM tasks pass 2/2, no
system-owned accessibility blocker remains in a core flow, and no irreversible
mistaken action is observed. Report raw counts and subgroup outcomes. Experienced
users need at most three submissions for a routine move/attack after selection.
A submission is a request to mutate authoritative state; previews, selections and
disclosures do not count. Preserve first-attempt failures and assistance; retests
use an identified new round/cohort rather than replacing observations.

UI/UX owns scripts/observation, gaming owns task interpretation, rules owns
mechanical expectations and Foundry owns permissions/persistence. Freeze auxiliary
scripts before testing, with separate denominators and no compensation between suites:

| Suite | Role-appropriate tasks per participant | Per-round gate |
| --- | --- | --- |
| Designer | Find equipment; install; mount; correct an invalid design; save; reopen; explain totals, on an owned vehicle. | Six participants x seven tasks = 42; at least 38/42 and 5/6 per task. |
| Campaign | Repair; reload; purchase; salvage; distinguish each from sandbox rebuild/refill, explaining costs/time/resources and verifying saved results. | Six x five = 30; at least 27/30 and 5/6 per task. |
| GM campaign checks | Approve/reject each of repair, reload, purchase and salvage, inspect source-derived changes and verify persistence. | Two GMs x four = eight; 2/2 per transaction type, separate from the encounter GM checks. |

Players request or perform permitted transactions; GMs authorize when required.
Do not broaden permissions. Every AT participant completes every applicable suite
for their role. Inaccessible core flows, wrong results, lost choices, privacy
failures and lost/duplicated mutations block their suite regardless of averages.
Run each suite when its mechanics enter the claimed scope; incomplete mechanics
remain scope obligations, never fabricated task successes. Correct failures and
retest with people unfamiliar with the workaround. Report task, role/experience,
assistance, errors, raw success counts and AT outcomes separately.

For setup timing, start the GM timer at opening practice setup in a running
disposable world; stop when two-car readiness passes with ownership assigned.
Player timing starts at the logged-in landing state and ends with an owned
cockpit ready and the player identifying the next obligation. Target ten minutes.
For routine movement/attack, start on opening its action panel and stop at the
authoritative committed or accepted-and-queued receipt; phase-end resolution is
separate. Target sixty seconds. Report wall-clock and active interface time;
tag deliberation, source consultation and network waits, excluding only tagged
deliberation/network waits from the active-time target. Apply targets by role,
with raw samples, median and nearest-rank p90; each role's p90 must meet its target.
Retain failures with elapsed time to assistance/abandonment and count them as
failed attempts even if fast. Record experienced-user submission counts per
attempt; each qualifying routine attempt must meet the three-submission limit.
Failed targets require diagnosis, remediation and targeted retest.

Test both themes, keyboard-only operation, NVDA with a declared browser, zoom,
narrow sheets and synchronized updates. Record the actual OS/browser/Foundry
build and reference hardware. Proposed performance targets: local submission
feedback within 100 ms, visible progress before a one-second wait, and responsive
controls during resolution. Measure click-to-persistent-local-pending feedback
for the 100 ms target, and show continuing progress before a request has waited
one second. Measure before claiming success.
P0 declares the supported initial browser matrix and reference hardware, then
creates a reproducible 12-vehicle/100-known-hazard fixture. Proposed p95 pure
legality/preview computation budget is 50 ms, measured separately from rendering
and network latency. Stress beyond that fixture; change a budget only through a
recorded architecture decision backed by measurements.
Pin commit, runtime/browser versions, hardware and fixture checksum. For legality
and preview separately, time validation of the normalized snapshot through
calculation and permission-filtered projection; measure snapshot gathering,
rendering and network separately. Run 20 unmeasured warm-ups and 200 measured
samples per operation/cache mode. Reset application caches between cold samples;
report cold/warm raw samples and nearest-rank p50/p95 separately. Each cache mode
required in normal use must pass. Record larger stress results separately.
The visual matrix includes 1280x900 and 1920x1080 desktops, narrow sheets, 320-pixel
reflow, 200% text zoom, long names, dense equipment and expanded localization.
Cover empty/normal/invalid/pending/stale/recovery/observer states. Record exact
browser and assistive-technology versions and representative screenshots.

Separate fixed-transcript conformance sessions from ordinary legal play with
normal dice and no artificial attack bonus. For each mature supported increment,
run a complete duel, a multi-vehicle arena encounter, a race/road objective and a
recovery/campaign continuation appropriate to scope. Expanded families also need
mixed-family encounters wherever the selected rules allow interaction. Record
interface time separately from deliberation, rules consultation and network waits;
collect rule disputes, referee interventions, accidental actions and comprehension
failures. Enjoyment feedback improves presentation and original scenarios; it
cannot justify silent rule simplification. Major usability defects require a
targeted retest with participants who have not learned a workaround.
Rules/gaming/UX jointly triage each incident as mechanical/source disagreement,
privacy/state failure, lost tactical choice, severe comprehension/accessibility
blocker, ordinary presentation defect or enjoyment preference. The first four
block the affected scope; presentation fixes require targeted retest. Record
raw incident, owner, severity, disposition and retest evidence, and rerun affected
conformance, interaction and ordinary-play scenarios. Enjoyment cannot change rules.

No known wrong rule result, lost/duplicated mutation, ownership/privacy defect,
unrecoverable saved-data problem or critical system-owned accessibility blocker
may pass a release-scope gate. Missing automation remains disclosed in alpha;
complete Classic and broader sourcebook claims require their respective coverage
gates, independent of version marketing.

## Project constraints and release discipline

Use original code, prose, examples, names, practice designs and artwork. Do not
import another unlicensed implementation or publisher expressive material. Assess
catalogue compilations and expressive entries individually; necessary numerical
mechanics are not categorically excluded. Preserve GPL-3.0-only and notices.
Reference material never enters Git, system packages or Foundry runtimes.

Run `node scripts/check.mjs` and focused behavioral tests for changes. Use installed
core validation where relevant, but verify the actual package in a disposable
task runtime with separate User Data and an available listener-checked port.
Never use `runtime/foundry/play`, live worlds or another task's runtime.

Follow [release policy](releasing.md): reviewed integration, clean identified
candidate commit, tested install archive, upgrade/recovery evidence, exact verified
Foundry build, matching corresponding source, notices/checksums/release notes,
then deliberate publication. Planning does not configure hosting or publish.
Current online API documentation does not expand the existing 14.370 test claim.
Ask Sacha only for an actual policy departure as prescribed there.

## Primary implementation guidance

- [Classic 2014 publisher rules](https://www.sjgames.com/car-wars/games/classic/img/car-wars-classic-rules.pdf) defines the initial profile; local checked page references govern implementation.
- [Foundry v14 TypeDataModel](https://foundryvtt.com/api/v14/classes/foundry.abstract.TypeDataModel.html) and [ActorSheetV2](https://foundryvtt.com/api/v14/classes/foundry.applications.sheets.ActorSheetV2.html) document the retained extension points.
- [Foundry createDocument hook](https://foundryvtt.com/api/v14/functions/hookEvents.createDocument.html), [Users activeGM](https://foundryvtt.com/api/v14/classes/foundry.documents.collections.Users.html), and [TokenDocument](https://foundryvtt.com/api/v14/classes/foundry.documents.TokenDocument.html) support command/scene integration; activeGM is not treated as a transaction primitive.
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [drag alternatives](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html), [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) and [status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) guide system-owned accessibility acceptance.

The [team review record](planning/team-review.md) contains independent scores,
recommendations and revision history for this plan.
