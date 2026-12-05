# Native paused User-store selection verification

Source `e4cd94d3fe87ce32cb9530e0037e97cd43ebf7ff` adds the
[read-only selection adapter](campaign-user-selection-candidate.md) in
`module/services/campaign-user-selection.mjs`. It has no registered caller,
native writer, command admission, persistent selection or authority conversion.
The choice's administrative origin remains a caller obligation: running a
forwarded player choice in a GM client does not authenticate that choice.

The adapter checks connected/ready system context, canonical current active GM,
world pause and explicitly inactive encounter state. It decodes the chosen GM
User's fixed public store flag against actual world/namespace/User context and
requires every entry's canonical world driver Actor. It returns frozen data;
native references stay private in a local WeakMap. Freshness returns the same
original selection only when the observed used dependencies still agree.

Independent reviewers approved three literal roots and fifty-one guard/freshness
cases before implementation. Fifty-four new tests bring the full suite to 2,603;
six JSON / 255 JavaScript source checks, installed-core and external prose checks
pass. Independent source review passed the selection/store tests and confirmed
strict data, private references, whole-store admission and zero write paths.
Unit checks throw on any canvas access. This is not a live no-scene or AT test.

## Actual archive and measured read windows

The exact archive runs in isolated Foundry 14.370 / Chromium 159.0.8154.6. An
actual GM explicitly chooses a disposable inactive GM User holding a two-Actor
store. Both Actors are actual world drivers. The original role-1 client is their
owner. The native adapter selects the whole store and returns the original token
on a successful freshness check; the owner client receives the controller refusal.

Twenty-one synchronous read/freshness windows install User/Actor pre-create,
pre-update and pre-delete observers, plus passive `modifyDocument` observation.
Every window records zero hooks/requests and restored socket function/descriptor
shape. Setup, deliberate external changes and cleanup are separate native writes
outside these windows. The observations are not a disk-write audit.

| Native observation | Result |
| --- | --- |
| GM selection and unchanged recheck | Complete two-Actor data; same original token. |
| Owner selection / cloned token | `user-selection-controller` / `user-selection-token`. |
| Changed exact flag text or Actor ownership | Old token refuses `user-selection-stale`. |
| Explicitly restored flag/ownership values | Original token agrees again while references remain unchanged; no continuous-history inference. |
| Legacy Actor money changed to 99 | Token still agrees and declared store money stays `0.25`; Actor system fields are outside this readset. |
| Missing non-first Actor / replacement vehicle | No subset returned: unavailable / Actor-type refusal. |
| Recreated driver at the same UUID | Old token stays stale; explicit reselection succeeds. |
| Storage User demotion | Old token/direct selection refuse. |
| Re-promotion | Native canonical User reference changed, so the old token stays stale; explicit reselection succeeds. This is not historical authentication. |
| Unsupported raw store version | Old token is stale, direct selection refuses `user-store-version`, raw text remains unchanged. |

The two-Actor identities are sorted before binding, so the missing/type-boundary
target is actually the non-first canonical entry. Six client reload read frames
cover initial public delivery, unsupported raw readback and an explicitly restored
valid record. Both clients retain exact flag text. The deliberately changed
legacy Actor field is not restored before its disposable Actor is removed; this
is an explicit positive freshness case, not a claim that probe Actors never change.

## Context preparation and restoration

The original isolated practice encounter was active even though the world was
paused. The first native read correctly refused `user-selection-paused`, with no
measured writes and complete original cleanup. Its diagnostic is retained below;
it does not supply the successful selection matrix.

For the accepted run the harness uses native `game.settings.set` to establish an
explicit inactive encounter context, then restores the exact original encounter
value in cleanup. Complete before/after Setting data are retained. Only native
`_stats.modifiedTime` changed; `_stats.lastModifiedBy` and all other fields agree.
This is not byte-for-byte restoration of Setting bookkeeping.

Both twenty-field original-world comparisons pass with a precisely named
`settingsExceptEncounterBookkeepingSha256`: only those two potential bookkeeping
fields on that particular Setting are excluded from that hash. Separate full
Setting comparison permits changes only to those fields and records the actual
single-field difference. All other Settings, User hashes, original User/Actor IDs,
world documents, encounter value, scenes, pause, targets, controls and message IDs
match. The temporary User/Actors are removed. Hidden server credential state is
not inspected, and the accepted run has no page errors.

## Identified evidence and limits

All 112 installed files and 224 served responses byte-match the ZIP; served
records retain status/hash. Runtime ZIP SHA-256:
`eab5c0bce8f8f972468eb93895643633c3a7266d50f4bf62e0860eec3cb1693e`.
Matching source: 403 entries / 381 files, all checked against Git, SHA-256:
`b3f7bc23dcb4c45c089817903a34b74eb75a25abbfe87d8bd7c50a5c2b61884b`.
Adapter SHA-256:
`46c666e7bf906a724e2390ac6fb855bc2407229a901df0dacf9d20dfbe0ec3f6`.
Prepared fixture SHA-256:
`2d42a95eb33ad986ee323be7587258e3b7f32473e35b4b923dd938ca9efd4315`.
External task-runtime `campaign-user-selection-native.cjs` SHA-256:
`c5cc1d5056e1789a32f97b6fa4b1060bcca4bbbfaab72d3f5def251af147bb7b`.
`campaign-user-selection-e4cd94d-results.json` SHA-256:
`23f3bdfd5acf493ebadc7271aa0eadbeb25e1e07afe0924dcaeb02aa42abe0eb`.
The initial active-encounter diagnostic has SHA-256
`0741551119ce91aefb408e166f5aeeaac6a2eb438ff7693d3829f8c9e9c8170e`,
with original harness SHA-256
`d4d531cc0e85f68114f9d77e9720a2d9ce479e13edf9b795449b91a7648ac8ff`.

Connection status and local references do not authenticate live server state or
prove drained writes. Equal current values/references cannot reveal a restored
intervening change. Actor gameplay/profile data and unrelated User roles remain
outside this limited readset; a future procedure must capture every dependency
it actually uses. User lifecycle/adoption, authentic request admission, complete
writer/reader routing, private storage, CAS/old-worker fencing, durable recovery,
archive/conversion and human/AT gates remain open. Existing alpha authority and
source inventory/profile/denominator statuses are unchanged.
