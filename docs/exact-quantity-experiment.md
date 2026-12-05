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
invoking property getters or application callbacks. Inspect data descriptor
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
