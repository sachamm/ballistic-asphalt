# Relevant grenade action inputs

This UI increment checks the existing inputs consumed by Throw/place and Set
timer before submitting named record edits or creating a gameplay request.
Throw/place requires explicit finite nonnegative X/Y coordinates and the existing
modifier range, preserving fractional values and deliberate blank modifier zero.
Set timer requires a whole number from one through five seconds. These bounds
preserve existing application admission; they do not establish new sourced rules.

Throw uses that individual grenade's saved timer/fuse, not an unsaved timer input.
An unused invalid delay must not block Throw. Set timer ignores target coordinates
and modifier. Merely editing the timer control does not change a grenade; the
setting action records it between encounters or schedules the existing operation
during an encounter. Setup/purchase admission stays separate and unchanged.

Per-action field groups keep unrelated errors and incomplete-entry latches
independent. Native incomplete entries cannot become intentional zero after
replacement. Real editing clears only the edited field. Persistent associated
messages and invalid markers survive rendering, with complete initial markup.
Validation reveals a closed timer-setup disclosure and focuses/reveals the current
field after request feedback updates. It adds no whole-form validity trap.

Before asynchronous base rendering, the sheet projects cached unnamed controls
and disclosures, then captures genuine input/toggle events. Early actions cannot
read fresh markup defaults in place of the current draft. Projection runs again
afterward. Initial replacement values are retained per control: if permissions,
rules or disabled state change during the wait, the late pass restores that
rendered value while keeping the unavailable local draft out of the display.
Cached SELECT values must still exist in the replacement options.
Text ranges restore before that wait when already focused, or after late focus
recovery. A newer connected focus or genuine input discards the older range;
selection-only changes in that same replacement control also win.

Only a successfully presented current local field error can avoid a duplicate
notification. Closed, disconnected, disabled, missing or no-longer-current controls
and unrelated save/create failures retain notification fallback. Older requests
cannot overwrite or refocus a newer request's error. Standalone preview retains
its immediate source-error focus behavior.

Grenade row/action names include the individual saved fuse/timer and distinguish
matching names with visible ordinals. Labels are escaped text; IDs remain stable
for focus when rows change. No installed item, timer, charge, throw range, obstacle,
landing roll, fuse, phase, ownership or resource rule changes here. Driver source
counter defaults, service concurrency/recovery and source contracts remain open.
