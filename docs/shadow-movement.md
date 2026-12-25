# Movement plan comparison (lab experiment)

**This is lab evidence, not the product design.** The planner in
`experiments/architecture/shadow-movement.mjs` runs only in tests, on synthetic
public data. It is not imported by `module/` and not part of the install archive.
A test fails if runtime code starts importing it.

Issue #95 asks one question: can the saved result of a move be worked out from
saved data alone, before anything is written, and does the real document adapter
then save exactly that? Run it with `node --test tests/shadow-movement.test.mjs`.

## What is compared

The test adapter gathers one ordinary straight move through the runtime's own
`gatherVehicleMove`, copies every saved record to plain data, and hands that to the
planner. The planner calls the shared rule `planVehicleMove` and builds complete
before and after values for the three writes, in the order the adapter makes them:
the vehicle's turn state, the counter, and the encounter's record that movement has
begun. It has no access to documents, dice or updates.

| Check | Result |
| --- | --- |
| Planning a move | Writes nothing and rolls nothing. The same saved input gives the same plan. |
| Running the real command | Saves the planned values, in the planned order, with no roll. |
| Position, movement spent, allowance and trace end | Match values written by hand in the test, for five moves: straight, a quarter inch at an angle, reversing, a later step in the same phase, and the first step after another phase. |
| Saved data changes after planning | The plan is refused, for 23 kinds of change. |
| A plan missing a write, or charging the movement twice | Refused. |

The encounter writer gives each save a random `writeId`. No plan can predict it, so
the comparison checks that it changed and compares everything else, including the
revision.

## When a write fails

Each of the three writes is cancelled, rejected, and saved but reported as failed.
The state left behind is always the plan's records after none, two or all three
writes, as [ordinary move writes](architecture.md#ordinary-move-writes-issue-98)
describes:

| Failing write | Cancelled or rejected | Saved, then reported as failed |
| --- | --- | --- |
| Turn state | Nothing saved. The plan is still current and a retry meets it. | Complete |
| Counter | Turn state put back, so nothing saved. The plan is still current and a retry meets it. | Complete |
| Encounter | Turn state and counter saved. The plan is stale. The command can only spend movement the phase has left, as a further move. | Complete |

So for a write that fails while the GM's client keeps running, the runtime needs no
saved plan: it puts the move back or stops with a message for the GM. A client that
closes between two writes is different. Nothing puts the first write back then, and
these tests do not run that case.

The same plan also replays through the [recovery rehearsal](recovery-v2.md) from
#35. After an interruption before or after any write, an ordinary retry stops, and
an explicit reconciliation reaches the state the real command saved, with each
write applied once. That shows the two experiments fit together. It is not a
proposal to add a journal to the product.

## Limits

- One straight move by a car on the ground, in a public encounter. The planner
  refuses turns, special maneuvers, crashes, flight, sidecars, road fields, terrain
  Regions, unmarked-ground settings, any Wall, and a move that would first refresh
  handling, because each can add writes or rolls.
- The rule itself is shared with the runtime, so agreement says nothing about
  whether the rule matches the printed game. The hand-written values are the alpha
  profile's behavior.
- The documents are in-memory doubles. No Foundry, second client, chat transport or
  reload is involved. A counter saved somewhere other than planned, and a turn state
  that cannot be put back, are covered in `tests/movement-write-check.test.mjs`.
- A change that is made and undone between two readings is not noticed.
