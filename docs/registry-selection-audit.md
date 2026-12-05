# Public registry pointer editing boundary audit

This native audit tests permission assumptions before implementing a trusted
campaign registry selector. It runs identified clean source
`6bed52be7813f78a1527d4502c1e2b2f0982b784` in isolated Foundry 14.370 /
Chromium 159.0.8154.6. No resolver, registry schema or source setting is added.

Installed core `common/documents/setting.mjs` permits ordinary world Setting
changes for users with effective `SETTINGS_MODIFY`. Its permissions are configurable;
a custom world Setting cannot therefore be assumed to have only GM writers.
`common/documents/user.mjs` permits a full GM to update Users and allows other
GM roles to update other Users subject to its restricted-field checks. A role-1
player may update itself, but not a different GM User's flags. Client settings
use native Setting updates; the traced server backend checks the authenticated
socket user. These are inspected installed-core paths, not copied core code.

Engineering and semantic reviewers checked five literal expectations before
the probe. Only disposable fixtures are created: one inactive role-4 User, one
role-1 User with the explicit `SETTINGS_MODIFY: true` override, a public observer
Journal and a new custom world Setting. Existing User permissions and
`core.permissions` remain unchanged. The setting key is
`ballistic-asphalt.registrySelectionProbe`, scope `world`, with persisted
`user: null`. It is outside the core protected-key exceptions.

The temporary GM User's flag contains a public JSON probe pointer to the temporary
Journal, not an adopted authority. The original GM remains the active GM throughout.
A separate browser context logs in as the temporary delegated player.

## Actual native update requests

| Authenticated client | Effective settings permission | Target | Server result |
| --- | --- | --- | --- |
| Original role-1 Actor owner | False | Other, inactive GM User flag | Rejected |
| Original role-1 Actor owner | False | Custom world Setting | Rejected |
| Temporary role-1 player | True | Other, inactive GM User flag | Rejected |
| Temporary role-1 player | True | Custom world Setting | Fulfilled |
| Original role-4 GM | True | Inactive GM User flag | Fulfilled |

Each actual native API call produces one scoped `modifyDocument` request and one
acknowledgment bearing the authenticated user ID. All three rejected calls have
server permission errors and unchanged complete document hashes/values. The
delegated player's Setting value changes, while the other GM User's flag stays
unchanged. The original GM then changes that flag successfully.

Passive socket wrappers forward original requests/callbacks and restore the
original function and own-property descriptor shape. User response capture retains
envelope keys, authenticated identity and error, without copying successful User
document payloads or credentials. Complete client-delivered User/Setting
`toObject()` data are compared through sorted SHA-256 baselines; this does not
inspect hidden server-only credential records. Raw credentials are not exported,
and no probe operation targets original credentials.

All three clients reload at initial delivery, after player attempts and after the
GM flag change. Nine client read frames retain the exact public pointer, Setting
value and Journal marker. This also confirms these fields are public, despite
their different editing permissions. The temporary login context closes before
its User is deleted. All fixtures are removed; both eighteen-field original-world
comparisons pass, including complete client-delivered User/Setting hashes, active GM and original
Actor/Item/Journal/Scene/encounter data. There are no accepted page errors.

## Identified evidence and selection limits

All 110 installed files and 220 original-client served responses byte-match the
archive; raw served records retain status/hash. Runtime ZIP SHA-256 is unchanged
from the preceding source slice:
`16bfc5f1671db97f8dbfe02da5b1a5d1f82f32d6baa1dd8503bd8ea28a664635`.
Matching source: 390 entries / 368 files, all checked against Git, SHA-256
`261fd7eb3d900256864e7ca675e2cfe0ccde838509007d1fd963cb28b29001d4`.

External task-runtime prepared `registry-selection-policy.json` SHA-256:
`0423d9f2c4ac011bdfa1f7f880184ca4bd5513a88283a0154865bfbde170fcaa`.
`registry-selection-native.cjs` SHA-256:
`6119022efdb0157beb328906c429c2b2d123bc8740ca61e21878fe9e5fb438d9`.
`registry-selection-6bed52b-results.json` SHA-256:
`93f64aa4d7184358c1f4e77ace37cabd89e218123e347270e95f1b9a0f3cf515`.
The result retains six installed-core source hashes for the permission path.

The observation supports a configured role-1 editing boundary on another GM
User's flag, including a player with delegated settings permission. It does not
establish universal full-GM-only flags: players can edit their own User flags,
and assistant GMs can edit other Users' flags under the inspected core rules.
No assistant-GM native case is claimed. All supported GM roles would need to be
inside the registry's trusted administration boundary.

A future selector must obtain the actual resolving GM User from authenticated
Foundry state, validate its selected pointer/document/context, and define explicit
manual adoption on controller changes. This audit does not implement that service,
authenticate registry content/history, test failover or establish privacy, CAS,
old-worker quiescence, writer fencing, production recovery or UI/AT acceptance.
The existing alpha remains active; inventory/profile/denominator status is unchanged.
