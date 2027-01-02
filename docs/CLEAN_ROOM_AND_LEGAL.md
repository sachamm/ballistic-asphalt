# Clean-Room Policy & Legal Notes

> **Disclaimer:** This document records project engineering policy and general IP principles for contributors. It is not formal legal advice or a legal clearance opinion. Where this summary overlaps with [licensing.md](licensing.md) or [releasing.md](releasing.md), those documents are authoritative.

## 1. Why Clean-Room Separation Matters

Classic tabletop vehicular combat games combine two distinct layers:

1. **Game mechanics, systems, and necessary numbers** (not protected by copyright as such; see, e.g., 17 U.S.C. § 102(b)): abstract rules, phased turn timing, movement geometry, handling and control resolution, collision and damage math, armor and component relationships, vehicle construction constraints, and the bare numeric values needed to run them.
2. **Copyrighted expression and trademarks:** rulebook prose, tables as printed, worked examples as written, artwork, maps, counter illustrations, logos, setting fiction, named stock vehicle designs (their designers' own choices of parts), and publisher trademarks and titles.

*Ballistic Asphalt* (`ballistic-asphalt`) is an independent, unofficial Foundry VTT v14 system compatible with the classic *Car Wars* rules. It is not affiliated with or endorsed by Steve Jackson Games Incorporated. The project has no license or permission from Steve Jackson Games and claims none; as recorded in [licensing.md](licensing.md#what-the-project-relies-on), Steve Jackson Games' online policy does not permit releasing game aids or computer games based on its games, so nothing here is released under that policy and no notice in this project may say that it is.

Instead, the project relies on clean-room separation:

- **This repository (`ballistic-asphalt`)** contains original code (`module/`, `scripts/`, `ballistic-asphalt.mjs`), original prose and documentation (`docs/`, `lang/`, `README.md`), original practice vehicles and arena layouts. The `assets/` directory contains original SVG icons, plus AI-generated or AI-assisted illustrations, battlemaps, and tokens made for this project, each recorded in [assets/SOURCES.md](../assets/SOURCES.md). The repository may also include explicitly approved, separately recorded `GPL-3.0-only`-compatible third-party components (see [licensing.md](licensing.md)).
- **The local external reference library** ([reference-ingestion.md](reference-ingestion.md)) holds research copies (PDFs, scans, OCR, text extracts, pinned fact lists, and reference-only scripts) completely outside Git, task worktrees, Foundry runtimes, and release archives.
- **Players bring their own rulebooks.** This repository and its releases do not contain, embed, bundle, or link to unauthorized copies of rulebooks, scans, publisher artwork, logos, setting fiction, or stock vehicle designs.

## 2. Non-Negotiable Rules for Contributors

1. **Original Code Only:** Every line of code must be written from scratch (including AI-assisted authorship under Sacha's direction) or come from an explicitly approved, `GPL-3.0-only`-compatible open-source component. Ballistic Asphalt uses native ES modules with no external runtime dependencies. Never copy or import code or assets from `Foundry-Car-Wars-Deluxe`, VASSAL modules, Tabletop Simulator mods, or other unlicensed implementations—and never import code merely because another project uses the GPL without verifying its provenance and permissions. Include `SPDX-License-Identifier: GPL-3.0-only` headers in source files.
2. **Original Prose Only:** Write all documentation, sheet labels, tooltips, chat reports, rule explanations, error messages, and code comments in your own words. Never paste or lightly paraphrase rulebook passages, worked examples, or flavor text. Record rule provenance, editions, and errata decisions concisely in [rules-sources.md](rules-sources.md) and [third-party-references.md](third-party-references.md).
3. **Plain Naming Rule & No Stock Designs or Setting Fiction:** Follow [the naming rule](licensing.md#names-shown-to-players) for every name shown to players:
   - Ordinary words stay as their name (e.g., "Machine gun", "Roll cage"), and rule terms stay as the rules require (e.g., maneuver names).
   - Game-coined terms get a plain descriptive display name. The book's coined term is kept only as an "also called" search term in [module/data/also-called.mjs](../module/data/also-called.mjs)—verified directly on the printed page, never shown as a display name, and never saved on an item. When uncertain, treat a term as coined.
   - Named stock vehicle designs printed in the books are never shipped, renamed, used as test fixtures, or added as search terms (`#533`). Practice vehicles and arenas are original designs.
   - Keep publisher setting fiction and lore identifiers out of source code, preset keys, enums, comments, and test fixtures. Book titles appear only to identify where a rule comes from (short title and page).
4. **No Third-Party Assets & Mandatory Asset Provenance:** Do not commit scanned maps, counters, publisher artwork, logos, icons, fonts, or audio. Every image (including tokens), font, sound, or file under `assets/` must be original or explicitly licensed and recorded with its author/tool, date, commit, derivation, license, and SHA-256 digest in [assets/SOURCES.md](../assets/SOURCES.md). Both `scripts/check.mjs` and `scripts/package.mjs` refuse any unrecorded or modified asset.
5. **No Trademark Misuse or False Affiliation:** *Car Wars*, *Autoduel*, *AADA*, and *Uncle Albert's* are trademarks or registered trademarks of Steve Jackson Games Incorporated, used here only to identify compatibility and rule sources. Do not title, badge, or describe *Ballistic Asphalt* in a way that implies endorsement by, permission from, or affiliation with Steve Jackson Games, and never claim release under its online policy. Any objection or removal request from a rightsholder goes to Sacha before anyone responds.
6. **Strict Boundary for Reference Material & Links:** Keep all sourcebook files, scans, extracts, pinned fact lists, and reference-processing scripts in the external reference library ([reference-ingestion.md](reference-ingestion.md)), never in Git, task worktrees, Foundry runtimes, or release archives. Maintainers will not author, host, bundle, or link to unauthorized third-party book files or IP conversion packs; links to book files may point only to the publisher's own sites (`sjgames.com`, `warehouse23.com`).

## 3. Clean-Room Development Practice

When implementing classic vehicular combat mechanics in *Ballistic Asphalt*:

- Keep deterministic rules in `module/rules/` (independent of Foundry globals), persisted schemas in `module/data-models/`, neutral equipment presets with original names and bare mechanics in `module/data/`, Foundry coordination in `module/services/`, and UI presentation in `module/sheets/`, `templates/`, `styles/`, and `lang/`.
- Verify every numeral, fraction, sign, abbreviation, table association, and edition difference directly on the printed page in the external reference library before implementing ([reference-ingestion.md](reference-ingestion.md)). Assess equipment compilations and expressive table descriptions individually rather than copying tables wholesale.
- Record edition and page citations and errata choices in [rules-sources.md](rules-sources.md). Keep long extracted procedure fact lists in the external reference library, pinned by SHA-256 digest and validated with [scripts/check-classic-facts.mjs](../scripts/check-classic-facts.mjs).
- Use minimal, original synthetic fixtures and practice designs in `tests/`—never stock vehicle designs or copied examples from the books.
- Run the repository's automated provenance and integrity checks before handing off changes:
  - `node scripts/check.mjs` — verifies [assets/SOURCES.md](../assets/SOURCES.md) provenance and SHA-256 checksums, blocks non-publisher links to book files, enforces `SPDX-License-Identifier: GPL-3.0-only` headers, and validates JSON, ES module imports, procedure inventory, and manifest/template paths.
  - `node scripts/check-originality.mjs` — enforces the Git content boundary against forbidden reference/generated files and, when the local external reference library is present, scans all tracked text files for runs of nine shared words and checks the coined-name boundary outside `module/data/also-called.mjs` and source-index docs. Close paraphrase, numeric tables, and short labels are still reviewed separately.
  - `node --test tests/*.test.mjs` — runs behavioral rule and workflow tests.
  - `node scripts/package.mjs` — builds matching installable and corresponding-source archives strictly from clean committed files allowlisted in [scripts/release-files.mjs](../scripts/release-files.mjs), refusing unrecorded assets.

## 4. GPL-3.0-only License Scope

The [GNU General Public License, version 3 only (`GPL-3.0-only`)](../LICENSE) (selected by Sacha on 2026-12-02; Copyright (C) 2026 Sacha) applies solely to the original code, documentation, and assets created by contributors to *Ballistic Asphalt* (including AI-assisted material produced under Sacha's direction, to the extent of contributor rights).

- It claims no rights in, and grants no rights to, Steve Jackson Games' text, artwork, trademarks, game mechanics, statistics, or titles, nor to Foundry VTT itself.
- Separately identified third-party notices and license texts retain their own terms. No linking exception is granted.
- Releases must include `LICENSE`, required copyright and warranty notices, and the exact matching corresponding source archive for that commit (see [licensing.md](licensing.md) and [releasing.md](releasing.md)).
