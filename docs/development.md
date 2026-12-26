# Development and verification

Use a dedicated task worktree and inspect Git status before edits. This task uses:

- Worktree: C:\Users\sacha\Projects\worktrees\ballistic-asphalt\foundry-verification
- Branch: codex/foundry-verification
- Runtime: C:\Users\sacha\Projects\runtime\foundry\development\ballistic-asphalt\foundry-verification
- User Data: the runtime's UserData subdirectory
- Localhost port: 30142

The integration checkout remains under repos/ballistic-asphalt. Implementation
commits are reconciled with the GPL/release-policy baseline before integration
into main. Source integration and pushing do not publish a Foundry release.

No npm installation or build is required. Rules tests use Node 22 or later;
installed Foundry 14.370 requires Node 24.22.1 or later.

```powershell
node --test tests/*.test.mjs
node scripts/check.mjs
node scripts/check-originality.mjs
node scripts/check-foundry.mjs 'C:\Program Files\Foundry Virtual Tabletop\resources\app'
node scripts/package.mjs
```

The source check validates JSON, asset/template paths, named imports and JavaScript
syntax. The originality check rejects source/reference files in Git and compares
every text file with the books in the [external library](reference-ingestion.md). It
reports runs of nine shared words, longer runs with one word changed, and the books'
coined names, and skips that part where there is no library, as in CI. Set
`BA_REFERENCE_LIBRARY` for a library in another place, or name reference texts as
arguments. It does not prove legal clearance. Numeric relationships, short labels and artwork provenance are
reviewed separately. Original project material uses GPL-3.0-only; preserve LICENSE
and corresponding-source requirements from docs/licensing.md.

The installed-core check loads Foundry's installed common library directly,
without copying its source into this repository. It validates the manifest and
four models, round-trips state, preserves scaffold values and compiles both
Handlebars templates. It does not launch a licensed world or test multiplayer.
It also runs a mixed-link volley's save and readback (#186) through the core's
own embedded-Item merge and ForcedReplacement handling, without the database
round trip. CI has no Foundry install, so run this check by hand after changing
a model, an update shape or the core version.

## Isolated staging

Check listeners and task ownership before starting a server. Use a separate User
Data directory per task. The staging command copies only system source and assets:

```powershell
node scripts/stage-runtime.mjs C:\Users\sacha\Projects\runtime\foundry\development\ballistic-asphalt\foundry-verification\UserData\Data\systems\ballistic-asphalt
```

It refuses to overwrite a runtime link. It copies no credentials, campaign data,
references, Git metadata, dependencies or test output. The development instance's
options disable UPnP. Keep it on localhost. Never use runtime/foundry/play or
repoint another task's junction.

## Live verification

The isolated Foundry 14.370 instance uses http://127.0.0.1:30142. Sacha explicitly
authorized using the installed server's license for this instance. Its signed
license record stays outside Git in the isolated UserData/Config directory. The
original server and its campaign data were not modified. No new terms acceptance
was required. See [live results](live-verification.md).

For repeat verification:

1. Install the identified candidate ZIP and create a disposable world.
2. Inspect startup/browser logs and create the practice scene from the system
   settings menu. Verify both vehicle sheets, both driver sheets and embedded Items.
3. Edit records, close/reopen sheets and reload the client. Check saved state.
4. Run movement, a maneuver/control check, mutual attacks and phase-end damage.
   Check ammunition, internal damage, a road marker, construction and collision tools.
5. Connect a player owning one vehicle. Verify owner actions, observer restrictions,
   GM resolution, reconnects and simultaneous results on both clients.
6. Review keyboard navigation, focus, labels, scroll behavior and contrast in both
   themes. Fix any defects before recording a verified build in the manifest.
7. Record exact build/results here, then stop the task's test server when finished.

## Local install archive

Packaging produces dist/ballistic-asphalt-0.2.0-alpha.1.zip and its SHA-256 checksum.
The install archive places system.json at its root and includes original system
files, LICENSE, a quick start, licensing terms and change notes. Extract its contents
under an isolated Foundry Data/systems/ballistic-asphalt directory. Packaging
requires a clean identified commit and also produces matching corresponding source,
checksums and build metadata. The manifest names the testing channel
and release download, which stay empty until a release is published.
Public release publication remains a separate decision.
