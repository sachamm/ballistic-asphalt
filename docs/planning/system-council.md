# System implementation council · Decision record

The [implementation plan](system-implementation.md) passed the second independent
review for [#94](https://github.com/sachamm/ballistic-asphalt/issues/94).
**Plan quality 9.97/10. Rules compliance for the plan 10/10.** No required
planning revisions remain. These judgments concern how to implement and test
the system. No runtime certification, human observation or source approval follows.

## Method

The council followed the GC Console pattern of versioned proposals, independent
challenge, revision and a shared implementation contract. Three AI design seats
(`source_design`, `engineering_design`, `play_design`) examined source governance,
architecture and player experience. Their initial inspection at `98aeae0` was
reconciled with the incoming #93 target-selection change at the planning baseline
`7a07204c7c145ca8a4878fcd84fdb9a4aec9e4c7`. Codex synthesized the design.
Six different AI reviewers examined the same frozen text in each round. They
scored independently, then checked their findings again on the complete revision.

Use the [existing discipline weights and review floor](team-review.md#review-method).
The unrounded weighted score must reach 9.90, every seat at least 9.80, rules
exactly 10 and zero open blockers. The equal-weight mean is also shown to make
the council result comparable across methods. Extra digits describe the arithmetic
of subjective reviews.

| Discipline and reviewer | Weight | First draft | Revised |
| --- | ---: | ---: | ---: |
| Rules compliance · `rules_verdict` | 30% | 9.80 | 10.00 |
| Foundry · `foundry_verdict` | 20% | 9.65 | 9.95 |
| User experience · `ux_verdict` | 15% | 9.75 | 9.95 |
| JavaScript · `javascript_verdict` | 15% | 9.60 | 9.95 |
| HTML/CSS and accessibility · `html_verdict` | 10% | 9.80 | 10.00 |
| Gaming and playtesting · `gaming_verdict` | 10% | 9.80 | 9.95 |
| **Weighted result** | **100%** | **9.7325** | **9.97** |
| Equal-weight mean, rounded to four decimals | | 9.7333 | 9.9667 |

The reviewed file in both commits is `docs/planning/system-implementation.md`.
Verify the content with `git rev-parse <commit>:docs/planning/system-implementation.md`.
The score record was added separately to preserve the reviewed text.

| Round | Local snapshot commit | Reviewed Git blob |
| --- | --- | --- |
| 1 · revise | `1fa041a24cc42dd621cde1c99c4dc1979048f8d1` | `f1741c7d3a4702d955bec14cb27510273d232496` |
| 2 · pass | `1e89c68d2a2b0fc4908574fc02430fa54cad5a9b` | `4c3f6e31cb43c7a51e5cb5cc0854b68a1b7cd27d` |

## Findings resolved in round two

| Reviewer | First-round failure case | Accepted revision |
| --- | --- | --- |
| Rules | A checked value could hide missing behavior. A stale decision could earn another draw. | §§2, 4 require a canonical owner for each operational facet, reject an orphaned use and retain known draws across conflicts. |
| Foundry | A backup could silently restore old history. Legacy and candidate listeners could both act. | §§3, 4, 7 require disjoint dispatch, registration before hashing, proof of continuity, exclusion of old clients and an explicit stop on uncertainty. |
| UX | A lost first reply could hide work and allow a second submission in another tab. | §§4–5 reserve and rediscover all open obligations, distinguish closing from canceling and require a deliberate correction preview. |
| JavaScript | Reused IDs or a repeated target could make an invalid receipt sequence look complete. | §§3–4 bind bounded canonical input and full effect identity. Test every prefix of A/B/A including lost status saves and changed history. |
| HTML/CSS | Rendering could dispatch another command or announce history twice. Restored focus could override a user. | §5 separates submit gestures from remote status changes, tests speech across views and respects newer focus. |
| Gaming | Ordinary play might never produce a queued effect to interrupt. Rehearsals could inflate results. | §5 uses two comparable scripted runs, checks both participants' obligations, preserves ordinary misses and counts each first attempt separately. |

The remaining uncertainties are empirical. A restricted store, cross-client exclusion,
recovery after lost history, original-source adjudication, native behavior and
human understanding still need proof. The plan specifies where to stop if that
proof is unavailable. The council did not approve implementation, release or
integration on behalf of the project owner.
