# Car Wars implementation plan review

Sacha requested six planning specialists and a different six-person review team,
with revisions until the review team scores the plan at least 9.9 out of 10.
These teams consist of AI specialist agents. Their scores assess the readiness
of the implementation plan, not proof of implemented rules or successful playtests.

## Team assignments

| Discipline | Creation agent | Independent review agent | Weight |
| --- | --- | --- | --- |
| Car Wars rules | plan_car_wars | review_car_wars | 30% |
| Foundry VTT | plan_foundry | review_foundry | 20% |
| UI and UX | plan_ux | review_ux | 15% |
| JavaScript | plan_javascript | review_javascript | 15% |
| HTML and CSS | plan_html_css | review_html_css | 10% |
| Gaming and playtesting | plan_gaming | review_gaming | 10% |

The coordinator combines proposals and records decisions. Three agents can work
alongside the coordinator at a time, so specialists run in waves. Creation agents
receive one another's findings and jointly resolve review recommendations.
Reviewers do not author the plan and receive the same frozen revision.

## Review method

Fix this method before the first review. Each reviewer supplies a score from
0 to 10, evidence tied to plan sections, blocking omissions, and specific changes
needed for approval. Reviewers judge their discipline's correctness, completeness,
clarity, practicality, dependencies and measurable acceptance criteria. They may
challenge assumptions and must not raise a score merely to meet the target.

The team score is the sum of each discipline's score multiplied by its weight.
Use the actual unrounded result for the stopping decision. Passing requires a
team score of at least 9.90, every individual score at least 9.8, and no unresolved
blocking recommendation. Scores are subjective expert judgments; extra decimal
places in the aggregate are arithmetic, not measurement precision.

An unresolved omission that prevents safe, faithful implementation caps that
discipline at 9.8. An implementation task with an owner, prerequisites and a
verifiable completion gate is not itself an omission in a plan. Distinguish
unverified source material from a missing process to verify it. Do not award
credit for future implementation tests as though they have already passed.

Freeze numbered plan snapshots before each review. Record every score and
recommendation, then map revisions to those recommendations. Re-review each
discipline on the new snapshot. Reaching the target ends planning only;
implementation, runtime verification, integration and publication remain separate.

## Review rounds

### Creation team synthesis

All six creation agents inspected the project and contributed discipline plans.
The rules, Foundry and UX specialists exchanged decisions about source-defined
choices, permission-filtered previews and command recovery. JavaScript, HTML/CSS
and gaming specialists then reconciled the architecture, rendering, oracle and
usability contracts. All six reviewed the combined draft before independent review.

Their joint corrections added versioned coverage denominators, explicit oracle
signoff, source-defined tie procedures, legacy profile migration, action identity
binding, private storage verification, a drained handoff barrier, draft-conflict
handling, role-specific usability tasks and exact participant/task counts.

Sacha clarified that the alpha may be built upon or refactored when sensible.
The plan therefore starts with an evidence-based retain/refactor/replace spike;
the current architecture and screens are not assumed to deserve preservation.

### Round 1

Reviewed snapshot: [version 1](../implementation-plan-v1.md).
SHA-256: `d6b66bff57564d564f568f3e1aca34b0b614030c8d41b09a7ac1c7f6597717e5`.
| Reviewer | Score | Required changes |
| --- | --- | --- |
| Car Wars | 9.70 | CW1 legacy conformance status; CW2 applicability and duplicate equivalence. |
| Foundry | 9.70 | FV1 document-level privacy inventory; FV2 operational quiescence before handoff. |
| UI and UX | 9.70 | UX1 designer/campaign usability; UX2 reproducible timing/submission measures. |
| JavaScript | 9.80 | JS1 action read set and effect preconditions; JS2 replay and exact-number serialization gates. |
| HTML and CSS | 9.80 | HC1 rendering/event lifecycle; HC2 criterion-level accessibility acceptance. |
| Gaming | 9.75 | GM1 designer/campaign usability beyond encounter tasks. |

Weighted team score: **9.73/10**. The threshold is not met and blocking
recommendations remain. All six disciplines require re-review after revision.

#### Rules recommendations

CW1: preserve actual legacy values/provenance with explicit conformance status;
do not give historical behavior current Classic certification automatically.
Provide deliberate correction/conversion and test legacy recovery separately.
CW2: scope each procedure by profile, option and dependencies; promised optional
procedures stay in scope when disabled. Duplicates require equivalent behavior,
restrictions and timing in that profile.

Further refinements: CW3 record errata identity, printing applicability,
authentication and precedence; CW4 make oracle fixtures fully reproducible with
initial state, choices, named randomness, versions and disagreement status; CW5
add interaction tests when rules affect one another's eligibility, timing,
resources or effects.

#### Foundry recommendations

FV1: map field audiences and actual storage for all gameplay records, not only
the journal; inspect collections, serialization and network delivery. Use genuinely
restricted storage or explicitly public information when field secrecy is unavailable.
FV2: document admission pause, stopped old workers, drained operations or safe
barrier, reload, reconciliation and new resolver activation. Lost contact may
require a controlled world/server restart. Test delayed acknowledgments and old
tabs returning. FV3: state the field-level single-writer contract for GM tools,
sheets and supported macros; out-of-band edits require reconciliation and revision
checks do not imply compare-and-swap.

#### UX recommendations

UX1: add separately counted designer and campaign usability scripts, with owners,
participants, raw pass counts, accessibility and retest criteria. UX2: define timing
start/stop events, excluded-time tags, qualifying participants, pass statistic and
what constitutes a submission; retain failed attempts and require remediation.
Also demonstrate guided/compact switching without lost choices, drafts or focus.

#### JavaScript recommendations

JS1: define action read sets and state fingerprints beyond encounter revision,
including Actor/Item/crew, Token geometry, scene scale, hazards, profile/options
and visibility-sensitive dependencies. Each effect needs preconditions; mismatches
before writes reject, after partial writes require recovery. Test external state
changes while awaiting persistence. JS2: verify deterministic ordered-effect replay
without randomness or input mutation, exact-quantity/transcript round-trips, numeric
bounds, safe representation and explicit precision rejection. JS3: run a golden
suite against retained/replacement adapters, distinguishing characterization from
conformance. JS4: specify benchmark warm-up, sample count, operation boundaries
and cache state.

#### HTML and CSS recommendations

HC1: test repeated full/partial renders, rapid updates, async view preparation,
close/reopen, one gesture/one dispatch, listener cleanup and newest-revision-only
rendering, with correct drafts/focus. HC2: use an owned WCAG criterion checklist
with pass/fail/justified not-applicable status; a failed applicable A/AA criterion
blocks the system-owned accessibility completion claim, regardless of severity.
Measure text/nontext contrast, text-spacing, keyboard/focus, zoom/reflow and
announcements. Also define search result counts, empty states, keyboard selection
and focus during filtering/sorting/paging; assess any virtualization with AT.

#### Gaming recommendations

GM1 reinforces UX1, including salvage and separate raw-count/accessibility/retest
gates. GM2: make decision preservation a rules/gaming-signed artifact describing
decision owner, choices, randomness, hidden information and effect timing. GM3
reinforces CW5's affected-procedure interaction regression selection. GM4: assign
rules/gaming/UX ownership to ordinary-play findings; wrong mechanics and severe
decision/comprehension failures block the affected scope, while presentation
changes require targeted retests. Enjoyment never authorizes rule simplification.

### Round 2

Reviewed snapshot: [version 2](../implementation-plan-v2.md).
SHA-256: `d817c824cee2051381e545500de8e96e9b80512d63670be59af4b14af0594022`.

All six creation specialists participated in revision. Rules, Foundry and UX
jointly supplied replacement contracts; JavaScript and HTML/CSS refined the
engineering/accessibility gates; gaming checked task denominators and decision
preservation. The coordinator applied the agreed changes.

| Recommendations | Revision location and response |
| --- | --- |
| CW1 | Saved data: labelled legacy compatibility and independent conformance status, historical recovery before deliberate conversion. |
| CW2-CW4 | Source verification: profile/option/dependency applicability, unresolved-source buckets, equivalent duplicates, authenticated errata, reproducible signed oracle artifacts. |
| CW5, GM2-GM3 | Source verification: signed decision contract and dependency/interaction graph with selected pairwise/higher-order regressions. |
| FV1, FV3 | Foundry authority: field audience/storage/writer inventory, document/network inspection, explicit public mode or restricted storage, shared single-writer contract. |
| FV2 | Foundry authority: operational quiescence checklist, stopped workers, late-write tests and controlled restart fallback before reconciliation. |
| JS1 | Foundry authority: complete fingerprints/read set, effect preconditions, advancing expected state through acknowledged effects, no compare-and-swap claim. |
| JS2-JS4 | Engine, architecture and verification: deterministic immutable replay, exact serialization/bounds, shared golden suite, reproducible warm/cold benchmarks. |
| UX1, GM1 | Verification: separately counted designer/campaign/GM suites, role and AT requirements, first attempts and retest cohorts. |
| UX2 | Verification: timed event boundaries, excluded-time tags, per-role nearest-rank p90, failed attempts and exact mutation-submission definition. |
| HC1-HC2 | HTML/CSS: repeated render/teardown/async lifecycle and one-dispatch tests; criterion-level A/AA checklist and measured contrast/text spacing. |
| UX and HTML optional refinements | Presentation: guided/compact switching preserves drafts/focus/options; searchable result semantics, focus and any virtualization checked with AT. |
| GM4 | Verification: owned incident classification, scope blockers, disposition and affected conformance/interaction/playtest reruns. |

| Independent reviewer | Round 1 | Round 2 | Disposition |
| --- | --- | --- | --- |
| Car Wars | 9.70 | 9.95 | CW1-CW5 closed; approved. |
| Foundry | 9.70 | 9.95 | FV1-FV3 closed; approved. |
| UI and UX | 9.70 | 9.95 | UX1-UX2 and mode-switch refinement closed; approved. |
| JavaScript | 9.80 | 9.95 | JS1-JS4 closed; approved. |
| HTML and CSS | 9.80 | 9.95 | HC1-HC2 and search refinement closed; approved. |
| Gaming | 9.75 | 9.95 | GM1-GM4 closed; approved. |

Weighted team score: **9.95/10**. Every individual score is 9.95 and every
reviewer reports no remaining material planning blocker. The unchanged stopping
rule is satisfied, so no third round is needed. All reviewers independently
verified the version 2 file hash. The final implementation plan is byte-identical
to that reviewed snapshot.

#### Independent approval rationale

The rules reviewer accepted the separate legacy conformance status, explicit
applicability/duplicate criteria, authenticated errata process, reproducible
oracles and interaction tests. The Foundry reviewer accepted the complete field
disclosure model, operational quiescence and single-writer contract. The UX
reviewer checked the auxiliary task arithmetic, timing protocol and mode changes.
The JavaScript reviewer accepted preconditions, replay/number representation,
golden adapters and reproducible benchmarks. The HTML/CSS reviewer accepted
render/teardown safety, criterion-level accessibility and search semantics. The
gaming reviewer accepted separately gated workflows, decision artifacts,
interaction selection and owned playtest findings.

The remaining 0.05 reflects execution uncertainty rather than a required planning
correction. Actual source completeness, obscure interactions, numerical accuracy,
private storage, receipt behavior, late-write recovery, migration, rendering,
contrast, assistive technology and ordinary play still need the specified evidence.
The scores approve the plan; they do not certify implemented mechanics, successful
playtests or new Foundry compatibility.

## Handoff verification

This task changes documentation only. The final plan and both frozen snapshots
have valid local documentation links. The final plan matches version 2's SHA-256.
`node scripts/check.mjs` passes: three JSON files, 25 JavaScript modules, manifest
assets, imports and template paths. `git diff --check` passes. No behavioral or
live runtime test was required for these documentation changes; the plan's future
acceptance tests have not been presented as executed results.

Worktree: `C:\Users\sacha\Projects\worktrees\ballistic-asphalt\rules-ux-plan`.
Task branch: `codex/rules-ux-plan`. No integration, packaging, deployment or
publication is performed by this planning task.
