# Read-only verified campaign selection candidate

Implementation and actual-archive observations are recorded in
[verification](campaign-command-selection-verification.md). Native write/admission
and authority gates remain open.

This prepares native selection of the [identity-retaining command store](campaign-command-store-verification.md).
It registers no caller or writer, initializes/adopts no data, admits no command,
persists no controller choice and supplies no historical provenance. The caller
must establish that the explicit storage-User/namespace choice came from GM
administration; executing a forwarded player choice in a GM client is insufficient.

## Shared native read policy

Retain the existing [v1 selector's native context and relationship checks](campaign-user-selection-candidate.md):
canonical current/active supported GM, loaded connected correct world/system,
paused world and explicitly inactive encounter, canonical GM storage User, and
every canonical driver Actor plus its supported ownership/known User relationships.
The encounter dependency is its used `active` Boolean; unrelated encounter fields
and object identity are not promoted into this selector's readset.
No canvas is required. Own-data choice contains only storage User UUID/namespace.
Use a separate fixed flag, `campaignCommandStoreCandidate`, without v1 fallback,
creation, inferred selection or copying. Existing v1 selection and advancement
behavior stays intact on `campaignUserStoreCandidate`.

Extract the duplicated native read mechanics into an internal capture factory
whose fixed flag/decoder/entry projection/view/error policy is supplied by each
trusted adapter.
The capture utility issues no selection token or authentication claim. The v1
adapter retains its own WeakMap and error class/codes; the new v2 adapter has a
separate WeakMap/error class and `command-selection-*` native guard codes. This
shared utility must not add ambient callbacks, native writes or policy fallback.

## Verification across asynchronous hashing

The v2 adapter synchronously captures strict choice, actual native context,
canonical structural envelope and all used native references/values before any
await. Then verify every retained digest through the existing service. After
hashing, recapture the same copied choice and compare every used native dependency
and exact full flag text. A failed recapture or difference refuses with
`command-selection-stale`; no usable selection is issued. Crypto rejection or
unavailability refuses without a token. Caller choice mutation cannot redirect
the second capture. An explicitly initialized empty envelope has no digest to
verify and remains supported, including use without crypto.

On success return a detached recursively frozen selection: world/namespace,
controller/storage UUIDs, exact captured source text, digest-verified envelope and
current nested character projections. Keep native references private in the local
WeakMap. Returned bindings remain declarations, not authenticated historical users.

A synchronous freshness function accepts only the same locally retained object,
recaptures all native context/relationships and compares exact text and references.
It returns that original object unchanged on success and refuses clone/counterfeit
tokens. Exact previously verified bytes need no second asynchronous hash merely
to check freshness. There is no advancement API or writer in this slice.

## Limits and prepared checks

Equal current values/references cannot reveal an intervening change restored
before recapture. Observed connection/role/ownership does not prove server
freshness, historical writer origin, requester authorization, drained writes or
CAS/fencing. Actor gameplay resources/profile and unrelated User roles are outside
this selector's readset; later procedures must capture every dependency they use.
Selections do not survive reload or bridge administrative handoff. Public flags
remain public. Native adoption/lifecycle, all-writer routing, durable uncertainty,
archive/conversion, barriers/recovery and human/AT acceptance remain separate.

Freeze initial/pending/multi-Actor/empty data and hash literals before source.
Preserve all existing v1 guard/freshness expectations, then exercise held hashing
with changes to every used dependency, copied choices, restored changes, unused
fields, bad hashes and crypto failures. Native replay must distinguish setup/
injected changes from measured read-only windows, preserve raw unsupported data
and disclose any unavoidable restored Setting bookkeeping. Independent reviewers
must approve prepared fixtures, source and actual-archive observations separately.
