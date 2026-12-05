# Explicit personal injury input verification

The [prepared contract](personal-injury-input-contract.md) and 27 behavioral
cases were committed at `04b0c17b6e12dd3460cdeda48f38535c7058b32c` before
implementation. Engineering and accessibility reviewers approved the scope and
source. Review added initial `aria-invalid` seeding, independent of later DOM
projection. The separate six readout cases and five literal labels were frozen
at `8170d0cbe5e7839e47d164e21fcbc6fe657e631c` before that refinement.

Source `2746c2180e5b0b91ba9ab90932620ba0bf5f2ee3` requires an explicit
nonnegative whole incoming amount before record submit or Chat request. Explicit
zero remains valid. The action captures the validated amount before awaiting save;
newer edits remain drafts. Dedicated associated error/focus and incomplete-input
retention follow the existing sheet lifecycle. Invalid injury input leaves
unrelated actions and closing available. Help and Quick Start distinguish GM
adjudication from automatic height-based damage and protection handling.

Source `5b143e6a148cd6a6c57a9edb37e34128ea37c952` gives the two controls
explicit theme text/background/borders and the amount error an 8px scroll margin.
Source `d6fe82f69ac87ef8abef12e488074b0a122068b7` adds a wrapping current-kind
paragraph while retaining the native select. Current permitted option/readout are
seeded together; early/final projection and genuine input/change refresh from the
actual option. Unknown choices receive a blank prompt. An independent ordinary
default prevents cached seeded markup becoming authoritative after late loss of
permission, rules support or editability. The non-live, nonfocusable paragraph
adds no duplicate selected-value description or automatic focus change.

The 33 prepared cases pass, including all five labels, incomplete-error retention,
held save/render and four late availability losses. All 280 lifecycle tests and
the full 3,302-test suite pass. Required source checks pass six JSON / 289
JavaScript modules; installed-core/model/template checks and external-reference
prose checks pass (437 files at the source commit). Independent reviewers approved
the implementation and six new test branches. Protection, rounding, health,
ownership and command-service rules are unchanged.

## Installed archive observations

The final clean identified archive runs in world `ba-p0-lab` in the reserved
`complete-plan` runtime: Foundry 14.370 / Node 24.22.3 / Chromium 159.0.8154.6.
All 126 installed files and 252 served GM/owner responses match its bytes. One
temporary Driver begins with health 3 / standard body armor 3; no campaign data
is used. The ordinary owner sees neither the GM amount nor its action.

- Fourteen rejection cases cover native blank/incomplete `e`, replacement,
  negative/fraction/overflow, all five kinds, unrelated action, close and layout
  setup. Each observes unchanged fixture Actor, encounter, current Scene, pause,
  submit/capture/network/hook counters, with associated current-field error/focus.
  Full notice bounds and the field's six-pixel focus extent must fit immediately
  after rejection, before the harness manually centers controls for inspection.
- Four partial/full replacement checks retain associated invalid markup. All
  21 error-bearing initial HTML seeds have `aria-invalid=true`; 46 seeds are
  recorded in total. Held base rendering preserves a newer amount and kind/readout;
  held save pins amount 5 while retaining newer draft 9.
- Four canceled pre-create payload checks cover explicit 0 and 5, an unrelated
  skill action and held save. These are payload observations, not game effects.
  Two separate real native commands complete: impact 0 leaves health/armor 3/3;
  impact 2 leaves 1/3. Both clients reload and observe health 1, armor 3 and both
  completed message amounts. Reload checks do not compare complete Actor/message
  DTOs. Commands still use the existing alpha Chat queue and Actor authority.
- Twenty notes cases cover both app themes, five kinds and partial/full replacement
  in a 304px-wide app with forced 28px text and spacing. Each checks exact initial
  option/readout seed, retained focus, backward selection 3–8, internal scroll 15,
  and notes position/body scroll within one pixel. This narrow app is inside a
  1280px viewport; actual 320px viewport checks are the separate matrix below.
  Two synthetic cache cases pair empty/unknown retained values with a cleared old
  native select; both seed and retain the neutral blank prompt. Native selects
  cannot retain an unknown option. Pure helper tests separately cover that value.
- Sixteen layout cells use actual 1280/320px viewports, dark/light app themes,
  forced 14/28px text, and normal/expanded text spacing. Body reflow, immediate
  rejection visibility and 64 focused controls pass strict clipping/hit tests.
  Controls or checkbox labels provide 44px target height. The core low-resolution
  notice is dismissed by native click before owned-screen measurements; this is
  no whole-Foundry narrow-viewport claim. Six error/kind/help screenshots were
  visually inspected. The native selected text can truncate; its complete wrapping
  readout remains visible. Long help remains scrollable.

The 52 unchanged-data windows comprise fourteen guards, sixteen layout cells,
twenty notes cases and two synthetic cache cases. Final cleanup removes the one
temporary Actor and two messages, restores wrappers and reloads both
clients. All twenty original baseline comparisons pass on each client, including
full world Setting hashes, original Actor/item/journal/Scene content, User hashes,
message IDs, pause and selection state. The captured GM viewport is restored;
the owner's initially unspecified viewport uses the 1280×900 cleanup fallback.
Message cleanup compares IDs, not complete
original message DTOs. No page errors occurred; pause restoration was unnecessary.

Computed-style contrast checks cover 192 text styles, 32 field boundaries and
64 focus samples across sixteen distinct cells. Minimum text contrast is
8.248267603620928; field boundary 4.971455414969045; one focus band
8.813807205778595. Analysis checks intervening opacity/images/filter/blend and
bounds the opaque light texture or dark alpha surface. Checkbox glyph contrast
is excluded; its label, focus and target remain checked. These are bounded
computed-style observations, not glyph-pixel measurements, human/AT rounds or
global WCAG AAA certification.

## Retained diagnostics and artifact identity

Two initial `2746c21` runs passed the fourteen guards and first three layout cells,
then failed the strict 1280/dark/28px/spaced error notice bound by 0.421875px.
The six-pixel field ring fit; this does not establish clipped glyph ink. Both
strict original baselines passed. The second diagnostic retains the failing
state and screenshot. The scoped CSS correction retains the original assertions
without tolerance. Its `5b143e6` replay passed thirty windows / sixteen cells and
contrast; six screenshots exposed native selected-text truncation, prompting the
separately prepared readout refinement.

The first `d6fe82f` run passed twenty notes cases, then its synthetic empty-cache
setup failed: the initial seed was blank/neutral, but the old DOM choice overwrote
the injected cache during `_preRender`. A temporary `_prepareContext` fixture had
incorrectly assumed render order. The corrected setup clears the prior DOM choice
and records its synthetic scope. No product change or relaxed assertion followed.
That diagnostic retains its raw result and five exact harnesses; both strict
original baselines and wrapper cleanup passed. The final replay then passed.

Evidence stays outside Git under the task runtime. The final
`injury-input-d6fe82f-passing` directory retains sixteen payload files: five exact
harnesses, raw/summary/contrast, install/source receipts and six PNGs. Its manifest
SHA-256 is `60ff15b2b77931446737aa209ae6c76e87f7efbbae3fba2e254c33e04e611b58`.
The earlier passing `5b143e6` and all three failed diagnostic directories remain.

| Artifact | SHA-256 |
| --- | --- |
| Final install ZIP | `5b60a9e2b7cacece7daa79d4e38a111ffad1ad771d04fda6442c5271381a2b24` |
| Matching source ZIP, 459 entries / 437 files | `bcafd2ab80a9cfeaa196082adf29e93fed54a83027532242a3414dc72d5a3601` |
| Final raw native record | `f7a717179f23211067a1764a890f20ce87f39bb35102c3f379c088cc62ec18c0` |
| Final contrast record | `46a4155a0248f9c977abadac9aab8164367a264bc322845dfc1802cae7b90274` |
| Earlier passing raw record (`5b143e6`) | `0a9c7e525892dac827c7c715276333898b3fb7b8fcac13271e839b6d181075da` |

The source archive matches every Git-tracked file at the identified source commit.
This internal archive does not publish a release or change compatibility metadata.
The personal-fall source obligation, complete profiles, P2 recovery and full
cockpit/human accessibility acceptance remain open.
