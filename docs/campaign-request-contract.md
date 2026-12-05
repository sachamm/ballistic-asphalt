# Canonical campaign request identity candidate

The pure implementation and bounded actual-archive replay are recorded in the
[component verification](campaign-request-verification.md). Persistence and native
admission gates below remain open.

This prepares a pure request codec, declared-subject binding and deterministic
digest for one candidate Mechanic-stage command. It registers no Chat handler,
authenticates no sender, authorizes no Actor access and activates no writer.
Native callers must obtain requester identity from the authenticated Foundry hook
context, check current authority/ownership and complete dependencies, and recheck
those dependencies after asynchronous work. A claimed author or payload User ID
cannot replace that context. Existing Alpha commands remain unchanged.

## Closed request and declared binding

The incoming version-one data record contains exactly `version`, `action`, `id`,
`worldId`, `namespaceId`, `storageUserUuid`, `actorUuid`, `calendarId`,
`expectedStoreRevision` and `payload`. The action is exactly `mechanicStage`.
Payload contains only `periodId`, `expectedStateRevision` and
`expectedWorkRevision`. An incoming requester/author/User field is an error.

IDs for action and period use the settlement candidate's 1–128 ASCII letter,
digit, underscore/hyphen domain, beginning with a letter/digit. World, namespace
and calendar use the corresponding 1–64 domain. Require complete world Actor and
User UUIDs with sixteen-character alphanumeric IDs. All three expected revisions
are explicit safe nonnegative integers, excluding negative zero. Accept only own
enumerable data in ordinary/null-prototype records; reject extras, symbols,
accessors, inherited shapes, arrays, coercion and missing defaults. Copy/freeze
both levels before returning.

A separate caller-supplied subject ID creates a version-one binding:
`{version, kind, requesterId, request}`, with kind
`bound-campaign-request-candidate`. The subject is the bare sixteen-character
alphanumeric native `User.id`, not a UUID. This is a declared binding, not evidence of
authentication. A decoded saved binding likewise cannot prove who wrote it.
Expose that boundary in API comments and verification; a format-valid claim is
not a permission decision or authenticated historical record.

The text codec encodes/decodes that bound envelope; it does not introduce a second
incoming-request transport format. Encode in the stated field order as exact
canonical JSON, with a 4,096 UTF-16
code-unit technical text bound and no truncation. Decode only exact re-encoding:
whitespace, reordered raw keys, escaped aliases and duplicate keys refuse without
rewriting the supplied text. Object admission may accept a different own-key order
and produce the same canonical value. Entire records are admitted before any
known-request return, including malformed unused fields.

## Identity, matching and digest

The logical lookup key is the canonical JSON array
`[worldId, namespaceId, requesterId, id]`. This scopes an action
ID to a declared logical campaign domain and requester. Different requesters can
have distinct keys for the same bare ID. Actor and calendar remain bound request
data: changing either under a retained key is reuse, not another target for that
action. A caller attempting retrieval/comparison of one specific retained record
must not receive it under a different subject merely by knowing its ID.
These refusals provide no confidentiality: bindings in the declared public User
store deliver requester, Actor, calendar and history metadata to participants.

The physical storage User remains in the complete request/digest, but not the
logical key. Changing storage under the same logical action therefore conflicts
with its retained bytes rather than creating a fresh key. A key alone does not
prove namespace continuity, global deduplication or correct storage adoption.
Relocation must retain original bindings and keys, with explicitly checked
lookup/routing aliases or replay refusal; it must not rewrite old request bytes
as new effects. This later history/adoption policy remains a versioned gate.

Comparison of a specific retained binding fully admits both records and requires
all canonical bytes equal. A changed subject, action/version, scope, Actor,
calendar, period or any expected revision refuses matching/retrieval. Return an
immutable admitted retained value only after complete equality. Never accept a
caller-provided digest in place of those bytes or trust one malformed side because
IDs match. The pure comparison is not an authorization endpoint.

The asynchronous digest helper hashes UTF-8 bytes of the exact prefix
`ballistic-asphalt/campaign-request/v1\n` followed by canonical bound JSON using
SHA-256. Its result is `sha256-v1:` followed by sixty-four lowercase hex digits.
Every field, including expected store revision and subject, participates. Admit,
copy and encode before the first await so caller mutation while native crypto is
pending cannot change the claimed request. Hashing neither rereads documents nor
supplies freshness, cryptographic sender authentication, a write barrier or CAS.
Unavailable/rejected native crypto or an unsupported digest result must refuse;
do not substitute an empty digest, cached result or weaker checksum.

## Persistence integration gate

The current User-store v1 retains a five-field intent; it does not retain this
complete request, calendar or expected store revision. Its known-action handling
also permits stale diagnostic root revisions. Do not silently reinterpret those
records as these stronger identities. Full canonical request/digest retention and
matching require a separately versioned store contract, reserved commit/text
headroom and explicit legacy handling before a command uses this codec.
User-store v1 also enforces globally unique bare action IDs. Requester-scoped
lookup keys do not silently relax that invariant: the new store version must
choose and preserve its collision/legacy policy explicitly before activation.

Prepare, internal commit and retrieval retain the original client preconditions
unchanged. The adapter's current commit-revision guard is separate phase state;
it must not ask a client to change the original expected store revision under
the same ID merely because preparation advanced the root.

That later adapter must bind the native hook subject, validate current Actor
authorization and selected public-mode scope, persist accepted identity before
effects and authorize result retrieval. It must preserve deduplication through
reload/archive, all used dependencies, durable uncertainty, safe handoff and
conversion. The existing combat-intent context is encounter/scene/phase-specific;
do not fabricate it for a campaign request. No new profile or rule outcome is
established by the request format.

## Prepared verification

Freeze complete object/text/key/digest literals before implementation. Independent
review recomputes the prefix/UTF-8 hash and exact field coverage without using the
future codec. Exercise known-key mismatches, malformed retained/incoming sides,
raw preservation, deep freezing, absence of getters/coercion and mutation during
a held digest. Replay pure vectors in Node and both actual clients, distinguishing
format-valid foreign subject claims from real authentication. No human/AT,
authority, recovery or native write claim follows from those component checks.
