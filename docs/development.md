# Development and verification

Use a dedicated task worktree and inspect Git status before edits. This task uses:

- Worktree: C:\Users\sacha\Projects\worktrees\ballistic-asphalt\classic-implementation
- Branch: codex/classic-implementation
- Runtime: C:\Users\sacha\Projects\runtime\foundry\development\ballistic-asphalt\classic-implementation
- User Data: the runtime's UserData subdirectory
- Localhost port: 30140

The integration checkout remains under repos/ballistic-asphalt. Implementation
commits are reconciled with the GPL/release-policy baseline before integration
into main. Source integration and pushing do not publish a Foundry release.

No npm installation or build is required. Rules tests use Node 22 or later;
installed Foundry 14.370 requires Node 24.22.1 or later.

```powershell
node --test tests/*.test.mjs
node scripts/check.mjs
node scripts/check-originality.mjs <external-reference-text>
node scripts/check-foundry.mjs 'C:\Program Files\Foundry Virtual Tabletop\resources\app'
node scripts/package.mjs
```

The source check validates JSON, asset/template paths, named imports and JavaScript
syntax. The originality check rejects source/reference files in Git and checks
source against an external text for twelve-word prose matches. It does not prove
legal clearance. Numeric relationships, short labels and artwork provenance are
reviewed separately. Original project material uses GPL-3.0-only; preserve LICENSE
and corresponding-source requirements from docs/licensing.md.

The installed-core check loads Foundry's installed common library directly,
without copying its source into this repository. It validates the manifest and
four models, round-trips state, preserves scaffold values and compiles both
Handlebars templates. It does not launch a licensed world or test multiplayer.

## Isolated staging

Check listeners and task ownership before starting a server. Use a separate User
Data directory per task. The staging command copies only system source and assets:

```powershell
node scripts/stage-runtime.mjs C:\Users\sacha\Projects\runtime\foundry\development\ballistic-asphalt\classic-implementation\UserData\Data\systems\ballistic-asphalt
```

It refuses to overwrite a runtime link. It copies no credentials, campaign data,
references, Git metadata, dependencies or test output. The development instance's
options disable UPnP. Keep it on localhost. Never use runtime/foundry/play or
repoint another task's junction.

## Live test gate

The isolated Foundry 14.370 instance is available at http://127.0.0.1:30140 and
currently stops at License Key Activation. No key was copied, and no terms were
accepted. The user must activate this separate instance before browser testing.

After activation:

1. Create a disposable world using Ballistic Asphalt 0.1.0.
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

Packaging produces dist/ballistic-asphalt-0.1.0.zip and its SHA-256 checksum.
The install archive places system.json at its root and includes original system
files, LICENSE, a quick start, licensing terms and change notes. Extract its contents
under an isolated Foundry Data/systems/ballistic-asphalt directory. Packaging
requires a clean identified commit and also produces matching corresponding source,
checksums and build metadata. No public manifest/download endpoints are invented.
Hosting and public release publication remain separate decisions.
