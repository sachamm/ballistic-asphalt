# Explicit hazard input verification

Candidate source `19236c5be5d1c723c67015e8155799f020b58466` adds required,
action-scoped hazard difficulty admission to the existing numeric-input pipeline.
Blank, unfinished, out-of-range and fractional entries stop before sheet submission
or requesting a command. Explicit zero remains valid. The template includes the
retained error text, ID association and invalid state before part replacement.
This preserves the alpha's displayed 0–20 integer bounds and default 1; it does
not certify a source-defined hazard/control procedure.

Sixteen additional tests bring the suite to 2,229 passing tests. Source checks
cover six JSON files and 223 JavaScript modules; installed-core and external prose
checks pass. Independent engineering and accessibility review approved the
bounded source change. Missing/disabled controls, foreign save/create failures,
held render and owner-loss cases also have component coverage.

## Packaged keyboard and layout observations

Foundry 14.370 and Chromium 159.0.8154.6 run in the dedicated disposable world.
The native baseline uses `7cbd61e`: GM and owner each enter a blank, then an
unfinished `e` followed by partial replacement. All four produce difficulty zero
in a fixture-canceled request; twelve inherited item-label controls make sixteen
captures overall. No game hazard is executed.

The candidate has eight inherited setup/encounter sheet frames and twenty canceled
request captures: twelve inherited controls, two unrelated magazine controls and
six explicit hazard 0/1/20 controls. Fourteen instrumented keyboard refusals
(seven per client) cover blank, live unfinished input, unfinished input after
replacement, −1, 21, .5, and another unfinished entry to seed layout checking.
Every refusal leaves submit/request/update/Roll counters and captured complete
fixture Actors, current Scene and encounter unchanged. Each focuses the difficulty
field with its associated error. Unrelated magazine requests retain the invalid
hazard draft and error; genuine numeric correction clears them.

Eight layout cells cover GM/owner × local light/dark × forced 14/28-pixel text
with imposed spacing, at a 1280×900 viewport and 320 CSS / 310 client-pixel body.
Thirty-two replacements (two partial and two full per cell) preserve focused
notes, selection 3–8 forward, internal scroll 15 and textarea height exactly.
Body scroll and textarea top use a one-pixel tolerance; maximum observed displacement is one pixel. Error text remains present without horizontal overflow. Separate local
method invocations reveal the associated difficulty/error within the viewport,
including the six-pixel focus envelope. These are not additional keyboard trials.

Forty-five pre-insertion HTML observations check error text, description IDs and
invalid state when editable, and their absence when read-only. Two held note
renders preserve newer selection 5–10 backward and internal scroll 30. Two other
held renders preserve a newer explicit-zero hazard draft and the sibling magazine
choice; these latter windows have no separate zero-write snapshot assertion.
An actual owner-to-observer change disables difficulty and suppresses its local
error before ownership is restored. Both invalid-draft closes succeed with one
submit and no new request or captured source change.

The ordinary 72-cell matrix also passes: GM/owner/observer, six record variants,
two themes and two text sizes, including 240 partial and 240 full replacements.
This slice changes no CSS and adds no new focus-raster, full Tab-order, browser
zoom, screen-reader or human observation claim. Existing action feedback remains
the live announcement path; native assistive-technology behavior remains untested.

## Artifacts and restoration

All 104 installed files and 208 served observations match the candidate archive.
Runtime ZIP SHA-256:
`a18ae86edb22268aa8c8599de2f05b9fb66de8c2dc9009313e2f31b04e7a2915`.
Matching source has 348 entries / 327 files, SHA-256:
`db04b83064a84a75668ffc416b5e448d7bafcc8448541d910b8440f9c82612d8`.

The label-derived harness records user IDs and asserts GM/non-GM status and world/build;
it does not record numeric roles. Its fifteen-field cleanup comparison checks
identity, GM flag, world/build, complete Actors/Items/Journals/Scenes, encounter,
active/viewed scene, pause, targets, controls and message IDs on both reloaded
clients. All comparisons pass. Wrapped submit/render methods have explicit
restoration checks; hook/Roll cleanup uses finally and reload without a complete
descriptor audit. No page errors occur in accepted runs.

External artifacts remain in the reserved task runtime:

| Artifact | SHA-256 |
| --- | --- |
| `hazard-input-before-7cbd61e-results.json` | `dd7a29821f4b5e86f0ef56d3815a67ee528e6208469260a42aa8ac9918a7f528` |
| `hazard-input-after-19236c5-results.json` | `997998ce26c3ad312996eb99e0db48570bfee4d162a5dfdd05c3d670a0aac316` |
| `sheet-matrix-19236c5-results.json` | `0054b09fde69322435cb372dd55b8a83293973088f36a75b670f7e483811efcd` |
| `matrix-verification-19236c5.json` | `5a0eb5a92253b6a30d6f4e348f90a35652570fc9a1d27d7ebfc9995c25c9c4bb` |
| `matrix-cleanup-19236c5.json` | `d0adcff3d2804dc1cdbd909f5be79e3e3dcad09c9934e78cdf344fc2cdb70989` |

Two incomplete harness runs are retained with successful cleanup. The first
required exact body scroll equality and stopped on a one-pixel observed change;
`hazard-input-after-19236c5-first-scroll-results.json` has SHA-256
`f627d60ea89e0ad88334a459e08d4c72654f3c7c20629ef2c90558495887eb6e`.
The next requested a nonexistent `primary` magazine option;
`hazard-input-after-19236c5-wrong-feed-results.json` has SHA-256
`d1265758b5b919bdf63c2f1f15414310f3a323883619bfdc5c0b3b6bcd16a720`.
Only the harness changed: body/top tolerance became one pixel, and genuine
keyboard Home selected the actual blank-ID built-in feed. Product source stayed
unchanged. Dark enlarged error screenshots were visually inspected.
Independent engineering and accessibility reviewers approved the bounded native
record, ordinary matrix and final wording.

Timed movement functions are unchanged; no fresh performance claim follows.
Complete action explanations, post-save authority/dependency changes, full
payload/read-set schemas, source conformance, durable recovery and human/AT
acceptance gates remain open.
