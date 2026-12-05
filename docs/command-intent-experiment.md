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

## Recorded candidate and checks

Source `45f57d5b7325971576239cbd54a2f46b6c4ea6f0` implements this isolated contract.
Both independent engineering and motion reviewers approved the clarified
contract and implementation. All 1,966 tests pass, including 63 intent tests.
The required check reports six JSON files and 215 JavaScript modules; the
external prose comparison passes for 310 files at this source.

Focused tests cover every specified command-tree/UTF-8/identifier boundary and
saved round-trip closure, both copied operands during a held digest, identity
and content changes, Unicode/lone-surrogate/escaping behavior, safe literal keys,
unsupported shapes, zero supplied getter/coercion calls and crypto failures.
A deliberately constant fake digest in one unit test verifies the exact-text
collision guard. That is an injected branch test, not an actual SHA-256 collision.
A separate test admits a self-consistent declared `gm` requester, explicitly
demonstrating that record consistency cannot authenticate its author.

Before candidate code existed, a separate Node `createHash` call hashed manually
written canonical binding text: 445 UTF-8 bytes, SHA-256
`fc99a98c36b33aeb176c36c470deaa5f15ba5a2231f13c5e238009365970e9e1`.
The pinned original fixture and external receipt retain that text and namespace
key. It is an independently computed transport digest, not a game-rule,
authenticated-hook, complete read-set or durable-deduplication oracle.

The matching source archive has 331 entries / 310 files, SHA-256
`8acfccb4fbe1f774d39d22413afa4ba3f3fa8d38496ed3efd719e552b1fe89ea`.
The 102-file runtime ZIP remains byte-identical to `b0c2f15`, SHA-256
`58fed54106c2a94ac88138d0f2e3fcfc0d3d4f1f661ad5a18d225c60f6b6bd5b`.
The candidate and its encoder dependency remain outside runtime registration.
No actual command protocol, data model, profile, rule, release/channel or
deployment changes. Existing gameplay and performance observations retain their
original archive identities.

## Identified pure replay and browser evaluation

The clean-source Node replay matches helper, existing encoder and fixture bytes
to Git before import, and records their hashes. Sixteen cases use native Node
24.22.3 Web Crypto, with independent `createHash` expectations for literal variants.
They cover the pinned record, JSON admission/matching, changed payload digest and
same-key conflict, changed requester digest/distinct namespace, claimed root
author rejection, inert payload author data, preparation/admission/comparison
caller mutation, unsupported getter/zero calls, tampered digest and frozen output.
HEAD and working-tree cleanliness are checked again afterward. This supplies
neither a persistent store nor a native authenticated command request.

The same original task-only case function runs in the existing GM and owner
Chromium 159.0.8154.6 / Foundry 14.370 `ba-p0-lab` clients. Helper, encoder and case
files are served temporarily from a unique directory inside the verified task
Data root. Both clients verify HTTP status and exact bytes for all three files:
six served-file observations. Candidate imports use the original unmodified
source and normal relative dependency resolution. All sixteen cases per client
pass using native browser Web Crypto, with no captured page errors. Both
independent reviewers replayed the shared case function, recomputed the pinned
and three variant digest literals, checked source/served hashes and matched all
sixteen Node and thirty-two browser result rows. The shared hash identifies the
case function, rather than both complete harnesses. Served response byte equality
is checked by the harness; raw rows retain status/hash, without byte counts or
redirect flags.

The requester strings and UUID-shaped labels in these cases are synthetic input,
not identities obtained from those clients' authenticated hooks. GM/owner labels
identify the browser environments only. The cases do not execute game actions or
test requester permissions, storage, replay effects or recovery.

Each before/after snapshot contains Actors, the viewed Scene, encounter, pause,
targets and controlled Tokens and is exactly unchanged. The three probe files
and their unique directory are removed through known paths; directory absence
is recorded as a boolean without retaining the random directory identity. Cleanup
is a producer observation supported by reviewed paths and independent current
probe-prefix absence checks, not a persisted effect receipt. No runtime lifecycle
is registered. This is bounded component
evaluation and baseline observation, not an update-attempt trace, whole-world
equality, installed-runtime integration, cache eviction or full browser matrix.

Raw original task records remain outside Git in the isolated runtime:

| Artifact | SHA-256 |
| --- | --- |
| `command-intent-pinned-oracle.json` | `cfd34bbf7455bbee7b09f4199d6a94d9060aeaed1dc20c332dd5fe98bec3a7cb` |
| `command-intent-replay-45f57d5.json` | `5d8b7ce3ba1078e31a0aa1dc2cc3fcfc1ab8ae614627e5b8c46e783abbb482c4` |
| `command-intent-browser-45f57d5.json` | `a721cfa1c6518e72656faa354e1e3a6bf2a5a85727fd8306523101b3e1cd0a38` |

Retain this as an experimental binding building block. It does not establish
complete production normalization/version semantics, real authentication,
document identity or permissions, dependency completeness/freshness, authorized
result retrieval, durable duplicate suppression, immutable storage, named rolls,
write fencing, quiescence, uncertainty/handoff, privacy, archive/migration,
source conformance or the full P0/P1/P2/UX and reviewed-plan acceptance gates.
Inventory identities/counts, source-ledger pointers and denominator claims are
unchanged.
