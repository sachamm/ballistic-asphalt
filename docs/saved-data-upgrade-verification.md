# Internal-alpha saved-data verification

Executed December 7, 2026, for [task #31](https://github.com/sachamm/ballistic-asphalt/issues/31)
using the [upgrade plan](saved-data-upgrade-plan.md). This identified internal-alpha
pair preserved the tested records, saved an owner's change, retained pending damage
and restored an untouched baseline backup. It does not establish a supported public
release upgrade, a migration implementation or complete recovery acceptance.

The later [timed-state and failed-write record](saved-data-upgrade-failure-verification.md)
extends U3/U5 with a baseline timed turret and an injected second-write failure.
The results and unrun limits below describe this initial execution.

## Exact inputs and isolation

| Input | Identified value |
| --- | --- |
| Baseline source | `b8db0d06c7b27bfedd15984e4921b2449152cff8` |
| Target source | `8280fccc6aade3aa883514057e411f94df9861b6` |
| System labels | Both `0.1.1`; labels do not distinguish these archives. |
| Core / Node | Installed Foundry **14.371**, Node **24.22.3**, constant for both inputs. |
| Runtime | `C:\Users\sacha\Projects\runtime\foundry\development\ballistic-asphalt\31-upgrade-archive-inputs` |
| User Data / port | Runtime-local `UserData`, localhost port `30147`, UPnP disabled. |
| World / scene | `ba-upgrade-idle` / `Nb6yUmuSoeuKafGT`; separate stopped database copies for idle, pending and synthetic probes. |
| Clients | Independent headless Chrome contexts for Gamemaster, Upgrade Owner and Upgrade Observer; only synthetic local users/data. |

The plan named core 14.370 and initial target `fef5012`. The actual installed core
was 14.371; it was not downgraded. Target `8280fcc` adds the reviewed plan and TODO
link to `fef5012`; a Git comparison confirmed no change to runtime files, schemas,
services, templates, manifest or assets between those targets. These results apply
to the actual source/core pair above, not automatically to later packages.

Sacha explicitly authorized license use for necessary testing in the owning chat.
The signed record remained in the task's Config directory, outside Git and evidence
archives. No older lab, original server or campaign world was modified.

| Archive | SHA-256 |
| --- | --- |
| Baseline install ZIP | `c65e2082de1df7d0bbed44791db98f109eb13b586a5a2e921696c2e5929fac4a` |
| Baseline corresponding source ZIP | `5296e1185658651ddd2336746d3412f2dabc4d122d4783d9a1a7755498fd8410` |
| Target install ZIP | `2123ac7493635b665c4d3ada4fd7eefb676b7704e2e1387a9395ea552dd060f5` |
| Target corresponding source ZIP | `69ef4589f86beb4c28891777720001bc04503fccb1498488067640521bc45c5a` |
| Both manifest files | `45e665cee5a4952bea0fa3c585f65830b3df2ab703015e94d29fff18c47487dc` |

All 83 baseline and 131 target install entries matched corresponding source and
their installed files byte for byte. Archive paths, CRCs, prohibited content,
source identity and checksums were checked. Archives and raw world copies remain
outside Git under the runtime's `evidence` directory; nothing was published.

## Fixtures and observations

The actual baseline client created the practice scene through the system's chat
command hook. Native baseline Document APIs then set distinctive notes, ownership,
health/resources, armor, tire states, magazines and crew/weapon/component IDs.
This was programmatic fixture setup, not a complete sheet-control acceptance test.
The owner later changed notes through a rendered sheet and submitted that form.

Four Actors and five embedded Items cover all four system document types. The
sentinel vehicle has power `0/97`, ammunition `0/13`, damaged armor/tires and
component durability `3/7`. The driver has health `2/3` and nondefault skills and
campaign resources. Stable IDs, references, ownership, native source JSON captures
and the complete stopped databases were retained.

The pending copy was prepared separately under the baseline. A real encounter
start, explicit GM movement waiver and attack command produced a hit: actual
`2d6=10`, total `30` against `7` with disclosed `+20` test modifier; actual damage
die `3` was queued. Rejected setup requests (missing phase, unwaived movement,
wrong target selector) remain in the messages and evidence. They were fixture
setup errors, not target upgrade failures. No target command advanced this queue.

| Plan case | Actual result and boundary |
| --- | --- |
| U1: idle load | **Pass for this fixture.** GM, owner and observer loaded the target archive; four sheet types rendered. Full before/after comparison found exactly nine added unverified legacy `rules` defaults and two empty vehicle `tripMass` defaults. Resources, IDs, ordering, ownership, references and encounter state otherwise matched. Sheet rendering added no changes. |
| U2: persistence | **Pass.** Owner sheet notes changed from `baseline vehicle sentinel 31` to `target owner saved note 31`; writer/time bookkeeping changed accordingly. Close/reopen, owner and GM reloads, stopped-server restart and independent readbacks retained that note and exhausted resources. Observer update was rejected by native permissions. |
| U3: pending encounter | **Pass for one actual queued hit.** The versionless baseline encounter, participants, phase, command statuses and pending damage `3` survived target load, reload and owner reconnect. Only the same eleven additive model defaults differed. No replay, queue clearing, phase advance, timed guard/turret or new grouped-action execution is covered. |
| U4: unsupported metadata | **Pass for 36 synthetic target probes.** Each of vehicle, driver, weapon and component tested missing, empty, partial, future-object, null, array, string, number and boolean metadata. All 24 unsupported forms had disabled data controls; metadata survived render/close and reload. Six unsupported-driver injury requests failed with health still `2` and opaque metadata intact. These are target rejection probes, not historical upgrades. |
| U5: failure | **Pass at pre-persistence validation/permission boundaries; mid-write interruption not run.** A nonnumeric ammunition maximum logged native `DataModelValidationError`, returned without throwing and left the full source unchanged. A denied observer save on a further disposable copy also left state unchanged. There is no interrupted multi-document write, automatic rollback, retry or atomic recovery claim. |
| U6: stopped backup restoration | **Pass.** After retaining all target-written databases, restored a new copy of the untouched baseline backup and installed the exact baseline ZIP. GM full-source comparison had zero differences; owner readback matched. Original absence of rules metadata was retained. This did not install old code over a target-written database. |

### Defaults versus persisted migration

Client `toObject(true)` and `game.data` are already normalized; they alone cannot
establish which defaults were written to disk. Read-only inspection of **copies**
of the stopped baseline and U2 target Actor databases resolves that distinction.
All nine Actor/embedded rows lack stored `system.rules` and `system.tripMass` on
both sides. Exactly three persisted fields differ: the intended vehicle note,
`_stats.modifiedTime` and `_stats.lastModifiedBy`. Thus the eleven additions are
client-load defaults in this case, not an automatic stored metadata migration.

The first U1 guard flagged the two empty `tripMass` additions. Their target schema
default was reviewed before accepting those explicit deltas; the first assertion
and full raw differences are retained. No general normalization exclusion was
used to hide resource changes. A negative-ammunition probe normalized to the
already-zero value. The first U5 harness expected a thrown error, so its assertion
failed; native console evidence and unchanged snapshots establish the narrower
validation outcome above. These initial observations were not discarded.

## Evidence, checks and final state

Raw evidence root: runtime-local `evidence/`. `archive-audit.json` identifies both
inputs; `installed-*.json` records installed byte audits and backup-file hashes.
The 81-file untouched idle backup retained its original hashes. The independent
pending backup contains 96 files. `fixture-identities.json` records all synthetic
IDs; raw world/database copies are under `backups/` and `db-read-copies/`.

| Evidence | Content |
| --- | --- |
| `U1-results.json`, `U1-initial-client.json`, `U1-native-sheets.png` | Initial normalization, three client views, render checks and captured native sheet. |
| `U2-owner-save.json`, `U2-server-restart.json`, `all-field-deltas.json` | Deliberate note, exact writer/time changes and zero restart differences. |
| `U3-results.json`, `baseline-pending-commands.json` | Actual baseline dice/command and retained versionless pending state. |
| `U4-results.json`, `U4-reloaded-world.json` | 36 document probes, disabled controls, six rejected commands and reload sources. |
| `U5-validation-disposition.json`, `U5-server-rejected-save.json` | Retained harness error, native validation log and denied-save boundary. |
| `U6-results.json`, `U6-restored-gm.json`, `U6-restored-owner.json` | Actual stopped-backup restoration and full comparisons. |
| `stored-actor-databases.json`, `stored-model-deltas.json` | Read-only copied database contents and exact persisted-field differences. |
| `source-checks.json`, `*-behavior.log`, `*-installed-core.log` | Eight checks with recorded exit codes and detailed outputs. |

Both clean source inputs passed source checks, repository content-boundary checks,
full behavioral tests and installed-core checks. Baseline: **454 tests passed**;
target: **3,506 passed**, with zero failures/skips. No external-reference prose
comparison was rerun; this slice adds no mechanics, publisher prose or runtime
behavior. Installed-core checks remain distinct from the native cases above.
No unhandled page error was recorded. Expected validation/admission errors remain
in `console-errors.log`; server warnings about absent update URLs do not establish
an update channel or release.

Final task state: all native clients disconnected, world cleanly returned to setup,
zero task Node processes and zero listeners on port 30147. The working world is the restored baseline copy;
target idle/probe/pending worlds, both original baseline backups and both installed
file sets remain separately retained. Other owners' worktrees/runtimes remain intact.

Task #31 stays open. Public predecessor-release coverage, planned mid-write failure
boundaries, timed pending mechanisms, cross-device recovery, full source conformance,
human/AT acceptance and publication remain separate gates. No supported public
release identity, certified profile or complete P2/P8 acceptance is supplied here.

The [December 27 internal-alpha rerun](saved-data-upgrade-verification-2026-12-27.md)
covers a later target and its persisted encounter changes. Supported upgrade
testing awaits the first public predecessor. Human UX rounds remain open on
[#41](https://github.com/sachamm/ballistic-asphalt/issues/41) and
[#454](https://github.com/sachamm/ballistic-asphalt/issues/454).
