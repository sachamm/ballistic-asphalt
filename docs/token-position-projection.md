# Ordinary movement and saved Token positions

For stable geometry and unconstrained stock Token updates, the ordinary Move
adapter now projects the candidate endpoint through a plain,
versioned integer-pixel placement policy before calculating its swept path,
vehicle contacts and oil difficulty. Preview and Commit use that projected center
and heading. Commit sends the prepared X/Y/rotation patch to the Token document
without converting the center a second time. Declared movement expenditure and
maneuver formulas retain their existing application semantics.

The policy captures scale and pixel offsets from the same saved Token geometry
read. It is retained in normalized planner input and can be replayed as JSON.
Endpoint projection rounds top-left X/Y pixels and normalizes rotation; it does
not round the intermediate swept samples. Version 2 plans retain the continuous
candidate and the projected Token patch. Historical pure inputs without this
policy still produce version 1 continuous plans.

Foundry calls remain in the adapter. It admits the stock integer NumberField X/Y
and normalized AngleField rotation schema, then checks the proposed patch against
the installed public scalar `clean` and `validate` methods, including checking
that the submitted patch survives cleaning again. Validation-only choices,
custom validators and read-only fields reject admission. A tiny negative angle
that rounds up to 360 during normalization also rejects instead of emitting a
non-idempotent patch. It cleans copied finite values and
does not mutate a Token or construct a temporary Token document. Unsupported
schemas or a cleaning mismatch reject preparation. JSON canonicalizes negative
zero; geometric comparisons treat both zeros identically.

This corrects the stable-input ordinary Move discrepancy recorded in
[movement input verification](movement-input-verification.md). Rounding can
introduce or remove a contact near a pixel boundary; checking only the continuous
path and rounding at persistence would miss that consequence. These are adapter
characterizations, not independently sourced movement-rule oracles.

Scalar cleaning does not model the full native Token update pipeline. Scene
bounds, walls, terrain/regions, movement continuations, hooks and modules can
alter or prevent the actual update even with stable scalar geometry. Those
native constraint paths require separate admission and evidence; this slice
does not certify preview/commit parity for them.

The existing live admission checkpoints still apply. This is not a complete
geometry/grid read set, a compare-and-swap protocol, an atomic write or durable
recovery. Changes to saved dimensions, grid or other geometry across awaits are
not certified here. Later crash movement and Continue Special still use their
existing placement paths and require separate work. Collision sampling itself,
source conformance, full rendering/performance gates and human/AT verification
remain open.
