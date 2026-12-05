# Native complete-request writer verification

The [prepared writer contract](campaign-command-writer-contract.md) and sixty
writer/thirteen advancement cases were independently approved and committed at
`0ef79116c6e54ee893e20168d314426f432445cb` before implementation. Source
`4d3ed24f5559372b2faea9e29463169b38257e90` adds an unregistered v2 writer and
asynchronous expected-text advancement. It supplies no authenticated command
handler, administrative adoption, active campaign authority or durable recovery.

Both prepare and commit accept the same complete original binding. Commit derives
its internal current guard from the session's selected root; the original expected
root revision remains zero in the tested two-write workflow. The writer awaits
verified transition and encoding, checks closure/freshness, then registers before
one native fixed-flag update. Exact User-reference completion and verified native
recapture stay inside the returned drain callback. Matching no-ops write nothing.
Post-write failure creates sticky local uncertainty; inspection never reopens it.

Seventy-six new tests bring the full suite to 3,006. Independent source reviewers
ran 284 focused writer/selector/v1/drain tests and approved original identity,
encoding-phase checks, pre-registration closure, post-write hashing and separate
v1/v2 flags/registries. Source checks pass for six JSON / 280 JavaScript modules,
installed-core checks pass and external prose checks pass over 420 files at the
implementation commit. The shared drain implementation remains unchanged.

## Actual archive fault matrix

The identified clean archive runs in isolated Foundry 14.370 / Node 24.22.3 /
Chromium 159.0.8154.6. Thirteen disposable inactive GM storage Users and two actual
driver Actors supply separate local sessions. Complete expected roots come from
the frozen fixtures, rebound to native identities and fresh declared namespaces;
request hashes are independently recomputed before existing verified encoding.
This setup supplies test data, not proof of historical origin or GM adoption.

| Scenario | Adapter User calls | Outcome |
| --- | --- | --- |
| Healthy prepare/commit | 2 | Both acknowledged; original binding/digest preserved; matching retries add zero calls |
| Native cancellation | 1 | Undefined native result; no update request/hook; initial text retained; uncertain/closed |
| Exception after native fulfillment | 1 | Intended pending text retained; uncertain/closed |
| Unexpected native readback | 1 | Revision-nine raw root retained; advancement refuses `command-selection-stale`, inspection refuses `command-store-history`; uncertain/closed |
| Ownership changed after write | 1 | Intended pending text retained; uncertain/closed |
| Held native preflight | 1 | Registered callback drains only after release; acknowledged/closed |
| Held completed native response | 1 | Same drain boundary; acknowledged/closed |
| Stale before invocation | 0 | Closed; no registered uncertainty |
| Unsupported saved raw text | 0 | Future-version text retained; closed without callback |
| Held post-write request hash | 1 | Drain waits through digest/recapture; acknowledged/closed |
| Post-write crypto rejection | 1 | Intended pending text retained; uncertain/closed |
| Ownership changed during encoding hash | 0 | One deliberate Actor update; stale refusal before registration |
| Drain during encoding hash | 0 | Pure unregistered work releases into closed refusal; no callback |

The final two cases stop at the second request-domain digest, after the new-request
digest and before final freshness/registration. The two post-write crypto cases
reach exactly one targeted digest in each adapter operation after native completion
and before inspection. All three held native
cases retain `write-1` as pending and await their operation/drain before restoration.
Closure remains sticky after successful acknowledgment. A drain during pure
encoding has no registered native callback to await and prevents one later.

Across the measured operations there are ten adapter User calls: nine native User
update requests and one canceled call. Two deliberate Actor ownership injections
(post-write and during encoding) add two more requests/hooks. Setup/injection
before the measured operation and cleanup are separately accounted. Native
callback wrappers, preflight hooks, crypto and socket descriptors are restored.
Registered acknowledgment describes fulfilled local checks, not disk durability.

Twenty-six paired before/after reload states (fifty-two client observations)
retain exact public text in actual GM and owner clients. The healthy native
prepare leaves declared funds `0.25`; commit derives `6000.25`, consumes the work
claim and retains its receipt in the same envelope. No Actor gameplay resources
are written by the adapter. Both successful writes retain the identical complete
original binding and digest. Inspection returns the unchanged initial state after
cancellation, the pending state, or the recorded unsupported/conflicting-state
refusal without retrying. While synthetic crypto
rejection remains installed, verified inspection also rejects; the raw pending
text still persists. Each closed-session retry adds zero adapter calls.

All thirteen Users and both Actors are removed. Both twenty-field original-world
comparisons pass with the disclosed encounter-Setting bookkeeping normalization.
Its exact original value/source is restored except `modifiedTime`, which changes
from `1796478654616` to `1796479681922`; `lastModifiedBy` is unchanged. Complete
before/after sources and the exact one-field difference remain in the raw record.
No page errors occur; hidden server credentials are not inspected.

## Identified artifacts

All 124 installed files and 248 served status/hash responses byte-match the ZIP.
Runtime ZIP SHA-256:
`464f96d24f71b32c727e73349e6cf656947c581921d0f97629aca4c143ebfd10`.
Matching source: 442 entries / 420 files, all checked against Git, SHA-256:
`23a379471a0f01e265127ae15d36896abc09163b8cbea2ed63324baaa3d4851b`.

| Artifact | SHA-256 |
| --- | --- |
| `module/services/campaign-command-writer.mjs` | `9156e574b9db369937d1714291d95b952ecccb4492586150cf4f77048462e5b4` |
| `module/services/campaign-command-selection.mjs` | `84fcfcf0a95cdd307c111729b340ba4c32875cff007982e19f772468e1f8b558` |
| `module/services/local-write-drain.mjs` | `4088732650c36998a26c4fe600e2c8b45bc587e6cddf2806c4f44ee602c7f651` |
| `tests/fixtures/campaign-command-writer.mjs` | `aaa0704a798d27ede72134d2f839f9ec9f5e577cb8e23b7aae257e6fbb5b58c2` |
| `tests/campaign-command-writer.test.mjs` | `17d7b2e1bc78939b8fd45c1518529a1b4da563ce81638be282729605d3fbfa1c` |
| External task-runtime `campaign-command-writer-native.cjs` | `078c25bb600b1a9eb7157ca2ff74fe093c127fb7b213f51f91dee71abe5c517e` |
| External task-runtime `command-writer-hash-probes.cjs` | `6662c7daefc444ff9baf32261319659120a548a77f7709f6755042faff6fe0d9` |
| External task-runtime `campaign-command-writer-4d3ed24-results.json` | `0efb5b67dd99e770ea700cfa32a76d8524bf7652a11f568d4416e5daf6b87d28` |

The accepted run is the first native execution. Prepared harness review approved
the thirteen cases, exact hash phases, registration/drain accounting, partial-ID
cleanup and Setting exception; digest/callback count assertions were strengthened
before execution. The raw result retains environment and harness/helper identity.

## Remaining gates

The native writer has no registered caller and changes only the public candidate
flag. Current alpha resources remain authoritative. Actual hook-subject binding,
Actor authorization, GM administration origin and lifecycle/adoption are not
established by this adapter. Separate v1/v2 local session registries do not exclude
other tabs/devices, old sessions after reload or unrelated native writers.

Local uncertainty is not a durable recovery barrier. Ordinary updates have no
conditional expected-state write, and a dependency may change during native
preflight. A later refusal can follow an applied effect. Equal observed text cannot
prove who wrote it; a fulfilled drain cannot prove all world writers stopped.
Persisted admission controls, all-writer routing, safe handoff, archive/conversion,
durable reconciliation and accessible recovery UI/human/AT gates remain open.
No authentication, privacy, CAS, old-worker fence or complete campaign workflow is
claimed; source inventory/profile status is unchanged.
