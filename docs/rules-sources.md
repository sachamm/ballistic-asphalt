# Rule sources and provenance

## Agreed direction

The prior chat, "Foundry Car Wars Search" (December 2, 2026), settled on:

- A fresh, independently written classic Car Wars implementation for Foundry v14.
- Full mechanics automation, including movement, handling, combat, damage, and
  construction. Permission from the publisher is not a prerequisite imposed by
  this project's workflow for writing original mechanics code.
- Original code, explanatory prose, examples, artwork, and interface.
- No imported code or assets from Foundry-Car-Wars-Deluxe.
- Ballistic Asphalt as the project name; `ballistic-asphalt` as system/repository ID.

The initial records track state only. No rule tables or equipment catalogues have
been copied into the scaffold. No rulebook files belong in this repository.

## Edition decisions

The first profile uses **Car Wars Classic, 2014**, the publisher's 64-page PDF:
https://www.sjgames.com/car-wars/games/classic/img/car-wars-classic-rules.pdf

Printed page numbers match PDF page numbers. The reference is kept outside Git.
Pocket Box and Deluxe procedures are not silently mixed into this profile.

## Implementation references

For each implemented procedure, record its publication, edition, page/section,
the original function or data file implementing it, and behavioral checks. Record
mechanics as formulas, values, or concise original descriptions. Do not transcribe
publisher explanations, crash narratives, worked examples, or equipment prose.

| Procedure | Pages | Original implementation | Behavioral checks |
| --- | --- | --- | --- |
| Phase timing, distances, speed changes | 7-8, 14 | module/rules/movement.mjs | tests/movement.test.mjs |
| Bends, drifts, swerves, pivot geometry | 11-14 | module/rules/geometry.mjs | tests/movement.test.mjs |
| Handling, reflexes, recovery, control | 9-10, 15 | module/rules/handling.mjs | tests/movement.test.mjs |
| Crash effects | 17-18 | module/rules/handling.mjs | tests/movement.test.mjs |
| Attack modifiers, natural-two failure, ammunition | 25-27, 33 | module/rules/combat.mjs | tests/combat-construction.test.mjs |
| Armor, internal penetration, fire | 28-31, 48-49 | module/rules/combat.mjs | tests/combat-construction.test.mjs |
| Collision speeds and opposing mass | 19-21 | module/rules/collision.mjs | tests/combat-construction.test.mjs |
| Body, chassis, suspension, plant, tires, armor and load limits | 48-54 | module/rules/construction.mjs | tests/combat-construction.test.mjs |
| Automatic and linked fire; road weapons and clouds | 31-33, 55-58 | module/services/gameplay.mjs, module/rules/hazards.mjs | tests/gameplay.test.mjs, tests/hazards.test.mjs |

Movement distances are generated mathematically using a repeating phase order.
Control thresholds are numeric functional relationships; no table artwork,
explanatory prose or crash narratives are reproduced.

Construction includes bare specifications in original data structures. Distinctive
publisher product names are replaced with neutral plant/tire identifiers. Descriptive
equipment text, layout, illustrations and stock vehicle designs are not included.

The temporary-speed relationship is calculated by rounding the damage-modifier
ratio to quarters. Maximum powered speed is rounded down in 2.5 mph steps.

Original practice vehicles and the arena are new compositions, not transcribed
stock vehicles, scenarios or maps. The vehicle and weapon SVGs are authored
directly as simple geometric shapes. Equipment presets use concise original
names and bare numerical mechanics, with no publisher catalogue prose.
