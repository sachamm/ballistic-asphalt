# Ballistic Asphalt

Classic vehicular combat for Foundry VTT v14.

An independent, unofficial system compatible with the classic
[Car Wars](https://www.sjgames.com/car-wars/) rules. Not affiliated with or endorsed by
Steve Jackson Games. All project code, explanatory wording, practice designs, arena
layout and SVG artwork are original.

Car Wars, Autoduel, AADA and Uncle Albert's are trademarks or registered trademarks of
Steve Jackson Games Incorporated. They are used here only to identify the
game this system is compatible with.

## Playable alpha 0.2.0-alpha.1 (not yet released)

Implemented movement phases and previews, basic maneuvers, handling and control,
crash effects, attacks and simultaneous phase-end damage, six armor facings,
metal armor, internal compartments, tires, ammunition, power, fire, linked and
automatic weapons, road hazards, crew, mounting, vehicle construction and chat
results. A settings menu creates two original cars and a practice arena.

The designer supports car, cycle and trike construction relationships. The first
gameplay workflow is a car duel. Collision values are calculated; the GM places
counters at contact. The collision type and facings can come from the counters,
and continued contact is not counted again. Straight follow-through can push or pivot the other counter. Read the
[quick start](docs/quick-start.md) for controls and supported workflows.

Automated rules and saved-workflow tests pass. Live testing on Foundry 14.370 includes two connected
GM/player clients, a six-turn duel through weapon disablement, simultaneous damage,
ownership restrictions, reconnects, saved records, hazards, crashes and collisions.
See [the verification record](docs/live-verification.md) for test conditions and
limits. The installed core also validates the manifest, four models and templates;
additive schema checks preserve scaffold records. A packaged
rehearsal of 0.2.0-alpha.1 also passed installation, two-client, saved-record and duel
checks on Foundry 14.371, which is the verified build.
The unreleased equipment additions have automated/core checks; their live
multiplayer verification remains on the [TODO list](docs/todo.md).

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
[development instructions](docs/development.md) for isolated staging and testing.
Read [AGENTS.md](AGENTS.md), [architecture](docs/architecture.md), and
[progress](docs/progress.md) before changing source.

## Release process

Follow [the release policy](docs/releasing.md): task branch, reviewed integration
into `main`, packaged candidate, isolated Foundry testing, then deliberate
publication. Development commits do not automatically become releases. The policy
also records milestone expectations, update channels, and deviation reminders.
The [release checklist](docs/release-checklist.md) shows who does each step.

## Sources and licensing

See [source decisions](docs/rules-sources.md), [licensing](docs/licensing.md),
[clean-room policy](docs/CLEAN_ROOM_AND_LEGAL.md), and
[roadmap status](docs/roadmap.md). The [active TODO list](docs/todo.md) includes
[classic sourcebook coverage](docs/sourcebooks.md). Publisher references stay
in the [central external library](docs/reference-ingestion.md), outside Git and
the install archive. A local source scan checks for runs of nine words shared with the books;
short labels, numeric mechanics and artwork provenance are reviewed separately.
No upstream implementation, publisher prose, rulebook files, artwork, logos or
stock vehicle designs are bundled.

The [implementation plan](docs/implementation-plan.md) sets the rules-fidelity,
architecture, UX and verification work for completing Classic and expanding
sourcebook support. Its [team review record](docs/planning/team-review.md) tracks
independent specialist reviews and revisions.

Copyright (C) 2026 Sacha.

Unless separately identified, the project's original code, documentation, and
assets are licensed under the GNU General Public License, version 3 only
(`GPL-3.0-only`). You may redistribute and modify them under those terms.
The project is provided without warranty, including any implied warranty of
merchantability or fitness for a particular purpose. See [LICENSE](LICENSE)
for the full terms and [licensing](docs/licensing.md) for scope and source
distribution requirements. Publisher material, including the game's mechanics,
statistics and titles, and Foundry itself are not covered by this grant. The code and
documentation were written with AI assistance under Sacha's direction.

Nothing has been released yet, so the manifest's install and update links do not work;
pushing source does not publish a tested Foundry release.
