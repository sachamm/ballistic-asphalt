# Release automation

Follow [the release policy](releasing.md). The committed workflows prepare
checks and candidate artifacts; public release and update-channel promotion
follow actual archive verification. The [release checklist](release-checklist.md)
shows which steps are automated and which need Sacha or a Foundry runtime.

## Checks

`.github/workflows/checks.yml` runs source checks and behavioral tests for pull
requests and pushes to main, using Node 24.22.3. It needs read access only.
Foundry core/browser checks require the separately installed licensed runtime;
private rulebook comparisons use the external reference library. Neither is
downloaded into CI or represented as a successful automated CI check.

The official [checkout](https://github.com/actions/checkout),
[setup-node](https://github.com/actions/setup-node) and
[upload-artifact](https://github.com/actions/upload-artifact) actions are pinned
to the v7 commit identities retrieved on December 3, 2026. Review action updates
deliberately when changing those pins.

## Configure an intended version

On a dedicated task branch, choose the repository, channel, version and stage:

```sh
node scripts/configure-release.mjs OWNER/REPOSITORY testing 0.2.0-alpha.1 alpha
```

The command updates system.json, package.json and release-plan.json for review and
commit. Write the release notes and limitations in `docs/release-notes/<version>.md`,
which the candidate's notes start from. Then run checks, and deliberately
integrate the completed change into main.

Install archives use immutable, version-specific GitHub Release URLs. Testing
and stable manifests use separate `channels/testing/system.json` and
`channels/stable/system.json` files on main. Alpha, beta, zero-major and prerelease
versions are rejected for the stable channel. Preparing these links does not
activate either channel or publish an archive.

## Prepare and verify a candidate

Dispatch `Prepare release candidate` from main with the full reviewed commit SHA,
or run `node scripts/prepare-candidate.mjs` from an identified clean main commit.
The workflow requires the selected commit to belong to main, repeats checks and
tests, and uploads a candidate artifact. Its token has read access only.

To try the whole process without choosing a version, run

```sh
node scripts/rehearse-release.mjs OWNER/REPOSITORY testing 0.2.0-alpha.1 alpha <empty-directory>
```

It works from any clean commit, in a throwaway clone that holds the version change.
Rehearsal files are for inspection only and must not be published.

The bundle contains the install ZIP, matching corresponding-source ZIP, committed
root manifest, checksums, build identity, release-notes draft and a record of the
remaining verification. Archive validation checks CRCs, both SHA-256 values,
source commit identity, required license/build source, prohibited reference/runtime
paths, and byte-for-byte agreement between runtime files and corresponding source.
`release-files.mjs` lists what may be installed; a new file type in a runtime
directory stops packaging until it is listed. `release-content.mjs` rejects rulebook
and scan files, Foundry worlds and settings, credentials and test output, by name
and by content, and checks that every file the manifest, imports and templates
name is in the ZIP. `content-rules.mjs` stops
packaging when an image, font or sound has no matching row in
[asset sources](../assets/SOURCES.md). These checks cannot recognize copied prose: run `check-originality.mjs`
where the [reference library](release-checklist.md#copied-prose-texts) is for that.
Packaging fixes Git's line-ending configuration so Windows settings do not alter
the source archive. The generated auto-merge workflow and its tests are left out of that
archive (`.gitattributes`), because nothing here is built or run from them. Existing version tags and incomplete branch commits are refused.

Install the exact candidate ZIP in the isolated Foundry runtime. Complete the
policy's live, multiplayer, upgrade/recovery and provenance checks, recording the
archive hash, source commit and exact Foundry build. Passing source/archive checks
alone does not establish playable behavior. Retain that evidence outside Git.

In the candidate directory, set each check in `verification-required.json` to
`passed` with a note on what was done, and fill in every section of
`RELEASE-NOTES.md`. Only `upgrade` may be `skipped`, with a reason, and the notes must
name it. Then run `node scripts/check-publishable.mjs <candidate-directory>`. It
compares the assets, evidence and notes, and lists what is missing. When everything
agrees it prints the `gh release create --draft` command without running it.

After those checks, prepare a GitHub draft release and attach the exact tested
assets and completed notes. Verify the attachment hashes, then deliberately
publish the release. Only after the release is available should the selected
channel's root manifest be copied into its channel path and committed. Preserve
the other channel. `node scripts/promote-channel.mjs <candidate-directory>` makes that
edit in the worktree. It first repeats `check-publishable.mjs`, then downloads both the
public install archive and the public corresponding-source archive and verifies
their SHA-256 checksums against the recorded evidence.
It refuses an older or equal version, and one Foundry would not offer as an update.
Foundry sorts `0.2.0` before `0.2.0-alpha.1`, so testers on that alpha would never be
offered `0.2.0`; `0.2.1` works. It also sorts `0.2.10-alpha.1` before `0.2.9-alpha.1`. Keep prior public release assets immutable. Remote hosting,
draft creation, public publication and channel promotion remain deliberate actions.
