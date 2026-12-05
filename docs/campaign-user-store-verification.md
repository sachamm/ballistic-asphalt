# Paused public User-store verification

Source `f00afb35dd4f59fa82ca47a80d1f4a2d2b634be5` implements the
[prepared User-store contract](campaign-user-store-candidate.md) as pure functions
in `module/data-models/campaign-user-store.mjs`. No registered caller, native
writer, command or authority conversion is added. Existing alpha Actor fields
remain in use. The separate [Journal writer finding](registry-writer-audit.md)
continues to exclude ownership-only Journal authority.

The root contains explicit world/namespace/storage-User context and complete
settlement records for at most sixteen Actors. All entries validate before a
matching return. Action IDs are unique across Actors, with one pending intent
across the store. Known retries preserve unrelated pending work and all resource
data; pending commit is a new change requiring the current root revision.

Preparation reserves two safe root increments and prospective commit text.
Admission of pending data also checks that unchanged commit can finish. The
262,144-character bound is independent of entry capacity. Four prepared exact
text fixtures cover first receipt growth (+4) and later receipt/comma plus root
9-to-10 growth (+6), including exact fit and one-character overflow. A direct
named export shares the existing typed intent validator without changing its
behavior. No public User-store admission/commit recursion is introduced.

Independent reviewers approved complete initial/pending/settled and later-stage
literal graphs, thirty-six operation cases and all four large fixtures before
implementation. Forty-six new tests bring the suite to 2,549. Source checks pass
for six JSON / 252 JavaScript files, alongside installed-core and external prose
checks. Independent source probes also cover cross-Actor conflicts, pending
preservation, malformed unrelated data, near-maximum revision sequencing and
resource preservation. These are policy/representation checks over previously
source-checked Mechanic plans, not new rule or authority certification.

## Actual archive and User flag storage

The exact archive runs in isolated Foundry 14.370 / Chromium 159.0.8154.6. Fifteen
component inputs replay across Node and actual GM/role-1 clients, comparing full
results or error code/field. They cover literal prepare/commit/retries, stale and
wrong context, near-maximum revisions and all four large text inputs. Complete
initial preparation/first commit also equal the preimplementation literal graphs.

Four disposable inactive role-4 Users and seven owner-controlled driver Actors
are created. The actual original GM writes each test User's
`campaignUserStoreCandidate` flag. This deliberately tests another inactive GM
User's data domain, not automatic selection of the current controller. Original
User flags are untouched. Actual Actor identities replace fixture identities;
declared resource/work/receipt data remain synthetic and public.

Each of three small scenarios first stores an initial root and then a pending
intent. Both clients reload intent with funds still `0.25`, before the effect.
The role-1 Actor owner attempts a well-formed preparation write to the GM User
flag. Each actual request receives one server error acknowledgment identifying
that user; it owns the Actor but cannot update the other User. Complete
client-delivered User hashes/text remain unchanged, including reload readback.
The passive socket wrapper restores its function and own-descriptor shape.

| GM commit scenario | Both-client observed result |
| --- | --- |
| Healthy | Root revision 2, one receipt, no pending, derived funds `6000.25` and nested revisions 1/2. |
| Native cancellation | A scoped `preUpdateUser` hook returns false. Native update returns undefined and exact pending text remains. After inspection, a separate explicit update stores the retained settled text. |
| Exception after response | Native User update fulfills, then a synthetic exception is thrown. Inspection already sees the settled receipt/effect. This is not actual lost acknowledgment, disconnect or crash. |

Each initial commit call has one scoped hook observation. Settled prepare and
commit retries run inside separately instrumented windows: both pure calls return
the same settled text with zero hook observations and no native update invocation.
Both clients reload one receipt and unchanged Actors. Hook counts observe native
attempts, not disk writes. The explicit post-cancellation update is not a blind
automatic retry.

A fourth large declared record contains four actual Actor references, including
three histories of 128 source-ineligible declaration rows. They exercise storage
size, not authenticated work. Its later-stage pending text is 262,138 characters;
native commit reaches exactly 262,144 and both clients reload it exactly. Derived
funds are `22000.25`, from the declared two-stage fixture. A deliberately GM-written
262,139-character pending record would need 262,145 on commit: it stays raw while
both decoders refuse `user-store-text`. No replacement or truncation is supplied.

Three additional small unsupported raw texts also remain exact after reload:
future version (`user-store-version`), duplicate version (`user-store-canonical`)
and wrong storage User (`user-store-binding`). Forty-four complete client read
frames cover twenty-two observation states. All seven Actors remain unchanged
during their scenario observations. Every test User/Actor is then removed; both
twenty-field original-world comparisons pass, including original User/Actor IDs,
sorted complete client-delivered User/Setting hashes and world documents. Hidden
server credential state is not inspected. Accepted evidence has no page errors.

## Identified evidence and remaining gates

All 111 installed files and 222 served responses byte-match the archive; served
records retain status/hash. Runtime ZIP SHA-256:
`8fa36ec94cdc17bb9f4afd629b269613ed1ae34f77af4af768702f2e5d883600`.
Matching source: 398 entries / 376 files, all checked against Git, SHA-256:
`e6b4bc6cab36640a0a08f8336dca54d4667935c6109c7bfec433cc74cc122bd1`.
User-store module SHA-256:
`3b8ca989ac3922bde9d6e6c597db92a3d391f2fb6ac49ad9fd0b41bb1d3aecc6`.
Prepared fixture SHA-256:
`bd8d9c632fec98c6c8668d00df81307c6012de050ed88a8980309cde3986e215`.
Shared intent module SHA-256:
`9a09ab6ae083c587c0f5bda4a6fe0030a4ad24ae4146b7d39c2be2bf99c755cd`.
External task-runtime `campaign-user-store-native.cjs` SHA-256:
`3e77758b16940799f5b5d6ab735b8344d6195702df6e4249d91691abe449586e`.
`campaign-user-store-f00afb3-results.json` SHA-256:
`ec130f1c353a3a566f8cb8f2b29d717213f8c59330520cb253f195945dd9e0f1`.

These observations test public flag persistence and the configured other-User
editing boundary. They do not select/authenticate a controller or requester,
prove historical work, certify all writer origins or establish privacy. Current
GM role/UUID cannot reveal a past demotion/self-edit/promotion or coherently
substituted history. User lifecycle/adoption, creation/replacement/deletion origins,
complete writer/reader routing, legacy conversion, CAS/old-worker fencing, durable
barriers/recovery, archive and accessible projections remain open. A paused data
label and root revision provide neither quiescence nor locking. No source
inventory/profile/denominator or human/AT acceptance is promoted.
