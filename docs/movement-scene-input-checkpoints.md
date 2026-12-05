# Normalized movement scene input checkpoints

See the [identified archive and recorded checks](movement-scene-input-verification.md)
for unit, native fresh-capture, regression and performance evidence.

Ordinary movement captures the existing normalized obstacle and road-zone arrays
after awaited participants and the own vehicle frame. The same synchronous scene
frame supplies the planner snapshot and a separate closed expected copy in the
adapter context. It uses the existing collection order and fields: all other
vehicle Tokens' saved geometry and Token document names, and currently active hazard
zones' pose, dimensions and effective kind. Pure formulas and normalized snapshot
fields are unchanged; the source counter remains covered by its geometry checks.

The scene frame is recaptured and compared after gathering and at ordinary
Move/Preview consumers, following source geometry, participant and own-input
checks. A mismatch asks for a fresh preview before initial handling refresh,
final movement-budget persistence or Preview drawing. Expected values are not
updated by verification. Before-capture and handling-refresh changes can enter a
fresh final plan. Comparison uses the existing strict working-data copier and
structural equality, without retaining source or planner-data aliases.

This is conservative normalized-input equality. Names, collection order and
fields already present in obstacle geometry participate even if the outcome
would be identical. Nonvehicle counters and nonhazard/expired drawings do not
contribute. Destroyed vehicles still contribute under existing alpha behavior.
An Actor note or hazard checked/contact bookkeeping does not participate. A raw
hazard change that preserves its current effective kind and geometry can remain
equal, as can document replacement with the same normalized contribution.
Canonical identity/revisions for these documents are not added by this frame.

Native Token/Flag APIs and hazard-state derivation remain upstream read
boundaries; this copier does not certify their handling of arbitrary stored data,
callbacks or extensions. Malformed normalized values with unsupported structural
shapes stop movement without rewriting the source. Numeric rule validation and
historical-data certification are separate work.

These checkpoints protect the captured planner inputs only. Hazard processing
after Token persistence still reads current contacts, tires, timing, effects and
recipients. Complete hazard/control-check read sets, native walls/regions/update
constraints, change-and-revert histories, mutations after the last checkpoint or
during writes, atomicity, privacy and recovery remain open. Lower gather/draw
exports require their custom consumers to supply post-await admission. Queued
adapter mutations are not acknowledged native server updates; fresh native
capture controls must be recorded separately.
