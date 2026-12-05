# Canonical campaign request component verification

Source `38ea62178f85eb3fd9fb638b69fd854c49d6ad9a` implements the
[prepared request contract](campaign-request-contract.md): closed incoming data,
declared-subject binding, canonical text, logical lookup key, complete retained
comparison and domain-separated SHA-256. These modules have no registered caller,
Chat hook, authorization, native writer or persistent command identity.

Independent reviewers approved fifty-four policy cases and twelve complete hash
literals before implementation. Three defensive native-crypto failure cases were
added before writing the helper. Sixty-one focused tests cover the fifty-seven
policy cases and additional serialization/global-access boundaries. Review found
and corrected a namespace test that had only changed the subject; the separate
case now changes the namespace and verifies its distinct key. Both reviewers
approved the source and independently probed strict descriptors and malformed
inputs. The full 2,778-test suite, six JSON / 268 JavaScript source checks,
installed-core checks and external prose check over 402 files pass.

## Actual archive component replay

The identified clean archive runs in isolated Foundry 14.370, Node 24.22.3 and
Chromium 159.0.8154.6. Thirty-five vectors agree exactly in Node, the actual role-4
GM client and the actual role-1 owner client: base text/key/hash, eleven changed
field hashes, seven raw-text refusals, eleven specific retained-binding conflicts,
storage relocation, a foreign declared subject, caller mutation after the digest
call, accessor refusal and maximum identifier/revision values. The raw inputs
remain unchanged. Output freezing is checked for the base binding in all realms.

The base canonical text is 463 UTF-8 bytes; domain prefix plus text is 501 bytes.
Its independently prepared digest is
`sha256-v1:d2f6121ff447866ce56db5d1babfccbd9f18be56ac0516fa436eaed1190df530`.
The browser mutation case changes the caller after the digest invocation; the
unit test separately holds crypto completion to verify the captured hash input.
The component accepts a format-valid foreign subject in either client. This
demonstrates the declared-data boundary, not sender authentication or permission.

Each browser replay observes User/Actor pre-create, pre-update and pre-delete
hooks and passive `modifyDocument` requests. Both windows record zero hooks and
requests, with socket function/descriptor restoration explicitly checked and
observers removed afterward. These are bounded
client observations, not a disk-write audit. No temporary documents are created.
Both clients reload before and after replay: all twenty delivered-world comparison
fields match, including complete User and world Setting hashes, Actor/Item/Journal/
Scene data, encounter, pause, targets, controls and message IDs. No bookkeeping
exception is needed; no page errors occur. Hidden server credentials are not read.

All 119 installed files and 238 served responses byte-match the archive. Runtime
ZIP SHA-256:
`015d0968ad0a9f35eaadf2c437ef14358b163dd0a60faa12a453d9c1385252f2`.
Matching source archive: 424 entries / 402 files, all checked against Git, SHA-256:
`9221e211ea4bcea12b7d5da4c9dd5445d0d6cb340a8a08e47270560a3d11eb78`.

| Artifact | SHA-256 |
| --- | --- |
| `module/data-models/campaign-request.mjs` | `9922c26df3be0dcb47afc9edccd4d86a0a8b487dda2a1379312299b760b5244d` |
| `module/services/campaign-request-digest.mjs` | `f374a575898a1ae0fe3361b7cc5d53851ed34752ed45839bf76b2da566c99b5e` |
| `tests/fixtures/campaign-request.mjs` | `248adfb9dc8d1f457769a9182c44391fb85a530ee302485d460308e7527f98f1` |
| `tests/campaign-request.test.mjs` | `19d667d73ee043b7804a5bca64a1bd9c8025fbc7dadddf26b17c19cdd5f57c32` |
| External task-runtime `campaign-request-native.cjs` | `d1355396ff9dd6c33f955b207bcb975cc40905cbdfc18f1950a7aed35144683f` |
| External task-runtime `campaign-request-38ea621-results.json` | `5a30b03ab4eff9dac6e9af0b4e794d4854e9be67e755bfe2486434dd2ff759d4` |

The accepted result also retains Node version, harness/replay fingerprints and
each served response's status. The initial successful replay is retained as
`campaign-request-38ea621-initial-results.json`, SHA-256
`1ce5cda44096ff268bb73600a991498795727a0da842300f6b03ed256f3883dd`,
with `campaign-request-initial-native.cjs`, SHA-256
`c485d8fffbfb7f42c745f46332ca46b6fd4beaf2b91a9e955600af814f173fbb`.
It predates the additional evidence metadata. An intervening rerun refused at
the clean-source guard because verification documentation was being drafted;
no native checks ran. That diagnostic is separately retained as
`campaign-request-38ea621-dirty-docs-preflight.json`, SHA-256
`d6a87ccaecd9c89cc4b1bee5532cd4a426615a5cd200ad3184959ae38cf95293`.
The drafts were preserved externally and restored after the clean-source replay.

## Remaining gates

The current v1 User store does not retain these complete bindings or their
original root preconditions. Its global bare-ID policy also differs from the
requester's logical lookup key. A separately versioned store must explicitly
retain full identity, preserve original client revisions across internal commit,
reserve text/revision headroom and define legacy/collision/relocation/archive
handling before use. Actual hook-subject authentication, Actor authorization,
complete dependencies and writer routing, administrative selection/adoption,
durable uncertainty and safe handoff/recovery remain open. Neither a digest nor
equal current values supplies CAS, historical provenance or an old-writer fence.
Public metadata remains public. Existing alpha authority, source inventory and
profile status are unchanged; no human/AT or complete campaign workflow is tested.
