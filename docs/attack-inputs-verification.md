# Relevant attack inputs: recorded verification

The [UI contract](attack-inputs.md) validates consumed numeric controls and adds
equipment context to firing names. It changes no combat formula, schema, authority
or source-conformance status. The original inventory and its pending contracts
remain unchanged.

## Identified archive and automated checks

Source `651161929f939630b8f680ed745ffc6f9842beb5` has a byte-verified 97-file
internal install, tested on Foundry 14.370, Node 24.22.3 and Chromium
159.0.8154.6 in the reserved task runtime and disposable `ba-p0-lab` fixtures.

- System ZIP SHA-256: `f32f00d12089f8926e916850f2e2db07a7c80001878fa9cb2aa7cba4d31ef45f`.
- Matching-source ZIP SHA-256: `82a57544c75114612513893d16f07438346d714809e8b07b382e19951fa53430`.

Nineteen new UI/helper-adapter checks bring the full suite to 977 passing tests.
The attack, action-feedback, lifecycle and focus files have 93 passing checks.
Required source checks pass for six JSON files and 188 modules; installed-core
model/template checks pass. The external prose check passes for 253 files.
These checks are not source-derived combat oracles.

Independent engineering review exposed two lifecycle issues before native testing:
fresh typing during held base rendering could be overwritten by old cached values,
and native incomplete numeric text could become an apparently intentional blank
after replacement. The handler now merges only the changed control into the cache,
and retains a field-local incomplete-entry flag until a real edit on that field.
Unrelated and dropped-weapon paths do not consume that flag. Independent source
review approved the corrected scope, field association and contextual names.

## Native observations

`attack-inputs-live-6511619-results.json` records the final successful run.
Controls were focused programmatically and activated with native Space. This
establishes keyboard activation, not complete Tab navigation or AT behavior.

| Case | Recorded result |
| --- | --- |
| Eleven invalid-input attempts | Tire zero/fraction/blank, modifier range, ground minimum/blank, incomplete modifier, mixed-link modifier, personal tire/modifier and one repeated tire case for layout preparation reject locally. Both clients record zero measured Actor/Item/Token/Setting attempts and zero new requests; GM dice are zero. Full fixture Actor/Token/encounter JSON is unchanged in every window. |
| Associated error and focus | Every guard has persistent text connected by `aria-describedby`, `aria-invalid=true`, focus on the invalid control, a measured 2 px keyboard outline and the input inside the sheet viewport. These are DOM/style observations, not screen-reader output. |
| Pending named record draft | A note draft is established through replacement before firing. Invalid tire input neither saves nor loses it. Closing afterward succeeds and saves that note; no whole-form custom-validity trap is introduced. |
| Actual incomplete typing | Typing `-` produces native `badInput=true` with an empty numeric value. After replacement and target-part changes, native `badInput` is false but the local incomplete flag still rejects, asking for an explicit number including zero. No request or gameplay write occurs. |
| Six completed request controls | Actual body fire with modifier 0.5, intentionally blank modifier as zero, projected ground fire with unused tire data, single drop, all-dropped link and personal body fire with modifier 0.5 complete through the service. Unused invalid/empty numbers do not block those paths. Drop cases need no target. Actual hit/miss reports remain in the raw record; these are admission workflows, not expected-damage fixtures or ordinary-play sessions. |
| Contextual names | Twelve vehicle firing/automatic names contain the visible action plus displayed item context. A name containing literal markup characters remains text, with no injected child markup. The personal firing button is found uniquely through its contextual accessible name. Duplicate custom names and other repeated controls remain broader UX work. |
| Populated errors and delayed rendering | Four light/dark, 14/28 px forced-text cases at 320 px content width each retain error text, focused field, scroll and invalid state through three partial and three full renders. No measured field overflow occurs; error color matches body text. A held native base render retains freshly entered modifier 0.75, focus and a separately established 0.5-inch sibling draft. |

The guard windows include all four fixture Actor sources and scene Token sources,
not only final resource totals. Trace hooks run in both clients; dice tracing runs
in the GM resolver. Fixture resets, choosing new test turns, record closing and
cleanup occur outside those guard windows. Native incomplete-entry testing is
specific to the vehicle modifier; shared helper/adapter cases cover the remaining
field policies separately. No general receipt, replay or concurrency claim follows.

The final run has no page errors and restores both clients' original Actor JSON,
encounter, viewed/active scene and pause state. Probe Actors, scene, globals,
styles and popouts are absent. Temporary prototype/dice wrappers and trace hooks
are restored or removed. All fixtures and processing artifacts stay outside Git;
no original campaign data is changed.

## Matrix, failed probes and remaining limits

The general matrix is separate from the four populated-error cases:
`sheet-matrix-6511619-results.json`, `matrix-verification-6511619.json` and
`matrix-cleanup-6511619.json`. It covers 72 unique normal-sheet
subtype/role/theme/text cells and 240 partial plus 240 full renders. Required draft,
selection, disclosure, action, focus, scroll, disabled-control and layout checks
pass with no page errors or probe close writes. Both original client baselines
are restored. Forced text and spacing are not actual browser zoom.

Four failed probe runs remain separate: `attack-inputs-live-6511619-before-fixture-build.json`
used an undersized compact; `attack-inputs-live-6511619-before-wheel-count.json`
omitted the test van's required wheels; `attack-inputs-live-6511619-before-layout-node-fix.json`
read style from a detached node; and `attack-inputs-live-6511619-before-held-seed-fix.json`
seeded a sibling cache without establishing its actual input. Each records no page
errors and clean original client restoration. The final run corrects the probe
setup and observations; gameplay was not changed to make those probes pass.

These are bounded existing-alpha input and naming improvements. Full keyboard/AT,
browser/zoom/localization matrices, human rounds, other action-field errors,
complete legal-action explanations, source contracts, durable drafts and command
recovery remain open. Neither this archive nor its tests establish WCAG AAA,
complete accessibility, P2/P3 acceptance or full Classic conformance.
