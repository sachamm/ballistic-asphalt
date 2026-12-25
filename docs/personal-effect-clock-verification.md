# Saved personal-effect controls and clocks

Executed December 7, 2026, for [task #19](https://github.com/sachamm/ballistic-asphalt/issues/19).
Twenty-seven native scenarios verified the existing adjudicated exposure controls,
saved timers, admission checks and two reload deadlines. All passed their reviewed
expectations, with health DP unchanged. This does not implement or expose automatic
status-grenade payloads; that part of #19 remains open.

## Exact input and fixtures

| Input | Recorded identity |
| --- | --- |
| Source | `05eec90bd601bfe2b3092423e9f449eeaaaf3a46` |
| Install ZIP SHA-256 | `2123ac7493635b665c4d3ada4fd7eefb676b7704e2e1387a9395ea552dd060f5` |
| Corresponding-source ZIP SHA-256 | `5985297a3567abe277bc5bb664cfe0348635cf09afa8c35f09ae06d40651cfb1` |
| Manifest SHA-256 | `45e665cee5a4952bea0fa3c585f65830b3df2ab703015e94d29fff18c47487dc` |
| Core / Node | Installed Foundry **14.371**, Node **24.22.3** |
| Runtime | `C:\Users\sacha\Projects\runtime\foundry\development\ballistic-asphalt\19-personal-effect-clocks` |
| User Data / world / port | Runtime-local `UserData` / `ba-effect-clocks` / localhost `30149`; UPnP disabled. |
| GM / owner | `vZHp7iBxQEzmJQS7` / `2YLT03qYzzOzA7Bq`; independent GM and role-1 owner Chrome contexts. |
| Subject / other Actor | `zQygPyZgZXKqcNB3` / `7Z3hlhDAnqTvCNHi` |
| Scene / linked counters | `STZ229ceD2szSuFP` / `qHbXgZOH5gWOqxCN`, `EE0TiuX9GR3Hk6YF` |

All 131 installed entries match the pinned Git commit, install ZIP and matching
corresponding source. The install bytes equal the preceding #30 input; the source
archive/commit above distinguish this documentation advance. No version, manifest
compatibility, update channel or publication changed.

Sacha authorized necessary testing/license use. Fresh User Data, synthetic users
and two native driver Actors were created through Document APIs. Initially the
subject had two linked counters and the other Actor had no scene counter. A later
restriction fixture added the other Actor's counter as a target with synthetic
plain body armor `200`; health stayed `3`. Previous labs/worlds were not copied or
modified. License/configuration remains outside Git and evidence bundles.

Actual GM sheet controls submitted exposure, lighting and elapsed-time requests.
Actual owner sheet controls started reloads and the tested firing requests. Each
case waited for its exact GM-resolved command, not just button/request creation.
Direct owner permission probes and some severe-gas admission probes deliberately
submitted native requests separately from UI checks. These methods remain distinct.

## Real exposure cases

The GM selected each exposure and cover through the rendered sheet. Concussion
and gas used actual `1d6` rolls; none were forced or retried to obtain another
outcome. Each case started from explicit native fixture setup and compared full
captures before/after. Clocks are measured in phases, five per second.

| Exposure / condition | Actual die | Saved result |
| --- | --- | --- |
| Concussion, open | 6 | Stunned `50`. |
| Concussion, solid cover | 6 | No temporary clock. |
| Concussion, opening | 1 | Unconscious `50`, stunned `650`. |
| Concussion, intact vehicle cover | 2 | No temporary clock. |
| Flash, day | None | No blindness. |
| Flash, night | None | Blind `5`. |
| Flash, night with worn working goggles | None | Blind `10`, matching current implemented behavior. |
| Irritant, unprotected | 3 | Severe gas `300`, prone/crawling. |
| Irritant, worn working mask | 3 | No temporary clock. |
| Irritant, positive improved-armor fixture | 2 | No temporary clock. |

All ten cases retained health `3`, expected posture and exposure history. Protected
zero-effect cases legitimately append a history entry. Owner sheets were rendered
and had no GM exposure/elapsed-time controls. Independent owner reloads matched
complete GM Actor/Item, scene, encounter and command sources, including `_stats`.
These are observations of existing implementation, not source conformance or
coverage of every possible concussion/gas die outcome.

## Clock and permission cases

Nine scenarios covered the following boundaries. Seeded values here are explicit
synthetic clock fixtures, not claimed outcomes of the random exposures above.

| Scenario | Actual observation |
| --- | --- |
| Direct owner exposure/time probes | Both requests failed the GM-only check; Actor sources were unchanged. This is separate from the hidden owner controls. |
| Outside elapsed `0.2` seconds | Seeded clocks `[1,2,3,4,5]` became `[0,1,2,3,4]` in order unconscious/stunned/blind/severe/mild. |
| Outside elapsed `1` second | The remaining clocks expired together after five phases; prone/crawling posture was not automatically restored. |
| Fractional elapsed `0.3` seconds | Native request rejected fifth-second validation without Actor changes. |
| Existing blind `20`, new flash `5` | Retained `20`, rather than adding durations. |
| Existing blind `2`, new flash `10` | Retained `10`, rather than adding durations. |
| Actual combat phase advance | Subject clocks ticked once despite two linked counters; the unrepresented other Actor's blind clock also ticked `3→2`. |
| Elapsed-time request during combat | Rejected; actual phase advancement remains the combat clock. Actor sources unchanged. |
| Owner reconnect | Full GM/owner captured sources matched after phase and rejected-command observations. |

The phase case's encounter had one participant; the other Actor was not enrolled.
It verifies linked-Actor deduplication and this off-scene Actor, not every unlinked
Token Actor or multiple-scene arrangement. Effect expiry does not automatically
stand a character or choose a new pace.

## Reload completion boundaries

In two fresh encounters the owner selected the compatible spare and clicked the
actual reload button. The pistol began with `3/8` rounds and spare `8/8`; the
native operation scheduled completion five phases later. The GM then seeded stun
`10` or `5` to isolate the reviewed order of timer ticking and reload settlement.

Both cases retained the pending operation and `3/8` ammunition through four real
phase advances and an owner reconnect. On the fifth advance:

- Stun `10→5`: the phase report recorded cancellation for incapacitation. The
  operation cleared, complete weapon/spare Item sources stayed identical and
  rounds remained `3/8`.
- Stun `5→0`: the effect expired before settlement, so the real reload completed.
  Weapon/spare rounds became `8/3` and the operation cleared.

Both retained health and the original firing-action stamp; cancellation did not
refund it. Pending and settled owner reloads matched complete GM captures. No
immediate cancellation-on-exposure, atomicity or recovery guarantee is inferred.

## Seeded control restrictions

Six separate encounters used explicit seeded effect clocks `10`, healthy subject,
ready pistol, stationary target and disclosed `+20` workflow modifier. These were
admission/accuracy probes, not additional rolled exposure outcomes.

| Seeded state | Actual owner firing result |
| --- | --- |
| Unconscious | Rejected; only the new command changed. |
| Stunned | Rejected; only the new command changed. |
| Blind | Hit roll `7`, total `14`; visibility `−10`. |
| Mild gas | Hit roll `7`, total `22`; visibility `−2`. |
| Severe gas, then choose stationary | Hit roll `8`, total `19`; visibility `−6`. |
| Blind plus severe and mild gas | Hit roll `11`, total `12`; visibility `−16`, without stacking mild gas onto severe. |

The four permitted shots each spent `8→7` rounds and their turn actions, queued
the actual constant damage `2`, and changed target armor `200→198` only at phase
end. Target health stayed `3`; clocks ticked `10→9`; owner reconnects matched.

Before the severe-gas shot, separate direct owner requests to fire while crawling,
run and stand all failed without noncommand writes. An actual owner request to
remain stationary then completed while still prone. The following rendered shot
was permitted with `−6`. This verifies scoped admission, not a blanket prohibition
on every action under stun/gas; other medical, gear and movement paths have their
own guards.

## Persistence, retained errors and evidence

The final inactive world retained two Actors, 82 command records and remaining
blind/severe/mild clocks `9`. After closing the owner context, returning cleanly
to setup and stopping the server, a full cold world copy was retained. Reopening
that same world and reconnecting GM/owner produced **zero full-source differences**,
including the remaining clocks, messages, resources and histories.
Both contexts then closed, the world returned to setup and the server stopped.
At **10:07:55 UTC**, actual process/listener inspection found zero task Node
processes and zero port30149 listeners. Separate pre/post-restart world copies
remain retained, with other owners' worktrees and runtimes unchanged.

Initial harness errors are retained: new-world scene-view initialization timed
out; a dependent script lacked completed bootstrap state; a GM button was still
inside a collapsed disclosure. Setup reused the already-created fixtures, opened
the actual disclosure and proceeded only after bootstrap completion. No duplicate
Actors or fabricated exposure result was used. No unhandled page error was
recorded. Expected native permission, fractional-time and restriction errors remain
in the console log.

Raw evidence remains outside Git in the runtime's `evidence/` directory:

| Evidence | Contents |
| --- | --- |
| `archive-audit.json`, `ballistic-asphalt-05eec90.zip.build.json` | Input hashes and 131 immutable-source/install comparisons. |
| `fixture-identities.json`, `control-target-identities.json` | Synthetic users, Actors, scene and counter identities. |
| `exposure-summary.json`, `exposure-*.json` | Ten actual exposure outcomes, full sources and owner/UI observations. |
| `clock-summary.json`, `clock-*.json` | Nine clock/permission scenarios, actual payloads and full comparisons. |
| `reload-summary.json`, `reload-stun-10.json`, `reload-stun-5.json` | Both deadlines, each phase snapshot and pending/final readbacks. |
| `control-summary.json`, `control-*.json` | Six restrictions, direct negative probes, actual shots and phase-end state. |
| `final-before-restart.json`, `restart-results.json`, `backups/` | Inactive capture, independent restart readbacks and stopped world copies. |
| `harness-dispositions.json`, `client-lifecycle.log`, `final-runtime-state.json` | Setup corrections, completed closures and actual runtime shutdown checks. |

Source/content-boundary checks, all **3,506 behavioral tests** and the configured
installed-core check passed for the pinned input. Documentation passed
`node scripts/check.mjs`, `node scripts/check-originality.mjs` and `git diff --check`.
No external-reference prose comparison
was rerun; this slice changes no mechanics, schemas, profiles or runtime behavior.

When this record was made, task #19 was open for automatic payload exposure.
That exposure has since been built (concussion, flash, tear gas and foam
grenades; see docs/rules-sources.md), with automated tests only: its live
Foundry checks are listed in #186 and have not been run. Grenade delivery,
automatic area exposure, foam, rider/vehicle geometry, all random outcomes, source certification, human/AT,
durable recovery and release approval are not supplied by these cases. The
[historical record](live-verification.md#temporary-personal-effects-automated-and-core-checks-only)
retains its original narrower batch; this follow-up adds the stated native evidence.
