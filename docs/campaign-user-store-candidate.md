# Paused public campaign store on a selected GM User

The [writer-origin audit](registry-writer-audit.md) excludes ownership-only Journal
authority under the tested creation permission. This prepares a pure store record
that keeps selection, exact resources, declared work and retained settlements
together in one GM User flag. It adds no native writer, active command, legacy
conversion, automatic initialization or production recovery.

## Explicit bounded record

The version-1 `public-campaign-user-store-candidate` record contains world ID,
namespace ID, complete storage User UUID, public mode, paused status, diagnostic
revision and at most sixteen Actor entries. Each entry has a world Actor UUID,
calendar ID and complete [settlement chain](campaign-settlement-candidate.md).
All nested initial resource/work bindings match that entry and the root context.
Entries are canonically ordered by ASCII Actor UUID. There are no Journal pointers
or external resource/work/receipt fragments in this record.

Pure admission requires explicit expected world/namespace/storage-User context.
It does not authenticate that context. A future adapter must select the actual
native GM User document and use the fixed `campaignUserStoreCandidate` flag;
it must not accept a player-supplied User or use a similarly named self-User flag.
All supported GM roles remain trusted administrators. The native controls support
only the tested other-GM User create/update/delete paths; they do not certify all
writer origins or exclusive full-GM access. Delivered flag data are public.
User lifecycle is part of that unresolved boundary: a demoted non-GM can edit
its own User flags. Current role/UUID checks cannot authenticate historical bytes
after demotion, self-edit and later promotion. Role changes, deletion, replacement
and manual transfer need explicit review before activation or adoption.

Require ordinary/null-prototype own enumerable data, dense native arrays, explicit
bounded ASCII identifiers, safe revisions and exact canonical stored text. Text
is bounded independently at 262,144 characters. A record may reach the text bound
before the sixteen-entry bound; refusal preserves it rather than truncating data.
Unknown/duplicate-key/noncanonical records remain raw for export/review. Nothing
is filled from legacy Actor Numbers or missing fields.

## Retained settlement transitions

Preparation and commit wrap the existing fixed-version Mechanic settlement
functions for one explicit Actor. All entries and nested history validate before
any matching return. Action IDs are unique across this complete store, including
receipts and pending intent: reuse on another Actor refuses. Requester metadata
and intent contents remain bound to the retained action, without proving actual
requester authentication. No command or conformance claim follows.

There is at most one pending intent across the store. A new action on any Actor
waits for it; a matching pending retry or earlier settled retry returns retained
data without clearing it. Matching settled prepare/commit and pending prepare
are no-ops even with a valid stale expected store revision. Validate that revision
and complete context first. Both earlier settled prepare and commit preserve
another Actor's pending entry. Pending commit is a new state change and requires the
current expected store revision. New preparation/commit increments root revision
once each, in addition to the nested effect's defined revision changes.
An admitted pending prepare retry at root maximum-minus-one remains a no-op;
its matching commit can reach maximum, after which settled retries still work.

Preparation needs room for both root increments and for the prospective committed
text, not just pending text. Every admitted pending store must be committable
under the unchanged record: one safe increment and the committed text must fit.
Prospective commit is calculated purely for validation; no resource effect occurs
until commit moves the retained plan into receipts. Text-headroom refusal applies
both to new preparation and to admission of an already-pending stored record.
A missing/changed actor,
stale new operation, exhausted receipt capacity or unsupported data changes nothing.
No enrollment, deletion, reset, pruning or compaction transition is provided.

The global pending restriction preserves reserved commit headroom within this
pure transition set. It is not a world pause, lock, CAS or old-worker barrier.
External edits and concurrent/native writers still need explicit reconciliation.
Changing planner, nested definition or numeric semantics requires a new supported
record version; retain unavailable historical semantics raw for review.

## Evidence before activation

Freeze complete initial/pending/settled store fixtures and operation, cross-Actor,
headroom, text, identity and typed-data boundaries before implementation. Then
test actual GM User flag persistence, owner rejection and source/archive equality
with disposable controller/Actor records. No original User flags should be changed
merely for harness convenience. Native write admission, full reader/writer routing,
barrier/recovery, manual adoption, archive/conversion and accessible projections
remain separate required work. Existing alpha Actor authority stays active.

The [bounded implementation/native record](campaign-user-store-verification.md)
retains exact-limit storage and explicit authority/lifecycle limits.
