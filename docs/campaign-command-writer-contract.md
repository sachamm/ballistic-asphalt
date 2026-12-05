# Bounded identity-retaining native writer candidate

Implementation and actual-archive fault observations are recorded in
[verification](campaign-command-writer-verification.md). The adapter remains
unregistered; admission and authority gates below remain open.

This prepares an unregistered adapter for the [verified v2 selection](campaign-command-selection-verification.md)
and [complete request store](campaign-command-store-verification.md). It adds no
command admission, administrative adoption, authority conversion or active writer.
The caller still owes authentic GM choice origin and a supported single-producer
operating context. A local session or reload cannot prove other workers stopped.

## Session and original request

Use only genuine locally retained v2 selections. Keep a separate bounded registry
for this adapter's fixed `campaignCommandStoreCandidate` flag: one session per
physical User within the loaded game/module realm, bound to original namespace/
world. Associated genuine handles reacquire the same session without refreshing
or reopening it. Unknown new handles must pass freshness before association;
counterfeit/v1 tokens refuse. Different namespace/world aliases refuse even while
the original session is pending/closed. Retain at most sixteen sessions, with no
eviction/reset. The existing v1 registry/flag stays separate and unchanged; neither
registry excludes another tab/device or active alpha resource writers.

The frozen session exposes `prepare(binding)`, `commit(binding)`, `inspect()`,
`snapshot()` and `drain()`. Both operations accept the same complete original
binding. The adapter derives commit's separate current guard from its immutable
selected root; clients do not rewrite original preconditions after preparation.
No caller after-state, document, flag path, hash shortcut or internal commit guard
is accepted. Copy/admit caller binding synchronously through the verified transition
before its first await. Allow only one operation in flight, including hashing.

Before a native write, await the verified pure transition and canonical encoding,
then recheck current selection after all asynchronous work and immediately before
local callback registration. Known no-ops still pass freshness, consume no write ID
and return retained binding/digest/plan. Invalid input or crypto failure before a
native callback invokes no update and does not itself create uncertainty. An
observed stale native dependency closes local admission, including on a no-op.
Drain begun during pre-write hashing must prevent any later callback registration
or successful no-op return; it need not wait for pure unregistered computation
that is unable to invoke a write after closure.

For a changing result, register the fresh `write-N` diagnostic ID in the existing
unchanged `LocalWriteDrain` before one actual User update of the fixed flag. Derive
the entire envelope from the verified transition; intent/resources/receipt identity
must never be separate native writes. Retain all 1,024 local IDs without pruning;
pre-registration rejection consumes none. The bounded sixty-four actions normally
allow at most 128 changing writes, so ledger-limit tests must not invent extra
Mechanic stages. Preserve the v1 writer/shared drain's behavior and aliases.

## Verified expected-text advancement

Add asynchronous `advanceCommandStoreSelection(selection, expectedText)` to the
v2 selector. Only a genuine original token may advance. Capture current native
relationships and canonical structural data; require exact primitive expected
text and all other prior dependencies/references unchanged. Verify every new
retained digest, then recapture exact expected text and dependencies again before
issuing a new token. Caller mutation cannot alter captured data during hashing.
The old selection stays unchanged and becomes stale after the expected write.
No mutation is performed by this helper. It cannot authenticate who wrote equal
bytes or independently prove a causal relationship to this writer.

The callback must receive the exact native selected User reference from update;
undefined, another object with the same UUID or other completion values refuse.
After completion, await expected-text advancement and associate the new token
with the same session. Keep the post-write digest/recheck promise inside the
registered callback so drain waits for it. The session's original selected scope
and fixed field never change. Inspection runs fresh verified read-only selection
and never refreshes expected state or clears a closed/uncertain session.

## Uncertainty and limits

A registered callback's throw/rejection, bad native return, unexpected text,
post-write crypto failure or changed native dependency marks that callback
uncertain and permanently closes the local session. An intended pending/settled
record may already exist. Do not automatically retry, roll back, reopen or treat
a later matching read as an acknowledgment. Fresh factory acquisition cannot
reset the retained session. No durable uncertainty record or restart protocol is
created by this local accounting.

Drain closes immediately and waits for every registered returned promise,
including post-write digest verification. A successful callback after drain may
advance its selection and become acknowledged without reopening admission.
Reentrant drain may observe registration but must not await itself inside that
callback. Unreturned work, old native callbacks in other realms and unrelated
writers remain outside local accounting. Native asynchronous preflight still
allows races between checks and application; later refusal can follow an effect.
There is no CAS, global fence, rollback, drained-world proof or private storage.

Public metadata remains public. Native requester authentication/authorization,
administrative lifecycle/adoption, all-writer routing, full gameplay dependencies,
v1 conversion/archive, safe handoff/durable recovery and accessible recovery UI
remain gates before activation. Existing alpha authority is unchanged.

## Prepared checks

Freeze healthy/no-op/busy/factory/drain/uncertainty expectations and full original
binding/text/hash literals before code. Cover hashing before invocation, after
native acknowledgment and during advancement, preserving original preconditions,
known mismatches, closure before registration, copied callers and all used native
changes. Independent reviews approve fixtures, source and actual-archive evidence
separately. Native probes distinguish setup/injected writes from adapter calls,
inspect both clients after interruption and retain uncertain/raw states without
inventing authentication, durable barriers or completed recovery.
