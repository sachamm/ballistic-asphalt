# Identity-retaining command store component verification

The [prepared contract](campaign-command-store-contract.md) and fixtures were
independently approved and committed at
`109827784e138a18e3d967dc81df1e53d1c66920` before implementation. Source
`72471a2680c22d5736c443862a15dbd2e7bc4502` adds a structural data model and
asynchronous verified transitions. It registers no native writer, selector,
Chat handler or UI and leaves the existing v1 candidate adapters unchanged.

The version-two envelope retains the complete original request and independently
rehashable digest alongside every pending intent/receipt in the nested v1 store.
It preserves store-wide unique bare IDs, one pending action, receipt ordering and
declared two-write revision sequencing. Original request preconditions remain
unchanged when preparation advances the store; commit takes a separate guard.
The structural `*CommandStoreData` APIs check associations and digest syntax only.
Verified service APIs recompute every retained digest before any known return.
Neither layer authenticates a sender or establishes native history provenance.

Independent review approved sixty-one prepared cases, three complete canonical
texts and seventy digest literals. Four exact/overflow text boundary cases include the
complete envelope, not just nested resources: pending/committed lengths
262140/262144 and 262141/262145 at revision 1→2; 262139/262144 and
262140/262145 at revision 9→10 with four receipts plus one pending action.
The complete sixty-four-request graph spans sixteen Actors and commits 127→128;
each derived final character state has Mechanic 3 and exact funds `127000.25`.

Sixty-four new tests bring the full suite to 2,842. Source checks pass for six
JSON / 273 JavaScript modules, installed-core checks pass and external prose
checks pass over 409 files at the implementation commit. Both source reviewers
also independently refused rehashed same-Actor receipt reordering and held commit
hashing while mutating caller store/binding/context; the original copied result
remained intact. No Foundry globals are read by the candidate transitions.

## Actual archive replay

The exact clean archive runs in isolated Foundry 14.370 / Node 24.22.3 /
Chromium 159.0.8154.6. Thirty-one vectors agree across Node and actual role-4 GM /
role-1 owner clients. These include literal preparation/commit/retries, complete
binding conflicts, separate current guards, declared versus verified hashes,
unrelated history tampering, settled retries preserving another pending action,
the sixty-fourth commit, all four size boundaries, six raw refusals and mutation
after a service call. Successful returned store envelopes match complete independently
prepared bytes before output hashes are recorded; the outputs are recursively frozen.
The native after-call mutation is distinct from held-crypto unit/reviewer probes.

Two measured browser replay windows record zero User/Actor create/update/delete
hooks and zero `modifyDocument` requests, with exact socket function/descriptor
restoration checked and hook observers removed. No temporary documents are
created and no native storage operation is performed. All twenty delivered-world
baseline/cleanup fields match in both clients after reload, including full User
and world Setting hashes, document data, encounter, pause, targets, controls and
message IDs. No bookkeeping exception or page error occurs. These bounded client
observations are not a disk-write audit or hidden-server-state inspection.

All 121 installed files and 242 served status/hash records byte-match the ZIP.
Runtime ZIP SHA-256:
`e75d6cd1996e0a458557512b2a4f5d085f9a4c1cc5cf732487a6c8c1c17edeff`.
The matching source archive has 431 entries / 409 files, all checked against Git:
`fa66f8efa6ef4b54a7f6619bcb212dc2e7823dc5ddb29c787738b59f905a92e8`.

| Artifact | SHA-256 |
| --- | --- |
| `module/data-models/campaign-command-store.mjs` | `03653a616c615e099e0cbad22c2349bd2137be816c1bad7e96ae2b4ad32e10f7` |
| `module/services/campaign-command-store.mjs` | `55e165439d065bc48c6d88ebb9f2d497ac4be037dda78d98d3e00e80e6a72554` |
| `tests/fixtures/campaign-command-store.mjs` | `7ae15dab753fae38e46f1a3e925df4302c0e2dda6ed7a13b081d1024cec02a9d` |
| `tests/fixtures/campaign-command-capacity.mjs` | `f32dd1b5bf09c09603d618385d63d04c1f384a3805736f7e6430e6fece241535` |
| `tests/campaign-command-store.test.mjs` | `08d46cfc2693c44cd0c7cde3a2cb4f8a8f34ef4d0cfb7d51c93e2dd77b2c3f60` |
| External task-runtime `campaign-command-store-native.cjs` | `30a86e4892987c56f7c86c96de517d1d7b9ef4c7e5270da262c7bc7fdc144360` |
| External task-runtime `campaign-command-store-72471a2-results.json` | `d9422765bf558a57aa88a6f9052d6ff9159e604024bb36c873103966c140a26d` |

Before execution, harness review corrected five refusal expectations accidentally
renamed during scaffold adaptation. This required no product change. The accepted
run is the first native execution; no failed native observation is discarded.
The result retains Node/browser versions, harness/replay fingerprints and exact
archive/install/served identities.

## Remaining gates

The envelope is a public immutable data candidate, not durable command admission.
The existing v1 native selector/writer/review UI do not consume it. Native storage
integration must authenticate hook subjects, authorize current Actors, establish
administrative selection/adoption, recheck complete dependencies after hashing
and before writes, and persist the whole envelope. Current role/ownership or a
digest cannot establish historical writer provenance. Public metadata remains
public; no private result boundary is supplied.

Existing managed v1 histories cannot be silently upgraded because they lack full
original preconditions. This version refuses relocation/namespace changes and
stops at capacity without pruning. Archive/alias/conversion policies, all-writer
routing, durable uncertainty, safe handoff/recovery, CAS/old-worker barriers and
human/AT acceptance remain open. Existing alpha authority, rule/profile and source
inventory statuses are unchanged; no complete campaign workflow is activated.
