# Shared exact dollar arithmetic

Source `b41bd75d7121732d0ca8a2e47117e604a9c87aec` extracts the unused ordinary
settlement candidate's dollar arithmetic into `module/rules/dollar-text.mjs` and
adds exact positive credit. The existing campaign commands, schemas and legacy
Number balances remain unchanged. This prepares the separately reviewed
[Mechanic stage](mechanic-stage-contract-review.md); it does not implement that
planner or activate a global currency registry.

The shared candidate admits canonical nonnegative plain dollar strings, with
the same 38-mantissa/18-decimal and reduced-component maximum
`9223372036854775807` domain. Admission/addition/subtraction use BigInt without
rounding, saturation or Number conversion. Unsupported credits are rejected
after reduction of the result: a positive credit can exceed the admitted domain.
For example, adding `0.001` to `9223372036854775.807` gives an admissible reduced
result; adding `0.002` exceeds the component bound. Negative debit results refuse
without clamping. Inputs do not gain permissive aliases or coercion paths.

The ordinary planner retains its exported domain values/key order and maps the
shared errors to its existing resource/representation codes. All 77 ordinary
planner and nine synthetic-receipt tests continue to pass. Forty-six new money
tests cover literal arithmetic/inverses, exact tiny fractions, reduction before
bound checks, overflow, canonical zero, malformed/oversized text and no coercion.
The full suite passes 2,383 tests; source checks six JSON files and 237 JavaScript
modules, installed-core and external prose checks pass. Independent engineering
and semantic review found no blocker and independently checked unchanged prior
planner results and additional exact arithmetic cases.

## Packaged browser replay

The actual archive runs in isolated Foundry 14.370 / Chromium 159.0.8154.6, with
Node 24.22.3 for comparison. Twenty-two distinct money vectors (fourteen accepted,
eight refused) run once in Node and once per GM/owner browser. Literal arithmetic
expectations and error codes agree in all three environments. The existing
forty-two ordinary vectors also match in all three; their complete Node plans/
error codes additionally match the earlier `13e585d` artifact byte-for-byte in
serialized form. Frozen source fixtures still match their earlier `b4c86f1` bytes.

All 106 installed files and 212 served observations match the archive. The parent
ordinary harness asserts actual IDs, roles/world/build, frozen plans and unchanged
inputs, and compares sixteen original-world fields after reload. Both comparisons
pass. The child money harness compares a separate fifteen-field serialized world
baseline per client before/after; it records role but omits the separate GM flag.
Those comparisons pass too. Accepted records have no page errors.

These are pure component tests. They execute no campaign command and install no
mutation-attempt counters; unchanged observed state is not a measured zero-call
claim. No persistence, privacy, gameplay, UI, performance, human or AT acceptance
is inferred. Exact money representation remains candidate policy, with explicit
legacy conversion and registry selection still pending.

## Artifacts

Runtime ZIP SHA-256:
`e6dee11ddb1a0bd21107a886e95c27f4efd976bbc7c2aedd33541cd354e22058`.
Matching source has 371 entries / 349 files, SHA-256:
`6efb769eff61e13ae1b9f4de3bf3ad84565884b6bbe7c8a4e6815129adf402ed`.
Shared helper SHA-256:
`7f37cedc939fd6504873e6549f9e029e11aa9467bd528f164e061c05b56b4e05`.
Refactored ordinary planner SHA-256:
`26beaf0ef4094ceb99c5b24ad64da19bc263dff7beca559993a9f98892538f7f`.

External task-runtime records:

| Artifact | SHA-256 |
| --- | --- |
| `dollar-text-b41bd75-results.json` | `116be6ecef02a49ef9f354e3571aeb30bcace0faff67cf1c2a48a863b9eb1fbf` |
| `skill-advancement-b41bd75-results.json` | `84db08f6ab314d33553d0256f7c92fa0953a25cc654f423c11363ba0de4e376f` |

No current command/model/sheet imports the new helper or ordinary settlement
candidate. World/profile/character authority, work/training and payment history,
live dependency checks, durable receipts and recovery remain future integration
gates. Inventory identities/statuses, pilot grouping and coverage totals stay
unchanged.

Independent reviewers approved the bounded component artifacts and final wording.
