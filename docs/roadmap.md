# Roadmap status

## 0. Project setup — implemented

Original identity, Foundry v14 manifest, typed records, native ES modules,
repository instructions, provenance tracking and isolated development runtime.

## 1. Persistent two-vehicle tabletop — implemented; live verification pending

Vehicle/driver/weapon/component records, armor, tires, ammunition, power, crew
assignments and mounting are persisted through Foundry documents. GM-resolved
commands check the authenticated initiator's ownership. An original practice
scene creates two cars and drivers. Automated service tests cover saved state,
mutual attacks and an entire repeated-turn duel.

Remaining gate: exercise the actual sheets with a GM and player, reload both
clients, and verify observer permissions after activating the isolated test instance.

## 2. Movement and handling — implemented for the first car-duel workflow

Five-phase timing, speed changes, fractional movement, basic bend/drift/swerve/
pivot geometry, rectangular counters, previews, movement order and budgets,
control rolls, reflexes, recovery, hazard checks and pending crash consequences.
The GM can waive remaining movement for adjudicated exceptions. Advanced maneuvers
and edition variants outside these controls require normal tabletop adjudication.

## 3. A complete duel — implemented; live verification pending

Weapon arcs, modifiers, line-of-fire checks, individual firing limits, linked and
automatic fire, ammunition/power expenditure, phase-end attack damage, armor and
internal compartments, tires/turrets, fire, road contact and chat outcomes.
Twenty-six tests cover rules and saved workflows. The deterministic duel test
continues until both guns are disabled; it does not claim a live multiplayer run.

## 4. Construction and collisions — implemented with GM positioning

Designer calculations include body, chassis, suspension, power, crew, tires,
armor, loaded ammunition, equipment, turret/mount restrictions, weight, space,
cargo, cost and budget. Cars, cycles and trikes have construction profiles.
Collision tools calculate impact damage, control hazards and resulting speeds;
the GM positions touching counters and resolves conforming movement.

## 5. Release preparation — local preparation implemented; release gates open

Original SVG assets, practice designs, a quick start, source/prose checks, native
model/template validation, additive schema checks, deterministic ZIP packaging,
checksum and isolated runtime staging are present. Existing files use labeled
controls, legends, native inputs and escaped user text.

GPL-3.0-only was selected for original project material on December 2, 2026.
Follow the agreed [release policy](releasing.md), including LICENSE, required
notices and matching corresponding source for distributed packages.
Public release publication is not configured. Foundry verification metadata and
final browser/accessibility review await the licensed smoke test. These items are
not marked complete by passing rules tests.
