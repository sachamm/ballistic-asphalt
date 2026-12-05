# Explain seat harness choices before entry or exit

This bounded part of equipment tracking issue #11 improves existing Driver-sheet
help. It changes no duration, protection, admission, ownership, pending operation,
targeting, command payload or saved harness state. The broader issue, full boarding
source conformance and human/AT acceptance remain open.

## Source and existing application behavior

The hash-identified Classic 2014 PDF is
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`.
Original p45 describes stationary pedestrian/vehicle entry and separate door work;
it explicitly equates a turn with one second. Original p59 distinguishes an
impact seat's engaged-harness entry/exit durations and collision/roll protection
from faster unharnessed movement. Fresh original p45/p59 renders remain in the
central external library's `research/complete-plan/vehicle-equipment-audit`.

The existing `boardingDuration` helper uses five phases for ordinary entry/exit,
twenty-five for entering a harnessed impact seat and fifteen for leaving one.
The service applies the entry checkbox only if an intact installed seat is
assigned to the person; exit reads the assigned seat's saved harness state,
regardless of the checkbox. Doors are separate five-phase actions. Existing
application policy reserves the character's firing action, blocks other character
actions while pending, retains current position when starting the wait and can
cancel an invalidated operation. Completion uses sequential document writes, not
an atomic transaction or rollback guarantee. No new rule or source-policy choice follows.

## Prepared presentation obligations

1. Seed static, wrapping help before the existing door/seat controls. Explain
   ordinary one-second/five-phase entry or exit, five-second/twenty-five-phase
   harnessed entry and three-second/fifteen-phase harnessed exit. State that the
   special durations require a usable assigned impact seat.
2. Explain the tradeoff: an engaged harness halves this occupant's collision/roll
   injury share; without it the seat supplies no such reduction. Do not imply
   whole-vehicle reduction, protection from weapon fire or create
   an exception to current seat condition/assignment requirements. Protection
   for a character entering from outside starts only after successful harnessed
   entry; checking the box alone grants none. Existing pre-seated saved-harness
   protection is unchanged, and protection remains condition-dependent.
3. State that the checkbox selects harness use on entry only; leaving uses the
   seat's saved harness state. Static conditional explanations must not claim a
   specific targeted vehicle actually has an eligible seat. No new target lookup,
   private data projection, listener or changing/live duration readout is added.
4. Explain door work separately: one second/five phases to open or close, separate
   from entering/leaving. Preserve the existing stopped/owned/reserved-position
   constraints and distinguish an adjacent standing pedestrian's entry from exit.
   State that starting the action retains current position while the character
   waits and that an invalidated action can cancel. Do not promise completion,
   atomic effects or rollback after a later write failure.
5. Give seat help and door help stable sheet-specific IDs. Associate the harness
   checkbox and entry/exit buttons with seat help; associate open/close buttons
   with door help. Help is nonfocusable and non-live. Retain visible control names,
   exact target/side/harness payloads, existing exit-coordinate descriptions,
   checkbox defaults/drafts and native disabled-fieldset behavior.
6. Keep all help in ordinary reading order before activation, with no secondary
   timer, new input, submit/validation policy, required-field or disabled-state
   change. Between-encounter views retain their existing absence of this panel.
7. Check actual 1280/320px viewports, both app themes, 14/28px text, default and
   expanded spacing. Record measured font/spacing, word reflow, control target
   dimensions and full focus-ring/hit visibility. Distinguish programmatic setup
   from native Tab/Space navigation and disclose Core notice workarounds.
8. Check partial/full initial help seeds and checkbox/notes retention. Verify
   checked/unchecked entry and exit request routing with canceled captures,
   keeping that evidence distinct from real timed game completion. Read-only and
   unsupported records retain zero newly enabled actions. Preserve original-world
   state, join any started work and restore hooks/descriptors/temporary fixtures.

Independent source/semantic review must approve this policy before implementation.
Use existing boarding/equipment/gameplay regressions, required source/core/prose
checks and actual identified-archive native review. No new wording-mirror unit
suite is needed for static help. Report measured contrast and source/AT limits;
do not infer full AAA or whole-Foundry narrow-screen conformance.

## Prepared correction: harness state visibility

The first passing `07eaa13` archive preserves the help, native control behavior,
32-cell layout and notes/routing checks. Independent review of its actual dark
unchecked screenshot found the Core checkbox square difficult to distinguish
from the surrounding surface. The earlier contrast analysis explicitly excluded
that glyph and cannot establish its visibility. Retain that passing evidence and
the preceding unfocused-Tab harness diagnostic separately; neither establishes a
passed checkbox boundary/state contrast gate.

Before integrating this slice, add original CSS scoped only to the existing
`boardingHarness` input. Keep its checkbox type, label, checked/disabled properties,
keyboard/click behavior, descriptions and existing focus styles. No listener,
replacement control, ARIA role or saved/default value changes. Suppress both Core
FontAwesome pseudo graphics and their transitions; do not copy font assets.

Use an opaque two-pixel frame and a CSS check shape, visible by shape as well as
color. The frame and check use the existing tested theme palette. Size the box
for enlarged text without shrinking its associated label target below 44px.
Disabled presentation remains explicit, readable and natively disabled. Preserve
the normal dual focus ring; forced colors may use system colors and their visible
outline instead of a shadow. Do not set `forced-color-adjust:none`.

Before source, independently approve this bounded correction. On its fresh
identified archive, repeat the full reflow/keyboard/retention/routing checks and
measure checked/unchecked, enabled/disabled, hover/focus and forced-colors styles.
Appearance-only state fixtures must be labeled synthetic DOM states, separate
from actual owner/observer controls and native Space request captures. Assert
opaque boundary/check colors, contrast against their adjacent surfaces, check
geometry and normal/forced focus visibility; computed graphics are not raster
pixel, screen-reader or global AAA certification. Retain actual screenshots.
