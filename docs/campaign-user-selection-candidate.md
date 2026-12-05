# Native paused User-store selection candidate

This prepares a read-only adapter for the [public User store](campaign-user-store-verification.md).
It adds no registered caller, command admission, native mutation, initialization,
persistent selected-controller state, automatic adoption or legacy fallback.

## Explicit GM selection

The caller supplies only an explicit storage User UUID and namespace ID as a GM
administration choice. They must not come from a player command payload. The
administrative origin remains a caller obligation: execution in a GM client
cannot authenticate a choice forwarded from a player payload. The
adapter obtains the resolving User, world and active GM from native Foundry state;
it accepts no claimed resolver/world identity. Require loaded game state, a
currently connected native socket, this
system, a canonical current GM User of supported role 3/4, the same active GM,
`game.paused === true` and explicitly inactive encounter state. No canvas or scene
is required for campaign data selection.
Socket status is an observed local connection guard, not proof of live server
authorization, current delivery or drained writes. Socket instance changes also
invalidate retained selections.

The selected storage User must be the canonical loaded world User matching its
complete UUID, also of supported GM role. Its fixed system flag is
`campaignUserStoreCandidate`. Missing User/flag or unsupported role refuses;
never initialize, choose another User, or copy a previous controller's record.
Decode against actual world, selected namespace and that native User UUID.
Every Actor entry must identify the canonical loaded world driver Actor matching
its complete UUID. Missing, embedded, compendium and other Actor types refuse
the entire selection. A subset is not silently presented as complete.
An explicitly initialized empty store and selection of the resolving GM's own
storage are allowed. Every Actor ownership key/level must be supported; explicit
User IDs must resolve to canonical known Users. Unknown identities or unsupported
permission levels refuse rather than dropping them. Capture the used owner User
references/roles as well as controller/storage references. Unrelated User roles
are outside this readset.

Return detached frozen root/current data and explicit world/namespace/storage and
controller identities, with a local selection object. Native document references
remain private to a WeakMap. This validates declared selection consistency, not
historical truth, actual work or authenticated requester admission. The GM-only
read guard supplies no confidentiality: stored data are public.

## Later freshness check

Only the same locally retained selection object may be checked. Clone/counterfeit
objects refuse. Re-read current context and all used dependencies: controller and
storage User document identity/role, active GM, world/system, pause, encounter-active
state, socket instance/connection, exact flag text, every Actor document identity/type/ownership, and User
identity/role data used for permission context. A difference observed at recheck
refuses instead of refreshing one member. Success returns the exact original
selection. No native document is returned to the caller.

Equal current values/references cannot reveal a restored intervening change.
Tokens do not survive reload, authenticate a requester, establish a lock/CAS or
fence a later writer. Demotion/self-edit/promotion and deletion/replacement history
remain unresolved lifecycle/adoption gates. A future writer must check dependencies
after its relevant asynchronous boundaries and reconcile uncertain writes; this
adapter invokes no update/create/delete API.
Actor system/profile/legacy money and other gameplay fields are not read by this
adapter and are outside its freshness guarantee. A procedure using them needs
its own complete dependency set; unchanged selection does not certify all world
state or permissions for a future requester.

Freeze successful/guard/identity/invalid-text and freshness cases before code.
Native evidence should use disposable GM-selected storage and real Actors,
both-client reloads, explicit actual controller/owner identities and zero writes
from the adapter. Current gameplay, source profile, authority conversion, recovery,
archive and human/AT gates remain unchanged.

The [bounded native verification](campaign-user-selection-verification.md) records
actual compatibility, zero-write observation windows and explicit restoration limits.
