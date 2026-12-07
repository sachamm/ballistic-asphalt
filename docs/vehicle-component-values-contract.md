# Selected existing component values

This bounded #9 audit covers the twenty existing fixed-value vehicle component
presets and selected construction increments for the other five component IDs.
It adds no catalogue entries or runtime behavior. Earlier medical/help and
vehicle-weapon audits remain separate evidence. The broader equipment issue,
communications, special actions and source-inventory denominator remain open.

## Source and preparation

The original Classic 2014 PDF has SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`.
Printed/PDF pp57–59 provide the selected accessories; pp48–49 supply car armor
units and material factors; p52 supplies the medium-cycle armor weight. Original
page renders and their hashes stay in the external library at
`research/9-component-values-audit`. The p50 render was inspected as a locator
and supplies no assertion. No reference processing or publisher extracts enter
Git, install archives or runtime folders. Physical-printing equivalence and
complete errata applicability are not certified by this partial reread.

`tests/fixtures/classic-2014-component-values.json` freezes literal expected
values before the comparison tests. The author derives these from the rendered
pages and arithmetic, not production exports. An independent referee must approve
the source, boundaries and literal expectations before comparison tests are added.
Only necessary numbers, neutral implementation IDs and original explanation are
recorded. There is no new complete procedure contract or conformance claim.

Author: coordinator/ballistic-asphalt/2026-12-05, 7 December 2026. Independent
checker `/root/review_upgrade_evidence` read all six complete source pages and
the identified PDF and approved the selected expectations with no findings before
comparison-test preparation. The frozen numeric fixture SHA-256 is
`b5c9dd1fa356d4a4518afa376f11a13c772253a18d5650028dbf4735fc31d0eb`.
Source approval excludes production corrections and all broader acceptance.

## Selected assertions

- Twenty listed rows include only explicit cost, weight and interior space.
  `capacity` means the stated aiming modifier, turret weapon-space allowance or
  extinguisher die threshold, according to the identified component. These are
  distinct mechanics using an existing field, not interchangeable capacities.
  Unspecified durability defaults and other application fields are not source
  facts. The normal link's price is printed on p57; its existing provenance may
  continue pointing to the linked-weapons procedure on p33.
- A midsize car has armor units of $16 and 8 pounds (p48). Material factors are
  ordinary 1/1, fireproof 2/1, reflective 1.1/1.1 and combined 2.5/1.1; bare metal
  uses 2.5/5 (pp48–49). These are independently read inputs, not imported constants.
- Three roll-frame increments use six car facings or two cycle facings (p58).
  The medium cycle's basic armor unit weighs 5 pounds (p52). Reflective body
  armor does not make the frame's bare-metal weight reflective. Expected price,
  weight and one interior space are explicit literals.
- Five material cases apply separately to each of the two aerodynamic IDs on a
  midsize car (ten increments). Values are additional purchase cost/weight.
  No claim about interior space, maneuver effects, damage or family eligibility
  follows from matching these numbers. The metal case uses ordinary metal only;
  mixed reflective-metal combinations are excluded from this selected domain.
- Five front ram increments use ten nonmetal points and, in the mixed case,
  two bare-metal points. Each expected addition is 1.5 times the actual front
  armor cost and half its weight (p57). These integral inputs avoid introducing
  a rounding-stage or half-tie policy. Other vehicle families, contact geometry,
  collision damage and destruction timing are not tested by this audit.
- Ten car wheelguard cases use the p59 $10/4-pound basic point, material factors
  and 40-pound limit. Three cases exceed that limit; the two exactly-at-limit
  material configurations and ordinary ten-point case remain valid. These tests
  check construction and the reported weight error only. Cycle/trike wheel
  variants, interception dice, damage, raising and pair controls remain outside
  this source domain. The existing five-point preset is a starting configuration,
  not a printed mandatory size.

All construction increments compare otherwise identical inputs with/without the
selected item. Fresh clones prevent a comparison from altering a preset. Use a
fixed midsize car except the explicit medium-cycle frame, no live randomness,
no world or persisted records and no encounter. Baseline totals are not themselves
newly certified here. Other equipment, cargo, quantities, refit markup, fractional
rounding, family restrictions and complete construction enumeration remain open.

Run the new focused comparisons, adjacent construction/equipment tests, full
suite and source/core/prose checks. Replay against an identified install archive
and matching source. Report a numeric discrepancy if present; do not change
production to fit a fixture without review. Node/archive agreement is separate
from actual native GM/player persistence, usability, human/AT and release gates.
