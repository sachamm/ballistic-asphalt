# Explicit personal injury input

The selected Classic pages distinguish vehicle falls (page 16), Climbing (40)
and personal fall/collision protection (46). This bounded reread supplies no
personal height-to-damage formula. Keep the typed `movement.falling-damage`
source obligation open; do not apply the vehicle table to people or promote an
inventory/profile contract. Broader edition/source research remains separate.

The existing GM personal injury command already takes an adjudicated amount and
applies the selected protection path. Clarify this workflow without changing
protection, rounding, permissions or health rules. Label the amount as incoming
damage before protection. Persistent help associated with amount and kind must
explain that the GM decides a personal fall's incoming damage and Fall / collision
selects protection handling, with no automatic height calculation. Quick Start
must describe the same explicit manual flow. Retain the ordinary/impact/fire kind
values (`ordinary`, `impact`, `environmentalFire`, `vehicleFire`, `flamethrower`)
and existing Bypass protective equipment behavior.

**Later change (issue #15).** A separate control, **Fall from a height**, now rolls
a fall's damage from its height ("Falling damage to people" in
[rules-sources.md](rules-sources.md)). The amount and kind described here are
unchanged, for an amount the GM has already decided.

## Action-specific input admission

Add `injurePerson` to the existing action-number registry with one required key,
`injuryAmount`, independent of kind/aim/target. Blank, native badInput, retained
incomplete intent and native range/step invalidity must refuse before any record
submit or Chat request. Keep nonnegative integer HTML constraints; explicit zero
is valid and distinct from a cleared entry. No new numeric rule maximum or
personal damage formula is introduced. Existing service validation remains intact.

The action handler must not coerce the numeric field before admission. After
current controls validate, `_command` captures the amount from that validated
field before its first await, as already done for driver movement controls.
Discard an incoming UI payload's claimed amount in favor of the validated control;
edits during awaited save remain newer drafts for a later action. Other payload
fields, source/target logic, form drafts and existing command processing remain.

Use a dedicated local `injury-input` error identity with persistent associated
error text, `aria-invalid` and current-field focus. Connect amount to both help
and error, kind to help, and action button to the help. Missing/disabled relevant
controls refuse before saving; retain notification fallback when an associated
field/error is unavailable. Replacing a number input after an incomplete edit must
retain the existing session-local incomplete latch. Editing repairs only that
field. An invalid injury draft must not block unrelated actions or closing the
record's named fields. Preserve newer-action/focus guards and notification
behavior for genuine save/request failures, even when their error codes resemble
local input errors. The UI is no server-side authorization boundary.

## Prepared verification

Freeze action scope, blank/incomplete/range/step/zero/positive values, missing or
disabled controls, replacement, associated error/focus, held rendering/save,
unrelated actions and close expectations before source. Focused sheet tests must
observe zero submits/requests on invalid injury and unchanged literal values for
valid input. Source/core/prose checks and a clean identified installed-archive
probe remain required. Native keyboard checks distinguish actual badInput from
programmatic string assignment and inspect associated help/errors after rerender.
Healthy zero and positive commands need separate payload/protection observations;
temporary Actor/message changes and cleanup must be recorded accurately. No human
or AT round is inferred from browser automation.

## Readable current injury kind

The first passing narrow/enlarged archive replay exposed a separate visual limit:
the native chooser truncates its selected text. Add a wrapping, nonfocusable,
non-live paragraph, `Selected injury kind: …`, below it. Keep the native label,
five values and complete option labels unchanged. Do not add a second live region
or duplicate the selected value in `aria-describedby`.

Seed both selected option and readout together in replacement HTML from the
current permitted action draft, so the complete note height exists before scroll
restoration. With no prior choice, retain the existing Ordinary injury default.
Unknown/empty retained choices need a neutral choose prompt and blank placeholder,
with no automatic ordinary fallback. Read-only/unsupported replacement uses its
authoritative rendered default instead of the quarantined action draft.
Keep that true default separate from cached seed markup: loss of ownership,
supported rules or editability during held base rendering must restore the
authoritative choice/readout, while retaining the quarantined draft for later.

After each early/final action-control projection and genuine kind input/change,
refresh the readout from the actual current selected option using text content.
A current option must never be inferred from a stale payload or old context.
Missing/unknown selection shows a neutral prompt without changing the select.
Kind edits leave injury errors/incomplete latches untouched. Freeze all five
labels, initial/current cache, notes-scroll retention, held-render changes,
read-only/unsupported and unknown-choice cases before implementing this refinement;
then repeat exact-archive layout, error visibility and contrast checks.
