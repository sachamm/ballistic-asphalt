# Hazard and movement-waiver preflight

The installed candidate is `7cbd61e36c679ba2f6fb22b87fccef62e30278be`.
This bounded phase-action correction uses the isolated `complete-plan` /
`ba-p0-lab` runtime, Foundry 14.370, Node 24.22.3 and Chromium 159.0.8154.6.
It changes rejection order, without changing rules, schemas, versions or channels.

## Existing checks, earlier boundary

After encounter/phase admission and before shared handling refresh, the dispatcher
now checks the existing hazard domain (finite integer 0–20) and the existing GM
permission for movement waivers. Initial invalid values and an owned non-GM
waiver request reject before even a derived Actor update. The consumers retain
their original checks after the refresh await. Earlier ownership, rules,
encounter and phase checks retain priority; valid behavior remains unchanged.

Twenty-six new tests cover invalid hazard types/domains for both requester roles,
an unauthorized waiver, valid GM waiver, explicit zero hazards and the retained
post-refresh checks. The latter mutate the working payload or requester's `isGM`
flag in the adapter; they retain one prior legitimate handling update and stop
later effects. They do not establish native canonical User replacement/deletion,
authority handoff, immutable command intent or a no-write race guarantee.
All 2,213 tests and source, installed-core and external prose checks pass.

## Native before and after

Baseline `7434b74` has six actual requests. Difficulty 21 and 0.5 for each actual
GM/owner, plus the owner's movement waiver, fail only after one derived Actor
update: equipment handling -1 becomes zero and handling class/current handling
3 become 4. Allowance and Token position remain unchanged, and there is no GM
service roll. A healthy GM waiver completes with its expected updates and spends
the remaining one-inch phase allowance. This is unwanted rejection preparation,
not a new rules-source outcome.

The candidate has fourteen requests. Ten invalid hazards (21, 0.5, -1, string
`"1"` and null, per actual user) and the owner's waiver fail with exact fixture
Actor/Scene/encounter sources unchanged, zero recorded Actor/Item/Token/Setting
update attempts and zero GM service rolls. Equipment handling -1, handling
class/current handling 3, spent zero and Token Y=500 remain. Chat request/status/
error updates are expected and outside those zero-target-effect claims.

Three healthy controls complete: a GM waiver spends one inch; explicit zero
hazards for GM/owner preserve spent zero. All retain handling refresh to zero/4,
current handling 4 and Token Y=500. Each records two Actor pre-update attempts;
these counters are not a physical database-write audit. The zero-hazard controls
use a safe existing alpha state and require no control die. They do not certify
the complete hazard/control procedure against a source.

Both matrices assert known actual GM/non-GM users, roles 4/1, world and core
build. Requests run through authenticated creation and GM resolution, without
fixture cancellation. Additional invalid types and working-object changes remain
component-only evidence. No UI form behavior or blank/incomplete difficulty
coercion is changed by this GM-resolver correction.

## Restoration and artifacts

Each native record verifies all installed files and 208 served observations.
Cleanup drains fixture chat animations, restores/reloads both clients and checks
seventeen captured fields: identity/roles/world/build, Actors, Items, Journals,
Scene IDs and specified embedded documents, encounter, active/viewed scene,
pause, targets, controls and message IDs. Original Scene metadata is not fully
compared. Hook/Roll cleanup is source-reviewed in finally blocks followed by
reload, without a complete descriptor audit. All recorded comparisons pass;
accepted runs have no captured page errors.

The candidate runtime has 104 files, ZIP SHA-256
`1cc80bdad2756c016ec16410a64e3fddb619a9726581e6675c6b2de9d9357a6d`.
Matching source has 347 entries / 326 files, SHA-256
`41af826852520481b491869c6fe5b119d0d04e496575e73d8b295d52b1d7fd11`.
Generated harnesses/records remain outside Git.

| External task-runtime artifact | SHA-256 |
| --- | --- |
| `phase-preflight-before-7434b74-results.json` | `72690fa25b8c0222048ae14cb7b15bcb206626bc648d0a0b58ee3a7f9b83c15e` |
| `phase-preflight-after-7cbd61e-results.json` | `c417a05c51002c73737c129ea9afa39b9e8f4d41d2eb2275120ac9d2e7641bf6` |

The added dispatcher branches are outside the existing benchmark's timed
gather/prepare/Preview functions. No fresh timing claim follows. Other known-action
admission, UI intent, full payload/read-set schemas, later writes, privacy,
durable recovery, source conformance and keyboard/human/AT gates remain open.

The later [UI difficulty correction](hazard-input-verification.md) addresses blank
and incomplete entry intent separately, with canceled payloads and native sheet
evidence; this resolver record remains tied to its identified source archive.
