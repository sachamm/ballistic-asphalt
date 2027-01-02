# Release policy

Agreed with Sacha on 2026-12-02. This records the intended process; it does not
configure hosting, packaging, automation, or publication. Sacha selected
GPL-3.0-only on 2026-12-02; see [licensing](licensing.md).

## Development and release stages

Use this sequence:

1. Implement and commit focused changes in an isolated task branch and worktree.
2. Review completed changes and deliberately integrate them into `main` after the
   repository's required checks pass. Keep incomplete task work out of a release.
3. Package an identified, clean commit as a release candidate.
4. Install and test that actual archive in an isolated Foundry instance.
5. Prepare the release assets and notes, then deliberately publish the tested
   archive. Publication is separate from committing, integration, and packaging.

Commit frequently during development. Release at useful milestones rather than
on every commit. A version label must describe the behavior actually delivered.

| Stage | Expected state |
| --- | --- |
| Alpha | Playable portions, explicit missing features, and possible saved-data changes. A complete two-car duel is the first playable alpha milestone. |
| Beta | The intended first-release features are implemented; broader testing and fixes remain. |
| 1.0 | The documented release scope works reliably, including installation, persistence, and upgrades. |

Development scaffolds may be packaged for internal testing but must not be
described as playable releases. Keep the public scope and current limitations
explicit throughout development.

## Packaging and hosting

Use GitHub Releases in this repository for public distribution, with the testing
and stable manifests on `main` (decided by Sacha on 2026-12-25). Publish an installable ZIP, `system.json`, a matching corresponding-source archive,
checksums, and release notes for each version. The source archive must come from
the same identified commit as the tested package and include the source, notices,
and any scripts and configuration needed to build it.

Keep native ES modules. Packaging should copy an explicit list of runtime files
and required notices into the archive and validate its contents; do not introduce
compilation or bundling without a demonstrated need. Place `system.json` at the
archive root, and include LICENSE and the applicable copyright and license
notices. Exclude Git metadata, local configuration, credentials, rulebook
references, worlds, test output, and other development runtime files.

Use version-specific archive URLs. Configure stable and testing manifest URLs as
separate update channels so testing builds cannot replace the stable version.
The first version will be `0.2.0-alpha.1`, an alpha on the testing channel. The
first full release will be `0.2.1` or later, because Foundry treats `0.2.0` as older
than `0.2.0-alpha.1` and would not offer it to anyone on an alpha (decided by Sacha
on 2026-12-25).
Keep the system ID `ballistic-asphalt` consistent; use separate Foundry User Data
directories for testing rather than installing two copies into a shared runtime.

Automate checks, packaging, checksums, and draft release preparation. For the
first release, create the draft by hand rather than from a workflow. Attach and
verify all assets before publishing. Use immutable public releases; Sacha
approved the repository setting on 2026-12-25 and it is on. Never replace the
contents of a published version to fix a bug; publish a new version and retain the
previous artifact for diagnosis.

## Release evidence

Before publishing:

- Run `node scripts/check.mjs` and the behavioral tests required for implemented
  rules. Syntax and file checks do not establish that Foundry gameplay works.
- Install the actual release ZIP in a disposable, isolated Foundry instance.
  Follow the workspace's separate User Data directory and available-port rules.
- Exercise vehicle and driver creation, embedded equipment, saving and reloading,
  GM/player permissions and synchronization, and movement and combat when present.
  Verify the complete two-car duel before calling a build the first playable alpha.
- Test upgrades from the preceding supported release once an upgrade path exists.
  Verify migrations against disposable copies, and test the documented recovery
  procedure. Reinstalling old code does not undo a saved-data migration.
- Record the exact Foundry build and actual results. Set `compatibility.verified`
  only after testing that build; do not imply support for untested generations.
- Check the packaged content against the project's provenance and licensing rules.
  Include LICENSE, required notices, and matching corresponding source under
  GPL-3.0-only. Verify that the source archive matches the packaged version.

Release notes describe player-visible changes, supported rules and editions,
known limitations, the tested Foundry build, and any migration or backup
requirements. Record skipped or failed checks explicitly. Preserve the source
commit identity and checksums with the release evidence.

## Deviation reminders

Sacha asked to be prompted when a requested action departs from this policy.
Before taking such a release action, name the departure, explain its practical
consequence, and ask whether the exception is intentional. Continue work that does
not depend on the exception. Do not add approval steps to routine work within
this policy.

Examples include publishing an untested archive, automatically releasing every
commit, sending alpha builds to the stable channel, replacing published assets,
claiming untested compatibility, or distributing without the required license
notices and corresponding source.

An explicit later instruction can authorize an exception or revise this policy.
Record whether the change is temporary or permanent and its scope and reason;
do not repeatedly prompt for an already authorized action.

- On 2027-01-02, Sacha permanently removed the separate independent legal review
  gate from the [release checklist](release-checklist.md) for `0.2.0-alpha.1`
  and all later releases. GPL-3.0-only licensing, provenance, originality and
  human visual review requirements remain in force.

## References

- [Foundry system manifests and installation](https://foundryvtt.com/article/system-development/)
- [Foundry package compatibility](https://foundryvtt.com/article/package-management/)
- [GitHub release management](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)
