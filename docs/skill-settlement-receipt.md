# Synthetic skill-settlement receipt experiment

Source `32c4717b95e2256307d1abe349953ce60a07d44b` connects the
[pure advancement plan](skill-advancement-planner.md) to the existing experimental
replay/store. The new wrapper and tests are outside runtime packaging and
registration. They encode the complete before/after tuple as canonical JSON in a
**disposable Actor's notes**, paired with an effect receipt in the same target
update. This is a synthetic public-information storage probe, not a campaign
schema, an import/migration or an implemented advancement command.

The wrapper accepts an explicit world Actor UUID and bounded probe ID. It includes
that target in both state strings and returns a detached frozen settlement,
one-effect replay plan and fixed notes path set. The existing replay envelope
retains its `legacy-alpha-unverified` experiment label; no certified profile is
activated. Nine new tests check literal encoding, before/after interruptions,
ordinary-retry refusal, conflicting money/payment state, target substitution,
same-update state/receipt data, cancellation, inert admission and ordering.
Independent engineering/accessibility review approved the bounded source.
The full suite passes 2,337 tests; source checks six JSON files and 233 JavaScript
modules and external prose checks pass.

## Native cases and persisted readback

Foundry 14.370 / Chromium 159.0.8154.6 uses the same installed runtime `13e585d`.
Six exact Git modules are copied into a unique temporary directory and imported
for the experiment. GM operations create five synthetic Actor/Journal pairs;
the owner reads public fixtures after reload. Every pair starts with the prepared
acquisition tuple: ten general/four matching points, chosen six/four spend,
$1500.25 and completed unpaid training. The proposed result has four/zero points,
$500.25 and a consumed/settled completion reference. The unrelated month bank
remains twelve. Real campaign resource fields are not used as this state store.

| Case | First status | Actor pre-update hook observations | After process replacement and explicit reconciliation |
| --- | --- | ---: | --- |
| Healthy | complete | 1 | Complete, no additional target hook observation. |
| Synthetic failure before target call | recovery-required | 0 | Completes with one target hook observation and one receipt. |
| Synthetic rejection after target response | recovery-required | 1 | Completes with no repeated target hook observation; existing receipt retained. |
| Native instance pre-update cancellation | recovery-required | 0 | Completes with one target hook observation and one receipt. |
| External state conflict | blocked | 0 | Remains blocked, no target hook observation or receipt. |

The conflict changes the synthetic balance to $1200.25 before replay; it is not
overwritten or manually reset. All first-phase ordinary retries leave complete
fixture sources and target-call/hook counters unchanged. After reconnect, all
five ordinary retries add zero Actor pre-update hook observations. Cancellation
still invokes the update path before the counted hook; a zero hook count is not
zero API calls or a physical database-write count. The acknowledgment fault is a
controlled wrapper exception after a successful response, not a real network loss.

Complete retained Actor and Journal DTOs/statuses agree across the two phases.
Both clients also reload/read each pair before replacement and after final
processing: twenty two-document client frames in total. These observations
support exact synthetic serialization, receipt persistence and the tested replay
decisions. They do not prove crash atomicity at internal database boundaries.

## Separate supervisor restart provenance

The native harness records prepare/finish and persisted readback; it does not
itself establish process replacement. A separate supervisor tool call runs the
task-only archive installer, whose checks identify the prior process/data path/
port, stop it, confirm listener closure, reinstall the identical verified runtime archive and
launch the hidden task server. The recorded tool results identify prior PID
48184 and new PID 40360. A later supervisor CIM observation checks the new task
command line/creation time and no matching old process.

The separate restart artifact records UTC ordering: prepared artifact 07:08:33,
new process creation 07:08:59, finished artifact 07:09:16 on December 5, 2026.
It retains selected startup/listener log lines and the helper hash. Independent
reviewers checked file/hash/helper consistency; their CIM access was unavailable,
so process identity remains supervisor-observed historical provenance. This is
a controlled restart after awaited operations, not a crash, disk fault, general
late-write barrier, resolver handoff or fencing proof.

## Artifacts, cleanup and limits

All 105 runtime files match the identified archive. Two HTTP epochs retain 420
runtime and 24 transient-module status/hash observations. Runtime ZIP SHA-256
remains `f365a0a2112f4cde0e293699a20f814f3b26b9684baec7cc2c36c2b4214264b4`.
The new wrapper SHA-256 is
`5afb8ded9b735307012a3c953270e7b3084d12c1aa586585f86525a7af5c5432`.
No fresh runtime package, timing, layout or gameplay claim follows.

| External task-runtime artifact | SHA-256 |
| --- | --- |
| `skill-settlement-32c4717-results.json` | `7dd3dee13492564ba60b1b2a10e8f1225ea0a2f495ab1da30ba924c2c9799ff7` |
| `skill-settlement-32c4717-prepared-results.json` | `4c21073340c1b9cb2b48d94b46d21b8f4f36b40d9f4d8814179ea7f0f1b3f1e0` |
| `skill-settlement-32c4717-restart.json` | `4b8b7c72cf97dc6af24e1486964739b7bef0369be9a2f97fa81def736b695540` |

All five instance callbacks have explicit restoration checks; hooks are removed
in finally blocks, followed by reload. This is not a full hook-descriptor audit.
Fixtures and six temporary modules are removed. Both sixteen-field original-world
comparisons pass: user/role/GM flag/world/build, complete Actors/Items/Journals/
Scenes, encounter, active/viewed scene, pause, targets, controls and message IDs.
Known IDs/roles/world/build are asserted in the initial baseline; post-reconnect
client IDs are recorded in readbacks. Accepted evidence has no page errors.

The world-local Actor UUID binding adds no world/profile/requester identity,
matching-point authority, training/payment provenance or safe cross-world import.
Opaque notes are deliberately public fixtures, unsuitable for private campaign data.
The old store's journal-save latch, receipt-regression/read-write races and missing
durable admission barrier remain. Creation/deletion recovery, real campaign
schemas, migration/archives, authenticated commands and accessible recovery UI
are unimplemented by this probe. No production recovery, global quiescence,
idempotency/fencing, source-profile, inventory/denominator, human or AT acceptance
is inferred from these cases.

Independent reviewers approved the bounded native artifacts and final wording.
