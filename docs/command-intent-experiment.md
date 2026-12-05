# Immutable command-intent binding experiment

This isolated P0/P2 foundation candidate binds a copied command to a requester
namespace and content digest. It neither admits nor executes gameplay. Keep it
under `experiments/architecture`, outside runtime registration and install
archives. Existing ChatMessage requests, message-ID suppression, journals and
sequential gameplay writes remain unchanged.

The [write-barrier audit](recovery-write-barriers.md) still applies: a hash,
revision-shaped field or resolver generation is not authentication, a distributed
lock, an expected-state comparison or a drained-write barrier. No persistence,
durable deduplication, recovery or private-storage acceptance follows from this
experiment. Use public synthetic fixture data only.

## Candidate input and requester boundary

The proposed version-one command has exactly `version`, `id`, `action`, `profile`,
`context` and `payload`. Version is 1 and profile is `legacy-alpha-unverified`.
Action is a bounded opaque identifier, not an execution lookup or proof that an
action is implemented, legal or authorized. Payload is an inert data record; its
command-specific schema/normalization and legality remain the caller's separate
responsibility. No unknown root/context field may be silently discarded.
This is experimental format/domain version 1 with a fixed profile label, not
production command-schema version, profileVersion, equipmentVersion or optional
rule selections. It does not bind the complete `system.rules` context. Future
runtime integration needs an explicit complete context/version contract; an
unsupported format or profile label rejects rather than becoming a valid variant.

Context has exactly `worldId`, `encounterId`, `sceneId`, `turn`, `phase`,
`actorUuid`, `tokenUuid` and `readSetDigest`. World/encounter/scene identifiers are
required. Turn is a positive safe integer and phase is an integer from 1 to 5.
Actor/Token UUID-shaped strings can independently be null for commands that do
not use them. This does not validate UUID grammar, canonical document identity,
association, permissions or applicability. The read-set digest is a required
lowercase 64-digit hexadecimal string supplied by the caller; its syntax/binding
does not prove that a complete, current or authentic dependency set was captured.

The authenticated requester ID is a separate argument, never selected from a
claimed author/requester field in the command. A future native adapter must
obtain it from its verified authenticated hook context. This pure helper cannot
authenticate a string or establish that its caller used that context correctly.
Payload keys resembling author/requester IDs remain inert bound data and grant
no authority. Unknown root fields with those names reject.

Candidate identifier policy is explicit: command ID/action use
`^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$`; requester/world/encounter/scene IDs use
`^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`. Non-null actor/token strings use
`^[A-Za-z][A-Za-z0-9._:-]{0,255}$`. These are prototype transport bounds, not a
source rule or comprehensive Foundry UUID grammar. Check primitive string types
and lengths before regex/coercion; do not trim or normalize identities.

## Copied and normalized data

Copy and validate the complete input synchronously before the first digest await.
The closed copy must retain no mutable alias to caller data. Ordinary and
null-prototype records with own enumerable data properties are normalized to
ordinary records; key order is irrelevant. Ordinary dense arrays retain order.
Canonical object keys use ECMAScript UTF-16 code-unit ordering. Do not apply
Unicode normalization; canonically equivalent Unicode spellings remain distinct
data unless an action-specific caller explicitly normalizes them beforehand.
Literal `__proto__`, `constructor`, `equals` and `toJSON` keys inside payload data
remain own data through safe definition, never delegated methods.

Accepted leaves are null, strings, booleans and finite Numbers, excluding negative
zero and unsafe integral Numbers. Undefined, nonfinite numbers, BigInt, symbols,
functions, accessors, hidden/symbol-keyed data, custom prototypes, sparse/extended
arrays and cycles reject without rewriting the supplied data. Repeated acyclic
sharing is copied by value. There is no defaulting, lossy JSON conversion or
silent normalization of unsupported magnitudes. Decimal text semantics and the
exact-quantity representation remain separate.

Candidate limits are depth 32 (root depth zero), 4,096 visited values, 256 own
record fields, 1,024 array entries, 1,024 UTF-16 code units per key/string and
131,072 UTF-8 bytes of canonical binding text. Count shared values per occurrence.
Tree limits always start at the command root, identically in construction,
saved-record admission and comparison. Fixed saved metadata is validated
separately; wrapper overhead cannot invalidate a maximum-sized constructor
output. The byte limit applies to the complete domain/requester/command binding
text, identically in every path.
Reject before hashing when an admitted tree exceeds these limits; never truncate.
These bound accepted data/encoding, not all costs of inspecting an already huge
object or a Proxy. No proxy sandbox, native API callback provenance or general
denial-of-service boundary is claimed.

## Digest, namespace and saved record

Canonicalize the private copied data with `canonical` in
`experiments/architecture/effect-replay.mjs`: UTF-16 key sorting, ordered arrays
and ECMAScript JSON scalar escaping/Number spelling, without Unicode
normalization. Hash UTF-8 canonical JSON of exactly
`{domain:"ballistic-asphalt.experimental-intent.v1",requesterId,command}` using
native Web Crypto SHA-256. Store lowercase hexadecimal. Cryptography availability
or failure stops construction; no fallback hash or unverified digest is emitted.
The digest is public content identity, not a signature, credential or encryption.

The namespace key is canonical JSON of
`[1,worldId,requesterId,encounterId,id]`. It is not delimiter concatenation. This
keeps action identity scoped to the world, authenticated-requester argument and
encounter. Different namespaces remain distinct; reusing one key with different
bound command content is an explicit conflict, never a matching duplicate.

A saved intent has exactly `version:1`, `requesterId`, `command`, `key` and
`digest`. Admission validates and copies the whole record, reconstructs the key
and recomputes the digest before returning a fresh deeply frozen record. Key or
digest mismatch rejects. Unsupported data stays available to the caller for
inspection/export, without automatic repair or migration. Construction also
returns a deeply frozen record. Saved-record admission must accept those frozen
enumerable data descriptors regardless of writable/configurable flags.

Comparison admits both complete saved records before namespace or digest
shortcuts. Distinct keys return `distinct`; equal keys/equal verified digests and
exactly equal canonical binding text return `matching`. Equal keys with differing
digests or canonical text throw an identity-reuse conflict. This exact comparison
also avoids claiming content equality from collision resistance alone. Both
records still require valid recomputed hashes, even when a quick key mismatch
could be found. Copy and structurally validate both complete operands synchronously
before either comparison hash starts or awaits; sequentially awaiting admission
of the first before copying the second is forbidden. There is no store, lookup, terminal status, automatic retry,
effect execution or result-retrieval authorization in this API.
Saved-record admission establishes consistency of its declared binding, not
requester authenticity or storage immutability.

## Proposed verification

Pin at least one independently computed canonical-text/SHA-256 literal before
implementation, using a separate standard digest API. Test stable key order,
unchanged arrays/Unicode/literal keys, supported JSON round trips, frozen outputs,
both-operand admission, full metadata changes, key/digest tampering, distinct
requester/world/encounter namespaces and exact same-key content conflicts.
Exercise caller mutation immediately after starting the async digest: result and
digest must remain bound to the original copied values.
For comparison, mutate both originals during a held digest and require the
original two copies to govern the result. Every maximum-boundary constructor
output must pass saved-record round-trip admission with the same budgets.
Include unsupported
root/context fields, opaque payload author fields, malformed descriptors/types,
every structural/resource boundary and safe input preservation with zero supplied
getter/coercion/serialization method calls. Record crypto failure separately.

Independent review must inspect both identity semantics and implementation
before an identified clean-commit fixture replay and optional transient browser
check. Those establish only this binding candidate. Production needs complete
action-specific schemas, real authenticated adapters, requester-authorized result
retrieval, complete dependency capture/revalidation, immutable intended effects,
named randomness, storage/receipts, durable uncertainty, handoff, archival and
recovery tests before runtime integration. P1 source/profile contracts and the
plan's other gates remain open.
