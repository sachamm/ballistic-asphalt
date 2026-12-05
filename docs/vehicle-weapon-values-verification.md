# Selected vehicle-weapon numeric comparisons

December 5, 2026. This P1 increment under equipment issue #9 adds independent
numeric expectations and tests for existing presets. No production mechanics,
values, UI, schema or command path changes. The [prepared contract](vehicle-weapon-values-contract.md)
and fixture were committed at `30780ec5e3b8844436032ef5f35a7d9e46c452bb` before tests.
Both independent reviewers approved the expectations, interpretation and tests.

## Source scope and checks

Root and the independent checker visually inspected original Classic 2014 pp55–56;
p57 supplies the selected extra-magazine space relationship. The PDF is SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`.
Fresh 3600px renders remain in the central external library. Its independent
transcription is `research/complete-plan/vehicle-equipment-audit/bounded-vehicle-weapon-review-2026-12-05.json`,
SHA-256 `8ccf1d42373d01131e2963409eb32cc47eedd0139b8f042cc317b1689192135e`.
Reference material and processing stay outside Git and Foundry packages.

The deeply frozen fixture covers 25 supported base entries, sixteen printed
loaded-weapon/loaded-magazine pairs, four power values and four infrared cost
derivations. The source has 26 weapon entries; the unsupported grenade launcher
is outside this implemented-row oracle. These are local counts, not a frozen
book/procedure denominator or inventory promotion.

Nulls preserve source omissions, including generic dropped to-hit values,
non-damaging dispenser zeros and beam ammunition zeros. Pod damage is per rocket,
mine damage is underbody damage, and projected-spike damage concerns direct tire/
pedestrian targets. Pod cost/weight/space continues on p56; row provenance marks
the entry start. Single-use prices describe complete weapons, not empty launchers
with free ammunition. Extra-magazine totals are full design supplies, not live
inventory, paid reloads or departure mass. Supplemental radii and inherited
burst/fire tags are outside this scalar approval.

No applicable numeric discrepancy was found. Thirty new tests compare printed
fields, loaded totals, front/turret magazine cost/weight/interior space and four
infrared derivations. The focused 65-test run and full 3,433-test suite pass.
Engineering independently ran a separate 62-test subset; the semantic reviewer
independently ran all thirty new tests. Required source checks pass for seven
JSON files and 297 JavaScript modules; installed-core models/templates and external
prose checks also pass.

## Identified archive and component replay

| Artifact | Identity |
| --- | --- |
| Clean tested commit | `06b4c1949083c6c713abf3319da747cc52cfe053` |
| Runtime ZIP, 128 files | `2a1cc9ae0a9f021116fb5d7f4a68f179575a9b1bb4ad01fa0e9f4774ff4570cb` |
| Source ZIP, 484 entries / 461 files | `7010ea35c2f983563251efa126a0c89d3d1eb57790c25d8a6743b2897c110382` |
| Native raw result | `b3ea706d61b6ea9fc2bf8d6befbce54b299338cb97788ae3440f92f64b9ceaef` |
| Replay harness | `0b7c30e35b42850cab66ed293273010f96ecf48c86bc64e2651a03bbd5964b22` |
| Ten-payload evidence manifest | `570ae22da6577f2c7558fde414d9f3dbf38909a0989b2993921b4932007c51d6` |

`vehicle-weapon-values-06b4c19-verified` in the task's external isolated runtime
retains the harness, results, receipts, fixture, test, contract and three compared
production modules. All source ZIP files match Git. Every runtime ZIP entry matches
that verified source archive, all 128 installed files and all 256 served responses.
Runtime bytes equal the earlier kit package because only tests/documentation
changed; the new corresponding source archive separately identifies this commit.

The captured/imported worktree fixture has one CRLF newline: retained SHA-256
`84fc18ca46df0afa7b7e3824bc00cf0c3fdc8e300103617252bf7990994e07f5`.
Git and the corresponding source ZIP retain LF bytes, SHA-256
`bf7fa98a6b97d3db9e0891f1ef79c67c49b92c04eac3695f3271077e81d864e1`.
Independent review confirmed equality after CRLF-to-LF normalization; numeric
expectations and imported JavaScript are unchanged. This is a disclosed fixture
byte distinction, not raw-byte identity with the archived fixture. Runtime bytes
are unaffected, and the other compared source payloads match Git directly.

The prepared harness was independently reviewed before execution. Foundry 14.370,
Node 24.22.3 and Chromium 159.0.8154.6 ran the archive on isolated port 30146 in
`ba-p0-lab`, checking exact GM/owner IDs and roles. Installed Node modules and
actual GM/owner browser imports each produce 29 selected value vectors and 32
front/turret magazine subcases equal to the frozen expectations. These are
per-engine observations, not 87 distinct source entries. Expected values come
from the original fixture, never a production export.

The harness creates no documents, sends no commands and patches no APIs. Each
client reloads and passes twenty strict original-world comparisons: document
sources, messages, users, encounter, viewed/active scene, pause/selection and the
complete world-Settings hash. No normalization or bookkeeping exception is used.
No page errors occurred, including a final 2,000ms observation. These are unchanged
observed states, not instrumented zero update-attempt counts.

The first complete replay passed. Both independent reviewers approved the final
artifacts separately from prepared source/harness approval, checking all ten
payload hashes, reconstructed vectors, source/runtime bindings, unchanged baselines
and the fixture newline qualification. This is component agreement, not saved
gameplay, permissions, rendering, assistive-technology or full procedure evidence.

## Remaining equipment work

The pp55–59 review retains operational gaps: flamethrower smoke placement/timing,
mixed grenade load order/payloads, nonweapon links, portable-shop cases, searchlights
and universal-turret elevation. Existing timed seat/turret/guard controls need
fuller advance explanation. These comparisons do not close issue #9, source/
human/AT gates or the reviewed plan. No profile/version/compatibility or release
change follows.
