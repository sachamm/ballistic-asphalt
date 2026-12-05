# Prepared contract: linked deployment mechanisms

December 5, 2026. Bounded continuation of equipment issue #11. This contract
precedes implementation and expected behavioral tests. It is not runtime evidence
or a complete Classic link-conformance claim.

## Source and scope

Use the selected original Classic PDF SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`, kept only in
the central external library. Original rendered pp33, 57 and 58 are the sources.
Physical-printing equivalence is not certified. Publisher wording/artwork stays
external; this document states expectations in original language.

- Page 57 permits a regular $50, zero-weight, zero-space link to activate two or
  more equipment pieces with one firing action. Equipment need not be weapons.
- Page 33 retains separate individual weapon controls and permits nested links
  under an identical-weapon condition. Its aimed/unaimed distinctions and location
  restrictions concern weapons; they do not turn a mechanism into an aimed attack.
  Nested nonweapon graphs below are explicit application policy under p57's
  general equipment permission, not a fully sourced wiring model.
- Page 58 makes raising/lowering a concealed turret a firing action lasting one
  turn; retractable wheelguard mechanisms take one second and one firing action.
  The existing application schedules both at the initiation phase stamp plus five;
  that precise endpoint convention is retained, not uniquely established by p58.
  Retracted guards do not impose their normal handling penalty.
- Page 58's $500 smart-link extension concerns weapon targeting across locations.
  It does not supply a blanket nonweapon targeting requirement.

The first workflow supports ordinary links whose terminal members are installed
retractable wheelguard actuators and/or installed concealed turrets. It offers
explicit Raise all / Lower all operations. Fixed turrets and passive equipment
have no deployment action. Existing weapon-only links keep their behavior.
Mixed weapon/mechanism graphs, smart links containing mechanisms, per-member
opposite directions, searchlights and other equipment remain unsupported here;
these are application limits, not source prohibitions. Do not claim full links
support or promote an inventory procedure/profile based on this subset.

## Graph and admission expectations

1. Resolve member IDs against the acting vehicle's installed Items. Each ordinary
   link node needs at least two distinct immediate member IDs. Reject missing
   members, cargo, cycles, unsupported leaves and inappropriate smart-link nodes.
   Preserve nested member order and activate a repeated terminal member once.
   Graph cardinality, cycle rejection, nonweapon nesting and duplicate suppression
   are application integrity policies. For mechanism graphs, every selected link
   and mechanism represents one piece (quantity omitted or exactly 1); reject
   grouped quantities rather than assigning one timer to several mechanisms.
   Reject distinct selected actuators that share an assigned guard. These policies
   do not establish an independently sourced wiring model.
2. Configuration remains between encounters. Persist member IDs through Item
   updates and preserve existing weapon-only aimed-member selection. A deployment
   graph needs no aimed weapon or target. Do not require a canvas target to save
   or activate these mechanisms.
3. At execution, every link and terminal mechanism must still be installed and
   usable. Existing guard-pair configuration/family/location validation applies;
   both assigned guards must be intact. Every mechanism must be idle and need the
   requested boolean position. Reject the whole request during preflight if any
   member fails, before derived handling updates or new pending operations.
   For a guard pair, "already positioned" means both guards already match the
   requested position, preserving individual-operation admission. A pair with
   mixed positions can move; keep both saved flags until completion and display
   the state as mixed. This differs from a graph containing an entirely positioned
   mechanism, which rejects under the whole-request preflight policy.
4. Use existing authenticated requester ownership, supported-record, encounter,
   participant, phase and eligible driver/gunner requirements. Passengers, on-foot,
   incapacitated, boarding/personal-operation-busy or already-acted crew reject.
   Do not introduce the boarding rule that all actions wait until completion:
   these operations remain pending per mechanism, with the existing crew firing
   allowance applying independently each turn.
5. Capture the canonical active-GM, requester, vehicle and selected crew references
   and requester role/GM state. Recheck their identities, current ownership and
   crew eligibility; the active encounter id/turn/phase/participant membership and
   supported rules; and the complete selected graph before effects. Pin used
   graph inputs: link membership/kind/installation/durability/quantity, mechanism
   kind/installation/durability/quantity/position/pending state, guard assignment
   and assigned-guard configuration/corner/installation/durability plus each
   guard's individual `guardRaised` position (not just an all-raised summary), and vehicle
   body/reversed/wheel configuration. Recheck canonical selected Item identities.
   Rebuild the plan after asynchronous handling refresh and reject if those used
   inputs changed. Initially invalid requests cause no handling/pending/action
   writes; a refusal caused during refresh can retain its legitimate derived
   handling update. Unused fields, reverted changes (ABA), changes during writes,
   other clients and server serialization are outside these checkpoints. They
   provide neither a transaction nor CAS, fencing or global quiescence.

## Execution and existing completion

Schedule each distinct mechanism at the same current phase stamp plus five,
using its existing guard/turret pending-operation field and the requested boolean
position. Keep the saved current position while waiting. Submit all scheduled
Item changes together through the acting Actor's embedded-document update API,
then record the selected crew member's firing action once. Do not call the
existing single-mechanism execution functions in a loop: their individual
crew-action writes would prevent later members from starting.

Existing phase processing completes each mechanism using its own saved operation.
One unavailable mechanism must not cancel another valid member. Preserve existing
missing-member/reset behavior, handling refresh and independent manual controls.
The group starts together; it is not a new shared timer or a global busy flag.

The embedded Item batch and crew Actor update are separate persistence calls.
They are not an atomic transaction. Propagate failures and retain actual persisted
pending operations for review; do not report rollback, success or automatic retry
when one call fails. Durable failure settlement and production recovery remain P2
work. Confirm local pending fields and the crew stamp after their respective
document updates before reporting success; a resolved no-op/mismatched update is
an error, not a durable-storage guarantee. Focused tests expose actual intermediate
state for throwing and resolved-but-unsaved calls.

## Accessible controls

Configuration lists supported installed mechanisms and links with unique native
labels and literal member IDs. Existing member choices, individual operations,
ownership-disabled fieldsets and escaping remain. The active link view explains
that all listed mechanisms start together, spend one selected crew firing action,
take five phases, retain position while waiting and can complete independently.
Show the selected member names/positions before activation. Raise all / Lower all
names identify the link; no weapon target, aim selector or hit-roll language is
shown for this branch. Unconfigured or unsupported graphs explain the limitation
without enabling a misleading fire action.

Use a stable sheet-and-link-specific help ID, associated with both deployment
buttons by `aria-describedby`; include timing, action cost and member-state help
before the controls, without live announcements. Member checkbox labels and link
action labels must remain distinct for duplicate/blank/markup-looking names.
Extend the reviewed harness checkbox's visible native frame/check/focus CSS to
link-member inputs rather than retaining the hard-to-see Core unchecked glyph.
Keep native checked/disabled/Space semantics and no font-graphic dependency;
verify appearance, forced colors and enlarged-text sizing for these inputs.

Keep native buttons, focus order and replacement/notes retention. Preserve both
themes, narrow/enlarged text, spacing, visible disabled states, label association
and ownership restrictions. UI availability is guidance; service preflight remains
authoritative. No automatic click, saved direction default or hidden crew choice.

## Prepared verification cases

Before implementation, independent source/engineering and semantic review must
approve this contract and resolve its bounded source/application distinctions.
Expected tests must be written from these cases, before deriving expectations
from replacement code:

- Two guard pairs; a guard pair plus a concealed turret; nested ordinary links
  with a repeated leaf. A two-concealed-turret case is synthetic graph/scheduling
  coverage only: current construction permits one installed turret, and this
  slice does not relax it. One action, distinct updates,
  stable order and common five-phase deadline; current positions unchanged early.
- Raise and lower, including a late-turn start crossing a turn boundary. Four
  phase advances leave positions unchanged; the fifth completes available members.
- Individual operation remains available without using its link. A later turn can
  use the crew firing allowance while another mechanism remains pending, subject
  to existing action admission; repeating a moving member still rejects.
- Missing, cargo, disabled, already-moving, already-positioned, malformed/cyclic
  or unsupported members; bad pair, shared guard, grouped quantity, destroyed
  guard, fixed turret, mixed weapon graphs and smart mechanism links. Include
  partly already-positioned graphs. A failure in a later member saves no new
  pending operation or crew firing stamp during ordinary preflight.
- A mixed-position guard pair remains eligible if at least one guard needs the
  requested position; neither flag changes before its five-phase deadline.
- Stale phase, inactive/nonparticipant/destroyed vehicle, nonowner, passenger,
  unavailable crew and unsupported rules; eligibility/input changes during refresh.
- Batch failure and crew-update failure preserve actual saved intermediate state
  and reject without fabricated rollback or successful settlement.
- Existing weapon-link aiming, ammunition, dropped effects, nested/smart links,
  trike constraints, ownership and single-mechanism regressions continue to pass.

Run the full rules/service suite, required source/core/prose checks and an exact
identified-archive native GM/owner workflow in a clean isolated test world. Record
real starts, phase completion, failure/disabled cases, saved state after reload,
keyboard routing, reflow, retention and cleanup. The existing lab's historical
orphan operations must not be phase-advanced. Keep evidence and source processing
external; do not infer human/AT acceptance, global AAA or durable recovery.
