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
| `be0088701c4dcf183f11a238a44e2f002ee028f5` | `c1777dbe63f8ed877aa4839c70214314219c630b762fea492fa886628338a164` | `71e987a06fc325edb8e9529e0f65053de4e2c8a9a4052d6d9f12656e904b7036` |
| `6d5713150f870e76cb1c58dc52b4846c2f0d912e` | `10697fa7cc880e63dffede7e148191ca7dce9c88218598569ca8e9429135b43f` | `ef2f4bceaf5412205fddf4058cd22c73fe297f9453bda0fa55f5787388e47f45` |

These internal packages passed `scripts/check-release.mjs`: matching source,
license/notices, checksums and commit identity. Each actual installed directory
matched its ZIP entries with no additional files: 87 in the earlier archives,
88 after adding the reflex-evidence presenter. No public release, update
channel or version change was made. These are bounded archive smoke tests, not
full release, upgrade or ordinary-duel acceptance.

The first archive-server restart encountered the stopped process's stale lock.
After verifying no task server remained, the empty task-local lock directory was
removed and the same archive server started. No campaign runtime was used.

## Layout and local-render matrix

Four ordinary subtypes (vehicle, driver, weapon, component) × three audiences
(GM, owner permission 3, observer permission 2) × two local themes × two text
sizes = 48 distinct baseline cells. Editable fixtures run between encounters.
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

The fourth archive enlarges native checkbox labels. The same 48-cell general
matrix and 320 local renders passed again at explicitly recorded 1280 × 900
viewports, with zero page errors, layout failures or close updates. Earlier third-
archive data is retained as `sheet-matrix-d1e71f9-results.json`.

The reflex-evidence archive adds two vehicle variants to the baseline: absent
historical evidence, a fixed valid version-one record, and an opaque future
version-two record now have separate vehicle fixtures. Together with driver,
weapon and component, these form 72 cells. All explicitly record visible
1280 × 900 viewports. Across 48 editable cells, 240 partial plus 240 full renders
preserve notes, focus/selection, disclosures, action values and scroll. There are
no recorded errors, horizontal overflow, close updates or small buttons. The
presenter distinguishes recorded, missing, no-roll and unsupported states without
reconstructing dice. Actual available/no-roll driver states and identified player
reconnect are separately covered in [the reflex audit](rule-audit.md#selected-reflex-evidence).
Independent accessibility review approved this bounded presentation matrix.
Earlier checkbox-archive data is retained as `sheet-matrix-be00887-results.json`.
The latest raw `sheet-matrix-results.json` identifies `6d57131`; new copy remains
English-only and has not undergone screen-reader announcement testing.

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

## Native checkbox targets

Actual pre-change labels measured 17–27.5px high for several controls. The control
grid's full-width input rule also gave some checkbox input boxes widths over
300px. All sixteen checkbox template sites directly nest their input in a native
label. The fourth archive gives these labels a minimum 2.75rem width/height,
flex alignment and spacing, and excludes checkboxes from the full-width input
rule. Label height remains flexible for wrapping text. No checkbox semantics or
document-update handler changed.

A separate 48-cell layout matrix covered GM, owner and observer for vehicle,
driver, ordinary weapon and aerodynamic component in both themes and both forced
text sizes. The vehicle included an explicit equipment link with a long member
name and a concealed mount. Across 224 observed labels, minimum target size was
73.8125 × 44px; checkbox input widths stayed compact (maximum 20.875px). No
horizontal overflow was recorded, and observer inputs were disabled. Source and
result review independently confirmed these bounded outcomes.

Under default styling, one GM and one owner interaction sequence clicked label
padding below the small input, then pressed Space: each produced exactly the
saved boolean sequence `[true, false]`, with one update per action. The browser
left the observer value unchanged after a physical pointer click. An initial
probe was stopped by Playwright's disabled-element actionability check before
dispatch; the corrected observer probe bypassed that automation check to test
the browser's unchanged native disabled behavior. These interaction checks were
not repeated across all 48 styling cells, and this separate target harness did
not collect page errors. The general matrix did collect them as described above.

A further GM/owner check pressed Space twice without refocusing between saves.
Both states persisted, and all four observations retained checkbox focus and a
visible 2px solid outline after autosave rendering. A light-theme screenshot was
inspected. Other keyboard sequences, encounter-only branches and overall AAA or
WCAG conformance are not established. Raw task evidence: `checkbox-before.json`,
`checkbox-target-results.json`, `checkbox-keyboard-focus-results.json`,
`checkbox-keyboard-focus-light.png` and `internal-be00887-install.json`.

## Action, disclosure and conflict focus

A controlled Foundry 14.370 probe on the exact `05f2c99` archive focused an item
action, a disclosure summary and a generated conflict choice, then rendered the
sheet. Each lost focus to the page body. Raw task record:
`focus-before-results.json`. These controls were outside the earlier input-focused
matrix; its notes/caret observations did not establish their behavior.

The correction assigns stable application-scoped identities to action datasets,
explicit disclosure/read-only-region keys and the fallback banner. Action identity
includes every discriminator, such as item, operation, mode and firing variant;
it does not depend on row order or displayed labels. Restoration waits for dynamic
conflict rows and disclosure state. A disappearing choice moves to the next
conflict, its resolved input, or a visible banner. Fallback reveals hidden
disclosures and scrolls into view; a newer connected user focus choice wins.
Native disabled semantics preserve observer summaries. Existing text-selection
restoration remains separate.

Ten focused helper tests and the earlier lifecycle/draft suite pass. Independent
accessibility and engineering review approved the source after correcting native
fieldset handling and adding identity to the read-only region. Actual identified
archive keyboard/observer/delayed-render and layout regressions remain required;
source checks do not supply those observations.

The first exact focus archive fixed the three reproduced losses and passed the
72-cell matrix, but native keyboard checks exposed an adjacent integration issue:
Foundry 14.370 treats a focused summary as canvas focus unless its keyboard-focus
marker is set. Space on the GM summary changed world pause. A paired owner probe
opened the native disclosure. Both diagnostic probes restored their initial pause
state. The source now sets Foundry's supported `data-keyboard-focus` marker on
explicit disclosure/read-only regions and banner fallback. New exact-archive
verification is required for that correction; the earlier archive is not accepted
as the completed keyboard slice.

The next native-toggle probe exposed the restore helper opening the focused
summary's own closed disclosure. Restoration now preserves that owning disclosure
and only opens hidden outer disclosures when necessary. An explicit regression
test covers that distinction. Keyboard probes now wait for native toggle events,
the original conflict handler's completion, saved state and expected focus rather
than a fixed settle delay. Fresh exact-archive checks remain pending.

The `76872df` keyboard and matrix observations passed bounded behavior review,
but both fallback screenshots clipped the banner's top outline at the scrollport.
The banner now reserves four pixels of block scroll margin for its two-pixel
outline and two-pixel offset. New screenshots must verify the full outline bounds
against clipping ancestors; `checkVisibility()` alone does not establish this.

Persistent associated save-error recovery, noncanvas target selection and retaining
an unsubmitted magazine feed choice remain separate known UI work. This increment
does not establish screen-reader announcements or overall AAA/WCAG conformance.

## Remaining acceptance boundaries

The matrix does not cover every personal-equipment variant, embedded Item branch,
localization, dense equipment, invalid/pending/stale/recovery state, 1920 × 1080
desktop, browser zoom, every keyboard path, screen reader, or human task success.
Local render preservation and the separately tested cross-client notes conflicts
are distinct observations. It does not establish command durability or private
delivery. Synthetic records and temporary styles were removed, encounter state
restored, and matching source archives retained outside tracked files.
