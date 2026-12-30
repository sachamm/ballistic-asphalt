# P0 packaged sheet verification

Controlled task-runtime checks on December 3–4, 2026. These extend the earlier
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
| `7975ae88a50ed4c1b07a875607fbd3c642b83a96` | `2b171babf705da03aec3d5f266705552eb05bc642c708b1c908b23afcd69d2c4` | `b8180d96deb3db5f5382c2256b443a87fee36a77006e965b4104002e9690264f` |
| `4adab958132ab3d3e906ccbccf28205af34105bf` | `e06bc921709183c5dcf129a32c08f47d5a98a74070b93ef2f7fd6c630731c5c1` | `337d8e78bae033a6c5886ed3f17821cba3b21457eebd721e9de8691995f808c6` |
| `350d4068660123d7af28ca20767f4562b5efb300` | `499ead88cddb7136a5ac765423a2ae16fa6b36d47ca21aee990223e974a7d0e2` | `c8923744bfba1f8a29e43315effb1984969a59fcaead5bddb34525495a22ba49` |
| `3b68fa9e9cb0079ee92f262d17044f1fd35dbaa2` | `472eba08fbf691db01b0f5a707126b2db5960292b791ad0f7b00bcbe1bae356e` | `872b5b53d4ab1647bae4f7b94199a4508a34956510fd8e0539df7c68adc3770e` |

These internal packages passed `scripts/check-release.mjs`: matching source,
license/notices, checksums and commit identity. Each actual installed directory
matched its ZIP entries with no additional files: 87 in the earlier archives,
88 after adding the reflex-evidence presenter and 89 after adding the focus helper.
No public release, update channel or version change was made. These are bounded archive smoke tests, not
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

The exact `7975ae88a50ed4c1b07a875607fbd3c642b83a96` archive passed the bounded
focus and native-keyboard checks in Foundry 14.370. Independent accessibility and
engineering review approved the recorded increment. It does not establish overall
AAA/WCAG conformance, screen-reader announcements or human task success.

Stable application-scoped identities distinguish complete action datasets,
disclosure/read-only regions and banner fallback without using row order or
displayed labels. Restoration waits for dynamic conflict rows and disclosure
state. A disappearing choice moves to the next conflict, its resolved input, or
a visible banner. Hidden ancestors can reveal a field while a focused summary
keeps its own disclosure state. A newer connected user focus choice wins.
Native disabled semantics preserve observer summaries; Foundry’s supported
`data-keyboard-focus` marker keeps region keys away from canvas shortcuts.
Text-selection restoration remains separate.

The completed native probe records:

- Six GM/owner/observer and dark/light combinations, with 24 partial/full render
  focus checks on actions, summaries or the read-only region.
- Six native Space toggles preserving disclosure state and world pause.
- Eight native Enter conflict stages across GM/owner and both resolution choices:
  the next conflict receives focus, then the final resolved notes field is revealed.
  Saved values agree with each choice. The probe observes the original handler’s
  completion and saved/focus state; it uses no fixed settle delay.
- Four distinct firing variants retain their focus without firing. A delayed base
  render preserves a newer connected focus choice; its temporary wrapper is restored.
- Removed-item fallback reaches the banner in both themes. Four pixels of block
  scroll margin reserve its two-pixel outline and two-pixel offset. Both screenshots
  show a continuous outline. Recorded clipping-bound checks allow 0.5 CSS px rounding
  tolerance; the measured top was 92.5 against a clip top of 93, so this is visual
  verification plus a tolerance check, not strict mathematical containment.
  Selected outline/adjacent-pixel contrast is 9.08:1 dark and 5.77:1 light; these
  local samples do not certify all contrast or focus appearance.

The same archive’s 72-cell matrix passes: 240 partial and 240 full renders preserve
the recorded drafts, action values, focus, backward selection, disclosures and
scroll. Every recorded viewport is visible at 1280 × 900. No errors, horizontal
overflow, small buttons or close updates were recorded. Ten helper tests and the
earlier lifecycle/draft suite supply 31 focused automated cases; all 629 tests,
source, installed-core and originality checks pass.

No gameplay commands were dispatched and original Actors stayed unchanged. Both
clients’ bounded cleanup readbacks match the initial encounter, active/viewed
scene and pause state, with no probe objects. An initial immediate readback ran
before player synchronization; that incomplete record remains separate from the
fresh completed run with bounded per-client convergence.

The earlier `05f2c99` probe reproduced all three focus losses to the page body.
Testing `9530f6c` then exposed GM Space changing pause; `eb39d6b` exposed unwanted
disclosure reopening; `76872df` exposed the clipped banner outline. Their limited
observations remain historical, rather than acceptance of the final increment.

Raw task records: `focus-before-results.json`, `focus-live-7975ae8-results.json`,
`focus-live-7975ae8-cleanup-pending.json`, `focus-banner-dark.png`,
`focus-banner-light.png`, `focus-banner-contrast.json`,
`sheet-matrix-7975ae8-results.json`, `matrix-verification-7975ae8.json`,
`matrix-cleanup-7975ae8.json` and `internal-7975ae8-install.json`.

Session-local associated save-error recovery and magazine choice retention are
recorded below. The selected [noncanvas target workflow](#noncanvas-scene-targets)
is implemented; complete ground-position and geometry parity remain open.

## Unsubmitted magazine choices

The exact `4adab958132ab3d3e906ccbccf28205af34105bf` archive passed the bounded
magazine-choice workflow and 72-cell regression, with independent engineering and
accessibility approval. The selector uses a distinct `magazine_<item ID>` local
cache key per weapon. It stays unnamed and requires the explicit Select feed
command; choosing an option alone does not save it. The existing valid-option
guard handles removed feeds. Cached action values do not override native disabled
controls, so observers see newly rendered authoritative selections.

GM and owner each retained two independent choices and selector focus across five
partial and five full renders. The draft phases left complete Actor/Item records
unchanged, with no update events. A remote removal of the first row’s unsubmitted
option fell back to its saved primary feed while preserving the second row’s
independent choice. Two native Enter Select feed commands completed, changing only
the intended Item selection: no ammunition, other Item systems or Actor system
changed. Closing made no additional writes. An identified non-GM reconnect after
each role’s command showed saved choices, without reviving the other local draft.

The observer’s physical click on a disabled selector left saved data unchanged.
A remote authoritative feed change then appeared correctly on partial/full
rendering. The fixture is explicitly between encounters with working weapons and
installed selectors; it does not certify active-combat timing, complete ammunition
rules or ordinary play. Initial fixtures were rejected for active-encounter
membership and omitted durability; those attempts are retained separately from
the completed fresh fixture.

The same archive passes all 72 matrix cells, 240 partial and 240 full renders,
with recorded draft/action/focus/selection/disclosure/scroll state preserved.
Viewports are visible at 1280 × 900; no errors, overflow, small buttons or close
updates were recorded. All observer named controls remained disabled. Original
Actors stayed unchanged; both clients’ bounded cleanup readbacks restore the exact
initial encounter, viewed/active scene and pause state, with no probe data.

The `7975ae8` baseline had preserved focus but reset two different magazine choices
on both render modes. The first cache archive, `e315fa6`, then exposed a disabled
observer display retaining the old feed. These reproductions are separate from
the accepted correction. Raw task records: `magazine-before-results.json`,
`magazine-observer-before-results.json`, `magazine-live-4adab95-results.json`,
`magazine-live-results-admission-rejected.json`,
`magazine-live-results-destroyed-fixture.json`, `sheet-matrix-4adab95-results.json`,
`matrix-verification-4adab95.json`, `matrix-cleanup-4adab95.json` and
`internal-4adab95-install.json`. This remains local render-state preservation,
with no durable command-journal, screen-reader or overall accessibility claim.

## Persistent record-save recovery

The increment adds session-local persistent recovery for failed
named-record saves. It catches preparation-time validation and queued update
failures, retains current local edits, associates recovery text with each failed
field, retries through the existing form queue and restores one field without
submitting another. Retry/restore are guarded while writes are queued or running.
Older acknowledgments or validation failures cannot clear or invalidate newer
intent. Unavailable fields are quarantined before draft projection, conflict
checks and command admission; they display saved values and do not trap closing.
The full source passes 651 tests and source/core/prose checks. A cancelled-update
baseline on `0be7234` reproduced preserved local text with no persistent recovery
UI for GM and owner (`save-error-before-results.json`).
This is form recovery within an open sheet, not durable gameplay-command recovery
or reconnect persistence.

The first recovery archive (`02942db`) passed four role/theme cancelled-save and
native retry/restore cases, but the ordinary 72-cell matrix found scroll changes
in all 48 editable cells. Reveal is now conditional on recovery rows and retains
their prior presence across part replacement. The next archive (`a02d748`) exposed
a separate delayed-save race: after a newer edit queued, core's raw replacement
markup could overwrite it before draft projection. The failed attempt is retained
as `save-error-edges-a02d748-lost-newer-edit.json`; it is not successful recovery
evidence. A focused regression first reproduced the missing second patch. A
separate held-base-render test reproduced typing into the replacement itself.
Control-instance readiness now protects the raw gap, and named drafts/input capture
are established before awaiting base rendering. Named selection is restored before
that wait; action selection stays pending until cached action values are restored.
Shared input capture clears obsolete validation attribution in both intervals.
The focused regressions pass.

The final `350d406` archive passes all four GM/owner × dark/light cancelled-save
cases. The actual Foundry pre-update hook deliberately cancels the first update;
it is a fault injection, not an observed network outage. Each case retains the
edit, field description and focus/selection through five partial and five full
renders. Generic cancellation does not mark a value invalid. Native Enter Retry
saves once; native Enter Use saved value discards only that field's local edit,
leaves another local draft intact and makes no update. Both return focus to the
field. Closing adds no unintended write. An identified non-GM reconnect reads the
saved result; it does not recover the discarded or unsubmitted local drafts.
Untrusted markup remains text. Unchanged notices have live announcement disabled
on synchronized renders, while full values/buttons stay outside the live summary;
actual screen-reader announcements are not claimed.

The delayed-write probe holds one Actor update before forwarding it to Foundry.
Both recovery actions are disabled/guarded while writes are pending. A newer
native edit queues behind the first and produces exactly two ordered patches,
ending with the newer saved text. A separate held-base-render probe checks that
the original mid-text selection is already available before native insertion;
the typed replacement, newer selection, focus and saved document remain correct
after release. Selection-only movement in a second held render also survives.
Real core name validation and native-invalid close preserve the error and open
sheet; a subsequent focused native Restore clears it without an update. The
first invalid-report attempt did not establish focus before Enter and timed out;
it is retained separately, not counted as a successful restore.

Ownership loss displays authoritative notes, suppresses local detail/actions and
allows close without saving quarantined text. A separately locked health-field
conflict retains its local draft and failed marker without a false resolved
announcement; a permitted notes edit still saves, and close does not overwrite
health or trap the owner. Server command authority remains separate from these
local permitted-field checks.

All 72 ordinary matrix cells pass again, including 240 partial and 240 full renders,
with no recorded errors, overflow, small buttons or unintended close updates.
Four additional GM recovery-layout cases cover both themes and 14/28px forced
text/spacing at 320px CSS body width (310px measured client width). An
867-character draft makes the recovery
panel taller than its scrollport in every case; there is no measured horizontal
overflow, new buttons measure at least 44px in each dimension, and removing the
panel returns focus to visible notes without a write. A vehicle equipment-search
draft retains its middle backward selection on partial and full renders. These
are controlled layout/keyboard observations, not browser-zoom or human task results.

The new recovery-row labels exclude textarea/select content. Computed button
text/background colors reverse the same two opaque colors between themes,
giving 13.14:1 text contrast. The two final screenshots show continuous focus
outlines; the measured four-pixel outline extent stays within the scrollport
with a half-pixel geometric tolerance. Task-generated core fault notifications
were dismissed for these inspection screenshots. This selected color/bounds
check does not certify all page text, disabled states or focus under every overlay.
The light-theme screenshots exposed heading/button contrast work outside the new
recovery area. The subsequent bounded increment is recorded below.

All three workflows and the matrix restore the initial encounter, viewed Scene
and pause state on both identified clients; original Actor records stay unchanged,
and no synthetic Actors, temporary styles or probe globals remain. Final raw task
artifacts: `save-error-live-350d406-results.json`,
`save-error-edges-350d406-results.json`, `save-error-layout-350d406-results.json`,
`sheet-matrix-350d406-results.json`, `matrix-verification-350d406.json`,
`matrix-cleanup-350d406.json`, `internal-350d406-install.json`, and the corresponding
`save-error-live.cjs`, `save-error-edges.cjs`, `save-error-layout.cjs` harnesses.
The failed comparison records include `sheet-matrix-02942db-results.json`,
`save-error-edges-a02d748-lost-newer-edit.json` and
`save-error-edges-13b55b6-validation-focus-pending.json`.

## Heading and button contrast

The scoped CSS increment makes headings/legends inherit their record's text
color and shares the recovery palette with ordinary, equipment-row and generated
buttons. Normal, hover, pressed and disabled colors are opaque; disabled controls
retain native eligibility and add a dashed border. Focus has a two-pixel outline
with two-pixel offset and four-pixel scroll clearance, without inherited glow.
Color transitions are disabled. Explicit local dark sheets take precedence over
a light ancestor theme. No command, ownership, persisted data or layout structure
changes are intended.

The `350d406` baseline records 24 role/theme/subtype cells in
`contrast-before-results.json`: pale light-theme headings contrast with the
record's dark body text, and ordinary buttons retain translucent core colors.
Original Actor/encounter/Scene/pause state was preserved.

The exact `3b68fa9` archive passes 48 controlled style cells: four ordinary record
subtypes × three audiences × two local themes × two ancestor theme classes.
The ancestor classes are changed in the test DOM and restored; this does not test
the Foundry preference-setting UI. Editable fixtures explicitly seed local
recovery/conflict presentation, with a fresh authoritative name in every cell.
Those seeded presentation states are not update-failure or concurrency evidence.

There are 720 computed button-color measurements across ordinary, equipment-row,
generated conflict/recovery, pressed and disabled states. Every measured text
pair is opaque and at least 7.70:1; the minimum border-to-button-background ratio
is 4.01:1. The latter is an inner-edge comparison, not certification against every
external adjacent surface. Computed ancestor opacity/filter checks and zero color
transition checks pass. Headings/legends match their parent text color in every
cell; this inheritance observation does not establish a whole-page contrast audit.
All 24 fire/destroyed warning instances retain their brighter banner color, with
8.62:1 against its opaque dark background, including both mixed-theme directions.
Independent source review caught the specificity regression before packaging;
the local-theme exclusion now has zero specificity.

One hundred native state groups cover 24 ordinary, twelve equipment-row,
32 recovery and 32 conflict samples. Eighty-eight enabled Space presses each
produce one click; twelve observer samples with both explicit and ancestor-fieldset
disabling reject native click/focus and keep their disabled appearance under hover. A further 32
explicitly seeded pending presentations contain 64 disabled recovery buttons;
their computed colors pass, and one native click per cell stays blocked under
hover. Eight additional GM vehicle/driver fixtures explicitly clear the button's
own disabled flag while disabling only its ancestor fieldset. In every local/
ancestor theme combination, native hover/click/focus still respects that inherited
disabled state, with the expected gray/dashed styling and text contrast. These
style gestures are intercepted before system command dispatch.
They prove native state/gesture behavior, not the resulting game rules or command
authority. Complete saved fixture records and chat counts stay unchanged during
these gestures. Measured focus outlines fit clipping ancestors with the existing
half-pixel geometric tolerance, and final dark/light screenshots were inspected.

The same archive passes the 72-cell regression matrix again: 240 partial and
240 full renders with no recorded errors or failed layout/lifecycle/observer/
close checks. The four actual cancelled-save/native retry/restore cases and four
long-error reflow/tall-panel-removal cases also pass again, including identified
player reconnect, local-only Restore, action-search selection and unchanged
original Actors/encounter/Scene/pause after cleanup. The contrast workflow also
restores both clients' exact body classes and removes all synthetic records and
probe globals. Source/controller behavior remains at 651 passing tests; this
CSS-only increment does not change handlers, schemas, eligibility or rule outcomes.

Final task artifacts: `contrast-live-3b68fa9-results.json`, `contrast-live.cjs`,
`contrast-final-driver-dark.png`, `contrast-final-driver-light.png`,
`save-error-live-3b68fa9-results.json`, `save-error-layout-3b68fa9-results.json`,
`sheet-matrix-3b68fa9-results.json`, `matrix-verification-3b68fa9.json`,
`matrix-cleanup-3b68fa9.json` and `internal-3b68fa9-install.json`.
The initial seeded fixture only generated four conflict samples; that narrower
record is retained as `contrast-live-3b68fa9-initial-seeded-conflicts.json` and is
separate from the completed final fixture's 32 conflict samples. No prior record
is promoted to broader coverage.

This is a heading/button increment. Other controls and states, complete pixel
contrast, forced-colors mode, core chrome, practice setup, browser zoom, human/AT
testing and overall accessibility remain separate gates. A selected text ratio
above seven does not establish WCAG AAA conformance.

## Noncanvas scene targets

### Target refresh regression checks (#36)

The sheet lifecycle test simulates token control, Actor ownership and User
changes. It checks that restricted names disappear from both the options and
the selected target announcement without changing the selection. During scene
teardown the disabled chooser ignores stale targets and moves keyboard focus
to its status only if the chooser had focus. The scene-target tests cover
inaccessible stale documents and multiple selections. These checks use Node
fixtures. Native Foundry focus and screen reader behaviour remain unverified
for this change.

### Existing workflow and live evidence

Vehicle and character sheets provide a labeled native scene-target selector.
It changes the user's ordinary Foundry target, shared across their open sheets;
selection itself sends no gameplay command, rolls no dice and changes no Actor/Item
data. Only visible current-scene vehicle/person tokens are offered. Public-hover
names are keyboard accessible; owner/control-only and secret-name settings retain
their restrictions. Withheld names use generic labels, with duplicates numbered
in map order. Hidden tokens appear only for GMs and are labeled accordingly.
Unknown or multiple current selections are displayed explicitly, without revealing
unavailable names. Observers may change this local selection while persistent
record fields remain disabled; command ownership checks remain authoritative.

Token-dependent sheet actions require one visible target before field submission
and revalidate the same UUID afterward. A target changed during saving is not
silently substituted. Ground fire, individual drops and all-dropped link groups
retain their separate targeting path and omit irrelevant token UUIDs. These are
client admission checks, not durable P2 plans or replacements for server permission,
range, source-profile or mechanical validation. The ordinary command API remains
unchanged.

All 698 automated tests, source, installed-core and external-prose checks pass.
Independent focused reviews covered 61 chooser/lifecycle/focus tests and the
installed Foundry 14.370 APIs. Actual archive `2bfa4d6` contains 91 runtime/notice
files, with system SHA-256
`28700aee371698754b6c7e520c8fa132f3b1bc3827366cbf7b1fe01daac20e76`
and matching corresponding-source SHA-256
`92d380ce14fe0ed64f2d0936b28da7c85bbf7db1d9e2120d21b34cc0957b885a`.

In the isolated 14.370 instance, four GM/owner car/character cases used native
Home/Arrow/Tab selection, two-sheet synchronization and partial/full render
retention. Each selection had zero command messages, dice and Actor/Item writes.
Two actual observer sheets retained enabled targeting while every named record
field was disabled. A nonempty draft, established by native input followed by a
partial render, stayed unchanged locally and unsaved during target selection.
Multiple and unavailable target updates kept focus in the chooser. A native fire
attempt with multiple targets stopped before submission, command messages or dice.

Live name-policy changes retained focus and withheld the name. A markup-like name
remained literal text without image nodes or script execution. An actual basic
vision source with five-foot range excluded the distant target; a stale selection
was refused without changing targets. Controlled latency probes held field submit
and the superclass render boundary separately: changing target during submit
produced no command/dice/writes, while an early-bound selection during the held
`HandlebarsApplication` render survived normal binding. These deliberately delayed
boundaries are fault fixtures, not observed network outages or ordinary play.

A non-GM owner selected the occupied burning vehicle and operated the portable
extinguisher entirely by keyboard. Its one ordinary d6 was five: the fire remained,
uses fell to nineteen and the firing action was saved. Player reconnect matched
the saved outcome and public report. Core local targets were then empty, and the
chooser correctly showed no target; this does not claim durable target selection.
The fixture used prepared seated actors and a controlled scene, not a full duel.

Four local theme/text cases used 320 CSS-pixel content (310 client pixels) with a
long unbroken name, fourteen/twenty-eight-pixel text and forced spacing. There was
no horizontal overflow; the focused select remained visible at forty-four pixels
high. Help paragraphs measured twenty-one/forty-two-pixel line height. The native
select reported platform `normal` line height, which is recorded rather than
treated as a numeric spacing result. Both help/status associations had unique
targets. These are content-width/text-style probes, not browser zoom or AT tests.

The existing 72-cell packaged sheet matrix also passed: six variants across four
subtypes, three audiences, two themes and two text sizes, with 240 partial and 240
full lifecycle renders. It found no failures or page errors. All original Actors,
encounter state, active/viewed scene and pause state matched after cleanup on both
clients, with probe documents/styles/globals removed. New target fixture messages
were removed after their reports were captured and reconnected.

Final task artifacts: `scene-targets-live-2bfa4d6-results.json`,
`scene-targets-live.cjs`, `scene-targets-edges.cjs`,
`scene-targets-2bfa4d6-dark-28.png`, `scene-targets-2bfa4d6-light-28.png`,
`sheet-matrix-2bfa4d6-results.json`, `matrix-verification-2bfa4d6.json`,
`matrix-cleanup-2bfa4d6.json` and `internal-2bfa4d6-install.json`.
The initial empty-draft/unframed-layout record is retained as
`scene-targets-live-2bfa4d6-initial-empty-draft-results.json`; it supplies no
nonempty-draft or focused-layout proof. A narrower strong basic run and an
extended visibility-restore wait failure remain separately recorded. The final
expanded run waits for actual options after asynchronous visibility restoration;
no runtime change was needed for that harness wait.

This adds a selected noncanvas target workflow. Complete ground-position/geometry
equivalence, legal-action explanations, all equipment/rule eligibility, dense-scene
performance, localization, browser zoom, forced colors, human/AT evidence and full
cockpit/P2 acceptance remain open. Name-safe UI projection does not establish
private delivery of underlying Foundry document data.

## Text movement previews

The movement controls now present the shared planner's result as text: counter
center X/Y in tabletop inches, heading, difficulty and total resulting phase
expenditure. Display rounding does not change the plan. The status distinguishes
checking, available, rejected, cleared and invalidated states, and says that a
preview commits no movement. Static help defines the coordinate origin, heading,
rounding, sheet ownership and commit-time rechecks. Only the dynamic result is a
polite atomic status. Preview/Commit have unique matching description IDs; their
description order remains help then status, even though the visible result now
precedes the help. No screen-reader announcement behavior is claimed.

The originating sheet/token owns the displayed result. Another sheet can replace
the shared map preview or explicitly clear it globally. Automatic input/close
cancellation is scoped to its origin. Generation guards discard late preparation;
scene, phase, record and controlled-token changes invalidate feedback and graphics.
Actor/rules/phase/Token permission admission is checked again after asynchronous
preparation. Observer and unsupported-record projections withhold cached details.
Order/contact rejections use name-free messages, rather than exposing the private
Actor/Token names embedded in the alpha planner's errors. This presentation change
does not establish private delivery of underlying Foundry data or change rules.

Code `3264493`, followed only by feedback order `eec107d`, has independent source
review. The latter exact commit was packaged and byte-checked as 92 runtime/notice
files, with matching corresponding source:

- System SHA-256: `b66ea9b2ffb51a203af767aa91f8d53fb407c824d465d6178bfef423778e3194`.
- Source SHA-256: `74b794546c2630dab6a386d44cd0aac10f1054d8e2379b9abe3b22255ffc72eb`.

Actual Foundry 14.370, Chromium 159.0.8154.6, at 1280 × 900 verified GM and owner
native Space activation and sixteen combined partial/full preview retentions with
focus. Previewing, clearing and two rejected cases recorded zero gameplay writes,
dice or chat requests. The text matched the shared result; the live outline was
recorded as present/absent, without independently measuring polygon coordinates.
Ready and held-preparation source-token changes removed the outline and ready
feedback. The final held case explicitly awaited the original native handler's
completion before checking for a late result. Closing an older origin preserved
the newer preview; Clear in the other sheet removed it. Observer controls and
cached-detail suppression passed.

Four focused light/dark, 14/28-pixel spaced-text checks at 320 CSS pixels
(310 client pixels) had no horizontal overflow, unique descriptions, visible
focus rings and buttons at least 44 pixels tall. Native Tab entered Preview from
Road before Space. Native PageDown reached the wrapped result and its final line;
both doubled-text themes' focus and result screenshots were inspected. Earlier
`3264493` failures resized an already focused control and called focus again;
they are retained as failed setup observations. Dynamic resizing while focus
remains is a separate unverified boundary.

An owner then committed one straight move through the ordinary button: one
completed request, no dice, Token `(150, 500, 0 degrees)` and one inch spent,
matching the preview's center `(1.75, 5.5)` at this scene scale. Player reconnect
retained the pose, expenditure and completed report; the local preview was absent.
Both-client cleanup restored original Actors, encounter, scene and pause state
and removed probe Actors/scenes. The broader final-archive matrix independently
recorded 72 unique cells, 240 partial and 240 full renders, zero errors/failures
and exact recorded cleanup on both clients.

External runtime artifacts: `movement-preview-live.cjs`,
`movement-preview-live-eec107d-results.json`, `internal-eec107d-install.json`,
`sheet-matrix-eec107d-results.json`, `matrix-verification-eec107d.json` and
`matrix-cleanup-eec107d.json`; focus/result screenshots use the
`movement-preview-eec107d-` prefix. Earlier native/basic and reading runs remain
separate; their immediate-invalidation observation alone does not prove the held
handler completed. Focused automated checks cover exact shared pose/feedback,
no mutation/dice, redaction, identity, supersession, post-await admission,
controlled-token invalidation, deduplicated projection and listener teardown.

This is one straight-move workflow and bounded UI behavior. All maneuver/geometry
parity, higher-order effects, dense-scene performance, localization, browser zoom,
forced colors, human/AT evidence, full cockpit and durable P2 acceptance remain
open. The rules profile and existing conformance limitations remain unchanged.

## Movement and hazard command explanations

The speed, movement and crash controls described here moved to the Tactical Bar
(#951). The bar shows the same reasons from the same rule modules; Resolve hazard
and Continue special maneuver stay on the vehicle sheet.

A #36 slice explains why a vehicle's movement or hazard command would be
refused. During an encounter, the record sheet shows a sentence beside the
control when a vehicle-, driver- or phase-level rule blocks it. The sentence
gives the service's own refusal and, where one exists, a generic statement of
the rule that applies. Remedies never predict a later phase, distance or speed
outcome; the reason is always the service's exact refusal. The control's `aria-describedby` points at it. Ready controls
get no extra text.

- Change speed: destroyed vehicle, pending special maneuver, missing wheels,
  movement already started this phase, an absent or unavailable driver, and a
  speed change already made this turn. When only acceleration is blocked (no
  running, fueled, operational power unit) a separate sentence says so and
  notes that braking or holding speed is still allowed.
- Commit movement: destroyed vehicle, pending special maneuver, a crash due
  this phase, and no movement left this phase.
- Maneuver choice (shown only when straight movement is still possible):
  missing wheels, a pending crash, no able driver at the controls, a driver
  busy at a door or seat, a maneuver already made this phase, and less than a
  whole inch left. A 5 mph vehicle that can still pivot is not reported.
- Resolve hazard and Small tree: a destroyed vehicle only. The typed difficulty
  is checked when sent.

`module/rules/movement-readiness.mjs` runs the same checks and leaf rules as the
speed command, the move planner and the hazard command, in the same order:
`changeSpeed` for holding the current speed, `consumeMovement` for a
quarter-inch straight move and a one-inch or pivot maneuver, and the same tire,
power-unit and driver predicates. Nothing is gated client-side and the service
is unchanged; it checks everything again when a command is sent. Movement order
against other participants, typed values, the scene counter and contacts are
not predicted. Unreadable records produce no sentence and are left to the
service.

The assigned driver is a separate Actor. An open vehicle sheet listens for
`updateActor` on that driver and re-renders only when the update changes an
explanation, so recovery or incapacitation is reflected without a vehicle
update. The hook is removed when the sheet closes.
Encounter changes, such as another participant starting movement or the next
phase, re-render open sheets through the existing encounter setting refresh.

`tests/movement-readiness.test.mjs` runs the real speed, move and hazard
commands through the gameplay fixture for each explained state and asserts the
refusal message equals the explanation's reason. It also checks remedies, the
pivot and movement-order boundaries, that records are not mutated, stable
sheet-unique description ids, template wiring and escaping. No live Foundry
render, screen-reader announcement or human/AT check was done. Personal combat,
pedestrian movement, linked groups and other commands do not yet explain
refusals in advance.

## Pending-movement command explanations

A second movement slice of #36 covers the commands that finish movement already
under way. During an encounter, when one would be refused, the record sheet
shows the service's exact refusal beside the control, linked through
`aria-describedby`. A remedy follows only as a statement of the rule that
produced the refusal; none predicts a later phase, distance or speed.

- Continue special maneuver (shown while a bootlegger or sideways stop is
  pending): destroyed vehicle, a pending crash (resolving a crash ends the
  maneuver), a continuation already made or begun this phase, and no movement
  left this phase.
- Resolve next crash movement (shown while a crash is pending): destroyed
  vehicle, a crash recorded this phase or already moved this phase, a skid
  already made this phase, and no movement left this phase. A legacy vault
  takes the same checks before its early dispatch.
- Waive remaining movement (GM only): destroyed vehicle. The service otherwise
  accepts it, so a ready vehicle gets no sentence.

`module/rules/maneuver-readiness.mjs` runs the checks of `continueSpecial`,
`resolveCrash` and the `skipMovement` branch in the same order, using the
same phase record, phase stamp and movement chart. The sheet data sits under
its own `maneuverCommandHelp` key. There are no document writes and no
client-side gating, and the services are unchanged. The scene counter, contacts
with other counters and movement order against other participants are not
predicted; the service reports them when the command is sent. Unreadable
records produce no sentence.

`tests/maneuver-readiness.test.mjs` sends the real `continueSpecial`,
`crash` and `skipMovement` commands for each explained state, including a
bootlegger walked phase by phase and a non-GM waive, and asserts the refusal
equals the explanation's reason. It also checks that remedies make no
prediction, that records are not mutated, the sheet-unique description ids,
template wiring and escaping. No live Foundry render, screen-reader
announcement or human/AT check was done.

## Practice setup request state

The practice-duel dialog (#36) sends one GM command that creates two drivers,
two vehicles and an arena. Before this slice the button stayed live while that
request was in flight, so a second activation could post a second command and
duplicate the records. A failed send only produced a transient notification and
left focus wherever the browser put it.

The dialog now keeps its request state on the application instance rather than in
the DOM. While a request is pending, the button is disabled, the wrapper around the
intro and button carries `aria-busy` and a polite atomic status says the request
is being sent; a second activation returns without sending. The status and alert
sit outside the busy wrapper, since live regions inside a busy subtree may not be
announced. A module-level flag also stops a second dialog instance from sending
while another request is in flight; that dialog shows a status and stays usable. A failed send re-enables the button, puts the
error text, or fixed fallback text, in a persistent `role="alert"` paragraph that the
button names through `aria-describedby`, and returns focus to the button unless the
user moved focus outside the dialog in the meantime. A successful send closes the
dialog as before. If closing fails after the send, the button stays disabled with a
status that the request went out, because a retry would post a duplicate. Closing
a settled dialog clears its state, so a later deliberate practice duel stays
possible; a request still in flight keeps its guard. A failure that arrives after
the dialog closed, or after a newer instance replaced its element, goes to a
Foundry error notification, as before this slice; a replaced dialog is not closed
on success. A second dialog's "already being sent" status stays until its next
activation or rerender. A rerender restores the same
state from the application. The section reuses the record-body button palette,
disabled styling and dual focus ring instead of an inline style, and empty live
regions stay rendered so later text can be announced.

`tests/practice-setup.test.mjs` covers the double-activation guard, failure text
and fallback, focus return and focus retention, close failure after send, rerender,
close/reset with and without a pending request, a late failure after close and its
notification, a replaced dialog, the registered create action, the cross-dialog guard, the template's accessible names and live
region placement, and the class lifecycle wiring. An alert repeating identical
text after an immediate retry failure may not be re-announced. These are Node tests
with DOM-shaped fixtures. No live Foundry run, real-browser render, contrast
measurement of the new error border, screen-reader announcement or human/AT check
was done; those remain open gates for this dialog.

## Forced-colors and zoom styling

This CSS-only slice (#36) covers forced colors, browser-zoom reflow and the error
border that #109 added to the practice dialog. No handler, template, schema or
rule outcome changed.

Forced colors. In Windows High Contrast and other forced-colors modes the browser
replaces author colors and drops `box-shadow`. Before this slice, only the custom
checkboxes had forced-colors rules. The dual-band focus ring lost its inner band,
and disabled buttons, error text and the banner relied on hue. A single
`@media (forced-colors: active)` block now sits at the end of the stylesheet, so
it wins on source order. It uses system colors only. Buttons get a `ButtonText`
border. Disabled buttons, inputs and selects use `GrayText` and keep their dashed
border. Every focus target gets a 3px `Highlight` outline with no shadow,
including the campaign-review heading. Fields with `aria-invalid="true"` get a
3px double border. Non-empty practice/review alerts, block-level `.ba-danger`
and `.ba-error` messages and save errors keep a 3px `CanvasText` inline-start edge. The banner
keeps a frame. No element opts out with `forced-color-adjust`.

Error border. The #109 alert border used `currentColor`. In the dark theme that
was `#e26755` text on whatever surface Foundry drew, which could not be measured.
Practice and campaign-review field alerts now sit on an opaque per-theme surface
from new `--ba-error-*` tokens: `#ffb4a8` on `#202936` (8.62:1) dark and
`#a02a21` on `#faf2de` (6.61:1) light. Text and edge share that color.

Zoom and reflow. Record sheets, the practice dialog and campaign review are
clamped to `calc(100vw - 1rem)`, which campaign review alone had before. Their
default widths are 720, 440 and 680px. Minimized windows are excluded so their
title bars keep core sizing. Read-only label/value pairs stack in record
bodies narrower than 20rem. Action-button flex bases use rem instead of 150px, so
they follow text size.

`tests/stylesheet-accessibility.test.mjs` parses the stylesheet without a browser
and checks the following:

- Both theme palettes define the same opaque tokens.
- Button text is at least 7:1 on normal, hover and pressed backgrounds. Disabled
  text and error text are at least 4.5:1, and button, disabled and error edges at
  least 3:1.
- The banner, kicker, banner warning and dual focus bands keep their ratios.
- The forced-colors block is unique and last, and uses only system color keywords.
- Forced colors cover borders, every focus selector, disabled controls,
  invalid fields and error edges.
- Every box-shadow focus band has a forced-colors outline.
- No width, flex basis or grid track is fixed above 24px, and heights stay
  flexible.
- The narrow-container stacking rules exist.

Against the previous stylesheet, 9 of these 11 tests fail.

These are source-level checks. The ratios compare token pairs, not rendered
pixels against Foundry's surrounding chrome. No real forced-colors or High
Contrast theme, browser zoom, 320px reflow, live Foundry render, screen reader or
human/AT check was done in this slice. A later slice renders the sheet in a headless
browser with emulated forced colors, zoom and 320px reflow: see
[rendered record-sheet verification](rendered-sheet-verification.md). That clamp limited width only; the next section adds
a height cap. The other checks remain open gates.

## Link command explanations

A #36 slice explains why a configured link's encounter command would be
refused. During an encounter that includes the vehicle, the record sheet shows
a sentence before the Fire link button, and before the Raise all and Lower all
linked mechanisms buttons, when a vehicle-, link- or member-level rule blocks
the command. The sentence gives the service's own refusal, names the affected
linked weapon when one member is the cause and, where one exists, says what
would make the command legal. Each button's `aria-describedby` points at it;
the deployment buttons keep their existing link description as well. Ready
buttons get no extra text.

- Fire link: destroyed vehicle, a disabled link, a disabled nested link, then
  the volley's first pass over every member (power unit, turret mount, one
  shot: destroyed, empty or already fired this turn), the combined beam power,
  and then each member's own checks. Aimed and dropped members reuse
  `vehicleWeaponFireBlocker` from `weapon-readiness.mjs`; members of another
  direct-fire type repeat the fixed-line shot's checks, including the
  rotating-mount refusal.
- Raise/Lower all linked mechanisms: destroyed vehicle and a linked mechanism
  on a detached sidecar.

`module/rules/link-readiness.mjs` runs the volley and linked-deployment
services' checks in the same order with the same leaf rules (`linkedWeapons`,
`planLinkedDeployment`, `spendShot`, `requireWeaponMount`,
`installedWorking`). Nothing is gated client-side and the services are
unchanged; they check everything again when a command is sent.

Design-time problems are not repeated: the link report from #121 already shows
invalid, mixed and unaimable links, and the deployment link view already shows
why the deployment plan refuses raising or lowering. Fire link is explained for
the link's saved aimed choice, which is the aimed-type list's default; picking
another type is checked when sent. The selected Firer (absent, unable to act,
on foot, a passenger or already acted this turn), the source counter, the
target, the trike common front arc, range, line of fire and unfinished
movement are not predicted. Unreadable records produce no sentence. The legacy
Fire linked group button on weapon rows is covered in the next section.

`tests/link-readiness.test.mjs` runs the real `attack` and
`deployEquipmentLink` commands through the gameplay fixture for each explained
state. It asserts that the refusal equals the explanation's reason, that the
crew action is not spent and, for member refusals, which member is named. It
also checks check order, remedies, stable sheet-unique description ids,
template wiring and escaping, and that the services still raise each
explained refusal. No live Foundry render, screen-reader announcement or
human/AT check was done.

## GM encounter-control explanations

These buttons are in the Tactical Bar now. The vehicle sheet's copies went in
#951 and the character sheet's, with `gm-encounter-availability.mjs`, in #964.
The rest of this section records the check of those sheet controls; the rules
module and the service comparison are still in use.

For the GM, the character and vehicle sheets explained a refused **Start scene
encounter**, **Resolve damage & next phase** or **End encounter** before the
command is sent. The sentence below the buttons gives the service's own
refusal, and the button's `aria-describedby` points at it. Ready controls get
no extra text and the buttons stay enabled.

- Start: an encounter already running (remedy: End encounter), and no vehicle
  or pedestrian that would join. That remedy states exactly which records join:
  on the viewed scene, vehicle tokens that are not destroyed and characters
  whose token represents a pedestrian; with no viewed scene, every vehicle
  that is not destroyed.
- Resolve damage & next phase: no active encounter, a pending area-sweep
  casualty selection (generic remedy), and the first participant that is not
  destroyed and still owes movement this phase. That refusal already names the
  service's remedy (decline the remaining steps, or the GM waives it), so no
  remedy is added. Movement owed uses the same `movementSchedule`,
  `pedestrianAllowance` and `pedestrianSpent` rules as the phase advance.
- End encounter: a pending area-sweep casualty selection (generic remedy),
  pending phase damage (remedy: the phase advance applies every queued hit),
  and active grenade flights or timers (remedy: they resolve as phases advance;
  how many phases is not predicted).

`module/rules/encounter-readiness.mjs` runs the checks `startEncounter`,
`advancePhase` and the end-encounter branch make before any roll or write, in
the same order. `module/sheets/gm-encounter-availability.mjs` mirrored the
dispatcher's record admission (the saved encounter profile, each participant's
rules records and, for the phase advance, the supported-record and grenade
flight checks); any refusal there produces no sentence and is left to the
service, as are stale phase keys and unreadable records. Other participants
can change without rendering the sheet, so the panel re-checks every
sentence when one of its controls gains focus or the pointer. The sentences
sit below the buttons, so showing or hiding one never moves a button. Nothing is gated client-side and the services are
unchanged. **Set encounter lighting** is not explained: its only refusals are
a stale phase and a non-boolean choice, which the checkbox cannot send.

`tests/encounter-readiness.test.mjs` sends the real `start`, `next` and `end`
commands through the gameplay fixture for each explained state. It asserts
that the refusal message equals the explanation's reason and that the refused
command changes neither the encounter nor any actor. It also checks the check
order, destroyed participants, that the phase advance clears pending damage and a waiver clears owed movement, and that
malformed participant, crew, timed-character and grenade-flight records are
refused by the service for some other reason than the explained one. No live Foundry
render, screen-reader announcement or human/AT check was done.

## Fire linked group explanations

A later #36 slice gives a weapon row's older Fire linked group button (shown
when the weapon has a Linked fire group name) the same kind of sentence, linked
by `aria-describedby` and shown only during an encounter that includes the
vehicle. The volley service gathers every weapon with the same group name into
a temporary ordinary link aimed at the row weapon's type, then runs the Fire
link checks. `legacyLinkFireBlocker` in `link-readiness.mjs` builds the same
group, aims the row weapon and reuses the Fire link volley checks; the sheet
helper reuses `link-availability.mjs`'s sentence.

Unlike a configured link, nothing else reports a linked fire group's
configuration, so its refusals are explained here with their exact service
text and a generic remedy: a group of only one weapon, a packed member (named),
a dropped row weapon in a group with direct-fire weapons, and aimed weapons at
different locations. A cycle and sidecar mix gives the reason only.

The same limits as Fire link apply: the selected Firer, the source counter, the
target, the trike common front arc, range, line of fire and unfinished
movement are not predicted, and unreadable records produce no sentence.
`tests/legacy-link-readiness.test.mjs` runs the real `attack` command without
`single` for each explained state and asserts that the refusal equals the
explanation's reason, that the crew action is not spent and which member is
named. It also checks sheet-unique ids, template wiring and escaping, and that
the service still gathers the group the same way. No live Foundry render,
screen-reader announcement or human/AT check was done.

## Weapon command explanations and window height

A follow-up #36 slice explains why a vehicle weapon command would be refused.
During an encounter, each weapon's Fire weapon and Start auto buttons get a
visible sentence when a vehicle- or weapon-level rule blocks them. The sentence
gives the reason and, where one exists, what would make the command legal. The
button's `aria-describedby` points at it. Ready commands get no extra text.

`module/rules/weapon-readiness.mjs` runs the same leaf rules as the fire command,
in the same order: `spendShot`, `rocketPodSize`, `ammunitionSupply`,
`requireWeaponMount` and `installedWorking`. It also repeats the fire command's
own checks for location, grouping, grenade launchers, detached sidecars,
automatic weapons, maneuver and crash aim limits. The automatic-fire toggle
explains the rotating-mount refusal. The fire service and the explanations
share one turn key. The service is unchanged otherwise.

The buttons stay enabled, and nothing is gated client-side. The service checks
everything again when a command is sent, including checks that depend on the
gunner, target, arc, range, line of fire and other vehicles' movement. The sheet
does not predict those. Encounter changes and record updates already re-render
open sheets, so the sentences follow the current turn.

Window height. The viewport clamp now also sets `max-height: calc(100dvh - 1rem)`
for record sheets, the practice dialog and campaign review. Their window
content gets `min-height: 0` and vertical scrolling, so a capped window scrolls
rather than clipping. Minimized windows are still excluded.

`tests/weapon-readiness.test.mjs` covers each explained refusal, the
reason/remedy text and the turn boundary. It also checks that records are not
mutated and that description ids are stable and unique per sheet. Source-level
checks cover the template wiring, escaping and the service still raising each
explained refusal. `tests/stylesheet-accessibility.test.mjs` checks the height
cap. No live Foundry render, real browser zoom, screen-reader announcement or
human/AT check was done. Other sheet commands, such as movement, hazards,
personal combat and linked groups, do not yet explain refusals in advance.

## Personal combat command explanations

A follow-up #36 slice covers the character sheet. During an encounter, Fire
personal weapon and Start reload show a sentence beside the button when a
character- or weapon-level rule blocks them. Roll skill check does the same
whenever the character service would refuse it, in or out of an encounter. The
sentence is the service's own refusal followed, where one exists, by what would
make the command legal. The button's `aria-describedby` points at it. Ready
commands get no extra text.

- Fire personal weapon: a character who cannot act, a pending equipment
  action, boarding, standing or resting, an overloaded or invalid loadout, an
  on-foot character outside the encounter, sprinting or crawling, an unrecorded
  or destroyed occupied vehicle, tripod weapons, blades, backpack storage,
  grouped records, an invalid damage formula, missing magnetic or beam power,
  a destroyed or empty weapon, and a weapon or character that already fired
  this turn.
- Start reload: an unavailable character, a pending action, standing or rest,
  a firing action already used this turn, an unrecorded vehicle seat, backpack
  storage, a destroyed weapon and an anti-armor tube that is already loaded.
- Roll skill check: a pending equipment or boarding action, resting or standing
  during an encounter, and unconsciousness.

`module/rules/personal-readiness.mjs` runs the personal fire, reload and
skill-check services' checks in the same order, using the same leaf rules
(`controlsAvailable`, `conscious`, `personalLoad`, `representedOnFoot`,
`resting` and `spendShot`). The fire and reload services now use its turn key
and occupied-vehicle lookups, so both sides find the same seats. The services
are unchanged otherwise.

The buttons stay enabled, and nothing is gated client-side. Choices made in
other inputs are checked when the command is sent: the target, range, arc and
line of fire, the chosen power pack, spare and helper, the skill (vehicle and
weapon skills need usable controls) and other vehicles' movement. Power is
explained only when no carried pack could supply a shot. A missing spare is
still reported by the sheet's existing spare check after Start reload is
pressed.

`tests/personal-readiness.test.mjs` sets up each explained state in the
gameplay fixture, runs the real command and asserts that the explanation's
reason equals the service's refusal. It also covers ready states that succeed,
remedy text, the seat lookups, stable unique description ids, no record
mutation and the template wiring. No live Foundry render, screen-reader
announcement or human/AT check was done.

## Grenade command explanations

A #36 slice explains why a character's grenade controls would be refused
during an encounter: **Set grenade timer** and **Throw / place grenade** on
each grenade, and **Fire grenade launcher** on a hand-held launcher. A
sentence in the item's row gives the service's own refusal, and the
control's `aria-describedby` points at it. Ready controls get no text. Only
controls the row shows are explained: a grenade's when it is ready (retrieved,
undamaged and unspent), the launcher's Fire when it is usable and loaded. An
expended, stored, destroyed or (for a launcher) stacked item hides its controls and the row already
says Unavailable.

- Every grenade control: the shared weapon-use refusal (carrying an
  obstacle) the dispatcher raises first.
- On foot, the personal-equipment encounter checks the services share
  (pending action, sprinting, crawling, standing up or resting, the turn's
  firing action spent, not in the encounter), weapon controls unavailable
  (for example, stunned), and a grenade that is stacked or of an unsupported
  payload.
- Seated, throwing: weapon controls unavailable, a pending action, the
  firing action spent, no single recorded occupied vehicle or a destroyed
  one, and a maneuver or crash that stops aimed fire. Setting a timer: the
  same checks with resting. Drivers are no longer refused (Sacha,
  2026-12-23, issue #17).
- Launcher: a seated character, the encounter checks, an overloaded
  carried load, and a launcher already fired this turn. A stacked launcher
  shows no Fire button, so it is not explained.
  A launcher record or carried load that can't be read is left to the
  service, which reports it when the command is sent.
- Throw grenade out (issue #17): a seated character's sheet lists each live
  grenade lying inside the vehicle they occupy, with a **Throw grenade out**
  button aimed by the grenade target fields. Its sentence is the weapon-use
  refusal, then the seated throwing checks above. A character not seated in
  that vehicle sees no row.
- Pick up and throw (issue #17): an on-foot participant's sheet lists each
  live timed grenade on the ground within their reach, with a **Pick up and
  throw** button aimed by the grenade target fields. Its sentence is the
  weapon-use refusal, then the on-foot equipment checks and weapon controls
  above. Grenades out of reach get no row.

`module/rules/grenade-readiness.mjs` holds these checks in the services'
order. The throw, timer and launcher services and `personalEquipmentContext`
now raise their refusals through it, with unchanged wording, so the
explanations can't drift. A carrier's crash and maneuver limits are read
from its saved turn state, which the service's per-phase copy carries
unchanged. Not explained: the phase key, unfinished movement,
the token and its scene, the target square, range, arc and placement, and the
chosen delay. The services stay authoritative.

Collision tools already explain refusals in advance:
- **Resolve collision with target** has a live plan-or-refusal preview from
  the command's own planner, described by `aria-describedby`.
- **Fixed obstacle collision** and **Ditch fall** disable their buttons with
  a status sentence when there is nothing to choose. Once one is chosen, a
  live preview gives the command's refusal for that choice (see
  [Fixed-obstacle and ditch previews](#fixed-obstacle-and-ditch-previews)).

`tests/grenade-readiness.test.mjs` sends the real grenade commands through the
gameplay fixture for each explained state and asserts that the refusal equals
the explanation. It also builds the sheet's own equipment rows to check that hidden controls
get no text, and covers a crash saved in an earlier phase, the ready states, silence outside an
encounter and on other items, and the template wiring and escaping. No live
Foundry render, screen-reader announcement or human/AT check was done.

## Melee and first-aid command explanations

A #36 slice covers the character sheet's Adjacent melee and first-aid
controls. During an encounter, Strike adjacent target shows a sentence beside
the button when a character-level rule blocks it. Attempt first aid, which only
the GM sees, re-checks the selected First-aid helper and the Helper has reached
casualty box whenever either changes or the button gains focus, in or out of an
encounter. Each sentence is the service's own refusal followed, where one
exists, by what would make the command legal, and the button's
`aria-describedby` points at it. Ready commands get no extra text.

- Strike adjacent target: a non-owner, a character outside the encounter, a
  character who cannot act or is boarding, finishing an equipment action,
  standing or resting, sprinting or crawling, a firing action already used this
  turn, no melee attacks left this turn, and more than half the turn's movement
  already spent. The strike-count remedy names the number of attacks the
  character's Martial Arts level allows, using the same `martialArts` rule.
- Attempt first aid: no helper chosen, the casualty chosen as helper, an
  unconscious helper, a helper boarding, finishing an equipment action, or
  resting or standing in the encounter, contact not confirmed, and every
  casualty refusal from `firstAidEligibility`: not unconscious or fatally
  injured, dead, already responsive, already stabilized, rescue already
  attempted, no current rescue clock and an expired twenty-turn deadline. Only
  the missing-clock case gets a remedy, pointing at the Historical injury
  ruling; the others already say what is wrong.

`module/rules/melee-aid-readiness.mjs` runs the melee and first-aid services'
checks in the same order, using the same leaf rules (`controlsAvailable`,
`conscious`, `resting`, `martialArts`, `normalRunningSpeed` and
`firstAidEligibility`). `module/sheets/melee-aid-availability.mjs` adds the
dispatcher's admission step: the selected helper's unsupported-record refusal
is explained with the same message, while an unsupported casualty or striker
and malformed records produce no sentence and are left to the service. Nothing
is gated client-side and the services are unchanged.

Choices that only the sent command carries are not predicted: the melee target,
its adjacency, walls and cover, the chosen melee method and held item, the GM's
heavy-object confirmation and other participants' unfinished movement. The
sheet still requires a selected target before sending a strike. A helper
changed elsewhere is re-read only when a first-aid control changes or the
button gains focus. The 2d6 first-aid roll is not predicted.

`tests/melee-aid-readiness.test.mjs` sets up each explained state in the
gameplay fixture, runs the real `meleeAttack` and `firstAid` commands and
asserts that the explanation's reason equals the service's refusal and that
the refused command writes nothing. It also covers ready states that succeed,
the Martial Arts strike counts, remedies, the sheet adapters, the dispatcher's
helper admission and the template and `aria-describedby` wiring. No live
Foundry render, screen-reader announcement or human/AT check was done.

## Crew mechanism command explanations

A #36 slice explains why a crew-operated mechanism command would be refused.
Raising or concealing a concealed turret, and raising or retracting a
retractable wheelguard pair, each use a crew member's firing action. During an
encounter that includes the vehicle, the record sheet shows a sentence before
these buttons when a vehicle- or mechanism-level rule blocks one. The sentence
gives the service's own refusal and, where one exists, what would make the
command legal. The button's `aria-describedby` points at it. Ready buttons get
no extra text.

- Raise turret / Conceal turret: destroyed vehicle, a disabled turret, a
  turret already moving, and the turret already in the chosen position.
- Raise wheelguards / Retract wheelguards: destroyed vehicle, a pair that no
  longer forms a valid axle pair (`wheelguardPair`), disabled actuators, a
  destroyed wheelguard, a pair already moving, and both guards already in the
  chosen position.

`module/rules/crew-readiness.mjs` runs the same checks as the turret and
wheelguard services, in the same order, and calls the same `wheelguardPair`
rule. Nothing is gated client-side and the services are unchanged; they check
everything again when a command is sent. The crew member chosen in the Firer
list is not predicted: being absent, unable to act, on foot, in another
vehicle, busy, a passenger or having already acted this turn is still reported
only after sending, and those refusals come before the mechanism's own.
Unreadable records produce no sentence and are left to the service. A
mechanism that is already moving hides its buttons, so that refusal is covered
for parity but not shown. Crew
assignment, seat and aiming-aid controls are offered only between encounters,
so they have no encounter explanation.

`tests/crew-readiness.test.mjs` runs the real `deployTurret` and
`deployGuardPair` commands through the gameplay fixture for each explained
state. It asserts that the refusal message equals the explanation's reason and
that the crew action is not spent. It also checks remedies, check order, stable
sheet-unique description ids, template wiring and escaping, and that the
services still raise each explained refusal. No live Foundry render,
screen-reader announcement or human/AT check was done.

## Campaign service explanations

A #36 slice explains why the GM's Campaign service form would refuse its
current selection. Between encounters the vehicle record sheet re-checks the
selected mechanic, target, operation, tools, destination tire and transfer
destination whenever one of them changes or Attempt service gains focus. When
a check would refuse, a sentence appears above the service controls giving
the service's own refusal and the Attempt service button's `aria-describedby` points at it. A
legal selection shows no sentence and no description.

A remedy is added only where the service's rules compute it exactly:

- a funds shortfall (repair parts, reloads, launcher replacement, new tires)
  names the exact dollars to add to this vehicle's service funds;
- a job beyond the mechanic's level names the lowest Mechanic level the repair
  table allows for that job's difficulty;
- portable-shop tools without a working case suggest other tools or a working
  case.

Other refusals, such as an undamaged or destroyed component, armor jury-rigs, a
full magazine, tire state, stale or destroyed stored parts and a missing
transfer destination, already say what is wrong and get no added remedy.

`module/rules/service-readiness.mjs` runs the checks `performService`,
`inventoryService` and `transferInventory` make before any roll or write, in
the same order and with the same leaf rules (`serviceDifficulty`,
`restoreDurability`, `repairPartsCost`, `maintenanceRequirements`,
`portableShopCases`, `installationProcedure` and the design check). Nothing is
gated client-side and the services are unchanged. The command dispatcher
admits the selected mechanic and transfer destination for every operation,
because the sheet always sends both, and then requires an owned vehicle; those
refusals are explained with the same messages. An unsupported vehicle, crew
member or sidecar passenger is admitted in a different order, so it produces no
sentence and is left to the service, as are unreadable records. The portable-shop part search and the 2d6 attempt are not predicted.
A mechanic changed elsewhere is re-read only when a service control changes or
the button gains focus. Campaign purchases are not covered.

`tests/service-readiness.test.mjs` sends the real `service` command through the
gameplay fixture for each explained state. It asserts that the refusal message
equals the explanation's reason and that the refused attempt changes no service
time, funds or log. It checks the exact shortfall and Mechanic-level remedies,
that meeting them clears the explanation, the sheet adapter's text, its
explained admission and ownership refusals, its silence on unsupported vehicle
records, and the template and `aria-describedby` wiring. No
live Foundry render, screen-reader announcement or human/AT check was done.

## Utility command explanations

A #36 slice explains three encounter-time utility commands before they are
sent. During an encounter, the record sheet shows a sentence before the
button when the service would refuse it. The sentence gives the service's own
refusal and, where its rules compute one, a necessary condition. Remedies
never promise legality, because a later check may still refuse.
The button's `aria-describedby` points at it. Ready buttons get no extra text.

- Select feed (vehicle weapon rows, for viewers who may inspect the weapons):
  the sentence describes choosing any magazine other than the current one,
  because every other feed meets the same checks and reselecting the current
  feed is always accepted; a destroyed vehicle or weapon refuses every feed,
  and the sentence then says so. It covers a destroyed vehicle or weapon, a missing
  current feed, a weapon on automatic (#127) and a nonempty feed without a
  magazine selector. Remedies come from `ammunitionSupply` (an automatic
  weapon moves on to the next loaded feed when its magazine empties) and
  `selectMagazine` (an empty current feed may be changed; selectors are
  installed between encounters). Program next feed is offered only between
  encounters, so it has no encounter explanation.
- Use extinguisher on target (character sheet): a character who is
  incapacitated or busy, the turn's firing action already used, an
  unavailable or grouped extinguisher record, and an empty extinguisher, with
  the $20 refill between encounters as its remedy.
- Start / Switch off targeted vehicle (character sheet): the sentence names
  the one encounter vehicle this seated character occupies, when the viewer
  owns it, and describes targeting that vehicle. It covers an unconscious,
  stunned or busy character, a moving or destroyed vehicle, a seat other than
  the driver's, a vehicle already running or starting, and a missing working
  power unit or fuel. An open character sheet re-renders when an update to
  that vehicle, one that seats the character, or one of their items changes
  the ignition explanation, and removes those hooks on close
  (`tests/utility-help-refresh.test.mjs`).

`module/rules/utility-readiness.mjs` runs the same checks as
`configureMagazines`/`selectMagazine`, `usePortableExtinguisher` and the
ignition branch of `boardingAction`, in the same order, and calls the same
leaf rules. Nothing is gated client-side and the services are unchanged; they
check everything again when a command is sent. The targeted token, the fire
source, reach, walls and unfinished movement are not predicted. A character
on foot, or holding seats in several encounter vehicles without a recorded
seat, gets no ignition sentence, because the service checks the target and
door position first. Ownership of the character is not predicted. Unreadable records
produce no sentence and are left to the service.

`tests/utility-readiness.test.mjs` sends the real `magazine`,
`usePortableExtinguisher`, `startVehicle` and `stopVehicle` commands
through the gameplay fixture for each explained state. It asserts that the
refusal message equals the explanation's reason and that the refused command
writes none of the checked state. It also checks remedies, check order,
legal states, stable sheet-unique description ids, template wiring and
escaping. No live Foundry render, screen-reader announcement or human/AT
check was done.

## Campaign purchase explanations

A #36 slice explains why the GM's campaign **Buy weapon & attempt
installation** and **Buy accessory & attempt installation** buttons would
refuse the current selection. The vehicle record sheet re-checks the selected
preset, weapon mount, wheelguard position, mechanic and tools whenever one of
them or the equipment search changes, or a Buy button gains focus. When the
purchase would be refused, a sentence above the purchase controls gives the
service's own refusal and that button's `aria-describedby` points at it. Only
the button matching the selected preset is explained, because the sheet already
disables the other one. A legal selection shows no sentence and no description.

A remedy is added only where the purchase rules compute it exactly:

- a funds shortfall names the exact dollars to add to this vehicle's service
  funds (purchase price, ammunition and retrofit surcharge together);
- an installation beyond the mechanic's level names the lowest Mechanic level
  the repair table allows for that installation's difficulty;
- portable-shop tools without a working case suggest other tools or a working
  case;
- during an encounter the generic remedy says purchases resume once it ends.

Other refusals, such as an incomplete or changed original design, an
unsupported preset or mount, an accessory without a verified installation
roll, a roll frame, a decoy face, an occupied or unknown wheel position and
design limits such as turret capacity, already say what is wrong and get no
added remedy.

`module/rules/purchase-readiness.mjs` runs the checks `purchaseWeapon` and
`purchaseAccessory` make before they debit funds or write anything, in the same
order and with the same leaf rules (`originalConstruction`,
`mechanicToolChoice`, the portable-shop case check, `weaponPlan`,
`weaponPurchaseQuote`, the design check, `installationProcedure` and
`maintenanceRequirements`). Accessory parts and quotes come from the service's
own `accessoryPurchasePart` and `accessoryPurchaseQuote`. The funds, Mechanic
level and portable-shop helpers are shared with the Campaign service
explanation. Nothing is gated client-side and the services are unchanged. The
dispatcher admits the selected mechanic and then requires an owned vehicle;
those refusals are explained with the same messages. An unsupported vehicle,
crew member, sidecar passenger or encounter participant produces no sentence
and is left to the service, as are unreadable records. The installation attempt
that follows a successful purchase, and its 2d6 roll, are not predicted. A
mechanic changed elsewhere is re-read only when a purchase control changes or a
Buy button gains focus. Paid armor purchases (#112) are not covered.

`tests/purchase-readiness.test.mjs` sends the real `purchaseWeapon` and
`purchaseAccessory` commands through the gameplay fixture for each explained
state. It asserts that the refusal message equals the explanation's reason and
that the refused purchase changes no service funds, time, log, stock, items or
original-equipment plans. It checks the exact shortfall and Mechanic-level
remedies, that meeting them clears the explanation, the sheet adapter's text
and preset matching, its explained admission and ownership refusals, its
silence on unsupported records, and the template and `aria-describedby`
wiring. No live Foundry render, screen-reader announcement or human/AT check
was done.

## On-foot pedestrian command explanations

A #36 slice explains why a character's on-foot controls would be refused
during an encounter: **Set pace**, the eight **Step** buttons, **Finish
movement here**, **Drop prone** and **Stand up**. A sentence beside the
controls gives the pedestrian service's own refusal, and each control's
`aria-describedby` points at it. Ready controls get no extra text. A standing
character's Stand up is explained as already standing.

- Every control: not in the running encounter, unable to act, a pending door
  or boarding action, and a pending personal equipment action.
- Drop prone: resting.
- Stand up: irritant exposure, already standing, resting, and already getting
  up.
- Set pace: explained only when every pace the sheet offers would be refused,
  from `choosePace` with the saved running speed (for example, after moving
  this phase, or while getting up). One shared refusal is given as it is.
  Different ones are listed by pace. Nothing is said while any offered pace
  would be accepted.
- Steps: no quarter-inch step left this phase. This is not explained on a
  scene with a rubble Region, one whose Regions can't be read, or when the
  character has no counter on a scene, because a
  rubble step follows its own limit (Classic p. 37) and depends on the square
  entered.

`pedestrianActionRefusal` and `stepExhausted` in `module/rules/pedestrians.mjs`
are the checks the service makes from the character and encounter alone, in
its order. The service now raises its refusals through them, with unchanged
wording, so the explanations cannot drift. Not explained: the phase-key check,
a phase end in progress or a pedestrian already moved on to the next phase
(dispatcher state), the chosen pace and running speed beyond the offered set,
the step's target square (scene edge, another counter, rubble), and other
participants' faster movement. The services stay authoritative.

`tests/pedestrian-readiness.test.mjs` sends the real pedestrian commands
through the gameplay fixture for each explained state and asserts that the
refusal equals the explanation. It covers the ready state, the listed pace
refusals, the rubble exception and the sheet's rubble lookup, silence outside an encounter or when seated,
and the template wiring and escaping. No live Foundry render, screen-reader
announcement or human/AT check was done.

## Gear position command explanations

A #36 slice explains why a character's gear-position controls would be
refused during an encounter: **Wear vest** and **Carry vest by hand**, **Wear
backpack**, **Lay backpack down** and **Carry backpack by hand**, **Wear face
equipment** and **Remove face equipment**, and **Move equipment**. A sentence
in the equipment row gives the service's own refusal, and each control's
`aria-describedby` points at it. Controls with the same refusal share one
sentence ("Wear vest and Carry vest by hand unavailable now: …"). Ready
controls get no extra text, and nothing is explained between encounters.

- Every control: the encounter checks of `personalEquipmentContext`. These are
  a pending action, sprint, crawl, standing up or rest; a firing action
  already used (not for vest-only storage moves); a character neither on foot
  nor seated where the control allows it; and not being a participant.
- Vest and face equipment, seated: no single recorded, undestroyed encounter
  vehicle.
- Vest: an unavailable vest, an armored vest over heavy or impact armor, the
  position it already has, a second worn vest and the carried load.
- Backpack: an unavailable backpack, the position it already has, a second
  worn backpack and the carried load. For a laid-down backpack, only the
  checks before reaching it are explained, because reaching it depends on
  where the counter stands.
- Face equipment: an unavailable item, overlapping worn masks or goggles, and
  the position it already has.
- Move equipment: explained only when every offered destination would be
  refused, including the item's current position. One shared refusal is given
  as it is; different ones are listed by destination. A move into or out of a
  backpack is never predicted refused past the encounter checks.

`module/rules/gear-readiness.mjs` holds the checks the services make from
the character, its items, the encounter and the recorded seats alone, in
their order. `personal-storage.mjs` and `personal-vision.mjs` now raise their
refusals through it, with unchanged wording, so the explanations cannot
drift. Not explained: ownership, the phase key and other dispatcher state,
unfinished movement, the counter, reaching a laid-down backpack, and
malformed records. The services stay authoritative.

`tests/gear-readiness.test.mjs` sends the real vest, backpack, storage and
face-equipment commands through the gameplay fixture for each explained state
and asserts that the refusal equals the explanation. It covers the ready
state, the setup silence, the laid-down backpack boundary, the per-destination
Move equipment listing, seated characters, and the template wiring. No live
Foundry render, screen-reader announcement or human/AT check was done.

## Fixed-obstacle and ditch previews

A #36 slice previews the GM's **Resolve collision with fixed obstacle** and
**Resolve a fall into the ditch** controls once a Region is chosen. A
paragraph below each status (`aria-live="polite"`) gives either the planned
collision, with its facing, speed and impact dice formula, or the command's
own refusal for the chosen selection. Each button's `aria-describedby` now
names the status, the preview and the notes. Nothing is previewed until a
Region is chosen: the status already says what to choose. The preview follows
the Region, type, facing and obstacle DM choices, the source counter and the
scene's token and Region hooks, without a full render.

`fixedObstaclePreview` in `module/services/gameplay.mjs` runs
`planFixedObstacleCollision`, the planning the command itself now uses,
before any dice: the tagged Region, the chosen Region, actual contact,
continued or interrupted earlier contact, the contact capacity, the ditch
speed and width (Classic p. 24), the type, facing and DM selection, and the
ramplate at the contact face. It then computes the initial collision only for
its dice formula. Nothing is rolled or written. The command repeats every check,
and the dispatcher's own checks (GM only, phase key, a phase end in progress)
are not previewed.

`tests/obstacle-preview.test.mjs` sends the real `obstacleCollision` and
`ditchFall` commands through the gameplay fixture for each previewed refusal
and asserts that the refusal equals the preview and that the refused command
wrote nothing. It also covers the ready previews (with no dice rolled), the
missing or foreign counter, the sheet's preview refresh and shared selection,
and the template wiring. No live Foundry render, screen-reader announcement
or human/AT check was done.

## Sidecar jettison and blade checks

Issue #36. Two vehicle commands had no control and could only be typed:
`jettisonSidecar` and `cycleBladePass` (which also resolves a car's or
trike's body blades).

During an encounter the vehicle is in, its sheet now shows:

- **Sidecar jettison**, for a cycle with a sidecar attached and a jettison
  joining fitted. **Jettison sidecar** sends the crew member chosen under
  Firer.
- **Cycle blades** or **Body blades**, when the matching blades are fitted.
  The button checks the blades against the targeted pedestrian. It uses the
  chosen source counter and the map target, as a collision does.

Each is a labelled region with a native button. A sentence above the button
says why the service would refuse and what would help; the button stays
enabled. With one crew member, that member's readiness is explained. With
several, the Firer choice is checked when sent. A passenger still on the
sidecar, the target, adjacency and other counters' unfinished movement are
also checked only when sent.

Automated: `tests/cycle-controls.test.mjs` compares the explanations with
the services' refusals, and the rendered check measures both panels. Not
checked in live Foundry.

## Phase summary panel

This slice (#36) adds a read-only **This phase** panel to vehicle and character
sheets during an encounter. It sits below the banner and outside the editable
fieldset, so owners, observers and the GM all see it. It answers three questions
without the chat log: who moves next, what is still due, and what stops the phase
from ending.

- **The viewed record.** One sentence says whether this vehicle or character is
  next to move, how much movement it still has to resolve, and whom it waits for.
  It is a polite status region, so a screen reader announces it when it changes.
- **Everyone.** The list names who is next to move and who follows, with the
  movement each still owes. It then lists queued hits and grenades in flight or on
  a timer. The GM also sees each unresolved result waiting to be reconciled, with
  the note's saved text; a player's panel leaves it out. The last line says what
  blocks the phase advance: unresolved
  movement or an area-sweep casualty selection. A phase end that was saved
  part-way replaces that line.
- **Names** (Sacha, December 25, 2026). The GM sees Actor names. A player sees
  token names, by Scene target's rules: a token whose name they are not shown is
  "a vehicle" or "a person", and one they cannot see in the viewed scene is
  "another participant". Owners always see their own token's name.
- **Freshness.** Another participant's record can change without rendering this
  sheet. The panel recomputes on every participant `updateActor` and replaces its
  text in place, without a render and without moving focus. A player's panel also
  follows token, sight and scene changes, for the names. An encounter change
  already re-renders every sheet.

`module/rules/phase-obligations.mjs` is Foundry-free and uses the services' own
movement-left and movement-order rules. `module/sheets/phase-status.mjs` adapts it
for the sheet. Nothing is written, and no command is enabled or disabled: the
panel states the order of movement, not whether a particular move is legal.

`tests/phase-obligations.test.mjs` (12 tests) checks the summary against the real
`move`, `movePedestrian`, `finishPedestrianMove` and `next` commands:

- a participant the summary says must wait is refused by the service for order,
  and the one it names as next is accepted;
- equal-speed vehicles are both next; a pedestrian moves before a vehicle at its
  speed and after a faster one;
- a destroyed participant and one with no allowance owe nothing, and the phase
  then advances;
- a pending sweep is named as the blocker and the advance is refused for it;
- a malformed participant record shows one "could not be worked out" line.

Limits. The panel does not predict crash movement, special maneuvers, contact or
any typed value; those stay with their own explanations and the command. The
names and the GM's note are only hidden from a player's view: Foundry still sends
the encounter setting and the records to every client, so they are not
confidential. No live Foundry render, screen reader or human check was done.

## Tripod weapon controls

Issue #36. Before this, a tripod weapon's row on a character sheet showed
**Fire personal weapon**, which the service always refuses for a tripod, and
nothing on the sheet could deploy it, pick it up or reload it. Those three
commands were reachable only by typing them.

A tripod weapon's row now has:

- **Fire tripod weapon**, during an encounter. It uses the map target and the
  same target part, facing, tire, vehicle side and modifier inputs as hand
  weapons. A searchlight is not a valid part for a tripod and is refused when
  sent.
- **Deploy tripod** or **Pick up tripod**, whichever applies.
- **External magazine** (a labelled list of loaded magazines for that weapon)
  and **Reload tripod weapon**, for weapons that take a magazine.

A tripod magazine's row has **Deploy tripod magazine** or **Pick up tripod
magazine**.

A grenade launcher on a tripod (issue #15) has the hand-held launcher's controls
in place of **Fire tripod weapon**: between encounters, **Launcher rounds in load
order** with **Replace load during setup** and **Buy and load rounds**, on the
launcher and on each of its magazines; during an encounter, **Fire grenade
launcher**, aimed with the grenade target fields. Not checked in live Foundry.

Tripod rows no longer show **Fire personal weapon**, **Start reload**, the
spare-clip buttons or **Buy missing ammunition**. Each of those commands refuses
tripod gear, so the buttons could never work.

Each button is a native button. When the character, the gear or the encounter
would make the service refuse, a sentence above the button says why and what
would help, tied to the button with `aria-describedby`. The buttons stay
enabled; the service decides. Reach to a deployed tripod, the target, the
firing arc and unfinished movement are checked only when the command is sent.

Automated: `tests/tripod-controls.test.mjs` compares every explanation with
the service's own refusal for the same state, and the rendered check measures
both rows.

Between encounters the Driver Hub also offers, under Personal Gear:

- **Tripod weapon** (each eligible vehicle weapon the world's publications
  allow, with its bulk and loaded price) and **Tripod gunshield armor**, with
  **Add tripod during setup**. A tripod is added carried.
- On a tripod weapon's row, **Add magazine during setup**, for weapons that
  take one.

These send `setupTripod` and `setupTripodMagazine`. The Hub sells nothing:
`buyTripod` and `buyTripodMagazine` remain services with no control. The listed
price is the amount they charge; a test compares them.

A battery for a powered tripod weapon is in the **Equipment Catalogue** in a
world that allows the 2035 Catalog. Its row shows its charge and position and has
**Deploy tripod battery** or **Pick up tripod battery** and, for the GM,
**Record GM recharge**. A battery cannot be chosen by hand when firing: a
charged one that is carried is used first, then one deployed in reach. Not
checked in live Foundry.

## Area sweep and vehicle grenade launcher controls

Three vehicle commands had no sheet control before (#36).

**Area-effect sweep** appears during an encounter on a vehicle with an installed
area-effect weapon. It lists the visible counters of people on foot in the viewed
scene as native checkboxes, named as in Scene target, and has one **Sweep with**
button per weapon. It uses the shared Firer and Additional attack modifier. The
list follows the scene without a re-render, and keeps the ticks and the keyboard
focus. Fewer than two ticks, or a ticked person who has gone from view, is refused
before anything is sent.

A **vehicle grenade launcher's row** lists each magazine's grenades in firing order.

- During an encounter, **Launch grenade** aims at Ground X and Ground Y and states
  the next grenade. The grenade timer field applies to a timer fuse only. The
  row no longer shows Fire or Start auto, which the service always refused for
  this weapon; Stop auto remains for a record saved with automatic fire on.
- Between encounters, a text field takes the grenades in firing order, with a
  magazine choice when there are several. **Replace load during setup** shows until
  the vehicle has been in play; **Buy and load grenades** charges service funds.

A sentence above each button says why the service would refuse now and what would
help. The buttons stay enabled; the service decides. The firer, unfinished
movement, range, arc, line of fire, chassis load and funds are checked only when
the command is sent.

Automated: `tests/crew-weapon-controls.test.mjs` compares the explanations with
the services' own refusals, and the rendered check measures the controls with
stand-in list rows. Not checked in live Foundry.

## Remaining acceptance boundaries

The matrix does not cover every personal-equipment variant, embedded Item branch,
localization, dense equipment, all invalid/pending/stale/recovery states, 1920 × 1080
desktop, browser zoom, every keyboard path, screen reader, or human task success.
Local render preservation and the separately tested cross-client notes conflicts
are distinct observations. It does not establish command durability or private
delivery. Synthetic records and temporary styles were removed, encounter state
restored, and matching source archives retained outside tracked files.
