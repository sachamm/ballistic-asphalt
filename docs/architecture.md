# Architecture

Target Foundry VTT v14 with native ES modules and no compilation or external
runtime dependencies. The first rules profile is Classic (2014).

- system.json declares package identity, assets and document types.
- ballistic-asphalt.mjs registers lifecycle hooks, models, sheets and the practice menu.
- module/data-models contains persisted vehicle, driver, weapon and component schemas.
- module/rules contains deterministic functions with no Foundry globals.
- module/services/gameplay.mjs coordinates authenticated commands, dice, document
  updates, scene geometry, phase-end damage and encounter state.
- module/sheets, templates, styles and lang contain presentation.
- module/data/equipment.mjs contains neutral presets with original names and bare mechanics.
- assets contains original geometric SVG artwork.
- scripts contains source checks, installed-core validation, staging and ZIP packaging.

Vehicle Actors own installed weapon/component Items. Driver Actors remain
independent and are assigned by ID. Crew statistics have one authoritative copy.
The designer counts the selected power unit; its generated component is excluded
from duplicate construction totals. Saved schemas are additive from 0.0.1;
check-foundry.mjs verifies that scaffold state survives normalization.

The additive [rules admission contract](rules-profiles.md) labels retained records
as `legacy-alpha`, unverified. New encounters freeze its supported context and
options; unsupported metadata/command versions stop mutation and retain the source
record for export/review. No certified Classic profile or general migration is
claimed by that preservation step.

Shared actions are submitted as chat commands. The active GM serializes them and
checks the authenticated hook initiator's permissions. A claimed message author
is not trusted for authorization. Same-origin GM tabs in the same browser share
an exclusive command gate using [Web Locks](https://www.w3.org/TR/web-locks/) and
a bounded local ledger containing only attempted message IDs. The claim precedes
mutations, so late duplicate events and interrupted attempts are not replayed.
This does not provide a database transaction or cross-device leadership. Keep
one responding client for the active GM user across different browser profiles,
devices or origins without Web Locks/browser storage. Storage read/write failures
with an available gate reject before execution and display the error; the pending
message remains available for GM review. Document
updates and the world encounter setting provide persistence; multiple document
updates are not a single database transaction. Pending/running/failed chat states
make incomplete actions visible rather than silently replaying them.

Movement uses counter centers in tabletop inches, north at rotation zero and
clockwise-positive angles. Scene coordinates are converted using 15 feet per
inch. Configure scene grid distance in feet. The shared Token geometry reader uses
saved `toObject(true)` coordinates, rotation and dimensions, independently of
Foundry's interpolated display properties. Move conversion uses saved dimensions
too; selected queued/control/drop headings use the same admitted geometry.
Initially illegal vehicle moves reject before handling refresh, then accepted
requests prepare again after that asynchronous refresh. These are bounded
[admission/geometry checks](movement-admission-verification.md), not complete
dependency snapshots or concurrency fencing. Pure rules return outcomes; the
service persists them through Foundry document APIs.

Attack results are queued until phase end. All declared attacks can resolve even
if an earlier queued hit disables the attacker. Construction, crew changes and
refilling are restricted to time between encounters. A GM can explicitly waive
movement or apply adjudicated damage. Collision type, facings and sideswipe direction can come from the touching
counters, and the encounter records each pair's contact until a phase end finds
them apart. Collision counter positioning and conforming movement remain GM-led.

Pocket Box and Deluxe variations require explicit profiles rather than silently
changing Classic mechanics. Publisher references remain outside Git and packages.

API references:

- https://foundryvtt.com/article/system-development/
- https://foundryvtt.com/api/v14/classes/foundry.abstract.TypeDataModel.html
- https://foundryvtt.com/api/v14/classes/foundry.applications.sheets.ActorSheetV2.html
- https://foundryvtt.com/api/v14/classes/foundry.applications.api.DocumentSheetV2.html
- https://foundryvtt.com/api/v14/classes/foundry.documents.ChatMessage.html

Minimum Foundry version is 14. Verification metadata is added only after a live
smoke test on the stated build, not from passing isolated core/rules checks.
