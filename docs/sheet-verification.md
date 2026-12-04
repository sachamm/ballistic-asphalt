# P0 packaged sheet verification

Controlled task-runtime checks on December 3, 2026. These extend the earlier
vehicle-only checks; they do not close P0/P3, certify accessibility, or replace
human/assistive-technology evaluation.

## Identified archives and environment

Foundry 14.370; Chromium 159.0.8154.6; Windows 10.0.26300; Node 24.22.3;
The final matrix explicitly sets and records a 1280 × 900 viewport in both
visible GM/player clients. Earlier matrices explicitly sized only the GM client
and did not record the player dimensions; they retain their narrower claim.
The task's isolated `ba-p0-lab` world contains synthetic original records only.

| Source commit | System ZIP SHA-256 | Matching source ZIP SHA-256 |
| --- | --- | --- |
| `56c0df2de281a7377370268f052d7640c0d2f84a` | `83ff4d3c7ac96db46fded44db8fc6eaa455b46b5855cf1b89e34e0ede67c40d1` | `cdfe7ad55dcc0854633d820c3e3b2f704bf3c263e9b238d5dcad1c8a5682c0e3` |
| `d3c58df2db3b2c61b46f2762b92c9e390291db96` | `db4ddbb96d536b2c3fef4484f7ed5fb7a95860f887c39491f0d1e5c4129740ce` | `08a816bda48636abd3c6a5c7a2f6d1e63867a3cf827e2145f57235e0831b69a1` |
| `d1e71f968a939c2fc1d29127b0334b898f6433cd` | `a9207adc1a53942399f254f19cc4fe7230bfbc1ec7ef41c904c6284d24e26734` | `0d043510e2d9c8904591af5e527560dda75d53ecaec7a5c894d00937a448d2ab` |

These internal packages passed `scripts/check-release.mjs`: matching source,
license/notices, checksums and commit identity. Each actual installed directory
matched all 87 ZIP entries with no additional files. No public release, update
channel or version change was made. These are bounded archive smoke tests, not
full release, upgrade or ordinary-duel acceptance.

The first archive-server restart encountered the stopped process's stale lock.
After verifying no task server remained, the empty task-local lock directory was
removed and the same archive server started. No campaign runtime was used.

## Layout and local-render matrix

Four ordinary subtypes (vehicle, driver, weapon, component) × three audiences
(GM, owner permission 3, observer permission 2) × two local themes × two text
sizes = 48 distinct cells per archive. Editable fixtures run between encounters.
Each has a long name, multiline notes and an unbroken word. Text-size overrides
are 14/28px, with 1.5 line height, 0.12em letter and 0.16em word spacing, and
paragraph spacing. They are not browser zoom. Computed attached-body and notes
font sizes matched the requested values.

The body has 320px CSS width and 310px measured client width alongside its
scrollbar. With disclosures expanded, top/middle/bottom observations found no
horizontal overflow or descendant extending past the body's horizontal bounds.
Visible measured buttons were at least 44px high and 116.546875px wide. This is
not a complete target-size or contrast assessment; ordinary Item sheets have no
buttons in their record bodies.

For 32 editable cells, five partial `record` renders and five full renders
preserved the named notes draft, notes focus, exact backward text selection
`[4, 12, "backward"]`, 250px scroll offset and disclosure states. Each scroll
range was positive. Available actor action values were also retained; their
focus was not tested here. Ordinary weapon/component action controls and absent
disclosures are not applicable. Closing after reverting the local draft produced
no document update. All 16 observer cells disabled named controls through their
fieldset and exposed plain-text name, resource values and complete notes.
No page errors were recorded.

The first archive's corrected matrix was independently reviewed. An initial
instrumentation run sampled computed fonts after close and returned empty values;
it was retained separately and superseded by a complete fresh run while attached.
Visual inspection found awkward label splitting beside narrow fixed-width inputs.
The second archive makes the body an inline-size container and stacks labels
above inputs below 26rem. Its fresh 48-cell matrix passed the same checks with
one measured 232.406px field column. At normal 720px sheet width, all four sheets
retained two field columns (180.406px and 96px in a 676px client body).

The third archive retains that CSS and separates movement measurement stages.
Its fresh 48-cell sheet run explicitly records 1280 × 900 and visible status for
both clients. All 160 partial and 160 full renders, layout checks, observer
output and no-update closes passed again. Independent review confirmed this
dataset. It supplies the measured viewport evidence absent from earlier player
samples; those earlier results were not relabeled retroactively.

Sixteen representative images from the first archive and two corrected component
images were captured. Selected light/dark top/bottom images were inspected;
the corrected component shows readable whole-word labels and contained fields.
Raw task evidence: `sheet-matrix-56c0df2-results.json`,
`sheet-matrix-results-initial.json`, `sheet-matrix-results.json`,
`sheet-matrix-d3c58df-results.json`,
`internal-56c0df2-install.json`, `internal-d3c58df-install.json` and `matrix-*.png`.

## Cross-client conflicts and delayed preparation

The second archive also passed eight real GM/player notes conflicts: each subtype
with both saved-state and local-edit resolution. A remote GM change retained the
player's unfinished draft, marked the conflict and rejected close. Choosing saved
state retained the remote value; explicitly keeping the draft saved that value.
The GM then observed the expected saved field after the player's close.

For each subtype, context preparation was held, close requested, and preparation
released after 100ms. The sheet finished closed and detached with listeners
aborted. These four controlled-delay checks do not establish every remote-update,
network interruption or renderer interleaving. Raw task evidence:
`cross-sheet-conflict-results.json`.

A supplemental aerodynamic component tested a real material select at the narrow
large-text configuration. Keyboard ArrowDown saved plastic → fireproof; Tab moved
to the metal checkbox with a visible solid outline. The select remained visible
and 228px wide. Early probe attempts left the encounter active, intentionally
disabling this field; an Escape key also closed its application. The corrected
between-encounter probe restored the original setting and removed its Item.
Raw task evidence: `narrow-select-results.json`.

## Remaining acceptance boundaries

The matrix does not cover every personal-equipment variant, embedded Item branch,
localization, dense equipment, invalid/pending/stale/recovery state, 1920 × 1080
desktop, browser zoom, every keyboard path, screen reader, or human task success.
Local render preservation and the separately tested cross-client notes conflicts
are distinct observations. It does not establish command durability or private
delivery. Synthetic records and temporary styles were removed, encounter state
restored, and matching source archives retained outside tracked files.
