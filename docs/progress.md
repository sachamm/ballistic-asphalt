# Implementation progress

The implementation baseline was merged in PR #1. The following sections record
historical implementation milestones. Current licensed results are in
[live verification](live-verification.md); the earlier activation blockers below
were resolved on December 2, 2026.

The first profile uses the publisher's 2014 Classic rules PDF (64 pages).
The reference PDF and extracted text are stored outside the repository in the
central external library described in [reference ingestion](reference-ingestion.md).
Only original code, concise labels, numeric
relationships and publication references belong in the source tree.

The initial implementation left the license undecided. Later on December 2, 2026,
Sacha selected GPL-3.0-only in the release-process chat; that choice is preserved
when reconciling this branch with main. Public releases remain separate decisions.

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

## Gameplay hardening and practice scene

Added swept counter contact, side-compartment damage distribution, opposite-side
armor, individual tire and turret attacks, pending roll/vault consequences,
reverse-stop timing, movement ordering, full-phase movement checks, consecutive
turn sustained fire, linked volleys, scheduled automatic fire, mine/spike/oil
contact, smoke/paint visibility and persistent paint effects. Commands authorize
the authenticated Foundry hook initiator, never a claimed message author.

Twenty-six tests pass, including an entire deterministic two-car duel through
weapon disablement across repeated turns. This exercises the real gameplay
service with a document adapter; it is not a multiplayer browser test.

Added a settings menu that creates original practice vehicles, drivers and an
arena. Original project material now uses the subsequently selected GPL-3.0-only.

## Local release preparation

Prepared version 0.1.0 with a quick start, change notes, architecture and test
instructions, native ZIP packaging and SHA-256 output. Archive integrity and
the exclusion of reference files were checked independently with Python zipfile.
The manifest now also passes Foundry's installed BaseSystem schema validator.
Controlled skids and mount-aligned road markers were added during the review.

All 26 behavioral tests, source checks, installed-core checks and reference-text
comparison pass. Browser layout, actual GM/player persistence and reconnects
remain unverified until the user activates the isolated Foundry instance. No
verified build or public release is claimed. The subsequent GPL selection and
release policy from main are included in the integration branch.
