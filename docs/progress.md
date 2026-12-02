# Implementation progress

Working branch: `codex/classic-implementation`.

The first profile uses the publisher's 2014 Classic rules PDF (64 pages).
The reference PDF and extracted text are stored outside the repository in the
isolated runtime reference folder. Only original code, concise labels, numeric
relationships and publication references belong in the source tree.

The user requested on December 2, 2026 that the original-work license remain
undecided. Public release and hosting remain separate decisions.

## Movement and handling

Implemented deterministic movement schedules, turn/phase transitions, braking,
speed limits, maneuver budgets, control checks, reflexes, handling recovery,
crash effect descriptors, rectangular counter geometry and arc tests.

Validation: `node --test tests/*.test.mjs`, followed by `node scripts/check.mjs`.
Live integration and the remaining roadmap stages are still in progress.

## Combat and construction engine

Implemented attack modifiers, per-weapon/crew firing limits, ablative and metal
armor, laser reflection, internal damage layers, fire and extinguishers, collision
damage and final speeds, car/cycle/trike construction, tires, armor, loaded
ammunition, budgets, turret limits and powered performance.

Thirteen behavioral tests pass. Added a repository-content boundary check and a
comparison against external reference text for copied twelve-word prose runs.

## Persistent Foundry workflows

Implemented typed crew, tires, power, construction, mounting and combat state;
vehicle/driver/equipment sheets; designer and neutral equipment presets; original
SVG counters; persistent encounter phases; GM-authorized command processing;
movement previews; phase-end damage; firing and ammunition; hazards and crashes;
collision actions and fire processing. Eighteen behavioral tests pass, including
permission failures, persistence, stale requests and mutual phase-end attacks.

The installed Foundry 14.370 core validates and round-trips all four models.
An additive schema check preserves state from the initial scaffold. The sheet
template compiles with Foundry's installed Handlebars and escapes user text.

The isolated localhost instance is staged on port 30140 and requires license-key
activation. No license key or campaign data has been copied. Browser smoke testing
is pending activation. Additional edge-case hardening is in progress.
