# Declared work register verification

Source `fde27b59b8b315fda4be7113c615459c0d07735e` implements the
[prepared register boundary](campaign-work-candidate.md) as pure functions in
`module/data-models/campaign-work.mjs`. It is not a registered Foundry model or
current command path. The existing alpha still reads and writes Actor fields.

The prepared fixture pins an empty register, one retained revision-1 `[10,20)`
claim, seven interval cases and ten retry/reuse/history/limit cases. Engineering
and semantic reviewers approved those declarations before implementation. The
twenty-seven new tests cover each case and strict context, own-data admission,
canonical raw decoding, detached freezing and preservation of unverified labels.
The full suite passes 2,471 tests; six JSON / 245 JavaScript source checks,
installed-core validation and external prose checks pass. A direct named export
shares the existing strict campaign binding helper without changing snapshot
behavior. Both reviewers independently ran the 47 combined work/snapshot tests;
engineering also compared 400 generated histories with an independent all-pairs
half-open overlap check and probed validation before matching retries.

Registration checks the complete retained history, incoming record and expected
context before a matching-ID return. An identical repeat leaves retained data
unchanged, including with a valid stale revision, at capacity or at maximum safe
revision. Different content under that ID refuses. New records require the
matching diagnostic revision, capacity below 128 and a safe revision increment.
Any overlap refuses, including new IDs over paid/incomplete retained work.
Existing overlapping history also refuses admission; the decoder supplies no
repair or replacement. Accounting/status transitions need a separate contract.

Intervals are nonempty half-open safe integer markers under one explicit
calendar; no conversion to years or wage calculation is performed. Adjacent
records may meet at an endpoint. Fixed-order records retain source-ineligible
levels/years and bounded unverified labels. Structural consistency does not
authenticate those declarations or establish an earned settlement.

## Actual archive and native storage

The exact package was installed in isolated Foundry 14.370 with Chromium
159.0.8154.6. Seventeen prepared registration vectors replayed across Node and
actual GM/role-1 clients, comparing full results or refusal codes/fields. These
are declared data-policy expectations, not independent game-rule oracles.

A GM created a disposable owner-controlled driver and public observer-level
Journal. Its `campaignWorkCandidate` flag held canonical text. Both clients
reloaded the empty register, first insertion, unchanged stale matching retry and
refusals, adjacent-before, adjacent-after and historical paid/incomplete record.
The last record retained level 9, zero attested years, interrupted work, incomplete
status, paid income and uncertain level award; it was not certified or settled.

Five GM-side pure refusals covered changed-ID content, a fresh-ID overlap, stale
new insertion, different calendar and malformed expected revision. Complete
Journal state stayed unchanged, with zero scoped `preUpdateJournalEntry` hook
observations during the five-refusal loop. The matching retry preceded that
instrumentation; unchanged full Journal/text and the reviewed pure call establish
its data behavior. No native update was invoked by these pure calls; the hook
count is not a disk-write audit. A later fresh-ID overlap
with the paid record also refused with complete Journal state unchanged.

Four deliberately GM-written unsupported raw texts survived both-client reload
exactly: future version (`work-version`), duplicate version (`work-canonical`),
overlapping retained history (`work-overlap-review`) and negative-zero interval
marker (`work-number`). No fallback data replaced them. Twenty full Actor/Journal
reload frames cover ten states; the Actor remained unchanged throughout. All
fixtures were removed and both fifteen-field original-world comparisons passed.
There were no page errors in the accepted run.

The same package first reran the prior snapshot harness: all 109 installed files
and 218 served status/hash observations matched the ZIP (the harness compares
response bytes and retains status/hash records). The configured Journal
permission denial still produced one actual owner request and one server error
acknowledgment. The prior sixteen snapshot reload frames and sixteen-field cleanup
comparisons passed. This retains the [configured public editing boundary](campaign-state-verification.md),
not a universal permission policy for every flag or document.

## Identified evidence and remaining integration

Runtime ZIP SHA-256:
`70578de2a6c12d4cdab4ef2ad94831b1f8ab360fdfde6ff3470ab88ccd4eba1b`.
Corresponding source: 384 entries / 362 files, each file checked against Git,
SHA-256 `5aad6b3e9b0a2b66479b63b15e880528fd478fff109bb635ca03dd070bfc336e`.
Work module SHA-256:
`9b6d4dd9d9ed4cdcc4b7fdead4533b159607bc9bfd26813f7ef4e6bef99133e9`.
Prepared fixture SHA-256:
`562569cea12c0e44fd819ae24057df62d3b3ff91484a715d4581acbb43e0de0a`.

External task-runtime evidence:

| File | SHA-256 |
| --- | --- |
| `campaign-work-fde27b5-results.json` | `7a683c644d7fdaf70df45271a54fc710bdd389106b4352d6295e0d28c31dd940` |
| `campaign-state-fde27b5-results.json` | `e9e722284e9b9a3c0e38601bcc235a93774efe91336d0b551310da15dbafdbe1` |

All data are public and paused. Issuer IDs and binding/calendar equality do not
authenticate a requester, trusted registry or actual history. A revision is not
CAS; a paused label is not a barrier. Erased/unregistered history cannot be
detected. No active authority, legacy conversion, action ledger, settlement
transition, resolver fencing, durable recovery, migration, private storage or
UI/AT workflow is established. Those gates remain open before command activation.
No source inventory status, denominator or certified profile changes here.
