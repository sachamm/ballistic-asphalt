# Exact quantity representation experiment

This P0 candidate evaluates representation and arithmetic before selecting the
future profile's numeric registry. It does not activate a runtime codec, migrate
legacy Numbers, establish source-wide precision or certify a rule/procedure.
The reviewed plan requires exact game quantities to be distinct from geometry
and requires each procedure's rounding order to be stated separately.

## Proposed representation and boundary

Use a version-one record with exactly four own enumerable data fields:
`version:1`, a named `unit`, and canonical decimal-string `numerator` and
`denominator`. The fraction is reduced, its denominator positive, and zero is
always `0/1`. Numerator magnitude and denominator are bounded by signed 64-bit
maximum, `9223372036854775807` (M). The numerator range is symmetric `[-M,M]`,
deliberately excluding signed-64 minimum `-9223372036854775808`.
These are candidate representation bounds, not
source legality limits. Values outside them stop explicitly; they never saturate,
wrap, silently round or fall back to binary Number.

The candidate units are `scalar`, `cent`, `lb`, `inch`, `mph`, `degree`, `space`
and `GE`. These identify dimensions only. This list does not select legal value
granularity, signs, bounds or permitted combinations for any game procedure.
For example, supporting fractional pounds in a representation does not resolve
which printed mass band governs a weight between adjacent integer bounds.
Geometry conversion and geometric tolerances remain outside this experiment.

Use native BigInt internally, with string numeric magnitudes in serialized
records; the version remains numeric 1.
Canonical record admission requires an ordinary or null-prototype record, exact
keys/data descriptors, supported version/unit, bounded canonical integer strings
and an already reduced fraction. Reject aliases, getters, symbols, hidden or
unknown properties, arrays, custom prototypes and noncanonical records without
invoking supplied property getters or coercion/equality/serialization methods.
Inspect data descriptor
values directly. Do not use delegated equality,
coercion, serialization methods or JSON to validate the record. Enumerable data
fields can be writable or frozen; writable/configurable flags do not affect
admission. Output is a new frozen ordinary record in the fixed field order above.
This is not a proxy sandbox or an arbitrary native API security boundary.

Explicit construction from fraction strings may reduce a bounded input fraction;
construction from plain decimal text must preserve that decimal exactly. Each
fraction constructor accepts only strings matching `^-?(0|[1-9][0-9]*)$`, with
at most 38 digits each, excluding the optional minus. Negative denominators are
normalized; a zero denominator rejects. A decimal constructor accepts only
`^-?(0|[1-9][0-9]*)(\.[0-9]+)?$`, with at most 38 total mantissa digits excluding
sign/dot, and at most 18 fractional digits. Length is checked before regex/BigInt
conversion, and digit counts before arithmetic. Both constructors accept `-0`
(including decimal trailing zeros) and normalize it to `0/1`. They reject plus
signs, leading zeros, `.5`, `1.`, exponents, whitespace, commas and binary Number
inputs. Fraction inputs can exceed M before reduction, within their lexical
bounds; their reduced output must fit `[-M,M]`/positive-M denominator bounds.
Canonical imports require bounded, already-reduced canonical integer strings,
with no negative zero or negative denominator. Importing a canonical saved
record is separate from constructing one.
Legacy conversion would need its own versioned, deliberate source/semantics
contract; this experiment provides none.

## Operations and error behavior

The proposed pure API provides canonical import/copy, exact equality, same-unit
addition/subtraction/comparison, scaling by a dimensionless quantity, and division
by a nonzero dimensionless quantity. Equality returns a boolean, including false
for differing units after admitting both operands. Comparison returns -1/0/1
and rejects differing units. Other operations reject unit mismatches before
arithmetic, and scaling/division require the second operand's unit to be `scalar`.
Multiplication or division of arbitrary dimensions is outside this small API.
Both complete operands must be admitted even when identity/equality or zero
arithmetic could permit a shortcut. Returned records are detached and frozen;
no source mutation is permitted.

Integer floor and ceiling return canonical same-unit records, including for
negative inputs. There is no default rounding, money rounding,
speed quantization or automatic final-effect rounding. Procedure contracts must
select when and how rounding occurs. Division by zero, invalid shape/unit/version,
noncanonical imports and unrepresentable results have distinct reason codes.
The candidate must preserve inputs on all failures.

Every canonical operation operand is bounded before arithmetic. Raw constructor
inputs have the separate lexical limits above and are reduced before admission
as a quantity. Cross-products of two
bounded 64-bit operands and their sum are bounded intermediates even if the
reduced result fits only after cancellation. Reduce the mathematical result
before checking its output bounds, avoiding false intermediate-overflow failures.
The explicit lexical limits also bound constructor work. No ambient clock,
randomness, Foundry globals, document writes or runtime registration is allowed.

## Proposed verification and selection gates

Use independent literal expectations for canonical JSON round trips, sign/zero
normalization, equality, arithmetic, cancellation, mismatched dimensions,
floor/ceiling and both representational extremes. Cover malformed descriptors,
unsupported records/versions/units, oversized strings, noncanonical import,
division by zero and output overflow, including unchanged operands and zero
callback counts. Arithmetic tests must not regenerate expected values with the
candidate under test.

Compare deliberately chosen binary Number and decimal-text calculations, clearly
labeled arithmetic characterizations rather than newly found runtime defects.
Replay the already independently checked Classic page-19 numeric example
`14 × 2/3`, represented as scalar arithmetic `28/3` with explicit floor result 9,
through the candidate. That necessary
numeric outcome does not certify collision sequencing or all weight precision.
Other source-derived fixtures need their own prior source review and locators.

Before selection, independent reviewers must inspect the contract and
implementation, rerun boundary/round-trip tests and compare exact source-bound
fixtures. Measure bounded component work separately from existing browser
movement timings. Record candidate limitations and whether any runtime migration
is justified; passing generic arithmetic tests cannot resolve source precision,
rounding conflicts, denominator ownership, legal bounds or profile certification.
This module belongs under `experiments/architecture`, outside the runtime package.

## Recorded candidate and decision

Source `18d504322157949c709818a709bfd5dc99b902f3` implements this isolated candidate.
All 1,903 tests pass, including 84 focused quantity cases with independent literal
expectations. Both engineering and motion reviewers approved the clarified
contract and implementation, including separate raw-constructor/canonical bounds,
frozen-record admission, complete second operands, negative rounding, cancellation
before bounds checks and the limited page-19 example. These tests are arithmetic
and representation checks, not 84 newly verified game procedures.

The required source check reports six JSON files and 212 JavaScript modules;
the external prose comparison passes for 305 files at this commit. The source
archive has 326 entries / 305 files, SHA-256
`e94c0dd4edabd1a4a9316efc96e647fbd9d99806851b0b112740f3511c40c5f2`.
The 102-file runtime archive remains byte-identical to `e9a5e54`, SHA-256
`2607ea5dee5f6aa7984819df21b93ace74adb88bfc3a7277b892dc214618996a`.
The candidate, tests, fixture and benchmark script are not runtime entrypoints.
There is no installed-module activation, saved-data conversion, profile/version,
release/channel or deployment change. Prior movement timing keeps its original
archive attribution; this experiment does not supply a new movement measurement.

Retain this as a viable representation candidate for source-specific evaluation.
Do not select it as a universal numeric registry yet. Every quantity still needs
its units, legal range/precision, rounding order, intermediate bounds, dependency
interactions, serialization semantics and migration contract checked against its
procedure. This candidate deliberately has finite representational bounds and
rejects some raw decimal spellings even when another construction could produce
an equal representable fraction. Its constructor policy is not a rule restriction.
Geometry remains separate. Legacy Number values are neither reinterpreted nor
automatically converted.

## Component measurement

The clean-commit Node run uses Node 24.22.3 on the previously recorded Windows
reference machine. It retains complete literal inputs, expected and observed
records, source fingerprints and every timing sample. Each mode has 20 warm-up
batches and 200 measured batches, each with 1,000 iterations. The scale/floor mode
performs both operations per iteration. There are 1,000 measured batch samples
and 1,000,000 measured iterations across five modes; warm-ups are additional.

| Mode | p50 per 1,000 iterations | p95 per 1,000 iterations |
| --- | --- | --- |
| Canonical import | 0.554 ms | 0.612 ms |
| Decimal construction | 0.548 ms | 0.624 ms |
| Same-unit addition | 1.011 ms | 1.136 ms |
| Positive scalar scale then floor | 1.578 ms | 1.818 ms |
| Large-intermediate cancellation | 1.360 ms | 1.534 ms |

These nearest-rank statistics describe warm Node batches of the named operation
or composition. They are not individual-call percentiles, whole-action/browser/
network/paint latency, a controlled comparison with Number arithmetic, isolated
incremental cost or a speedup. Source files are matched to Git and fingerprinted
before measurement; HEAD and working-tree cleanliness are rechecked afterward.
Literal outputs and unchanged inputs are checked outside
each timed batch. A deliberately dirty-source attempt writes a new incomplete
preflight record with zero modes and an explicit error, rather than leaving a
previous completion claim as that attempt's result. Its retained artifact is a
negative control, not a timing result. It was run before the candidate commit,
while HEAD was `2f5a33b92c6c9da3e8e7e205d362ed8485ea858d` and the new files were
uncommitted; it is not a failed measurement of `18d5043`.

Both independent reviewers replayed all five retained literal cases, checked
source fingerprints and raw hashes, and recomputed all 1,000 batch sample ranks.
They matched the exact recorded results without input mutation. This does not
reenact the original timings or supply independent rule conformance.

## Transient browser semantics check

The isolated `ba-p0-lab` Foundry 14.370 runtime retains the `e9a5e54` install;
independent review matches its 102 installed files to that archive. The optional
browser harness declares that installation identity rather than freshly
fingerprinting served runtime files.
Its existing GM/owner Chromium 159.0.8154.6 clients each transiently import the
exact candidate bytes through a data URL. The harness matches those bytes to the
clean source commit and records their SHA-256
`0c0258e83cafda146dc82e81360778f3658f11c1aec18fe05dbce7e6b6c50e28`.
Fourteen checks per client cover decimal sum, signed zero, scalar product/floor,
negative floor/ceiling, large cancellation, near-one comparison, JSON round trip,
frozen output, mismatched units, overflow and zero getter calls for an
invalid second operand. All pass with no captured page errors.
Independent reviewers reproduced the case results and checked all 28 recorded
GM/owner observed/expected rows and exact snapshot equality.

Each retained before/after snapshot contains Actors, the viewed Scene, encounter,
pause, targets and controlled Tokens and is exactly unchanged. This is a pure
component import in the tested browser, not a Foundry document/API integration
or workflow. Native document APIs are read only to capture the baselines. It is not
runtime integration, whole-world mutation trace, full browser compatibility
matrix or a module-cache disposal claim. No lifecycle registration or public UI
is added.

Raw task-only records remain outside Git in the isolated runtime:

| Artifact | SHA-256 |
| --- | --- |
| `exact-quantities-18d5043.json` | `ae3971a3c8e7caf5a3a103e18dca6c1c7b55150356994ec1962de8ef35f64a7d` |
| `exact-quantity-browser-18d5043.json` | `ccc6eddd1e4593cf4c4889d79f9e1c839149592e223cda9f98376d23a12caacf` |
| `exact-quantity-preflight-dirty.json` | `9c74a463a72adb11c1a1584810554bdf108a4771da87b2fee3b9984cad4cd68d` |

Full source precision/rounding reconciliation, canonical unit ownership, profile
admission, versioned conversion/restoration, runtime use and the complete P0/P1/
P2/UX and reviewed-plan gates remain open. No inventory identity, partial mapping
count, denominator, coverage percentage or external source-ledger pointer changes.
