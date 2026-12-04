# Classic procedure units: policy and provisional pilot

This reviewed policy defines how to turn the existing unfrozen candidate worksheet into
a consistent procedure register. It does not freeze that register, approve full
source enumeration or change the 356 identities, sixteen partial mappings and
four typed open obligations. All complete contracts and coverage totals remain
pending. The selected source remains the exact Classic PDF identified in the
[source manifest](classic-source-manifest.json).

## Accounting levels

Keep three separate inventories: source sections/pages, playable procedure units,
and catalogue/value entries. Source locators can support several units. A table
cell, equipment option, repeated paragraph, test case, code function or UI control
does not become a procedure unit merely because it has a distinct representation.
All applicable facts and variants still require coverage; grouping cannot remove
an obligation or improve a percentage by hiding it inside a parent.

A procedure unit has a coherent source-defined operation or mandatory mechanical
event with identifiable applicability, inputs, authority/choices, timing and
outcomes. Its contract must explain the complete promised operation, including
conditional rolls, costs, bookkeeping, interruptions and consequences. It may be
automatic, player-declared, referee-adjudicated or a combination. A procedure does
not need a player choice to qualify, and the UI must not manufacture one.

A new unit requires a separable operation or independently triggerable transition
with its own meaningful contract. A separate formula, branch, actor document,
update call, phase boundary or delayed continuation is not sufficient by itself.
Begin/continue/finish may belong to one lifecycle unit. Where authority, source
entitlement, declaration, required fresh inputs or outcome boundaries make a step
independently meaningful, retain a separate unit or explicit variant and justify
the boundary. Review the complete source workflow before deciding either way.

Supporting calculations, predicates, modifiers, table lookups and representations
remain named coverage obligations within their owning contracts. Their fixtures
and provenance are retained even when they supply no separate procedure credit.
A source operation's mandatory stages cannot be optional omissions merely because
they are called by another unit or implemented in a shared helper.

## Variants, catalogues and duplicates

Same-trigger branches can be variants of a canonical unit when their complete
contracts fit the same operation. Each promised family, profile and option still
needs explicit applicability, behavior and interaction coverage. An unsupported
variant remains an unmet obligation. Distinct source entitlements, choices,
timing or effects can instead justify a separate unit; common code does not prove
equivalence, and different code does not prove a separate rule.

Ordinary equipment values belong to catalogue entry accounting, with checked
source/printing, units, constraints and relevant variants. An operational behavior
such as use, deployment or replenishment must also have an owning procedure
contract. An entry's special numeric modifiers may be data within that contract;
a new independently meaningful operation may require a separate unit. Assess
catalogue compilations and expressive descriptions individually under the project
provenance rules. Neither wholesale copying nor blanket omission is implied.

Duplicate status requires checked equivalence of outcomes, restrictions,
eligibility, choices and timing for the applicable profile. Similar names or an
overlapping paragraph establish only a review link. Preserve differences as
variants/conflicts until resolved. Source absence is a bounded finding with
checked locators, never an inference from an empty candidate list.

## Candidate dispositions and evidence

Keep original candidate IDs stable while their facts are classified. An umbrella
can contribute facts to several future units; several candidates can support one
unit. Splitting, aliasing or selecting a canonical identity requires a review
record and retained references. No fact or existing evidence link disappears.
Do not label a whole mixed candidate a duplicate merely because one facet overlaps.

The initial disposition vocabulary is:

- Unit candidate: a plausible complete operation; full contract still required.
- Supporting obligation: a calculation/predicate/stage owned by another contract.
- Mixed scope: facts cross operation, lifecycle or catalogue boundaries and need
  allocation before a unit decision.
- Overlap review: possible common operation/variant, without equivalence approval.
- Open obligation: an unresolved source/workflow question, not a counted unit.

These are grouping decisions, not implementation or fidelity statuses. Existing
partial mappings can remain useful evidence for a supporting obligation without
becoming independent verified-procedure credit. Tests and native observations
retain their exact source/characterization/workflow bounds after regrouping.

## Initial review set

The following applications are proposals for source/contract review, not a unit
count or a frozen classification of every listed fact:

| Existing candidate or group | Proposed treatment and retained obligations |
| --- | --- |
| `collision.mass-modifier` | Plausible trip-start bookkeeping unit, because its retained modifier has a lifecycle distinct from a single collision. Bands/extensions are supporting values. Trip boundaries, loaded mass, other load changes and family applicability remain open; current GM recording authority is application policy. |
| `collision.ram-dice`, `collision.temporary-speed` | Supporting calculations within complete collision contracts, including the collision-type branches and damage exchange. Retain every expression/matrix/domain/rounding obligation and its fixtures; do not count each table cell or helper as an independent playable operation. |
| `handling.crash-classification`, `handling.crash-followup` | Review selection and its conditional table-one follow-up together. This grouping does not settle roll or physical-effect timing. The follow-up candidate also contains later physical continuation and firing restrictions, so it is mixed scope rather than an automatic alias. Allocate those facets to the applicable complete crash/continuation contracts before deciding units. |
| `effects.fire-extinguisher-check`, `equipment.vehicular-fire-extinguishers` | Overlap review for the installed end-turn check, with ordinary/improved variants. Equipment values and power-unit destruction are additional facets; no complete duplicate or lifecycle equivalence is approved. |
| `equipment.fire-extinguishers`, with a review link to `effects.tire-fire-and-fireproof-armor` | Mixed use/replenishment scope. Portable use has distinct reach/action/resource obligations; refill boundaries and any repair applicability need their own source/contract assessment. Fire-source success bands are variants, not automatically separate units. Retain the separate tire-fire eligibility restriction. |
| `equipment.ramplate` | Mixed contact, construction/catalogue, inspection and destruction scope. Preserve real/fake and family/physical-facing distinctions. Assign each facet before choosing units; partial contact evidence does not close the others. |
| `scenario.novice-arena` | Scenario umbrella requiring allocation of setup, participation/entry, departure and reward facts. Do not count a scenario title as a complete playable contract or invent a universal entry/exit operation from it. |
| Open obligation `character.temporary-effects` | Shared-lifecycle/source question. Existing individual effects remain obligations; the placeholder is not a universal stacking/expiry algorithm or a procedure-denominator node. |

## Review and freeze gates

Before applying these treatments, check each selected source locator and the whole
relevant operation with an independent rules/gaming reviewer. Record which facts
belong to which proposed owner, unresolved alternatives and why a boundary is
separate or shared. A provisional classification does not certify all facts in
the candidate or authorize a new runtime mechanic.

Before freezing a denominator, apply the same policy to all source candidates and
known omissions. Retain a complete accounting of every applicable fact, catalogue
entry, variant and unresolved-source bucket; give each coverage obligation a
primary owner and explicit cross-references. Every included unit needs the plan's
complete source/printing/profile contract, including preconditions, decisions,
randomness, timing/interrupts, inputs/effects, visibility and workflow. Governance
and representation work must remain visible without automatically inflating a
playable-rule denominator.

The rules owner and independent checker must approve identities, grouping,
duplicate/variant decisions and the complete section/procedure denominators
before reporting percentages. Version subsequent scope changes rather than
silently changing the denominator. Acquisition gaps, physical-printing questions,
incomplete contracts, unverified interactions, runtime acceptance and human/AT
gates remain open. This proposal changes no runtime, release or conformance claim.

## Provisional pilot record

[The structured pilot](classic-unit-pilot.json) records eight review groups under
policy revision 1. Group and facet identifiers belong to a separate `pilot.`
namespace; they are not new procedure identities. References explicitly distinguish
existing candidates from open obligations. Facets retain coverage questions and
unresolved ownership separately from group membership. Every proposed owner is
currently null: membership is a review relationship, not canonical ownership,
equivalence, a prerequisite or procedure credit. The pilot does not allocate every
fact in its referenced candidates. It leaves their source facts, IDs, order,
implementation statuses, contracts and evidence unchanged.

Independent source review approved this policy and bounded pilot scope after the
crash-timing correction above. Engineering review approved the accounting approach
with explicit facet allocation, typed references and unresolved owners. Neither
approval certifies final classifications, complete contracts or denominators.
The pilot records the exact inventory and source hashes to expose stale inputs;
it does not duplicate the external publication ledger.

`node scripts/check-unit-pilot.mjs` checks only the provisional schema, hashes,
reference identity, facet membership and nonpromotion guards. The required source
check runs it too. It reads JSON and policy text without importing linked code,
opening source PDFs, running tests or assigning source truth. Passing it cannot
establish completeness, equivalence or a denominator. Tests exercise malformed
claims, references and facet records; they are metadata checks rather than rule
oracles. Final grouping decisions require a separately reviewed schema extension.
