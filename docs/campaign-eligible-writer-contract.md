# Eligibility-guarded complete-request writer candidate

Implementation and scoped archive evidence are recorded in the
[verification record](campaign-eligible-writer-verification.md).

Extend the unregistered [native writer](campaign-command-writer-contract.md) with
the separately prepared [requester eligibility](campaign-request-admission-contract.md)
token. Register no production hook, handler, administrative selection or active
campaign authority. Existing declared-binding operations remain available to their
trusted experimental callers with unchanged behavior. Future production admission
must use the guarded path and satisfy the other authority/adoption/recovery gates;
this extension alone does not make all writers safe or authenticated.

## Guarded operations

Add `prepareEligible(admission)` and `commitEligible(admission)` to the same
frozen local session and existing physical-flag registry. They use the same busy,
closed, drain and retained-ID accounting as `prepare(binding)` / `commit(binding)`.
Do not create a parallel session, reset, alternate flag or caller callback.
Require an original private eligibility token bound to the session's exact current
selection, and obtain the binding only after validation. A plain binding, clone,
another selected token or missing argument refuses; it never falls back to the
declared path. Invalid tokens consume no native call/write ID and do not by
themselves close an otherwise current session. An observed stale dependency closes
local admission. Closed/busy checks retain precedence over new operation work.

Check the token at operation entry and after all awaited pure transition/encoding
work, before either a successful no-op or native callback registration. Retain the
original binding/digest and expected client revisions throughout preparation and
commit; derive commit's current root guard internally as before. Pure transition
legality and exact retained matching remain required in addition to eligibility.
Unknown input, malformed tokens and crypto failures before native registration
produce no update or uncertainty. Drain during unregistered hashing prevents later
registration or a successful no-op without reopening the session.

For changing results, register before the one derived fixed-flag User update.
Native return must still be the exact selected User. Keep subject validation,
verified expected-text advancement and issuance of the next eligibility token
inside that same registered callback. A post-write subject, ownership, context,
crypto or readback failure is locally uncertain and sticky closed even when the
intended pending/settled text exists. Never retry, roll back or reopen automatically.
Drain waits for this returned post-write work. Valid completion after drain may
acknowledge without reopening admission.

Successful guarded results add `admission` to the existing immutable result. On
an unchanged known result this is the same current token and selection. On a
changing result it is a new token associated with the returned advanced selection;
only then update the writer's retained selection/association. Callers pass this
returned token to commit; using the pre-prepare token against the new selection
refuses. Declared operation result shapes and all v1 behavior remain unchanged.
Guarded and declared calls share one concurrency/closure boundary; the continued
declared API is an explicit trusted-caller limit, not an authorization bypass
promoted as a production interface.
Declared preparation may also return the current selection for fresh eligibility
admission followed by guarded commit in this same session. Its old pre-prepare
token refuses; the fresh token cannot reset any closed state.

## Eligibility advancement through the expected write

Add asynchronous `advanceCampaignRequestAdmission(admission, expectedText)`.
Require a genuine retained admission. The caller cannot provide a replacement
subject, request, selection, digest or after-state. Preserve the original binding
and digest; those immutable bytes have already been hashed.

Before any post-write hash await, capture and compare the current canonical
subject/reference/exact role and Driver permission against that token. This
internal check must not require the old raw store text to remain current: the
expected write deliberately changed it. Split internal subject capture from the
ordinary selection-freshness wrapper without exporting a skip-check option.
Missing/replaced/malformed subject or permission loss refuses as stale. The
internal capture must independently validate the current root Driver identity
and strict own-data ownership without invoking accessors, and compare its exact
reference and full ownership inputs with the retained capture. Previously valid
ownership cannot be assumed safe after native completion. The
existing asynchronous `advanceCommandStoreSelection(originalSelection,
expectedText)` then verifies exact expected current text, every retained request
digest and unchanged nontext native dependencies before/after hashing. It checks
all selected Actors/ownership/Users, game/controller/context and physical storage.

After that await, run full ordinary subject/permission capture against the
returned genuine advanced selection and require the original subject reference
and exact role again. Return a frozen `{admission, selection}` with a newly retained
deeply frozen eligibility token. No native references escape. If anything fails,
do not issue the new token or mutate the old token/selection. Selector/digest
failures remain distinguishable; subject-capture failures use
`request-admission-stale`. Crypto rejection, including falsy values, propagates.
No new selector token-comparison API or arbitrary rebase selection is needed.

This is verified expected-byte advancement, not proof that this writer caused the
bytes. Restored native values/references can hide intervening changes. The helper
performs no write, marks no durable status and cannot establish administrative
origin, global quiescence, CAS/fencing or historical authentication. It does not
authorize result retrieval or turn unverified declared work into actual provenance.

## Prepared verification

Freeze original owner binding/digest and complete pending/settled texts by rebinding
only the earlier approved synthetic request identities; preserve all original
work/state/plan outcomes. Cover healthy two-write workflow, exact known no-ops,
invalid/foreign/old tokens, shared busy/registry behavior, entry/pre-encoding/
post-encoding/default-owner role/ref changes, native response faults, immediate
post-native and held post-write digest failures, drains and callback accounting.
Include same-role canonical default-owner replacement while post-write hashing is
held, separately from role changes; this must reach the new after-await subject
reference check without an explicit ownership key exposing it to selection.
Independent reviewers approve fixtures before source and separately review source
and installed-archive evidence. Preserve all existing selector/writer/admission/v1
regressions. Native probes separate fixture/injected writes from adapter requests,
reconnect both clients, retain uncertain raw text and disclose encounter-only
bookkeeping. No live production campaign or private data is activated.
