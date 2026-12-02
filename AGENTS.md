# Working on Ballistic Asphalt

Read the workspace AGENTS.md before starting. Create a dedicated task with
`C:\Users\sacha\Projects\tools\New-ProjectTask.cmd -Project ballistic-asphalt -Task <name>`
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

The source license is undecided. Do not invent a reuse grant for this project or
assume another system's license applies.
