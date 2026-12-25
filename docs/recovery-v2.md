# Recovery rehearsal v2 (lab experiment)

**This is lab evidence, not the product design.** The two modules here run only
under Node, with synthetic public data. They are not registered with Foundry,
not imported by `module/` and not part of the install archive. A test in
`tests/recovery-v2.test.mjs` fails if runtime code starts importing them.

The product recovers differently. Since December 22, 2026 the
[system implementation plan](planning/system-implementation.md) rules that a
general journal, archive or replay service is not planned. Runtime code rolls
first, validates synchronously and makes one atomic document update that
carries an idempotency marker, on the active GM's single queue (see
[architecture](architecture.md#trust-boundary)). The experiment is kept because
it shows, in about 340 lines, the checks that approach relies on, and because
the movement comparison in #95 composes with it.

Written on December 16, 2026 under issue #35 and landed on December 24. It
leaves the [v1 inspection experiment](replay-state-inspection.md) unchanged.

## What the experiment shows, and where the product does the same

| Experiment | Runtime counterpart on `main` |
| --- | --- |
| A plan holds the dice already rolled and each effect's absolute value. | Hit records keep the inputs and dice before the first effect (`module/services/hit-store.mjs`). |
| Each effect is saved together with its receipt in the same row. | Each hit step is one `document.update` with its marker (`module/services/component-hits.mjs`). |
| A repeated step with a receipt changes nothing. | A step whose marker is present is skipped on retry; a funds entry with a known id is a no-op. |
| After an interruption, nothing continues without an explicit `reconcile`. | An interrupted hit stays pending until the GM advances again; interrupted commands are not resumed. |
| One serialized resolver, with authorization checked on every call. | The active GM's queue (`serialGM`), with the requester Foundry reports. |

The experiment also models things the product decided **not** to build: a
separate checkpoint record per effect, a persistent request ledger with
reserved action IDs, and inspection that distrusts saved history. Do not copy
those into runtime code without the evidence the plan asks for.

## Plan and receipt replay

Run `node --test tests/recovery-v2.test.mjs` with Node 22 or newer. The code is
`experiments/architecture/recovery-v2.mjs`.

`prepareRecovery` takes a scope (world, authority incarnation, encounter,
requester and action ID), an intent, the initial snapshots, the ordered absolute
effects, the recorded random transcript and the result. It returns a frozen
plan. Pass the same independently kept plan to inspect or resume: the whole
canonical plan is compared with the fixture's saved copy. A receipt carries the
length-framed scope, the SHA-256 of the plan, the effect's position and its
target. Every initial entry is validated, including a dependency no effect
changes. The caller decides what the snapshots mean and whether they are
complete.

`createRecoveryStore` makes a new single-plan fixture. `runRecovery` marks it
applying before the first effect. Each row replacement saves the value with its
receipt and advances a revision count. Only the next effect may be ahead of the
checkpoint. Inspection counts receipts across rows, rebuilds that many steps in
plan order and checks each row's receipts and latest value. The revision count
catches a lost receipt even when the value did not change.

A fault callback can interrupt before or after a write, and before a checkpoint
or the final save. Reload the JSON fixture and call `inspectRecovery` to see
how many effects are proven. A fixture stopped while applying continues only
with `reconcile: true`. Evidence it cannot explain keeps it stopped.

Assumptions: one serialized writer and atomic row replacement. Not modelled:
concurrent writers, a rollback of all evidence together, forged history,
creation and deletion, and any Foundry document. The experiment never rolls
dice or updates a game document.

## Request reservation and a recorded draw

Run `node --test tests/reservations-v2.test.mjs`. The code is
`experiments/architecture/reservations-v2.mjs`.

`openReservations(context, authorize, snapshot?)` models one serialized
resolver for one world, authority incarnation and encounter. A tab connects
with `client(requester)` and calls `discover()` before anything else. Every
call checks the authorization callback again, and a failed call requires a new
discovery.

A requester reserves an action ID against a step, subject and entitlement, then
supplies the intent and the dependency snapshot. Repeating the same reservation
or submission returns the current state. Only an explicit retirement before the
draw frees the obligation, and the retired ID stays taken. `snapshot()` returns
JSON that a new resolver reopens after every old client is gone; the event log
is bounded and validated on reload.

The single named draw records the request and its integer domain before it
calls the synthetic observation callback. A missing or invalid result stops
that attempt for good: the draw is never repeated. A known result stays
readable even when the dependencies have since changed. After a fresh check,
`inputs` returns the data `prepareRecovery` needs. Reading it does not
authorize execution.

Assumptions: trusted requester identities, one obligation per entitlement,
trusted atomic appends and no rollback. No lock across processes, native
identity, adjudication or storage proof is implied.

## Parts of the December 16 work that were not landed

The local branch also held four filesystem experiments (`disk-head`,
`disk-recovery`, `disk-sequence`, `disk-upgrade`) and a manual GM handoff
rehearsal (`manual-handoff`), with their tests. They are left out on purpose;
issue #35 records the commit and the reasons. In short:

- The filesystem experiments fence writers by creating a directory exclusively
  and keep a hash-chained witness outside the world folder. A Foundry client is
  a browser: it has neither facility, and Foundry has no conditional write.
  They also guard against edited or rolled-back history, which the trusted-code
  ruling excludes. Their archive and offline-upgrade steps serve a journal the
  plan no longer includes.
- The handoff rehearsal reads every document back after each write, asks an
  operator for proof that every other session is excluded, and ignores the
  update's return value. The product trusts the return value, reads nothing
  back and documents one responding GM client instead of a handoff proof.

What those experiments established is kept as these documented limits: no
transaction across documents, no compare-and-set, one responding GM client, and
no automatic takeover by another GM.
