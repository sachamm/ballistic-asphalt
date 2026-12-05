# Safety-seat advance help and harness visibility

December 5, 2026. This bounded part of cockpit issue #11 explains existing seat
and door actions before activation and makes the existing harness checkbox visible.
It changes no rule, service admission, timing, command payload, default or permission.
The [prepared contract](safety-seat-help-contract.md) was committed at `33d55e4`
before help source, and the additional visibility policy at `28fc24b` before CSS.
Engineering and accessibility reviewers independently approved both policies.

## Identified archive and checks

| Artifact | SHA-256 or commit |
| --- | --- |
| Clean tested source | `ada7822c8d3a527670b043a33178e363e5213247` |
| Install ZIP, 128 files | `4f0d964b600f78da16cdb8aa4d8dc6b535070d5fb67408f7affc705242f10b12` |
| Source ZIP, 486 entries / 463 files | `59a1a7136b37b2c2e27dd58d1c55035fd6b612b6e1ce7f4db4bc104038706f71` |
| Native result | `d3f4c48e56ceffc3ac672ba61e3cb376d4447cdb547bc71fe7cbfd568e8f92bf` |
| Computed contrast result | `8dad86354ece78e44e9c376ff697a624384a5f0d8637adcd81ac1eed6f4527b2` |
| Twenty-eight-payload evidence manifest | `c290d793e98ab499076ed6751cde682681d086e44ad3d4ad3c9aff9a7332b492` |

The external isolated runtime retains `seat-help-ada7822-verified`, containing six
harness/checker files, both results, eighteen screenshots and two archive receipts.
The raw result binds all six harness hashes and eight inspected source files to
the Git-verified source archive. All 463 source files match Git. All 128 installed
files and 256 responses from the two client origins match the install archive.

The help source passed all 3,433 existing tests, including 340 independently run
boarding/equipment/gameplay checks, installed-core models/templates and required
source/prose checks. The later correction changes only scoped checkbox CSS; source
checks passed again for seven JSON files and 297 JavaScript modules, and prose
checks for 463 files. No new rule or wording-mirror unit test was introduced.

## Native scope

Foundry 14.370, Chromium 159.0.8154.6 and Node 24.22.3 ran the archive in the task's
`ba-p0-lab` world on reserved port 30146. Exact GM and owner identities, roles,
world and active GM were checked. A temporary Driver, owned stopped Vehicle,
assigned working impact seat and temporary Scene supplied the display fixture.
The fixture Scene was viewed, never activated; the original encounter stayed active.

- Both clients receive static seat/door help before all five controls, with stable
  per-sheet description IDs, unchanged visible names and native checkbox semantics.
  Of sixty GM and eight owner initial render seeds, 59 GM and all eight owner
  active seeds retain exact text/associations; one detached inactive GM seed omits it.
- Actual observer ownership disables all five controls; its native checkbox is
  separately recorded as disabled. Unsupported-profile views remain disabled.
  A seeded 25-phase pending display retains progress, then is cleared by complete
  replacement. Neither seed demonstrates a legally started or completed operation.
- Eight native Space activations cover GM/owner, checked/unchecked and entry/exit.
  Scoped pre-create hooks capture and cancel requests with the literal temporary
  vehicle Token UUID, selected side and harness boolean. Observed complete fixture
  sources, settings, messages, pause, targets and controls remain unchanged.
  These are routing checks, not completed boarding or proof of zero attempted writes.
- An inactive branch is rendered as a detached record component and contains no
  seat controls/help. This is not an actual inactive-world interaction.

## Layout, replacement and graphics

The 32 GM layout cells combine actual 1280/320px viewport widths, dark/light app
themes, 14/28px forced text, default/expanded spacing and checked/unchecked states.
Every cell uses 1.5 line height; expanded spacing adds .12em letters, .16em words
and 2em paragraph margins. Word ranges, full six-pixel focus rings, clipping and
hit points pass. The harness awaits and dismisses one Core minimum-resolution
notice using its normal control before the 320px hit/visibility checks.
Label/button targets measure at least 202.40625 by 44px.

The 160 focus observations include 32 native entry Tabs from a programmatically
focused side select, followed by 128 native transitions through the four buttons.
Only the initial checkbox is centered as setup; subsequent buttons are not manually
recentered. Eight narrow-app notes replacements cover both themes, checkbox states
and partial/full rendering at 28px expanded spacing. They retain focused notes,
value, backward selection 3–8, internal scroll, open disclosure and checkbox state;
outer notes position stays within one pixel.

A separate 64-cell appearance matrix combines two themes, two font sizes,
normal/emulated forced colors, checked/unchecked, enabled/disabled and hover states.
These checked/disabled states are synthetic DOM fixtures, separate from the actual
role and request-routing cases. All 32 enabled cells retain native keyboard focus;
synthetic disabled `.click()`/focus probes cannot activate or focus the input.
The frame remains at least 20px and scales with text. Pseudo font metrics match
14/28px, the check fits inside the frame, and Core font graphics are hidden.
Forced-color frame/check/focus values match computed system-color references;
normal focus keeps both bands, forced focus uses Highlight without a shadow.

Computed sRGB analysis checks 384 text styles, 128 button boundaries and 160 normal
focus samples, with respective minima 8.2483:1, 4.9715:1 and 8.8138:1. The separate
graphics analysis checks 64 frame states, 32 visible check states and 32 enabled
focus states. Frame contrast against inside and outside surfaces is at least
3.2951:1; check contrast 7.7023:1; focus contrast 8.8138:1. Visible frame/check
styles, geometry and adjacent surfaces remain equal on focus. Texture bounds and
ancestor compositing are explicit. These computed checks and browser emulation
are not raster, operating-system-wide, screen-reader or global AAA certification.

## Diagnostics and cleanup

The earlier `07eaa13` help archive passed its bounded checks; its fourteen-payload
manifest is `ddb1ecb8eb2a06a8838e269899300d54606f8cd87994273978491edc65fbb6bc`.
That analysis excluded the Core checkbox glyph. Screenshot review then found the
dark unchecked square hard to distinguish and required the present CSS correction.
A preceding harness diagnostic inadvertently cycled a temporary controlled Token
by pressing Tab from the page body after Core's narrow-screen notice. Entry now
starts at the side select; the observed-state equality gate was retained.
The separate narrow notes diagnostic passed without an established product defect.

The first `ada7822` native run passed, but its contrast checker compared inherited
colors of an unchecked, hidden pseudo-element on focus. Both displays were `none`
with null tick bounds; visible checked graphics and frames were unchanged. The
27-payload diagnostic manifest is
`41882dc6e9d1276ab3d6997b8ba72a435866027717fa6a61b2357ce4127c98ea`.
Both reviewers approved the checker correction: compare visible checked styles,
require absence for unchecked states, and retain frame/adjacent-surface equality.
The complete fresh run above binds the corrected checker; no threshold changed.

Cleanup joins tracked work, restores hooks/descriptors, closes both sheets,
removes only recorded temporary fixtures, and restores views, targets, controls,
viewport and forced-color media. Twenty original-world fields per client match
strictly after reload, including the complete Settings hash, with no normalization
or bookkeeping exception. No page errors occurred, including two seconds after
cleanup. Timed gameplay, broader cockpit work, full rules/profile conformance,
durable recovery and the plan's human/assistive-technology rounds remain open.
