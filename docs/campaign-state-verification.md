# Paused public campaign snapshot verification

Source `218a74e445a0971ab170f8d3874534340bc5599a` adds the
[candidate record boundary](campaign-state-candidate.md), pure schema/codec
functions in `module/data-models/campaign-state.mjs` and declared fixtures/tests.
This is not a registered Foundry model, active reader, migration or command path.
Current Actor fields remain authoritative for the existing alpha.

The complete envelope requires explicit legacy-unverified rules metadata,
public-information mode, paused status, a diagnostic revision and declared
world/namespace/Actor binding. Resources include exact dollars and explicit rows
for all fifteen current skills/point balances. Admission returns detached frozen
data in fixed order, without source-rule normalization. The separate creation
function deliberately constructs a new fixed legacy/public/paused envelope;
admission/decoding fill no missing defaults.

Raw decoding requires exact canonical encoded text. Duplicate object keys,
escaped-key aliases, alternate number spellings, whitespace and reordering refuse
without proposing replacement text. Unknown versions/definitions/context and
ready/private state also refuse. A paused admitted above-cap level or ineligible
point balance remains unverified data, not a certified source outcome.

Twenty tests cover complete fixture round-trip, bindings, definition coverage,
explicit context, canonical/duplicate-key policy, inert dense arrays, metadata,
numeric bounds, unverified-value preservation and detached output. Independent
review found an initial negative-zero metadata alias; `Object.is` and direct
admission/encoding/raw-decoding regressions correct it before commit. All 2,444
tests pass, with six JSON / 242 JavaScript source checks, installed-core and
external prose checks. The four registered Actor/Item models are unchanged.

## Native storage and editing boundary

The actual archive runs in isolated Foundry 14.370 / Chromium 159.0.8154.6.
A GM creates a disposable owner-controlled driver Actor and a public Journal
with observer-level default ownership. `campaignStateCandidate` stores the
canonical text under the system flag namespace. Both actual clients reload and
decode the declared snapshot, retaining exact values and paused state.

The role-1 Actor owner has Actor permission 3 and Journal permission 2. Its native
`JournalEntry.update` attempts a well-formed changed snapshot. A narrowly scoped
temporary `game.socket.emit` wrapper records one actual `modifyDocument` request
and one acknowledgment. The acknowledgment identifies the actual owner user and
contains the server permission error; its server stack and the inspected native
backend distinguish this from a disabled control or local permission guard.
Complete Journal source stays unchanged, including both-client reload readback.
The original emit function and own-descriptor shape are restored and checked.

An allowed owner edit changes the legacy Actor balance from 12.5 to 999; both
clients still read the independent candidate Journal balance `0.25`. This proves
storage separation only: current services do not read this Journal as authority.
A direct GM declaration then stores exact `6000.25`, revision 1, still paused,
and survives both reloads. It is a declared test value, not an executed Mechanic
settlement or work/payment-history assertion.

Four GM-written unsupported raw records remain byte-for-byte available to both
clients after reload, while the decoder refuses them:

| Raw case | Refusal |
| --- | --- |
| Future version | `campaign-version` |
| Duplicate version, including an earlier future value | `campaign-canonical` |
| Negative-zero equipment metadata | `campaign-rules` |
| Ready status | `campaign-paused` |

Sixteen full Actor/Journal client reload frames cover the initial snapshot,
denial, Actor separation, GM declaration and four unsupported states. Fixtures
are then removed. Both sixteen-field original-world cleanup comparisons pass:
identity/role/GM flag/world/build, complete Actors/Items/Journals/Scenes,
encounter, active/viewed scene, pause, targets, controls and message IDs. Accepted
evidence has no page errors. The socket wrapper has its scoped restoration check;
this is not an audit of every callback or native API.

## Identified artifacts and remaining authority work

All 108 installed files and 216 served status/hash observations match the archive.
Runtime ZIP SHA-256:
`ef49aab7ce4164407155584cf66677dae2111a91fc119c82f75fc42341d93f11`.
Matching source has 379 entries / 357 files, SHA-256:
`3effc05c3cd26571b84817fb120f3893e88a0774490741e9245a004129213049`.
Schema/codec module SHA-256:
`60e01d6c6aef2968ccde7957639701fbf858e33c68d7d6171edb38ff7e7ca05b`.
Declared fixture SHA-256:
`8dd98a180b09f8695ac0e591cd50e5bf813f391b92766ada062850f817c2d545`.

External task-runtime `campaign-state-218a74e-results.json` has SHA-256
`fda17a024197b92f868f43d0802c66ec908cc728551c93ed25bb228683a197ea`.
It retains the scoped request/response and five installed-core source hashes
used to inspect the update/permission path. Core code is not copied into Git.

The observation supports the tested Journal's editing boundary under configured
ownership. It is not a universal GM-only flag restriction: a different document
or ownership policy can have different writers. All snapshot data are public;
editing permission provides no privacy. Shape/binding equality does not select
or authenticate a trusted registry, namespace, document, requester or work history.
Revision supplies no CAS, and a paused data label is not a write barrier.

Actual campaign authority, complete writer/reader routing, explicit legacy
preservation/conversion, authenticated work intervals, durable intent/deduplication,
receipts, resolver quiescence, reconciliation, archive/migration and accessible
projections remain open. No current gameplay, private storage, UI/AT, source
profile, inventory status or denominator approval follows from this candidate.

Independent reviewers approved the bounded native artifacts and final wording.
