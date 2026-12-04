# Source geometry checkpoints for ordinary Move

Ordinary movement captures the saved source Token X/Y, rotation, width and
height, its scene ID, and numeric grid size/distance as a closed primitive copy.
The same copy supplies the center, physical dimensions and
[pixel projection](token-position-projection.md). Display interpolation does not
supply these values.

Preparation checks that copy after asynchronous participant gathering. The
ordinary Move resolver checks again after consuming its initial preparation,
before derived handling refresh, and after consuming its final preparation,
before writing the Actor's movement budget. Preview checks after its preparation
and authority/generation checks, before drawing or publishing ready feedback.
A mismatch reports that the vehicle's position, size or scene changed and asks
the user to preview again. The check itself performs no updates or dice rolls.

The initial preflight is still discarded after handling refresh. A geometry
change before a new capture, including an acknowledged change during that
refresh, can be rebuilt into a fresh final plan. This is not a requirement that
every final input equal the first preflight's input. Expenditure, maneuver
formulas and the pure planner's normalized snapshot shape are unchanged.

These are synchronous equality checkpoints, not a revision or history protocol.
They do not detect a value changing and reverting between checks. They do not
protect Actor/local-state inputs, obstacles, hazards, schemas or all scene data.
Changes during or after the subsequent asynchronous Actor update, native Token
constraint paths, failure recovery and atomicity remain separate work. Exported
gathering and drawing helpers are lower stages; another consumer of a prepared
result must check its source geometry after its own await before using it.

Focused adapter characterizations cover all eight captured fields at gather and
consumer-return boundaries for Move and Preview, plus fresh-capture/refresh and
saved-versus-animated-display controls. They do not supply source-rule outcomes,
native animation-on parity or a complete read-set guarantee. The earlier
`d99a8e1` timing evidence describes its own archive; added geometry reads require
new measurements before making a current performance claim.
