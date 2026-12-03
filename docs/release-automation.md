# Release automation

Follow [the release policy](releasing.md). The committed workflows prepare
checks and candidate artifacts; public release and update-channel promotion
follow actual archive verification.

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

This example is a future version choice, not the current package version. The
command updates system.json, package.json and release-plan.json for review and
commit. Add the actual release notes and limitations, run checks, and deliberately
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

The bundle contains the install ZIP, matching corresponding-source ZIP, committed
root manifest, checksums, build identity, release-notes draft and a record of the
remaining verification. Archive validation checks CRCs, both SHA-256 values,
source commit identity, required license/build source, prohibited reference/runtime
paths, and byte-for-byte agreement between runtime files and corresponding source.
Packaging fixes Git's line-ending configuration so Windows settings do not alter
the source archive. Existing version tags and incomplete branch commits are refused.

Install the exact candidate ZIP in the isolated Foundry runtime. Complete the
policy's live, multiplayer, upgrade/recovery and provenance checks, recording the
archive hash, source commit and exact Foundry build. Passing source/archive checks
alone does not establish playable behavior. Retain that evidence outside Git.

After those checks, prepare a GitHub draft release and attach the exact tested
assets and completed notes. Verify the attachment hashes, then deliberately
publish the release. Only after the release is available should the selected
channel's root manifest be copied into its channel path and committed. Preserve
the other channel. Keep prior public release assets immutable. Remote hosting,
draft creation, public publication and channel promotion remain deliberate actions.
