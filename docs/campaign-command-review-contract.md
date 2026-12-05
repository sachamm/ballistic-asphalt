# Read-only complete-request review screen

Implementation and scoped native evidence are recorded in the
[verification record](campaign-command-review-verification.md).

Extend the existing [campaign review screen](campaign-review-contract.md) to
inspect the separate complete-request flag. This adds no command submission,
writer, adoption, settlement, replay, resume or recovery-complete control. Candidate
User flags remain public, and current alpha authority remains unchanged.

## Explicit record choice and preserved snapshots

Add a labelled Record kind select with Settlement record and Command history.
The visible default remains Settlement record for compatibility. Storage account
and namespace remain explicit and unselected/uninferred. A single Review button
reads only the chosen fixed flag: `campaignUserStoreCandidate` for settlement,
`campaignCommandStoreCandidate` for commands. Never detect/fallback to another
kind, flag or User. Unknown/nonstring kinds refuse with a persistent associated
field error; do not coerce/default an invalid choice. Download checks current DOM
kind as well as account/namespace, including changes without input events.
After refusal, retain an invalid/blank kind with an explicit Choose record kind
option; rerender must not silently select the first valid option on its behalf.

Keep the synchronous legacy read API and its exact behavior for existing callers.
Add an asynchronous kind-aware read API with closed own-data three-field choice.
Use a small shared internal source-capture helper with only the two fixed kinds;
it issues no authority token. Require canonical supported current GM, loaded
connected correct system/world and canonical GM storage User at capture. Active
GM, world pause or inactive encounter is not required for inspection.

Capture exact primitive text and native Actor/requester display labels before
hashing. Missing/nontext values have no download. All strings, including unknown,
malformed, over-limit, noncanonical, empty and hash-invalid data, retain the full
existing raw preservation policy: 4,096-unit surrogate-safe preview, exact UTF-8
download or JSON-string preservation for an unpaired surrogate. Command downloads
use `campaign-command-review-<UserID>.txt/.json`; settlement filenames stay intact.
Never export the whole User or reread a newer flag during download.

Structurally decode a command envelope against the explicit native world/User/
namespace, then verify every retained digest. Only fully verified envelopes show
structured character resources, declared work, pending intent, receipts and full
original request metadata. A bad hash/crypto refusal remains a readable unsupported
snapshot with exact captured export; no partial trusted projection is returned.
Empty verified envelopes need no crypto. Preserve missing/non-driver Actor rows
and absent recorded requesters; inspection does not silently select a subset.

Full request history keeps declared acceptance order and includes action/version,
ID, recorded requester, world/namespace/storage/Actor/calendar, original expected
root/state/work revisions, declared period and stored digest. Use plain labels and
optional disclosure for the detailed metadata. Explain that matching saved
checksums establishes consistency of recorded details, not sender authentication,
verified work, credited gameplay resources or permission to repeat an action.
Pending original expected revision and current recorded revision remain distinct.
Treat native names as display labels at capture, not historical identity proof.

After asynchronous verification, require a valid current GM context in the same
game/world and the same canonical current User reference. Context loss refuses
the read rather than returning an export to that action. Do not require storage/
Actor documents or text to remain current after capture: deletion/demotion/name/
flag changes during hashing may retain the identified captured snapshot, just as
external changes after a synchronous review do. Label the result as captured
data, not fresh authority. This is distinct from the writer selector's freshness.

## Asynchronous interaction and accessibility

The UI awaits the kind-aware read. Every Review immediately clears previous
structured result/export and announces that review is in progress. Keep the
established live-status node and deduplicate repeated routine announcements.
Capture generation and track focus changes before the read's first await, through
render completion. Changing kind/account/namespace, another Review, close or GM
loss prevents an older success or failure from restoring/clearing newer results,
exports or focus. An older hash rejection must not replace a newer successful
snapshot. Newer connected focus, including leaving/refocusing the same original
input, wins over automatic result-heading focus during both hashing and rendering.
Contain read/render failures in the action promise; core dispatch need not await it.

Pin the action's captured game/world/current-User reference through every later
render await, paint and download, for supported, missing, unsupported and empty
outcomes alike. A different valid GM or world must not inherit an old result just
because generic GM access still passes. Context loss also wins over a concurrent
crypto rejection; it must not become a downloadable unsupported result. Same-ref
supported GM role changes and unrelated active-GM/encounter/pause changes remain
permitted inspection conditions. Retain requester labels captured before hashing
even if that recorded User is renamed/deleted later.

Retain existing field-associated errors, no input truncation, unavailable selected
storage options and per-download GM guards. Include the chosen kind in the result
heading/context so exported snapshots are unambiguous. Give the new select a
native keyboard path, 44px target, visible focus and associated help/errors.
Escape every name, request identity, diagnostic and raw string. Wrap long hashes/
identities without horizontal clipping at 320 CSS pixels, doubled text and text
spacing in both app themes. Optional disclosures remain keyboard operable; color
alone conveys no status. Existing all-ages/abilities goals remain, without invented
human/AT observations or a formal accessibility conformance claim.

## Prepared verification and remaining gates

Freeze kind/read/raw/projection and async lifecycle cases before code. Preserve
legacy service/UI regressions; add held-digest choice/newer-review/focus/context
races, original precondition displays, full sixty-four-request ordering and exact
download preservation. Native checks use actual GM/owner clients and disposable
records, observe zero writes, verify download bytes and measure the added control/
metadata in both themes and narrow/text/spacing conditions. Inspection needs no
encounter mutation, so require strict original-world cleanup without a Setting
bookkeeping exception. Independent reviewers approve fixtures, source and actual
archive/UI evidence separately. Native writer registration, authenticated command
admission, adoption, authority routing/conversion, durable barriers/recovery,
archive policy and human/AT acceptance remain open.
