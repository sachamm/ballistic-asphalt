# Exact point-based advancement planner

Source `13e585d0e30033c847b9485d51067cd448a61057` adds the pure candidate
`module/rules/skill-advancement.mjs`. No current command, model or sheet imports
it. The unused module is included in the archive; existing alpha character
advancement and saved records are unchanged. The reviewed
[contract and expectations](skill-advancement-contract-review.md) were committed
at `b4c86f1` before this planner existed.

The closed version-one input carries skill/level, general and matching-specific
balances, both chosen spends, exact dollar text, an unrelated month-bank balance
and selected training or null. Detached, deeply frozen before/after state and
costs retain stable serialized ordering despite input property order. The random
transcript is empty; no Foundry globals, clocks or ambient dice are read.

Running spends general points only, retaining unused hypothetical old restricted
points. Mechanic needs its separate operation. Missing free baselines cannot be
bought again. New acquisition requires completed matching training and outstanding
fee/point obligations; old/partial/uncertain payments require review before new
deductions. It consumes that completion reference and settles both obligations.
Existing improvement requires selected `training:null`, preserves funds and
consumes no completion. An adapter must not use that null to erase unrelated
training/history. The month bank is preserved in either operation.

## Candidate domain and checks

Whole-count inputs use nonnegative safe integers, with −1 additionally admitted
as the model's untrained sentinel. Derived level/cost must remain safe; BigInt
compares chosen point sums without transient Number rounding. These bounds are
representation policy, not source skill maxima or universal precision rules.

Canonical nonnegative plain dollar strings reject signs, exponents, leading
zeros, dangling dots and trailing fractional zeros. Limits are 38 mantissa digits,
18 decimal places, and reduced numerator/denominator no greater than
`9223372036854775807`. BigInt subtracts exactly $1,000 for acquisition, without
Number conversion or rounding. This is a candidate domain for this procedure;
global registry selection and deliberate legacy Number conversion remain open.

Own-enumerable data fields reject accessors, hidden/symbol/unknown fields and
custom prototypes without coercion or accessor reads. Ordinary/null-prototype
records are supported; training IDs/states are bounded. This is not a Proxy or
global-API sandbox. Coded refusals still need field associations and distinct
representation/resource/adjudication explanations in a future UI.

Seventy-seven tests cover the frozen thirteen bands, six allocations, six
source-context refusals, acquisition policy and thirteen policy refusals, plus
exact-money/count boundaries, unchanged resources, immutable/detached plans,
ordering, shapes and consumed-reference admission. Independent source,
engineering and accessibility reviews approved the bounded module. The full
suite passes 2,328 tests, source checks six JSON files and 230 JavaScript modules,
installed-core and external prose checks pass.

## Actual-archive component replay

Foundry 14.370 / Chromium 159.0.8154.6 imports the actual installed module.
Forty-two distinct vectors run once in Node 24.22.3, once in the actual GM client
and once in the owner client. They comprise nineteen source-derived successes,
six source-context refusals, fourteen application-policy cases and three
representation cases: twenty-one accepted plans and twenty-one refusals overall.
Every browser result matches Node's serialized plan/error exactly; browser
inputs remain unchanged and outputs deeply frozen. Both source fixtures are
byte-checked against their earlier `b4c86f1` commit, not regenerated from code.
Only the frozen source projections supply source-expected outcomes; agreement
on the remaining plan fields is cross-engine component characterization.

These are pure component observations, not executed campaign commands or saved
settlements. No update-attempt counters are installed, so no measured zero-call
claim follows. Both clients' sixteen baseline fields remain unchanged after
reload: user/role/GM flag/world/build, complete Actors/Items/Journals/Scenes,
encounter, active/viewed scene, pause, targets, controls and message IDs. Known
IDs, roles 4/1, world/build are asserted. Accepted runs have no captured page errors.

All 105 installed files and 210 served observations match the candidate archive.
Runtime ZIP SHA-256:
`f365a0a2112f4cde0e293699a20f814f3b26b9684baec7cc2c36c2b4214264b4`.
Matching source has 360 entries / 338 files, SHA-256:
`af882e6c44a9b641dc98644bbe5ff22ba76044fe8b285a5f3834d1dcfb17f8a8`.
Planner SHA-256:
`3b7758a0a79156cbe99355e34c3fa221e40a48b01f5bd2380cb0c4383dd39e37`.

External task-runtime `skill-advancement-13e585d-results.json` has SHA-256
`4457816e9a4a62cb151d6b9b5bd93ae6734ccb52ccf71b25494142ff3e3c317b`.
An initial connection attempt preceded server readiness and produced no browser
cases. It remains as `skill-advancement-13e585d-startup-results.json`, SHA-256
`1f82edc8acf050c881de67aeabe8c26e2778f4aa2215c57de6b4fb939123bc1f`.
The accepted rerun followed observed server/listener readiness; product source
did not change. No layout, performance, gameplay, UI, human or AT claim follows.

The plan identifies a skill/submitted tuple, not an authenticated character,
profile, training issuer or definition. `specific` assumes an upstream-admitted
balance belonging to the selected skill. Training/payment provenance, unrelated
history preservation, live readsets, document binding, legacy conversion and
accessible workflow remain adapter work. Local consumed-reference refusal is not
persisted idempotency or fencing. Durable receipts, uncertain-write recovery,
archive/migration and registry gates remain open. No inventory status, procedure
denominator or certified profile changes.

Independent reviewers approved the bounded component artifacts and final wording.

The later [shared-dollar extraction](dollar-text-verification.md) preserves the
ordinary candidate's domain and complete tested plans/error codes. Its identified
archive and component results are separate from this historical source snapshot.
