# Architecture

Target Foundry VTT v14 with native ES modules. No compilation or third-party
runtime dependencies are required for the initial scaffold.

- `system.json`: Foundry package manifest and document type declarations.
- `ballistic-asphalt.mjs`: lifecycle hooks, model and sheet registration.
- `module/data-models/`: typed persisted state for vehicles, drivers, weapons,
  and components. These are initial bookkeeping schemas, not finished construction
  rules. Add explicit migrations before changing the meaning of saved fields.
- `module/sheets/`: ApplicationV2 sheets with Foundry document form submission.
- `module/rules/`: future deterministic calculations with plain input/output data.
  Keep Foundry globals, random rolls, chat, and document mutation outside this layer.
- `templates/`, `styles/`, `lang/`: presentation and localization.
- `scripts/`: development checks.

Vehicle Actors own installed weapon/component Items. Driver Actors remain
independent records. Crew assignments and mounting rules are future work; do not
embed duplicate driver statistics in a vehicle. Numeric fields start at zero as
empty bookkeeping values, not as legal vehicle or character defaults.

Sheet inputs go through Foundry's document update mechanism. Rule services will
calculate proposed state transitions; Foundry-facing actions will validate ownership
and persist them. Never maintain a second authoritative vehicle state in the UI.

The first rules profile is intended to cover Classic. The original Pocket Box and
Deluxe variants need explicit edition decisions and separate profiles where their
procedures differ. Do not silently mix tables or assumptions across editions.

## API references

- https://foundryvtt.com/article/system-development/
- https://foundryvtt.com/api/v14/classes/foundry.abstract.TypeDataModel.html
- https://foundryvtt.com/api/v14/classes/foundry.applications.sheets.ActorSheetV2.html
- https://foundryvtt.com/api/v14/classes/foundry.applications.api.DocumentSheetV2.html

The manifest declares minimum version 14. Add a verified version only after an
actual Foundry smoke test on that build.
