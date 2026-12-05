# Completed Mechanic learning stage: contract candidate

Prepared for independent source/operation review, before a new planner. This
original contract concerns one completed full-time learning stage and its net
earnings. It is not a campaign implementation, final inventory allocation,
certified profile or denominator claim. Candidate `character.mechanic-skill`
retains its other facts, including continuing employment at the final level.

Selected Classic PDF SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`,
PDF/printed pages 41–42, with creation context on page 38 and the explicit
ordinary-acquisition exception on page 39. The selected cached
errata manifest identifies no accepted correction for these facts. Original
pages and reference material remain in the external library.

## Operation and entitlement

The character elects full-time Mechanic work/learning at a duel arena, truck stop
or garage. A completed stage advances that character from the admitted current
level to the next and includes the corresponding net earnings. This is separate
from ordinary point-based advancement: no general/restricted points or ordinary
$1,000/three-month acquisition charge applies, and no learning or repair die is
rolled to obtain the level.
The policy fixture's `arena` identifier specifically denotes a duel arena.

| Current state | Next state | Additional full-time period | Annual net rate | Whole-period net earnings |
| --- | --- | ---: | ---: | ---: |
| Untrained | Base | 1 year | $6,000 | $6,000 |
| Base | +1 | 2 years | $8,000 | $16,000 |
| +1 | +2 | 3 years | $10,000 | $30,000 |
| +2 | +3 | 5 years | $15,000 | $75,000 |

Multi-year totals multiply the printed annual rates; they are not separately
printed lump-sum prices. Each period is additional at its own stage, not a
cumulative threshold from the character's original untrained state. Mechanic
cannot advance above +3. The separate $20,000/year employment entitlement at +3
does not award another level or become automatic passive income.

Creation remains separate. A character can begin with trained Mechanic through
the initial skill allocation and does not thereby acquire a past work period or
retrospective wages. The ordinary thirty-point starting budget cannot afford
base plus three additional levels at ten points each; that is a budget limit,
not a separate invented prohibition on a named starting level.

## Proposed settlement admission and authority

The controller chooses full-time work. The referee establishes the actual game
chronology, eligible workplace, character/current stage and completion. An
application can require an identified attestation of the **exact stage period**,
with its level award and entire net earnings still unsettled. A generic bank of
available months, a character's current level alone or a prior skill roll cannot
substitute for that history. These attestation/storage/permission choices are
application policy, not source-prescribed Foundry user roles.
The trusted reference must identify an actual work interval: issuing a new ID
cannot make the same or overlapping work newly eligible. Interval provenance and
settlement history need authenticated storage, not merely distinct identifier text.

Credit at completion is this application's accounting policy, not a source
requirement that wages remain unpaid until the final day. Already-paid annual
wages, a previously awarded level, partial or uncertain payments and overlapping
gross-income/upkeep records need review before any full-stage credit. The same
period cannot earn its full income twice. The source net amounts already account
for living expenses; this operation adds no second upkeep deduction for the same
period. Prior expense/accounting conflicts must be resolved rather than hidden.
The proposed `expenses:"net-unsettled"` field means net-income accounting awaiting
settlement; it never denotes an additional expense payable.

The candidate admits exactly one completed, full-time, stage-specific period.
An overlong period might cross into another wage/skill stage. Partial, interrupted,
part-time or extra years need adjudication/splitting; do not price them all at one
rate, invent refunds, or assert that partial work earned nothing. A future work
scheduler must retain these source/history questions. A wrong-stage or already
consumed period produces no intended resource effect and remains available for
review, rather than being rewritten to fit this operation.

## Deterministic result and representations

For the admitted whole period, increase Mechanic by exactly one level, credit
exactly its listed net earnings and consume the identified completion reference.
Record the prior state and settlement. General/restricted points, unrelated
available-month balances, prestige and encounter clock remain unchanged. Do not
apply the period again merely because a later acknowledgment is unavailable.
Uncertain persistence needs the separate recovery protocol; this source contract
grants no atomicity, idempotency, fencing or rollback guarantee.

The source periods use years. This contract introduces no new month/day calendar
conversion or fractional wage schedule. A candidate implementation may admit
only whole stages and bounded exact dollar text; those are representational
limits, not source currency precision or a universal earnings maximum. A failed
representation check must not silently round a balance or discard prior history.
Unlike a debit, a positive earnings credit can exceed the admitted magnitude;
the resulting balance must be checked as well as the input.

## Prepared expectations and remaining checks

`tests/fixtures/classic-2014-mechanic-stages.mjs` prepares four literal transitions,
periods, annual rates and derived whole-period totals before a new planner.
The −1 encoding is the existing model's untrained sentinel, not a printed
negative skill level. A separate policy fixture covers exact cash settlement,
consumed references and unchanged unrelated resources, plus refusal/review
contexts for payment history, stage identity and completion.

Independent review must confirm operation/grouping boundaries and every source
fact before implementation. Numerical admission, attestation authenticity,
current character/definition binding, duplicate receipts, legacy conversion,
saved/reloaded outcomes, recovery and accessible UI need separate implementation
and checks. The old helper's generic month-bank abstraction and automatic income
credit remain unverified; this draft changes no current character behavior or
inventory status.
