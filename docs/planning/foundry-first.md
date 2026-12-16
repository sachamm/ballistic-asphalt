# Council review · What belongs in Foundry

**Decision for #94.** Build on the table the GM already runs. An owner
should be able to select a Token, open its sheet, see what is due, act and
read the result in Foundry. The system supplies the choices, constraints
and consequences that core cannot infer. Start with a **Combat Tracker and
movement compatibility test** before expanding the recovery service or UI.

This review governs architecture and sequencing in the [delivery plan](system-implementation.md)
and [earlier design](../implementation-plan.md). It changes no installed
behavior, schema, compatibility claim or rules decision. The earlier
[council score](system-council.md) belongs to its recorded revision.

## Findings

Three independent local reviews covered play and time, records and recovery,
and player and GM interfaces. The council checked the plans at `b29c7ca`,
the project baseline `7a07204`, the local heads in the
[verification record](recovery-upgrade-verification.md) and installed
Foundry 14.371. This was a source and evidence review. The project manifest
still identifies 14.370. Retest the supported build before adoption.

| Priority | Finding | Decision |
| --- | --- | --- |
| First | The alpha keeps its own roster and turn in a world setting. Its movement guard rejects started core Combat and recorded movement history. | Prove the native route below. Keep the existing guard and one authoritative encounter format until then. |
| High | Requiring a coordinator, journal and archive for ordinary edits would add a second record of changes already managed by Foundry. The disk experiments address stronger guarantees. | Use native edits by default. Require specific failure evidence for additional recovery state. Keep the disk and takeover experiments out of installs. |
| High | Five proposed workspaces could duplicate the sidebar, tracker, chat and sheets. The scripted practice page is a test fixture. | Integrate the tasks into existing surfaces. Keep a focused GM review for unresolved outcomes and an accessible alternative to map gestures. |
| High | Reusing core alone cannot settle partial cross-document actions. The alpha has persisted an Actor cost without moving the Token. | Retain bounded interruption handling and manual reconciliation. Never treat chat delivery, a batch response or a GM change as proof of completion. |

## Responsibility map

| Foundry owns | Ballistic Asphalt adds only where needed |
| --- | --- |
| Users, roles, ownership, visibility, authentication and active GM selection | Check the actual initiator, writer capability, linked records, eligibility and visibility again after waits. Keep the trusted-player model. Replace redundant numeric role checks in #33 only after GM, assistant and permission-change tests. Never broaden world permissions to make a command work. |
| Actor and Item documents, embedded Items, Token links and deltas, UUIDs and model validation | Keep vehicle and driver schemas, assignments, costs, constraints and derived totals on their existing records. Preserve installed values. No separate character database, inventory or copy of a linked resource. |
| Combat, Combatants, scene association, tracker and round lifecycle when the trial passes | Model the five phases, order choices, obligations, simultaneous declarations and unresolved consequences once. Keep GM settlement fields off owner-editable Combatants. |
| Scene, grid, Token movement, native waypoints, ruler, walls, Regions and history | Convert scale, calculate facing, swept footprint, contact and allowance. Add only the missing preview geometry. Keep existing Drawing data readable. Require parity before converting hazards or enabling Region effects. |
| Roll evaluation, result serialization, chat cards, roll audiences and chat history | Name rule-specific decisions and modifiers, bind results to the action and retain uncertain draws. Route scattered calls through the same native Roll adapter. Never roll again to render or reconnect. |
| Statuses, Active Effects, duration processing and world time where their semantics match | Specify the clock for each effect. Keep phase offsets, overlaps and ordered exceptions where required. Test expiry on other scenes and after reload. Never charge elapsed time twice or advance world time for a bookkeeping edit. |
| ActorSheetV2, ItemSheetV2, Combat Tracker, ApplicationV2 parts, settings and notifications | Combine the action chooser and next obligation on the relevant sheet or tracker. Put design, purchases and service on the affected records. Use GM settings for setup, preflight and exceptional review. Reuse the same controls and state across views. |
| Directories, document links, permitted compendium indexes, Journal pages, Notes and Scenes | Filter legal choices and authorized results before display. Fetch details on demand. Use original help and optional Tours. Validate dynamic practice setup and obtain confirmation before creating records. No second search index, standalone client or automatic pack import. |
| Setup backups and restoration, core document migration and normal import/export | Handle versioned system fields, semantic changes, unresolved work and references. A declared campaign report is a report only. No replacement backup manager or server-side file access. |

Start with the framework's focus and scroll restoration. Add only the draft,
conflict and announcement behavior that fails the two-sheet test in §5.
Use a user preference for guided/compact presentation and a client preference
for device layout. Keep game-wide defaults under GM control. Reuse native
chat for history and show the current decision inline. A missing message
must never be the only way to discover a hold. Do not put restricted data
in outbound content or flags. Visibility controls cannot retract bytes already sent.

## Next experiment

1. **Control.** In a disposable GM/owner fixture, capture two legal moves,
   their allowance and the phase transition in the existing setting-based
   path. Preserve its unsupported-context failures. Use separate copies for
   the native trial. Do not start two resolvers or synchronize two rosters.
   Compare against frozen expectations from approved procedures where
   available. Mark all other observations as characterization only.
   For both paths use the same 2014 source scope and applicable corrections.
   Test the baseline separately from each selected option. Attach the §2
   procedure and dependency IDs, predeclared choices, eligible decision
   owners, ordered draws and expected intermediate states to each case.
   Record disagreements against the independent oracle even when both
   paths agree. Tracker order, default initiative, elapsed time and drag
   distance cannot settle a rules question. The pages 15 and 62 dispute
   and its dependents stay blocked until signed precedence is available.
2. **Trial.** Use a native Combat with scene and Combatants. Try one
   `Combat.round` per rules turn and a typed `Combat.system` for phase and
   shared pending work. Try `turn: null` when nobody is individually active.
   Core start selects turn zero. Check start, forward, previous, end,
   deletion, initiative edits, switching active encounters and scene changes
   through tracker, sheet and macro routes. Stop unsupported transitions
   before they bypass decisions, apply time twice or discard a hold.
   Preserve supported lifecycle hooks and use public extension points.
   Match the active Combat, scene and Token identities before every action.
   Switch between encounters with overlapping Token IDs and verify that
   the inactive one receives no action, rules effect or movement cost.
3. **Movement.** Core considers a positive round started even with a null
   turn. It can record Token history immediately. Exercise two moves by
   one participant, then another participant, with native movement and
   history intact. Compare saved coordinates, heading, costs, history and
   remaining allowance on both clients after each step and reload. Test a
   linked pair sharing an Actor and an unlinked Token with its own delta.
   Test drag, keyboard selection, wall truncation, pending waypoints, undo,
   a cancelled update and a lost reply. Never clear native history to pass.
   With both participants carrying history, advance from a null turn to a
   null turn across rounds, then repeat with ordinary turn changes. Record
   skipped turns, Region events, effect refreshes and both histories after
   GM processing and reload. Core can clear everyone's history on a turn
   start. Reject any reset that drops an obligation, restores allowance
   early or duplicates a charge.
   Run only the supported straight fixture first. Keep disputed or unsupported
   geometry out of the automated path.
4. **Settlement.** Compare the decision owner, legal choices and ordered
   outcomes through a phase and round boundary. Repeat the
   [§5 interrupted mutual batch](system-implementation.md#5-play-the-first-encounter-without-the-canvas)
   with the same signed decisions. Reject premature advance, retain both
   earned declarations if one participant becomes ineligible during
   settlement and interrupt after the first saved effect. Compare the
   uninterrupted and reconciled runs, including the next obligation. Check
   reconnect and access loss. Compare exact counts
   and order of charges, draws, expiries and time changes, including zero. An
   idle participant elsewhere stays unaffected unless its clock requires it.
   Check a keyboard-only participant can identify and perform the same
   authorized action without a canvas gesture.
5. **Choose.** Adopt only after parity, failure tests, source admission and
   a tested idle conversion and restore. A preexisting active encounter
   finishes under its original semantics or stays paused. On success retire
   the overlapping setting fields for converted encounters. If native
   lifecycle semantics fail, document the precise mismatch and keep the
   smallest necessary extension. Keep the tested alpha boundary until a
   safe route exists. Never fall back mid-action.

## How much recovery is justified

- **Ordinary edit.** Use Foundry validation, ownership, changed-field
  document updates and normal refresh. Verify the saved value when the
  result matters. Handle conflicts on the sheet. A note edit needs no
  gameplay queue, journal, GM round trip or permanent replay ID.
- **Rule-bearing change.** Use one supported handler across sheets, chat
  and macros. Apply one document update when possible. Reserve obligations
  before an irreversible draw or effect where duplicate execution matters.
  Bind the original initiator and immutable request before the first wait.
  A caller cannot supply its own authority. Do not equate a silent or
  missing reply with a safe retry.
  An equivalent action from another tab with a fresh ID must still respect
  the original obligation. Test lost replies before and after a draw,
  compaction, restart and late delivery. If the result is no longer kept,
  reject stale intent and require inspection. Never reopen an entitlement
  just because its receipt expired. Do not enable a path that cannot tell
  a new entitlement from a stale one.
- **Shared or uncertain outcome.** Keep #98's local movement and phase
  holds until an alternative passes. Verify all intended writes, including
  omissions and rewritten values. Pause affected play, show what is known
  and what needs inspection, preserve the original draw and require a GM
  decision. Acknowledgment alone repairs nothing. Keep corrections separate.
  No automatic takeover. If exclusion or history cannot be proved, stay
  paused. Test the existing failure matrix before widening coverage.
- **More infrastructure.** Only propose a journal or resumable coordinator
  for a named operation with a reproducible unmet need, comparison against
  native updates and the bounded hold, and a removal or migration plan.
  The stronger replay and continuity tests in §§4 and 7 apply before
  promising those capabilities. Ordinary Foundry use requires no external
  witness. The existing test converter accepts lab archives only.

For upgrades, use model migration for compatible record shapes. Verify
persisted values separately. Use the read-only inventory for diagnosis,
then a verified Foundry backup and restore on a disposable copy. Require
explicit, restartable system conversion only for real stored differences
that core cannot handle. Keep the U1–U6 checks, pending work, unknown data,
pack and import decisions, historical baselines and version-last rule.

## Evidence and review rule

- [Native movement limits](../native-movement-verification.md) and
  [inert Regions](../inert-regions-verification.md) explain why the trial
  cannot begin by deleting the check in
  [native-token-movement.mjs](../../module/services/native-token-movement.mjs).
- The [14.370 write audit](../recovery-write-barriers.md) observed three
  writes surviving one cancelled operation and a stale overwrite. The
  installed 14.371 client still filters empty operations. Retest the exact
  batch before relying on it. [Recovery verification](recovery-upgrade-verification.md)
  separates the local holds, preflight and offline archive experiments.
- In the installed 14.371 sources compare `common/documents/combat.mjs`,
  `combatant.mjs`, `client/documents/combat.mjs` and `token.mjs`, especially
  `started`, `startCombat`, `_clearMovementHistoryOnStartTurn` and
  `_shouldRecordMovementHistory`. Inspect
  `client/data/client-backend.mjs` for batch preparation and
  `client/applications/api/handlebars-application.mjs` for view state.
  These are inspection references. Use public extension points in the system.

For each proposed custom feature, name the native feature tried, the
specific test it fails, the smallest extra behavior, the single owner of
each saved field and when the extra code can be removed. If core passes
the same acceptance cases, use core. Preserve independent source review,
accessibility and human play gates. Neither this review nor a technical
prototype certifies the rules.
