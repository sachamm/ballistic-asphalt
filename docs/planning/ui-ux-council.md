# Ballistic Asphalt UI/UX Council Record

> **Historical — superseded on 2026-12-27.** The [UI/UX workbench specification (v10.1)](ui-ux-workbench-spec.md)
> replaces the plan reviewed here, and has its own tournament and audit records. The original record follows unchanged. Its v5 hash identifies the plan before this notice was added.

Record of the six-seat UI/UX Creation Council and separate six-seat Independent
Review Council convened on December 27, 2026 to design
[the UI/UX architecture and redesign plan](ui-ux-plan.md).

> **Evidence boundary:** Council scores are structured AI specialist reviews of frozen
> planning snapshots. Reaching the stopping threshold closes planning only; it does not
> certify implemented code, rules conformance, live Foundry v14 behavior, WCAG 2.2 AA
> conformance, or human/assistive-technology playtests.

---

## Charter & Scoring Rubric

Following the planning discipline established in [team-review.md](team-review.md) and
[system-council.md](system-council.md), the Creation Council and Independent Review
Council were strictly separated (reviewers never authored the plan and audited frozen
SHA-256 snapshots directly against the repository source).

| Discipline | Weight | Mandatory Floor |
| --- | ---: | ---: |
| Car Wars Rules Compliance | 25% | **10.00 / 10.00** (hard gate) |
| UX & Information Architecture | 25% | ≥ 9.80 |
| Visual Design & Tabletop Gaming | 15% | ≥ 9.80 |
| Foundry VTT v14 Platform | 15% | ≥ 9.80 |
| HTML, CSS, Localization & WCAG 2.2 AA | 10% | ≥ 9.80 |
| Frontend JS & Sheet Architecture | 10% | ≥ 9.80 |

**Stopping rule:** Unrounded weighted team score ≥ **9.90 / 10.00**, Car Wars Rules
Compliance = **10.00 / 10.00**, every individual seat ≥ **9.80 / 10.00**, and **0 open
blocking recommendations** across all six independent reviewers on the same frozen
snapshot.

---

## Score Progression Across Review Rounds

| Discipline | Weight | Round 1 (v1) | Round 2 (v2) | Round 3 (v3) | Round 4 (v4) | Round 5 (v5) | Final Verdict |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Car Wars Rules Compliance | 25% | 8.35 | 9.35 | 9.75 | 10.00 | **10.00** | **PASS (0 blockers)** |
| UX & Information Architecture | 25% | 8.15 | 9.20 | 9.90 | 9.96 | **9.98** | **PASS (0 blockers)** |
| Visual Design & Tabletop Gaming | 15% | 6.45 | 9.20 | 9.90 | 9.95 | **9.95** | **PASS (0 blockers)** |
| Foundry VTT v14 Platform | 15% | 7.65 | 9.20 | 9.92 | 9.65 | **9.95** | **PASS (0 blockers)** |
| HTML, CSS, Localization & WCAG 2.2 AA | 10% | 7.20 | 8.85 | 9.85 | 9.95 | **9.95** | **PASS (0 blockers)** |
| Frontend JS & Sheet Architecture | 10% | 6.85 | 8.75 | 9.45 | 9.55 | **9.90** | **PASS (0 blockers)** |
| **Weighted Team Score** | **100%** | **7.645** | **9.1575** | **9.8155** | **9.880** | **9.965** | **UNANIMOUS PASS** |

### Frozen Snapshot Hashes (`docs/planning/ui-ux-plan.md`)

| Version | Review Round | SHA-256 | Outcome |
| --- | --- | --- | --- |
| **v1** | Round 1 | `4456e6416873d14fd4a604a0d054e4fcc94b673df1f0e79e542889281588ddc3` | REJECT (7.645; 36 blockers across 6 seats) |
| **v2** | Round 2 | `9609699485a876900c1615b79c555b975bb9c4963346ef2e63930133737e5abf` | REJECT (9.1575; narrowed to 8 overlapping root issues) |
| **v3** | Round 3 | `6dac3a313365ae6fc376d168a8de9eb04feb3b5e87141d777cd50707e01fd8c0` | REJECT (9.8155; 4/6 PASS; 3 surgical blockers left) |
| **v4** | Round 4 | `f50b739247c3ae689c299f2e34a7a1bd2bc324f4b1cb6f87c7e5e3e6de4481b6` | REJECT (9.880; 4/6 PASS incl. Rules 10.00; 2 JS/Foundry lifecycle blockers) |
| **v5** | Round 5 | `3d1639c48d39d06c07fe2e8962f4480600367aef0fab656dac0dbe79a9ac703f` | **APPROVED (9.965; Rules 10.00; 6/6 PASS; 0 blockers)** |

---

## Creation Council Synthesis & Lessons Captured

All six Creation Council specialists independently audited the live repository
(`module/sheets/record-sheet.mjs` at 3,274 lines, `templates/record-sheet.hbs` at 1,013
lines / ~280 `data-action` handlers, `styles/ballistic-asphalt.css`, `lang/en.json`,
`assets/SOURCES.md`, `tests/sheet-lifecycle.test.mjs`, `tests/stylesheet-accessibility.test.mjs`,
`tests/rendered-sheet-tools.test.mjs`, `scripts/check-rendered-sheet.mjs`, and
`docs/rendered-sheet-verification.md`).

Key lessons preserved from the current alpha implementation:
- Retain `RecordDrafts`, `record-focus.mjs` (`data-keyboard-focus="true"`),
  `action-feedback.mjs`, `phase-status.mjs`, 18+ `*-availability.mjs` advance refusal
  explanations, pre-submit numeric/target/source/spare guards, zero-import live
  `design-totals.mjs`, `weapon-concealment.mjs`, `gm-notice.mjs` diagnostic separation,
  `serialGM`/`CONFIG.queries`/`stranded-commands.mjs`, scene-binding (`#158`/`#218`),
  and the 0-failure / 0-host-pair opaque dark/light/forced-colors accessibility baseline.
- Fix real verified bugs uncovered during audit: active boat/hovercraft/helicopter
  controls trapped inside `Vehicle designer`'s disabled encounter fieldset
  (`templates/record-sheet.hbs:360, 371–380`), signal-less quote listeners
  (`record-sheet.mjs:2106–2120`), missing `bedBoxArmor` in `design-totals.mjs:153`,
  `summary.textContent`-keyed `_detailsState` (`record-sheet.mjs:1097, 1140, 1319, 1804`),
  15+ concurrent live regions & implicit `<output>` regions (plus `terrain-region-config.hbs:107–108`),
  static IDs in `practice-setup.hbs`/`fight-awards.hbs`, imperative `<option>` injection
  (`record-sheet.mjs:2029–2038`), eager cross-type `_prepareContext`, 5 redundant
  `updateActor` hooks per vehicle sheet, and unsafe `close()` teardown before `submit()`.

---

## Round-by-Round Revision & Blocker Closure Log

### Round 1 → v2 (36 Blockers Addressed)
- **Rules (`R1–R6`):** Dedicated GM `damageFacing`; self-contained `Service` tab;
  complete `concealmentNotice` gate covering real AND decoy ram plates and real AND fake
  turrets (`plainTurret`, `RAM_FACE_KINDS`, `concealEquipmentRows`); exact progressive
  aiming predicates and Driver encounter gear list; exact `5 mph` `0.5"` pivot + `2.5 mph`
  + helicopter pivots; exact 5-field `blankZero` whitelist + paired-optional `exitSquareX/Y`;
  all 22 `TERRAIN_REGION_KINDS`; plain naming (`also-called.mjs` coined terms removed from
  display copy; `"Ready-made design"` migration).
- **UX/IA (`UX1–UX7`):** Three-way between-encounter boundary (Sandbox + Free Pre-Fight
  vs. Campaign `Service`); single-owner `[name]` fields; `880 px` default vehicle sheet
  width; symmetric GM Header Strip + GM tab on `DriverSheet`; `Driver → Action` `ON FOOT`
  vs. `ABOARD` modes + `pendingBladeParry`; rescue trapped craft controls; Compact-mode
  non-collapsible exemptions (refusals, validation errors, phase-end timing cue) and
  `scope: "client"` `sheetDensity`; full `PracticeSetup` readiness & recovery journeys.
- **Visual (`V1–V6`):** Complete Node-verified 67-dark / 67-light opaque hex token table
  with verified WCAG ratios; complete 11-family & sub-body schematic matrix with
  non-overlapping CSS Grid facing tiles; uniform leak-free PIXI overlay contract (filtering
  `token.hidden` & `drawing.hidden` submerged fields); unified `chat-cards.mjs` across all
  6 chat-posting sites preserving `execute()` strings and `.ballistic-asphalt > p.ba-error`;
  inline SVG clean-room/security gate + `counters.mjs` `SYSTEM_VEHICLE_ART` registry.
- **Foundry (`FV1–FV5`), A11y (`A1–A7`), JS (`JS1–JS5`):** WAI-ARIA APG manual tab
  activation; `_configureRenderParts` fixed DOM order; single `.window-content` scroller;
  true single polite `[data-sheet-announcer]` + single urgent `[data-sheet-alert]`
  (replacing `<output>`); `disclosureKey()` on `<summary data-focus-key>`; recursive
  template scans + multi-part `page.mjs` + WCAG 1.4.12 / 2.4.11 / `--pseudo-locale`;
  Phase 5 delegating constructor shims (`makeDefault: false`) and lazy `refreshRefitNotice()`.

### Round 2 → v3 (8 Root Issues Closed; 4/6 Seats Passed)
- Unified ONE fixed `ApplicationV2` `PARTS` order across §4.1, §4.2, §4.3, and §6.1:
  `header` (normal flow) → `tabs` (**sole sticky strip `<= 4rem`**, excluded from routine
  updates) → `feedback` → `telemetry` → tab panels, guarded by two sequential 1-level
  `@`-rules (`@media` + `@container`, zero nesting) with `4.75rem` scroll clearance.
- Specified exact Foundry v14 multi-part lifecycle (`_replaceHTML` scroll preservation &
  single focus/selection reset, `_preSyncPartState` pre-replace `_restoreDetails`,
  `_syncPartState` truthy-only focus/selection, strictly part-local `_attachPartListeners`,
  cross-part `_onRender` reconciliation).
- Resolved post-build rules & UX routing: GM Post-Build Corrections under `addAllowed`
  (`!initialized || gm`), between-encounters Installed Equipment List in `Designer (c)`,
  `PURCHASE_INPUTS.preset` → `"servicePreset"`, `navalContact` player steer-by-wire in
  `Cockpit` vs. GM contact resolution in `GM`, `tipperOutside` moved to `ON FOOT` mode,
  `personalCarryMiss` + encounter shared/row-local Driver inputs, schema-valid
  `Item.system.mount` `<select>` (`cabBack`/`top`/`underbody`, keeping `onSidecar` &
  `sponson` as boolean checkboxes), single-owner `system.onFoot` and `Road conditions`,
  `parryModifier` co-located in `pendingBladeParry`, complete 4-sheet Observer &
  Unsupported-Profile Projection Matrix (§4.4), `.ba-sr-only` audit exclusion, single-selector
  `:is(.window-content,.record-body)` CSS, `.ba-card summary` & `terrain-region-config.hbs`
  live-region fixes, `.on()` pointer-guard regex, `tractor.svg` `150×450`, and 5 explicit
  `tests/sheet-lifecycle.test.mjs` migrations.

### Round 3 → v4 (3 Surgical Blockers Closed; Rules Hit 10.00/10)
- **Closed `R10` (Rules → 10.00/10):** Moved `roundSelector` strictly to `!initialized`
  (`module/services/ammunition.mjs:63–66`) and removed it from `initialized && gm`; added
  `configureLaserWeb`, `configurePintle`, `configureRocket`, and pre-build `craftFitting`
  installs to `!initialized`; added `configureLaserWeb` and `addGrenadeBox` (`paid: false`)
  to `initialized && gm` (`addAllowed`); clarified read-only post-build `laserWebs` for
  non-GMs, `WeaponSheet`-only `sponson`, and free `connectAtad` `rangeOnly`; aligned §4.6
  Dual-State Subsystems.
- **Closed `JS1-R3`:** Wired `setupGrenadeDelay` end-to-end (`ATTACK_NUMBERS`, §3.2,
  `setupPersonal`/`buyPersonal`, `Loadout` `data-delay-input="setupGrenadeDelay"`,
  `attackNumberGroup`/`attackNumberKeys`).
- **Closed `JS2-R3` & Round 3 Polish:** Omitted no-op `scroll-padding-top: 0` from
  `@container` Block 2, preserved `container-type: inline-size` for auxiliary windows,
  added `.ba-card` forced-colors border, added `editable` tab clamp and `PracticeSetup`
  `HookRegistry`, and replaced `_attachedPartRoots` with `_partsAttachedInRender`.

### Round 4 → v5 (2 Final Lifecycle Blockers Closed; Unanimous 6/6 PASS at 9.965/10)
- **Closed `FV1-R4` / `JS1-R4`:** Added `_replacingHTML` `try`/`catch`/`finally` guard in
  `_replaceHTML` and `if (this._replacingHTML) this._partsAttachedInRender = true;` in
  `_attachPartListeners`, preventing `_onRender`'s own single-root fallback from setting
  `_partsAttachedInRender = true` and skipping alternating direct unit-test renders.
- **Closed `JS2-R4`:** Added paired `get`/`set _controlListeners` accessor delegating to
  `_partScopes` (preserving strict-mode assignment at `tests/sheet-lifecycle.test.mjs:55`)
  and added explicit Phase 1 migration for `tests/sheet-lifecycle.test.mjs:103–105`.
- **Folded in Final Implementation Polish:** Added `isGM` `true → false` tab clamp,
  idempotent `_restoreDetails` in `_syncPartState` (`:1708`), `_presentActionError`
  `{ delayInput }` pass-through, `addGrenadeBox` `data-paid` input lookup, and exact driver
  test line citations (`:1330, 1360, 1479`).

---

## Implementation Notes Retained from Final Approval

Non-blocking delivery reminders noted by Round 5 reviewers for execution PRs:
- **Phase 1 (`_onClose` / `get`/`set _controlListeners`):** Have `DomBindingScope.dispose()`
  abort its controller without deleting the `"record"` key in `_partScopes` (and wrap
  externally assigned `AbortController`s in `set _controlListeners`), so `close()` aborts
  and retains identity cleanly for `tests/sheet-lifecycle.test.mjs:55, 103–105`.
- **Phase 3 (`setGrenadeTimer` `delayInput`):** Keep `delayInput` on local UI request
  metadata / strip it before dispatching `commandPayload` so the authoritative GM command
  payload stays unchanged (`{ itemId, delay, tokenUuid, carrierTokenUuid, phase }`), and
  keep non-color spacing outside `.ba-card`'s hex-validated color token block.
- **Phase 4 (Schematic & Counter Art):** Verify long/wide decorative SVG center silhouettes
  never push flanking CSS Grid tiles past `min-width: 0` at `44rem`, and keep clear
  nose-direction cues on all new `assets/*.svg` family counters.
