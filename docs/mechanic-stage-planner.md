# Completed Mechanic stage planner

Source `24c0834b63b6e8ee177434176e658025ba4f9962` adds the pure candidate
`module/rules/mechanic-stage.mjs`. No current command, model or sheet imports it.
Its [source contract and expectations](mechanic-stage-contract-review.md) were
frozen at `93a2622` before this planner existed. Existing alpha training and saved
characters remain unchanged.

Version-one input names a world-local Actor UUID, current level, exact dollar
balance, retained unrelated resources/clock and a selected completed period.
The period must match the character, from-level and exact additional years for
the stage, at an eligible full-time workplace. Its income, level award and net
accounting must all be unsettled. Partial/overlong/interrupted work, previous or
uncertain payments/awards and separate upkeep/gross accounting require review;
the function does not reinterpret them as earning nothing or suggest a new ID
authenticates different work.

For an admitted stage, the plan awards one level and the frozen net earnings,
consumes the selected reference and settles its three accounting states. It
preserves unrelated general/restricted points, month bank, prestige and clock;
adds no ordinary acquisition fee, point cost, upkeep debit or learning die.
The source +3 ceiling directs continuing employment to its separate operation;
starting skills confer no retrospective income.

Before/after state, costs, net-income information, empty randomness and stage
requirements are detached/deeply frozen. Serialization has stable field order.
Coded refusals identify the relevant field without echoing submitted values.
These support future UI associations; no current UI uses the candidate.

## Domain and independent checks

The shared [dollar-text candidate](dollar-text-verification.md) checks both inputs
and positive-credit results. A supported starting fraction can still produce an
unsupported reduced numerator after income: 6000 + 10^-18 refuses, whereas
6000 + 10^-15 fits the admitted component bound. This is representation admission,
not a source finding that wages are unavailable. No balance is rounded or changed
when preparing a refusal.

Safe whole counts, a positive turn/phase 1–5 retained clock and bounded inert
period/identity data are technical candidate admission. They do not prescribe
full-time campaign chronology, currency precision, authenticated work intervals
or a universal calendar. Ordinary/null-prototype own-data records are supported;
unknown fields, hidden/symbol data, accessors and custom prototypes reject without
coercion. This is not a Proxy/global-API sandbox.

Forty-one new tests cover the frozen four stage rows, four cash cases, full
settlement and eighteen policy contexts, plus result bounds, exact fractions,
unchanged resources, consumed-reference refusal, composed stages, field reasons,
immutable/ordered output and numeric/shape admission. Independent engineering and
semantic reviews approve the bounded source. The full suite passes 2,424 tests;
source checks six JSON files and 239 JavaScript modules, installed-core and
external prose checks pass.

## Actual-archive component replay

Foundry 14.370 / Chromium 159.0.8154.6 imports the actual packaged module.
Thirty-two distinct JSON inputs run once in Node 24.22.3 and once per actual
GM/owner browser: nine accepted plans and twenty-three refusals. Four source
projections, four cash/accounting cases, eighteen review contexts and six
representation/admission cases have literal expectations. Full plans and error
codes/fields match across environments; inputs remain unchanged and browser
outputs deeply frozen. Source fixtures match their earlier `93a2622` bytes.
Only the frozen source projections carry source-expected outcomes; full-plan
cross-engine agreement is component characterization.

The prior forty-two ordinary and twenty-two money vectors also pass; ordinary
serialized results still match the earlier `13e585d` artifact. Both clients'
baseline comparisons pass under the three harness scopes: ordinary sixteen
fields, money fifteen (no separate GM flag), and Mechanic sixteen. These capture
identity/world/build, complete Actors/Items/Journals/Scenes, encounter, viewed/
active scene, pause, targets, controls and message IDs. The ordinary harness
asserts known actual IDs/roles/world/build. Accepted records have no page errors.
No mutation-attempt counters, campaign commands or persisted settlements are
tested by this component replay; no gameplay, UI, performance, human or AT claim
follows from unchanged observed state.

## Artifacts and remaining integration

All 107 installed files and 214 served observations match the archive. Runtime
ZIP SHA-256:
`c8eef34ba580fac307e8efa7ea9bf9e98901eb8fead7009f698deada623716df`.
Matching source has 374 entries / 352 files, SHA-256:
`126863368879151cf4d36d3efd8a13081231984adad3a6075b862b909a7b7b66`.
Mechanic module SHA-256:
`504bd45713965d8f771e8237e33da32dc924ed9d166a3e17224357a7b7dd031e`.

| External task-runtime artifact | SHA-256 |
| --- | --- |
| `mechanic-stage-24c0834-results.json` | `9e64dc5ba394421f4cb0c71ef025e243c6996b5658449250d7311c18546d8616` |
| `dollar-text-24c0834-results.json` | `b911bc4a5eecd20580229258b817cb57742e763f726186843159958dd9cb11bb` |
| `skill-advancement-24c0834-results.json` | `711bfc641ab36459d6b73d0277fe71d4b205868b093d8086be1694c849a313c2` |

UUID equality establishes submitted-tuple consistency, not actor ownership,
world/profile/definition binding or actual interval provenance. A new ID cannot
prove work was not previously or concurrently settled. Trusted history storage,
overlap/duplicate detection, current readsets, explicit legacy conversion,
authoritative exact balances, durable receipts and uncertain-write recovery
remain integration work. The candidate supplies no persisted idempotency or
fencing. Creation, partial payroll and continuing employment remain separate
obligations. No inventory status, grouping, denominator or certified profile
changes with this module.

Independent reviewers approved the bounded component artifacts and final wording.
