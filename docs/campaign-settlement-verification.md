# Paused Mechanic settlement intent and receipt verification

Source `e75727f4449cbd3c9d9c5cf62d90a1805a5aece3` implements the
[prepared candidate contract](campaign-settlement-candidate.md) in pure
`module/data-models/campaign-settlement.mjs`. No current command or registered
model imports it, and it introduces no native writer. Existing alpha Actor
authority remains unchanged.

Before implementation, engineering and semantic reviewers checked complete
literal initial/pending/committed envelopes, a full plan, resource/work projections,
sixteen operation boundaries and nine chain boundaries. The four-stage capacity
fixture uses the four already checked stages, ending at level 3 and `127000.25`,
resource revision 4 / work revision 8. These are integration-policy expectations
over the [previously source-checked planner](mechanic-stage-planner.md), not a new
conformance profile or authenticated history.

Thirty-two new tests bring the full suite to 2,503. Source checks cover six JSON
and 248 JavaScript files; installed-core and external prose checks pass. Independent
source review also checked four-stage arithmetic, resource/interval/issuer/point
preservation, earlier-action retries with unrelated pending work, canonical
round-trips and additional malformed plans without invoking getters.

Admission reconstructs the ordered chain from its explicit initial resource/work
pair, recomputes each fixed-version plan and compares typed own data before any
serialization. All retained history, including pending and later receipts, is
validated before a matching return. New preparation records one pending plan
without advancing resources or work. Commit moves that exact plan into receipts;
derived current state then advances both revisions, Mechanic level, exact funds
and the selected period's four consumed-accounting labels. Other fields remain.
Known retries return retained results; an old settled retry preserves a different
pending action. Capacity is four receipts with no pruning or reset transition.

## Actual archive probes

The exact ZIP ran in isolated Foundry 14.370 / Chromium 159.0.8154.6. Eight
component vectors replayed across Node and actual GM/role-1 clients: initial
prepare, pending prepare/commit, settled prepare/commit, tampered pending plan,
wrong distinct commit and future version. Full results or refusal code/field
records matched; initial preparation and first commit also match the complete
preimplementation literal envelopes. These are data-policy/component checks.

Three independent disposable owner-controlled Actor/public observer-level Journal
pairs each store canonical `campaignSettlementCandidate` text. Both clients reload
the initial record and then the persisted pending plan before any resource effect.
The Actor stays unchanged: this candidate derives resources from Journal history,
and does not convert the alpha or write a projection into the Actor.

| Commit probe | Actual observation after both-client reload |
| --- | --- |
| Healthy | One receipt, no pending intent, funds `6000.25`, Mechanic 0, consumed period and revisions 1/2. |
| Native cancellation | A scoped native `preUpdateJournalEntry` hook returns false; update returns undefined and full Journal source stays unchanged. The exact pending text and prior resources survive. After inspection, an explicit update of the retained intended text reaches the expected receipt/effect. |
| Exception after response | The native update first fulfills, then the harness throws a synthetic exception. Persisted text already contains the one receipt/effect; inspection observes it. This is not an actual lost server acknowledgment, disconnect or crash. |

Each initial commit call has one scoped pre-update hook observation, including
the canceled call. This counts native update attempts, not disk writes. Each
settled retry window installs a scoped hook before calling both pure prepare and
commit: both return settled with identical full Journal/text, zero hook observations
and no native update invocation. Both clients reload the same one-receipt result.
The explicit post-cancellation update is a separate inspected action, not an
automatic retry based on undefined return.

Three deliberately GM-written unsupported raw texts remain exact after reload:
future version (`settlement-version`), duplicate version (`settlement-canonical`)
and tampered retained plan (`settlement-plan`). No derived current result or
replacement text is supplied. Thirty-two complete Actor/Journal reload frames
cover sixteen states. The three pairs are removed; both fifteen-field original
world comparisons pass and accepted evidence has no page errors.

The same archive first reruns the snapshot and work-register harnesses. Their
sixteen and twenty reload frames, separate sixteen-/fifteen-field cleanup scopes,
seventeen work-policy vectors and configured server permission denial still pass.
All 110 installed files match the ZIP. All 220 served responses byte-match it;
the raw evidence retains status/hash observations. Corresponding source has
389 entries / 367 files, all checked against the identified Git commit.

## Identified evidence and limits

Runtime ZIP SHA-256:
`16bfc5f1671db97f8dbfe02da5b1a5d1f82f32d6baa1dd8503bd8ea28a664635`.
Source ZIP SHA-256:
`06d5a9ae11f1cc07a9e1bdc6380dd94116d6afd28028c98ca7f46aa20b533281`.
Settlement module SHA-256:
`69b6fbd329a9c2d90344f00b0fa4e134ae4faaa3e24c2812a59d7623d203f756`.
Prepared fixture SHA-256:
`aaae8d03bad5f4810d095190fed1918ac0a4886ffbb238a2cc1798aa89122d4e`.

External task-runtime records:

| File | SHA-256 |
| --- | --- |
| `campaign-settlement-e75727f-results.json` | `0e70fc34c00c52b62207b6e0b2718e1fd03003d4f008486ca27d6a54972dce8f` |
| `campaign-work-e75727f-results.json` | `8730c28fea8ef089617f42cd31f96fb4c89323056e2446bfd5e88974a08d49e4` |
| `campaign-state-e75727f-results.json` | `e0e20f4a52bdcc62cd1e02b26a7f7336e98c6dff99ec6b975749ff18bac388a4` |

The tests establish the observed one-document, one-flag text behavior. They do
not establish CAS, server atomic fencing, disk durability, erased-history detection
or a barrier against old/concurrent writers. A coherent substituted initial record
and rewritten chain cannot be authenticated by structural replay. Requester IDs,
namespace and work claims remain declared metadata. Everything is public/paused;
paused state is not resolver quiescence. No trusted selection, live admission,
complete reader/writer routing, legacy conversion, private storage, archive,
production recovery or UI/AT evidence is established. Semantic changes require
a new record version and preservation of unavailable old semantics for review.
No inventory status, denominator or certified profile is promoted.

The later [writer-capability audit](registry-writer-audit.md) rules out treating
the tested Journal ownership policy as exclusive authority: a delegated creator
can replace the Journal while retaining policy-looking ownership. The historical
single-flag observations above still hold for declared data; they do not authorize
activating this storage as protected campaign state.
