# Saved-data upgrade verification plan

Prepared December 5, 2026, for [task #31](https://github.com/sachamm/ballistic-asphalt/issues/31).
This is a bounded internal-alpha test plan. The native-world cases below have
not been run by this task. Completing this document does not establish a
supported release upgrade, a migration implementation or recovery acceptance.
Task status and ownership stay in GitHub.

The [December 7 internal-alpha execution record](saved-data-upgrade-verification.md)
reports the actual archives, Foundry 14.371 observations and remaining limits.
Its [timed-state and failed-write follow-up](saved-data-upgrade-failure-verification.md)
records additional U3/U5 boundaries without claiming atomic recovery.
The unrun statements below describe this plan's original preparation, not that
later bounded execution.

## Exact inputs and existing evidence

Use these immutable source identities for the first internal regression case:

| Input | Identity | Purpose |
| --- | --- | --- |
| Historical baseline | `b8db0d06c7b27bfedd15984e4921b2449152cff8` | Pre-plan alpha with four document models and no `system.rules` field in their schemas. |
| Initial target | `fef50129fc33e27d86c33ff27aa8e1a70087217f` | Integrated source including the bounded linked-deployment workflow. |
| Foundry | `14.370` | Hold the core build constant to isolate system changes. Record the actual installed build again during execution. |

Both source commits identify themselves as version `0.1.1`. A version string or
ZIP filename cannot distinguish them. Record the full commit, install/source ZIP
SHA-256 values, manifest hash and installed-file audit for each. Keep their
archives in separate evidence directories. Build from clean, separate task-owned
checkouts; do not reuse or modify another owner's baseline worktree. If the
target advances, pin and review the new commit and its changed schemas/services
before running; results for the initial target do not cover a later archive.

The target's [linked-deployment workflow](nonweapon-link-contract.md) uses existing
guard/turret pending fields with separate Item and crew writes. It adds no atomic
recovery guarantee. Baseline-created U3 fixtures below exercise only operations
that baseline could produce; new grouped actions require separate target-created
probes and must not be counted as historical upgrade coverage.

The GitHub Releases listing returned no published releases on December 5. This
baseline is a proposed internal regression input, not a declaration that it is
the preceding supported release. Public upgrade coverage must later name the
actual supported source release and its immutable artifacts.

Existing evidence has narrower meanings:

- [Live verification](live-verification.md) records a 0.1.0-to-0.1.1 restart and a
  later `844c429` equipment-schema restart preserving selected disposable data.
  Those observations remain valid for their recorded conditions; they do not
  execute this baseline/target pair or an exhaustive old-world matrix.
- [Rules admission](rules-profiles.md) documents missing-metadata legacy defaults,
  opaque unsupported metadata preservation and selected native observations.
  It explicitly leaves complete migration/recovery open.
- `scripts/check-foundry.mjs` constructs and round-trips all four current models,
  checks scaffold fields, opaque metadata and pending component fields using the
  installed core library. It does not open a world database, install two archives,
  authenticate GM/player clients or exercise backup restoration.

## Preparation and isolation

Use the executing task's reserved development runtime, separate User Data and an
available localhost port. Check listeners and ownership first. License use must
be covered for that runtime; an older task's recorded authorization and port are
not a reservation for this one. Never stage into `runtime/foundry/play`, use real
campaign data, repoint a shared junction or advance another lab's encounter.

Create a fresh disposable world under the baseline archive. Record its world ID,
runtime path, port, core build, archive identity and test-client roles. Use only
synthetic users and records. Store database copies, exports, screenshots, logs
and checksums outside Git and outside install/source archives. Preserve publisher
references in the central external library; none are needed to seed this case.

Before any target start, prepare a readback inventory using stable document IDs:

| Record | Values and relationships to capture |
| --- | --- |
| Vehicle Actor | Notes, speed, handling, power current/max, every armor facing, tire current/max/missing/lost state, crew Actor IDs and roles, ownership. |
| Driver Actor | Notes, health current/max, skills, campaign resources and ownership. |
| Embedded weapon | Parent/Item IDs, notes, durability, current/max ammunition, magazines and selected feed, installed location and crew/weapon references. |
| Embedded component | Parent/Item IDs, notes, durability, installation, link/member references, saved harness/guard/turret positions and configured assignments. |
| World and scene | System encounter setting, turn/phase and participants if present; Scene/Token IDs, Actor links, positions and user ownership relationships. |

Choose distinctive nondefault values and an exhausted resource so accidental
refill/defaulting is visible. Save through the baseline's supported controls,
reload both clients and export/read back actual stored state. Do not fabricate a
historical world by only constructing current-model objects without metadata.
The old client must create and persist the baseline data.

Make two independent fixtures: an idle world first, then a separate copy with a
baseline-valid encounter and queued/pending state. Record exactly which pending
states were producible through that baseline; unsupported setup is a gap, not a
passing case. Do not issue gameplay commands merely to make loading succeed.

Stop the server and close clients before taking a complete world backup. Record
relative-file hashes and a field-level source snapshot. Retain this baseline
backup untouched, and perform the target run on a disposable copy. Confirm that
the backup copy can open under the baseline before relying on it for recovery.
Do not copy server license/configuration or credentials into evidence bundles.

## Execution matrix and acceptance

Prepare the comparison allowlist before the run: expected additive schema
defaults and explicitly identified core bookkeeping only. Existing resource
values, IDs, ordering and relationships must not disappear into an unrestricted
"normalization" exclusion. Keep raw before/after observations and every actual
delta. A changed derived value needs its own reviewed explanation.

| Case | Procedure | Required observation |
| --- | --- | --- |
| U1: idle baseline load | Install the exact target archive into the stopped task runtime, then start the disposable baseline copy. Open GM and owner/observer clients without gameplay actions. | Four document types load; captured resources, notes, ownership and references survive. Missing rules metadata receives only the documented unverified legacy context. Inventory added defaults separately from preserved fields. |
| U2: persistence | Save one deliberate notes change through the owner, close/reopen, reload both clients, stop/restart and export again. | Only the intended note and approved bookkeeping/default changes differ. Exhausted resources stay exhausted; observers cannot write. Distinguish model defaults from metadata actually persisted by the save. |
| U3: pending encounter | Load the separately backed-up active fixture without advancing it. Inspect encounter context, queue, participant order and timed operations before any command. | Loading/reconnecting does not silently replay, clear or convert pending work. Versionless historical context retains documented legacy admission. Any unsupported state stops for review with its source preserved. Later command/phase execution needs a separately prepared expectation and fresh backup. |
| U4: unsupported probes | In a separate current-target disposable fixture, test missing metadata, supported partial objects, future-version objects and malformed scalar/array/null values. Exercise disabled sheets and rejected gameplay requests. | Compare with `rules-profiles.md`: missing differs from present malformed metadata; unsupported raw values survive export/reload and rejected commands perform no gameplay writes. These synthetic probes are current-target rejection evidence, not old-world upgrade evidence. |
| U5: interrupted or failed run | On a further disposable copy, retain any real load/save failure, logs and actual persisted intermediate state. Stop on failure. | No automatic retry, rollback or successful migration is inferred. Do not clear queues or replace unsupported metadata to manufacture success. A planned interruption must identify the exact boundary before execution. |
| U6: backup restoration | Stop the target server; restore an untouched baseline backup into a separate task-owned disposable world, then start it with the exact baseline archive/core. | The baseline inventory and relationships read back correctly after reconnect. Record restored IDs/values and backup hashes. Reinstalling old code over a target-written database does not satisfy restoration. |

For U1/U3, distinguish server startup, first client load, first sheet render and
first explicit save. Capture deltas at those boundaries rather than attributing
every change to a migration. Record startup/browser errors, client identity and
which operations actually ran. Native document reads and exports need to agree;
an unverified download or successful-looking notification is insufficient.

## Verification record and next gate

Run the existing source/content-boundary checks and relevant behavioral tests
before packaging each candidate. Use installed-core checks for model evidence;
do not relabel them as U1–U6. This plan adds no new rules outcomes or runtime
behavior, so documentation validation alone is sufficient to review the plan.

The execution record must include:

- Exact source/core/archive/manifest identities and installed-file checks.
- Runtime/world/client identities, fixture creation steps and baseline snapshots.
- Each U1–U6 result as pass, fail or not run, with retained evidence paths and
  explicit deviations. Separate idle, pending and synthetic-probe observations.
- Full before/after field differences, backup/restore results, errors and remaining
  unsupported states; no fixture or failure may be silently omitted.
- The restored/stopped final runtime state and the next action on task #31.

Next, review this plan, identify/build the two internal archives and allocate the
executing task's isolated runtime before attempting U1. No native U1–U6 result or
archive checksum is supplied by this preparation. Keep #31 and the broader
[P2](https://github.com/sachamm/ballistic-asphalt/issues/35) and
[P8](https://github.com/sachamm/ballistic-asphalt/issues/41) gates open. Human/AT,
complete rules conformance, cross-device recovery and publication remain separate
requirements under the existing [release policy](releasing.md).
