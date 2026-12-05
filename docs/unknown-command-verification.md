# Unknown commands reject before handling preparation

The installed candidate is `7434b744d7c3b824fb025d1062215261fafdf1a7`.
This bounded admission correction uses the isolated `complete-plan` / `ba-p0-lab`
world, Foundry 14.370, Node 24.22.3 and Chromium 159.0.8154.6. Rules, persisted
schemas, command version, profile, release version and channels do not change.

## Dispatcher boundary

After all earlier returning handlers, the dispatcher now recognizes the eleven
remaining encounter actions before encounter/phase preparation and handling
refresh. An unsupported name rejects at that boundary. Earlier ownership and
rules checks retain their priority; an owned, otherwise supported unknown request
now reports its unknown action before encounter/phase errors. This does not add
a global payload schema or change the earlier setup/character handlers.

Exact string membership avoids prototype-property dispatch and does not trim or
case-fold names into supported commands. Nonstring direct component inputs get
a generic error without action stringification. That non-coercion check concerns
the dispatcher; the request-construction API and other layers are not certified
as a general inert-data sandbox.

Twenty-five focused tests cover both requester roles, prototype-like and blank
names, spacing/case distinctions, nonstring/Symbol inputs, a throwing coercion
callback, inactive encounters, retained ownership priority and healthy known
movement. They trace mutation attempts and retain exact working-world state.
All 2,187 tests and source, installed-core and external prose checks pass.
Independent engineering and accessibility review checked all eleven remaining
handlers and the earlier return/ownership boundaries.

## Native comparison

Installed baseline `f06921f` has four actual request-pipeline cases: GM/owner ×
`unknown-action`/`constructor`. All return failed, but each first makes one derived
Actor update: equipment handling changes -1 to zero, handling class/current
handling change 3 to 4. No allowance is spent, Token remains at Y=500 and no
GM service roll occurs. This reproduces an unwanted preparation effect rather
than a successful game action.

The candidate has sixteen actual requests, eight per user. Seven unsupported
names include the two originals, `__proto__`, `toString`, blank, trailing-space
`move ` and uppercase `Move`. All fourteen fail with exact fixture Actor, Scene
and encounter sources unchanged, zero recorded Actor/Item/Token/Setting update
attempts and zero GM service rolls. Stale equipment handling -1, handling class 3,
spent zero and Token Y=500 remain. Expected ChatMessage creation/status/error
updates are outside those zero-target-effect claims.

Two genuine `move` controls still refresh handling to zero/4, spend one inch and
save Y=400 at the prepared scalar endpoint. Each records four expected writes:
two Actor updates, one Token update and the encounter Setting. These are alpha
workflow/native-boundary observations, not new independently sourced rule values.

Both records assert the known actual GM/non-GM identities, roles 4/1, disposable
world and core build. No participant simulation or fixture-only request cancellation
supplies these results. Nonstring/coercion cases remain component-test evidence;
the native matrix uses string action names only.

## Restoration and artifacts

The native harnesses verify every installed file and 208 served observations
per run. After fixture chat animation draining, cleanup restores/reloads both
clients and compares seventeen captured fields: identities/roles/world/build,
Actors, Items, Journals, Scene IDs and specified embedded documents, encounter,
active/viewed scene, pause, targets, controls and message IDs. Full original Scene
metadata is not compared. Hook/Roll restoration is source-reviewed finally-block
cleanup followed by reload, without a separate complete descriptor audit.
Accepted records have no captured page errors and all cleanup comparisons pass.
The original before run without explicit role fields remains separately retained
as `unknown-command-before-f06921f-basic-results.json`.

The candidate's 104-file runtime ZIP SHA-256 is
`dd3e53c6f1913986e1085dcb765e3fba0f53d99a7c2442aa27dafd1ca9737685`.
Matching source has 345 entries / 324 files, SHA-256
`a0042f2fdc2682c05f97491dfbd03688fd267b140b649a3a9138f05aa2d4e77f`.
Generated harnesses/records remain outside Git.

| External task-runtime artifact | SHA-256 |
| --- | --- |
| `unknown-command-before-f06921f-results.json` | `080d78a643e018c86c9b3a4b984be8abd6e316a8e3d2c90c41e170a5692bfccd` |
| `unknown-command-after-7434b74-results.json` | `dff086877b7360189da24b9677a7b8f05219c6949f60f15cca28326435e2c1f4` |

No new timing run is claimed: the new branch is in `execute`, outside the
previous benchmark's gather/prepare/Preview timed functions. Their evidence keeps
its original source attribution. This correction does not establish zero effects
for malformed supported actions, a complete command schema/read set, during-write
fencing, durable recovery, privacy, source conformance or keyboard/human/AT gates.
