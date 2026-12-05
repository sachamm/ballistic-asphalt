# Identity-retaining campaign command store candidate

The separately reviewed implementation and actual-archive component checks are
recorded in [verification](campaign-command-store-verification.md). Native
admission and persistence integration remain open.

This prepares a separately versioned, public/paused data candidate around the
existing User-store settlement engine. It registers no writer, selector, Chat
handler or UI. Version-one readers/writers keep their current contract and refuse
the new envelope. Administrative origin, native authentication, all-writer routing,
authority conversion, adoption, safe handoff and recovery remain separate gates.

## Closed envelope and retained sequence

The exact envelope is `{version:2, kind, store, requests}` with kind
`public-campaign-command-store-candidate`. `store` is the complete existing v1
User-store value, admitted against explicit world/namespace/storage-User context.
Its entries, settlement derivation, store-wide unique bare action IDs, one-pending
limit and maximum sixteen Actors/four stages each remain unchanged. `requests`
is a dense ordinary array of at most sixty-four own-data records containing
exactly `{binding, digest}`. Binding uses the complete canonical request contract;
digest is the domain-separated `sha256-v1:` value, recomputed before verified
admission. Caller-supplied hashes never replace canonical equality or rehashing.

This candidate preserves v1's stricter store-wide bare-ID collision policy across
Actors and requesters. It does not activate requester-scoped collisions merely
because the logical request codec permits distinct keys. Each retained request
maps one-to-one to an existing pending intent or receipt, with all five nested
intent fields exactly equal. Its Actor/calendar must select that entry and its
world/namespace/physical User must match the explicit store context. No missing,
extra or repeated metadata is admitted. Requests follow declared acceptance order;
each Actor's receipt order must agree with that sequence, and any single pending
request is last. Logical lookup keys remain derivable from the complete immutable
retained bindings; no identity is pruned or rewritten.

Only a fresh revision-zero store with no intents/receipts can initialize this
envelope. Creation from existing managed v1 intent/receipt history is refused:
initial resources and declared work may remain unverified inputs, but missing
original root preconditions must never be invented. In this bounded format, accepted action
number `i` (zero-based) must retain original `expectedStoreRevision === 2*i`.
Store revision is exactly twice the number of receipts plus one for a pending
intent. There are no other mutation kinds. This is a declared sequence invariant,
not proof of who wrote it or that no intermediate external write occurred.

The total envelope has a 262,144 UTF-16-code-unit canonical text bound, including
all bindings and digests. No truncation, eviction, implicit archive or removal is
available. Admission of any pending envelope checks the prospective committed
envelope against that same total bound, including root revision digit growth.
Preparation must reserve both the intent and commit text before returning a new
pending value. Bounded counts keep root revisions at most 128; nested state/work
safe-revision checks remain those of the settlement engine.

## Structural data and verified APIs

A data-model module admits/copies/freezes closed own enumerable plain/null-proto
records and dense native arrays, validates the complete nested store and metadata
association, and checks digest syntax. Its explicitly named `*CommandStoreData`
APIs establish structural consistency only; their output is not digest-verified.
A service module provides asynchronous verified admission, canonical encoding/
decoding and pure prepare/commit transitions, recomputing every retained digest.
No native document or Foundry global is read. Crypto availability/failure refuses
verification rather than substituting a value or trusting a saved hash. Empty
envelopes have no hash to check and may verify/encode without crypto.

Copy/admit the entire input store, explicit context, incoming binding and any
internal commit guard before the first await. Caller mutation while hashing cannot
alter admitted bytes. Canonical decode requires exact full re-encoding and leaves
duplicate/reordered/escaped/whitespace/unknown-version/oversized raw text unchanged.
All entries and all hashes are verified before returning a known result; a valid
matching ID never bypasses malformed or tampered unrelated history.

Prepare accepts a bound original request. An existing global bare ID requires
full retained-binding equality, then returns pending/settled with no changes.
A new ID requires the original expected root revision, exact selected entry and
settlement preconditions, with no other pending action. Store preparation and its
new request/digest are one returned candidate value, never separate native writes.

Commit accepts that same original bound request plus a separate explicit safe
nonnegative `expectedCurrentStoreRevision` guard, excluding negative zero. It
never changes the original root revision in the binding. An unknown action
refuses; a matching pending action requires the current internal guard and moves
intent/resources/receipt together in the returned value. A matching settled
action returns its retained result unchanged even with an old valid diagnostic
guard. Malformed guards still refuse. Changed original preconditions or any other
bound field refuse reuse rather than silently replacing accepted identity.

## Persistence and lifecycle gates

These are immutable candidate transitions, not durable admission or transactions.
A native adapter must validate hook subject, current authorization, dependencies
and selected administrative scope, recheck after hashing and before writes, then
persist the complete verified envelope at the fixed explicit storage location.
The current v1 native writer/selector/review screen are not silently upgraded.
User flags deliver public request/Actor/calendar/history metadata to participants.

Physical relocation and namespace changes are refused by this version's context
binding. Future adoption/aliases must preserve original bindings and keys with
explicit checked routing or refuse replay. Archive/conversion must preserve all
deduplication evidence; this candidate stops at capacity instead. No live command
activation may treat this bounded format as the plan's completed archive policy.
Equal hashes/current records provide no authentication, historical provenance,
CAS, old-writer fence, global quiescence or private result storage.

## Prepared checks

Before implementation, freeze initial/pending/settled envelopes and canonical
texts, original bindings and independently computed hashes, and policy cases for
whole-history validation, collisions, immutable original preconditions, separate
commit guards, exact total-text headroom, unknown raw preservation, asynchronous
caller mutation and crypto failure. Independent review must approve these
expectations before source work. Node plus both actual clients replay the pure
verified candidate; native storage/authority/recovery and human/AT remain separate.
