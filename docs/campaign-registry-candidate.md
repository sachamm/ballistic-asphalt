# Read-only paused public campaign selection candidate

The subsequent [delegated replacement audit](registry-writer-audit.md) shows that
the proposed ownership rule cannot authenticate Journal writers. This remains an
unimplemented read-only diagnostic proposal; Journal authority activation on
that rule is excluded pending a stronger tested storage design.

The [native editing audit](registry-selection-audit.md) supports an option for a
selected pointer under the actual resolving GM User. This prepares strict data
records and a read-only resolver. It introduces no command admission, mutation,
enrollment, migration, automatic adoption or authority conversion.

## Explicit records

A version-1 `public-campaign-registry-pointer-candidate` has world ID, controller
User ID, namespace ID, world Journal UUID, public information mode and paused
status. It is stored as exact canonical text in that actual User's
`campaignRegistryPointerCandidate` system flag. The pointer cannot be supplied
by a player payload, ordinary world Setting or another arbitrary User.
Pointer admission requires the expected world/controller context; namespace is
an explicit declaration, not a generated fallback. Unknown/missing data refuse.

The selected Journal holds exact canonical `public-campaign-registry-candidate`
text in `campaignRegistryCandidate`. It binds world, namespace and its own
Journal UUID, plus public/paused status, diagnostic revision and at most 64
entries. Each entry identifies one world Actor UUID, declared calendar and
settlement Journal UUID. Actor and settlement Journal identities are unique;
no entry may point back to the registry Journal. Canonical order is ASCII Actor
UUID order. No deletion/pruning/enrollment API is introduced by this read slice.

The two codecs require fixed own enumerable data, ordinary/null-prototype
objects, dense native arrays, safe nonnegative revisions, bounded ASCII identity
strings and exact stored canonical text. Duplicate keys, aliases and unsupported
versions remain raw for review; decoding supplies no replacement records.
Pointer text is bounded at 4,096 characters; registry text at 131,072 characters.
These are technical bounds, not campaign or source-rule limits.

## Read-only resolver

The resolver uses the current native User, requiring an actual GM role and the
same identity as Foundry's active GM. It requires `game.paused === true` and
explicitly inactive encounter state. All supported GM roles are trusted
administrators; the audited flag is not universally full-GM-only storage.

Read the pointer only from that selected User, then obtain the selected registry,
the entry's Actor and its settlement Journal from the loaded native world
collections using their validated UUID identifiers. Each
must be the canonical world collection document matching its complete UUID;
compendium, embedded, missing and non-driver Actor contexts refuse. The Journal
ownership policy requires public observer default access and no known non-GM
owner. Unknown explicit ownership identities refuse rather than being assumed
trusted; every level must be a supported native permission value, and every
explicit owner is checked against current GM roles. Actual registry selection is a GM administration decision, not proof
that the contained work/history statements are true.

Observed update denial and current ownership do not establish exclusive writers
through every API. The earlier native creation audit includes GM root-Journal
replacement with a supplied ID. Non-GM create/delete/replacement capability and
all writer origins remain separate gates before authority activation; a selected
UUID and consistent text do not authenticate historical bytes.

Decode the settlement candidate against the registry's world/namespace/Actor
and calendar. Return detached/frozen explicit pointer, registry, settlement and
derived current data, with public source text for later dependency checks.
Return no native document object or secret projection. An absent Actor entry
refuses; there is no fallback to legacy Actor balances.

Selection is synchronous and checks the complete gathered context before return.
A separate freshness check accepts only the same locally retained selection
object, then compares controller/roles, active GM, world, pause, encounter-active
state, pointer/registry/settlement text, Actor type/ownership and both Journal
ownership policies, including canonical document instance identity. It returns
the same selection on success. Differences observed at recheck refuse instead of
silently refreshing one member. Equal current values cannot reveal an intervening
change that was restored. The local selection token is not requester authentication, durable
identity or a cross-client lock. The snapshot cannot fence a later writer. A
future mutation service must check freshness after each relevant asynchronous
boundary and handle write uncertainty; this read slice invokes no update API.

Switching controllers does not copy/adopt another User's pointer automatically.
Missing or differently bound selection remains unavailable until a future
explicit manual-adoption workflow. Current Actor authority, active commands,
source profile and all recovery/privacy/UI/AT gates remain unchanged.

## Prepared checks

Freeze literal pointer/registry records and admission/refusal cases before code.
Exercise valid selection and freshness checks after changed context, pointer,
registry, Actor and settlement dependencies. Verify all paths invoke zero writes.
Then test actual clean-archive GM selection and owner refusal with
both-client reloads, preserved unsupported text and disposable records. Avoid
changing original User flags merely to simplify the harness; use a temporary
controller identity and restore the original isolated-world session state.
