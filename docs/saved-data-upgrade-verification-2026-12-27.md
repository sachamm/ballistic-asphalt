# Saved-data upgrade check, December 27, 2026

This [#31](https://github.com/sachamm/ballistic-asphalt/issues/31) run used the
[U1–U6 plan](saved-data-upgrade-plan.md) with two locally built internal archives.
The owner’s edit survived a restart. A queued hit survived too, **with a persisted
change to the encounter setting**. Restoring the stopped backup under the baseline
ZIP reproduced both clients’ original sources.

## Inputs and isolation

| Input | Baseline | Target |
| --- | --- | --- |
| Commit | `b8db0d06c7b27bfedd15984e4921b2449152cff8` | `009d6a8f48486faf21b6aa20694625ab12bed3d0` |
| System version | `0.1.1` | `0.2.0-alpha.1` |
| Install ZIP SHA-256 | `c65e2082de1df7d0bbed44791db98f109eb13b586a5a2e921696c2e5929fac4a` | `5852af6e42b30fd6cf26a4fd513b955cfa32ecc3b7f162faebf08f966c581dd3` |
| Source ZIP SHA-256 | `5296e1185658651ddd2336746d3412f2dabc4d122d4783d9a1a7755498fd8410` | `4813237da9b28d9e854f1d69e31021be59a1f235685c252d8b60756e88c0cc2e` |
| Installed `system.json` SHA-256 | `45e665cee5a4952bea0fa3c585f65830b3df2ab703015e94d29fff18c47487dc` | `9df8289cc082e16e7496b7052fb8222179120b3256dbf916bbc65522ab4178e6` |
| Matching install files | 83 of 83 | 561 of 561 |

Each clean checkout ran `node scripts/package.mjs`. The audit checked ZIP CRCs,
source commit comments and build hashes, compared each install entry with the
corresponding source bytes, then read back each extracted file. Both installs
used Foundry **14.371** and Node **24.22.3** on localhost **30192** in
`D:/Projects/runtime/foundry/development/ballistic-asphalt/31-upgrade-check-009d6a8f`.
The disposable world was `ba-dec27`. Gamemaster, Pilot (owner) and Observer
used separate Playwright Chromium contexts. Canvas animation was outside scope.

## Baseline and comparison method

The baseline GM issued the practice command and used native document writes to
seed ownership, damage, exhausted resources and references. Practice arena
`Xe7tuYTb94ZuqW7S` had two linked tokens. Amber runner `BA6qgpRDaPbKBAYi`
had power 0/97, front armor 11 and first tire 2/9. Its gun `Bv6tsYKIu7cz1b21`
had 0/13 ammunition and a selected 0/4 magazine referencing the fixture
component `MRs5l2qF9Movgut5` with durability 3/7 and crew and weapon references.
Amber pilot `lEYIvwt9BZs0abBI` had health 2/3, driving 2, gunnery 1,
funds 127 and prestige 4. Both clients reloaded before shutdown.

Client comparisons covered full native source objects for four Actors with five
embedded Items, both Scenes with their Tokens, visible messages and the system
encounter value. Records were keyed by ID and arrays compared in order.
A new or removed subtree counted once at its first absent path. Separately,
the harness read copies of stopped Actor, settings and message databases by
row key. It never opened the backup databases for inspection.

## U1 and U2 — idle load and owner save

**U1 passed for this fixture.** Foundry reported system migration at startup
and updated the world version. GM and owner each saw exactly **823 added paths,
four removals and no changes to values present on both sides**. Observer matched
the GM. Rendering the vehicle, driver, weapon and component sheets added zero
differences. All nine stored Actor and Item rows, settings and messages were
identical to baseline after shutdown.

| Client source | Added paths | Removed paths |
| --- | ---: | ---: |
| Two vehicles | 192 each | One `service.funds` each |
| Two drivers | 14 each | One `campaign.funds` each |
| Two weapons | 98 Amber, 94 Slate | 0 |
| Three components | 73 each | 0 |

The four balances became `fundsBase` (127 and three zeros) with empty
`ledger` and `ledgerVersion` 1. All nine records gained unverified
`legacy-alpha` rules and both vehicles gained empty `tripMass`. The additions
matched fresh target model defaults except for the nonzero opening balance
and paths inside pre-existing arrays. The eight tires each gained
`burning: false`. Amber’s saved magazine gained empty `grenadeRounds`,
`rounds` and `burstRanges` arrays and `roundSelector: false`, as defined by
the target schema. None of these client additions appeared in the stopped
Actor database, including after the owner save.

**U2 passed.** Pilot changed the rendered vehicle notes field and triggered
its change handler. Reopening the sheet, reloading both clients and reconnecting
after a stopped-server restart retained the edit and exhausted resources.
The server denied Observer’s update. The client and stored Actor differences
from the respective pre-save states were exactly these four Amber fields.
Settings and messages stayed unchanged.

| Field | Before | After |
| --- | --- | --- |
| `system.notes` | Amber 31 before | Amber 31 owner saved |
| `_stats.systemVersion` | 0.1.1 | 0.2.0-alpha.1 |
| `_stats.modifiedTime` | 1798357854356 | 1798358016922 |
| `_stats.lastModifiedBy` | Gamemaster | Pilot |

## U3 — queued hit

**Pass for retention.** A separate copy opened under the baseline with zero
source differences. A GM started encounter `J8Lv7orZLzrrFcl6`, waived movement
for both cars and fired Slate’s gun at Amber’s front. With a +20 test modifier,
2d6 rolled 7 for a total of 28 against 7. The damage die queued 4. Baseline
reload preserved this versionless encounter at turn 1, phase 1 with Amber then
Slate. The stopped pending backup contained 96 files.

The target loaded the same 827 Actor and Item differences as U1. The queue,
participant order, phase, command statuses and missing encounter rules version
survived sheet rendering, GM reload and a fresh owner connection. The target
issued no gameplay command. The stored Actor and message rows were unchanged.

The encounter setting **did change**. Its serialized value gained five fields,
and its `_stats.modifiedTime` changed from `1798357926796` to `1798358077942`.
A second copy isolated the timing. The owner saw the original encounter after
startup, then these additions when the GM joined.

| Added field | First target run |
| --- | --- |
| `revision` | 1 |
| `writeId` | `my5jytpg-1-0q12yjqz` (a different ID on the second copy) |
| `legacyHitsBefore` | 1 |
| `legacyStepHead` | `J8Lv7orZLzrrFcl6:0` |
| `fight` | Version 1 current fight with both cars and pilots, Amber marked helpless, Slate working, no attacks or reports and one null origin. |

No damage was applied or phase advanced. Resolution of a held legacy hit,
timed actions and partial writes remain outside this run. The
[December 7 follow-up](saved-data-upgrade-failure-verification.md) used a different target.

## U4 and U5 — separate target copies

**U4 passed.** The GM created 36 synthetic target records across vehicles,
drivers, world weapons and world components. Each type exercised absent metadata,
`{}`, a partial object with schema and profile versions 1, a future schema 8
object with an extra nested property, null, an array, a string, a number and
false. Absence received legacy defaults. Empty and partial objects retained
their shape. All 24 unsupported sheets disabled their named system fields.
Six injury requests failed on metadata checks with driver health still 2.
All 36 full record sources matched before rendering, after the requests and
after reload. These were target-created probes.

**U5 passed at two boundaries.** On another copy, setting the gun’s ammunition
maximum to a nonnumeric string logged `DataModelValidationError` and returned
without throwing. The server rejected Observer’s notes update. After each
attempt and after GM reload the full source comparison was empty. Stopped
Actor, settings and message rows matched baseline. Neither case interrupted
a write in progress. No crash, network loss, atomic recovery, rollback or
safe retry was tested.

## U6 — restore and teardown

**Pass.** With Foundry stopped, the harness copied the untouched 81-file idle
backup into a fresh world directory and compared every relative file hash
before opening it. The SHA-256 of the sorted relative-path hash map (compact
JSON with Windows path separators) was
`2ee95764c14ae80677599eff6d564d22af4a2b3098f4f1e80cd1eda20a47f4e7`.
The reinstalled baseline ZIP matched all 83 entries. GM and owner each had
**zero full-source differences** from their baseline captures. The stopped
Actor, settings and message rows also matched, with rules metadata absent.

Both clean inputs passed source checks and behavioral tests (454 baseline,
9,505 target). The baseline content boundary passed. Target originality ran
against 21 reference texts and 465 coined names. **The additional installed-core
check passed on baseline and failed on target** at `scripts/check-foundry.mjs`
line 111. The blank construction assertion treats the new empty
`originalConstruction.skirts` object as a recorded value. It was a client
default here. The assertion remains unresolved and later checks in that script
did not run.

An early restart hit the task directory lock before the pending fixture was
created. The next startup waited for the lock to expire. Foundry also logged
update URL warnings. No unhandled browser page error was observed. The harness
closed all contexts and browsers, returned the restored world to setup and
stopped the server. Port 30192 was free. The temporary licence and runtime
were verified absent. The runtime’s `evidence/` directory, including archives,
raw snapshots, logs and database copies, was deleted with it. Only this
summary remains in the repository.

No release was published. Supported predecessor testing on
[#31](https://github.com/sachamm/ballistic-asphalt/issues/31) awaits the first
public release and its immutable artifacts. Human UX and assistive technology
rounds remain open under [#41](https://github.com/sachamm/ballistic-asphalt/issues/41)
and [#454](https://github.com/sachamm/ballistic-asphalt/issues/454).
