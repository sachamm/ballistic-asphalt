# Working on Ballistic Asphalt

## Required GitHub task workflow

Before editing, claim the matching GitHub issue with a unique agent/chat owner,
use a separate task worktree and branch, and keep the issue status current.
Read and follow [the task workflow](.github/AGENT_WORKFLOW.md), including its
duplicate check, ownership record, status transitions and integration handoff.
GitHub issues track current execution status; original backlog files retain
scope, source references and completion evidence.

Read the workspace AGENTS.md before starting. Create a dedicated task with
`C:\Users\sacha\Projects\tools\New-ProjectTask.cmd -Project ballistic-asphalt -Issue <number> -Task <name>`
and make source changes in that task's worktree. Inspect Git status first.

## Project intent

Build a fully functional, independently written implementation of classic
Car Wars for Foundry VTT v14. The project name and system ID are Ballistic
Asphalt and `ballistic-asphalt`. Start from scratch; do not import code or
assets from Foundry-Car-Wars-Deluxe or other unlicensed implementations.

Implement game mechanics in original code. Write explanations and examples in
our own words and use original artwork and presentation. Do not commit rulebook
files, scans, copied prose, publisher artwork, logos, or setting fiction.
Record rule references and edition choices in docs/rules-sources.md as mechanics
are implemented. Necessary numeric outcomes may be implemented; assess catalogue
compilations and expressive descriptions individually rather than applying a
blanket exclusion to rules or tables.

Keep all sourcebook PDFs, reference extracts, OCR, ingestion copies, search records
and reference-only processing scripts in the central external library:
`C:\Users\sacha\Projects\references\ballistic-asphalt`.
Start with its `LIBRARY.html`; see docs/reference-ingestion.md for the layout.
Do not put reference material in this repository, task worktrees or Foundry runtimes.

## Development

- Read README.md, docs/architecture.md and docs/roadmap.md before changing source.
- Keep deterministic rules in module/rules, independent of Foundry globals.
- Keep persisted actor/item schemas in module/data-models and UI in module/sheets.
- Persist changes through Foundry document updates and respect document ownership.
- Use native ES modules and Foundry v14 APIs. Do not add a build step without need.
- Run `node scripts/check.mjs` before handing off changes. Add focused behavioral
  tests when implementing rules; no fabricated rule outcomes or placeholder success.
- Use the isolated runtime reserved by the task helper. Check listeners before
  selecting a port. Never use runtime/foundry/play or actual campaign data.
- Keep credentials, local runtime configuration, worlds, and generated output out
  of Git. No remote publication or deployment is implied by local setup.

The project's original code, documentation, and assets use GPL-3.0-only, selected
by Sacha on 2026-12-02. See LICENSE and docs/licensing.md. Preserve license and
copyright notices, include the license and matching corresponding source with
releases, and retain any separately identified third-party terms. This license
does not grant rights to publisher material or Foundry itself. Do not change the
license or add a linking exception without Sacha's explicit instruction.

## Releases and deviation reminders

Follow [the release policy](docs/releasing.md), agreed with Sacha on 2026-12-02.
Read it before changing packaging, update channels, versioning, compatibility
claims, or release automation, and before publishing a release.

Sacha explicitly wants a prompt when a requested action would deviate from this
policy. Identify the specific departure, explain its practical consequence, and
ask whether it is intentional before taking the affected release action. Continue
unaffected work. Routine work within the policy does not need extra approval.
Honor an explicitly authorized exception without asking again for the same action;
record its scope and reason in the release notes or policy as appropriate. Distinguish
a one-time exception from a permanent policy change.
