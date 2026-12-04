# Vehicle source chooser: recorded verification

The [local selection contract](scene-source-selection.md) replaces silent vehicle
source fallback in the listed map actions. It adds no game rule, private projection
or command-recovery guarantee. Driver and scheduled automatic-fire defaults remain
outside this UI increment.

## Identified archive and automated checks

Source `6c79bf68eb66c5ec64a82f45e5c55e2c4e3c1a21` has a byte-verified 98-file
internal install on Foundry 14.370, Node 24.22.3 and Chromium 159.0.8154.6 in
the reserved task runtime. Both dummy clients use a 1280 × 900 viewport.

- System ZIP SHA-256: `ac18f4214984006dec414c9889fef8d5c58affa91a41e721a26d885b965057a2`.
- Corresponding-source ZIP SHA-256: `76124cb1f147889d5eb22bd581c5e1d0551ef2087b92d7713f32f0292e6189cc`.

Forty-three new checks bring the full suite to 1,175 tests: 21 source-helper cases
and 22 sheet lifecycle/admission cases. Coverage includes explicit/automatic/
ambiguous selection, bound synthetic identity, unavailable same-UUID restoration,
canonical collection membership, saved geometry/order, visibility/name boundaries,
held saves/rendering, actual held preview preparation, hook cleanup and local
choice isolation. Typed source errors retain field status, focus and request
history while avoiding duplicate notifications; unrelated save/create failures
still notify, including coincident codes and an older field error.

Independent engineering and accessibility review corrected stale availability
errors and incomplete initial error markup. One shared presentation now supplies
the complete text and invalid state before core scroll restoration. Review also
approved the scoped notification correction after native visual inspection found
duplicate source-error toasts covering the selector. Required source checks pass
for six JSON files and 194 modules; installed-core and external prose checks pass.

## Native observations

`source-selection-live-after-6c79bf6-results.json` is the final successful record.
It compares all installed files to the identified archive and disables HTTP cache
for the initial reloads, rejecting a controlling service worker, then restores
normal cache behavior. These cases use disposable `ba-p0-lab` Actors and a scene
with two linked source counters representing one vehicle.

| Case | Observation |
| --- | --- |
| Ambiguity and pending named draft | With neither source controlled, a movement attempt rejects locally before saving an established note draft or creating a request. Its source field receives focus; the note remains local. |
| Native keyboard choice | Programmatic focus followed by native End/Tab selects the second counter. Its UUID and saved center are shown; no opponent target or canvas control changes. This is keyboard activation evidence, not complete Tab-order or AT coverage. |
| Six local windows | Ambiguous movement, keyboard source choice, superseded preview, hidden/deleted explicit sources and source choice during held native rendering each record zero measured GM/owner Actor/Item/Token/Setting/Drawing updates, Drawing creations, dice or new fixture requests. Complete fixture Actor/embedded Item, Token, Drawing and encounter JSON is unchanged. |
| Exact preview/move/fire | Preview describes the second counter's destination. The actual move sends its UUID, changes that counter from Y 500 to 400 pixels, leaves the first at Y 500 and spends one inch. Actual firing also sends the second UUID. A disclosed +30 modifier accelerates the firing control; actual unforced dice and its queued damage report remain in the raw record. |
| Superseded preparation | Actual preview source resolution is held. Choosing another counter invalidates it. A wrapper awaits the exact original sheet preview handler and records `originalHandlerCompleted=true` before checking that no late graphic or ready feedback exists and no game state changed. |
| Availability restoration | Hiding an explicit choice prevents fallback to the other sole counter. Unhiding restores the same UUID and clears the field's availability error while retaining the last rejected request history. Deletion likewise rejects; recreating the same UUID restores that choice. |
| Changed source during save | A held real named save completes, then a different eligible choice prevents request creation. One owner Actor update saves the note. The distinct changed-source error and invalid marker remain. This is a saved edit followed by rejected gameplay, not rollback or a zero-write window. |
| Changed scene during save | Switching the active scene while a named save is held allows that edit to save but creates no gameplay request. Returning to the fixture scene restores the same source and clears its availability error. |
| Held native base rendering | A choice entered in the replacement control before base rendering settles survives with the exact UUID and selector focus. The accompanying local window has no game-state change. |
| Bound and read-only sheets | An actual unlinked Token sheet selects only its bound synthetic counter and disables switching. Losing owner permission disables the world sheet's selector, removes owner labels/coordinates and retains a readable reason. Successful close/reopen forgets local choice and returns the two-copy world sheet to ambiguity. |
| Duplicate notifications | Error-notification wrappers in both clients record no calls during the final cases. No notifications are manually dismissed. Source status, invalid markers, focus and last-request history still express the rejections. |

The four light/dark, 14/28 px forced-text cases use 320 px content width and added
spacing. After applying styles, the probe explicitly reveals the focused selector
before taking its baseline. Each case then performs three partial and three full
renders, preserving exact status text, value, invalid state, selector focus and
scroll, with the focused field inside the sheet viewport and no measured body
overflow. The associated paragraph can require vertical scrolling. These are
24 replacement-render observations, not actual browser zoom or automatic focus
revelation after arbitrary resizing. Normal and populated-error screenshots were
inspected; neither shows the prior duplicate source-error overlay.

The final run records no page errors. Both clients restore original Actor JSON,
encounter, viewed/active scene, pause, targets and controlled-token IDs. Probe
Actor/scene/global/style absence is asserted. Awaited cleanup also closes its
sheets, deletes its messages and restores/removes UUID, submit, base-render,
notification and dice wrappers/hooks; these latter identities are not separately
asserted after cleanup. Raw artifacts and fixtures remain outside Git and actual
campaign data.

The final raw record SHA-256 is
`356a17b12095ed44ae24a7fd96020ebdaa86736ae064b20cc97c0ef4672e1343`.

## Normal matrix and retained probes

`sheet-matrix-6c79bf6-results.json`, `matrix-verification-6c79bf6.json` and
`matrix-cleanup-6c79bf6.json` record 72 unique subtype/role/theme/text cells,
240 partial plus 240 full renders, no failures/page errors/close writes and both
original client baselines restored. Their existing checks cover drafts, text
selection, disclosures, action values, focus, scrolling, read-only controls and
layout. Matrix raw SHA-256 is
`c27f19b7965413f70bf9e2b8d088590b80f3447575a785ebe03ece0ee9a5d7dd`.

Earlier `4cf6b71` probes remain separate. `before-fire-selector-fix.json` used a
nonexistent attack button instead of the actual Fire control. The
`before-held-selection-index-fix.json` probe pressed End after movement changed
saved map order and therefore chose the first counter, rather than its intended
UUID. Both incomplete runs restore the original clients. The
`before-extra-native-cases.json` and `before-toast-correction.json` records retain
earlier successful bounded observations; they do not establish the final zero-
notification behavior. The viewport/focus diagnostic separates a smaller initial
owner viewport from the final explicitly measured 1280 × 900 clients. The final
`6c79bf6-before-layout-visibility-check.json` retains the successful earlier run
without the added visible-field assertion; it is not the final layout gate.
`source-selection-live-6c79bf6-before-preview-completion-barrier.json` retains
the earlier UUID-resolution/frame wait. Independent reviewers required awaiting
the complete original preview action; only the final record supplies that
explicit native completion observation.
No gameplay formula was changed to fix these probe assumptions.

Complete keyboard/AT/human rounds, browser/zoom/localization matrices, driver and
carrier defaults, scheduled automatic fire, API-default ambiguity and full P3
acceptance remain open. Native evidence does not repeat every helper case or
establish WCAG AAA, ordinary-play success, source conformance or durable recovery.
