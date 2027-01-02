# Ballistic Asphalt

Classic vehicular combat for Foundry VTT v14.

An independent, unofficial system compatible with the classic
[Car Wars](https://www.sjgames.com/car-wars/) rules. Not affiliated with or endorsed by
Steve Jackson Games. The code, explanations, practice designs and arena
layouts are original. The assets include original SVG icons, plus
AI-generated or AI-assisted illustrations, battlemaps, and tokens
made for this project, each recorded in [assets/SOURCES.md](assets/SOURCES.md).

Car Wars, Autoduel, AADA and Uncle Albert's are trademarks or registered trademarks of
Steve Jackson Games Incorporated. They are used here only to identify the
game this system is compatible with.

## Playable alpha 0.2.0-alpha.1 (not yet released)

New worlds default to Deluxe Edition (1985), with ten phases per turn. Classic
(2014) uses five. The ruleset and enabled publications determine which options
are available. The system supports cars, cycles, trikes, racing vehicles, ten-wheel trucks, buses,
tractor-trailers, car trailers, boats, personal watercraft, hovercraft and helicopters.

Start with a two-car practice duel. Use the Tactical Workbench to manage a
character in the Driver Hub, fit a vehicle with the Vehicle Blueprint and
Equipment Catalogue, and run movement and attacks from the Tactical Bar.
Canvas gizmos preview moves, and the side-elevation view shows changes in height.
The system resolves control rolls, crashes and phase-end damage. The GM places
counters at contact and adjudicates unresolved collisions.

The Sample Library includes 50 drivers and 105 vehicles across the two rulesets,
plus 70 battlemaps shared by both. See the [quick start](docs/quick-start.md)
for setup and controls.

Automated rules and saved-workflow tests pass. Live testing on Foundry 14.370 includes two connected
GM/player clients, a six-turn duel through weapon disablement, simultaneous damage,
ownership restrictions, reconnects, saved records, hazards, crashes and collisions.
See [the verification record](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/live-verification.md) for test conditions and
limits. The installed core also validates the manifest, four models and templates;
additive schema checks preserve scaffold records. An earlier packaged
rehearsal of 0.2.0-alpha.1 passed installation, two-client, saved-record and duel
checks on Foundry 14.371. These results do not verify the final archive.
The unreleased equipment additions have automated/core checks; their live
multiplayer verification remains on the [TODO list](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/todo.md).

## Development

Use Node.js 24.22.1 or later when checking against the installed Foundry v14 core.
The rules tests require Node.js 22 or later. No dependency installation or build
step is required.

```powershell
node --test tests/*.test.mjs
node scripts/check.mjs
node scripts/check-originality.mjs
node scripts/check-foundry.mjs <installed-foundry-app-directory>
node scripts/package.mjs
```

Packaging creates a local ZIP and SHA-256 checksum in ignored dist/. See
[development instructions](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/development.md) for isolated staging and testing.
Read [AGENTS.md](https://github.com/sachamm/ballistic-asphalt/blob/main/AGENTS.md), [architecture](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/architecture.md), and
[progress](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/progress.md) before changing source.

## Release process

Follow [the release policy](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/releasing.md): task branch, reviewed integration
into `main`, packaged candidate, isolated Foundry testing, then deliberate
publication. Development commits do not automatically become releases. The policy
also records milestone expectations, update channels, and deviation reminders.
The [release checklist](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/release-checklist.md) shows who does each step.

## Sources and licensing

See [source decisions](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/rules-sources.md), [licensing](docs/licensing.md),
[clean-room policy](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/CLEAN_ROOM_AND_LEGAL.md), and
[roadmap status](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/roadmap.md). The [active TODO list](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/todo.md) includes
[classic sourcebook coverage](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/sourcebooks.md). Publisher references stay
in the [central external library](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/reference-ingestion.md), outside Git and
the install archive. A local source scan checks for runs of nine words shared with the books;
short labels, numeric mechanics and artwork provenance are reviewed separately.
No upstream implementation, publisher prose, rulebook files, artwork, logos or
stock vehicle designs are bundled.

The [implementation plan](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/implementation-plan.md) sets the rules-fidelity,
architecture, UX and verification work for completing Classic and expanding
sourcebook support. Its [team review record](https://github.com/sachamm/ballistic-asphalt/blob/main/docs/planning/team-review.md) tracks
independent specialist reviews and revisions.

Copyright (C) 2026 Sacha.

Unless separately identified, the project's original code, documentation, and
assets are licensed under the GNU General Public License, version 3 only
(`GPL-3.0-only`). You may redistribute and modify them under those terms.
The project is provided without warranty, including any implied warranty of
merchantability or fitness for a particular purpose. See [LICENSE](LICENSE)
for the full terms and [licensing](docs/licensing.md) for scope and source
distribution requirements. Publisher material, including the game's mechanics,
statistics and titles, and Foundry itself are not covered by this grant. The code,
documentation and assets were created with AI assistance under Sacha's direction.

Nothing has been released yet, so the manifest's install and update links do not work;
pushing source does not publish a tested Foundry release.
