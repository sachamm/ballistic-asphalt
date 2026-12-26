# Licensing and project identity

Ballistic Asphalt is an independent, unofficial system for Foundry VTT, compatible with
the classic Car Wars rules. It is not affiliated with or endorsed by Steve Jackson Games.

Car Wars, Autoduel, AADA and Uncle Albert's are trademarks or registered trademarks of
Steve Jackson Games Incorporated. They are used here only to identify the
game this system is compatible with. These marks and publisher materials are not
project-owned assets.

## Project license

Sacha selected the GNU General Public License, version 3, on 2026-12-02.
The SPDX identifier is `GPL-3.0-only`: version 3 applies, without an automatic
grant to use later GPL versions. The full, unmodified license is in
[LICENSE](../LICENSE).

Copyright (C) 2026 Sacha.

Unless separately identified, the project's original code, documentation, and
assets are free software/material that you may redistribute and modify under
the terms of the GNU General Public License as published by the Free Software
Foundation, version 3 of the License.

This project is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
PARTICULAR PURPOSE. See the GNU General Public License for more details.

A copy of the GNU General Public License accompanies this project. It is also
available at <https://www.gnu.org/licenses/gpl-3.0.html>.

Commercial use and distribution are allowed under the license. Distributed
modified versions must follow the GPL's source, notice, and licensing requirements;
modifications kept private do not have to be published merely because they exist.
See the [GNU GPL FAQ](https://www.gnu.org/licenses/gpl-faq.html).

## Scope and distribution

The grant applies only to rights held by the project's contributors. It does not
license Steve Jackson Games' text, art, trademarks, or other publisher-owned
material, or Foundry VTT itself. Separately identified third-party material and
license texts retain their own terms. No additional linking exception is granted.

GPL-3.0-only covers the project's original code, documentation and assets. Game
mechanics, statistics and titles come from the publisher's games. The project claims
no right in them and grants none. The `license` field in a data file under
`docs/` has the same limits: it covers the project's own wording and arrangement
of that file, and `licenseScope` says so beside it.

## How the project is made

The code, documentation and assets were written with AI assistance under Sacha's
direction. The license grant covers whatever rights the contributors hold in the
result. [Asset sources](../assets/SOURCES.md) names the tool behind each image.

Preserve copyright, license, and warranty notices, and identify distributed
modifications as required by the GPL. Ship LICENSE with every installable package.
Provide the complete corresponding source for that exact release, including any
scripts and configuration needed to build it, alongside the installable archive.
The [release policy](releasing.md) records this requirement; a different branch's
current source is not a substitute for the matching release source.

Future contributions to original project material must be under GPL-3.0-only
unless Sacha explicitly approves a compatible, separately documented component.
Do not import material merely because another game system uses the GPL: confirm
the actual provenance and permissions for each imported component.

## Publisher material and provenance

Implement mechanics in original code and explain them in original prose. Keep
publisher text, scans, artwork, logos, and setting fiction out of the repository.
Assess specific equipment compilations and expressive table descriptions when
adding them. Necessary mechanical outcomes are not categorically excluded from
the implementation plan.

[Asset sources](../assets/SOURCES.md) records who or what made each image, and the project
checks and packaging refuse an image, font or sound without a matching record.

The named stock vehicle designs printed in the books are their designers' own
choices of parts. The project does not ship them, keep them as test data or
rename them. Its ready-made vehicles are original designs
([#533](https://github.com/sachamm/ballistic-asphalt/issues/533)).

## What the project relies on

Sacha decided this on 2026-12-25
([#522](https://github.com/sachamm/ballistic-asphalt/issues/522)).

The project has no licence or permission from Steve Jackson Games and claims
none. The publisher's
[online policy](https://www.sjgames.com/general/online_policy.html), as read on
2026-12-25, does not permit releasing game aids or computer games based on its
games. Nothing here is released under that policy, and no notice in this
project may say that it is.

The project relies instead on taking nothing the publisher owns:

- The code, wording, names, artwork, layouts and designs are the project's own.
- Game mechanics and the numbers they need are implemented, not the books' text,
  tables as printed, examples as written, art, maps or fiction.
- Publisher titles are used only to say which game and which book a rule comes
  from.

Players need their own rulebooks. The publisher can still object or ask a host
to remove the project. A request of that kind goes to Sacha before anyone
answers it.

This document records development decisions, not a legal clearance opinion.
