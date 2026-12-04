# Explicit speed input

Change speed requires a number before submitting named edits or creating a
gameplay request. Blank and native incomplete entries cannot become an unintended
zero. Explicit zero remains allowed, and the existing default zero remains.
The displayed −300…300 range and 2.5 mph steps match the existing application's
numeric domain; service rules still decide acceleration, braking, reversal,
driver, equipment and encounter eligibility.

Speed has its own input/error group. Its incomplete-entry latch survives part
replacement until a genuine correction. Movement, attacks, other numeric actions
and closing named drafts do not acquire speed-field validation. Associated error
text is seeded in initial markup; invalid markers are applied during early
rendering and retained afterward;
the current field is revealed/focused after rejected-request feedback updates.
Current associated error scrolling reveals the explanation, then keeps the field
visible. The pair is shown together when it fits; taller text remains scrollable.
Native scroll margins leave clearance for the two-pixel focus outline and offset.

Only a successfully presented current `speed-input` error suppresses a duplicate
notification. Disconnected, disabled, unowned, unsupported or no-longer-current
presentation and unrelated save/create failures keep notification fallback. This
UI increment changes no speed service, model, source selection, rule or durable
recovery behavior.
