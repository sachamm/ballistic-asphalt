# Construction precision and trip mass: source reconciliation

This bounded P1 review connects existing source obligations. It changes no rule,
runtime/profile, stored mass, unit identity, mapping count or denominator. The
selected Classic PDF has SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`.
Original rendered PDF/printed pages 19, 48, 49, 50 and 52 were reread; external
text search is a locator aid with no checked page mapping, not source truth or
proof of absence. Source material/search records remain in the external library.

## Related source facts

Page 19 uses trip-start vehicle weight for its damage modifier and retains that
modifier as ammunition is expended. The printed ranges use integer endpoints,
including 0–2,000 followed by 2,001–4,000 pounds. The existing integer-band oracle
does not by itself classify every fractional weight between adjacent endpoints.

Construction can produce fractional intermediate weights. Page 48 increases
reflective armor weight by ten percent; page 50 increases a steel-reinforced
tire's weight by fifty percent. Its printed 75-pound solid tire therefore gives
112.5 pounds before further changes/rounding. This selected intermediate already
has an independently checked fixture. The page-50 explicit downward rounding
instruction applies to the reinforcement's DP increase, not a universal mass rule.
The spare-tire cargo provision and armor material factors also need the complete
load/rounding contract; this note does not certify a loaded vehicle example.

Page 52 places a nearest-whole-dollar/pound instruction under **Modifying
Vehicles**, referring backward to preceding instructions. It must remain part of
this reconciliation. The source is not silent about all weight rounding. Its
applicability to original construction versus modification, exact half ties,
per-component versus final totals, intermediate
percentage stages and subsequent consumers still need the complete contract.
Do not fill the printed band gaps by discarding this instruction, by inventing a
universal ceiling, or by rounding after every multiplication automatically.
Page 49 also distinguishes the chassis's maximum-load capacity from actual
vehicle/body weight; those quantities cannot share an undifferentiated rounding
or mass input contract.

## Current implementation boundaries

The legacy scalar `damageModifier` accepts finite nonnegative Numbers and uses
threshold comparisons that also select results for fractional inputs. Ordinary
collision's legacy fallback receives `designFor(...).weight`, however, and the
construction helper rounds its aggregate weight and cost with `Math.round` before
returning them. It calculates performance from the aggregate before that final
rounding. These are existing alpha characterizations, not approved source stage
order or proof that unrounded intermediates reach this collision fallback.
The departure-record command
accepts positive safe-integer pounds as an explicit application policy; its guard
does not prove that the source forbids fractional intermediate quantities or
select a rounding stage for them.

The [quantity experiment](exact-quantity-experiment.md) can represent exact
fractions. Representability supplies neither the construction rounding rule nor
the trip-weight classification. Its generic floor/ceiling operations and positive
page-19 damage example must not become a global money/mass policy.

## Contract and accounting consequences

Retain `construction.rounding`, `construction.loaded-design`,
`construction.tire-values`, `construction.armor-values` and
`collision.mass-modifier` as existing review obligations. Related references
connect them for source/interaction review; they do not establish verified
prerequisites, equivalence or a new procedure unit. The provisional trip-mass
pilot must include fractional quantities and rounding-stage ownership questions.

A complete contract must identify the source-defined quantity at each stage,
the exact operation/percentage base, any mandated rounding and its tie behavior,
the saved departure value and later collision/performance consumers. It must
distinguish raw construction intermediates, a completed design's load, actual
departure load and the retained modifier. Until that reconciliation is approved,
these records stay pending; existing bounded fixtures/workflows retain their
original scope. No whole-book absence, completed precision registry, complete
trip/load procedure, source-conformance or runtime correction is asserted.
