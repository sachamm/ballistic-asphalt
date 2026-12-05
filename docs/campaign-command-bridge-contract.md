# Explicit native campaign request bridge candidate

Implementation and actual server-hook observations are recorded in
[verification](campaign-command-bridge-verification.md).

Task #44 is a bounded child of P2 tracking #35. Connect a deliberately attached
candidate to Foundry's native `createChatMessage(message, options, userId)` hook
and the checked coordinator. Importing the module and ordinary system startup
must register nothing. No setting/menu, Actor mirror, authority selection/adoption
or production workflow is activated. The administrator still supplies the checked
storage selection; a forwarded player's choice cannot select authority.

## Fixed transport and native subject

Use only `flags.ballistic-asphalt.campaignCommandRequestCandidate` as incoming
request data. The value is the existing closed Mechanic request object, with no
transport wrapper, requester/author field or alternate legacy flag. Missing
`undefined` means unrelated Chat and is ignored; other present invalid values
are refused by existing strict admission. Never inspect author, content, speaker,
whisper or payload User data to choose a subject. Pass the third native hook
`userId` unchanged to the coordinator. Copying/admission must run synchronously
before the first asynchronous boundary, so later flag mutation cannot redirect it.

Only canonical current root world ChatMessage documents from the captured game's
message collection are eligible: matching native ID/UUID/document type and no
parent/pack. Ignore clone/foreign/embedded/compendium callbacks without processing.
The native callback is the trusted entry point in supported clients. Manually
calling Hooks or executing untrusted code in the resolver client does not acquire
server authentication. Synthetic direct-handler tests and actual server-delivered
hook observations must be reported separately.

## Registration and local lifecycle

Create/retrieve the coordinator through its existing factory. Associate one bridge
with that retained coordinator; repeat factory calls return the same object and
never register another handler or reopen admission. A new bridge requires a
current genuine selected context, open coordinator and native Hooks on/off API.
Retrieval through a known alias does not refresh anything. External changes can
still stale the coordinator's own retained selection; resolve must refuse rather
than silently adopt the caller's newer read. Capture the exact game and Hooks
registry used at attachment. Game-instance replacement closes/detaches the old
bridge instead of processing another world's callback.
Game replacement is detected on callback or retrieval through the old factory
alias; there is no spontaneous watcher. A stale known selection with a retained
coordinator but no bridge refuses before registering a new listener.

Register each present scoped request's local lifetime before invoking coordinator
admission, including reentrant drain inside hashing. Keep a bounded technical
attempt counter with limit 1,024, a Set of unfinished lifetimes, settlement/refusal
counts and one last-completed diagnostic. The last record contains message UUID,
settled/refused disposition, a bounded own-data error code when available and
failure type; no full result, saved store, raw error, user prose or request is
retained in diagnostics. A diagnostic code must be an own data string matching
`[a-z][a-z0-9-]{0,63}` and one of the explicitly prepared known-code literals.
Nonstring/overlong/prose-like/unrecognized codes are omitted. Reflection failure,
including a throwing Proxy descriptor trap, is handled and cannot strand a job.
Do not invoke an error-code getter; unknown/falsy errors
still produce a handled refusal. These are ephemeral diagnostics, not deduplication,
authorized result retrieval or durable evidence. Snapshots are detached/frozen.
Snapshot fields are exactly version, admission, attached, attempts, pending,
settled, refused, capacityReached, lastCompleted and coordinator. Pending is a
count, not document data; coordinator is its existing diagnostic snapshot.
LastCompleted contains only messageUuid, disposition, code and failureType. It
follows actual completion order: an older held job can finish after a newer busy
refusal. Each admitted attempt increments exactly one settled/refused count when
it completes, independent of ordering; pending plus both counts equals attempts.

No new Chat status/content, User flag, Actor or other document is written by the
bridge itself. Native hook dispatch does not await asynchronous listeners, so
the handler must own/handle its promise; no failure becomes an unhandled rejection.
The existing coordinator rejects concurrent requests as busy. Exact later retries
and changed/rebound identities follow its existing saved-store policy, with new
subject admission for every explicit callback. The bridge adds no replay scan,
startup resumption, queue, message-ID authentication or background retry.

`drain()` synchronously marks the bridge closed, detaches its listener from the
captured registry, and closes the coordinator. A retained promise waits for all
registered hook lifetimes and coordinator drain. Reentrant invocation can retain
that promise; awaiting it from its own registered job would be circular and is
unsupported. A captured old callback invoked after closure does no work. Repeated
drains and factory retrieval cannot reattach/reset. If an operation closes the
coordinator, the bridge also detaches and joins its work without awaiting itself.
The 1,025th scoped attempt closes/drains before processing it; it is not an
admitted attempt and does not increment the bounded settlement/refusal counters.
Capacity closure remains visible in snapshot metadata. No automatic rollover or
discard of unresolved work is permitted.
Publish the retained drain promise before invoking native teardown, so even
reentry from `Hooks.off` returns the same promise and detaches once. An injected
teardown exception still closes the coordinator and joins registered jobs before
the retained promise rejects with that original value. The bridge stays closed;
if removal failed, attached remains true and its retained callback is inert.
Automatic paths handle that rejection without replacing the request outcome.
Every canonical present scoped attempt counts, including malformed/unauthorized
input. Unrelated or noncanonical callbacks do not count. Test the capacity event
with a first job still held and ensure drain waits for it. This intentional local
availability limit can be exhausted by invalid scoped messages; it is not sender
authentication, adversarial availability protection or server rate control.

Initial malformed/unauthorized/crypto or subject-drift refusals can leave an open
current coordinator/listener for a later explicit request under its reviewed
policy. Failure after successful prepare or native uncertainty closes/detaches.
An already-started commit may verify settled while drain waits, with admission
remaining closed. Pending/settled readback never becomes confirmed absence merely
because a hook job refuses. Local completion supplies no global quiescence,
durable closure, fencing, administrative adoption or recovery authorization.

## Prepared evidence

Freeze fixed transport, native principal, canonical-message, duplicate/concurrent,
registration/teardown/capacity and failure expectations before source. Reuse checked
full initial/pending/settled envelope texts and original request binding/digest;
unit-only counterfeit/direct-hook calls cannot count as native authentication.
Native tests must cover actual owner request, GM request with owner author, owner
attempting GM authorship (record actual server normalization), duplicate/reuse,
and held admission/prepare/commit/teardown. Compare complete stored bytes on both
clients, record all callback IDs, native writes and temporary documents, and
restore original-world state with disclosed bookkeeping exceptions only.
Independent source/artifact review, required checks and Repository CI precede
integration. The parent P2/production/privacy/recovery and human/AT gates stay open.

Source review reproduced teardown reentry before the retained drain was published.
Three additional regression cases separately pin descriptor-triggered drain,
throwing teardown while admission is held, and one-detach/same-promise reentry.
The missing-subject case must omit the third hook argument rather than pass an
unknown ID. These corrections are separate from the original 53-case preparation.
