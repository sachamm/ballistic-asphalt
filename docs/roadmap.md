# Roadmap

The destination is a useful, automated classic Car Wars system. Starter records
and manually editable resources are a development foundation, not the final scope.

## 0. Project setup

- Original branding: Ballistic Asphalt, system/repository ID `ballistic-asphalt`.
- Foundry v14 manifest, lifecycle entry point, typed records, starter sheets.
- Repository instructions, provenance notes, local checks, isolated runtime path.
- Live Foundry smoke test remains outstanding; see development.md.

## 1. Persistent two-vehicle tabletop

- Exercise vehicle/driver creation, six armor facings, speed and handling state.
- Install and edit weapons/components; track ammunition and current durability.
- Assign crew, mount weapons, and preserve state across reloads and reconnects.
- Verify ownership and multiplayer updates with a GM and a player.
- Record the precise Classic source and edition used for the first rules profile.

## 2. Movement and handling

- Implement turn/phase scheduling and movement allowances from verified mechanics.
- Add precise rectangular vehicle tokens, turning geometry, and movement previews.
- Resolve maneuvers, hazards, control checks, and crashes with original explanations.
- Test phase boundaries, fractional movement, reverse movement, and failed controls.

## 3. A complete duel

- Resolve weapon arcs, attack modifiers, hits, damage, and armor penetration.
- Persist ammunition consumption and internal damage; support adjudication overrides.
- Add chat results that explain inputs and outcomes.
- Run and verify a complete two-car encounter, including reconnects.

## 4. Construction and collisions

- Calculate price, weight, space, armor, power, and other construction limits.
- Add a vehicle designer with clear validation results.
- Implement collisions and additional vehicle/equipment options with source references.

## 5. Release preparation

- Follow the agreed [release policy](releasing.md); public releases are deliberate
  milestones after packaging and live testing.
- GPL-3.0-only was selected for original code, documentation, and assets on
  2026-12-02; include LICENSE, required notices, and matching release source.
- Review bundled content and compatibility wording for the actual release contents.
- Provide original icons, instructions, examples, accessibility checks, migration
  coverage, packaging, and installation/release URLs once hosting is selected.
- Add exact Foundry verification metadata after live testing.

No release, repository hosting, or publication is configured by project setup.
