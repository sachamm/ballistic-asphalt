# Release checklist

One pass through this list takes a reviewed `main` commit to a public release
under [the release policy](releasing.md). [Release automation](release-automation.md)
explains each script. `0.2.0-alpha.1` is published on the testing channel; the stable channel remains unpublished.

**Who** is one of:

- **Script**: runs locally or in CI, and stops on a problem.
- **Sacha**: needs Sacha's decision or approval each time.
- **Foundry**: needs a person and a licensed, isolated Foundry runtime. See
  [#186](https://github.com/sachamm/ballistic-asphalt/issues/186).

## Decisions for the first release

Sacha decided these on 2026-12-25 ([#32](https://github.com/sachamm/ballistic-asphalt/issues/32)).
They do not authorize publishing, tagging, creating a draft or opening a channel.

- **Hosting:** GitHub Releases in this repository, with the testing and stable
  manifests on `main`.
- **Version:** `0.2.0-alpha.1`, alpha, on the testing channel. The first full release
  is `0.2.1` or later.
- **Immutable releases:** on. Once a release is published, GitHub locks its assets and
  tag, so attach and check every asset while it is still a draft.
- **Accessibility checks:** put off until after this alpha (#454). The release notes
  must say so.
- **Draft release:** created by hand, not by a workflow.

Sacha made two further decisions on 2027-01-02 ([#522](https://github.com/sachamm/ballistic-asphalt/issues/522)).

- **Raster art:** Sacha completed the human visual review and signed off on the
  `0.2.0-alpha.1` asset set.
- **Independent legal review:** Sacha permanently removed this release gate for
  `0.2.0-alpha.1` and all later releases. The project relies on clean-room
  authorship, automated originality and provenance checks, and human review
  of content and artwork under #522.

## Prepare

| Step | Who | How |
| --- | --- | --- |
| Configure the chosen repository, channel, version and stage | Script, once Sacha approves | `configure-release.mjs` on a task branch, reviewed and merged |
| Rehearse without changing the version | Script | `rehearse-release.mjs` |
| Source checks and behavioral tests | Script | `check.mjs` and `node --test tests/*.test.mjs`; CI repeats them |
| Copied-prose check against the reference library | Script, run on Sacha's PC | `check-originality.mjs` with [every book](#copied-prose-texts); CI has no reference text. Record the result for the release commit |
| Copied-prose check of issue and pull request text | Script, run on Sacha's PC | `check-github-text.mjs`; it only reports |
| Content review: rulebook text, numeric tables and artwork origin | Review council on [#522](https://github.com/sachamm/ballistic-asphalt/issues/522) | A human must visually check raster art for third-party emblems, logos, recognizable products and likenesses. Resolve all findings before release. See [licensing](licensing.md) |

### Copied-prose texts

Both scripts read the `full-text` folder of the external library:

```sh
node scripts/check-originality.mjs
node scripts/check-github-text.mjs 2026-12-25
```

The date is optional and limits the second one to text changed since then.
The library's `originality-lists/` folder holds `coined-names.txt`, names that only the
planning documents may use, `allowed-runs.txt`, titles and notices that may match, and
`search-terms.txt`, the coined item names that `module/data/also-called.mjs` may hold as
search terms. Keep these short lists there and not in Git.

The result must say 21 reference texts, one for each book:

- Rules: Classic (2014), Classic (1990, `car-wars-corebook`), Deluxe Edition
  (1985, `car-wars-book`), Compendium second edition, Sunday Drivers, Truck Stop
  and Dueltrack.
- Catalogs: Uncle Albert's 2035, 2036, 2038 and 2039, and Catalog from Hell.
- AADA Vehicle Guides 1, 2 and 3, and Combat Showcase.
- AADA Road Atlases 1, 2, 3, 4 and 6.

Do not use the library's other text files instead: some are empty because their
pages are images only, and the `ingest/books` copies leave prose out. After adding
a book to the library, run `full-text/build-full-text.mjs` there and update this list.
Scanned text has recognition errors, so a clean result does not prove that nothing
was copied. Keep any output that quotes a book out of Git and GitHub.

## Build the candidate

| Step | Who | How |
| --- | --- | --- |
| Refuse unclean, unmerged or already tagged commits | Script | `prepare-candidate.mjs` |
| Install ZIP from the listed files, `system.json` at its root, LICENSE and notices | Script | `package.mjs`, `release-files.mjs` |
| Matching source archive from the same commit | Script | `package.mjs` |
| No rulebook files, worlds, credentials or test output | Script | `check-release.mjs`, `release-content.mjs` |
| Checksums, notes template and evidence record | Script | `prepare-candidate.mjs` |

## Test the actual ZIP

Record each result in the candidate's `verification-required.json`.

| Check | Who |
| --- | --- |
| `install`: the ZIP installs in a disposable instance | Foundry |
| `records`: vehicles, drivers and equipment save and reload | Foundry |
| `multiplayer`: permissions and synchronization with two clients | Foundry |
| `duel`: movement, combat and one complete two-car duel | Foundry |
| `upgrade`: upgrade and recovery on disposable copies; may be skipped, with a reason, while there is no earlier supported release | Foundry |
| `provenance`: licensing and copied-prose review | Script, and the finished content review in [#522](https://github.com/sachamm/ballistic-asphalt/issues/522) |
| `foundryBuild`: the exact build used | Foundry |

`compatibility.verified` must equal the build that was tested. Changing it makes a
new commit, so build and test a new candidate afterwards.

## Publish

| Step | Who | How |
| --- | --- | --- |
| Finish the release notes | Script checks, person writes | `RELEASE-NOTES.md`, started from `docs/release-notes/<version>.md` |
| Confirm assets, evidence and notes agree | Script | `check-publishable.mjs`, which prints the draft command and runs nothing |
| Create the draft release and attach the assets | Sacha | The printed command |
| Download the draft's assets and compare them with `SHA256SUMS` | Sacha | `sha256sum -c SHA256SUMS` |
| Publish, which creates the tag | Sacha | GitHub |
| Offer the version on its update channel | Script writes, Sacha approves | `promote-channel.mjs`, then a reviewed PR |
| Keep the candidate directory with its evidence outside Git | Person | |

Never replace a published asset. Fix a fault with a new version.
