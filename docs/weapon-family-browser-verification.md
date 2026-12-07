# Weapon-family browser verification

Executed December 7, 2026, for [task #30](https://github.com/sachamm/ballistic-asphalt/issues/30).
Fifty-one native owner operations passed their scoped checks: all 29 vehicle
weapon presets, a separate projected-spike tire case, 20 personal ranged cases
covering all 16 ranged profiles, and the blade's melee path. Real misses and
rejected fixture attempts are retained. This is internal-alpha browser workflow
evidence, not complete rules conformance, human/AT acceptance or release approval.

## Exact input and isolation

| Input | Recorded identity |
| --- | --- |
| Source | `af0cc775ea5ecc54603df1760a02a11a11b4eedb` |
| Install ZIP SHA-256 | `2123ac7493635b665c4d3ada4fd7eefb676b7704e2e1387a9395ea552dd060f5` |
| Corresponding-source ZIP SHA-256 | `609950efe5e7af5f33b896f9459dae951d401040d4c3fe163f8ad414e10838cc` |
| Manifest SHA-256 | `45e665cee5a4952bea0fa3c585f65830b3df2ab703015e94d29fff18c47487dc` |
| Core / Node | Installed Foundry **14.371**, Node **24.22.3** |
| Runtime | `C:\Users\sacha\Projects\runtime\foundry\development\ballistic-asphalt\30-native-weapon-families` |
| User Data / world / port | Runtime-local `UserData` / `ba-weapon-families` / localhost `30148`; UPnP disabled. |
| Scene | `24nDnoa0FXg8RgFf` |
| GM / owner | `MhdvNNJSsRj5VXv6` / `oCgoBC5BGP4yhX3Z`; owner is role 1 in an independent headless Chrome context. |

All 131 archive entries match immutable Git source, corresponding source and
installed bytes. The install ZIP is byte-identical to the earlier pinned
`8280fcc` input: intervening commits changed documentation only. Its source ZIP
and commit identity above distinguish this package. Both labels remain `0.1.1`;
no public version, compatibility or update-channel claim was changed.

Sacha authorized license use for necessary testing. License/configuration stays
outside Git and evidence bundles. Fresh User Data and synthetic records were
used; prior owners' labs, the #31 runtime and campaign data were not modified.

## Method and expectations

The actual practice command created the original vehicle pair and scene. Native
Document APIs prepared individual preset Items, ownership, stationary speeds,
vehicle power `997` and plain test armor `200`. Two additional on-foot Actors
used health `3`, a stationary pace, no interceptors and synthetic legacy body
armor `200` on the target. The same practice pair and personal pair were reused
in separate encounters; these were not 51 fresh worlds or all-UI construction.

Target selection and sheet opening were programmatic preparation. The non-GM
owner filled and selected the rendered firing controls and clicked the actual weapon
or melee button. Captures retain the button label, source/firer/target, explicit
`+20` test modifier, owner-authored command and its real GM-resolved status.
Request creation alone was insufficient: each case waited for the exact message
to complete. Neither dice nor command results were mocked.

Independently reviewed expectations distinguish natural-two misses, six separate
pod attacks, exact ammunition/power costs, constant versus rolled personal damage,
pedestrian minimum injury and full/half/no vehicle effects. Every queued amount
and relevant flag was checked against actual dice; armor stayed unchanged before
the GM's real phase 1-to-2 advance. Owner reloads compared full Actor/Item, scene,
encounter and command captures with the GM, without omitting `_stats` changes.

## Vehicle preset results

All current vehicle weapon presets in [equipment data](../module/data/equipment.mjs)
were exercised. Hit-roll cells show actual `2d6` totals; damage is the queued
direct amount, not a predicted average. Every case passed resource/action stamps,
effect/queue, phase advance and owner reconnect checks.

| Preset key | Actual hit roll(s) | Queued direct damage / field |
| --- | --- | --- |
| `gun` | 7 | 6 |
| `rotary` | 6 | 11 |
| `cannon` | 7 | 5 |
| `recoilless` | 9 | 9 |
| `antiArmor` | 4 | 9 |
| `rocket` | 8 | 9 |
| `lightRocket` | 4 | 2 |
| `mediumRocket` | 7 | 10 |
| `miniRocket` | 6 | 5 |
| `rocketPod` | 10, 8, 6, 8, 8, 3 | Six hits, 10 total |
| `microLauncher` | 5 | 6 |
| `launcher` | 6 | 5 |
| `laser` | 8 | 13 |
| `lightLaser` | 9 | 3 |
| `mediumLaser` | 7 | 8 |
| `heavyLaser` | 7 | 10 |
| `flame` | 8 | 5; future fire effect saved |
| `mine` | No attack roll | Mine field |
| `improvedMine` | No attack roll | Improved-mine field |
| `spikes` | No attack roll | Spike field |
| `spikeProjector` | 6 | Ground spike field; no direct damage |
| `oil` | No attack roll | Oil field |
| `burningOil` | No attack roll | Oil initially; burning oil at phase 2 |
| `smoke` | No attack roll | Smoke field |
| `paint` | No attack roll | Paint field |
| `infraredLightLaser` | **2: miss** | 0; one power still spent |
| `infraredMediumLaser` | 5 | 4 |
| `infraredLaser` | 7 | 12 |
| `infraredHeavyLaser` | 7 | 9 |

Nonenergy presets spent one ammunition unit; the healthy pod also changed live
rockets from six to zero. Ordinary/infrared beams spent their configured one,
two or three power units with ammunition unchanged. No natural-two hit was
manufactured. Flame's future effect is not a claim of turn-end ignition. Dropped
fields were separated from counters; contact damage was not retested here.

The additional projected-spike tire shot rolled `8`, queued `3` with tire index
zero and wheel-damage flag, and spent `10→9` rounds. Tire DP stayed `9` until
phase advance, then became `6`; reconnect retained it. This is separate from the
ground-placement branch above.

## Personal profile results

All 16 ranged profiles in [personal equipment data](../module/data/personal-equipment.mjs)
fired at the on-foot test target. Every case passed its native request, resource,
queue, phase-end and reconnect checks. The target retained health `3`; its plain
body armor lost only the queued amount at phase 2.

| Profile key | Actual hit roll | Queued personal damage |
| --- | --- | --- |
| `smg` | 6 | 4 |
| `rifle` | 3 | 3 |
| `antiVehicleRifle` | 5 | 1 |
| `heavyAntiVehicleRifle` | 5 | 6 |
| `assaultRifle` | 6 | 7 |
| `laserRifle` | 5 | 6 |
| `gaussRifle` | 8 | 1 |
| `gaussPistol` | 9 | 1 |
| `shotgun` | 6 | 2 |
| `doubleShotgun` | 12 | 4 |
| `heavyPistol` | 11 | 2 |
| `lightPistol` | 8 | 1 |
| `machinePistol` | 5 | 1 |
| `lightAntiTank` | 9 | 10 |
| `compactAntiTank` | 10 | 1 |
| `bazooka` | 7 | 13 |

The dual-barrel shotgun used one hit roll and two shells, `10→8`. Internal beam
charge changed `2→1`. Magnetic rifle/pistol ammunition changed `20→19`, with
their selected packs `300→295` and `300→297`. Their beam flags remain distinct:
the magnetic shots are not lasers. Magnetic and automatic pistols each rolled
die `1`, clamped raw `1d6−2` damage to zero, then queued the supported personal
minimum of one. Constant-damage weapons legitimately have no damage dice.

Four additional ranged cases passed:

| Case | Actual observation |
| --- | --- |
| Pack-powered beam | Natural `2` missed; selected pack `300→285`, internal charge stayed `2`, no damage queue. |
| Half-effect `smg` against vehicle | Hit roll `7`; damage die `5` became `2` front armor damage. |
| No-effect `rifle` against vehicle | Hit roll `3`; raw constant `3` produced zero vehicle damage and no queue. |
| Full-effect heavy anti-armor rifle | Hit roll `9`; `1d6+3` with die `5` produced `8` front armor damage. |

The three vehicle shots had a valid visible front facing outside its simple
45-degree arc, adding `−2` to manual `+20`. An initial audit expecting `other:20`
for every target was too broad; independent geometry/source review confirmed
`other:18` for those cases. The corrected audit retains the original assertion
and independently checks thresholds, modifier totals, all dice and whole queues.

The seventeenth personal weapon, `blade`, used the adjacent melee controls, not
the ranged action. Actual hit roll `9`, total `26` versus `8`, and damage die `2`
queued the blade minimum of `1`. Only the character's turn/action budget changed;
blade Item source, ammunition and durability stayed identical. Armor became
`199` at phase 2, health stayed `3`, and reconnect matched the GM.

## Retained errors, persistence and limits

The first blade fixture offset snapped onto the same occupied square and native
admission rejected it before gameplay writes. Its failed message and full source
remain retained. That encounter ended normally; a fresh encounter used adjacent
quarter-inch counters and passed. Initial setup also retained the first scene-
view timeout, an obsolete targeting API attempt and an installed-core invocation
missing its required path. The corrected setup/configured check passed. These
are disclosed harness/fixture corrections, not hidden passing product tests.

After all cases, the inactive world contained six Actors and 208 command records,
including the rejected adjacency request and setup/phase/end commands. Owner
context closed, the world cleanly returned to setup and the server stopped for
a full cold backup. Restarting that same world and reconnecting GM/owner gave
**zero full-source differences**. Both contexts then closed, the world returned
to setup and the server stopped again. Actual process/listener inspection at
**09:43:30 UTC** found zero task Node processes and zero listeners on port30148.
Pre/post-restart world copies remain separate; other owners' files were preserved.

Raw evidence remains outside Git under the task runtime's `evidence/` directory:

| Evidence | Contents |
| --- | --- |
| `archive-audit.json`, `ballistic-asphalt-af0cc77.zip.build.json` | Full source/install identity and 131 byte comparisons. |
| `fixture-identities.json`, `personal-identities.json` | Actual synthetic Actor, user, scene and Token IDs. |
| `preset-inventory.json`, `matrix-summary.json`, `case-*.json` | All 29 vehicle presets, raw before/immediate/settled sources and request messages. |
| `case-spikeProjector-tire.json`, `tire-case-audit.json` | Separate tire branch and exact DP comparison. |
| `personal-inventory.json`, `personal-audit-summary.json`, `personal-*.json` | Sixteen ranged profiles, four extra branches and strengthened full-queue/damage audits. |
| `blade-results.json`, `blade-rejected-adjacency.json`, `harness-dispositions.json` | Actual melee, rejected setup and correction dispositions. |
| `final-before-restart.json`, `restart-results.json`, `backups/` | Inactive source capture, independent restart comparisons and stopped world copies. |
| `client-lifecycle.log`, `final-runtime-state.json` | Completed context/browser closures and real final process/listener check. |

Required source/content-boundary checks, all **3,506 behavioral tests** and the
configured installed-core check passed for the exact input. Documentation receives
source/content-boundary/diff validation. No external-reference prose comparison
was rerun; no mechanics, publisher material or runtime behavior changed. No
unhandled page error was recorded; the expected adjacency rejection is retained
in the console log.

This closes neither [P8](https://github.com/sachamm/ballistic-asphalt/issues/41)
nor [saved-data upgrade task #31](https://github.com/sachamm/ballistic-asphalt/issues/31).
The [historical native record](live-verification.md) still covers its stated pod,
infrared-cloud, improved-mine contact, automatic ground, reload and bayonet cases
on their earlier identified inputs. This current matrix does not retest every
target/terrain/cover/automatic/link combination, hazard contact, grenade payload,
recovery boundary or sourcebook family. It establishes representative native
operation for every currently exposed weapon preset/profile, including real
misses. Catalogue/source certification, human/AT acceptance, a complete release
candidate, compatibility changes and publication remain separate gates.
