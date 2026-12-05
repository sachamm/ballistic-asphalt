# Point-based skill advancement: contract candidate

Status: prepared for independent source/operation review. This is an original
contract proposal for Classic 2014, not a completed implementation, certified
profile, final unit allocation or procedure-count claim. It retains candidate
`character.skill-advancement`, with supporting `character.running-skill`,
`character.starting-skills` and `character.mechanic-skill` references.

Source: selected Classic PDF SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`,
PDF/printed pages 38–39 and 41–42. The selected authenticated errata manifest has
no accepted correction identified for these facts. The original pages remain in
the external library. This proposal copies no publisher explanation or examples.

## Proposed operation boundary

The event spends already-awarded eligible points to acquire or improve one
ordinary skill by one level. Acquiring a new base skill also settles its stated
training and monetary requirements. Starting-character allocation is a different
event with its own pool and constraints. Mechanic learning is excluded from this
point-spending operation because the source assigns it a different, full-time
work progression; it must retain its own learning contract, not disappear from
coverage. The grouping decision needs independent review before adoption.

Awards, income, ordinary skill use, contests, and the mechanical benefits of the
new level remain separate dependencies. This operation does not award its own
points, advance encounter time, roll dice or calculate those benefits.

## Preconditions and authority

- The selected profile and skill definition are known. The character has an
  established current level or an explicit untrained state. Free starting skills
  cannot be reacquired as untrained to bypass their creation baseline.
- The referee has approved the earned general and skill-restricted balances.
  Restricted points belong only to their identified skill. An old or malformed
  Running-specific balance is retained for review and cannot fund Running.
- For new acquisition, the referee has established completion of the applicable
  three-game-month training period and the character has at least $1,000.
  A generic bank of unrelated available months is not proof of that training.
- This proposed completion settlement admits only an explicitly outstanding
  acquisition bill and point obligation. A fee or points already paid, or an
  uncertain/partial earlier settlement, must be retained for review rather than
  charged again. Debit at completion is this application's accounting policy;
  the source does not mandate that payment sequence or an attestation format.
  This review branch precedes an insufficient-current-funds reason: an already
  paid fee-only or points-only record must not first be treated as a fresh bill.
- Existing skill improvement requires no new acquisition bill or training period
  under the selected passage. No additional cost or waiting period is invented.
- The character's controller chooses the skill and eligible point allocation;
  referee authority over awards and game-world chronology is preserved.

Application policy must separately define how referee-approved balances/training
are persisted and authenticated. The source does not prescribe a Foundry user
role, a button, a transaction journal or an encounter lock.

## Choices and deterministic result

The controller chooses how many general and matching restricted points to spend;
their sum must equal the required amount, neither may exceed its available pool,
and unrelated restricted points are unavailable. An interface may propose a
spending allocation, but must expose the choice before commitment. Spending the
restricted pool first is not a source-mandated ordering.

| Transition | Required points | Additional acquisition requirements |
| --- | ---: | --- |
| Untrained to base level | 10 | $1,000 and the completed three-game-month training period |
| Base through +3, one level at a time | 10 each | None added by this passage |
| +3 through +6, one level at a time | 20 each | None added by this passage |
| +6 through +9, one level at a time | 30 each | None added by this passage |
| Further three-level bands | Ten more points per level for each next band | Continuation of the stated pattern; not a new maximum |

Running consumes general points only. Mechanic cannot use this operation. No
roll, random success, automatic point award, prestige change or unrelated resource
change belongs to this event. On completion, increase only the selected skill by
one level; subtract exactly the selected points and, for new acquisition, the
specified acquisition money. Record the training completion reference and costs.
Do not silently select a different pool, skill, training period or character.

## Timing, interruption and representations

This is campaign advancement, separate from initial creation and skill use.
The source specifies the training period for a new skill; it does not supply a
complete interruption, part-time conversion or partial-refund algorithm. A
settlement can require referee attestation that the period completed. It must
not invent partial-training arithmetic or represent every month balance as
interchangeable training already performed. A future training scheduler must
retain any further source questions rather than claim this settlement defines it.

Before mutation, insufficient resources, unknown context or missing completion
attestation produce a reason with no intended resource effect. The mathematical
result should be one immutable absolute plan. Concurrent edits, interrupted
persistence and uncertain acknowledgments require the separate recovery protocol;
this source contract supplies no atomicity, retry or rollback guarantee.

The printed point costs and level increments are whole counts. An initial
whole-count input domain is a representational admission decision for this
contract, not a universal source precision rule or a new skill maximum. Money
and training retain explicit source units. The source cost is exactly $1,000; representation limits
and currency conversion belong to the numeric registry. Do not round balances,
change legacy values or infer a global monetary precision from this one cost.

## Prepared review questions and verification obligations

1. Confirm the operation boundary and Mechanic exclusion against pages 38–39,
   41–42; preserve separate creation, award and full-time-learning obligations.
2. Confirm pool-choice authority and the Running restriction; distinguish
   source entitlement from an application spending default.
3. Confirm each level-band edge and the continuing pattern. Decide how a
   versioned numeric registry bounds supported representable levels without
   declaring an invented source maximum.
4. Review acquisition settlement/training attestation versus a full training
   scheduler. No partial-training or interruption outcome is proposed.
5. Prepare source-derived literal resource/level outcomes before changing the
   existing helper. Cover all stated boundaries, both pool extremes and a split,
   insufficient balances, Running with stale restricted points, new learning and
   Mechanic exclusion. Keep adapter/race tests separate from source outcomes.
6. Check the actual public-information workflow, permissions, input intent,
   keyboard/notes/error lifecycle and saved/reloaded costs. Durable recovery,
   broader campaign contracts and the complete Classic profile remain separate.

## Prepared literal outcomes

`tests/fixtures/classic-2014-skill-advancement.mjs` records thirteen literal
transition/cost rows, six chosen allocations and six refusal contexts before a
new settlement planner exists. Its reason codes are proposed application reasons,
not source terminology or validation-order requirements. Training approval
consumption is proposed application bookkeeping. No behavioral pass is inferred
merely from the fixture's presence.
Existing improvements preserve funds and training records. Legacy malformed or
already-paid states, incomplete attestation, numerical admission, immutable-plan
and persistence/race cases need separate application fixtures rather than being
presented as additional source-defined outcomes. The above-+9 rows are explicitly
derived from the paragraph's continuing pattern, not individually printed rows.
`tests/fixtures/skill-advancement-policy.mjs` separately prepares a full
acquisition settlement, exact decimal balance, retained unrelated month bank,
consumed completion reference and thirteen application refusal contexts. The
paid/partial/uncertain fee and point cases require review before new deduction;
missing, unrelated, incomplete or consumed training cannot be substituted.
These are proposed accounting/admission outcomes, pending implementation and
independent engineering review, rather than additional source facts.

The existing alpha automatically spends restricted points first and its pure
advancement helper can consume a stored Running-specific balance. Its available
month bank is also a compatibility abstraction. These observations identify
review targets; no source or stored character behavior changes with this draft.
