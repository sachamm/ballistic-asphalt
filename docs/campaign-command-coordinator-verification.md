# Checked Mechanic request coordination verification

The [prepared contract](campaign-command-coordinator-contract.md) and 39 lifecycle
cases were committed at `6c3ddd5ce9649b2670d02a54943126b9ae33343e` before source.
Independent engineering and semantic review added four construction cases at
`1448e1e` and two initial-subject cases at `925af9d` before their implementations.
Existing full initial/pending/settled texts, original owner binding and digest
retain their independently checked values; no new rule outcome is derived.

Source `7150e2686e5ba4f3705f19dc7bb1710bdbe02b96` composes current selection,
requester admission, guarded prepare and guarded commit. It retains original
request bytes/revisions and uses only prepare's advanced admission for commit.
One local busy lifetime is registered before admission hashing. Drain joins that
whole lifetime and native callbacks. Closing before the next callback prevents it;
an already-started commit may finish verification while admission remains closed.
Any failure after successful prepare closes the wrapper, including prepare no-ops.
Falsy errors are preserved. No retry/reselection/re-admission/resumption is automatic.

The physical writer owns the wrapper identity. Source inspection found that a
writer could have advanced before its first wrapper was created. A private,
assertion-only selection association now requires the writer's exact current token
for new construction. Known aliases retrieve an existing wrapper without refresh
or reopening; an equivalent independently read token cannot initialize a new one.
Refusing construction does not close a healthy writer. A counterfeit session is
rejected without inspecting supplied methods. Initial role/reference drift outside
the selected-store readset rejects that resolve before a callback but may leave
admission open; a later explicit resolve obtains its own new admission.

All 45 new tests and the full 3,347-test suite pass. Independent reviewers ran
180 coordinator/eligible-writer/writer tests. Required source checks pass six JSON /
292 JavaScript modules; installed-core/model/template and external-reference prose
checks pass (448 files at the source commit). The static source checker required
explicit const aliases instead of re-export aliases in the fixture; values and
case expectations did not change. No rules inventory/profile outcome changes.

## Actual installed archive

The clean archive runs in world `ba-p0-lab` in the isolated `complete-plan`
runtime on Foundry 14.370 / Node 24.22.3 / Chromium 159.0.8154.6. All 127 installed
files and 254 served GM/owner responses match. Seventeen temporary GM storage
Users, one temporary role-1 requester and two Drivers provide distinct scenarios.
Drivers have default OWNER ownership. Explicit temporary subject IDs in this probe
do not establish native hook provenance; the earlier hook/author probe is separate.

The first complete native run passes seventeen scenarios:

- Healthy two-write settlement, matching pending one-write completion and settled
  zero-write retry preserve the complete original binding/digest and client
  preconditions. Known initial aliases retrieve the same wrapper after advancement.
- A held initial admission rejects a concurrent request as busy without extra
  work. Six drain scenarios cover initial admission, prepare returned acknowledgment,
  prepare post-write hashing, commit pre-write hashing, commit returned acknowledgment
  and commit post-write hashing. Every held drain waits for the complete resolve.
  Preparation already saved before closure remains pending; commit already in its
  native callback can finish as verified settled with admission still closed.
  Returned-acknowledgment holds occur after the native update fulfills; they are
  not a measured delayed server write or network acknowledgment loss.
- Prepare/commit cancellations return native `undefined`; applied-then-rejected
  cases first return the exact selected User from the actual native operation,
  then the harness rejects its wrapper. A commit post-write hash rejects with 0.
  These five callbacks remain uncertain and closed. Saved initial/pending/settled
  states are checked independently rather than inferred from rejection.
- Matching pending prepare no-op followed by commit hash rejection makes zero
  callbacks, retains pending and closes without an uncertain write ID. Clean initial
  hash rejection makes zero callbacks and leaves admission open. Falsy values remain
  0. No case automatically inspects, reselects or retries after failure.

Twenty adapter calls include two cancellations; eighteen native User-update
requests and eighteen selected-User hooks occur. Native return identity is asserted,
not only recorded. No Actor/encounter/Scene/pause changes occur inside a case.
Nineteen unchanged-control windows comprise seven held controls and twelve closed
retries. Thirty-four paired before/after reload states supply 68 individual client
observations of exact full stored texts and both fixture Actor DTOs. These are
programmatic native operations, not ordinary play, an actual process crash, UI/AT
testing or a production authenticated handler.

All temporary Users and Actors are removed. Wrappers are restored; original world
baselines pass all twenty compared fields on both reloaded clients, with encounter
Setting `modifiedTime` alone normalized. That value changes from `1796487172014`
to `1796492981551`; `lastModifiedBy` and every other Setting source field remain
equal. Encounter value/content, original User hashes, Actor/item/journal/Scene
content, message IDs, selection and pause match. Original message cleanup compares
IDs, not complete message DTOs. No page errors occur; pause restoration is unnecessary.

## Artifact identity and limits

Six exact payload files remain outside Git under the runtime's
`coordinator-7150e26-final`: two harnesses, raw/summary, install and source receipts.
Manifest SHA-256: `d3ba8868d2e10115429eff3417fd83672989977dbae2e9a5ad07d09325555285`.

| Artifact | SHA-256 |
| --- | --- |
| Install ZIP | `296f5a1857939d5c2b1b7ea60e64ac1309b931ccd277be36ef3d0ac564a6d295` |
| Source ZIP, 471 entries / 448 matching Git files | `e4d388c3a58055feceebd6458e76b573030bde13f2fd33b72d44fa673ec0185a` |
| Raw native record | `984c8dd0e07d98f98a832fdd056098df586703213a0233416a02feb63640c4fa` |
| Native root harness | `9c38dc91f7e33f1f98fd4369bf9d539ad8dd78723f312b266e53a00c0d5d08a6` |
| Native scenario harness | `26cd7b58e577eac54ea16a279c0eadb43b8e7b37269bc39d063af2609111596f` |

Both source and install archives identify the same clean commit. This component
is unregistered and adds no runtime hook/menu, administrative adoption, Actor
authority conversion, all-writer queue, durable closure, private storage, global
quiescence, CAS/fencing, archive/migration or recovery authority. Public flags
remain public. Local drain completion never proves other clients stopped. The
next production lifecycle/admission and full P2 gates remain open; no release or
compatibility metadata changes.
