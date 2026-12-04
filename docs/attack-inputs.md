# Relevant attack inputs and contextual action names

This UI increment validates the numeric controls actually consumed by a vehicle
or personal attack before saving record drafts or creating a gameplay request.
It does not add combat eligibility or replace authoritative range, geometry,
ownership, crew, resources, equipment or target-dependent limits in the services.

Direct vehicle fire and links containing aimed weapons check the attack modifier.
A ground target also checks ground X/Y; a tire target also checks its tire number.
An individual drop or all-dropped group does not consume those numbers. Personal
fire checks its modifier and, when selecting a tire, the personal tire number.
Movement, automatic-fire settings, grenades, hazards and other actions are outside
this validation scope. Link membership still uses the existing checked resolver.

Modifiers keep the service's fractional values and blank-as-zero behavior;
explicit `step=any` avoids inventing an integer restriction from HTML's default.
Native `badInput` is distinct from an intentionally empty modifier. Numeric fields
retain a local incomplete-entry latch until a real edit on that field.
Rendering or changing target part cannot silently turn such an
entry into blank-as-zero. A modifier notice explicitly permits entering 0 to
confirm no modifier. Unused-field latches do not block other attack paths or close.
Relevant tire numbers are whole and at least one. Relevant ground coordinates require a value
at least 0.25, matching the existing service minimum; scene-dependent maxima remain
authoritative service checks. This is existing alpha input admission, not a new
source-conformance or Classic-profile claim.

Errors persist beside and are described by their individual controls. Focus moves
to the first invalid relevant control. Editing clears its stale notice, and changing
the target part clears the previous path's errors. A new attack recalculates relevant
errors; unused controls cannot block another path. These local errors do not set
whole-form custom validity, save fields, retry a request or prevent closing.
The last-request panel separately records that the gameplay request was not sent.

Firing buttons retain their visible action wording and include the displayed
weapon/link name in their accessible names. Individual vehicle weapons also include
the displayed mount. Stable focus identity continues to use action/item identity,
independently of displayed names or inventory order.

Verification must distinguish source-free UI checks from rules oracles and native
workflow evidence. Cover relevant/unused controls, fractional/blank/bad input,
body/tire/ground/drop/link paths, saved drafts, rerender/focus/close, repeated names
and actual GM/owner archive behavior. Human/AT, full legal-action explanations,
complete combat contracts and durable recovery remain open.

See [the recorded verification](attack-inputs-verification.md) for exact archive
identity, native cases, failed probes and remaining limits.
