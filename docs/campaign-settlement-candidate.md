# Paused campaign settlement intent and receipt candidate

This proposed pure record links the [resource snapshot](campaign-state-verification.md),
[declared work history](campaign-work-verification.md) and independently checked
[Mechanic stage planner](mechanic-stage-planner.md). It introduces no live command,
trusted registry, authenticated request, legacy conversion or private storage.

## Retained chain

The explicit version-1 `campaign-settlement-candidate` envelope contains an
initial snapshot/work pair, ordered receipts and one pending intent or `null`.
Each action retains a bounded ID, declared requester ID, period ID and expected
resource/work revisions. The whole record is bound to the supplied
world/namespace/Actor and calendar context through its initial records.
Requester equality checks metadata; authentication remains an adapter obligation.
Within this record an action ID cannot be reused by another requester or payload.

Each pending/receipt entry also retains the complete deterministic Mechanic
plan. Admission reconstructs the chain from its initial pair, recomputes each
recorded plan under this fixed candidate version and requires exact typed data
agreement before advancing. Receipt order is history, never sorted. Derived
current resources/work are exposed separately, without redundant persisted
current copies. Unknown versions and noncanonical/duplicate-key raw text refuse
without repair. This fixed version has no replay under future semantics.
Changing planner, definition or numeric semantics requires a new envelope version;
retain old raw records for review when their recorded semantics are unavailable.
Exact typed plan validation rejects negative-zero aliases, extra/hidden/symbol
fields, accessors, custom prototypes and sparse arrays before serialization.
Duplicated action IDs, reordered/missing-prefix chains, stale pending bases and
tampered later entries refuse full admission, even for an earlier matching retry.

Preparing a new intent checks the complete record/context, explicit action
metadata, expected revisions and referenced eligible period. It retains pending
intent/plan while leaving resources and history unchanged. Only one pending
entry is allowed. A distinct action waits for its resolution; it cannot replace
or clear uncertain work. An identical pending or settled retry returns the
retained record/result without recalculating an award against the current stage.
Different content under an existing action ID refuses. Validate all input and
retained history before any matching-ID return.
Returning an earlier settled action while a distinct action is pending preserves
that pending entry; the older retry cannot clear or commit it.

Commit requires the exact retained pending action. It advances both revisions,
applies only the planner's Mechanic level/exact-dollar credit and consumed
period accounting labels, appends the retained plan as a receipt and clears
pending. Other resources, skill balances, chronology, issuer and intervals stay
unchanged. A settled matching commit is a no-op. New work registration and other
resource changes need future explicit transitions; this candidate cannot mutate
the immutable initial pair to conceal historical effects.

Capacity is four receipts, covering this candidate's four next-level stages;
there is no pruning/deletion/compaction API or skill-reset transition.
Preparation checks capacity and both safe revision increments before retaining
intent. Matching retained retries still work at capacity. The canonical text
limit is 4 MiB of JavaScript string length. All admitted data are explicit own
enumerable data, detached and frozen. No ambient clock/randomness is used.

## Persistence evidence to collect

Prepare literal initial/pending/settled projections and retry/conflict cases
before implementation. Then package a clean reviewed commit and test actual
public Journal text in both GM/player clients. Intent must survive reload before
any resource change. Commit will write the full derived effect and receipt in one
flag text through one native update. Inject cancellation and an exception after
the native response, then inspect persisted data before any explicit retry.

These observations can establish only the tested single-document behavior.
They cannot establish CAS, disk durability, authenticated history, old-worker
quiescence, all-writer routing, erased-history detection, private storage or
production recovery. A paused data label is not a barrier. Current Actor
authority and the active command path remain unchanged. Corrections, archive,
conversion, service authentication/selection and accessible recovery remain open.
