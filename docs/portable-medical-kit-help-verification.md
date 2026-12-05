# Portable medical-kit advance help

December 5, 2026. This bounded part of equipment issue #9 adds advance help and
distinct kit labels to existing position-change controls. It changes no rule,
service admission, command payload, timing, capacity, protection or permission.
The [prepared contract](portable-medical-kit-help-contract.md) was committed at
`8d10ff90ba44ab7f3da436a797977864bd9a840c`, before implementation `910b406`.
Both independent reviewers approved the policy and source. A native diagnostic
then prompted the scoped layout correction in the tested commit below.

## Identified package and checks

| Artifact | Identity |
| --- | --- |
| Clean tested source | `43afeb9028c8d2c3e3538bd46cf086300d7b0fbe` |
| Install ZIP, 128 files | `2a1cc9ae0a9f021116fb5d7f4a68f179575a9b1bb4ad01fa0e9f4774ff4570cb` |
| Matching source ZIP, 480 entries / 457 files | `00dda802548b4bc399da034d7ab431e38aa06fc5d742bb37b12954db5cda4255` |
| Native result | `721309f4498561b7f3bc7516176ca774f6388cc53c60fb74b6923d11e826afa3` |
| Computed contrast result | `c1c6610e6e8ab2a382305648a71debfff7b140dfbdfb58ec28e2cfffda53603c` |
| Twelve-payload evidence manifest | `6938f054588bb6ba32a6585e7e0f3d50b5e05c808e220456d75fbfc07ff114d9` |

The evidence directory is `portable-kit-help-43afeb9-verified` in the task's
external isolated runtime, not Git or a package. It retains four harness files,
raw/contrast results, four screenshots and install/source receipts. Raw results
bind the eight inspected source files and all harness hashes. Every source ZIP
file matches Git. Every installed file matches the install ZIP, as do all 256
served responses across the GM and owner origins.

The implementation passed all 3,403 existing tests, including the focused
gear/tool/storage/vest/gameplay and item-label checks. No new rules behavior or
wording-mirror tests were added. Required source checks pass: seven JSON files,
295 JavaScript modules, manifest/import/template paths and scoped inventory checks.
Installed-core model/template checks and the external prose check passed for the
implementation. The later correction changes only the scoped CSS layout and the
contract's conditional-protection wording; required source checks passed again.

## Native cases and observations

Foundry 14.370, Node 24.22.3 and Chromium 159.0.8154.6 ran the actual archive in
`ba-p0-lab`, on the task's reserved port 30146. Two existing clients were checked
by exact user ID, role, world and active GM before creating two temporary Drivers
and their embedded kits. Existing world Actors and campaign data were preserved.

- Eight contexts combine active/inactive encounters, saved carried/worn mode and
  a separately seeded pending operation. Setup uses `ForcedReplacement` and checks
  the saved operation exactly. Help retains the saved position and recorded bulk;
  active pending views retain existing ten-phase progress. These seeded pending
  views do not demonstrate actual combat completion or phase advancement.
- Five stress kits cover duplicate names, a label-suffix collision, markup-looking
  text and a synthetic blank display name. Names remain escaped and uniquely
  associated with their literal item IDs. Unknown saved position remains
  unrecorded with its actual seven-GE value. Rendering preserves complete saved
  fixture sources. The stress loadout is a display fixture, not a legal carry case.
- Blank-name constructor outcomes are recorded separately. The blank display case
  temporarily replaces one Item's configurable name getter, renders, then restores
  its exact descriptor in `finally`; it does not persist a blank name or establish
  server rejection. No markup image or injected global appeared.
- The owned player's native sheet has one enabled kit action and associated help.
  Observer and unsupported-profile views retain help/button markup in their
  existing disabled fieldset, with zero enabled kit actions. Unsupported rules
  are restored by full replacement. Rendering adds no permission exception.
- Two native Space activations in active contexts capture and cancel correctly
  routed item-ID/target-mode requests. Complete fixture/encounter/message snapshots
  remain unchanged. This proves canceled request routing and snapshot preservation,
  not zero attempted writes or a completed timed operation.
- Two genuine native Space activations between encounters complete carried-to-worn
  and worn-to-carried commands, recording five-to-three-to-five GE. Full saved
  fixture Actor sources and full created-message sources match after both clients
  reload. These are existing service effects, not a new timing implementation.

## Reflow, focus and replacement

The matrix contains 32 distinct cells: actual 1280/320px browser widths, dark/light
app themes, forced 14/28px text, default/expanded spacing and carried/worn modes.
All cells force 1.5 line height; expanded-spacing cells additionally use .12em
letter spacing, .16em word spacing and 2em paragraph margins. Actual help, name,
bulk and mode-button styles are checked,
not only the injected rule or body font. Body width and all relevant word ranges
remain horizontally within the scrollport; long help scrolls vertically.

Each cell programmatically focuses and centers the name button, checks it, then
uses native Tab to reach the mode button across the nonfocusable help. All 64
focus samples retain `:focus-visible`, target
hit visibility and the full six-pixel ring within every clipping ancestor and the
viewport. Mode-button measurements occur immediately after Tab, without manual
centering. Minimum measured target width is 122.25px and height 44px. This is
32 measured Tab transitions, not a complete keyboard-only workflow.

Sixteen additional cases use a 304px app in a 1280px viewport, both themes, active/
inactive contexts, both saved modes and partial/full record replacement at 28px
with expanded spacing. Notes retain focus, backward selection 3–8 and internal
scroll exactly; outer scroll and notes position stay within one pixel. Each case
retains the exact initial HTML seed and checks its help against the saved context
and current view. All 154 replacement seeds have the correct saved position/bulk,
duration context, ID, target mode and description association, before post-render
restoration. Two unsupported seeds also retain native disabled state.

Four screenshots show long active help and the focused change action while the kit is worn in each
theme at 320px/28px/expanded spacing. Core's resolution notice was awaited and
dismissed through its native UI before owned-sheet measurement; no whole-Foundry
320px claim follows.

Computed contrast uses conservative opaque texture component bounds and dark
surface alpha bounds, asserting intervening surfaces, opacity, filters and blends.
The 192 normal/focused text-style observations have minimum 8.2483:1; 64 button
boundary observations minimum 4.9715:1; 64 focus observations minimum 8.8138:1 for
at least one band. These exceed the selected 7:1 text / 3:1 boundary/focus targets.
They measure computed styles, not rendered glyph pixels or global AAA conformance.

## Diagnostic, restoration and remaining gates

The first `910b406` run failed at 320px/dark/14px/expanded spacing: the name button
compressed beside the bulk summary to 30.109375px wide and 520.375px high. No real
commands had run. Both original-client baselines restored, with no page errors.
Five diagnostic payloads remain in `portable-kit-help-910b406-diagnostic`, manifest
`1948cbd89751712c7a5cbeceb68827e4ce8c2cd179389d9dcc74b307c7a59334`.
The correction gives only kit-row name buttons a full flex row. Both reviewers
approved it before the fresh passing package/run. No focus assertion was relaxed.

A first passing `43afeb9` run retained the corrected layout but selected its blank
display fixture by returned embedded-document array position. Independent review
found that this selected one duplicate instead of the intended uniquely named
fixture, leaving native duplicate/collision labels untested. That superseded run
remains in `portable-kit-help-43afeb9-passing`, manifest
`d035799830e61404f9a6c18db3516db2aea6fc9ef03ea17748f1efa731aaf9ea`.
The final harness selects blank/unknown-mode fixtures by saved identity, verifies
both duplicate names before and during the getter override, and requires all five
visible and accessible collection-wide ordinals. A complete fresh rerun under the
same clean source/archive passed. Only that final run supports the duplicate claim.

Hooks and exact descriptors are restored, action jobs are joined, and actual
fixture commands settle before deletion. Temporary Actors, embedded kits and
created messages are removed; app/style/viewport/pause state is restored. Both
clients reload and pass all twenty original-world baseline comparisons. Only the
encounter Setting's `modifiedTime` is normalized, with actual change
`1796498648178` to `1796498903054`; full encounter value, other source/stat fields
and last-modifying user are preserved. The diagnostic had separately disclosed
its preceding timestamp change. No browser errors occurred, including a final
2,000ms observation after cleanup.

Independent engineering and accessibility reviewers approved the retained final
artifacts separately from the prepared harness and source correction. They checked
all twelve payload hashes, duplicate ordinals, layout/focus, notes, contrast and
both-client restoration. Source completeness, vehicle communications,
full protection interactions, real timed combat completion, durable command
recovery, human playtests and assistive-technology acceptance remain open. Issue
#9 remains open; no inventory count, profile certification, version, compatibility,
release or production-authority claim changes.

