# Timed-state and failed-write verification

Executed December 7, 2026, as a continuation of [task #31](https://github.com/sachamm/ballistic-asphalt/issues/31).
The [initial native record](saved-data-upgrade-verification.md) identifies the exact
baseline `b8db0d06c7b27bfedd15984e4921b2449152cff8`, target
`8280fccc6aade3aa883514057e411f94df9861b6`, install/source ZIP hashes, Foundry
14.371, Node 24.22.3 and task-owned runtime on localhost30147. These inputs were
reused unchanged. Main `fff0580` adds only the preceding documentation record;
the tested runtime still comes from the identified target archive.

This follow-up covers one historical timed turret operation and one injected
second-write failure. It records partial persistence, not successful rollback,
atomic recovery, a process crash or a network interruption. Supported public
predecessor-release coverage and the broader recovery gates remain open.

## Historical timed operation

A fresh copy of the untouched idle backup ran under the baseline ZIP. Native
Document APIs added one synthetic concealed turret to the Slate vehicle. Actual
chat requests started an encounter, applied an explicit GM movement waiver to
Amber and requested Slate's turret concealment with its crew member. No target
implementation was used to fabricate historical pending state.

| Recorded state | Value |
| --- | --- |
| Encounter / turn / phase | `FAUiS1PMdRQLsMsC` / `1` / `1` |
| Vehicle / Item | `kIxIY6Lm8XcI4S5F` / `Mdgd7wSLd9hmld5Y` |
| Crew / completed request | `4afKFP7Of73RrxwZ` / `Sy6YnvzKXS7yupkd` |
| Pending operation | `{encounter:"FAUiS1PMdRQLsMsC",at:5,raised:false}` |
| Current position / crew action stamp | Raised / `FAUiS1PMdRQLsMsC:1` |

Baseline reload had zero full-source differences. After clean world shutdown,
client closure and server stop, a complete timed baseline backup was retained.
The exact target ZIP then loaded the disposable timed world. Four Actors and six
embedded Items differed only by ten unverified legacy `rules` defaults and two
empty vehicle `tripMass` defaults. Operation, current position, crew stamp,
encounter, scene, command statuses and all other captured fields were unchanged.
GM reload and an independent owner reconnect added zero differences.

Read-only inspection of copies of the stopped baseline and target databases
found **zero changes** in Actor/embedded Item rows, encounter settings and chat
messages. The twelve client additions were not stored migrations. No phase was
advanced and no operation was completed, cancelled, replayed or resubmitted.

## Injected crew-write failure

A separate fresh idle backup ran under the target ZIP. Native APIs added a new
synthetic concealed turret; actual chat requests started a new encounter and
waived Amber movement. The prepared fixture was shut down and backed up before
the fault, then restarted with zero full-source differences.

The independently reviewed boundary is in `deployTurret`: its awaited native
Item update precedes a separate awaited crew Actor update. Only the selected
synthetic crew Actor instance temporarily shadowed `update`. The wrapper matched
the exact current `system.lastFired` stamp, checked that the real Item already
held the matching encounter, deadline and requested position, then rejected once
with `UPGRADE_TEST_INJECTED_CREW_SECOND_WRITE`. It remained installed until the
matching chat request became failed. Finally it restored the original property
descriptor, deleting the shadow because the method was inherited. No repository
or Foundry core source was changed.

| Recorded state | Actual result |
| --- | --- |
| Encounter / turn / phase | `u78qWuHqQ1NERRMw` / `1` / `1` |
| Vehicle / Item / crew | `kIxIY6Lm8XcI4S5F` / `h0zGX6fWXQJTQ7gh` / `4afKFP7Of73RrxwZ` |
| Failed request | `sEoAvaQPaA5y69HO`; failed content contains the unique injected error. |
| Injection / restoration | Exactly one matching rejection; original method restored. |
| Persisted partial operation | `{encounter:"u78qWuHqQ1NERRMw",at:5,raised:false}`; turret still raised. |
| Crew action | Empty `lastFired` before and after; the requested turn stamp was not saved. |

Every full-source delta was retained, including possible earlier dispatcher
refreshes. In this fixture there were exactly three added operation fields,
the Item's changed `_stats.modifiedTime`, and the added failed command. No crew,
other Actor/Item, scene or encounter setting changed. GM reload, owner reconnect
and a full server restart retained the same failed message and partial state
with zero additional captured differences. No retry or phase/reset command ran.

Copies of stopped pre-fault and post-fault Actor, setting and message databases
confirm those same four changed Item fields and one new failed message. The
crew row and encounter setting are identical. Database rows were compared by
their stable keys; the retained first array comparison also shows index shifts
from inserting the message, which are not extra record mutations.

The observation meets the plan's failure-evidence boundary. It leaves the turret
pending while the crew allowance is unspent. It does not establish transactional
settlement, automatic rollback or a safe retry/recovery procedure. No behavior
repair is proposed by this documentation slice.

## Evidence and restoration

All raw artifacts remain outside Git in the original task runtime's
`evidence/followup/` directory:

| Files | Evidence |
| --- | --- |
| `timed-identities.json`, `timed-baseline-before.json`, `timed-baseline-reload.json` | Baseline fixture, real commands and unchanged reload. |
| `timed-target-initial.json`, `timed-target-results.json` | Twelve explicit model defaults, operation/crew readback and reconnect comparisons. |
| `fault-fixture.json`, `fault-immediate.json` | Prepared fixture, unique failed request, boundary witness and every full-source delta. |
| `fault-reload.json`, `fault-restart.json` | Zero additional GM/owner differences before and after server restart. |
| `stored-databases.json`, `stored-deltas.json`, `stored-keyed-deltas.json` | Copied stopped rows, retained positional comparison and definitive key-aligned changes. |
| `restored-restored-gm.json`, `restored-restored-owner.json`, `restored-results.json` | Untouched idle baseline restored under its exact ZIP; zero differences and original missing metadata retained. |
| `client-lifecycle.log`, `final-runtime-state.json` | Six completed browser closures; zero task Node processes and zero port30147 listeners at 09:17:13 UTC. |

Complete timed baseline, target timed, pre-fault and partial/restarted target
worlds are retained separately under `evidence/backups/`. Original idle backup
hashes remain unchanged. All 83 restored baseline install files match the pinned
ZIP. GM and owner read back the original four Actors and five embedded Items with
zero differences; target-written databases were retained before restoration.
The world cleanly returned to setup, browser closure completed and the task server
stopped. Only the restored baseline working copy remains in active User Data;
other owners' worktrees and runtimes were not modified.

The initial source, content-boundary, behavioral and installed-core checks remain
applicable because no runtime code changed. This slice reruns required source and
content-boundary checks for the documentation: `node scripts/check.mjs`,
`node scripts/check-originality.mjs` and `git diff --check` passed. No external
reference prose comparison was rerun. The injected error is retained in
the follow-up console log; no unhandled page error was recorded.

Task #31 remains open for a supported public predecessor and its immutable
artifacts, wider interruption/recovery coverage and manual acceptance. Human/AT,
complete rules conformance, cross-device recovery and publication are separate
gates. This evidence adds no compatibility, certified-profile or release claim.
