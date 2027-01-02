# Roadmap status

Execution of the reviewed plan is tracked in [implementation status](implementation-status.md).

The [system implementation plan](planning/system-implementation.md) gives the current
order, dependencies and acceptance of the remaining work.

The [UI/UX workbench specification](planning/ui-ux-workbench-spec.md) gives the current
interface design. It supersedes the earlier [Phases 0–5 plan](planning/ui-ux-plan.md).

The [implementation plan](implementation-plan.md) describes the next rules,
architecture and UX work, including criteria for retaining or refactoring the
alpha. Its future completion gates do not change the delivered status below.

Remaining work is tracked in the [active TODO list](todo.md), including
[all-classic-sourcebook coverage and the collection checklist](sourcebooks.md).

## 0. Project setup — implemented

Original identity, Foundry v14 manifest, typed records, native ES modules,
repository instructions, provenance tracking and isolated development runtime.

## 1. Persistent two-vehicle tabletop — implemented and live tested

Vehicle/driver/weapon/component records, armor, tires, ammunition, power, crew
assignments and mounting are persisted through Foundry documents. GM-resolved
commands check the authenticated initiator's ownership. An original practice
scene creates two cars and drivers. Automated service tests cover saved state,
mutual attacks and an entire repeated-turn duel.

Live Foundry 14.370 testing confirms GM/player synchronization, saved sheets,
reconnects and observer restrictions. See [verification evidence](live-verification.md).

## 2. Movement and handling — implemented for the first car-duel workflow

Ten-phase Deluxe and five-phase Classic timing, speed changes, fractional movement, basic bend/drift/swerve/
pivot geometry, rectangular counters, previews, movement order and budgets,
control rolls, reflexes, recovery, hazard checks and pending crash consequences.
The GM can waive remaining movement for adjudicated exceptions. Advanced maneuvers
and edition variants outside these controls require normal tabletop adjudication.

Jumps, falls and drops over scene edges are built. So are the terrain Region
kinds for arena walls, pedestrian bunkers, curbs, crash barriers, banked
turns and steep roads that change speed. Their live Foundry verification is tracked separately (#186).

## 3. A complete duel — implemented and live tested

Weapon arcs, modifiers, line-of-fire checks, individual firing limits, linked and
automatic fire, ammunition/power expenditure, phase-end attack damage, armor and
internal compartments, tires/turrets, fire, road contact and chat outcomes.
Thirty tests cover rules and saved workflows. The deterministic duel test
continues until both guns are disabled. A separate live GM/player duel lasted
six turns through one gun's disablement, using a disclosed manual attack bonus.

## 4. Construction and collisions — implemented with GM positioning

Designer calculations include body, chassis, suspension, power, crew, tires,
armor, loaded ammunition, equipment, turret/mount restrictions, weight, space,
cargo, cost and budget. Cars, cycles and trikes have construction profiles.
Collision tools calculate impact damage, control hazards and resulting speeds.
They can classify the collision type and facings from touching counters and do
not count continued contact again. Collisions with DP-rated fixed-obstacle
Regions are resolved from the counter's contact with the Region. The GM positions
touching counters and resolves conforming movement.

## 5. Release preparation — local playable alpha candidate

[Asset sources](../assets/SOURCES.md) records the original SVG icons and the
AI-generated or AI-assisted illustrations, battlemaps and tokens.
Practice designs, a quick start, source/prose checks, native
model/template validation, additive schema checks, deterministic ZIP packaging,
checksum and isolated runtime staging are present. Existing files use labeled
controls, legends, native inputs and escaped user text.

GPL-3.0-only was selected for original project material on December 2, 2026.
Follow the agreed [release policy](releasing.md), including LICENSE, required
notices and matching corresponding source for distributed packages.
Foundry 14.370 has passed the licensed smoke test, including both themes, focused
keyboard/scroll review, hazards, crash movement and a positioned collision. The
manifest records that exact verified build. Public release publication and update
channels remain unconfigured; this task prepares a local alpha candidate only.
