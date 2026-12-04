# Explicit vehicle source counter selection

Vehicle sheets offer a local native selector for preview, move, attack (including
drops), collision and continuing a crash or special maneuver. Choice changes no
Actor, Item, Token, encounter, opponent target or canvas control state. Linked
copies continue to share their Actor's resources; choosing a copy creates no new
independent vehicle. Driver and scheduled automatic-fire selection remain outside
this increment.

Eligible counters are owned, visible, nonpreview Tokens in the currently viewed
ready scene whose Actor UUID matches the sheet. Labels follow the existing scene
target name-visibility policy and show saved center/heading, calculated from
`toObject(true)` rather than animated geometry. Read-only or unsupported sheets
disable the selector and show a reason without reading owner labels/coordinates.

A bound synthetic sheet stays tied to its Token even when unavailable. Otherwise
a local explicit choice takes precedence. Without an explicit choice, exactly one
controlled eligible counter is used, or the sole eligible counter when none is
controlled. Ambiguity requires a choice; there is no first-counter fallback.
Clearing explicitly leaves no choice. An unavailable explicit UUID is retained
behind a generic sentinel and never replaced by another sole candidate; the same
UUID may become usable again when eligibility returns. Closing successfully
clears local selection; a failed close preserves it.
An availability error clears when the same choice is usable again. A distinct
source-changed-during-save message remains until a new choice or action; the last
request's rejection history remains separate.
Typed source-selection failures use the associated status, focus and last-request
feedback without adding a duplicate notification over the selector.

Map actions validate and capture the selected UUID before saving named record
drafts, then recheck the same current eligible selection afterward. A changed,
removed, hidden, unowned or different-scene source prevents request creation.
The saved record update may already have completed; no rollback is implied.
Other actions keep their existing admission and are not blocked by source choice.
Preview preparation also retains this identity and is invalidated on relevant
selection, scene, control, visibility and document changes. The chooser does not
replace the service's ownership, scene, geometry, movement or firing checks.

Persistent associated status and a stable focus key support keyboard use and
replacement rendering. Initial markup includes the complete retained error/status
and invalid state before core scroll restoration. Actual native keyboard, narrow layout and lifecycle
observations must be recorded separately. Source review or automated DOM checks
do not establish AT behavior, human task success or complete P3 acceptance.
