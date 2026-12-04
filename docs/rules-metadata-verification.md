# Rules metadata preservation

Code `c04bdabc6265da1ab7ad8f34e1763e9258c391ea` corrects the
[rules storage boundary](rules-profiles.md). Present null, arrays and scalar
values previously became supported legacy metadata through native ObjectField
cleaning. The pre-change installed-core regression is retained externally as
`rules-preservation-before-core.txt`. The original future-version-object probe
was accurate within its scope; it did not establish malformed-value preservation.
Previously coerced and saved values cannot be reconstructed by this correction.

## Field and admission review

The four models now use `RawRulesField`, an AnyField subclass. Missing metadata
still receives the independent unverified legacy default. Existing supported
empty/partial objects retain native merge/default admission. Raw unsupported
values survive model construction, ordinary/forced updates and reconstruction;
the rules validator rejects them without changing the input or game resources.

Independent engineering review found that a plain AnyField would replace an
entire future context when receiving a partial legacy-looking patch. The retained
`rules-preservation-before-merge-core.txt` reproduces that failed approach.
The final subclass rejects ordinary object patches against unsupported saved
metadata, retaining the exact source even for combined resource/metadata updates.
This also avoids native merging's reinterpretation of opaque literal dotted keys
or operators. Supported legacy patches delegate to the native ObjectField merge.
Explicit ForcedReplacement remains a trusted document editor capability, not a
system-provided certified profile conversion or a single-writer guarantee.

The subclass uses Foundry's version-sensitive `_updateDiff` extension hook.
Installed-core regressions cover all four models, ordinary and forced updates,
unchanged rejected patch/source data, supported partial merges, literal dotted
keys and unrelated resource changes. Keep these checks when changing core builds.
An initial harness assumed native constructors preserve their argument; Foundry
owns and may mutate that argument. The corrected test passes a copy and checks
that rules admission leaves its separate raw input unchanged. The initial harness
failure remains distinct in `rules-preservation-initial-harness-core.txt`.

Forty new raw-value/command/preview cases and a stale projection regression bring
the automated suite to 832 passing tests. A falsy-value projection check failed
before the sheet began validating rules unconditionally; its external record is
`rules-preservation-before-projection.txt`. Source, installed-core, external-prose
and archive checks pass. No game-mechanics outcome changed in this increment.

## Identified archive and live checks

The actual internal archive contains 95 runtime/notice files. Installation
`internal-c04bdab-install.json` confirms every installed byte and no extra system
files. The package and matching corresponding-source identities are:

| Artifact | SHA-256 |
| --- | --- |
| `internal-c04bdab.zip` | `80ff34d17e9c6dedd394f057343dbb409a19baae6a8ab3f11d5066d8060609f6` |
| `internal-c04bdab-source.zip` | `dac6a96524e27d9f76f35c73a5d900ca452a76305ec335e892881fe10b60b0c3` |

`rules-preservation-live-c04bdab-results.json` records the strengthened completed
run in task-only world `ba-p0-lab`, Foundry 14.370, Node 24.22.3 and Chromium
159.0.8154.6. Separate authenticated GM and owner clients use synthetic records.
Nine shapes for each vehicle, assigned driver, embedded weapon and component
produce 36 saved raw-value cases. The installed execute, movement preparation and
preview services reject all 108 calls with no measured Actor/Item/Token update
attempts or dice, and unchanged gameplay documents. These are authenticated
service calls; they are not 108 keyboard commands or transport/receipt tests.
The checks reject before token lookup and create no probe Token. Fixture creation,
metadata injection/restoration and cleanup are outside these zero-attempt windows.

Four local model `updateSource` probes reject opaque partial metadata plus a note
patch with the full document unchanged. Four selected malformed shapes remain
exact after owner reload: vehicle null, driver empty array, weapon false and
component whitespace-bearing string. Native model export serialization is
compared; the browser's export/download dialog is not exercised.

Eight GM/owner sheet cases show unsupported/preserve-export guidance, disabled
named fields and native Space activation of Close with no measured update attempts
or dice. This verifies safe closing and existing text guidance, not screen-reader
announcement quality. The final harness tracks every local Actor/Item/Token
pre-update event during guards and only marks completion after asserting no page
errors and both clients' original Actor JSON, encounter, viewed/active scene and
pause state, plus probe absence. These final checks pass.

Earlier attempts remain separate: login after server restart timed out before
fixture work; an incorrect harness preset name interrupted fixture setup and
restored both baselines. A successful earlier run preceded strengthened tracing
and cleanup gates. Their raw records are retained under distinct filenames;
none substitutes for the final result.

## Rendering and inventory bounds

The final `sheet-matrix-c04bdab-results.json`,
`matrix-verification-c04bdab.json` and `matrix-cleanup-c04bdab.json` cover
72 unique cells: GM/owner/observer, six existing ordinary/long variants, two
themes and 14/28-pixel text at 320 CSS pixels. All 240 partial and 240 full renders
pass the recorded layout, draft, selection, focus, disclosure, action-input and
close checks without captured errors. Both clients' original Actor/state/scene/
pause baselines match and temporary matrix globals/styles are absent. The direct
first matrix run and subsequent wrapper run with explicit cleanup assertions are
separate; final evidence uses the wrapper run. These variants test normal sheets,
alongside the eight separate unsupported sheet cases above.

The clean-commit schema audit `rules-metadata-field-audit-c04bdab.json` enumerates
250 paths, 18 ObjectField roots and five raw fields (four RawRulesField plus one
AnyField). It does not extend the earlier 249-pattern client-delivery observations
or complete per-field writer/retention/privacy acceptance.

Independent source, engineering and UI review is bounded to the declared change
and actual artifacts. Candidate identities, source facts and procedure mapping
counts are unchanged. Classic conformance, complete migration/recovery, private
delivery, ordinary-play, human/AT evidence and the remaining plan gates stay open.
No public release, version, channel or compatibility claim changed.
