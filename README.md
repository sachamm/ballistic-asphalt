# Ballistic Asphalt

Classic vehicular combat for Foundry VTT.

An independent, unofficial implementation of classic Car Wars for Foundry VTT.
Not affiliated with or endorsed by Steve Jackson Games.

This repository starts from original code and assets. The intended system will
automate movement, handling, attacks, damage, and vehicle construction.

## Current state

Version 0.0.1 is a development scaffold targeting Foundry v14. It includes typed
vehicle, driver, weapon, and component records, starter editable sheets, six armor
facings, ammunition/durability fields, and an equipment list. These inputs record
state; they do not yet resolve rules or validate a legal vehicle design.

Live Foundry integration is unverified. Movement, control checks, combat resolution,
collisions, and construction automation are planned in [the roadmap](docs/roadmap.md).
This is not yet a playable system release.

## Development

Use Node.js 22 or later. No dependency installation or build is needed.

```powershell
node scripts/check.mjs
```

Read [AGENTS.md](AGENTS.md), [architecture](docs/architecture.md), and
[development instructions](docs/development.md) before working on source.
Development happens in task worktrees under
`C:\Users\sacha\Projects\worktrees\ballistic-asphalt`.

The initial setup worktree is `project-setup`, on branch `codex/project-setup`.
Its separate runtime directory is reserved under
`C:\Users\sacha\Projects\runtime\foundry\development\ballistic-asphalt\project-setup`.
See the development instructions for the outstanding live smoke test.

## Release process

Follow [the release policy](docs/releasing.md): task branch, reviewed integration
into `main`, packaged candidate, isolated Foundry testing, then deliberate
publication. Development commits do not automatically become releases. The policy
also records milestone expectations, update channels, and deviation reminders.

## Sources and licensing

See [rule source decisions](docs/rules-sources.md) and [licensing](docs/licensing.md).
No code or assets from Foundry-Car-Wars-Deluxe are included. No public hosting or
release URLs are configured.

Copyright (C) 2026 Sacha.

Unless separately identified, the project's original code, documentation, and
assets are licensed under the GNU General Public License, version 3 only
(`GPL-3.0-only`). You may redistribute and modify them under those terms.
The project is provided without warranty, including any implied warranty of
merchantability or fitness for a particular purpose. See [LICENSE](LICENSE)
for the full terms and [licensing](docs/licensing.md) for scope and source
distribution requirements. Publisher material and Foundry itself are not covered
by this grant.
