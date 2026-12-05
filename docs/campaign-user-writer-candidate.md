# Bounded local paused User-store writer candidate

This prepares an unregistered native adapter over the
[selected User store](campaign-user-selection-verification.md). It is not command
admission, authenticated requester authorization, an active campaign mode or
production recovery. The caller must establish administrative selection origin
and a supported single-producer operating context. Constructing a new instance
or reloading a client does not prove old writers stopped.

## Local session and pure transitions

Use the original locally retained selection object. Construction checks current
selection; it obtains the actual selected User from native collections, not a
caller-supplied document. One session per physical storage-User/fixed flag is
retained within this loaded game/module realm, bound to its original world and
namespace. Different namespace/world choices on the same physical field refuse,
including while the original session is pending or closed. Repeated acquisition
with an already-associated genuine token returns that same session even after
its expected write made that token stale. An unknown new token must first pass
normal selection validation before association; counterfeit public scope fields
cannot join a session. Acquisition never refreshes or reopens it. Bound the local registry at sixteen
sessions and provide no eviction/reset API. Other tabs/devices/realms remain
outside this exclusion guarantee.

Only one operation per session may be in flight. Prepare/commit call the existing
pure User-store functions against that session's immutable selection. Caller
operation data are admitted/copied before any asynchronous boundary. Matching
no-op results still require fresh dependencies and return retained data without invoking a native update or consuming
a local write ID. Pure rule/input refusal also invokes no write. A stale selected
dependency closes local admission even when discovered before native invocation.

For a changing result, encode the complete intended root. Recheck the original
selection immediately before the native invocation, then call one User update of
the fixed `campaignUserStoreCandidate` text field. Local write accounting must
register a fresh bounded diagnostic ID before invoking the callback, including
reentrant drain and synchronous failure. Keep these local IDs distinct from
retained action IDs. Retain all 1,024 local write IDs with no pruning. Admission
failure before callback registration is not uncertainty and does not itself close
admission. The v1 store's sixteen Actors/four stages normally allow at most 128
changing prepare/commit writes; test the inherited ledger boundary without
fabricating extra Mechanic stages. Preserve the existing local-drain implementation/semantics
when sharing it with runtime code; historical experiment imports remain compatible.

Native completion must return the exact selected document reference (a different
object with the same UUID is insufficient), retain exact
intended text and pass the post-write used-dependency comparison. Advance the
selection only for that expected text while all other captured dependencies and
native references still agree. The old selection stays unchanged. This readset
advancement is not causal authentication: its helper alone cannot prove who
wrote those bytes. Only the writer derives the intended change from the pure
operation; it accepts no caller-supplied after-state.

## Uncertainty and drain

A thrown/rejected native invocation, undefined/wrong return, unexpected readback
or changed post-write dependency marks the registered callback uncertain and
permanently closes this local session. Even a later read showing intended text
does not reopen or retry. No automatic rollback is supplied. An exception after
a completed native write may leave the retained effect/receipt already present;
inspection and later reconciliation must distinguish that from an absent effect.

Drain closes admission immediately and waits for all callbacks registered by this
session to settle, including their returned promises and post-write checks. New
operations refuse. It supplies local pending/acknowledged/uncertain diagnostics;
acknowledged means callback fulfillment after its checks, not disk durability.
Inspection remains a separate fresh read and never mutates the session's expected
selection, clears uncertainty or authorizes a replacement resolver.
Successful acknowledgment/selection advancement after drain started must not
reopen admission. A callback awaiting its own drain is a circular wait; reentrant
drain tests observe registration without awaiting that drain inside the callback.
Unreturned asynchronous work remains outside local promise accounting.

Ordinary native updates still lack conditional expected-state writes. Dependencies
can change during native asynchronous preflight, and other writers can race or
overwrite receipts. Post-write refusal may therefore follow an applied effect.
This adapter cannot guarantee that every pre-write external change is stopped,
nor establish CAS, all-writer fencing or quiescence. Persisted admission controls,
safe barriers/handoff, full writer origins, User lifecycle/adoption, request
authorization, complete gameplay read sets, legacy conversion, archive and
accessible recovery remain open before activation.

## Prepared verification

Freeze healthy/no-op/busy/conflict/uncertainty/drain/factory cases before code.
Test callback registration before invocation and delayed/lost-result boundaries,
with no automatic second write. Native probes must separate setup/fault injection
from measured adapter calls, inspect both clients after interruption, retain raw
unknown data and restore the isolated context with explicit bookkeeping limits.
No registered caller or current alpha authority changes in this candidate.

## Implemented adapter

`module/services/campaign-user-writer.mjs` exports
`createPausedUserStoreWriter(selection)`. The frozen session provides
`prepare(operation)`, `commit(operation)`, `inspect()`, `snapshot()` and `drain()`.
Successful operations return frozen `{disposition, plan, selection}`; their
selection is the retained original for a no-op or a newly advanced token after
native completion. Inspection selects current supported data without adopting it
as the session's expected state. The shared local drain retains its historical
experiment API through identical constructor aliases.

Forty-four focused tests exercise the thirty-five prepared writer cases, seven
expected-text advancement cases, shared ledger identity/bounds and refusal to
refresh an existing session through a new genuine selection. These are adapter
and policy checks, separate from native persistence and rule-source approval.
The [native verification record](campaign-user-writer-verification.md) documents
the exact-archive cases, retained diagnostic and remaining activation gates.
