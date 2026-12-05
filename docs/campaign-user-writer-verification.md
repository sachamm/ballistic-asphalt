# Bounded local User-store writer verification

Source `8b2fdc67568cf45263212398043e3e06a810cf88` implements the
[prepared contract](campaign-user-writer-candidate.md) as an unregistered local
adapter. It has no gameplay caller, command admission, automatic retry/reopen or
authority conversion. The caller still owes administrative selection origin and
a supported single-producer context. This record does not close P0/P2 recovery.

## Source checks

Two independent reviewers approved the thirty-five frozen writer cases and seven
selection-advancement cases before implementation, then separately approved the
source. Forty-four new tests include those cases, shared historical/runtime drain
identity and refusal to refresh an existing session through a new genuine token.
The full suite passes 2,647 tests. Source checks pass six JSON / 259 JavaScript
files; installed Foundry-core checks pass. External-reference prose checking
passes 387 files at the implementation commit. These are policy/adapter checks,
not additional verified rule procedures or human/assistive-technology observations.

The retained local drain is unchanged; its experiment exports alias the runtime
constructors. Its 1,024-ID exhaustion test remains distinct from the adapter's
injected pre-registration admission failure. The sixteen-Actor/four-stage v1
store naturally permits at most 128 changing prepare/commit writes; no extra
Mechanic stages were fabricated to fill the ledger.

## Exact-archive native observations

The isolated `complete-plan` runtime uses Foundry 14.370 and Node 24.22.3. The
canonical active GM (role 4) operates nine temporary inactive storage GM Users
and two temporary drivers. The second client is the existing role-1 owner.
All nine cases inspect both clients after reload before and after the operation:
eighteen states / thirty-six client read observations.

| Case | Measured adapter User calls | Observed result |
| --- | --- | --- |
| Prepare then commit | 2 | Exact prepared and settled roots; `write-1` / `write-2` acknowledged. Matching pending and settled retries make zero further calls. |
| Native cancellation | 1 | Native `_preUpdate` returns false; result undefined, zero User hooks/requests, original text retained; local callback uncertain and closed. |
| Exception after native fulfillment | 1 | Intended pending root applied and retained; wrapper then throws; local callback uncertain and closed. |
| Unexpected native readback | 1 | Injected revision-nine root retained; intended-text comparison refuses; local callback uncertain and closed. |
| Ownership changed after write | 1 | Pending root applied; separate injected Actor ownership update changes a used dependency; post-write comparison refuses, uncertain and closed. |
| Held native preflight | 1 | Before release, original text and pending local callback; drain waits. After release, intended pending root acknowledged; admission stays closed. |
| Held after native response | 1 | Before release, pending text already saved but callback/drain still pending. After release, acknowledged and closed. |
| Ownership changed before invocation | 0 | Stale selection closes before callback registration; no measured hook/request or uncertain ID. |
| Unsupported raw store | 0 | Setup writes version two; measured stale refusal makes no hook/request or registered callback. Inspection refuses unsupported data and both clients retain exact raw text. |

The eight measured User calls produce seven User update requests/hooks; canceled
native preflight produces neither. The post-write ownership injection adds one
separately identified Actor request/hook. Setup writes are outside the measured
windows; the unsupported-raw case explicitly retains its one setup-wrapper call
separately from zero adapter calls. Counts describe observed native requests and
hooks, not server disk-write or transaction counts.

Successful advancement retains old-token staleness and returns the same session
for original/advanced genuine tokens. Held cases reject further operations while
draining. Every closed case refuses a matching retry without another native call;
inspection never reopens it. User update / `_preUpdate` and socket descriptors,
function identities and temporary hooks are restored. A failure cleanup path
releases and awaits any held operation before restoring context and deleting
fixtures. Actor DTOs match before/after except the two explicit ownership
injections, whose ownership and native modification bookkeeping are separated.

The post-fulfillment exception is a synthetic response-wrapper failure after a
successful native update; it is not an observed lost server acknowledgment or
server crash. No replacement resolver, disconnected worker or production recovery
is exercised by these cases.

## Cleanup and retained diagnostic

All nine temporary Users and both temporary Actors are removed. Both clients
pass twenty original-world cleanup fields covering delivered Users/Actors,
Items, Journals, scenes, encounter value, pause, active/viewed scene, targets,
controls and message identities. User hashes cover client-delivered
`toObject()` data; hidden server credential state is not inspected. There are
zero page errors.

The existing encounter is active, so setup temporarily makes it inactive outside
the adapter windows and cleanup restores its exact original value. The native
Setting's `modifiedTime` changes from `1796469398674` to `1796469458061`;
`lastModifiedBy` is unchanged. The retained full Setting DTO comparison permits
only those two bookkeeping fields to differ and records the actual difference.
This is not a claim that the complete raw Setting source hash was restored.

The first run reached all nine cases but stopped at its last assertion because
the User wrapper counted the unsupported-raw setup write together with measured
adapter calls. That unsupported-raw window's zero measured hooks/requests and
empty write ledger already showed pre-invocation refusal. Both twenty-field
cleanup scopes passed and the original encounter value was restored, with that run's separately retained
modified-time change. The corrected harness records setup calls before resetting
measurement counters. This diagnostic is excluded from the accepted matrix; no
product source change was required.

## Identified artifacts and limits

All 114 installed files and 228 served responses match the exact runtime ZIP.
Runtime ZIP SHA-256:
`a403aa5d19baf7fe6b7d4b3ea43b21879e2642303b05a14a35f3ff575a50c59e`.
Matching source: 409 entries / 387 files, all checked against Git, SHA-256:
`8319e4b29c435dbc031acf2cc10f6c134580e3cb533b78b26da6b248b9e73ec3`.
Writer SHA-256:
`2d61f80144d884751afbeb220657575231c2ce29469c03bdb75a2c76a781597e`.
Selection/advancement SHA-256:
`a6809c78c440eac33216b3eb907df7124a7872fcadf20e9899e495e0ae3aac64`.
Shared drain SHA-256:
`4088732650c36998a26c4fe600e2c8b45bc587e6cddf2806c4f44ee602c7f651`.
Prepared fixture SHA-256:
`d49df740462213a9b6a153fe4904838c433f7225b71924430e670a4a6faf1450`.
External runtime `campaign-user-writer-native.cjs` SHA-256:
`b346ddd04cf89aacdac98c0f33e6f353caa305a3397f9d54b5fb3dfb7626a3e6`.
`campaign-user-writer-8b2fdc6-results.json` SHA-256:
`670df530a9223f28382c7e5c84b6fc034c7bae25be8ed35b9806e5fc116974f9`.
Retained initial diagnostic SHA-256:
`8c123e7bf0ba2d919454f1292830719ce7fe9079066ca8ca540f289a76855187`,
with initial harness SHA-256
`99e9f21028a23b8de750c582479f177d692800969439312a38fb0b5471841103`.

Administrative choice origin, trusted User lifecycle/adoption, authentic request
admission, complete gameplay dependencies, all writer/reader routing, private
storage, CAS/old-worker fencing, durable barriers/recovery, archive/conversion
and accessible human-tested recovery remain open. Exact observed local bytes and
references neither authenticate who wrote history nor prevent an asynchronous
native preflight race. A fulfilled local drain covers only its registered
callbacks. Existing alpha authority, inventory classifications and null coverage
denominators remain unchanged.
