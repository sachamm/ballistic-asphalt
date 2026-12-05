# Explicit native campaign bridge verification

The [prepared contract](campaign-command-bridge-contract.md), 53 cases and complete
owner/GM binding expectations were committed at
`beec5b70a4dd54bed6786c8cc3849fbc76a1d309` before source. Engineering and semantic
review independently verified the existing envelope aliases and GM SHA-256 literal.
The GM full pending/settled texts change only the declared requester and its digest.
No new rule or settlement outcome is generated from the bridge.

Source review reproduced a teardown reentry defect before the final archive:
calling drain from `Hooks.off` could detach twice and return different promises.
Three separately prepared corrections at `df3a42f` pin same-promise reentry,
descriptor-triggered drain and throwing teardown while a job is held. The retained
drain promise is now published before teardown; all registered work joins before
success or the original detach rejection. Failed removal leaves an attached but
closed/inert callback. Review also corrected the missing-hook-subject test to omit
the third argument rather than pass an unknown ID. These are source/unit findings;
there was no failed native bridge execution.

Source `bf073efc5892bb54368fd4ddceb4e747ab5915e2` explicitly attaches one native
create-Chat hook per retained coordinator. It accepts only its fixed request flag
on canonical root messages and forwards the third native hook User ID. It reads no
claimed author/content/speaker for authority. Whole-job accounting precedes strict
request copying; no promise deferral lets later message mutation redirect intent.
One frozen bounded diagnostic retains no request, full result, saved store, raw
error or user prose. Exact known-code/format checks tolerate getter/Proxy failures.
Completion counts remain consistent through reentry. Capacity/teardown close local
admission without resetting or retrying the coordinator.

All 56 new cases and the full 3,403-test suite pass. Independent engineering review
ran 236 bridge/coordinator/eligible-writer/writer tests; semantic review separately
ran 160 related tests. Source checks pass six JSON / 295 JavaScript modules;
installed-core/model/template checks and external-reference prose checks pass
(453 files at the source commit). Startup, menus, schemas and legacy commands are
unchanged; importing the bridge registers nothing.

## Actual server-delivered callbacks

The clean archive runs in world `ba-p0-lab` in the reserved isolated `complete-plan`
runtime on Foundry 14.370 / Node 24.22.3 / Chromium 159.0.8154.6. All 128 installed
files and 256 served GM/owner responses match. Nineteen temporary GM storage Users
and two temporary Drivers supply distinct scenarios. Existing GM/owner test clients
create real native Chat documents; no synthetic Hooks call supplies provenance.
The root observer independently retains callback User ID, actual/source author,
request and full message DTO alongside the creator's returned DTO.

The first complete run passes nineteen scenarios:

- An owner callback settles through two guarded writes. GM creation with an owner
  author retains owner authorship while the callback/binding identify the GM.
  An owner's requested GM author is normalized by core to owner: creation succeeds,
  and returned/stored author, callback and binding all identify the owner. No forged
  GM author is claimed to have persisted or been denied as a creation.
- Exact later duplicate, changed-payload duplicate and another-principal duplicate
  each create a second real message. Only the exact match returns another settled
  diagnostic; none makes another User update. A held initial request rejects a
  second real callback as busy, then settles the first. Last-completed metadata
  correctly follows completion order rather than message order.
- Four drains cover admission, prepare post-write hashing, commit pre-write hashing
  and commit post-write hashing. Every drain detaches synchronously and waits for
  the held whole job. Known pending remains pending; an already-started commit
  can verify settled while admission stays closed.
- Native prepare cancellation returns `undefined` and leaves initial text. Commit
  applied-response rejection first observes exact native User fulfillment, then
  the harness rejects its wrapper while settled text persists. Both remain locally
  uncertain/closed. Initial falsy hash refusal remains open; commit pre-write falsy
  refusal after preparation retains pending and closes. Diagnostics retain number
  type, not a fabricated successful result or raw error.
- Malformed present request refuses, foreign flag is ignored, and a real message
  after explicit closure does not revive processing. Native nonowner permission
  readback is level zero/OWNER false; its callback refuses without a User update.

Twenty-three real Chat documents produce 23 observed callbacks. Twenty-one scoped
attempts complete with nine settled and twelve refused diagnostics; the foreign
flag and closed listener do not admit attempts. These diagnostics are not an award
count: an exact settled duplicate is a no-op, while an applied rejection can leave
settled data despite a refused diagnostic. Stored outcomes are independently checked
against all nineteen initial/pending/settled literal sets and complete bindings.

Twenty-two User-adapter calls include one cancellation, leaving 21 native User
updates and 21 selected-User pre-update hooks. The instrumented GM socket records
those 21 update requests plus two GM-origin Chat creates. The other 21 Chat creates
originate on the owner client and are not part of that GM socket counter. No Actor,
encounter, Scene or pause data changes inside a case. The bridge adds no Chat status
or content update. Thirty-eight paired before/after reload states provide 76 client
observations of full stored text, both fixture Actor DTOs and all case-message DTOs.
Creator, observer and both reloaded clients agree on every fixture message source.

Twenty-three unchanged-control windows comprise nineteen factory-alias retrievals
and four held drains. Actual hook-count restoration is asserted after every detach,
separately from `attached=false`. Probe listeners and method/crypto/socket
descriptors are also checked after restoration. Capacity, reflection, missing-ID,
off-reentry and throwing-off stress cases remain unit evidence, not native runs.
No new UI, keyboard/AT or ordinary-play result is inferred.

## Cleanup and artifact identity

All nineteen temporary Users, two Actors and 23 messages are removed. Node IDs,
an independent GM callback ledger and exact generated marker fallback cover partial
message creation. Original-world comparisons pass all twenty fields on both
reloaded clients with encounter Setting `modifiedTime` alone normalized:
`1796492981551` becomes `1796495244202`. Last-modified-by and every other Setting
source field match. Original User hashes, Actor/item/journal/Scene content, encounter
value, message IDs, selection and pause match. Original message cleanup checks IDs,
not complete original message DTOs; full DTO comparisons above concern fixtures.
Pause restoration is unnecessary. No page errors occur, including the bounded
2,000ms post-cleanup observation; this is not an unlimited future-error guarantee.

Six payload files remain outside Git in the task runtime's `bridge-bf073ef-final`:
two exact harnesses, raw/summary, install and source receipts. Manifest SHA-256:
`8d2e80140c75cde6042a19735760746df8c351aa84d9c0e68835b6763c84501c`.

| Artifact | SHA-256 |
| --- | --- |
| Install ZIP | `e4ce77de3b0ceb997665039c5bf975fde967bee7cb99ec49f9055b95095b17da` |
| Matching source ZIP, 476 entries / 453 Git files | `eb6a6777ac68445036f3140993812a3cca001ca69345f5858efd898e9af12a2e` |
| Raw native record | `0f06ead593d29be7b0202b5e09d1131b9c9ba4064ef6d3c55945bfdbcc2b43ab` |
| Native root harness | `1ad8c3652c94f4ff6b61daa951385b0d265db8370e10fae2b68b5e9c77eed4b7` |
| Native scenario harness | `cbe31e691982d4861e1e1e7ed6b9552dbe5106f433ea37e3bb0f6d4c9277cd8a` |

This is an explicit candidate attachment under a trusted native client, not
automatic startup or production authority. Manually invoking Hooks/untrusted code
in the resolver does not acquire server authentication. Public flags remain public.
Administrative selection/adoption, all-writer conversion, durable uncertainty,
archive/migration, private storage, global quiescence, CAS/fencing and recovery
authorization remain open. Local drain never proves other clients stopped. No
release, compatibility metadata or complete rules/profile claim changes.
