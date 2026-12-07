# Prepared contract: on-foot status proposals

December 7, 2026. A bounded continuation of [#19](https://github.com/sachamm/ballistic-asphalt/issues/19)
after the [native control/clock evidence](personal-effect-clock-verification.md).
This contract precedes implementation. It is an internal planning boundary, with
no new presets, payload admission, schemas, hooks, scene selection or world writes.

## Selected source and remaining decisions

Use original Classic (2014) PDF SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`,
kept in the central external library. Complete original pages 28, 35 and 36 were
rendered and inspected there. Publisher wording/images stay external; this record
states selected mechanics in original language. Physical-printing equivalence and
complete Classic conformance are not certified.

- Page 35 gives concussion incoming injury of one inside a one-inch radius for
  pedestrians/exposed cyclists, separately from temporary effects reaching two
  inches. Its effect die receives +5 for solid cover and +3 for an opening or
  breached vehicle armor. Intact intervening vehicle armor protects occupants.
- Page 28 excludes covered pedestrians from ordinary burst injury. This does not
  make the page-35 temporary-effect cover bonuses into a blanket injury rule.
  Injury exposure and temporary-effect cover must remain separate explicit inputs.
- Page 36 gives flash a two-inch, night-only, visible-grenade condition. Smoke and
  paint obstruct it. Blindness is five phases, doubled with worn working goggles.
- Gas uses a one-inch square lasting one minute, with qualifying unprotected
  people rolling once each turn and the worst result retained. That requires a
  cloud/turn/history contract beyond the existing manual maximum-per-clock helper.

Production adoption still needs an authoritative source for targets, occupants/
riders, cover/LOS classification, distance measurement, damage admission, gas
sampling/overlap/re-entry/history and the detonation/tick seam. Do not silently
resolve these by applying the ordinary blast helper to status effects. Link the
remaining rider/object work in [#18](https://github.com/sachamm/ballistic-asphalt/issues/18)
and burst/selection work in [#21](https://github.com/sachamm/ballistic-asphalt/issues/21)
without claiming either issue. This increment does not expose partial gameplay.

## Bounded pure interface

Prepare `planConcussionExposure` and `planFlashExposure` in a deterministic rules
module, imported only by their tests. They receive already-normalized inputs and
return new plain objects. No Foundry globals, random rolls, asynchronous work,
document IDs, persistence or UI are involved. Existing exposure helpers stay
unchanged. Gas has no planner in this increment; do not supply a success stub.

Common inputs:

- `domain`: `onFoot`, `occupant`, `rider` or `unknown`; only `onFoot` is supported.
  Unknown returns unresolved; occupants/riders return unsupported, without an
  empty-effects result that could be mistaken for immunity.
- `distance`: nonnegative finite tabletop inches, explicitly supplied by a future
  qualified caller. Missing/null is unresolved; invalid provided values reject.
  This module does not choose centers, edges, physical cover or scene geometry.
- `phaseOffset`: zero by default, or one explicitly. One adds a phase only to
  positive proposed clocks before an identified subsequent tick. It does not
  decide which production detonation boundary uses that compensation.

Concussion additionally receives `cover` (`open`, `solid`, `opening`, `unknown`),
`injuryExposure` (`exposed`, `blocked`, `unknown`) and an optional actual `roll`.
Injury is one only within distance one with explicit exposure; blocked gives zero.
Unknown injury exposure is unresolved when it matters. Beyond one it is irrelevant.
Effects require cover and an actual d6 within distance two. Missing roll returns a
roll requirement, not a fabricated outcome. A provided die must be an integer 1–6.
Use the existing reviewed concussion-duration helper after the explicit cover
choice. Outside two, return a planned zero with no roll consumed.

Flash additionally receives `night`, `goggles`, `lineOfSight` and `smokeOrPaint`.
Missing/null booleans mean unknown; other provided values must be real booleans. Sight/cloud inputs are
`clear`, `blocked` or `unknown`. Outside two or in daylight, plan zero. At night,
either explicit obstruction suffices to plan zero; otherwise unknown visibility
is unresolved. A visible night case needs a known goggles value, then proposes
five or ten blind phases plus any explicit positive-clock offset. It uses no die
and proposes no injury.

Relevant unknowns never default to open, visible, daytime or unprotected. Invalid
known-domain input values reject with existing rules validation. Out-of-domain
input is not mechanically interpreted. Inputs/previous plans are never mutated.

## Result contract and frozen expectations

Successful results contain exactly `status: planned`, `incomingDamage`, five
`effects` clocks and `roll` (the actual concussion die used, otherwise null).
`effects` is the existing keyed object: `unconscious`, `stunned`, `blind`,
`gasSevere`, `gasMild`. Fixture arrays are only ordered serialization of that
object, using the fixture's explicit `clockOrder`.
These are proposals, not authority to apply them or a claim that a scene target
has been admitted. A roll requirement contains `status: needs-roll`, known
`incomingDamage` and `formula: 1d6`; no effect clocks are fabricated.
Unresolved/unsupported results contain only their status and a stable reason.
A future caller must not partially apply a nonplanned result.

For normalization, missing/null domain, cover, injury exposure and sight/cloud
classification mean `unknown`; other supplied values must be declared choices.
Missing/null roll means no die supplied. Missing offset defaults to zero, while
an explicit null offset is invalid. First classify the domain; unsupported or
unknown domains are returned without interpreting their other fields. In the
supported domain, validate all provided field values before distance/daylight/
obstruction short-circuits or missing-input results. Thus an invalid supplied die
outside reach and a malformed goggles value in daylight still reject. Relevant
unknowns follow the stated unresolved/needs-roll rules, rather than validation
silently supplying an outcome.

The preimplementation fixture contains 49 literal result cases and 14 invalid
input cases. Its prepared SHA-256 is
`9c472c42232baa22ee590a2a3196237d193f91b8fcc3d6025a373ee1ec97ed84`.

The literal expected-case fixture must be prepared and independently reviewed
before implementation. Its clock order is unconscious, stunned, blind, severe
gas, mild gas. Values come from the selected source and explicit contract above,
not from executing the replacement planner. Include:

- All six concussion dice under open/solid/opening cover, with independent literal
  expectations, plus separate one-/two-inch boundary and injury-exposure cases.
- Missing die versus a real zero-effect covered roll; unknown cover/distance/
  injury exposure, unsupported rider/occupant and invalid provided values.
- Day/night, visible/blocked/unknown wall/cloud sight, goggles, exact radius and
  positive-clock offset for flash. Blocked or daylight cases need no irrelevant
  inference; provided malformed values still reject in the supported domain.
- Explicit offset one for positive clocks, with zero clocks remaining zero.
  Repeated calls return distinct objects and leave source input/result unchanged.

Before runtime production adoption, separately review source/application choices,
authenticated admission, actual geometry/occupants, gas history, persisted state,
failure boundaries and exact-archive native behavior. Passing this fixture does
not satisfy those gates, #18/#19/#21, human/AT acceptance or release approval.

## Implementation checkpoint

The source/oracle review approved the fixture at `f0aa773`; the input/result
clarifications and test harness at `53bca77` were approved before implementation.
The expected fixture hash above is unchanged. The first focused test run correctly
failed because no planner module existed; its log remains outside Git in the
owning task runtime's `evidence/planner-before-implementation.log`.

The [rules module](../module/rules/status-exposure-plan.mjs) now implements only
these two proposals. Its [test harness](../tests/status-exposure-plan.test.mjs)
passes all 70 checks: the 63 frozen expected/invalid cases plus input-validation
and independent-object checks. All 3,576 repository tests, source checks,
installed-core checks and the external Classic twelve-word prose comparison pass.
An import search finds only the test importing this module; no gameplay hook,
preset, payload list, sheet, model or manifest adopts it. Final candidate archive
identity and matching-source audit are recorded with the task PR, separately from
the earlier native control/clock input. No automatic native behavior is claimed.
