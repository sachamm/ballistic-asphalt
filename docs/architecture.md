# Architecture

Target Foundry VTT v14 with native ES modules and no compilation or external
runtime dependencies. The rules backend supports Original (Deluxe 1985)
and Classic (2014) under the same unverified document profile.

- system.json declares package identity, assets and document types.
- ballistic-asphalt.mjs registers lifecycle hooks, models, sheets and the practice menu.
- module/data-models contains persisted vehicle, driver, weapon and component schemas.
- module/rules contains deterministic functions with no Foundry globals.
- module/services/gameplay.mjs coordinates authenticated commands, dice, document
  updates, scene geometry, phase-end damage and encounter state.
- module/sheets, templates, styles and lang contain presentation.
- module/data/equipment.mjs contains neutral presets with original names and bare mechanics.
- `assets/` contains original SVG icons and AI-generated or AI-assisted illustrations,
  battlemaps and tokens. [Asset sources](../assets/SOURCES.md) records their origin.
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

A command's result and error cards are shown to every player. The text of a
caught failure, such as a rejected document write or a failed read, can carry
GM-only diagnostics, so it stays out of them (issues #188, #190). Services use
`module/services/gm-notice.mjs`:

- A report says "the GM has the reason". The reason goes to the executing GM
  client's notice (`gmNotice`, `privateFailure`, `privately`).
- A thrown error keeps the reason in its message, which that client's error
  notice shows. It also carries a generic `publicMessage` for the card
  (`reasonedError`).
- Wrappers that add context use `amendError`, so the context reaches both texts.
  Where the wrapped failure may be a rejected write, as in collision recovery,
  the card starts from a generic text instead of the failure's own.

The system's own rule and validation messages stay public. Foundry still sends
world data to every client, so this decides what the UI shows. It does not make
the reasons confidential. A foreign error that is rethrown unchanged, without
our code adding its text to a message, still reaches the card as its message.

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
counters, and the encounter records contact shapes and the order of observed vehicle meetings.
The GM positions vehicles at contact. Ordinary movement plans include pushes
and sliding, with the second counter saved after the moving one. A
failed second write requires GM recovery and does not replay the first move.

## Ruleset dispatch

`registerGameplay()` binds the [world settings and switch guards](rules-profiles.md)
through `module/services/ruleset.mjs`. Encounter start snapshots the edition.
The encounter store includes it in the epoch used to detect stale writes.
Gameplay passes the active edition into pure rules, or the world choice outside
play. Callers must supply it explicitly. Some older APIs such as
`movementSchedule` default to Classic, while `resolveRuleset()` defaults to Deluxe.

- `module/rules/ruleset.mjs` owns phase counts and time conversions. A phase
  stamp counts from zero, so stamp 10 is turn 2 phase 1 in Deluxe and turn 3
  phase 1 in Classic. Convert elapsed seconds with the selected clock. An
  edition-specific movement schedule cannot be obtained by scaling every slot.
- `move-plan.mjs` passes the requested half move and climb deduction to
  `phaseAllowancePlan`. Gameplay saves the Deluxe allowance and half-move
  phase with the move. Crash resolution uses 1d6 in Deluxe and 2d6 in Classic.
  Deluxe automatic fire checks the crash restriction again before committing.
- `runPhaseLocked` serializes phase advance, discarded hits and reconciliation
  acknowledgements on a local semaphore and checks active GM authority on entry.
  `drainPendingHits` processes queue heads with driver injury and loss checks.
  A second drain on the last phase handles hits added during turn-end work.
  This lock provides no cross-client transaction or automatic recovery.
- Construction uses the world publication set. Deluxe family checks and
  stock-design validation also apply when selecting designs for play. Practice
  checks both entries before creating actors, using `tarmacPacer` for each
  unspecified entry.
- `module/sheets/ruleset-view.mjs` holds every edition-dependent text and figure
  the windows show: badge, phase count, grenade delay minimum, damage timing,
  offered bodies, recharge preview and the change audit. It has no Foundry
  globals. Between encounters a window passes `worldRuleset()`, during one
  `activeRuleset(state)`; `currentRuleset(state)` picks between the two.
- The recharge preview and `power-supply.mjs` both take the family from
  `rechargeFamily(body)` in `module/rules/vehicles.mjs`, so the price shown is
  the price charged. The first build takes `constructionFamily(body)` from there.

See the [Deluxe comparison and open rulings](reconciliation/deluxe-1985.md)
for the scope through #901. Publisher references remain outside Git and packages.

## API references

- https://foundryvtt.com/article/system-development/
- https://foundryvtt.com/api/v14/classes/foundry.abstract.TypeDataModel.html
- https://foundryvtt.com/api/v14/classes/foundry.applications.sheets.ActorSheetV2.html
- https://foundryvtt.com/api/v14/classes/foundry.applications.api.DocumentSheetV2.html
- https://foundryvtt.com/api/v14/classes/foundry.documents.ChatMessage.html

Minimum Foundry version is 14. Verification metadata is added only after a live
smoke test on the stated build, not from passing isolated core/rules checks.

## Trust boundary

Foundry hooks, installed modules and world scripts run with full trust: the
system does not defend against them rewriting its writes. A write a hook
cancels is detected from Foundry's return value (`undefined`, or no created
document under the id the system chose with `keepId`), and nothing beyond that
is read back. Inputs from the request and the stored records are still
validated before anything is written.

Writes that must not interleave go to the active GM: paid armor through a user
query (`CONFIG.queries`, `User#query`) and other shared commands through chat
requests. The GM resolves both on one `foundry.utils.Semaphore` queue, so each
operation reads its inputs and writes its result without another routed write
in between. The requester is the authenticated user Foundry reports, checked by
the same rules as before. With no active GM the request is refused. Operations
that write several documents keep a minimal marker so an interrupted run can be
recovered.

## Interrupted requests

A shared command runs in the resolving GM's page. A reload or a crash in the
middle of one strands it: part of it may be saved, no page will finish it, and
its chat card would read "awaiting GM resolution" for good (issue #35).
`module/services/stranded-commands.mjs` closes such cards. Nothing is resumed
or replayed.

- **What.** A card is marked `running` in the same update that names the GM
  user resolving it (`flags.ballistic-asphalt.resolver`). A request starts only
  after that update is saved; if it is refused (no document comes back and the
  card is not running), nothing runs.
- **When.** When a GM's page becomes ready, it closes the cards that same GM
  user left `running`. A page that has just loaded is resolving nothing, so
  those cards were left by an earlier page. The card becomes `failed` and says
  that part of the request may have been saved and that it is not repeated; the
  GM gets a notice to check the report and the records. The marked steps
  described below (hits, funds, collisions, pick-ups) still refuse or finish a
  repeat on their own.
- **Two tabs of one browser.** The scan takes its turn on the GM queue and
  holds the command lock, so it waits for a command another tab is resolving.
  The command gate records each command whose task returned in browser storage
  before it releases the lock, and the scan skips those, since the loading
  tab's copy of the card may not have caught up. The scan records the cards it closes in the same
  place, so two tabs loading together close each card once. If that record
  cannot be read, the scan closes nothing.
- **One update per card**, checked by its return value, with the card read
  immediately before it.
- **Deliberately not done.** A page concludes nothing about another GM user's
  cards: Foundry reports a dropped connection the same way as a closed page,
  and a page that reconnects within 5 seconds is not reloaded and carries on
  (`client/game.mjs` in 14.371). Their cards are closed when their own page
  next loads. Requests still `pending` are left as they are: one never started
  has saved nothing, another page may still hold it, and it can simply be sent
  again.
- **Limits.** A second browser profile or device signed in as the same GM user
  shares neither the lock nor the storage, so a page loading there closes a
  card the first is still resolving: keep one responding client per GM user,
  as above. A command that finished but whose final card update failed keeps
  a `running` card. Cards from before this change name no resolver and are
  left alone, as are cards deleted from Chat. The scan reads the card only; it
  does not work out what an interrupted request saved.

## Keyed funds ledger

Vehicle service funds (`system.service`) and character campaign funds
(`system.campaign`) are stored as an opening `fundsBase` plus a `ledger` object
keyed by transaction id, with `ledgerVersion` marking the format (issue #141).
No stored field holds the balance. `fundsBalance` in
`module/rules/funds-ledger.mjs` derives it as the base plus the sum of the
entries' `delta` values, and every reader, affordability check, refusal and
sheet display uses it. The #36 readiness explanations therefore still return
the service's exact refusal.

Every funds change goes through `applyFundsTransaction` in
`module/services/funds.mjs`. It writes one entry,
`system.<service|campaign>.ledger.<txId> = {delta, kind, label, at}`, in the
same actor update as the actor-level effect it pays for (the service record,
campaign log, tires, armor), then reads the entry back and reports an
unconfirmed write. It never rewrites a shared total, and it refuses effects
that touch funds fields. Foundry's `ObjectField` update merges keys, so two
overlapping transactions with different ids both survive. A transaction id
given explicitly and already present is a no-op, so a retry with that id
charges once; a reused id with a different amount or kind is refused. While
the GM resolves a shared command, ids derive from the command's chat message
id and their order within it, and these scopes are queued so two never
overlap. Inside a command, unpaid steps record a zero-delta marker entry.
`execute` refuses a command whose actor already holds an entry from the same
message before it rolls or writes anything, so resolving a message again
cannot charge twice, repeat unpaid time, log entries or points, or deliver a
second item. Services do not resume an interrupted command: the GM reviews
the record and submits a new command. Elsewhere ids are random.

All funds writes on one client run one at a time, so each plans against the
balance its predecessor left and two debits cannot both pass the same
affordability check. Writes from a second GM client are not ordered with
these, so an overdraft remains possible there; keep one responding GM client,
as for the command gate above.

The ledger uses `RawLedgerField`: a malformed stored ledger (an array, string,
number or null) is kept as stored rather than cast to `{}`, which would drop
its history and expose the base as spendable. Migration keeps it too. A
malformed ledger refuses paid work with the same text in the service and its
readiness explanation, is never merged into or replaced by an update, and
unpaid work proceeds without a marker. Item changes the payment covers follow the payment, so an
interruption leaves paid work rather than free work; unpaid work keeps its
previous order. The GM changes vehicle service funds with the
`adjustServiceFunds` command (amount and reason), which replaces the old
direct form field.

Migration is version-gated and idempotent. `VehicleData`/`DriverData`
`migrateData` moves a stored legacy `funds` total into `fundsBase`, leaving the
balance unchanged, and sets `ledgerVersion`. Foundry also runs `migrateData`
on partial update diffs, so only full sources are migrated; an update never
resets the base. Records not yet migrated read their legacy total as the base.
`scripts/check-foundry.mjs` checks this against the installed core.

Limits: the ledger makes the funds amount safe, but whole arrays such as the
service and campaign logs are still replaced by each writer, so overlapping
writers can lose a log line. The ledger entry itself records each change.
Changes to separate documents (embedded Items) are not one transaction, and
an interrupted command is not resumed: a paid item step that failed (a
reload, repair or new item) needs GM review. A paid vehicle purchase whose
installation failed keeps its part in stock for the normal install service.
The paused campaign review store, which kept its own `resources.fundsDollars`
text record, never shared this path and is
[retired](campaign-commands-retired.md).

## Encounter writer

The encounter is one world setting. Every write goes through
`module/services/encounter-store.mjs`; a test fails if any other module writes
the setting directly. The test scans call forms (`settings.set`, `?.set`,
`["set"]`, keys bound to a constant); it is a guard, not a parser, and an
aliased `set` function would pass it.

- `mutateEncounter(change)` runs only on the active GM. Changes on that client
  are queued and run one at a time. Each reads the saved encounter, applies
  `change` to a copy and saves it with the next `revision` and a new
  `writeId`. Authority and the base are checked again just before the write,
  and the saved value is read back before the change counts.
- Commands still read a snapshot with `encounter()` and save it with
  `saveEncounter(state)`. The snapshot keeps the `writeId` it was read at. If
  no other save has landed since, the snapshot is saved as it is. Otherwise its
  changes are **re-applied against the fresh state**, not saved over it:
  - only values the command changed since its read are carried over; a value
    only the other save changed keeps the other save's value;
  - records with a string `key` or `id` (contact records, grenades) are
    matched by it and merged field by field; a record one save removed and
    the other changed, or a record both saves added, is a conflict;
  - other list entries (pending hits, for example) have no identity: the
    command's additions are appended in its order, so two equal entries added
    independently are both kept, but a stale save that removes one is refused,
    since it cannot be told apart from an equal entry queued since;
    deleting a keyed record counts as removing the entries in its lists;
  - a collection that was missing or `null` merges as if it were empty;
  - the order of records already in a list follows the latest save: a stale
    snapshot can add and change records, but not reorder existing ones;
  - a snapshot read before the encounter moved to another turn or phase,
    ended, or was replaced (a different `id`) is refused, since its action was
    decided against a state that no longer holds;
  - a phase change, ending or new encounter saved from a stale snapshot is
    refused: it must be decided against the latest state;
  - a missing value and an explicit `null` are different values;
  - if both saves changed the same value differently, the save is refused with
    an `EncounterConflict` and nothing is written.

  A snapshot save takes its place in the queue when called and reads the
  snapshot when its turn comes. A successful save updates the snapshot in
  place, keeping any edit made to it while the write was in progress, so the
  command can keep using and saving it. A write that persisted and then
  reported an error counts as saved. A snapshot is retired, so its next save is
  refused rather than replaying or duplicating what it holds, when:
  - its last write has an uncertain outcome, including a failed confirmation
    read;
  - edits made during the write cannot be carried onto what was saved;
  - it was rebased and edits made during the write change the phase or
    remove an entry without identity.

  A new encounter (`start`) replaces whatever is saved when its turn in the
  queue comes, unless another encounter has started meanwhile. Setup resets
  actors before that save and rechecks authority and the saved encounter
  before each actor, so a second start or an active-GM handoff during setup
  stops it at the next actor. Actors already set up keep their reset; the GM
  then ends or restarts the encounter. Off-road wear after the save makes the same
  check before each vehicle.

  A fixed-obstacle collision writes its contact record with `mutateEncounter`
  and makes the admission and the applied mark only if, inside the queue, the
  saved encounter is still exactly the one it last saw; otherwise it refuses
  rather than merging, since its outcome was decided against that encounter.
- Recent writes are kept in memory as merge bases, by write id, so two
  different states that share a revision are never confused. A legacy state
  without a write id is identified by its content. A snapshot whose base is no
  longer known is refused rather than guessed.
- Foundry has no conditional write. Only the active GM writes, so all writes
  normally pass through one queue. A save from a second client (for example
  while the active GM changes) can still race between the check and the
  write, or arrive after the read-back, and one of the two writes can then be
  lost without being detected. As for funds, keep one responding GM client.

## Timed crew operation writes (issue #35)

Raising or concealing a pop-up turret (`deployTurret`) and moving a
retractable wheelguard pair (`deployGuardPair`) save two documents: the
mechanism's operation (an Item on the vehicle) and the crew member's action
for the turn (their Actor). `startCrewOperation`
(`module/services/crew-operation.mjs`) judges each write by reading it back,
whether or not the call threw. The operation is written first. If it is not
saved, nothing changed and no action was spent. If the action then cannot be
recorded, the operation is cancelled again and the request can be repeated.
Only when that cancel also fails is the error marked `partial`: the
operation is started, the action is unrecorded, and the GM reviews both.
Nothing is replayed.

Switching a weapon to or from automatic fire (`automatic`) is the same pair
of documents, the weapon and the crew member's action, and goes through
`startCrewOperation` too: a weapon that cannot be switched spends no action,
and it is switched back if the action cannot be recorded.

Completion at phase end (`finishTurretOperations`, `finishGuardOperations`)
and set-up between encounters (`configureTurret`, `configureGuardPair`) are
one write each, read back (`mechanismWrite`). A wheelguard pair's shrouds and
its actuators are Items of one vehicle, so their new position and the finished
operation go in one vehicle update: a pair never reads as moved while its
operation still runs. A completion that is not saved is reported as still
moving; its operation is still recorded, so the next phase end completes it.
Set-up that is not saved changes nothing and says so.

## Area sweep and melee writes (issue #35)

Both roll every die before anything is written.

An **area sweep** (`areaSweep`) then saves as ordinary fire does: the crew
member's firing action (`recordCrewAction`), then one vehicle update holding
the weapon's ammunition and stamp and the vehicle's power, read back by
`saveVehicle`. A refused action fires nothing. A refused vehicle update fires
nothing and leaves the action used. Only then are the hits queued, or the
pending casualty choice saved; if that encounter save fails, the error is
marked `committed` and names what the GM applies by hand, since the shot is
spent.

A **melee attack** (`meleeAttack`) saves the attacker's action, attack count
and, for a hand weapon broken on vehicle armor, that item in one update of the
attacker, and reads it back. Unsaved, it used no attack and queued nothing; the
rolls are discarded and the attack is made again. A queue save that fails after
it is reported the same way as for a sweep.

A sweep that hit some of a group waits on a casualty choice, which blocks the
phase from ending. The sheets of the swept pedestrians and of the firing
vehicle show that choice (`module/sheets/sweep-casualties.mjs`, issue #36):
checkboxes and a button for whoever the service lets choose, and a sentence
for everyone else. The GM can also cancel the sweep or, when the pedestrians
belong to different players who disagree, let the attacker choose. The pending
record now keeps the counters' names for this.

## Ordinary move writes (issue #98)

An ordinary ground move saves three things in three documents: the vehicle's
turn state (Actor), the counter's position (Token) and the encounter's record
that movement has begun (world setting). Foundry cannot save them in one
update, so the move is planned and checked first, and each write is then
judged by reading the saved value back
(`module/services/ground-move.mjs`, `moveOnGround`). An update can resolve
without saving anything (a hook cancelled it), save something other than
requested, or save and still reject; the update's result is not trusted.

- Turn state not saved as requested: it is put back if it changed, the counter
  is not moved, and the move fails. Nothing is spent.
- Counter still where it started: the previous turn state is restored and
  confirmed, and the move fails. Nothing is spent, no road effect is resolved,
  and the move can be made again.
- Counter saved somewhere other than requested: the move fails with the whole
  move spent, movement is recorded as begun, and no road effect is resolved.
  The GM reconciles the counter.
- A turn state that cannot be put back: the move fails and says so. The GM
  reviews the vehicle before it moves again.
- Encounter save not confirmed (see Encounter writer): the move fails and
  says the turn state and counter are saved. The GM checks the phase and the
  road effects along the move.

A failed move is never reported as complete and is never replayed. A write
that saved and then reported an error counts as saved. Limits: this is
detection and a best-effort restore, not a transaction; another client's
change between the two writes is not excluded; a hook that restores the old
value after the read-back is not seen. A jump flight has its own
confirmation (`moveInFlight`).

An on-foot step (`movePedestrian`, issue #35) goes through the same helper
with the pedestrian's movement record (`system.pedestrian`) in place of the
turn state, and ends the same ways. Its counter patch is not cleaned to whole
pixels beforehand, so the saved position is compared within the Token's pixel
rounding instead of exactly. The other on-foot actions (pace, prone, standing,
cover, a ditch climb, declining movement) each write one document.

Two forced moves on the ground are confirmed too (issue #35), with the counter
compared within pixel rounding and by heading:

- **A later stage of a reversal or sideways stop** (`continueSpecial`) goes
  through `moveOnGround` with the vehicle's speed and turn state together as
  the record. A counter that does not move puts both back and the stage can be
  continued again. A counter saved somewhere else keeps the stage spent, still
  sets a reversal's final speed, and asks the GM to reconcile the counter.
- **Crash movement** (`crash`) moves the counter first (`moveCounter`),
  because its turn state depends on the damage and rolls that follow. Unless
  the counter is saved where intended, none of those are applied and the crash
  stays pending: it is resolved again, after the GM puts the counter back
  where it started if it was saved somewhere else (the crash is worked out
  afresh from where the counter stands). The writes after the counter (tire and
  vehicle damage, fire, the follow-up crash state) touch several documents, so
  they stay separate updates and are not repaired or replayed. They fail
  clearly instead: the follow-up crash state and speed are read back, on the
  ground as in flight; a failure among the effects, or in what follows the
  saved crash (handling, road and edge effects, the encounter save), is a
  `committed` error that says what is saved and that the crash, if still
  shown as pending, must not be resolved again. The damage helpers' own
  updates are shared with every damage path and are not confirmed here.

The first stage of a special maneuver is an ordinary move, confirmed as above,
followed by Actor updates only (tire wear, then the pending maneuver).

## Encounter start reset (issue #35)

`start` resets each vehicle's reflex, handling and turn state in one update
and reads the new phase key back before the encounter is saved. If a vehicle's
reset was refused, the encounter is not started and the error names the
vehicle; starting again repeats the resets, which are safe to repeat. The
record-keeping writes before it ("record the original weapons if not yet
recorded" and the like) are each skipped once recorded, so a refused one is
simply made at the next start.

## Personal action writes (issue #35)

A character's equipment is Items on that character's Actor, so a personal
action's Item change and the character's own change (the turn's action, a log
entry, the worn-armor record, a finished timed operation) go in one Actor
update, which Foundry saves all or none. `savePerson`
(`module/services/person-update.mjs`) reads it back whether or not the call
threw; unsaved, the request fails with "nothing changed". This covers the
backpack and vest positions, storing and retrieving, portable kits, face
equipment and its cleaning, body armor and recharging.

- A timed change (backpack access, kit change) that ends at a phase end saves
  the Item and clears the operation together (`tryPerson`). Unsaved, it stays
  pending and the next phase end tries again; before, a failed Item write
  cancelled the change.
- A helped reload involves two characters, so two updates: the reloader's
  first, taken back if the helper's cannot be saved. If that also fails, the
  error names both for the GM.
- First aid rolls, then saves the casualty's record; unsaved, the attempt does
  not count. The helper's skill points are a second character's update: if
  they are not saved the treatment stands and the report names them.
- Body armor recorded on the character without an Item (an older record)
  first becomes an Item, which an Actor update cannot create. That creation is
  confirmed first and undone if the change is not saved; if it cannot be
  undone, the error names the extra Item.
- A refill charges funds through the funds ledger first. If the rounds are
  then not added, the error says the charge was made.

An Item cannot be created or deleted inside an Actor update, so these stay
separate writes, each read back:

- Setting up or buying equipment, a spare clip or tripod equipment
  (`addPersonItem`): an Item that was not created is reported, and after a
  purchase the `committed` error names the charge already made.
- Removing an equipment record (`removePersonItem`).
- A reusable tube's reload: the weapon's update is read back and, unsaved,
  cancels the reload with the spare shell kept. A shell that could not be
  deleted after the weapon was loaded is named in the phase report for the GM
  to remove.

A reload that finishes at a phase end clears the reloader's operation first
(`tryPerson`), before the rounds change places. Unsaved, nothing has changed
and the next phase end tries again, so a clip exchange can never be found and
applied a second time. A helper's part, or the reloader's own after a
cancelled reload, is cleared afterwards and read back; one that stays is named
in the phase report for the GM.

## Grenade writes (issue #35)

A hand grenade is an Item on its thrower, and a vehicle's grenade launcher is
an Item on its vehicle, so each spend goes in one Actor update that is read
back (`module/services/grenades.mjs`, through `savePerson` and `tryPerson`).

- A throw, on foot or from a vehicle, saves the spent grenade and the
  thrower's action together. Unsaved, the grenade stays in hand, the action is
  unspent and nothing flies.
- The grenade in flight is part of the encounter, a second document saved
  after the spend. If that save fails, the error is marked `committed`, says
  the grenade was thrown or launched and tells the GM to resolve it by hand;
  it is never replayed. The save after a placed or thrown grenade's first
  resolution is reported the same way.
- Throwing a live grenade back out saves the action first, then the flight.
  If the flight is not saved, the encounter still has the grenade inside the
  vehicle with its timer running, and the `committed` error says so.
- A timer set between encounters is read back. During one, the new timer and
  the finished operation are saved together at the phase end; unsaved, the
  operation stays pending and the next phase end tries again.
- Loading a vehicle's launcher is read back. If the grenades were paid for
  and the load is then not saved, the error says how much was paid and that
  the GM loads them or refunds it (`committed`).
- Firing a vehicle's launcher records the crew member's action first (a second
  Actor); unsaved, nothing is launched. The round and the firing stamp are
  then one vehicle update; unsaved, nothing is launched and the action stays
  used, which the `committed` error says. The flight follows as above.

Picking a grenade up, foam grenades and the personal grenade launcher already
confirmed their writes and are unchanged.

A detonation writes little itself. Its damage and status effects are planned
and added to the encounter's queued hits, which the queue applies under its
own markers. Structural damage to an obstacle records the blast on the
obstacle and reports a save it could not confirm. A foam grenade's field
update and a cloud's creation each fail the detonation when refused, leaving
the grenade pending. A cloud records its grenade, so a grenade that goes off
again because the encounter save after it failed keeps the field it placed
instead of placing a second one.

## Encounter scene

An encounter records the scene it runs on (`scene`, a Scene id) when `start`
saves it through `mutateEncounter`. That is the scene the GM viewed when its
participants were taken, read once, so a scene switch during setup changes
neither. `module/services/encounter-scene.mjs` reads it (issue #158, option B,
Sacha's decision of 2026-12-23).

- **Commands.** While the encounter is active, every counter a command acts
  through, named or not, must be on that scene (`ownedToken`). Otherwise the
  command is refused with a reason and a remedy (`encounterSceneBlocker` in
  `module/rules/counter-choice.mjs`) before anything is spent. A request that
  names no counter uses the actor's counter on the encounter's scene when it
  has one there (`encounterCandidates`); several there are still refused, and
  with none there the scene refusal is given.
- **The GM's view.** Native token movement (`verifyNativeTokenMovement`, used
  by vehicle movement and evening-out) constrains a path with the canvas Token
  placeable, which Foundry creates only for the scene the client views. So a
  command through a counter is still refused, with the reason and a remedy
  (`gmViewBlocker`), while the resolving GM client views another scene. See
  "Reading another scene" below for what is read without the canvas.
- **Phase processing** resolves while the GM views any scene, as debris
  placement already did. It reads the recorded scene's documents directly:
  road-field expiry and contact at phase end, pedestrian paint and oil, the
  records checked before a phase ends, and a weapon hit's pedestrian pose.
  Wall checks and counter lookups inside phase processing read it too (#218).
- **Obstacles.** The obstacle guard from #145 uses the same scene. Pick-up and
  put-down are bound like any command, and an operation still pending at phase
  end completes on the encounter's scene, whatever scene the GM then views. The sheet's availability reads
  it the same way on every client.
- **Grenades** take their scene from the thrower's counter, which is bound, and
  each grenade record keeps resolving on the scene it names.
- **Saved encounters.** An encounter saved before scenes were recorded has no
  `scene`. It keeps the earlier behaviour until it is ended and started again:
  commands are not bound to a scene or to the GM's view, an unnamed counter is
  chosen among all the actor's counters, and phase processing and obstacle
  handling use the primary GM's viewed scene.
  An encounter started while the GM views no scene (its participants are then
  every vehicle) records none either and behaves the same way.


### Reading another scene (issue #218)

What a client can read in Foundry v14 for a scene that is not on its canvas,
checked in the installed 14.371 source:

- **Walls.** Yes. Each Level document keeps its own edges (`Level#edges`).
  `Scene#initializeEdges` builds them from the scene's Wall documents and the
  scene bounds, for any scene, and the Wall documents keep them current after
  that. `PointSourcePolygon.testCollision` takes the Level to test in and
  falls back to `canvas.level` (the level the client views) only when none is
  given. The sweep then reads sizes from that Level's own scene
  (`level.parent.dimensions`: its ray length, scene rectangle and edge
  quadtree bounds); it touches the canvas only to draw debug output when its
  `debug` option is set, which these checks never set.
- **Counters.** Yes. `Actor#getDependentTokens({scenes})` lists an actor's
  tokens on any scene. `Actor#getActiveTokens` is that list filtered to the
  scene on the canvas, so it finds nothing elsewhere.
- **Token placeables, vision and movement paths.** No. Token objects,
  `TokenDocument#object`, vision sources and the movement path helpers that
  check walls on a Token placeable exist only for the viewed scene. Edges that
  only canvas placeables add (darkness sources, for example) are not on an
  unviewed scene either.

Since #218:

- Every wall check (`wallBlocksSight` in `module/services/scene-walls.mjs`)
  reads the walls of the counter's own scene and level. That covers lines of
  fire for vehicle, hand, tripod and area-effect fire, melee contact,
  searchlights, extinguishers, reload help, backpack and tripod reach, and a
  burst's cover. On a scene with several levels this also stops a check from
  reading the level the GM happens to view. A check that can't name a level on
  an unviewed scene, or names one the scene doesn't have, is refused with the
  reason. A burst resolved during movement or at phase end (a mine) doesn't
  stop for that: the pedestrians whose cover can't be checked aren't hit
  automatically, the public report says the GM decides, and the GM gets the
  reason. The burst's cover is worked out before anything is written.
- Counter lookups in phase processing and in the vehicle rules that name no
  counter (`encounterCounters` in `module/services/encounter-scene.mjs`) read
  the encounter's recorded scene: automatic fire, burning oil under a
  pedestrian, control rolls and the heading of travel, jumps and landings,
  reload help, and finishing backpack access. Before, with the GM viewing
  another scene, these found no counter and skipped or cancelled the work.
- Grenade flight, edges, Regions (terrain, ramps, water, rubble, debris,
  carried obstacles) and road drawings already read scene documents.
- **Still bound to the viewed scene:** commands through a counter, because
  vehicle movement and evening-out need the Token placeable. Lifting the guard
  for the other commands alone would leave movement refused while firing
  works, so the guard stays for all commands, as Sacha confirmed on
  2026-12-23. Making movement work off the canvas would mean reimplementing
  Foundry's wall-constrained movement path on documents.
- **Outside encounters,** a few lookups still use the viewed scene by design:
  laying down a backpack or tripod, resizing counters, and the GM's obstacle
  correction use the counter on the canvas.

## Maintenance writes (issue #35)

A serviced part is an Item on the vehicle, so `performService`
(`module/services/maintenance.mjs`) puts the part's change in the same
vehicle update as the service record and the funds ledger entry, through
`applyFundsTransaction`. That covers repair, jury rig, reload and both stages
of a disposable replacement. The ledger entry read back confirms the whole
update; unpaid work outside a command scope is confirmed by the update's own
result. Unsaved, the request fails with "nothing changed": no charge, no time
and no change to the part.

Salvage deletes the part, which an update cannot do, so it stays two steps:
the deletion first, then the record that stores the part. A deletion that did
not happen records nothing. A record that is not saved after the deletion is
a `committed` error naming the part for the GM to add by hand; it is not
replayed.

`removeEquipment` deletes first and reads the deletion back; refused, nothing
has changed. Only then are a removed actuator's wheelguards recorded as raised
and the handling refreshed, and neither throws: a failure is added to the
report, so a salvage still stores the part it took off. The refresh after any
saved service is reported the same way, with the reason sent to the GM.

Resizing counters (`module/services/counters.mjs`) is left unconfirmed
because it is safe to repeat: each counter's new position is worked out from
the difference between its current and intended size, which is zero once it
has been resized.

## Terrain Region writes (issue #197)

Every terrain Region write the system makes runs on the active GM's client,
one at a time on the queue that resolves commands and GM queries (`serialGM`
in `module/services/gameplay.mjs`). Fixed-obstacle collisions and grenade
blasts already resolve there as commands and call `configureTerrainRegion`
directly. The GM terrain form and `game.ballisticAsphalt.configureTerrainRegion`
go through `requestTerrainWrite`: on the active GM it queues locally, and from
another GM it is a Foundry user query (`TERRAIN_QUERY`). `configureTerrainRegion`
takes the fresh read, refuses a stale snapshot, makes one update and reads it
back.

- **What a request carries.** The tag (or `null` to remove it), an optional
  snapshot from `terrainTagRecord` for the stale-view check, and optionally the
  form's own save marker as the only update option. The API helper forwards
  those and refuses the former options it can no longer honour (`also`,
  `confirm: false`) rather than dropping them.
- **The form's marker reaches every client.** The client sends the whole update
  operation (`#buildRequest` in Foundry 14.371's `client/data/client-backend.mjs`),
  the server's broadcast response copies the request's `operation`
  (`DocumentSocketResponse` in `common/abstract/socket.mjs`) and adds only its
  own keys, and each client passes the operation's options on to the update
  hooks (`#handleUpdateDocuments`). So a second GM's form recognises its own save
  when the active GM writes it. A live check with two GM clients is still to do.
- **Unanswered queries.** Foundry stops waiting when a query times out or its
  answer is lost; the GM's handler may still finish. Such a failure says the save
  (or the refit work, for `requestGmQuery`) may still apply and asks for a check
  before trying again.
- **No re-entry.** Nothing already running inside `serialGM` may call
  `requestTerrainWrite`; on the active GM it would wait on itself.
- **Limit.** Edits made in Foundry's own Region sheet, or by a macro updating the
  Region directly, can't be queued: Foundry has no conditional
  (compare-and-set) update. The read-back and the form's overlap check report
  some of these cases, not all.

## Portable extinguisher writes (issue #35)

`usePortableExtinguisher` rolls, then saves the spent use and the turn's
action in one update of the character (`savePerson`). Unsaved, nothing is
used and the fire is untouched. The fire is on the vehicle, a second document:
if the roll put it out and that update does not read back, a `committed`
error says the use is spent and asks the GM to mark the fire as out. A refill
charges funds first (the keyed ledger); if the charges are then not saved, the
`committed` error names the $20.

## Queued hit progress

Phase-end hits are resolved by the active GM from the encounter's queue
(`module/services/component-hits.mjs`, `module/services/hit-store.mjs`). Rules
outcomes and their retry behaviour are in docs/rules-sources.md.

- The queue head's record (a random hit id, a random token per step and, for an armor hit, the inputs
  and dice its damage is computed from) is saved before its first effect in a
  flag on a hidden journal entry with default ownership none, so it stays off
  players' screens. This hides it from view, as Foundry hides concealed
  equipment; it is not a security boundary (Foundry v14 sends every world
  document, flags included, to every user, so a player who inspects their
  client's data can read it). The encounter keeps only the entry's id. Store
  writes go one at a time through `foundry.utils.Semaphore`
  (common/utils/semaphore.mjs), and the active GM, encounter and queue head
  are checked once as each hit starts.
- Each effect step is one `document.update`, writing absolute values and the
  marker `flags.ballistic-asphalt.hits.<stepToken>` (tokens only in the
  store). Foundry v14 saves an
  actor and its embedded items from one update in one database batch
  (common/data/fields.mjs, EmbeddedCollectionField), so the marker saves
  exactly with the step. Only `updateActor` fires for such an update, not
  `updateItem`.
- The update's result is trusted: a throw or `undefined` (cancelled by a hook
  or the server, common/abstract/document.mjs; a new marker means the diff is
  never empty) leaves the hit pending; a returned document means the step
  landed. Nothing is read back.
- Limits: no atomicity across documents, no compare-and-swap, a hook that
  strips a step's values but keeps its marker, and an owner deleting a marker
  on their own document.

## Records keyed by data

Foundry starts a nested object at every dot in an object key it saves in a
document. It does so at any depth, inside a list, when the document is created,
and under `ForcedReplacement` (checked on 14.371, issue #186). A record keyed
by a uuid (`Actor.abc`) or an update path (`system.speed`) comes back nested
and is never found under the key it was saved with.

- In a document's data or flags, keep a record keyed by data as a list of
  entries that name their key, as a field's contacts do
  (`withFieldContact` in `module/rules/hazards.mjs`). A list also drops
  removed entries, which a merged object keeps.
- Where a record must stay an object, save it through `packKeys` and read it
  through `unpackKeys` (`module/services/flag-keys.mjs`), as the hit store
  does.
- Plain ids (a Foundry document id, `randomID()`, a funds transaction id) hold
  no dots and are safe as keys.
- A world setting is saved as JSON text and keeps its keys, so the encounter,
  the carried-obstacle store and the phase debris record may be keyed by uuid.
  Copying part of one into a document needs the rules above.
- The document doubles in `tests/support/gameplay-fixture.mjs` save as Foundry
  does. Write a new double's saves with its `saveAsFoundry` or `mergePath`,
  never by assigning the value to its path.

## Workshop changes, receipts and rosters (#965)

Work the Driver hub and the Equipment Catalogue send goes through the GM query
route and its one queue, between encounters only.

- A change that needs more than one write is described as data first: which Items
  are created, and which fields go from what to what. That receipt is saved under
  `flags.ballistic-asphalt.operations.<operationId>` on the target Actor before
  the first change (`module/services/operation-receipts.mjs`). A later page load
  compares the live records with it. All of it or none of it saved closes the
  receipt; anything between blocks further changes, deployment and encounter
  start until someone finishes it, or the GM accepts the record as it is.
  Nothing is repeated automatically.
- `actorVersion` covers an Actor's source and all its Items, without flags. A
  request names the version it was prepared against and is refused if it changed.
- `requestGmQueryResult` returns the GM's own answer with the report card.
  `unconfirmed` (no answer came, and the work may have been done) is kept apart
  from `failed` (refused, nothing saved).
- `module/sheets/workshop-coordinator.mjs` sends one install per target at a
  time, each against the version the previous answer named. Anything but
  `complete` cancels the installs not yet sent.
- `module/sheets/driver-hub.mjs` is the Driver Hub, the default sheet of a
  Driver. The Hub extends the unregistered actor sheet in `record-sheet.mjs`.
  Personal Gear, Health & Skills and Notes & Records use its context, drafts and
  commands with their own templates. Team & Garage comes from
  `view-models/driver-hub-vm.mjs`.
  All four panels stay in the window and the tabs only hide them, because the
  commands read their inputs from it. The Hub keeps a `HookRegistry`, so the
  shared sheet refresh skips it. When edit rights are taken away it drops what
  was typed and the parts marked `data-hub-private` without saving; when the
  Driver can no longer be seen it closes.
- `module/services/practice.mjs` makes the practice duel. Its records and arena
  carry the request's id: a repeated request finds the duel already made, and a
  failed one removes what it had made. `module/sheets/practice-setup.mjs` takes
  its start readiness from the Tactical Bar's launcher.
- `module/sheets/equipment-catalogue.mjs` is the one Equipment Catalogue window.
  `view-models/catalogue-vm.mjs` works out everything it shows from plain data;
  the window adds the Driver, focus, the load preview and the redraws, and sends
  installs only through the coordinator. When the Driver is deleted or may no
  longer be seen, it drops the target and its queue at once.
- `module/sheets/item-sheets.mjs` supplies the weapon and component sheets.
- `module/sheets/vehicle-blueprint.mjs` is the only system sheet registered for
  vehicles. It renders one part at a time. Inspectors see the saved schematic
  in `view`. Entering `edit` attaches
  one local BlueprintDraft to the Catalogue. Saving sends the proposal and its
  base version to the GM. A lost reply retains the operation id and payload,
  and an interrupted save must be reconciled. Closing during recovery leaves
  the frozen proposal with the client coordinator until resumed, access is
  revoked or the client reloads. Relocking keeps the draft
  read-only while the user can inspect equipment. Other viewers get only
  `public`, which is given
  `buildPublicVehicleVM`'s result and nothing beside it. `blueprint-svg.mjs`
  draws both pictures and the firing-arc inset. When inspection is taken away
  the private part is removed before anything is awaited, and a page or an answer
  still on its way is dropped. This hides data in the window; Foundry still sends
  the record to every client that may see it.
- Linking a vehicle or crew member needs edit access to the record and to both
  Drivers involved (`driver-pointers.mjs`). A change of seats needs it for the
  vehicle and everyone seated, displaced or removed (`seat-guard.mjs`). The same
  rules run on direct updates, new copies and imports. A person may keep places
  in several vehicles but be aboard only one.
- Deleting a Driver clears the links to them. `repairRoster` previews what is
  still broken, and leaves what the requester may not change for the GM.
- The world setting "Players create their own Drivers and vehicles" lets players make and place their
  own Drivers and vehicles through the GM's client.
