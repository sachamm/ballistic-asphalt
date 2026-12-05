# Independent implementation review: first P0/P1 increments

December 3, 2026. Sacha explicitly authorized independent review agents in the
implementation chat. Three separate read-only reviewers examined the prepared
work, starting from `3439401`, without making source changes. This record is
separate from the original [planning review](team-review.md).

| Reviewer | Reviewed scope | Disposition |
| --- | --- | --- |
| `/root/review_motion_oracle` | Rendered Classic pp. 7, 8, 14, source checksum, all 61 printed phase/ram rows, intermediate speeds and signed-clock boundary | Approved all printed numeric outcomes; qualified 30 interpolated intermediate cases. No whole-procedure or full-Classic certification. |
| `/root/review_engine_and_sheets` | Drafts, async saves, shared movement planning, preview lifecycle, unsupported-version admission and installed-core contracts | Limited engineering approval after corrections; independently reran 41 focused tests and checked the saved live regression results. |
| `/root/review_accessibility` | Template, CSS, conflict choices, selection, observer content and recorded layout results | Limited source/focused-test approval after corrections; no NVDA or human-playtest claim. |

## Findings and corrections

- An edit reverted before submission retained the abandoned draft. Capture now
  processes existing drafts even when the visible value returns to its original.
- A newer edit during an earlier save could be lost or conflict with its own
  acknowledgment. Sheet writes serialize and coalesce the latest local intent;
  pending markers preserve a revert until the acknowledged value is known.
- Canonical cleaning, including trimmed names and no-op updates, could create
  false conflicts. Raw intent and canonical values now have separate roles.
  Already-satisfied no-ops acknowledge safely; unsatisfied canceled saves retain
  drafts and reject closing as successfully saved.
- Concurrent or invalidated previews could create an unreachable graphic or draw
  stale geometry. A generation check suppresses superseded asynchronous results.
- Stock destinations and unrelated pending-operation reset participants were
  missing from version admission. Additional targets, helpers, stored part
  metadata, reset people and affected timed/scene records now check support before
  those workflows mutate state.
- Restoring a caret before assigning the draft value lost its selection. Selection
  restoration now follows all restored control values.
- Armor conflicts named only “Current,” making choices ambiguous. Notices now
  include the fieldset, field, saved value and draft; buttons describe that row.
- Invalid unsubmitted action controls prevented closing an otherwise valid record.
  Close validity now concerns dirty persisted fields only.
- Warning colors failed on the fixed dark banner, especially in light-theme sheets.
  The banner-specific warning color has independently calculated 8.62:1 contrast.
- Observers had no keyboard-readable representation of long disabled notes.
  Plain-text name, resource groups and full wrapping notes now appear outside the
  disabled form controls.

## Live regression evidence

Foundry 14.370, Chromium 159.0.8154.6, disposable GM/player world, task port 30146.
The retained runtime file is `independent-review-live-results.json`.

| Regression | Actual result |
| --- | --- |
| Edit → revert before saving | Original name retained; zero remaining drafts. |
| Delay first save; revert and submit while pending | Original name restored after both acknowledgments; zero drafts. |
| Trimmed canonical no-op | Original name retained; zero drafts and no false conflict. |
| Mid-name draft plus unrelated remote update | Draft retained; selection remained at positions 3–8. |
| Two armor conflicts | Notices distinguished front/current (saved 16, draft 19) and rear/current (saved 15, draft 18). |
| Light-theme active fire warning | Text `rgb(255,180,168)` on banner `rgb(32,41,54)`. |
| Invalid unsubmitted movement distance | Action input remained invalid; record closed successfully. |
| Observer full notes at narrow width | Plain text matched all 5,241 source characters, including final sentinel; focus and PageDown scrolled; no horizontal overflow. |
| Two concurrent preview requests | One completed, one superseded; graphics count 2 → 3 → 2 after clearing. |

These are explicit fixture results, not statistical usability evidence. Remaining
gates include complete Classic enumeration/interpretations, full command recovery,
full performance and permission projections, broader browser/state/localization
coverage, NVDA, human UX rounds and ordinary legal play. Approval of these
increments does not close P0/P1 wholesale, P2–P8, or release acceptance.

## Subsequent control-oracle increment

The source reviewer separately approved all 420 printed p. 10 cells, all 30 band
bounds and all 30 speed modifiers. It confirmed the service's unconditional control
die was a source discrepancy. After correction, the engineering reviewer approved
the requirement/check extraction and conditional dice, independently running
311 rules/oracle/workflow tests. Safe, numeric and automatic-loss branches also
passed actual-roll checks in the disposable world. The source qualifications for
below-five and between-band speeds remain explicit in [the audit](../rule-audit.md).

## Subsequent collision-oracle increment

The source reviewer approved all 484 printed p. 21 factors, all seven p. 19 mass
bands and seven correctly derived mass-extension samples before the production
correction. Six approximate factors differed. Pedestrian modifier ⅕ and vehicle
modifiers above 20 are outside the printed temporary-speed matrix and explicitly
require adjudication. Full collision procedures remain separate audit work.

Engineering review found that an unsupported-factor rejection could still change
handling through the generic equipment refresh. Collision preflight now precedes
that refresh. The regression includes a stale equipment bonus and verifies zero
dice, zero writes and identical participant/setting state. The reviewer approved
the corrected increment and independently reran 321 focused tests successfully.

## Persisted receipt experiment review

The engineering reviewer found and approved corrections for canceled target and
journal updates being treated as successful, unknown journal statuses/structures,
malformed existing receipts, inherited path traversal and replacement of intent
under the same journal identity. Its independent run passed 22 experiment tests;
a subsequent repeated-target case also passes. The retry-counter defect was
explicitly invalidated and the actual six-case measurement rerun with zero
ordinary-retry writes. Real Foundry canceled-update hooks and a final six-case
adapter run passed. See [storage evidence](../receipt-storage-experiment.md).
Approval is limited to P0; it supplies no runtime recovery, CAS, private storage,
cross-document atomicity or cross-reload fencing guarantee.

## Declared data-field audit review

The engineering reviewer approved the read-only installed-schema enumerator and
its explicit exclusions. Independent execution confirmed 249 declared paths and
22 open roots; inspection of the recorded samples confirmed 21 records, 1,389
observations, no missing schema patterns and matching player delivery at each
permission level. Dynamic object semantics, supported write sites, retention,
imports and DOM/AT behavior remain outside this limited approval.

## Selected crash-outcome review

The source reviewer approved selected p. 17–18 numeric categories/follow-ups and
arithmetic, with explicit qualifications for square-to-degree geometry, low
table-two totals and full continuation timing. It confirmed the three reported
discrepancies. Engineering review approved the resulting corrections and legacy
queue preservation; 322 focused tests passed independently. Actual-roll and
fixed-queue probes passed in Foundry 14.370, with their distinction recorded in
[the audit](../rule-audit.md#selected-crash-outcomes). Worst-result, interrupt and
full geometry/recovery certification remain open.

## Braking bookkeeping review

Source review approved printed braking values, declaration/control facts and
single-driver firing contributions. It rejected the proposed immediate physical
crash exception, identified the p. 11/p. 27 gunner ambiguity, and improved the
original-speed probe so its two thresholds differ. Those interpretation domains
stay open; the existing behaviors were retained. Engineering review approved the
effective-difficulty/maneuver bookkeeping and prior-phase reset, independently
passing 320 tests. Actual dry/rain/ABS driver modifiers and the phase reset passed
in the disposable runtime. See [the audit](../rule-audit.md#braking-and-declaration-bookkeeping).

## Authenticated errata baseline review

The source reviewer independently verified the saved publisher product link,
errata revision/checksum and all nine listed corrected passages against the
selected PDF. The armor locator was expanded to pages 48–49. No runtime migration,
full procedure or whole-printing claim follows from this passage agreement.
The same review confirmed p. 15's explicit turning-key fishtail angles, narrowing
the earlier qualification to pose/pivot/grid implementation. It confirmed that
the errata revision resolves neither the braking physical-timing nor gunner
interpretation gap. The raw HTML and retrieval/search record stay external.
Engineering review verified the three artifact hashes, nine unique identifiers,
referenced fixture and continued rejection of Classic runtime admission; no
actionable inconsistency was found in this provenance increment.

## Selected car-construction review

The source reviewer approved the selected numeric rows and derived cases,
independently recalculating the performance and loaded examples. It confirmed
the cargo-spare magazine allocation discrepancy, while requiring fractional
tire-factor values to be labeled unrounded intermediates. Engineering review
approved the correction, independently passing 340 tests plus quantity/turret
allocation checks. The native build/recalculation and separate player reconnect
also passed. See [the audit](../rule-audit.md#selected-car-construction-and-performance)
for source scope, saved-data effects and remaining rounding/family qualifications.

## Selected damage review

Source review approved the bounded armor arithmetic, plain-metal/reflection order,
exterior barrier and single-receiver cage-stage cases. It required qualifications
for odd allocations and unresolved exterior excess, internal layout, protection
and overflow domains. Engineering review approved both collision preflights,
identity/facing admission, preservation of actual dice and the limited caller
scope; 342 tests passed independently. All 583 automated tests and controlled
Foundry GM/player probes passed. These checks do not provide P2 durability or
certify full damage routing. See [the audit](../rule-audit.md#selected-armor-and-internal-damage).

## Packaged sheet matrix and narrow labels

The accessibility reviewer independently inspected both corrected 48-cell data
sets and the final container-query CSS. It confirmed the 320px CSS/310px client
width distinction, notes-specific focus/selection evidence, 160 partial plus 160
full renders per matrix, applicable action values, observer output and absence of
recorded layout errors. It approved the narrow-label correction after its fresh
archive matrix, eight cross-client conflicts, four delayed closes and supplemental
native select/Tab check passed. The inspected corrected screenshot showed readable
stacked labels. Broader variants/states, simultaneous conflicts, browser zoom,
localization, NVDA and human outcomes remain open. See
[packaged sheet verification](../sheet-verification.md) for exact archive identities,
raw evidence, superseded probe setups and claim boundaries.

## Browser movement measurement review

Engineering review approved the gathering/drawing extraction without changing
admission, plan output, generation/scene gates or world effects. It independently
passed 337 focused checks. The full suite passed 584 tests. Review of the browser
harness corrected worktree provenance, active/viewed-scene restoration,
foreground/frame-wait handling and inclusion of preview replacement work before
execution. It approved the explicit reference-viewport correction after the first
valid 764 × 429 run was retained separately.

Both completed datasets contain 5,600 finite nonnegative samples, correct
percentiles, matching GM/owner hashes per fixture and observer rejection. The
reference dataset records visible 1280 × 900 clients throughout. Review required
timer-resolution and cross-run snapshot-identity qualifications: full normalized
snapshots were not retained in these initial runs, so the differing hashes cannot
be attributed to a proven cause. Source fixtures retain their stable checksums.
The accessibility reviewer separately confirmed the new 48-cell sheet dataset's
explicit viewport/visibility and the same bounded render outcomes. See
[the measurement record](../browser-movement-benchmark.md) and
[sheet verification](../sheet-verification.md).

## Native checkbox target review

The accessibility reviewer checked all sixteen direct-label template sites and
approved flexible label targets while preserving native inputs and excluding
checkboxes from the full-width rule. Independent inspection confirmed the exact
archive's 48 target-layout cells, 224 observations, minimum 73.8125 × 44px label
target and compact input widths. GM/owner padding-click and Space updates each
occurred once; a disabled observer input stayed unchanged. Interaction styling
coverage and untested encounter branches remain qualified. The separate general
matrix passed again with no page errors; further GM/owner consecutive Space
checks retained visible focus through saves. See
[the verification record](../sheet-verification.md#native-checkbox-targets).

## Reflex evidence review

The source reviewer approved eighteen selected die/skill/handling-bonus examples
and preserving the distinction between a rolled total and its handling bonus.
It explicitly withheld raw-versus-adjusted timing comparison, exact ties and
complete movement ordering; alternating increments remain discretionary.
Engineering review approved preservation, no-roll/legacy handling and the same
conditional die usage, after correcting presenter arithmetic/component validation.
All 592 tests plus source, installed-core and originality checks passed.

The exact archive's ordinary-dice checks matched the selected numeric cases,
preserved phase state and future/legacy payloads, and delivered matching saved
evidence/chat after an identified non-GM reconnect. Final review confirmed the
post-cleanup readbacks. The initial less-attributed probe remains separate.
Accessibility review approved 72 variant cells and 480 render observations with
explicit viewport/visibility and no recorded regressions. English-only copy,
screen-reader announcements, full movement-order authority and P2 guarantees
remain outside this approval. See [the audit](../rule-audit.md#selected-reflex-evidence).

## Source-scope inventory review

The source reviewer confirmed twelve candidate buckets account for all 64 PDF
indices exactly once, with the expected major boundaries. It required explicit
retention of early map/pursuit mechanics, page-54 trike combat, page-60 general
conversion/refit rules and page-62 map-associated mechanics. Those qualifications
were applied before attaching the map to the existing canonical publication.
Printed labels, cross-referenced procedure identity and unfrozen/incomplete-audit
status remain explicit. The stale external HTML count was refreshed from 68 to
76 overlapping audit entries without changing canonical JSON during rendering.
See [the inventory](../classic-inventory.md); no full-page or denominator signoff
is implied by this structural review.

Engineering review confirmed the index-only path skips ledger/validation writes,
all 46 HTML rows match canonical counts, existing Classic status stays unreviewed,
and the source-scope worksheet matches the canonical candidate. Source review
separately confirmed the literal page-one years and number line, without inferring
physical-printing equivalence.

## First procedure-enumeration batch

Source review checked 30 partial candidate entries and their selected numeric/
choice facts, requiring corrections to wall conversion choices, debris direction,
shoulder authority, novice setup, loaded-record interpretation and missing details.
The simultaneous novice entry wording was corrected as requested. It confirmed
the recorded numeric boundaries and required retaining the p. 15/p. 62 curb
conflict. Grouping, complete contracts, eligible families and the full denominator
remain unresolved. Related procedure references are not silently treated as
implemented or independent counts.

Engineering review approved the structural inventory/checker and its required-check
integration: 30 unfrozen candidates, 23 explicit related-ID gaps, null coverage
counts, pending contracts and empty evidence. This approval supplies no runtime,
release or whole-source admission. See [the inventory](../classic-inventory.md).

## Selected movement and evidence mapping

On December 4, source review approved fourteen further candidate records within
their selected locators and stated limits. It required supporting weather/ABS
locators, aimed-fire wording, original-speed control separated from the unresolved
crash-speed basis, and unsupported-domain rejection labeled as an implementation
admission policy. Pure crash-table fields are separate from workflow composition.
These corrections were applied and independently rechecked.

Engineering review approved the twelve scoped implementation/evidence mappings
and inert reference validation after separating the reflex adapter's module from
its pure helper and attributing restriction retention to workflow tests. The
worksheet has 44 candidates and 21 explicit related-ID gaps. All contracts remain
pending, denominator/full-source flags remain false and coverage counts null.
Existing-file and Markdown-heading checks imply no source or execution approval.

All 592 existing tests, required source checks and external-prose checks passed.
Six isolated in-memory checker probes rejected traversal, absolute paths, missing
headings, missing bounds, unknown evidence kinds and a coverage claim without
changing the worksheet. No gameplay behavior,
live evidence, profile admission or release was changed by this slice.

## Ramplate contact correction

Source review approved twelve ordinary upright-car contact/installation cases and
three even-damage outcomes before production changes. Working status is a supplied
input and refusing malformed rear mounting is implementation policy. It separately
approved the pending umbrella record and source notes: 45 candidates, thirteen
partially mapped, twenty known related-ID gaps and no frozen denominator.

Engineering review approved the pure contact predicate and both participant flags.
Thirty-two focused collision tests passed, including twenty-four mirrored saved
armor cases and no-contact rejection without dice or state changes. Sixteen of
the contact cases reproduced the old flags' incorrect behavior before correction.
All 619 tests, source, installed-core and external-prose checks passed. The new
working predicate does not certify destruction timing, geometry, both-plated
rounding, family eligibility or P2 recovery; arithmetic and historical damage
remain unchanged. See [the audit](../rule-audit.md#selected-ramplate-contact).

Engineering review separately approved the exact `05f2c99` archive's ten live
ordinary-dice observations, identified player reconnect and both-client cleanup.
The completed record distinguishes its inactive-plate distance probe from the
active-plate mocked test, and retains the initial rejected build separately.
Archive identity and all 88 installed file bytes matched; matching source,
checksums and notices passed the release checker. No complete collision,
ordinary-play, accessibility or public-release approval is inferred.

## Timing and maneuver candidate batch

Independent source review approved twenty-four further selected timing, maneuver,
handling and road-condition candidates after tightening four details: perform a
declared skid only if control is retained; distinguish current status from the
next-turn handling-class loss; use D6 specifically for the cited crash-table roll;
and distinguish obstacle contact and qualifying enemy impacts from generic objects
or missed attacks. Numeric bands, angles and choices agreed within their pending
contract scope. Recovery/reflex, banked drift, fire treatment and precise timing
remain open.

Engineering review checked 69 unique candidates, thirteen partial mappings and
twenty explicit related-ID gaps. All twenty-four new records remain unmapped with
empty evidence and pending contracts; earlier evidence mappings stayed unchanged.
Required source and external-prose checks passed. This increment changes the
original specification only; it does not promote a profile, a runtime workflow,
a complete chapter or the unfrozen denominator.

## Action and conflict focus source review

Independent accessibility review established that Foundry's focus capture used
IDs/names absent from action buttons, summaries and generated conflict choices.
The actual prior-archive probe reproduced focus loss on all three. The correction
adds stable action/region identities and defers fallback until conflict rows and
disclosures exist. Review required native `:disabled` semantics for observer
summaries and a key for the read-only region; both were applied and rechecked.
Banner fallback has focus styles in both themes, pending actual visibility checks.

Engineering review checked installed 14.370 lifecycle ordering, complete action
discriminators, dynamic fallback, newer-focus protection and close/render guards.
Both reviewers independently passed thirty focused helper/draft/lifecycle tests.
All 628 tests, source, installed-core and originality checks passed. Exact-archive
keyboard, observer, asynchronous-render and layout probes remain the integration
gate. Persistent save-error recovery, noncanvas targets and magazine feed drafts
remain separate work; no overall accessibility certification is claimed.

The first focus archive (`9530f6c`) passed the original three reproductions and
72-cell matrix but failed the GM native-Space integration gate: Foundry's canvas
keybinding handled a focused summary and changed world pause. An owner diagnostic
opened the disclosure normally. Source review of installed 14.370 confirmed the
supported `data-keyboard-focus` guard; the helper now marks its keyed regions and
banner without replacing native events or changing global bindings. Both reviewers
approved this bounded follow-up and independently passed thirty focused tests.
The earlier archive remains unaccepted as the completed keyboard slice; fresh
archive/native-keyboard and asynchronous checks are required before integration.

The `eb39d6b` archive's native-toggle probe caught the restore helper reopening a
closed disclosure when its summary held focus. A focused summary now preserves
its own disclosure state; hidden outer disclosures can still reveal it. Both
reviewers approved the correction and independently passed thirty-one focused
tests. Fresh archive checks remain required. Probe timing now follows native
events and the original action handler's completion rather than fixed delays.

Engineering review approved the `76872df` raw keyboard/matrix observations and
cleanup. Accessibility review confirmed the recorded behavior but required a
presentation correction: both banner screenshots clipped the top focus outline.
The recommended four-pixel block scroll margin is applied; new exact-archive
screenshots and clipping-bound checks remain required before integration.

## Final packaged focus approval

Both reviewers approved the exact `7975ae8` increment after the final probes.
Native keyboard evidence includes 24 render-focus checks across six role/theme
combinations, six Space toggles, eight completed Enter conflict stages, four
firing variants without firing, and a delayed-render newer-focus check. Both
fallback screenshots show continuous outlines. Their geometry uses a half-pixel
rounding tolerance (top 92.5 versus clip top 93); this is not strict containment.
Selected pixel contrast is locally 9.08:1 dark and 5.77:1 light.

Independent recomputation confirmed all 72 unique matrix cells, 240 partial and
240 full renders, recorded lifecycle preservation, visible 1280 × 900 viewports,
and zero errors, overflow, small buttons or close updates. Both clients restored
the exact encounter, viewed/active scene and pause state, with no probe data;
original Actors and command count stayed unchanged. The first immediate cleanup
readback is retained separately; the fresh completed run uses bounded client
convergence. Matching source, archive checksums and all 89 installed file bytes
were verified. This closes this focus slice's integration gate, with the broader
P0/P3 and human/AT requirements still open. See
[the verification record](../sheet-verification.md#action-disclosure-and-conflict-focus).

## Magazine choice source review

Both reviewers approved a per-item `data-input` key for the still-unnamed magazine
selector. The actual prior-archive probe showed independent local choices resetting
on both render modes without saved-data updates. The first cache archive (`e315fa6`)
then exposed an observer regression before integration: cached primary selection
overrode the observer's newly rendered authoritative extra feed.

The restoration loop now projects cached values only onto native enabled controls.
Both reviewers approved that correction and its discriminating SELECT regression;
native `:disabled` includes inherited fieldset state. Local editable choices and
the existing valid-option check remain unchanged. Thirty-five focused ammunition,
draft, focus and lifecycle cases pass. Exact-archive owner/GM/observer, independent
row choices, removed options, explicit selection and reconnect remain the gate.

## Final packaged magazine approval

Both reviewers approved the exact `4adab95` workflow and final matrix evidence.
GM/owner retained independent choices and focus across twenty renders without
draft writes. Removed options fell back safely. Two completed native Enter commands
changed only the intended selected magazine; closing added no writes and identified
player reconnects showed authoritative saved feeds. Disabled observer controls did
not write and correctly reflected a remote saved-feed update. Working weapons and
the inactive encounter are explicit prepared inputs; two earlier inadmissible
fixture attempts are retained separately.

Independent recomputation confirmed 72 unique matrix cells, 240 partial and 240
full renders, preserved recorded lifecycle state, visible 1280 × 900 viewports and
zero errors, overflow, small buttons or close updates. Both clients restored the
original encounter, viewed/active scene and pause with no probes; original Actors
stayed unchanged. All 89 archive files matched the identified package and source.
This closes the magazine increment's integration gate, without closing broader
P0/P3, recovery, ordinary-play or accessibility requirements. See
[the record](../sheet-verification.md#unsubmitted-magazine-choices).

## Plain-skid source and queue review

Independent source review approved the four fixed vectors before runtime changes:
90 mph, handling minus six, D1 and skill zero require no control die; modifier
arithmetic gives the selected table-one plain skids with only their 2d6
classification. Field omission is an implementation choice. The wheel-loss case
remains adapter characterization; no broader trigger, geometry, timing, physical
continuation or other direction entitlement was promoted.

Engineering review approved the shared plain-skid predicate and both queue sites.
It checked fishtail composition occurs before the predicate, other selector/vault
draw order is unchanged, ForcedReplacement removes obsolete fields on a newly
selected replacement, and retained historical follow-ups keep their direction.
Five new workflow cases failed the old extra-die behavior and now pass. Source
facts/mappings remain partial at 69 candidates and twenty known related-ID gaps.
Independent engineering and source reviewers subsequently approved the exact
`0be7234` archive evidence. Both recalculated the three retained fresh attempts:
one maneuver plain skid, one wheel-loss spin retaining its direction d6, then
one wheel-loss plain skid with no direction. The original evaluator was observed
without replacing dice. The seeded historical queue retained direction through
its executed initial move and saved follow-up; the identified player reconnected
and read that final historical queue plus all four reports. Both clients' exact
encounter/Scene/pause cleanup matched, with original Actors unchanged and no probe
data. Archive identities and hashes agree. All 636 tests and required source,
installed-core and external prose checks pass. This closes the bounded increment's
integration gate without promoting full crash conformance or ordinary-play,
recovery, timing, family or other direction entitlement. See
[the audit](../rule-audit.md#plain-skid-direction-selector).

## Persistent record-save recovery

Independent engineering and accessibility review shaped the bounded controller
increment: capture both preparation/update failures, guard local restore against
queued writes, retain newer edits after older acknowledgments, suppress
quarantined values without trapping close, and filter every local conflict check
to currently permitted fields. Review found and corrected hidden resource
conflicts blocking saves/commands, stale validation attribution, misleading
resolved status and stale recovery text. No gameplay journal or durable draft
storage was added.

The archive gates then found actual regressions before integration. `02942db`
changed ordinary scroll in 48 matrix cells; `a02d748` could lose a newer queued
edit during core part replacement. New focused tests reproduced that raw-control
gap and genuine input during delayed base rendering. Control readiness and early
named projection/capture now protect both; named selection is restored before
the async boundary, action selection after its cached value, and shared input
handling clears old validation. Both independent reviewers approved the final
controller after 47 focused tests, with full source at 651 passing tests plus
source, installed-core and external prose checks.

The `350d406` archive passes four role/theme native cancelled-save retry/restore
cases, forty recovery renders, ordered pending-write/newer-input checks, held-base
native insertion/selection-only checks, core/native validation, ownership loss,
individual field locking and identified player reconnect. Four long-error layout
cases at 320px CSS body width (310px measured client width) pass reflow/target
checks and visible focus after tall-panel removal. Cached equipment-search
selection survives both render modes. The ordinary matrix again passes all
72 unique cells, 240 partial and 240 full renders, with no recorded errors or
failed lifecycle/layout/close conditions. Every workflow and the matrix restores
original Actor/encounter/Scene/pause state on both clients without probe data.
The matching archives and exact installation have identified hashes in
[the verification record](../sheet-verification.md#persistent-record-save-recovery).
Both independent reviewers approved the final `350d406` artifacts and corrected
documentation. Engineering independently recalculated both ZIP hashes and matrix
counts; accessibility reviewed the final palette, focus outlines, tall-panel
layout and stated evidence boundaries. No bounded integration blocker remains.

This is controlled form behavior in an open sheet. Cancelled hooks, a delayed
update wrapper and held rendering are explicit fault fixtures, not network-outage,
AT, ordinary-play or durable command-recovery evidence. The broader light-theme
heading/button contrast found here is addressed by the next increment below;
noncanvas targeting remains known P3 work.

## Heading and button theme contrast

Independent CSS review approved shared record-body button colors and inherited
heading/legend colors without changing native disabled state, dimensions or
handlers. Review required excluding local dark sheets from light ancestor
fallbacks and then caught the exclusion's increased specificity overriding bright
banner warnings. The final exclusion uses zero specificity. Pressed/disabled
text colors were adjusted so all selected button pairs exceed seven to one;
disabled controls keep native behavior and add a dashed border. Color transitions
and inherited focus glow are removed within this scope.

The `3b68fa9` actual archive passes 48 audience/subtype/local/ancestor-theme style
cells, 720 computed button measurements, 100 native state groups, 32 seeded pending
presentations and all 24 fire/destroyed warning instances. Minimum measured text
contrast is 7.70:1; the inner button-border comparison is 4.01:1, and bright banner
warning text is 8.62:1. Enabled native Space gestures produce one intercepted
click each; combined observer and pending disabled samples reject native clicks/focus
and keep their disabled appearance under hover. Eight added GM vehicle/driver cases
isolate ancestor-only disabling with the button's own flag cleared; native
hover/click/focus rejection and disabled styling pass in all theme combinations.
Saved fixture records and chat counts stay unchanged during style gestures. Recovery/conflict/pending
presentations are explicit local fixtures, and the click guard prevents game
command dispatch; these are not new authority or rules-outcome results.

The 72-cell matrix, four real cancelled-save retry/restore cases and four
long-error reflow/tall-panel-removal cases pass again on the same archive.
Original Actor/encounter/Scene/pause state and both body class strings are restored,
with synthetic records, styles and probe globals removed. The evidence record
separates the initial incomplete conflict fixture from the final 32-conflict
fixture and limits the claim to tested headings/buttons. Remaining controls,
browser zoom, forced-colors mode and human/AT evidence stay open. See
[the verification record](../sheet-verification.md#heading-and-button-contrast).
Both independent reviewers approved the final archive, eight inherited-only
fixtures and corrected evidence wording. Engineering independently recalculated
the archive hashes, contrast/count totals and cleanup comparisons. No bounded
integration blocker remains; no overall accessibility certification is inferred.

## Selected movement/contact inventory review

The author prepared 44 additional candidates from original pages 15–24 and
committed the draft as `a52cc54` with author-only status, no mapping/evidence and
no denominator promotion. Independent engineering review deep-compared the prior
69 records, finding their facts and scoped links unchanged. It recomputed 113
unique IDs, thirteen partial mappings and 29 exact related-ID gaps: six earlier
gaps were enumerated while fifteen further dependencies were exposed. New entries
comprise 41 procedure, two umbrella and one representation candidates; those are
unfrozen groupings, not independent-rule denominator units.

The source reviewer recomputed the selected PDF checksum and visually checked
all ten original pages. Review required five narrow corrections: compare DM
rather than raw weight for sideswipe completion; retain the pre-roll travel
direction; qualify the lateral edge-loss trigger as the described skid/fishtail/
drift case; treat prescribed debris placement as bookkeeping rather than a new
location choice; and include pedestrian collision damage as a review obligation.
The final source read approved those selected statements and corrections only.

All 44 new records retain pending complete contracts, unmapped implementation and
empty behavioral/workflow evidence. Exact-twenty-mph ditch handling, water versus
off-road modifier interactions, physical fall/crash/contact timing, geometry,
family eligibility, grouping and full chapter/book enumeration remain open.
Source-fact agreement is not runtime, complete-procedure or denominator approval.
No rule behavior, persisted schema, behavioral fixture or profile availability
changed. The [inventory](../classic-inventory.md) and worksheet retain these limits.

## Selected combat-resolution inventory review

The next author draft, `bc856f1`, adds 43 candidates from pages 25–31 while leaving
the prior 113 records unchanged. Independent structural review confirms 41
procedure, one umbrella and one representation candidates, all unmapped with
pending contracts and empty behavioral/workflow evidence. Seven prior related-ID
gaps are enumerated and 25 further dependencies exposed, giving 47 exact known
gaps across 156 unfrozen entries; thirteen partial mappings remain. The new
combat source-scope reference identifies the existing pages 25–37 bucket without
claiming complete enumeration of that range.

The source reviewer recomputed the PDF checksum and visually checked original
pages 25–31. Four corrections were required: medium laser fire modifier one with
zero burn duration, the white-phosphorus subtype, the cycle side-table’s driver
label, and separate once-per-weapon versus linked-character firing restrictions.
The final read approved the corrected selected source-fact statements only.
Existing runtime medium-laser data was already correct; no implementation was
changed to match the draft or the correction.

All 43 new records remain pending/unmapped. General versus individual grenade
damage, interior passenger/motor descriptions, fire-mechanism overlap/expiration,
firing-arc geometry and the relative-speed oracle remain unresolved obligations.
Source-fact approval is not whole-combat enumeration, complete contracts, family
eligibility, runtime, physical timing or denominator approval. No rule, schema,
behavioral fixture or Classic profile availability changed.

## Noncanvas target chooser and action boundary

Source commits `863dd0a` and `2bfa4d6` add a native scene-target selector shared
with ordinary Foundry targeting. It filters current visible tokens before reading
labels, respects name/secret modes and leaves persistent fields disabled for
observers. Independent source review checked installed 14.370 APIs and privacy,
render/focus, hook cleanup and no-autosave behavior. Accessibility review identified
an important action-boundary issue in the retained first-target handlers. The
correction now requires one eligible target before field submission, freezes its
UUID and revalidates it afterward; ground/dropped paths retain their own admission.
Both reviewers approved the source correction, with 61 focused tests passing.
The full suite passes 698 tests plus source, installed-core and prose checks.

Actual 91-file archive `2bfa4d6` passed four native GM/owner car/character cases,
two observer cases and cross-sheet/partial/full retention. The strengthened draft
fixture establishes a nonempty native-input draft and proves it remains local
during selection. Multiple/hidden/name-policy updates retain focus; literal markup
names stay inert; actual limited vision excludes a distant target. Held submit
and superclass render fixtures prove changed-target refusal and early selection
retention separately. A native non-GM extinguisher action selected through the
chooser rolled an ordinary five, saved nineteen uses and its consumed action,
and survived an identified reconnect. Local targets were empty after reconnect,
which the chooser reflected without claiming durable target persistence.

Four narrow theme/text probes record finite font/help spacing, visible select
focus, forty-four-pixel control height and no horizontal overflow. Native-select
line height remains the recorded platform value, not a fabricated numeric result.
The 72-cell archive regression matrix passed 240 partial plus 240 full lifecycle
renders with no errors/failures and bounded original-state restoration. Initial
empty-draft/unframed-layout and visibility-wait records remain separate from the
final expanded artifact. No runtime fix was needed for those harness corrections.

Engineering independently recalculated package/source hashes and byte-compared
all 91 installed files, recomputed raw matrix totals and checked traces, reconnect,
cleanup and evidence limits. Accessibility independently inspected both large-text
screenshots, raw results and harnesses and confirmed the focused tests and matrix.
Both gave final bounded approval. Only the extinguisher record gained an additional
UI path/live summary link; source facts and 356/14/8 inventory counts remain
unchanged. Complete keyboard/ground/geometry parity, gameplay conformance, dense
performance, human/AT, private delivery and P2/full cockpit acceptance remain open.
See [the verification record](../sheet-verification.md#noncanvas-scene-targets)
for exact archive hashes, artifacts and failure-fixture qualifications.

## Selected vehicle-accessory inventory review

The author draft `a0570c6` adds 22 candidates from original pages 57–59 and extends
existing ramplate/link records. Independent structural review deep-compared the
other 332 prior records, finding them unchanged. It verified ramplate implementation
references, behavioral/workflow evidence and partial status remained identical.
Its changes are source facts/locators, unresolved points, related IDs and review
metadata only. All new entries and the link amendment remain unmapped. Counts
recompute to 356 unique candidates, fourteen partial mappings and eight exact
related-ID gaps: nine earlier IDs enumerated and no new gaps. Only page 59 is added
to the enumeration pass; source scopes are unchanged.

The independent source reviewer recomputed the selected PDF checksum and checked
all 22 additions plus two amendments against original pages 57–59 and retained
supporting statements. Selected prices/masses/spaces, six turret rows, assignments,
nonstacking, ammo/feed rules, protection domains/check bands, timing, aero boundaries
and ramplate/link extensions match within the explicit unresolved limits. Bounded
approval required no additional correction.

All contracts remain pending. Earlier ramplate contact evidence was not promoted
to new construction/lifecycle implementation or workflow coverage. Full equipment
contracts, role/family eligibility, geometry/damage allocation, rounding/timing,
numeric fixtures, chapter/book enumeration, grouping and the denominator remain
open. Required source and external-prose checks pass. No runtime, schema,
behavioral fixture or Classic profile availability changed.

## Selected pedestrian/equipment inventory review

The author draft `5bd457b` adds 43 selected candidates from original pages 43–47
and extends the earlier pedestrian-movement record with pages 43–44. Independent
structural review deep-compared all other 235 records, finding them unchanged,
and verified the exact earlier page-24 fact was retained. New records comprise
41 procedure, one umbrella and one representation candidates. Fourteen prior
related gaps were enumerated and one new dependency exposed, leaving 279 unique
candidates, thirteen unchanged partial mappings and 23 exact related-ID gaps.

The source reviewer recomputed the PDF checksum and checked all selected facts
against original pages 43–47 plus retained page 24. Review required the specific
gas-burner extinguisher category rather than a gasoline-fuel classification, and
removed a spurious oil-threshold uncertainty: eleven applies to subsequent squares.
The final read approved the corrected selected statements only. The separate
finding in existing extinguisher runtime/UI wording requires its own correction
and verification; inventory approval does not validate that command.

All 43 additions and the amendment retain pending contracts, unmapped implementation
and empty behavioral/workflow evidence. The representation identifies nineteen
hand-weapon/grenade entries but includes only selected ordinary values; full
numeric fixtures/catalogue assessment remain open. Geometry/timing, role/family
eligibility, complete chapter/book enumeration and the denominator remain open.
Required source and external-prose checks pass. No runtime, schema, behavioral
fixture or Classic profile availability changed in this inventory pass.

## Selected weapons/effects inventory review

The author draft `6f36906` adds 45 candidates from original pages 31–37 and
extends the existing building-breach record with pages 36–37. Independent
engineering review deep-compared the prior 156 records: the other 155 remain
unchanged. It verified 201 unique candidates, thirteen unchanged partial mappings
and 35 exact related-ID gaps; seventeen prior gaps were enumerated and five new
ones exposed. The additions comprise 43 procedure, one umbrella and one
representation candidates, with grouping still unfrozen.

The independent source reviewer recomputed the selected PDF checksum and checked
all 45 additions plus the amendment against originals 31–37 and retained page 22.
Two corrections were required: preserve vehicle-based adjacent-square triggers
for spikes/mines while leaving the affected spike tire unresolved, and interpret
concussion effects after applying cover modifiers. The final read approved the
corrected selected statements only. Structural review also corrected the batch
range to include its page-31 automatic-fire carryover.

All 46 added/amended entries retain pending contracts, unmapped implementation
and empty behavioral/workflow evidence. Grenade damage precedence/rounding, fuse
timing, affected tire identity, physical geometry, family eligibility and complete
chapter/book enumeration remain open. Required source and external-prose checks
pass. No runtime, schema, behavioral oracle, Classic profile availability or
denominator was promoted by this source-fact inventory increment.

## Selected character/campaign inventory review

The author draft `d57d86d` adds 35 candidates from original pages 38–43.
Independent structural review deep-compared all 201 earlier records, finding
them unchanged. It verified 31 procedure, three umbrella and one representation
candidates, thirteen unchanged partial mappings and preserved unfrozen/full-false/
null-count safeguards. Review replaced a recovery alias with the existing stable
ID, leaving 236 unique candidates and 36 exact related-ID gaps: six prior gaps
were enumerated and seven new dependencies exposed.

The independent source reviewer recomputed the PDF checksum and checked every
selected locator, value, choice and constraint, including all 25 repair-chart
cells, tools/cadence/concurrency, Mechanic training, medical aid and campaign
amounts. Three corrections retained participation in confirmed defeats for ace
milestones, the requirement that a departing vehicle can both move and fire,
and the teammate/friend scope of the listed rescue-award suggestion. The final
read approved those corrected selected statements only.

All 35 additions retain pending contracts, unmapped implementation and empty
behavioral/workflow evidence. Repair versus generic skill-check exceptions,
untrained modifier interpretation, trike/vehicle skills, medical completion time,
campaign authority and transactions, complete enumeration and the denominator
remain open. Required source and external-prose checks pass. No runtime, schema,
behavioral fixture or Classic profile availability changed.

## Portable extinguisher source-category correction

The equipment enumeration exposed a real runtime/prompt error: the harder
portable-extinguisher check was offered for gasoline fire generally, while page 46
names the gas-burner category. Independent source review approved all twelve
die/category expectations before implementation, then approved the literal fixture
and pure helper's bounded domain. Explicit source admission and rejection of
missing/old electric/gasoline labels are implementation policy, not new source
rules. Historical outcomes and persisted fire data are not migrated.

Engineering independently passed 332 pure/gameplay tests, source and installed-core
checks and approved unchanged ownership/queue preflight plus validation before
dice or gameplay writes. The full suite passes 677 tests. Eighteen selected policy
regressions failed against the old command; the failure artifact is retained.

The exact `142f1d3` archive produced four native GM/player seated-occupant commands
with actual dice five/two/four/four, one use and action spent per attempt, and the
correct single ordinary-fire success. Unsupported/missing categories produced no
dice or Actor/Item writes. Recorded player reconnect matched the deliberately
reset state and all seven reports; both-client cleanup preserved original Actors,
encounter, scene and pause state. Independent engineering recomputed package/source
hashes and checked those raw traces and scoped partial mapping.

Accessibility review approved the label/help/native evidence and suggested linking
the help paragraph with `aria-describedby`. Final archive `1b6ce8e` adds only that
runtime association, with a sheet-specific ID. Four fresh native cases produced
five/six/five/three, all correctly unsuccessful. Eight partial/full render checks
retained unique matching help targets; rejection, reconnect and cleanup passed
again. Both engineering and accessibility reviewers approved the final artifact
and evidence wording. The earlier success remains attributed to its original run.

The worksheet has 279 unfrozen candidates, fourteen partial mappings and 23 known
related gaps. Only the extinguisher record gained bounded paths/oracle/mock/live
links; its complete contract remains pending. Prepared seated inputs and target
state do not certify on-foot reach, noncanvas targeting, ordinary play, human/AT,
historical migration or durable P2 recovery. No public release is implied. See
[the audit](../rule-audit.md#portable-extinguisher-fire-source) for exact hashes,
artifacts and limits.

## Selected car construction/service inventory review

The author draft `018e404`, with original salvage-formula wording corrected in
`8e99223`, adds 27 candidates from original pages 48–52. The prose checker flagged
one twelve-word salvage-pricing run in the first draft; the rewritten formula
passes the external-prose check. Independent structural review deep-compared all
279 earlier records, finding them unchanged. It recomputed 306 unique candidates,
fourteen unchanged partial mappings and 19 exact related-ID gaps: seven earlier
gaps enumerated and three new cycle/trike dependencies exposed. The 48–54 source
scope is explicitly broader than this batch’s 48–52 locators.

Independent source review recomputed the selected PDF checksum and checked all
27 records, including nine body rows, six electric power-unit rows, four tire rows
and their modifications, plus selected armor, performance, energy and service
values. Two corrections distinguish every van’s handling reduction from pickups
strictly above 5,500 pounds, and require damage to internal components after
fireproof-armor penetration for the stated internal-fire rule. The existing
van/pickup runtime calculation was already correct. The final read approved the
corrected selected statements only.

All 27 additions retain pending contracts, unmapped implementation and empty
behavioral/workflow evidence. Existing construction fixtures were not remapped
or promoted. Travel-energy formula/range interpretation, rounding stages,
fire-mechanism/layer interaction, role/family eligibility, service/refit workflows,
full chapter/book enumeration and the denominator remain open. Required source
and external-prose checks pass. No engine, schema, behavioral oracle or Classic
profile availability changed in this inventory increment.

## Selected cycle/sidecar/trike inventory review

The author draft `432a77d` adds 17 candidates from original pages 52–54.
Independent structural review deep-compared all 306 earlier records, finding them
unchanged. It recomputed 323 unique candidates, fourteen unchanged partial mappings
and 16 exact related-ID gaps: five earlier gaps enumerated and two new equipment
dependencies exposed. Existing scope definitions remain unchanged; the pass adds
pages 53–54 only, with new locators bounded to 52–54.

The independent source reviewer recomputed the selected PDF checksum and checked
all 17 selected records, including cycle/sidecar frames, five power-unit rows,
four trike bodies and selected construction/equipment/arc rules. One correction
removed an unsupported maximum wheelguard count. One guard is needed per tire;
redundant-guard legality remains unresolved without granting it. The final read
approved the corrected selected statements only.

All additions retain pending contracts, unmapped implementation and empty
behavioral/workflow evidence. Family umbrellas and numeric representations do not
certify full family eligibility/workflows, material/no-top interpretation, jettison
timing, physical geometry, complete numeric fixtures, chapter/book enumeration or
the denominator. Required source and external-prose checks pass. No runtime,
schema, behavioral fixture or Classic profile availability changed.

## Selected vehicle-weapon inventory review

The author draft `66b691f` adds eleven candidates from original pages 55–56.
Independent structural review deep-compared all 323 earlier records, finding them
unchanged, and recomputed 334 unique candidates, fourteen unchanged partial mappings
and seventeen exact related-ID gaps: one previous gap enumerated and two magazine
dependencies exposed. The new armament scope and pass additions cover only 55–56.

Independent source review recomputed the PDF checksum and checked all eleven
selected records. Three corrections retain smoke capacity ten versus paint/oil
twenty-five, distinguish explicitly burst-tagged rockets from the pod’s unstated
tag and classify required weapon disclosure as bookkeeping rather than choice.
The final read approved the corrected statements only. Existing runtime smoke
capacity was already ten; no implementation changed to match the draft correction.

All additions retain pending contracts, unmapped implementation and empty evidence.
Twenty-six base entries plus an infrared option are identified with only selected
numeric values. Full catalogue fixtures, tag inheritance, family eligibility,
geometry/damage/timing, complete contracts, chapter/book enumeration and denominator
remain open. Required source and external-prose checks pass. No runtime, schema,
behavioral fixture or Classic profile availability changed.

## Whole-book discovery reconciliation

Three independent discovery passes visually inspected original PDF pages 1–14,
15–37 and 38–64 with the selected source checksum. Their external record is
`completeness-discovery-2026-12-04.json`. These passes found omitted facts within
existing candidates and identified grouping questions; they did not approve a
full procedure denominator. Setup/timing umbrellas, crash follow-ups, shared
effects, modifier granularity, skills and catalogue representations still need
consistent unit and interaction contracts. No new stable identity was justified
by these selected findings.

Author draft `0f1a07c` extends 26 existing fact sets. Final independent source
review approved the corrected selected facts and locators: fourteen from the
early-page reviewer, seven from the middle-page reviewer and five from the
late-page reviewer. Corrections add the page-seven half-move locator, preserve
bootlegger failure as next-phase timing without certifying crash timing, and
distinguish weapon-metal excess/abrasion from collision absorption/loss.

The former eight dangling references separate into four aliases to existing
records and four typed open source/shared-lifecycle obligations. Recovery,
temporary effects, vehicle-radio operation and personal falls remain open within
their bounded source claims. Alias links neither certify equivalent complete
procedures nor create a universal exit or explosion rule. Independent structural
review confirmed all 356 identities/order and prior implementation/evidence/status
fields unchanged, including fourteen partial mappings. All complete contracts
remain pending; grouping, complete enumeration and the denominator remain open.

The inert metadata checker now validates typed obligations, source/review bounds,
declared references and exact sorted reverse links. It rejects procedure-ID
overlap and procedure self-links. An external isolated fixture check accepted the
current inventory and rejected fourteen deliberately invalid variants, recorded
in `inventory-obligation-check-results.json`. Independent review confirmed that
the checker neither imports linked modules nor executes source material, tests
or live probes. Source and external-prose checks pass. No runtime, schema,
behavioral oracle or Classic profile availability changed in this reconciliation.

## Text movement preview increment

Code `3264493` exposes the shared movement result and invalidation/rejection
feedback beside the existing controls. Source review required name-free planner
rejections, token/origin identity, dynamic admission, generation guards and
controlled-token invalidation. Explicit Clear remains global; automatic close
and input invalidation remain origin-scoped. Final code `eec107d` moves the result
before static help. Both source reviewers approved the bounded implementation.

The exact final 92-file archive, corresponding-source hashes and installed bytes
were independently checked. Native GM/owner tests retain sixteen renders,
name-free rejections, source switching, observer suppression, zero preview dice/
writes/messages and one matching owner commit/reconnect. Four narrow theme/text
cases pass through actual Tab/Space and PageDown reading. Earlier resize-while-
focused setup failures remain explicit; they are not a dynamic-resize success.
Engineering review corrected a held-preview harness wait to observe the original
native handler completing before asserting no late graphic. Earlier unsettled
raw records remain separate. Live outline presence was observed; independent
polygon geometry was not measured. The 72-cell matrix independently recomputed
240 partial plus 240 full renders with no errors/failures and exact recorded
cleanup. See [the scoped evidence](../sheet-verification.md#text-movement-previews).

The source passes 714 automated tests, required source checks, installed-core
validation and the external-prose check. No new rules outcomes, complete movement
contract, full cockpit, P2 recovery, private delivery, human/AT result or release
approval is inferred from this increment.

## Paired-wheel penalty correction

The source reviewer independently checked original pages 9, 15 and 59 and the
selected source checksum. Fourteen static cases and ten single-loss transitions
were approved before production changed. Paired active cases/totals are cross-page
derivations; active suspension's separate on-road bonus is outside the loss
coefficient. The original code failed ten expectations and seven adapter cases;
the external pre-change records remain separate.

Code `43d577a` changes only per-corner penalty precedence and active new-wheel D6
selection. Both source and engineering reviewers approved those bounds. The
separate bare/all-wheels-lost/immobilization and direct-status-loss expressions
remain unchanged without new complete source approval. Engineering checked
equipment toggles and no-repeat deltas, and the distinction between unchanged
stored HC and absolute explicit/initialized-start recalculation. The current
source passes 745 tests, required source/core and external-prose checks.

The exact 92-file archive was installed and tested with native GM wheel controls,
owner synchronization/reconnect, repeated/forbidden-request rejection and an old
HC/recalculation probe. See [the bounded audit](../rule-audit.md#paired-wheel-loss).
Only the existing wheel-loss and active-suspension records gain scoped partial
mapping/evidence, bringing the worksheet to sixteen partial mappings among 356
unfrozen candidates. Four typed obligations and all complete contracts remain
open. No source percentage, full timing/batching/immobilization, general migration,
human/AT result, Classic profile availability or release approval is inferred.

## Recorded ordinary-collision departure mass

Independent source review approved page-19 trip-start retention and the original
4,001-pound / new 4,000-pound workflow fixture before production changed. The
explicit GM boundary, positive whole pounds, public metadata and versioned record
are declared application policies. Vault/fall locators are distinguished and the
vault consumer remains outside this increment.

Engineering review exposed native ObjectField coercion of malformed values and
a held-render listener overwriting sibling draft controls; both were corrected
before code `207adba`. Later review found valid recorded masses bypassed implicit
design admission through the legacy callback. Two regressions failed before
`832b3a5` restored eager read-only admission for both participants before dice.
The final source passes 791 tests, required source/core and external-prose checks.

The final identified 94-file archive includes the guide omitted by the first
archive. Actual GM entry, canceled persistence, ordinary collision, owner denial,
both-participant rejection, native error/draft/keyboard checks and owner reconnect
have separate recorded bounds. The final matrix has 72 unique cells, 240 partial
and 240 full renders with no errors/failures. Earlier harness failures, synthetic
notifications and their corrections remain explicit in the
[scoped evidence](../trip-mass-verification.md). Both clients restore their own
original Actor/state/scene/pause baselines. Only the existing mass-modifier partial
mapping gains evidence; complete contracts, coverage denominator, vault lifecycle,
private delivery, P2, human/AT and full-plan acceptance remain open.

Final independent engineering and accessibility review approved these bounded
archive/evidence statements. Structural comparison confirmed that only the
existing mass-modifier record's implementation and evidence fields changed;
the other 355 records, source facts, identities, statuses and counts are unchanged.

## Raw rules metadata preservation

Independent native-core review identified malformed ObjectField values becoming
supported legacy contexts. The first raw-field implementation fixed that coercion
but review found partial object patches could discard future fields. The final
RawRulesField rejects object patches on unsupported contexts unchanged and delegates
only supported legacy object merges to the native method. Literal dotted keys,
combined resource/metadata failure and explicit replacement are separately tested.
The version-sensitive native hook retains installed-core regression coverage.

Source `c04bdab` passes 832 tests and required source/core/prose checks. Its actual
95-file archive has 36 raw-shape cases/108 installed-service rejections, four
selected owner reconnect shapes and eight unsupported GM/owner keyboard-close
cases. The independent reviewer strengthened Token-attempt tracing and moved
completion behind cleanup/page-error assertions; the final rerun passes both
client baselines. The final normal-sheet matrix has 72 unique cells/480 renders
with no errors/failures and direct cleanup checks. See the
[scoped evidence](../rules-metadata-verification.md) for hashes and earlier harness
failures. Historical coercions, full migrations, writer admission, privacy,
durable recovery, human/AT and complete-plan gates remain open.

Final independent engineering review recomputed the archive, native/matrix and
clean schema-audit results and approved the bounded documentation. No inventory
identity, source-fact, mapping or completion-status promotion occurs here.

## Legacy vault admission and unresolved source contract

Independent original-page review confirmed initial-speed/striking-face instructions
but did not approve an unqualified own-DM ground formula or queue-creation speed as
vault-start speed. The proposed new snapshot calculation was therefore not added.
The original source locator/checksum and remaining obligations are recorded in
[rules sources](../rules-sources.md#vault-audit-boundary); no inventory promotion
follows from these bounded findings.

Instead, code `bc89da3` fixes the confirmed engineering ordering defect. Both
unsupported-design regressions failed before preflight; valid landing/flight
characterizations preserve existing calculation, queue fields and recorded-mass
scope. Independent engineering review approved internal input stability and
nonvault isolation, while retaining the concurrent-edit limitation. The source
passes 836 tests plus required source/core/prose checks. Its exact archive passes
two real owner/GM failed requests with no gameplay attempts/dice, one native
legacy landing, owner reconnect and both-client cleanup. See the
[scoped evidence](../vault-preflight-verification.md). Full vault rules, earlier
caller admission, P2, private delivery and human/AT gates remain open.

Final independent source review approved the source/evidence scope wording.
Independent engineering review approved archive/native evidence and corrected
reconnect wording to the measured Token Y position, without implying full pose
comparison. No inventory fields or procedure statuses changed.

## Movement admission and saved geometry

Eleven initial illegal-move cases exposed handling writes before planner rejection.
Independent engineering review then rejected an early cached-plan draft: spending
the budget during refresh could still move the counter. The final implementation
retains early read-only rejection and the original fresh post-refresh preparation.
Two preparations per admitted commit are intentional; this is not full fencing.

The first native archive `bce2c62` exposed display animation entering geometry:
the saved target was in contact while interpolated properties remained elsewhere.
New source `7facba6` reads saved Token geometry and dimensions and aligns selected
impact/control/drop headings. Independent core/API and source review approved
the bounds, including narrower saved-rotation reading in the wheel fallback.
Two failed divergence regressions and three adapter heading characterizations
support the correction; all 854 tests and required source/core/prose checks pass.

The exact final 95-file archive passes four owner transport rejections, a persisted
refresh callback race, native owner preview/commit equality, owner reload and
both-client cleanup. Earlier failed diagnostics remain separate. The same archive
completes a fresh 5,600-sample browser measurement with recomputed percentiles and
both-client baseline cleanup. See [the scoped evidence](../movement-admission-verification.md).
Default animation is enabled but instantaneous final-sample divergence is not
separately measured. UI matrix/human/AT, complete read sets, all geometry consumers,
network/renderer performance, P2 and source conformance remain open; inventory
counts and complete-contract statuses are unchanged.

Final independent engineering review recomputed native/archive and all benchmark
percentiles, checked both cleanup records and approved the bounded documentation.
No remaining concrete correction was found within this increment's scope.

## Native recovery write-barrier audit

Independent installed-core review traced ordinary document updates and identified
operation timing/database serialization as distinct from expected-state admission.
It also selected public modifyBatch for actual cancellation/exception testing and
flagged its client filtering path before execution. No core source was modified
or copied into the repository.

Two isolated public-data probes retain actual ordinary stale-payload overwrite,
four partial-cancellation batches, four unchanged client-exception cases and a
batch overwriting a target changed after client preflight. Owner reload and both
clients' baseline cleanup pass with no captured page errors. The
[bounded audit](../recovery-write-barriers.md) distinguishes client preparation,
server/crash atomicity, stale intent, update authority and fencing. Neither
ordinary flags/modifiedTime nor the tested batch behavior closes P2. No new
runtime adapter, source rule, mapping, privacy or complete-handoff claim is added.

Final independent engineering review verified the seven installed API hashes,
both native traces and cleanup records, then approved the bounded documentation.

## Recovery experiment encoding admission

Ten initial regressions showed sparse arrays becoming different or unreadable
JSON and unsupported properties/getters/cycles passing or failing incorrectly.
The correction validates finite ordinary data descriptors before copying intent.
Independent engineering review then exposed an inherited custom-array map getter
that could erase effects. Its separate failing regression led to an ordinary-array
prototype guard; final source review approved the scoped encoder with 35 focused
checks passing. The full source passes 866 tests and required source/prose checks.

The committed experiment modules are loaded transiently without changing the
95-file runtime install or registering lifecycle hooks. Sixteen native malformed
save-admission cases reject with zero measured attempts/dice/getter reads and full
probe sources unchanged; a healthy control saves, applies one scalar/receipt and
completes, then survives owner reload. Both client baselines and probe cleanup
pass with no page errors. The [scoped record](../receipt-encoding-verification.md)
pins source hashes, loader transformation and limits. Complete journal schemas,
read sets, fencing, migration, private storage and P2 acceptance remain open.

Final independent engineering review verified the committed/loaded module hashes,
unchanged runtime bytes, native rejection/control/reconnect evidence and cleanup,
then approved the bounded documentation without further correction.

## Shared experimental envelope admission

The proposal was independently reviewed before implementation. Review clarified
nonempty-string input effect IDs during constructor reindexing and the distinction
between generic structural target checks and store-specific authorization/receipts.
The exact-field guard now runs before generic terminal returns or effect access,
and the Foundry adapter retains its additional configured scalar restrictions.
Thirty generic plus six adapter checks add supported controls and malformed
save/load/replay preservation; the full suite passes 902 tests. The initial 23
failed checks are retained separately.

Pinned modules from `2179c88` have transient native evidence without changing the
95-file runtime. Thirty-two cases produce 96 save/load/replay rejections with zero
configured effect-target resolves, measured updates or dice, full probe state
unchanged and unsupported text retained. The healthy control has three updates
and one scalar/receipt, followed by exact-text owner reconnect. Both original
client baselines and cleanup pass with no page errors. See the
[recorded contract evidence](../experiment-journal-envelope.md#recorded-verification).
Generic custom-store status checks remain unit-attributed. Random/command payload
schemas, monotonic status, authority/fencing, private delivery, handoff and P2
acceptance remain open; inventory identities, counts and statuses do not change.

Final independent engineering review verified pinned module hashes and the single
import rewrite, native results and cleanup. Documentation distinguishes automated
admission rejection from preserved raw inspection/export; bounded wording approval
does not promote the experiment into P2 or runtime.

## Store-local receipt and path admission

Seven initial failures exposed unsupported array/configuration shapes being copied,
ignored or reaching a write before rejection. The experiment now checks plain
configuration and ordinary JSON shapes before enumeration/methods/copying; receipt
shape validation also precedes string/uniqueness checks. Independent engineering
review approved the bounds with 79 focused checks; all 910 tests pass alongside
required source/prose checks.

Pinned `1870156` modules have seven native malformed-configuration rejections and
twenty receipt read/write rejections. Four receipt representations are persisted
JSON; six are local working flags and are not promoted to persistence evidence.
Receipt checks resolve the target once per call, then reject with zero measured
updates/dice/getter calls and unchanged probe data. A healthy append retains both
receipt IDs, three normal updates and exact-text owner reconnect. Both client
baselines and cleanup pass. See the
[scoped record](../experiment-journal-envelope.md#store-receipt-and-path-array-validation).
This remains outside the runtime with authenticity, status, fencing, private-store,
handoff and complete P2 contracts open; inventory and conformance claims do not change.

Final independent engineering review checked pinned/loaded hashes, unchanged
runtime bytes, native representation and resolver-count distinctions, healthy
control/reconnect and both cleanup records, then approved the bounded wording.

## Procedure units and bounded grouping pilot

Independent source review approved the proposed operation/lifecycle policy and
eight-group pilot scope, with crash-follow-up wording corrected to avoid settling
roll/physical-effect timing. Review of the structured record also restored the
page-57 ramplate transform locator and a typed page-31 tire-fire eligibility link
beside portable extinguisher use. Inspection/destruction remains separately
allocated and does not invent inspection randomness.

Engineering review supported separate accounting levels, stable candidate IDs,
explicit facets, unresolved owners and provisional/null claim limits. The inert
checker pins policy/inventory/source identities, checks typed references and rejects
completion claims or ownership assignments under this schema. Twenty-eight
focused metadata checks pass; the full suite passes 938 tests, required source
checks pass for six JSON files and 184 modules, and the external prose check passes
for 245 files. No runtime, schema, packaging or release behavior changes.

The 356 original candidate records, sixteen partial mappings, four open obligations,
all source facts, evidence and pending contracts remain byte-for-byte unchanged.
The pilot's eight groups and seventeen facets are review records, not denominator
units or a complete allocation. Final source grouping, duplicate/variant decisions,
complete contracts and denominator signoff remain open.

Final independent source review approved the corrected policy and provisional
facet bounds/locators, and independently matched the policy/inventory hashes.
Final engineering review passed the focused and required checks, matched those
hashes, and confirmed unchanged inventory bytes and source manifest. Both approvals
retain the limits above and grant no final unit or conformance credit.

## Persistent local gameplay feedback

Independent accessibility review selected transient-only command feedback as the
next bounded barrier in existing movement/attack/phase flows. Engineering and
accessibility review approved the explicit uncertainty, partial-effect, timing,
visibility and session boundaries before runtime acceptance. Review corrected a
stale report-open race, a locally missing-GM classification and core read-only
control disabling; twenty new checks bring the full suite to 958 tests.

The first native archive exposed repeated-render scroll drift. The accepted source
seeds escaped status text before core scroll restoration. Both reviewers approved
that correction; the exact `503816a` archive then passes the populated-panel cases
and 72-cell normal-sheet matrix. The [scoped evidence](../action-feedback-verification.md)
records hashes, actual queue/visibility/keyboard/report/phase/reconnect cases,
disclosed attack acceleration, initial failed probes and both original client
cleanup records. Identity/failure/close races remain adapter-attributed where not
measured natively. No recovery, complete accessibility or source-conformance claim
is inferred.

Final independent accessibility and engineering review recomputed the populated
and normal-sheet matrices, matched archive/source/install hashes and confirmed
both original client cleanup records. Engineering review tightened the held-create
wording: it delays the creation call, rather than losing a response after saved
creation. The corrected documentation and bounded UI increment are approved.

## Relevant attack validation and firing names

Independent review scoped validation to existing consumed fields: direct/mixed
aimed attacks use modifiers and selected tire/ground inputs; all-dropped paths
skip them; personal attacks retain their corresponding numeric controls. Review
explicitly preserved fractional modifiers, intentional blank-as-zero and service
authority over geometry, resources and target-dependent limits.

Engineering review reproduced and corrected early typed-value loss, then required
incomplete native entries to remain distinct from intentional blank zero after
replacement. Field-local incomplete flags and changed-key cache updates address
those cases without a whole-form validity gate. Both engineering and accessibility
review approved the bounded source; nineteen new checks bring the full suite to
977 passing tests.

The exact `6511619` archive has eleven native rejection windows, six completed
admission controls, actual incomplete typing, named-draft isolation/close,
contextual names, populated-error narrow rendering and held-base typing evidence.
The [verification record](../attack-inputs-verification.md) separates those from
the normal-sheet matrix, prior failed probe assumptions and pending human/AT,
source-contract and recovery gates. No conformance or complete-accessibility
credit is inferred.

Final independent accessibility and engineering review matched the system/source
archives and 97 installed files, recomputed native guard/positive/layout results
and the full normal-sheet matrix, and confirmed both client cleanup records.
The four retained failed probes match their documented causes. Both reviewers
approved the bounded evidence without further correction; human/AT, recovery
and conformance gates remain open.

## Archive-bound movement benchmark evidence

Engineering review required complete payload/JSON retention, inert validation,
source/archive identity, cache-qualified served-byte checks, cross-audience equality
and typed created-ID links. It also found two cleanup sequencing gaps: postflight
errors could skip baseline observations, and metadata capture could suppress actual
fixture cleanup. The corrected harness collects observations independently while
retaining the original error. Thirty-five new metadata checks bring the full suite
to 1,012 passing tests.

The identified `f821d40` harness has a healthy 5,600-sample run, 388 matching served
files and both original client baselines restored. Wrong-archive, metadata-capture
and postflight client-response probes remain incomplete with their original faults
preserved. Independent engineering review matched artifacts and recomputed every
sample percentile; the independent motion/oracle reviewer replayed all four
retained pairs through exact matching modules, checked fixture membership/order
and distinguished native pixel rounding from intended geometry. See the
[bounded verification](../movement-benchmark-verification.md). No independent
source-rule derivation, private projection, cold-cache, rendering/network or full
P0 acceptance is inferred.

Final independent engineering and motion/oracle review approved the evidence
wording and artifact attribution. Both matched runtime/source identities;
engineering verified the failure probes and statistics, while motion/oracle
independently replayed every retained pair and checked production-order fixture
membership. Required checks pass; broader acceptance limits remain unchanged.

## Complete attack admission before handling refresh

Independent engineering and motion/oracle review approved extracting the original
complete-volley admission checks, discarding the pre-refresh result and preparing
again for execution. Both compared the extracted statements to the original
source and found no rule changes. Twenty-eight checks characterize eighteen
previously mutating rejection windows and ten valid/refresh controls; the full
suite passes 1,040 tests.

The old archive reproduces the handling write on an initially invalid request.
The exact `5299ba3` archive has twelve GM/owner rejection windows with zero measured
gameplay writes/dice and unchanged complete fixture JSON, three admitted controls,
three changes during refresh, owner reload and both original client cleanup
records. The [verification record](../attack-admission-verification.md) retains
the first incomplete Token-readiness probe separately and distinguishes stable
initial rejection from concurrent changes, partial effects and recovery limits.
No new Classic mapping or full admission guarantee is inferred.

Final independent engineering and motion/oracle review matched both archive
hashes, all 97 installed runtime files and 258 corresponding source files.
They recomputed the guard, control and race observations and both original client
cleanup records. Their wording corrections distinguish the reloaded message
status from report-text readback and asserted probe absence from awaited cleanup
actions. The corrected evidence retains those boundaries.

## Live authority and encounter checkpoints

Independent engineering and motion/oracle review required full captured encounter
comparison rather than phase-only checks, fresh requester/current canonical source
admission and a once-only callback in actual first-effect paths. They identified
the additional asynchronous firing gap after preparation and preserved later
volley effects against the command's own pending-damage updates.

Motion/oracle review reproduced omitted-source fallback drift. A private payload
now pins the captured UUID without changing caller input; both reviewers approved
the correction and its two behavioral regressions. Ninety-two new checks bring
the full suite to 1,132 tests; required source and installed-core checks pass.

The exact `c77c3e5` archive has twelve held owner-request windows with no further
gameplay writes/dice after external changes, four healthy linked controls and an
unlinked synthetic Actor refresh/reload control. The old archive reproduces phase
rollback and lost pending damage. The [verification record](../live-action-admission-verification.md)
distinguishes preceding handling/injected writes from unchanged post-release state,
retains the failed Token-association fixture and separates adapter authority cases
from native observations. General read sets, mid-volley effects, handoff, atomicity
and recovery remain open.

Final independent engineering and motion/oracle evidence review matched both
archive hashes, all 97 installed runtime files and 261 corresponding source files.
Both recomputed
all twelve post-release windows, preceding handling/injected writes, four healthy
controls, synthetic/base separation, both reload observations, old failures and
the retained fixture failure. The bounded documentation is approved without
additional source-conformance or durable-recovery credit. Engineering separately
confirmed the old pending entry was replaced, rather than relying only on the
probe's weaker pending-count assertion.

## Explicit vehicle source counter selection

Independent accessibility review identified the silent first-linked-counter
fallback as the next noncanvas barrier. Engineering and accessibility review
approved a local owned/visible chooser, explicit ambiguity, bound synthetic
identity, same-UUID restoration and before/after-save identity validation for the
listed vehicle map actions. Driver and automatic defaults remain separate.

Source review corrected stale availability errors and required shared complete
initial error/status markup. Direct held-preview tests prevent late graphics
after a new choice. Native visual inspection then found duplicate error toasts
covering the selector; both reviewers approved suppressing only already-presented
typed source errors before creation. Other failures still notify. Forty-three
new checks bring the full suite to 1,175 tests.

The corrected `6c79bf6` archive passes six native local state-preservation windows,
exact second-counter preview/move/fire, held saves/rendering, restored source and
scene access, synthetic binding, read-only state, 24 populated-error renders and
the 72-cell normal-sheet matrix. The [verification record](../scene-source-verification.md)
pins source/archive/raw identities, records zero duplicate notification calls,
separates saved edits from rejected gameplay, retains failed probe assumptions
and states both original client cleanup boundaries. No complete accessibility,
recovery or Classic source-contract credit is inferred.

Final independent engineering and accessibility review matched 98 runtime files,
265 corresponding source files and all archive/raw hashes. Both required replacing
the native preview's UUID/frame wait with an exact original-handler completion
barrier. The rerun records completion before checking no late graphic/ready result;
both reviewers recomputed six local windows, 24 populated-error renders and both
cleanup baselines, and approved the unchanged 72-cell matrix. The earlier weaker
probe remains separately attributed. No further bounded correction remains.

## Relevant grenade fields and early action drafts

Independent engineering and accessibility review found an asynchronous gap where
early actions consumed replacement defaults and generic input/change could erase
sibling drafts. Review required early projection/listeners, fresh unavailable-control
handling, SELECT option checks and preservation of text ranges. Follow-up reviews
caught inactive BODY recovery and newer selection-only edits in the same replacement;
all reported cases now have regression tests and bounded source approval.

The unchanged grenade services retain their existing consumed inputs and timer/fuse
behavior. Independent motion/source review approved that boundary. Fifty-five new
checks bring the suite to 1,230; required source, core and prose checks pass.
The [native verification record](../grenade-input-verification.md) identifies the
98-file archive and matching source. It records the old incomplete-coordinate bug,
nine unchanged rejection windows, four genuine controls, two held actions, four
controlled shared lifecycle probes, two native foreign-fault fallbacks and 24
populated-error renders. The source-counter replay and 72-cell normal matrix pass.

Independent accessibility evidence review recomputed the raw hashes and case/matrix
counts, inspected the screenshot and both cleanup baselines, and approved the
bounded claims. Its outline wording correction distinguishes measured input bounds
from unmeasured expanded outline geometry. Actual AT, browser zoom, complete keyboard
flows, human rounds, general command admission and durable recovery remain open.

Final engineering evidence review independently matched the installed 98 runtime
files and all 288 source ZIP entries (267 files) against the identified commit,
recomputed the archive/raw/matrix hashes and verified the old failure and new
case counts. Both reviewers approved the bounded artifact claims and cleanups;
engineering also reran 181 focused tests and the required source check. External
harness failure-cleanup hardening adds no failure-path recovery evidence.

## Speed admission before derived handling

Independent engineering and motion/source review normalized the extracted existing
checks against the prior speed branch and confirmed unchanged effect statements.
They approved synchronous read-only preparation before handling refresh and fresh
local/speed results afterward, preserving valid unchanged targets, overspeed
braking, reverse/full-stop behavior and operation without a Token. Thirty-nine
new characterization cases bring the full suite to 1,269; required source, core
and external prose checks pass.

The [identified-archive record](../speed-admission-verification.md) distinguishes
the old rejected request's derived write from 22 unchanged GM/owner rejection
windows in the corrected archive. Four healthy controls, three post-refresh loss
windows, rebuilt braking after a changed speed/direction, owner reload and both
cleanup baselines have native observations. Pre-release handling/injected writes
are separately attributed. Captured encounter state, the inner control refresh,
later partial effects and complete authority/recovery remain open.

Final independent engineering and motion/source evidence review matched all 98
installed/runtime files and 291 source ZIP entries (270 files) to the commit,
recomputed archive/raw hashes and independently verified 22 rejection windows,
four controls, preceding and post-release race traces, exact tire rolls/outcomes,
owner reload and both cleanup baselines. Both approved the bounded documentation
without new source-rule, live-fencing or recovery credit.

## Explicit speed input and visible associated errors

Independent engineering and accessibility review approved an isolated required
speed group, retained incomplete-entry intent, pre-save admission and current
associated error focus/notification behavior. Native inspection then showed the
focused field with its explanation below fold. Both reviewers approved revealing
the notice then the field, with scoped four-pixel scroll margins for the existing
outline/offset and notification fallback on scroll failure. Twenty-three new
checks bring the full suite to 1,292; required source/core/prose checks pass.

The [final identified-archive record](../speed-input-verification.md) distinguishes
the old incomplete entry's stop/tire effects, six unchanged rejection windows,
literal UI requests versus service legality, movement independence, held rendering,
owner loss and controlled foreign faults. Native Space validates the short-error
field/notice pair and expanded focus ring across 24 narrow renders; controlled tall
text retains the field and notice beginning. Source/grenade replays and the normal
72-cell matrix pass with both cleanups. A retained failed probe had misclassified
expected GM service notices as duplicate local errors; the final measurement
attributes them separately. No actual zoom/AT/human or complete cockpit claim follows.

Final independent engineering and accessibility artifact review matched 98 runtime
files, 293 source ZIP entries (272 files), all five raw/matrix hashes and recorded
case counts. Both confirmed full short-notice/ring visibility, qualified controlled
tall text, service-notification attribution, source/grenade replays and clean matrix
baselines. Their documentation correction records that error text is seeded in
markup while invalid markers are applied during early rendering. No further product
blocker or general accessibility/recovery claim follows.

## Braking classification source boundary

Independent motion/source review reread the canonical Classic originals on
pp. 8–9, 13–15 and 17–18 and the authenticated cached 2015-04-02 errata. It confirmed
optional at-most-one voluntary declaration, required Table 1 classification after
control loss at declared zero speed, and the distinction between further aimed-fire
restrictions and physical crash application. It could not settle the ordinary
braking crash-speed basis, zero-speed physical execution or declaration-phase versus
next-moving-phase timing; T-stop and controlled-skid instructions remain separate.

The existing candidate retains pending complete-contract and partial-mapping
status, with clarified facts and explicit unresolved wear sequencing. Two adapter
cases force failed control during 15/35→0 braking, then assert Table 1 classification
and selected firing metadata without an expected numeric crash total, speed basis,
wear order, physical start or actual firing workflow. The unit pilot refreshes only
its inventory hash. All 356 identities/order and sixteen partial mappings remain;
no enumeration, denominator, runtime or new native credit follows. Full suite:
1,294 tests; required source and prose checks pass.

Final independent source and structural review approved the bounded facts and
mocked-workflow label, recomputed inventory hash
`312def154b4f2d4e7e8816687377938f28e0d6a69edfc7270146ae7dc4dc5034`,
and confirmed only the intended candidate changed, with identities/order/statuses
and prior implementation/live evidence retained. Engineering strengthened the
fixture to require the selected classification itself to own its firing field,
preventing an absent value from passing as propagated undefined. The focused
rerun and required metadata checks pass. No native re-attestation is inferred.

## Consumed movement inputs and local Preview errors

Independent engineering/accessibility review approved the per-kind field map,
retained fractional domains, unused-value normalization and inactive cache/latch
preservation. They required exact initial hint/label/options/limits before core
synchronization, plus fresh local Preview status and fallback when no matching
shared preview exists. Both corrections have focused behavioral cases, including
actual service Preview promises for own/other ready results, held invalid/kind/
newer/close and unchanged game state. Sixty new checks bring the suite to 1,354.

The [identified-archive record](../movement-input-verification.md) retains 23
unchanged GM/owner guard windows, eight actual controls, five completed held
handlers, early rendering actions, 24 error/ring renders and 48 focused-note
renders below seeded long help. Source/grenade/speed replay and the 72-cell normal
matrix pass, with both original cleanups and bounded fault/presentation fallbacks.
Native controls expose three continuous-preview versus integer-pixel saved-pose
differences. They match core serialization and preserve declared expenditure, but
do not pass exact geometry parity; P0 path/contact/hazard normalization remains.

Final independent engineering and accessibility evidence review matched 99 runtime
files, 298 source ZIP entries (277 files), all archive/raw hashes and the recorded
counts. Both recomputed the five exact and three quantized controls, confirmed
original handler completion, seeded text/ring/scroll behavior, notification stages,
shared replays and cleanups, and approved only the stated UI increment. The native
road-latch preparation failure and exact-parity failure remain separately retained.
No complete cockpit, AT/human, source fidelity, fencing or recovery claim follows.

## Scalar Token endpoint projection

Independent engineering/motion source review approved the bounded projection
seam: capture a serializable pixel policy from saved geometry, project the
endpoint before path/contact/oil calculation, verify native scalar cleaning and
validation, then write the prepared patch. Review found two admission gaps:
validation-only field constraints and tiny negative angles that clean to 360 and
then 0. Both now reject before effects, with focused and installed-core checks.
Declared expenditure and base maneuver formulas remain unchanged; 39 new tests
bring the suite to 1,393. Historical unprojected inputs retain version 1 behavior.

The [identified archive evidence](../token-position-verification.md) records eight
exact owner UI endpoints, four GM geometry controls, two native contact-boundary
cases and an oil-boundary calculation. The contact introduced by rounding rejects
with zero writes/dice. All four projected-input benchmark groups retain complete
JSON and 5,600 raw samples; the largest pure p95 is 7.6 ms at 48/400. Inherited
movement UI guards, held handlers and focused error/note renders pass, with both
client baselines restored. Invalid initial test Drawings remain as diagnostics,
not passing evidence.

Independent engineering and motion artifact review matched 101 runtime files, 303 source entries
(282 files), installed/worktree/archive bytes and all recorded hashes. It replayed
the native contact/oil calculations and all four benchmark input/output pairs,
checked source fixture membership and native Token association, recomputed every
sample p50/p95 and all 404 served-file hashes, and matched the evidence table.
Scalar approval does not certify Foundry wall/bounds/region/history constraints,
animation-on parity, other movement paths, geometry races, source oracles,
privacy, recovery or complete P0/P3 gates.

## Saved source geometry consumption checkpoints

Independent engineering and motion review approved the bounded saved-geometry
checkpoints, with 50 new focused cases and 1,443 passing tests. The same captured
primitives feed pose/pixel projection; preparation and ordinary Move/Preview
consumers compare them after their awaits. Fresh captures after handling refresh
remain allowed. Pure formulas and normalized snapshot shape are unchanged; this
does not assert equal IDs or collection ordering across separate benchmark runs.

The [identified archive record](../movement-geometry-verification.md) reproduces an
actual owner request on `d99a8e1` overwriting an acknowledged X=250 with stale
X=150 after final gathering. The new archive rejects 14 direct GM Move cases,
two owner requests and two Preview cases with unchanged post-injection fixture
snapshots and zero observed post-release writes/dice. Early Move has no prior
resolver writes; final Move already has one derived handling write. Two healthy
GM/owner requests and both original cleanups pass. Existing Preview generation
invalidation already supplied a veto; earlier geometry rejection is not a new
native Preview capability.

Independent native artifact review matched all 101 runtime and 306 source entries
(285 files), raw/archive hashes, held-promise/terminal-owner-message completion,
prior/injected/post-release attribution and cleanup. Native coverage is seven
mutable geometry fields at gather boundaries; scene identity and consumer-return
boundaries are focused-adapter evidence only. The full projection regression and
fresh four-group/5,600-sample benchmark also pass independent engineering and
motion artifact review. Both replayed the contact/oil inputs and four retained
version 2 plans, recomputed all sample ranks, table cells and 404 served hashes,
and verified controls/render counts/cleanups. All 42 pure rule modules are
unchanged; cross-archive raw input bytes differ in IDs/order as expected.
No complete read set, change/revert detection, geometry fencing during
Actor writes, native constraint handling, atomicity, recovery, source conformance
or full P0/P3 gate is inferred.

## Ordered participant contribution checkpoints

Independent engineering and motion source review approved the participant
checkpoint increment, with 93 new cases and 1,536 passing tests. Ordered records
retain every UUID occurrence, including missing/destroyed/self skips and
duplicates. Phase/list/canonical-reference and exact derived-entry comparisons
run after gathering and at ordinary consumers, with included metadata graphs
revalidated. Names conservatively participate; notes do not. Conditions are
detached copies, with no freshness guarantee. Pure formulas and normalized
snapshot fields remain unchanged.

The [identified archive record](../movement-participant-verification.md) reproduces
an actual owner stale-order commit on `dcd9fe6`: earlier B was sampled at zero,
became speed 20 while later C was awaited, and the speed-10 source still moved.
The new archive has 13 rejections with zero observed post-release traced update
attempts or dice; Chat receipts are outside that trace. A harmless-note completion,
two healthy GM/owner requests and a fresh handling-refresh control also pass.
Prior HC writes and acknowledged injections are distinguished from the measured
window. Both native cleanups pass. A late chat-cleanup error invalidates the first
run's otherwise-complete JSON as clean evidence; its console/raw diagnostic is
retained. Accepted reruns drain matching fixture chat presentation before deletion
and observe cleanup afterwards, with no runtime chat-fencing claim.

Independent native review matched 101 runtime files, 309 source entries (288
files), raw/archive hashes, actual owner/settled direct promises, the 13 rejections,
controls and cleanup. Native coverage is gathering-boundary vehicle cases;
consumer-return, reference/presence, pedestrian, duplicate and metadata coverage
remain focused-adapter evidence. Earlier global invalidation already vetoed
native Previews. Fresh geometry/projection regressions and all four retained-input
benchmark groups complete with 5,600 samples. Independent engineering and motion
review replayed native contact/oil and all four version 2 benchmark outputs,
recomputed every sample rank and 404 served observations, matched the p95 table,
and verified controls/render counts/cleanups. No uniform speedup is inferred.
No complete
read set, condition freshness, ABA detection, during-write fence, native constraint,
atomicity, recovery, privacy, source-conformance or full P0/P3 claim follows.

## Final prepared local state in the Move write

Independent engineering and motion source review approved the two-line coherence
correction: ordinary Move now uses its final prepared local state for the
replacement base, maneuver maximum and existing trace prefix, matching the state
already used for expenditure. Four new capture-stage characterizations bring the
passing suite to 1,540. Other action paths, pure rules, gathering and Preview are
unchanged. This is not a new freshness or concurrency fence.

The [identified native evidence](../movement-prepared-state-verification.md)
reproduces the old actual-owner result on `1cc172a`: fresh expenditure 1.25 but
acknowledged trace/marker lost and maneuver 2 overwritten with zero. Five actual
GM/owner requests on `e38cdd4` retain native acknowledged fields and trace prefix
across before/initial/refresh/final capture stages, while committing the expected
budget, path and pose with no dice. Both cleanups and bounded chat-presentation
drains pass. Independent artifact review matched 101 runtime files, 312 source
entries (291 files), hashes, acknowledged-update barriers and authenticated
terminal receipts, and independently recomputed the path.

Fresh geometry, participant and projection regressions pass independent
engineering and motion review, including exact rejection/write-window counts,
controls, contact/oil replay, hashes, renders, logs and both cleanups. All five
complete appended paths match independent recomputation. The prior `1cc172a` benchmark retains its exact
archive attribution: its timed paths are unchanged, while this Move write merge
is outside its measurement. No new write-latency or speedup claim is added.
Own-state changes after capture, during-write races, wider read sets, native
constraints, atomicity, recovery and source-conformance/full gates remain open.

## Own normalized movement input checkpoints

Independent engineering and motion review approved the synchronous own frame,
detached expected copy and gathering/ordinary-consumer checks. Strict structural
admission preserves primitive/own-key distinctions without callbacks; the separate
native Item DTO adapter recognizes exact reserved compatibility shapes while
retaining canonical metadata. Installed native checks cover eight Item/embedded
ActiveEffect combinations with zero shim callback calls. This is structural
compatibility, not callback provenance, effect execution or arbitrary native-API
input certification. The suite passes 1,722 tests, including 140 own-input and 42
shim cases. Pure formulas and normalized snapshot fields are unchanged.

The [identified evidence record](../movement-own-input-verification.md) retains
the first archive's failed native preparation and its compatibility diagnosis;
it was corrected before main integration. The in-memory before/after probe is
explicitly not an acknowledged native race. Independent review found its stale
destructured export omitted encounter state; the original artifacts remain
superseded, and a corrected live-export rerun includes Actor/Token/encounter state
with the same outcomes. Snapshot claims are limited to captured documents.

Both reviewers matched the corrected 102-file runtime and 317-entry / 296-file
source archive. Twelve actual native fresh-capture controls, including a disabled
embedded Item effect, retain acknowledged canonical inputs, expected budgets and
Token patches with zero dice. They occur before own capture, not after it. The
four fresh movement regressions pass exact rejection/control/write-window,
contact/oil/path/render/log and both-client cleanup reviews. The new 5,600-sample
benchmark has four matching retained-input replays, recomputed ranks and 408
matching served-file observations; its p95 table is independently checked. No
uniform speedup, native post-capture own-race reproduction, complete read set,
durable revision, during-write fence, native constraint, privacy/recovery/source
conformance, full UX/AT or complete-plan acceptance is implied.

## Normalized movement scene input checkpoints

Independent engineering and motion source review approved the existing obstacle/
effective-zone frame, detached expectation and gathering/ordinary-consumer checks.
All 1,819 tests pass, including 97 new scene cases. Planner fields, inclusion/order
and pure formulas are unchanged. Updated own-input test injection identifies the
source lookup stage once, rather than counting new obstacle verification reads.

The [identified record](../movement-scene-input-verification.md) distinguishes
queued in-memory return-gap rejection from sixteen actual native fresh-before-
capture controls. Both reviewers matched 102 runtime files and 320 source entries
(299 files), reconstructed acknowledged normalized arrays, replayed all sixteen
native plans and the exact old/new adapter comparison, and checked authenticated
requests, budgets/patches/paths, no dice and two-client cleanup. Successful native
controls retain ordinary writes. They are not native post-capture race evidence.

All five fresh regressions pass bounded independent checks. The first geometry
run's two native chat-cleanup page errors remain a failed retained result; task-
only geometry/Token fixture sequencing now records bounded chat settling and a
post-cleanup observation. Accepted reruns are clean, without a runtime chat-fix
claim. The new benchmark has four exact retained-input replays, 5,600 recomputed
sample ranks and 408 matching served-file observations. Higher full-preview p95
values remain reported without an isolated-cost or speedup conclusion.

Normalized equality does not add canonical scene-document identity/revisions,
full hazard/control dependencies, native constraints, ABA/during-write fencing,
atomicity, privacy, recovery, source conformance or complete plan/UX acceptance.

## Bounded exact quantity representation candidate

Independent engineering and motion review clarified constructor grammar/digit
limits, raw versus canonical bounds, symmetric numerator range, return types,
frozen data descriptors and cross-unit equality before implementation. Both then
approved the isolated candidate and its 84 literal boundary/round-trip cases;
all 1,903 tests pass. The motion reviewer rechecked the exact Classic source and
page-19 positive scalar example before implementation. It establishes the chosen
numeric relationship only, without global rounding or fractional mass-band rules.

The [recorded experiment](../exact-quantity-experiment.md) pins source `18d5043`,
326 source entries / 305 files and byte-identical 102-file runtime output. Both
reviewers replayed five complete component cases and recomputed 1,000 measured
batch ranks/fingerprints/hashes. Samples are 1,000-iteration warm Node batches,
not individual-call percentiles or a game-action budget. The precommit dirty
preflight at HEAD `2f5a33b` remains explicitly incomplete, distinct from the
healthy `18d5043` measurement.

Both reviewers checked 28 transient browser result rows and unchanged captured
Actor/current-Scene/encounter/pause/selection snapshots, with no page errors. The
candidate's exact data-URL bytes are source-bound; the optional probe declares
the existing runtime identity rather than freshly fingerprinting served files.
This supplies no installed integration, persistence behavior, universal registry,
legacy conversion, source-wide precision or complete procedure/profile credit.
Keep the candidate outside runtime pending source-specific evaluation.

## Construction precision and departure-mass review links

Independent source review rechecked selected Classic pages 19, 48, 49, 50 and 52
and the source hash. The [bounded reconciliation](../mass-precision-audit.md)
retains page 52's paragraph under Modifying Vehicles, its backward reference and
unresolved original-build applicability/stage/half-tie questions. The 112.5-pound
steel-reinforced solid tire remains an unrounded intermediate. Engineering review
corrected the audit's runtime description: the helper admits fractional Numbers
through thresholds, but ordinary legacy collision fallback receives the rounded
returned aggregate weight; performance currently uses the pre-round total.
Neither path is promoted to source precision approval.

Both reviewers compared the final metadata: exactly five records append
unresolved questions/related IDs/review scope; all IDs/order, known effects,
source locators, implementation/evidence/status and root claims are preserved.
The pilot adds rounding/page 52 to the trip values facet with eight groups,
seventeen facets and all owners null. Counts remain 356/16 partial/4 open/0
undeclared; hashes reconcile and the policy is unchanged. All 1,903 tests and
required source/prose checks pass. The stable metadata and canonical external
pointer record remain distinct from later documentation commits and give no
complete contract, source policy, procedure credit or denominator approval.

## Immutable command-intent binding candidate

Independent engineering and motion review required consistent command-root
budgets across construction/import and synchronous copies of both comparison
operands before either hash starts. The clarified contract also distinguishes
experimental format/profile labels from full production rules versions and
requires exact canonical-text comparison in addition to verified digests. Both
reviewers approved the implementation and 63 focused tests; all 1,966 tests pass.
The 445-byte transport fixture was pinned with separate Node `createHash` before
candidate implementation. It supplies no source-rule or authentication oracle.

The [identified evidence](../command-intent-experiment.md) pins `45f57d5`,
331 source entries / 310 files and byte-identical 102-file runtime output. Both
reviewers replayed sixteen Node cases and matched thirty-two transient browser
rows, independent base/variant digest literals, source fingerprints, six served
observations, unchanged captured baselines and bounded temporary-file cleanup.
The case-function hash is shared logic rather than a whole-harness fingerprint;
raw served rows have status/hash, not retained byte counts/redirect flags. Probe
absence is a bounded observation rather than durable receipt evidence.

Requester and UUID-shaped strings are synthetic bound data. Both reviewers
verified the explicit separation from authenticated hooks, permission checks,
real dependency capture, action execution, persistent duplicate suppression,
immutable storage, write fencing, handoff/recovery, privacy, complete version
semantics and full plan acceptance. Keep the candidate outside runtime until
those production contracts and tests exist.

## Native supplied-ID creation boundaries

Independent engineering and motion reviewers inspected all three task harnesses,
raw records, clean logs and restoration assertions in the
[native creation audit](../native-creation-audit.md). Root JournalEntry creation
can replace an existing ID. Tested embedded single-entry duplicates reject, but
fresh duplicate IDs within one batch return two entries with one saved child.
Deletion permits reuse; replacing the root parent empties its exposed page
collection and permits the former page ID to be created again. No physical
sublevel purge claim follows.

The final probe uses two distinct authenticated role-4 users and holds both
original client `_preCreate` methods after their non-false results, before
release. Later hooks and checks still follow. Reviewers retain the distinction from
simultaneous server critical-section execution and the immediate empty-parent
snapshot from the later serialized replacement object. Cleanup comparisons
retain their recorded scope, including User IDs/names/roles rather than complete
User/credential equality. The earlier single-create cancellation wrapper does
not establish native null/array semantics. These observations constrain future
storage design without selecting production recovery or closing P0/P1/P2.

## Replay receipt-prefix and target-value inspection

Both independent reviewers checked the literal four-prefix A/B/A fixture before
implementation. The hash/absence record and five old-replayer counterexamples
remain separate from source-derived game oracles. They then approved the pure
inspector and nonterminal integration: exact effect-target records, unique/right-
target known markers, a global prefix and the value reached by that prefix on
every target. Opaque unrelated markers remain outside the ambiguous legacy
namespace. Frozen results describe consistency rather than permission to resume.

The [recorded comparison](../replay-state-inspection.md) identifies source
`16a8853`, 57 new focused tests and 2,023 passing tests. Existing terminal/ordinary
recovery gates precede target reads; fresh suffix checks advance acknowledged
own receipts and stop on changed history. Journal pause failures escape once.
Independent enumeration additionally checked 768 marker/value combinations.
Sequential snapshots, later acknowledged-target drift, generic-store response
assumptions and erased-history rollback remain explicit limits.

Native comparisons use unmodified transient modules and actual GM/owner document
APIs for five negative states plus four prefix controls per audience/version.
Candidate conflicts preserve exact Actor/embedded-Item sources with zero target
write calls; journal status saves remain expected. Prefix controls complete only
their suffixes. Full Actor sources and journal text agree with retained results
after both reloads; full Actor/Journal sources agree between clients. Original-
state checks pass. The first harness's unsupported HTTP call and interrupted cleanup
remain incomplete evidence, with a separate manual-removal/later-absence record.
No held native race, network fault, storage immutability, fencing, privacy or
production-recovery acceptance follows. Runtime archive bytes are unchanged.

## Driver input intent and visible keyboard focus

Independent accessibility and engineering review identified running-speed blank
coercion and unfinished exit entries becoming automatic-placement intent. Both
approved relevant-only numeric admission, explicit zero, genuinely blank paired
automatic placement, retained unused drafts and quiet-error guards. The
[recorded verification](../driver-input-verification.md) adds 27 focused tests;
all 2,050 tests and required source/core checks pass. Actual keyboard captures
cancel fixture request creation, establishing UI admission and payload formation
without executing game commands or supplying source-rule outcomes.

Visual review challenged an outline-width-only assertion. Native measurement
found transparent initial focus. The inherited core transition is removed; a
two-tone candidate then underwent stricter pixel and clearance checks. Its
conservative raster deficits and fractional scroll clipping remain diagnostic
evidence, not formal conformance failures. Larger bands exposed a measured label
overlap; the final source adds gap and scroll buffers without lowering contrast
or area thresholds. Existing resource tracks and checkbox flex behavior remain.

Both reviewers approved final source/archive attribution and independently
checked ninety focus pairs/180 PNG hashes, stable immediate/settled styles,
strict clipping/label/neighbor clearance, forty-eight narrow error renders,
twenty rejected input windows, twelve canceled payload controls, pace transitions
and held action/close evidence. Forced-color remapping, programmatic keyboard-
modality focus, temporary banner tabindex and measured-surface limitations remain
explicit. The two-color palette is no general all-background or WCAG guarantee.

The final ordinary 72-cell matrix and populated sixteen-cell/48-observation
matrix have independent checks. Long magazine/link/seat/checkbox controls retain
drafts and resource-column behavior without measured overflow or source changes.
The new selector can stack formerly inline labels; this layout change is not
hidden behind an unchanged-dimensions claim. Recorded restoration passes. Earlier
incomplete cleanup and measurement harnesses, separate repair and superseded
small-viewport evidence stay retained. Full sequential keyboard, AT/human rounds,
complete P3, source conformance and durable recovery remain open.

## Contextual weapon and spare names

Independent engineering and accessibility review approved the view helper and
scoped template wiring, including normalized/fallback visible names, duplicate
ordinals, literal generated-label collisions and ordinal-first long spare options.
Document IDs, eligibility and routing attributes remain unchanged. The thirteen
new helper tests bring the suite to 2,063 passing tests. String uniqueness is
bounded to each supplied collection, without a universal page/spoken-name claim.

The [native comparison](../item-labels-verification.md) distinguishes eight
GM/owner setup/encounter naming frames and thirteen canceled correct-ID payloads
from actual gameplay. Additional long-layout, read-only, held-render and
rename/removal cases use the owner only. Native reorder remains untested; the
surviving-control identity checks do not establish disappearing-spare safety.
The inspected screenshot shows the spare ordinal before truncation, without
claiming full-name visibility or focus-ring measurement. The ordinary 72-cell
matrix and cleanup pass. Earlier incomplete body/header bounds evidence remains
retained as a corrected harness issue. Existing grenade arrays match before/after.
Component actions, sequential keyboard, human/AT and complete P3 remain open.

## Explicit reload choices and focused text scrolling

Independent engineering and accessibility review confirmed native spare-ID
substitution when the selected clip became empty/incompatible. Both approved an
explicit blank choice, lost-ID cache clearing, current display-list admission
before saving and a pinned payload. They identified and approved corrections for
empty initial error markup and stale DOM choices returning without new input.
Errors/associations now seed before core part restoration; invalid current choices
clear while different valid choices survive stale payload rejection.

The [native verification](../reload-choice-verification.md) additionally exposed
focused notes losing internal scroll despite stable body/focus/caret geometry.
The reviewed correction captures finite text offsets and restores them after
selection under the existing consumption/newer-focus guards. Twenty-six new
lifecycle tests bring the suite to 2,089 passing tests. Native checks distinguish
twenty canceled payload captures, twelve no-request rejection windows, thirty-two
narrow retained-error notes renders and two held newer-scroll cases from gameplay.
Initial HTML, read-only hiding, measured envelope/notice visibility and restoration
have retained observations; horizontal text scrolling remains unit-only. Earlier
incomplete harness/fixture diagnostics and the actual scroll failure are preserved.
Full keyboard/AT/human, post-save fencing, source and recovery gates remain open.

## Native movement constraints before allowance

Independent native-motion and engineering review traced installed 14.370's
default API movement, including private Region splitting, inferred straight
chord, action defaults and origin/history bridge. Both approved a bounded guard
that rejects constrained/changed native endpoints before initial handling refresh
and ordinary allowance writes, with separate preparation/Preview checks. Review
identified and corrected level membership, native shape/integer source admission,
strict Region counts and returned-origin checks. Forty-seven focused adapter
tests bring the passing suite to 2,136; native-shaped stubs are explicitly separate
from the installed-core evidence.

The [verification record](../native-movement-verification.md) preserves actual
GM/owner old wall/bounds endpoint mismatches and initial candidate refusals,
Preview, post-refresh wall changes and consecutive valid requests. All native
Regions, history, this Token's started core combat, pending movement and unsupported Token/action contexts
are deliberately excluded. Public query callbacks/global overrides, later native
hooks and the post-Actor-await gap remain outside the guarantee. The candidate
does not trim movement, bypass native constraints or provide rollback.

Artifact review caught a broad harness replacement that corrupted encounter
history instead of the standalone query options; the diagnostic is retained and
the corrected fixture reruns. The expanded native-hook patch assertion has its
own retained diagnostic. Fresh 5,600-sample performance evidence includes the new
queries in full Preview; old timings are not relabeled. Scoped cleanup is not a
full Scene metadata or native descriptor audit. No full parity, rule-source,
human/AT, privacy or recovery acceptance follows.

## Inert annotation Region compatibility

Independent motion and engineering review approved a narrow relaxation of the
all-Region refusal: stock current-scene documents with no prepared/persisted
behaviors, attachments or restrictions, null shape constraints and an empty Token
attachment Set. Ordinary membership remains distinct. Instance method replacements
refuse before invocation; global provider authenticity and later writes remain
outside the assurance. Twenty-six new adapter tests bring the passing suite to
2,162. Installed review confirms zero behavior loops add no checkpoint/effect,
while native containment still changes. Restricted geometry is excluded because
moving light sources can cause additional constraint work/writes.

The [native record](../inert-regions-verification.md) distinguishes sixteen
accepted annotation moves, six unsupported controls, both-client membership and
sixteen owner-only reloads. Region DTOs remain unchanged. Fourteen separate
Preview windows retain captured sources and expected graphics/status/pose, without
separate per-window attempt/dice counters. The eight shared base cases are repeat
controls. A missing-level restricted fixture remains an incomplete diagnostic;
the corrected fixture passes. Targeted warm preparation adds 1,200 samples across
0/10/100 annotation Regions; a separate standard run refreshes 5,600 samples.
These are source-bound measurements, not isolated-cost or speedup evidence.
Cleanup, package notices, raw metadata cases and absent broader guarantees retain
their stated scope; full Region automation, parity, privacy and recovery stay open.

## Unknown commands before handling refresh

Independent engineering and accessibility review approved exact recognition of
the eleven remaining encounter actions before shared preparation. Earlier
handlers return; ownership/rules validation remains earlier. Unknown requests no
longer refresh stale handling before their error. Strict name membership and a
generic nonstring error avoid prototype lookup/coercion without claiming a
general request-data sandbox. Twenty-five additional tests bring the suite to
2,187 passing tests.

The [native comparison](../unknown-command-verification.md) retains four baseline
requests with an unwanted derived Actor write, fourteen candidate unknown-name
refusals with exact fixture source equality/zero traced target updates or GM
service rolls, and two healthy movement controls with expected updates. These are
actual authenticated requester/GM-resolution observations; ChatMessage effects
remain expected. Component-only nonstring cases, scoped restoration, unchanged
timed functions and absent keyboard/AT/complete payload/recovery guarantees are
explicit. Both reviewers approved source and bounded native evidence.

## Hazard bounds and movement-waiver permission

Independent engineering and accessibility review approved moving existing hazard
scalar bounds and GM-waiver permission checks ahead of shared handling refresh.
Encounter/phase priority and original post-refresh consumer checks remain.
Twenty-six focused cases bring the passing suite to 2,213. Working payload or
requester-flag changes are adapter observations, not canonical User/handoff proof.

The [native evidence](../phase-preflight-verification.md) retains five baseline
failures with an unwanted derived Actor update and a healthy GM control.
Eleven candidate refusals retain exact fixture sources and zero traced target
updates or GM service rolls; a GM waiver and two explicit zero hazards remain
healthy. Their two Actor pre-update attempts per control are not promoted to
physical database-write counts. Actual identities, role assertions and scoped
restoration pass. UI coercion, other known actions, late writes, complete command
schemas, privacy, rules/AT and durable recovery remain separate gates.

## Explicit hazard difficulty intent

Engineering and accessibility source review approved required, action-scoped
hazard validation and seeded errors. Sixteen additional tests bring the passing
suite to 2,229. The [packaged comparison](../hazard-input-verification.md) retains
four baseline blank/unfinished zero substitutions, fourteen instrumented local
refusals and six explicit 0/1/20 controls. Unrelated actions, error layout,
replacement text state, newer drafts, close and actual owner-loss behavior have
bounded evidence; the ordinary 72-cell matrix passes. One-pixel observed body/top
displacement and a nonexistent magazine option explain retained harness diagnostics.
CSS, source-rule conformance, late dependency guarantees and human/AT gates are
unchanged.

## Local outstanding-write accounting

Independent source review found and corrected a decorated-native-Promise
assimilation gap before commit. Both reviewers approved the fresh wrapper and
22 focused cases; the full suite passes 2,251 tests. The candidate remains outside
runtime registration and packaging. The [native record](../local-write-drain.md)
distinguishes callback fulfillment from persistence, and local promise settlement
from global quiescence: eight direct document cases, sixteen target reload
observations, explicit callback restoration and scoped baseline cleanup.
Durable uncertainty, other writers, handoff, private storage and production
recovery remain unimplemented by this helper.

## Point-based skill advancement settlement contract

Independent source review approved a complete bounded settlement operation from
Classic pages 38–39 and 41–42, with creation, Mechanic learning and awards retained
as separate obligations. The [review record](../skill-advancement-contract-review.md)
freezes thirteen cost rows, six deliberate allocations and six source-context
refusals before a new planner. Engineering additionally checked a separate full
acquisition accounting case and thirteen policy refusals. Training attestation,
outstanding-cost settlement and whole-count admission are explicit application
policy. No alpha code, inventory status, denominator or runtime profile changes.

## Exact point-based advancement planner

Source, engineering and accessibility review approved the unused pure candidate
and 77 focused tests, including frozen b4 source/policy expectations and deterministic
field ordering. The [actual-archive component replay](../skill-advancement-planner.md)
checks 42 distinct inputs in Node/GM/owner, exact serialized agreement and unchanged
captured world baselines. No mutation-attempt instrumentation or saved settlement
is implied. The suite passes 2,328 tests. Authority/training provenance, field-level
UI, legacy conversion, document/readset binding, global numeric registry and
recovery remain separate; inventory statuses and denominators are unchanged.

## Synthetic skill-settlement receipts

Engineering and accessibility review approved the outside-runtime wrapper and
nine focused cases; all 2,337 tests pass. The [native record](../skill-settlement-receipt.md)
retains five synthetic public Actor-note/Journal pairs and twenty two-document
client reload frames. Ordinary retries preserve recorded uncertainty; explicit
reconciliation writes only missing-receipt targets and leaves the conflict
blocked. Cancellation hook counts are distinguished from update calls. Separate
supervisor process/file-order evidence supports the controlled restart claim;
the native harness alone records two phases. No real campaign schema, source
profile, authority, private storage, crash atomicity, barrier/fencing, human/AT or
production recovery gate is promoted.

## Completed Mechanic learning stage contract

Final independent source review checked original Classic pages 38, 39, 41 and 42
against the selected PDF checksum. The [bounded review](../mechanic-stage-contract-review.md)
freezes four additional-period/rate/derived-total rows before a new planner.
Engineering/semantic review also checks four cash outcomes and eighteen separate
application review contexts. Completion-time income, actual-interval attestation,
net-expense accounting and representation limits remain application policy;
creation and continuing +3 employment remain distinct obligations. No code,
workflow, inventory status, numeric registry or profile promotion follows.

## Shared exact-dollar settlement arithmetic

Independent engineering and semantic review approved the shared canonical dollar
helper and ordinary-candidate extraction. Forty-six new tests bring the passing
suite to 2,383; all prior ordinary and synthetic receipt tests remain. The
[actual-archive replay](../dollar-text-verification.md) checks twenty-two money
vectors and forty-two ordinary vectors in Node/GM/owner, plus exact prior-artifact
ordinary plan/error-code agreement. Result reduction precedes positive-credit
bound checks. Separate parent/child baseline scopes and absent mutation counters
are explicit. No legacy campaign, global registry, Mechanic planner, UI or
recovery activation follows; inventory source-fact counts and statuses remain unchanged.

## Pure completed Mechanic stage planner

Engineering and semantic review approve the unused candidate and forty-one new
cases against frozen source/policy expectations. The full suite passes 2,424.
The [actual-archive component record](../mechanic-stage-planner.md) checks thirty-two
unique inputs across Node/GM/owner, including history refusals, refusal field identifiers
and positive-credit limits, with the ordinary/money controls retained. Distinct
baseline scopes, absent attempt instrumentation and source-projection versus
full-plan characterization are explicit. Actor/work-history authority, overlap
and duplicate detection, exact storage, conversion, UI and recovery remain open;
no inventory source-fact count, status, denominator or profile is promoted.

## Paused public campaign snapshot candidate

Engineering and semantic review approved the exact record/codec after correcting
negative-zero metadata normalization. Twenty tests bring the suite to 2,444.
The [native record](../campaign-state-verification.md) retains one actual owner
request and server error acknowledgment, complete unchanged Journal readback,
allowed Actor/storage separation, GM declaration, four untouched unsupported
raw records and sixteen paired-document reload frames. Configured ownership,
public delivery, explicit creation versus admission, binding consistency and
paused-data versus write-barrier limits stay distinct. No actual campaign
registry/authority, source profile, migration, privacy, UI or recovery activation
is promoted.

## Declared public work register

Engineering and semantic reviewers approved the prepared retained baseline,
seven interval cases and ten registration boundaries before implementation.
Both approved the candidate source and independently passed 47 work/snapshot
tests; engineering additionally checked 400 generated overlap histories against
an independent all-pairs predicate. Twenty-seven new tests bring the full suite
to 2,471. The [native record](../campaign-work-verification.md) checks seventeen
prepared cases across Node/GM/owner, twenty full work-register reload frames,
raw-history preservation and original-world cleanup, plus prior snapshot and
configured-permission regressions on the exact archive. Issuer metadata, actual
chronology, source eligibility, trusted selection, settlement transitions,
cross-writer atomicity and durable recovery remain separate open obligations.

## Paused settlement intent and receipt chain

Engineering and semantic review approved the literal initial/pending/committed
fixtures and sixteen operation / nine chain boundaries before implementation.
Both approved source; independent checks retain exact typed-plan admission,
full-chain validation before matching, safe revisions, four-stage capacity and
unrelated-pending preservation. Thirty-two new tests bring the suite to 2,503.
The [actual-archive record](../campaign-settlement-verification.md) covers eight
cross-engine component vectors, three separate Journal scenarios, thirty-two
reload frames, three exact refused raw records and complete cleanup, with prior
snapshot/work regressions retained. Post-response synthetic exception is distinct
from actual lost acknowledgment; one complete payload is distinct from CAS,
disk durability, all-writer fencing or production recovery. Public declared
history, current Actor authority and remaining source/UI/AT gates stay explicit.

## Registry-pointer native permission audit

Engineering and semantic review checked five permission expectations against
installed core before probing. The [native audit](../registry-selection-audit.md)
records five scoped authenticated requests/acknowledgments, nine three-client
read frames, public delivery and eighteen-field original-world cleanup. A
temporary role-1 settings delegate can edit the ordinary world Setting but is
denied another inactive GM User's flag. Existing permissions are preserved;
assistant-GM and self-User flag limits prevent a universal full-GM-only claim.
Trusted selector/adoption, history authentication and writer fencing remain open.

## Delegated creation and replacement boundary

The prepared read-only selector contract has independent engineering/semantic
review (seventeen codec / thirty-six selection cases), with no implementation or
authority claim. Adjacent writer-origin review prompted the
[native create/update/delete audit](../registry-writer-audit.md): the role-1 Journal
creator replaces a GM Journal despite update/delete denial, while its stored
ownership passes the proposed read guard. No active authority was built on that
assumption. Four server denials, the successful replacement, six read frames and
both eighteen-field cleanup comparisons remain separate observations. Preserved
partial/readiness diagnostics are excluded from the accepted matrix. Storage
selection must account for creation/replacement before authority activation;
private storage, CAS, all-writer fencing and production recovery remain open.

## Public User-store candidate

Engineering and semantic review approved complete literal roots, thirty-six
operation boundaries and four exact text-headroom fixtures before implementation.
Both approved the pure source; forty-six new tests bring the suite to 2,549.
The [native record](../campaign-user-store-verification.md) compares fifteen
component inputs, three small User flag scenarios, exact-limit storage and four
preserved unsupported raw states in forty-four client read frames. Both
twenty-field cleanup scopes pass. Inactive other-GM User storage experiments
remain separate from actual controller selection, native writing/admission,
User lifecycle/history authentication, active authority, fencing, recovery and
human/AT acceptance. Existing Actor services remain active.

## Read-only native User-store selection

Engineering and semantic review approved fifty-one prepared cases and the three
valid 1/2/0-Actor roots, then independently approved source. Fifty-four tests bring
the suite to 2,603. The [native record](../campaign-user-selection-verification.md)
retains twenty-one zero-write windows, six client read frames, complete-store
identity/type guards, changed/restored dependencies and explicit reselection.
The original encounter value is restored; its native Setting modified-time change
is separately recorded rather than hidden behind a full-source restoration claim.
Administrative choice origin, limited readset, local socket/reference observation,
lifecycle/history and actual authority/recovery remain distinct gates.

## Bounded local native User-store writer

Engineering and semantic review approved thirty-five prepared writer cases and
seven expected-text advancement cases, then separately approved implementation.
Forty-four new tests bring the suite to 2,647. The
[native record](../campaign-user-writer-verification.md) retains nine scenarios,
eighteen paired read states, exact-archive/source identities and both twenty-field
cleanup comparisons with an explicit encounter Setting modified-time exception.
Prepared-harness review fixed reload-sensitive fixture tracking and failure-path
callback cleanup before execution. The retained initial diagnostic separately
exposes a setup-call measurement error; source did not require a product fix.
Native acknowledgment, permanent uncertainty closure and held local drains remain
bounded observations, separate from authority, CAS/fencing, durable recovery and
human/AT acceptance.

## Read-only campaign record review

Engineering and semantic review approved the read/UI policy and source. Review
reproduced and corrected stale exports during a held base render, same-target
focus loss, asynchronous access failure, unavailable selected accounts and noisy
typing announcements. Seventy new tests bring the suite to 2,717. The
[native record](../campaign-review-verification.md) retains forty-eight zero-write
windows, eleven exact downloads, sixteen layout cells and strict original-world
cleanup. Expanded native sampling corrected field contrast, raw-label ring
clearance and light definition-list colors before acceptance. Both reviewers
independently verified final artifacts and contrast bounds; failed/intermediate
observations remain separate. App-theme/forced-text measurements and a natively
dismissed core resolution notice do not supply global accessibility, whole-Foundry
320px, browser zoom, complete Tab, human or AT acceptance. No writer activation,
authority conversion or recovery-barrier claim follows from this read-only tool.

## Active campaign route audit and Mechanic read consolidation

Engineering and semantic reviewers independently checked the
[bounded route map](../campaign-authority-routes.md): personal Driver resources,
vehicle service budgets, first-aid skill awards, indirect combat/movement skill
readers and separate debit/Item effects. They approved three in-place Mechanic
resolver calls, including nullish defaults and pre-dice skill/post-dice wound
timing. Ten independent value checks, existing targeted regressions and the full
2,717 tests pass. No rule outcome, Actor authority, persistence boundary, complete
writer-origin audit or recovery capability is promoted by this consolidation.

## Canonical declared campaign request identity

Engineering and semantic reviewers approved the prepared closed-data contract,
logical key and twelve independent digest literals, then separately approved the
implementation. Review corrected a namespace case that had only exercised a
foreign subject. Sixty-one focused tests and independent descriptor/malformed-data
probes pass. The [native component record](../campaign-request-verification.md)
retains thirty-five agreeing Node/GM/owner vectors, zero observed native writes
and strict twenty-field original-world comparisons in both clients. The declared
binding remains separate from authenticated admission, new-version persistence,
writer activation, historical provenance, recovery and human/AT acceptance.

## Identity-retaining campaign command store

Engineering and semantic reviewers approved the versioned contract and frozen
fixtures before implementation, then approved source separately. Sixty-one cases,
three full canonical texts and seventy independent hashes cover immutable original
preconditions, separate commit guards, store-wide bare-ID collisions, total-envelope
headroom and the sixty-fourth action. Sixty-four focused tests and independent
rehashed-order/held-commit mutation probes pass. The
[native record](../campaign-command-store-verification.md) retains thirty-one
Node/GM/owner component vectors, zero measured writes and strict original-world
cleanup. Harness review corrected adapted error literals before execution.
Structural hash syntax remains distinct from verified service admission, and
both remain separate from authenticated durable command admission, native storage,
adoption/conversion, archival deduplication, recovery and human/AT acceptance.

## Verified native campaign selection after hashing

Engineering and semantic reviewers approved eighty-four cases/five full text
literals before source and separately approved the implementation/extraction.
Eighty-eight new tests plus ninety-eight existing v1 selector/writer tests pass.
V2 tokens remain private and separate; complete digest verification and exact
native recapture precede token issuance. The
[native record](../campaign-command-selection-verification.md) distinguishes
twenty-two zero-write windows from six held-hash windows containing five deliberate
injected updates. Restored ownership values remain accepted, native role cycles
replace User references and original-world cleanup discloses one Setting timestamp
change. None of this supplies authenticated request admission, historical adoption,
a native writer, CAS/fencing, durable recovery or human/AT acceptance.

## Complete-request native writer and verified advancement

Engineering and semantic reviewers approved sixty writer and thirteen advancement
cases before implementation, then separately approved seventy-six source tests
and 284 focused writer/selector/v1/drain regressions. Original request bindings
survive both writes; final freshness follows awaited encoding, and post-write
digest/recapture stays inside registered local accounting. The
[native record](../campaign-command-writer-verification.md) retains thirteen fault
scenarios and fifty-two client reload observations. It distinguishes ten adapter
calls, two deliberate Actor injections, pre-registration closure and five sticky
uncertain callbacks. Cleanup discloses one encounter Setting timestamp change.
Local callback closure/verified expected text do not establish authenticated
admission, administrative adoption, global quiescence, CAS/fencing, durable
recovery or human/AT acceptance. No active campaign authority is converted.

## Complete-request review and asynchronous context

Engineering and accessibility reviewers approved the 71 read cases, 43 UI
obligations and twelve context cells before source, then separately reviewed the
implementation. Review found and corrected falsy verification rejection handling;
eleven regressions ensure unsupported raw preservation and context-loss priority.
Native inspection found and fixed nested-scroll clipping and narrow metadata
label fragmentation. Independent review approved both scoped CSS changes and
the prepared replay harness, including correction of an unnecessarily strict
equal-label/value-width assertion. The [verification record](../campaign-command-review-verification.md)
distinguishes retained diagnostics from the final 105-window/26-download replay,
32 layout cells, 224 focus observations, four narrow-window probes and strict
original-world cleanup. Public captured history remains separate from authenticated
admission, active authority, recovery, human/AT evidence and AAA certification.

## Native requester eligibility after hashing

Engineering and semantic reviewers approved 65 prepared eligibility/freshness
cases before source and separately approved the read-only adapter. Related
214- and 290-test subsets pass; the full suite reaches 3,210. The subject's exact
canonical User reference/role is checked separately from default ownership, with
strict request copying and unchanged original preconditions. Pre-execution review
narrowed Setting normalization, strengthened partial cleanup/job joining and
required native ownership readbacks. The [native record](../campaign-request-admission-verification.md)
separates 27 zero-write windows from three deliberate held-hash injections and
fixture/message writes. Actual GM-as-owner authorship uses the GM hook principal;
requested GM authorship by the owner is normalized to owner. Failed fixture and
author assumptions remain retained diagnostics, including the exact guarded
User rescue and original-world checks. Eligibility is not writer authorization,
transition legality, administrative adoption or durable recovery.

## Eligibility-guarded writer and post-write identity

Engineering and semantic reviewers approved 59 prepared cases and full rebound
texts before source. Review added same-role default-owner replacement after the
hash await, strict current ownership/Actor capture and declared-to-guarded session
interoperability. Independent source review ran 386 focused regressions; the full
suite passes 3,269. The [native record](../campaign-eligible-writer-verification.md)
retains fourteen scenarios, thirteen adapter calls, five deliberate User-update
injections and 58 individual client observations. Permission checks before and
after post-write hashing stay inside registered local accounting; uncertain callbacks
close the local session, while applied pending effects remain in readback.
Prepared harness review tightened native return-value
proofs before the first complete passing execution. Explicit temporary requester
IDs in this writer probe are separate from earlier authenticated-hook observations.
Production admission, administrative adoption, durable closure and global fencing
remain open.

## Explicit personal injury and readable kind

Engineering and accessibility reviewers approved 27 prepared input cases before
source, then separately reviewed validation, payload capture and persistent errors.
Review added initial invalid-state seeding. A strict native notice-bound failure
led to an 8px error scroll margin and explicit field palette/border, without
relaxing geometry assertions. The first passing matrix exposed native selected-text
truncation; six readout cases and five labels were frozen before refinement.
Both reviewers approved the current-option readout, separate authoritative default,
unknown prompt, held-render lifecycle and preservation of numeric error intent.
The 33 cases and full 3,302-test suite pass. Independent harness review corrected
synthetic cache timing and linked notes observations to exact initial HTML seeds.
The [native record](../personal-injury-input-verification.md) separates retained
diagnostics, canceled payloads, two actual legacy commands, 52 unchanged-data
windows, 20 notes cases and 16 layout cells. Computed contrast and browser geometry
do not replace human/AT acceptance or establish global AAA conformance. The typed
personal-fall source obligation remains open.

## Whole-request Mechanic coordination

Engineering and semantic reviewers approved the prepared 39-case lifecycle policy.
Source inspection added four separately prepared constructor identity cases and
two initial-subject drift cases, then reviewed all 45 implementations. A private
writer-selection assertion rejects stale/equivalent token construction without
refreshing a wrapper or closing a healthy writer. Independent 180-test review
passes; the full suite reaches 3,347. Native harness review required phase labels
from submitted text and assertions of actual return identities before synthetic
faults. The [native record](../campaign-command-coordinator-verification.md)
distinguishes seventeen cases, twenty adapter calls, two cancellations, eighteen
native requests/hooks, nineteen control windows and 68 client observations.
Initial failures, retained pending effects and already-started verified commit
remain distinct. Whole-operation local drain is not global quiescence or durable
recovery. Production hook provenance, administration/adoption and P2 remain open.

## Explicit native-hook campaign bridge

Engineering and semantic reviewers approved 53 prepared transport/lifecycle cases
and the complete GM binding/digest. Source review reproduced teardown reentry
before retained-promise publication; three separately prepared regressions now
cover one-detach/same-promise behavior, descriptor-triggered drain and throwing
teardown. The missing-subject test now omits the native argument. All 56 new tests
pass; independent 236- and 160-test subsets and the full 3,403-test suite pass.
Harness review added actual listener-count restoration and bounded post-cleanup
error observation. The [native record](../campaign-command-bridge-verification.md)
distinguishes nineteen scenarios, 23 actual messages/callbacks, 21 scoped attempts,
22 User-adapter calls, GM-side request accounting and 76 client observations.
Full fixture DTOs and original-world cleanup pass with one disclosed encounter
timestamp change. Actual native subject evidence does not authorize production
adoption, Actor mirrors, global quiescence, durable recovery or private storage.

## Portable medical-kit advance help

Both engineering and accessibility reviewers approved the prepared policy before
source. Independent source checks confirmed the bounded Classic p46/p47 values;
fresh renders resolved earlier low-resolution readings without a rule correction.
The kit help uses saved position/bulk, contextual timing, escaped distinct labels
and stable item associations while retaining the existing service and permissions.

Prepared native review corrected operation setup/restoration with full replacement,
disabled-fieldset assertions, exact initial HTML seeds and the asynchronous Core
resolution notice. A first native run found a compressed name target; both
reviewers approved a scoped full-row CSS correction before a new archive run.
Artifact review then found that returned embedded-document order had removed a
duplicate from the stress case. Identity-based selection and explicit duplicate/
ordinal assertions were independently approved before the complete final rerun.
The [retained evidence](../portable-medical-kit-help-verification.md) distinguishes
all three runs, 32 layout cells, 64 focus samples, sixteen notes replacements,
154 seeded views, two canceled requests and two real between-encounter changes.
Both clients' original-world baselines restore with only disclosed encounter
timestamp bookkeeping. Timed combat completion, full source/protection conformance,
broader equipment work and human/AT gates remain open.

## Selected vehicle-weapon numeric oracle

The engineering reviewer independently transcribed original pp55–56 and checked
p57 magazine relationships; both reviewers approved the prepared original fixture
before comparison tests. Review preserved omitted source fields as null, pod and
mine damage scopes, projected-spike target scope, disposable-load meaning and
the pod's p56 continuation. All five exported records and nested expectations are
deeply frozen. The prepared baseline was committed before thirty comparison tests.
Independent 62-test and thirty-test subsets pass, alongside the full 3,433 tests.

The [component evidence](../vehicle-weapon-values-verification.md) separately
records 29 value vectors and 32 magazine subcases per installed Node/GM/owner
engine, exact source/runtime/archive bindings and twenty strict unchanged world
fields per client. Artifact review identified one CRLF newline in the captured
worktree fixture relative to Git/source-ZIP LF bytes; both identities and normalized
equality are disclosed. No numeric defect or production change follows. Complete
equipment operations, saved gameplay, UI and human/AT gates remain separate.

## Safety-seat advance help and checkbox visibility

Engineering and accessibility reviewers independently checked original Classic
pp45/59 and approved the timing/protection/admission wording before source.
They reviewed static help associations, native semantics and the narrow notes
diagnostic. The first complete passing archive excluded the Core checkbox glyph
from contrast analysis; screenshot review found the dark unchecked square hard
to see. Both reviewers required and approved a scoped visibility policy before CSS.

Review corrected the forced-color cascade, font scaling and minimum box size.
Prepared harness review added system-color references, visible focused-state
equality and independent media restoration. A hidden unchecked pseudo-color
comparison stopped postprocessing without a visible defect; both reviewers
verified the preserved diagnostic and approved the corrected absence check.
The [fresh evidence](../safety-seat-help-verification.md) binds that checker and
records 32 layout cells, eight notes replacements, eight canceled GM/owner
requests, actual observer restrictions and 64 synthetic appearance states.
Computed contrast, emulated forced colors and strict unchanged world baselines
remain distinct from timed gameplay, global AAA and human/AT acceptance.

## Ordinary deployment-mechanism links

Both reviewers approved the prepared source/application contract before code.
Review qualified weapon-only nesting language, synthetic two-turret tests, exact
deadline convention, quantity/guard-overlap policies, mixed guard positions and
local checkpoint exclusions. Engineering review reproduced mutable request intent
across handling refresh; a private copy and mixed-pair regression correct it.
UI review preserved stale saved-aim recovery, visible-name prefixes, distinct
labels, native fieldset legends and contextual help without loosening services.
All 3,506 tests and required source/core/prose checks pass.

Prepared harness review added source projection/seed checks, actual viewport and
control hit samples, early turret-position assertions, full refusal snapshots,
relative handling checks and long active member coverage. A build-fixture failure
and later JSON-key-order/viewport diagnostic were preserved; both reviewers
approved bounded corrections before the full fresh run. Both approved the
[final artifacts](../nonweapon-link-verification.md), including 24 native requests,
64 layout cells, sixteen notes cases, both saved-source reloads and strict cleanup.
Computed contrast and synthetic appearance states remain distinct from human/AT,
full visual unobscuration, source conformance and durable recovery. The historical
lab's separate before/after comparison retains its original twenty fields per
client without issuing gameplay commands there.
