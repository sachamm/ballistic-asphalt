# Native delegated Journal replacement audit

The tested role-1 player with `JOURNAL_CREATE` permission can replace an existing
GM Journal at the same supplied ID while retaining ownership that passes the
proposed observer/no-non-GM-owner check. Ordinary update/delete denial therefore
does not establish exclusive writers for authoritative Journal state. No campaign
authority or command was activated on that assumption.

This audit runs clean source `f8e4c2cf26388f1af28aad9970febc34aeb30384` in isolated
Foundry 14.370 / Chromium 159.0.8154.6. That commit contains only the prepared
[read-only selection contract](campaign-registry-candidate.md) and fixtures after
the preceding [editing-boundary audit](registry-selection-audit.md). The selector
is unimplemented. Runtime code remains identical to the preceding archive.

## Prepared scope and actual calls

Installed Journal metadata grants creation through `JOURNAL_CREATE`; the traced
root creation path and earlier [GM supplied-ID observations](native-creation-audit.md)
motivate this separate non-GM check. Installed User creation requires a GM role;
User deletion requires sufficient GM role for the target. Engineering reviewed
four expected denials and one observational replacement case before the probe.
The Journal replacement outcome was not an assumed expected rule.

Only temporary fixtures are created: two public Journals, an inactive role-4 User,
and a role-1 User explicitly granted `JOURNAL_CREATE: true`. The delegate joins a
separate browser context. Existing User permissions and credentials are unchanged.
The original role-4 GM remains active throughout. All five calls use native
document APIs with passive, target-scoped request/acknowledgment capture.

| Delegate call | Actual authenticated server result |
| --- | --- |
| Update protected observer-level Journal | Rejected; complete client-delivered source hash/marker unchanged. |
| Delete the same protected Journal | Rejected; source hash/marker unchanged. |
| Create at another existing GM Journal ID with `keepId:true` | Fulfilled; same ID/UUID now contains replacement marker B, replacing A. |
| Create at the existing inactive GM User ID with `keepId:true` | Rejected; User source hash/marker unchanged. |
| Delete that inactive GM User | Rejected; User source hash/marker unchanged. |

There is exactly one matching request and acknowledgment per call. All four
denials contain server errors identifying the authenticated delegate. Successful
creation has no server error. The replacement request explicitly includes
ownership `{default:2, actualGM:3, delegate:0}`. The canonical stored ownership
is `{default:2, delegate:0}`: the explicit GM entry is absent. This reports the
observed request/stored difference, without attributing it to an untested layer.
The delegate is not an owner of the resulting record, and its existing marker
still changed through creation. Default observer access and absence of a non-GM
owner therefore do not detect this result. A computed check of precisely that
prepared ownership rule returns true; no selector implementation is implied.

The canonical collection instance changes. The harness re-reads the collection
after each call, rather than relying on the old document reference. Both original
clients and the delegate reload before/after the five calls: six read frames
retain the replacement marker/map, unchanged protected Journal/User markers and
original active GM. The delegate's explicit NONE permission still leaves the
public marker/map in its delivered collection. This is not private storage.

All socket wrappers restore their function and own-descriptor shape. Captured
User creation requests omit password/passwordSalt fields; response capture
retains envelope keys, actual user ID and error without copying credential payloads.
The temporary context closes before User deletion. Both eighteen-field cleanup
comparisons pass, including sorted complete client-delivered User/Setting hashes
and original world documents. Hidden server-only credential state is not inspected.
The accepted run has no page errors.

## Artifacts and diagnostics

All 110 installed files and 220 original-client served responses byte-match the
runtime ZIP, SHA-256
`16bfc5f1671db97f8dbfe02da5b1a5d1f82f32d6baa1dd8503bd8ea28a664635`.
Matching source: 393 entries / 371 files, all checked against Git, SHA-256
`35896600523c677651429e2abfe455c0730bd13e1e1626162b06f2718d64258b`.

External task-runtime artifacts:

| File | SHA-256 |
| --- | --- |
| `registry-writer-policy.json` | `f59b0a7ee0bc557814fa7192cb4ce61be2f533488de97dd00aab28bfa474bc14` |
| `registry-writer-native.cjs` | `8d771d0e81313347dd7ebf543d81bf3ca356369d678274cb1ec343fc16fd7099` |
| `registry-writer-f8e4c2c-results.json` | `45e9112e223fea7cb158d0949b4626b314737ef3c72a07c463bcb1cb4d06f999` |

The first three-call partial run stopped because the harness wrongly required
the redundant GM ownership entry to survive exactly. Its cleanup passed; it is
preserved as `registry-writer-f8e4c2c-before-creator-ownership-results.json`, SHA-256
`99e6d9b950001f3bf30db0aac9aa74f9e703c727eadd4246522cbf6d0cdc1738`,
with its original harness SHA-256
`291901387995a1d850d646d1c60c521a7738e28a8d2d6e0fa0ae9f9f491ddbeb`.
A subsequent readiness diagnostic with zero writer-probe attempts is preserved as
`registry-writer-f8e4c2c-before-ready-guard-results.json`, SHA-256
`2267329146143b19b8fc57f482bb7540ee2b939431253892f6dab3c6585d3a05`.
Its injected wait referenced an undeclared `game` global. The final harness uses
`globalThis.game` readiness guards. Fixture setup/cleanup are separate native
operations; zero measured writer-probe attempts does not mean no native actions.
Neither diagnostic supplies the completed
five-case matrix or accepted page-error result.

## Storage decision consequence

Keep Journal snapshot/work/settlement codecs as declared-data experiments. Do not
activate authoritative resources based on Journal ownership, consistent bytes or
a GM-selected UUID alone under the tested creation capability. Local reference
freshness can detect a currently replaced instance after selection, but cannot
authenticate initial bytes or reveal a restored/erased history.

Evaluate a storage domain with tested creation/update/deletion boundaries before
authority activation. The User controls add evidence for the tested other-GM User
paths, alongside the earlier update denial; they do not certify every writer
origin, GM role, API, history, archive or handoff. All data remain public. CAS,
concurrent/old-writer fencing, durable recovery, complete authority routing,
conversion and UI/AT gates remain open. Existing alpha behavior and all source
inventory/profile/denominator statuses are unchanged.
