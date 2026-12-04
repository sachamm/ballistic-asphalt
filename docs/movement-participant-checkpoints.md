# Movement-order contribution checkpoints

Movement preparation records each occurrence of an encounter participant UUID
in order, its resolved document reference (or absence), and its current movement
contribution. The contribution retains the existing name, speed, Actor-type
on-foot indicator and remaining-movement calculation. Pedestrian helpers still
determine actual availability. No new participant filter or movement rule is
introduced.

Missing, destroyed and acting-vehicle entries are recorded as skipped rather
than omitted from the read records. Unchanged skipped entries remain permitted;
duplicates retain separate records. Before using a prepared result, ordinary
Move/Preview checks the current ordered UUID list and phase, synchronously
resolves canonical references again, and compares freshly calculated entries.
Included participant graphs have their supported rules metadata revalidated.
Names are included, so renaming a participant conservatively requires a new
preparation; unrelated notes do not change the contribution.

The checks run after asynchronous gathering and at the same consumer-return
checkpoints as [source geometry](movement-geometry-checkpoints.md): before initial
handling refresh, before final movement-budget persistence, and before Preview
drawing/ready feedback. A changed contribution reports that another participant
changed and asks for a fresh preview, without naming that participant. Reference
changes, appearance/disappearance, inclusion changes and same-phase membership
changes reject. Entries are separate plain primitive copies; field comparisons
preserve distinctions between nonfinite values which JSON strings would collapse.
This comparison does not certify malformed numeric records as valid rules data.

Records are rebuilt after handling refresh. A valid change before the new capture
can be used by the fresh final plan. Ephemeral references stay outside the pure
planner snapshot; its shape and movement formulas are unchanged. Conditions in
that snapshot are now detached copies, including unknown nested fields, instead
of sharing the Actor's mutable object.

These checks establish current equality only. They do not detect a change which
reverts between checks or protect mutation during/after the subsequent Actor
update. Copying conditions does not check their freshness after capture. Own
Actor inputs, driver/equipment state, obstacles, hazards, wider scene/native
constraints, durable revisions, atomicity and recovery still need their separate
contracts. Gathering/drawing exports remain lower stages; custom consumers need
their own admission and post-await revalidation. No source-conformance, complete
read-set, private-projection, animation or full P0/P3 approval follows.
