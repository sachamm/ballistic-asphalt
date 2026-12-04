# Consumed movement inputs

Preview and Commit share per-maneuver numeric admission in the sheet. Required
entries must be explicit; a deliberate blank road modifier remains zero. Native
incomplete-entry intent survives replacement until genuine correction. Commit
checks before its named save/request; Preview performs no named submission or
gameplay request and preserves the last gameplay-request history while open.

| Selected kind | Inputs used beyond distance |
| --- | --- |
| Straight | None |
| Bend / swerve | Angle and road modifier |
| Pivot | Angle and road modifier; zero angle remains accepted |
| Drift | Drift and road modifier |
| Controlled skid / swerve | Angle, skid and road modifier |
| Bootlegger / T-stop | Nonzero angle sign as direction |

The fields reflect existing alpha domains, not newly certified Classic rules.
Straight distance accepts fractions from 0.25 subject to the remaining allowance.
Other declarations use one inch, except pivot's quarter-inch step within its
complete half-move. Ordinary turns allow fractional nonzero angles up to 90°;
pivot allows zero and fractional angles through ±360°. Special direction inputs
use only the nonzero sign without a magnitude cap. Drift allows nonzero fractions
through ±0.5, retaining the calculator's near-zero rejection. Controlled skid uses
quarter-inch steps from 0.25 through one. Road modifiers are integers without the
old display-only −4…10 cap; the service still checks the complete action/outcome.

Unused controls are disabled, with cached text and incomplete-entry markers kept
for a later kind. The sheet sends stable defaults for those unused values instead
of passing them into incidental geometry/number checks. Direct service/API checks
remain unchanged. Kind changes clear movement error presentation for revalidation
but preserve incomplete markers; other action groups remain independent.

A shared permitted view seeds selected kind, enabled fields, bounds, label and
complete hint before core synchronization. Refresh avoids unchanged text writes.
Focus moves from a newly disabled input to the maneuver selector, or readable help
when the controls become unavailable. Associated errors use the existing reveal
and focus-ring clearance behavior, with notification fallback for failed current
command presentation or unrelated save/create failures.

Preview's local attempt-bound error/status works even without a shared preview
or while another sheet owns its ready graphic. Invalid local input clears only
this origin's old pending/ready result; it preserves another origin's graphic.
When field presentation fails, a visible focused status can explain rejection;
otherwise a notification remains. Input, kind/source changes, a new Preview,
Clear and close invalidate the older local attempt. Held original handlers cannot
replace a newer result or revive graphics after invalidation/close. Successful
close keeps the existing behavior of forgetting session-local feedback.

This UI increment changes no planner, geometry, service rule, persisted model,
source contract or durable recovery mechanism. It is not a complete legal-action
explanation, all numeric actions, human usability, AT or source-conformance claim.
