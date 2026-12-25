# System implementation council record

A condensed record of the review for [#94](https://github.com/sachamm/ballistic-asphalt/issues/94),
held December 15–16, 2026. The [current plan](system-implementation.md) was rewritten
on December 24 to match `main`. **The council did not review or score the rewrite.**

## Scores

AI reviewers used the [planning rubric](team-review.md#review-method). A pass needs a
weighted 9.90, every seat at 9.80 or more, rules at 10 and no open blocker. The scores
are opinions about planning texts. They approve no rule, code, migration,
accessibility claim or release.

| Discipline | Weight | Delivery plan, draft | Delivery plan, revised | Foundry review, draft | Foundry review, revised |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rules | 30% | 9.80 | 10.00 | 9.95 | 10.00 |
| Foundry | 20% | 9.65 | 9.95 | 9.85 | 9.95 |
| User experience | 15% | 9.75 | 9.95 | 9.90 | 9.95 |
| JavaScript | 15% | 9.60 | 9.95 | 9.85 | 9.95 |
| HTML and accessibility | 10% | 9.80 | 10.00 | 9.95 | 10.00 |
| Gaming | 10% | 9.80 | 9.95 | 9.95 | 10.00 |
| **Weighted** | | **9.7325** | **9.97** | **9.9075** | **9.975** |
| Reviewed commit | | `1fa041a2` | `1e89c68d` | `e1e9212c` | `eb43e9e7` |

The full original texts are in this repository's history, ending at `f07f620c`. For
example, `git show f07f620c:docs/planning/foundry-first.md`. That commit also has
`recovery-upgrade-verification.md` and `trusted-player-verification.md`, with build
hashes and test steps.

## What the council settled

- Keep the native modules, data models and sheets. Extract and test one path at a
  time instead of rewriting.
- Let Foundry own users, permissions, documents, scenes, chat, rolls and backups. Add
  only what core cannot infer: phases, obligations, facing, contact and rules costs.
- Stop on an uncertain outcome. Keep dice already rolled and never reroll them.
- Use existing sheets and chat, not a set of new workspaces.
- Keep source, automated, live, accessibility and human evidence separate.

Its larger proposals for a reservation journal, archive, replay and a move to native
Combat were not adopted. The [plan](system-implementation.md#what-changed-since-the-council)
lists what replaced them.

## Evidence from local trials

These ran on unmerged local builds in disposable Foundry 14.371 worlds, with
synthetic records. They do not describe the behavior of `main`.

- **Partial move.** Canceling the Token update left the allowance spent, the counter
  in place and no movement recorded. Both clients still showed that after a reload.
- **Native Combat.** Two moves by one car and one by another matched the existing
  path. Core then cleared both histories on a round change and on a turn change.
- **Return values.** A wall shortened a move although the call returned `false`. Undo
  restored a position but not a separate receipt. Read the saved position before
  settling a cost.
- **Mutual damage.** Two declared results survived an interruption between writes and
  settled once each, when each Actor update carried its own receipt.
- **Permissions.** Revoking access to a driver cleared the driver's name from an open
  player sheet. The browser may still have held the record.
- **Manual GM handoff.** It worked once under a controlled script. A closed browser or
  an inactive user does not prove that a late write cannot arrive.
- **Backup.** Restored copies matched under both the old and new builds. The preflight
  report found unfinished work but cannot certify a database.

The trial code and notes are on the task branches of #33, #35, #95 and #98. Their
issues decide what is merged.

## If the Combat Tracker is reconsidered

A native Combat may replace the encounter setting only if all of these pass in
disposable worlds on the supported build:

1. Costs, positions and the next obligation match the current path across phases,
   rounds, skipped turns and reloads, for linked and unlinked Tokens.
2. Core clearing movement history never restores allowance or charges twice.
3. A canceled, shortened or undone move stops for GM review.
4. Two encounters sharing Tokens never affect each other.
5. Starting, ending, deleting or reordering a Combat cannot skip pending damage.
6. An idle encounter converts and restores with exactly one authoritative copy. An
   active encounter finishes under its original format.
