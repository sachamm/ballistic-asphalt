# Contextual weapon and spare controls

The installed candidate is `92011f650545bce25c148faafb95adb7f94b107a`.
This bounded P3 increment names repeated weapon controls and eligible personal
spares in the isolated `complete-plan` / `ba-p0-lab` runtime: Foundry 14.370,
Node 24.22.3 and Chromium 159.0.8154.6. Rules, persisted schemas, command routing,
eligibility, profile, version and release channels do not change.

## Names and identity

The new view helper normalizes whitespace and supplies an unnamed-item fallback.
Duplicate names receive visible weapon/spare ordinals. If a literal item name
collides with a generated label, every item in that supplied collection receives
a collection-wide ordinal. Thirteen focused tests cover duplicates, generated-
suffix collisions, 1 versus 11, literal markup, special Map keys, invalid IDs,
independent eligible lists, rename/reorder/removal and immutable results. Strings
are distinct within that list; spoken synonyms and universal page-wide uniqueness
are not established.

Weapon edit, magazine, feed, selector, personal reload/setup/refill, fire,
automatic-fire and legacy weapon-linked controls include the displayed weapon
context where applicable. Names remain escaped text. Visible weapon names use the
same normalization/fallback and display the distinguishing ordinal. Duplicate
spare options put their ordinal first, before long names and remaining rounds.
Option values remain document IDs; control IDs retain their existing
application/item-based identities. Rename, reorder or removal
can change presentation ordinals without changing those identities.

The spare list retains its existing compatibility, storage and positive-rounds
filter. Existing grenade labeling is unchanged. Explicit component fire-link and
other component actions still need separate work. Selection when a chosen spare
disappears is outside this increment and addressed by the
[subsequent correction](reload-choice-verification.md); stable-ID retention here
is demonstrated for surviving choices only.

All 2,063 tests, source checker, installed-core checker and external prose checker
pass. Independent engineering and accessibility reviewers approved the helper,
template wiring and unchanged data/name/id attribute sequences.

## Native comparison and payloads

The before and candidate records each contain eight frames: actual GM/owner ×
setup/encounter × vehicle/personal sheets. Fixtures include duplicate weapons,
a literal generated-label collision, quote/markup names, matching loaded clips,
excluded empty/incompatible clips and duplicate grenades. Scoped native role-name
lookups distinguish covered controls. Markup remains text without injected nodes.
The unchanged grenade arrays match exactly across all eight frames, including
the four nonempty personal frames. This is rendered-label compatibility rather
than a new grenade gameplay test.

Thirteen candidate captures use fixture-only `preCreateChatMessage` cancellation.
Each emits exactly one request with the expected actor/action/item and, where
applicable, magazine or spare ID. Native keyboard End selects the auxiliary
magazine or second spare. No capture attempts an Actor/Item update or roll; exact
fixture Actor, current Scene and encounter sources stay equal within its window.
Intentional fixture renames, deletions and permission changes occur outside those
windows. Fire names are inspected without executing fire. Cancellation establishes
UI payload formation, without demonstrating gameplay outcomes or rule fidelity.

## Replacement, long choices and restoration

Additional checks use the owner client only. Eight long-layout cells cover
vehicle/personal × light/dark × 14/28-pixel forced text, with two renders per cell.
At 1280 × 900, a 320-pixel CSS box has a 310-pixel scrollport. The measured body
has no horizontal overflow, and focus/selection survive replacement. An inspected
native-select screenshot exposes `Spare 2 of 2:` before the truncated name; full
name visibility is not claimed. Its element crop does not measure the outer ring.

Two read-only contexts retain names and disable measured controls. Two held base
render cases preserve a request's selected document and newer focus, or a newer
text selection. Renaming/removing another weapon preserves the surviving
selector's ID, value and focus. Removing the focused weapon restores the fallback
banner. Native reorder, complete Tab paths and scroll visibility after row removal
are not established; reorder has pure helper coverage only. Held-base callback
restoration has recorded comparisons. Hook/Roll cleanup is source-reviewed in
finally blocks followed by reload, without a complete descriptor audit.

The ordinary regression matrix passes 72 unique cells with 240 partial and 240
full renders, no recorded errors and its documented cleanup comparisons. The
item-label probe reloads both clients and compares original Actors, world Items,
Journals, Scenes, encounter, active/viewed scene, pause, targets, controlled Tokens
and message IDs. No probe fixtures remain. Generated artifacts stay outside Git.

An earlier extended harness incorrectly included Foundry's window Close button
in a record-body bounds assertion. That incomplete run is retained with passing
cleanup; the corrected body-scoped harness passes without a product change.

The stylesheet is byte-identical to `e0c36c3`. The earlier
[driver/focus evidence](driver-input-verification.md) remains separately attributed;
no new ninety-case focus raster run, browser zoom, other browser, human/AT,
overall WCAG certification or complete P3 acceptance follows.

## Identified artifacts

All records below are in the external isolated task runtime. The candidate's
103-file runtime ZIP SHA-256 is
`6c68a9c9b57c2a4d74b6e31dd1be733607eb8855f5ce5005564e453ee8194382`.
Matching source has 338 entries / 317 files, SHA-256
`c61828c29702bf1d4182c1ae19a0a8811fd6ac69e82eeac479528def2065c4f7`.
The probe compares every installed file and 206 served observations.

| Artifact | SHA-256 |
| --- | --- |
| `item-labels-live-e0c36c3-results.json` | `bdd99a2c1135f9ef60e5a5eadd7851a0628a44215e6350801b732ab3f10eb8ef` |
| `item-labels-live-92011f6-results.json` | `f14bd57f24501b9614e7a59e1e076f065d7aa48461b65a229f342593bc7fa4e2` |
| `item-labels-live-92011f6-first-extra-results.json` | `138f0c1c25eea0af4f2cd2462f390a60cd7c59112f766b560d567dd9c636674e` |
| `item-labels-grenade-compatibility.json` | `576726cdf42cdd2535fc5739eee78833bd98ee673669e4fb30ea53f12b600759` |
| `item-labels-spare-92011f6.png` | `0e1dc279e63695451b2bebd48466ae34987bbf112d1e0f57cbc45765f3f5f474` |
| `sheet-matrix-92011f6-results.json` | `92c97f041f87f2274a96a2c8b2beec3cd6af1f75ae7a19d9d9ce5b15695484f6` |
| `matrix-verification-92011f6.json` | `fa476cf412d905f65f65c0e088eabcb7f3a2d27bd09a050f1bb5279c854d7939` |
| `matrix-cleanup-92011f6.json` | `d0adcff3d2804dc1cdbd909f5be79e3e3dcad09c9934e78cdf344fc2cdb70989` |

The original basic twelve-capture pass and both harness versions also remain
retained. Independent review checks bounded source/artifact claims, without
supplying human playtests, assistive-technology observations or source contracts.
