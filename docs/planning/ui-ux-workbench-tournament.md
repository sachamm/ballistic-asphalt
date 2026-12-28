# Ballistic Asphalt UI/UX Council Tournament Record

Independent multi-provider 6-seat council tournament evaluating all **16 wildly different UI/UX architectural options** documented in `01-16-ux-options.md` (the original brainstorm, not kept in the repository) against Sacha's 6 guiding principles and the live Ballistic Asphalt repository (`eb3739d1`, Foundry VTT v14.371).

## Council Roster & Weights

| Seat | Discipline | Weight | Model Assignment |
| --- | --- | ---: | --- |
| 1 | Car Wars Rules Compliance Authority | 25% | `claudeAgent / claude-opus-5-6` (high effort) — **hard 10.00/10 gate for final spec** |
| 2 | Spatial & Tabletop VTT UX Architect | 25% | `codex / gpt-6.3-astra` (high reasoning) |
| 3 | Visual, Industrial & Diegetic UI Designer | 15% | `antigravity / gemini-4-neon` (high thought) |
| 4 | Foundry VTT v14 Platform Engineer | 15% | `claudeAgent / claude-opus-5-6` (high effort) |
| 5 | HTML, CSS, Localization & WCAG 2.2 AA Specialist | 10% | `codex / gpt-6.3-astra` (high reasoning) |
| 6 | Frontend JS & Playtest Pacing Specialist | 10% | `antigravity / gemini-4-neon` (high thought) |

*Evidence boundary:* Fresh independent delegates ran every evaluation read-only against the repo and `01-16-ux-options.md`. No authoring delegate was reused to judge its own batch. Round 1 scores reflect heuristic architectural evaluations; no code was modified and no live Foundry playtest was run.

---

## Round 1: All 16 Options → Top 5 Finalists

### Full Weighted Score Matrix (Exact Unrounded Totals)

| Rank | Opt # | Paradigm Name | Weighted | Rules (25%) | UX/IA (25%) | Visual (15%) | FV14 (15%) | A11y/CSS (10%) | JS/Pacing (10%) | Status |
| ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| **1** | **16** | **Tactical Canvas-First Workbench** | **8.6025** | 9.20 | 9.36 | 8.35 | 7.50 | 8.50 | 7.35 | **ADVANCE** |
| **2** | **14** | **Hybrid Modular Dock** | **8.3675** | 8.45 | 8.73 | 7.75 | 9.00 | 7.40 | 8.20 | **ADVANCE** |
| **3** | **7** | **Spatial Split-Blueprint** | **8.3600** | 7.75 | 9.08 | 7.95 | 8.50 | 9.20 | 7.65 | **ADVANCE** |
| **4** | **13** | **Phase-Clock Ribbon & Encounter Rail** | **7.7900** | 8.75 | 8.56 | 6.05 | 8.10 | 6.70 | 6.70 | **ADVANCE** |
| **5** | **1** | **Asphalt Lens** | **7.5225** | 8.10 | 8.42 | 8.25 | 6.70 | 5.15 | 6.35 | **ADVANCE** |
| 6 | 10 | Multi-Crew Bridge Console | 7.4650 | 5.90 | 8.31 | 7.35 | 7.80 | 8.05 | 8.35 | Eliminated |
| 7 | 3 | MechLab & War Room | 7.3800 | 7.10 | 7.64 | 6.40 | 7.30 | 7.75 | 8.65 | Eliminated |
| 8 | 15 | Tabletop Pit-Wall & Telemetry Tower | 7.2375 | 7.45 | 8.89 | 7.55 | 5.80 | 5.55 | 5.95 | Eliminated |
| 9 | 9 | Inspector + Canvas Studio | 6.9675 | 5.20 | 8.18 | 8.85 | 6.20 | 7.10 | 6.55 | Eliminated |
| 10 | 6 | Tactical Card Hand | 6.7525 | 6.20 | 7.16 | 5.65 | 6.90 | 8.85 | 6.45 | Eliminated |
| 11 | 11 | Minimalist Floating Chips + Command Palette | 6.6875 | 3.90 | 7.27 | 8.70 | 8.00 | 6.45 | 7.45 | Eliminated |
| 12 | 5 | Diegetic Cockpit & Windshield HUD | 6.1450 | 6.60 | 6.38 | 5.50 | 5.60 | 6.85 | 5.50 | Eliminated |
| 13 | 2 | Turning Key Tabletop | 6.0450 | 7.00 | 6.72 | 6.70 | 4.70 | 4.65 | 4.40 | Eliminated |
| 14 | 8 | Exploded 3-Layer CAD Wireframe | 5.8800 | 4.80 | 6.94 | 6.80 | 4.60 | 8.15 | 4.20 | Eliminated |
| 15 | 4 | Radial Telemetry | 5.1375 | 5.60 | 5.48 | 4.85 | 4.90 | 3.80 | 5.25 | Eliminated |
| 16 | 12 | Polar Arc & Chassis Radar | 5.1050 | 4.10 | 6.11 | 6.15 | 4.20 | 4.35 | 5.65 | Eliminated |

---

### Verified Repository & Foundry v14 Findings Surfaced in Round 1

#### Seat 1 — Verified Car Wars Rules Facts (F1–F8)
- **F1 (Fire Gate):** Fire is refused until every participant finishes moving this phase (`assertMovementComplete(state)` in `module/services/gameplay.mjs`). Options 3, 4, 6, 9, 11, 12 mocked Move + Fire live together.
- **F2 (Full 1" Maneuver Rule):** Non-pivot maneuvers require a full `1"` move; fractional moves must be straight (`module/rules/movement.mjs`). Options 9 and 11 mocked illegal `0.5"` bends/swerves.
- **F3 (Decoy Scope):** `seesDecoys` reveals **fake weapon ports ONLY** at `<= 1"` (`module/sheets/record-sheet.mjs`, `docs/rules-sources.md`). Fake ram plates and fake turrets have NO proximity reveal. Options 9–12 leaked them.
- **F4 (Speed-Change Window):** Speed changes once per turn, in **any** phase, strictly before anyone moves **in that phase** (`movementStarted` resets every phase in `module/services/gameplay.mjs`). Options 1, 13, 14, and 16 stated it too narrowly.
- **F5 (Braking Scale):** Braking reaches `−45 mph` (`D11` + tire damage) in `2.5 mph` steps; `−15 mph` is `D1`. Options 9, 10, 11 got the scale or cap wrong.
- **F6 (Post-Build Lock):** `interiorOrder`, body, and outright part additions/removals lock after first build (GM-only outright corrections). Needs explicit policy reconciliation with theatre-of-the-mind editing.
- **F7 (Weapon Arc Origin):** Non-turret weapons fire from the middle of their mounted side, NOT the vehicle center (`module/rules/line-of-fire.mjs`). Option 12's single-center polar scope yields false arc/range verdicts in close combat.
- **F8 (`pivotChoices`):** T-boned side gets exactly two corners; any other push adds `"straight"`, which is then the default. Option 11 mocked an impossible combination.
- **Naming & Counts:** Replace trademarked/thematic labels (`MechLab`, `Turning Key`, `Pit-Wall`, `Race Control`, `Viper`) with plain descriptive terms (`Workshop`, `maneuver guide`, `turn order`). Recount exact `PRESETS` / combined catalogue counts directly from code before quoting any number.

#### Seat 4 — Verified Foundry VTT v14.371 Platform Facts (F1–F12)
- **F1–F2 (`ControlsLayer`):** Current overlays use `eventMode = "none"`. `ControlsLayer` keeps `interactiveChildren = true` (like `DoorControl`, stopping propagation on pointer-down), so interactive handles do not require subclassing `Token`, though `_tearDown` only cleans named children — system overlays must self-destroy.
- **F3–F5 (Preview Hot Path):** `previewMove` is async, runs UUID lookups, and calls `clearPreview()` on unrelated document updates / `controlToken`. Drag gestures MUST gather one snapshot on grab and call pure `planVehicleMove(snapshot, payload)` per frame; run full `previewMove` on release.
- **F6 (`verifyNativeTokenMovement`):** Forbids `Token` subclasses, overridden movement methods, Region behaviors, recorded movement history, and started Foundry `Combat`. Turn UI must read the world encounter setting.
- **F7–F9 (Authority & Locks):** Vehicle commands require Foundry `OWNER` on the **vehicle**; counter commands require active GM viewing the encounter scene (`#158`), while phase processing runs off-canvas (`#218`); outright post-build edits are GM-only.
- **F10 (`packs` Empty):** Catalogue entries are code presets, not compendium Items; they need a custom drag payload calling one shared install function alongside `"Add to Vehicle"`.
- **F11–F12 (Keys & Layout Mounts):** Core binds WASD, Q, E, F, R, T, U, C, Tab, Space, arrows, and digits 1–0. `#ui-bottom` holds the hotbar, left holds scene controls, and `#ui-right-column-1` is empty in core.
- **Data Model Consensus:** Child-to-parent pointers (`vehicle.system.ownerDriverId`, `driver.system.employerId`) beat Driver-side UUID lists/flags (preventing dual ownership and dead links). Pointers never grant permission; clear pointers on duplicate/import (`clearCreatedService` pattern). Use a cached index instead of repeated `game.actors` scans.

#### Seats 2, 3, 5, 6 — Cross-Cutting Findings
- **Seat 5 (WCAG 2.2 AA & CSS):** Baseline repo passes 16 stylesheet a11y tests + 10 focus tests. Every proposal needs semantic HTML controls as an authoritative non-pointer surface (ordinary accessible play cannot require GM override privileges!), `data-keyboard-focus="true"`, APG manual-activation tabs, strictly 1 polite + 1 urgent live region per window (no accidental `<output>`), 44×44 px primary / 32 px preferred compact (24 px floor), 320×256 px 400% zoom reflow (exempting only 2D map/drawing canvas), +40% localization resilience, opaque 6-digit hex tokens, and single trailing `@media (forced-colors: active)`.
- **Seat 3 (Visual):** Clean CAD/blueprint aesthetics (Options 9, 11, 16, 1, 7) dramatically outperform skeuomorphic props (Opt 2), deckbuilder cards (Opt 6), cockpit dials (Opt 5), and dual/exploded multi-layer drawings (Opts 8, 12, 15).
- **Seat 2 (Spatial UX) & Seat 6 (JS/Pacing):** Option 16 wins spatial map clarity; Option 14 wins modular resilience; Option 7 wins continuous Blueprint↔Catalogue synergy; Option 13 wins 5-phase timing literacy; Option 15's collapsible participant tower (NOT its 33-view Garage/gestures) and Option 10's persistent crew station tabs solve crowded 8-participant GM turns and multi-crew firing.

---

### Elimination Rationales (Bottom 11 Options)

- **Opt 10 — Multi-Crew Bridge Console (`7.4650`):** Narrowly missed Top 5 (#6). Best crew agency and mounted↔dismounted pacing, but penalized for decoy leaks (F3), truncated `−15 mph` braking (F5), weapon-assignment-implying tethers, hotbar/digit key clashes, and unresolved Foundry vehicle-OWNER permissions (F7). *Prime gem donor for Round 2/Spec.*
- **Opt 3 — MechLab & War Room (`7.3800`):** Fastest JS/pacing (`8.65`), but Tetris-style block grids falsely promise spatial adjacency packing rules, WASD/Q/E clashes with core Foundry, heavy RTS chrome crowds 1280×720, and Move+Fire mocked live together.
- **Opt 15 — Tabletop Pit-Wall & Telemetry Tower (`7.2375`):** Superb participant tower (`8.89` UX), eliminated for 33-view SVG maintenance bloat (Top+Side+End × 11 families), freehand maneuver guessing, and left-edge collision with Foundry scene controls. *Tower gem retained.*
- **Opt 9 — Inspector + Canvas Studio (`6.9675`):** Highest visual score (`8.85`), eliminated due to severe rules/platform defects: illegal `0.5"` bend showcase, decoy leaks (F3), D6 braking cap, invalid `pillion` crew role, and fatal permission-syncing from flag lists.
- **Opt 6 — Tactical Card Hand (`6.7525`):** High a11y score (`8.85`), eliminated because "dealt hand" framing contradicts Car Wars rules, shifting card order destroys veteran muscle memory, card soup scales poorly on big rigs, and off-genre deckbuilder chrome eats vertical map space.
- **Opt 11 — Minimalist Floating Chips + Command Palette (`6.6875`):** Strong Swiss visual craft (`8.70`) & discrete preview pattern (`8.00` FV14), fatally scored `3.90` on Rules for claiming "legal right now" while showing illegal `0.5"` bend/swerve, early fire, wrong D-cost, impossible `pivotChoices`, and `[DECOY]` redaction leaks. *Discrete preview & solid/dashed armor gems retained.*
- **Opt 5 — Diegetic Cockpit & Windshield HUD (`6.1450`):** First-person dashboard jars with top-down tactical map, wastes vertical height on analog dials, fails multi-car GM play, and breaks in light/forced-colors modes.
- **Opt 2 — Turning Key Tabletop (`6.0450`):** Reproduces physical prop clutter in tight melee, adds multiplayer networking/concealment leaks for shared tapes/slips, and fails accessibility/dark-mode ergonomics.
- **Opt 8 — Exploded 3-Layer CAD Wireframe (`5.8800`):** 33-layer maintenance bloat, empty-air Cycles, false 3-tier mechanical/hit-layer illusions (fails underbody-only helicopter turrets and facing-mounted droppers), and extra concealment leak surfaces.
- **Opt 4 — Radial Telemetry (`5.1375`):** Severe close-combat occlusion, nested 8-item ring overflow, misleading curved-bar space-vs-arc metaphor, and mandatory dual PIXI/HTML menu maintenance.
- **Opt 12 — Polar Arc & Chassis Radar (`5.1050`):** Structural geometry flaw (single center origin miscomputes non-turret mount arcs and `+4` point-blank range — e.g. `38.7°` center vs `58.0°` front mount!), Heading-Up disorientation, dual-SVG bloat, and duplicate hidden-token leak surface.

---

### Consolidated Steal-Worthy Gems Catalog

1. **Named maneuver handles with legal outcome ghosts** *(Opt 16)* — One handle = one named maneuver; illegal handles absent; `planVehicleMove` hot path.
2. **Movement-gated Fire band + stacked hit count + 5-phase forecast** *(Opt 13)* — Shows Move → Fire → Resolve order and `movementSchedule()` pips transparently.
3. **Absent-page separate public view + no placeholders** *(Opts 14, 16, 2)* — Zero locked tabs, hatching, slot counts, or gaps for non-inspectors; single GM-resolving line for hidden actors.
4. **Blank-unless-edited inline per-value overrides + "map said / used / reason" receipt** *(Opts 1, 14, 16)* — Minimal payloads; GM client re-derives untouched values.
5. **Bidirectional Blueprint ↔ Catalogue filtering + `Add to Vehicle: [bay]` + live ghost delta preview + variant folding** *(Opts 7, 16, 3, 1, 15)* — Instant car-building joy with full keyboard parity.
6. **Collapsible speed-ordered Participant Tower with word-based status tags** *(Opt 15)* — Instant GM × 4-NPC and multiplayer awareness without left-lane clash.
7. **Mounted ↔ Dismounted Crew Station Pills (`1`–`N`)** *(Opt 10)* — Continuous character identity from turret seat to on-foot `0.25"` pedestrian steps.
8. **Solid plastic / dashed metal armor bars + on-demand fractional hairlines + numbered 0-space ticks + compact 120 px arc inset + on-demand elevation cross-section** *(Opts 11, 12, 8)* — Maximum clarity across Dark, Light, and Forced-Colors modes.
9. **Discrete action-descriptor registry** *(Opt 11 / Seat 4)* — One shared `{ id, actor, token, payload, availability, preview }` driving strips, palettes, tabs, and gizmos without drift.
10. **Interior order as traced front-hit crates + length-equals-spaces bars** *(Opts 15, 13)* — Honest visualization of `interiorOrder` and `1/3` / `0.5` spaces without implying Tetris packing rules.

---

## Round 2: Top 5 Finalists Head-to-Head Stress Test

All 6 fresh independent council delegates stress-tested the Top 5 finalists (**Options 16, 14, 7, 13, and 1**) across six brutal Car Wars + Foundry v14 playtest scenarios:
- **S1:** 5-Phase High-Speed Duel (any-phase pre-movement speed change in 2.5 mph steps down to −45 mph / D11, full 1″ maneuver vs. straight 0.5″ fractional move, `assertMovementComplete` fire gate, `holdMovement`, simultaneous phase-end damage)
- **S2:** Map-Driven Ground Burst, Thrown Grenade & Touching-Counter Collision (map-click coords, auto-classified collision + exact `pivotChoices`, blank-unless-edited manual override)
- **S3:** Driver + Hired Crew Team + Multi-Car Fleet (child-to-parent pointers, Foundry `OWNER` reality, 2 owned cars + 2 hired gunners + 1 passenger jumping from moving car onto canvas as pedestrian token)
- **S4:** Complex 11-Family Wireframe & Separate Equipment Catalogue (Ten-Wheel Truck 12-facing Cab+Bed+BedBox, Cycle+Sidecar, Helicopter+Weapon Wings, `1/3` / `0.5` / `0`-space items, `interiorOrder`, drag-and-drop + `"Add to Vehicle"`, post-build lock reconciliation)
- **S5:** Concealment & Non-Inspector Honesty (separate public view with zero placeholders/locked pages/slot counts, `seesDecoys` strictly for fake weapon ports within `<= 1″`, single hidden-participant message)
- **S6:** Keyboard-Only / Screen-Reader / 320px 400% Zoom WCAG 2.2 AA Parity & Crowded 8-Participant 1280×720 GM Turn (zero Foundry keybinding clashes, single polite + urgent live region, 44px targets, zero interactive-PIXI single-point-of-failure)

### Round 2 Weighted Standings & Council Votes

| Rank | Opt # | Paradigm Name | Weighted | Vote Share | Rules (25%) | UX/IA (25%) | Visual (15%) | FV14 (15%) | A11y (10%) | JS/Pacing (10%) |
| ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **1** | **16** | **Tactical Canvas-First Workbench** | **8.6830** | **65% (Seats 1, 2, 3)** | **9.03** | **8.90** | **8.60** | 8.45 | 8.10 | 8.33 |
| 2 | 14 | Hybrid Modular Dock | 8.5660 | 25% (Seats 4, 6) | 8.77 | 8.72 | 7.95 | **8.92** | 7.95 | **8.68** |
| 3 | 7 | Spatial Split-Blueprint | 8.3910 | 10% (Seat 5) | 8.00 | 8.82 | 8.18 | 8.38 | **8.80** | 8.22 |
| 4 | 13 | Phase-Clock Ribbon & Encounter Rail | 7.7825 | 0% | 8.18 | 8.28 | 7.40 | 7.75 | 6.80 | 7.15 |
| 5 | 1 | Asphalt Lens | 7.6700 | 0% | 8.03 | 7.90 | 8.05 | 7.48 | 6.40 | 7.18 |

**Winner margin:** Option 16 beat #2 Option 14 by **+0.1170 weighted points** and won **65% of weighted council votes** (winning the two highest-weight seats — Rules 25% and UX 25% — plus Visual 15%).

### Per-Scenario Sub-Scores Across All 6 Seats

- **Option 16 (`8.6830`):** S1 (8.9 / 9.0 / 8.4 / 8.5 / 8.5 / 8.5), S2 (9.3 / 9.6 / 9.1 / 8.0 / 7.3 / 8.6), S3 (9.1 / 9.1 / 8.6 / 8.9 / 8.7 / 9.1), S4 (9.2 / 9.4 / 8.5 / 9.1 / 9.0 / 8.8), S5 (9.3 / 9.3 / 9.4 / 8.8 / 9.2 / 8.5), S6 (8.4 / 7.0 / 7.6 / 7.4 / 5.9 / 6.5).
- **Option 14 (`8.5660`):** S1 (8.6 / 8.2 / 7.8 / 8.9 / 8.0 / 8.6), S2 (8.9 / 9.2 / 7.9 / 8.8 / 8.4 / 9.2), S3 (8.7 / 9.3 / 7.1 / 8.8 / 8.1 / 7.8), S4 (8.6 / 8.8 / 7.5 / 8.8 / 7.9 / 8.6), S5 (9.5 / 9.2 / 9.5 / 9.2 / 9.3 / 9.4), S6 (8.3 / 7.6 / 7.9 / 9.0 / 6.0 / 8.5).
- **Option 7 (`8.3910`):** S1 (7.3 / 8.5 / 7.6 / 8.6 / 8.6 / 8.0), S2 (8.2 / 8.8 / 8.1 / 8.6 / 9.2 / 8.3), S3 (7.0 / 7.5 / 7.5 / 7.4 / 8.5 / 7.4), S4 (8.5 / 9.6 / 8.9 / 9.3 / 9.1 / 9.0), S5 (9.0 / 9.6 / 8.8 / 8.3 / 9.5 / 8.4), S6 (8.0 / 8.9 / 8.2 / 8.1 / 7.9 / 8.2).
- **Option 13 (`7.7825`):** S1 (9.2 / 9.4 / 9.3 / 8.7 / 9.0 / 7.8), S2 (8.4 / 8.6 / 7.2 / 8.0 / 5.7 / 7.9), S3 (8.1 / 8.0 / 7.4 / 8.3 / 5.8 / 7.2), S4 (7.6 / 8.1 / 6.4 / 7.3 / 7.5 / 6.8), S5 (8.5 / 8.9 / 8.3 / 7.3 / 7.4 / 7.4), S6 (7.3 / 6.7 / 5.8 / 6.9 / 5.4 / 5.8).
- **Option 1 (`7.6700`):** S1 (7.6 / 7.6 / 7.7 / 6.9 / 7.2 / 7.4), S2 (8.5 / 7.9 / 8.7 / 6.9 / 4.2 / 6.2), S3 (8.1 / 8.2 / 7.6 / 8.3 / 7.1 / 7.5), S4 (8.2 / 8.6 / 8.6 / 8.2 / 6.2 / 8.2), S5 (8.9 / 9.3 / 9.1 / 8.5 / 8.8 / 8.3), S6 (6.9 / 5.8 / 6.6 / 6.1 / 4.9 / 5.5).

### Additional Verified Rules & Foundry v14 Facts Surfaced in Round 2

#### Seat 1 — Rules Facts (R1–R10)
- **R1 (Fraction-first loses maneuver):** With a `1.5"` allowance, `1"` bend then `0.5"` straight is legal; moving `0.25"` or `0.5"` straight first forbids the bend (`consumeMovement`, `module/rules/movement.mjs`). With a `2"` allowance, `1"` straight then a bend is legal.
- **R2 (Braking brackets):** Chosen in `2.5 mph` steps, costed in `5 mph` brackets (`−12.5` & `−15` = `D1`; `−27.5` & `−30` = `D5`; `−42.5` & `−45` = `D11` + `1d6+3` tire damage). Heavy-duty brakes shift by `5 mph` up to `−50 mph` max.
- **R3–R4 (Controlled skid coupling & later costs):** Part of a bend or swerve (`+D1` per `¼"`; `45°` bend alone = `D3`, with `¼"` skid = `D4`). Aimed fire takes `−1`, `−3`, `−6`, or is **barred for the turn at `1"`**. Deceleration, forced skid next phase, and tire damage apply.
- **R5 (Shared speed window):** Opens every phase; closes for everyone once any counter moves in that phase. Each vehicle gets one speed change per turn.
- **R6 (Push choices):** T-boned *side* gives two corners; T-bone on an *end face* (e.g., truck cab back) still includes `straight`.
- **R7 (Boundary collisions):** On an exact arc boundary, `selectCollision` asks the defender which collision type applies. Vehicle collision resolution is GM-only (`collide`).
- **R8 (Encounter seat lock):** Ordinary seat, turret-gunner, and link assignment are refused during encounters. Incapacitated-driver takeover is a separate 25-phase action.
- **R9 (`jumpFromVehicle`):** Needs `OWNER` on person, vehicle, and vehicle token; left/right side; legal `¼"` square. Harness, closed wind shell, closed lift-body, or off-road ground refuse it. Immediate injury; movement and fire resume next turn.
- **R10 (`bedBoxArmor`):** Separate 6-facing armor board on top of the truck's 12 faces (`records.mjs`).

#### Seat 4 — Foundry v14 Platform Facts (N1–N6)
- **N1 (Raw planner leaks hidden objects):** `vehiclesNear` and `roadZones` (`gameplay.mjs:1951`, `:1072`) do not filter hidden Tokens or Drawings. Player preview snapshots MUST strip hidden Tokens, Drawings, and Regions **before** calling `planVehicleMove`. Neutral GM refusal when unfiltered check blocks a filtered-clear move.
- **N2 (Global preview wipe):** `clearPreview()` wipes previews on any Actor/Item/Token/Wall/Drawing update and `controlToken`. Must replace with session-scoped invalidation.
- **N3 (Out-of-turn planning refused):** Need explicit non-committable `"Exploratory preview (not your turn)"` mode.
- **N4 (`#ui-right-column-1` correction):** Core injects chat notifications and chat input into `#ui-right-column-1` at runtime (`chat.mjs:468`). Docks must share it intentionally rather than assuming emptiness.
- **N5 (Persistent panel refresh):** `refreshSheets` only updates `document.apps`; persistent docks need their own deduplicated subscription.
- **N6 (Prior plan conflict):** `docs/planning/ui-ux-plan.md` Principle 2 forbade competing workspaces and line 349 required `eventMode = "none"` on all overlays (`tests/canvas-overlays.test.mjs`). Stage 4 explicitly reconciles and supersedes those provisions while keeping **passive** overlays at `eventMode = "none"`.

---

## Final Tournament Decision

**CLEAR WINNER: Option 16 — Tactical Canvas-First Workbench** (`8.6830`, 65% weighted council vote share), elevated with the cohesive, non-Frankenstein architecture synthesized by Seats 1–6:
1. **Modular HTML Tactical Bar as the complete, accessible, zero-PIXI foundation** *(from Option 14 + Option 13 + Option 10 + Option 15)*: Fixed positional verb slots per mode, APG manual-activation persistent mounted↔dismounted Crew Tabs (turn-long `Fired` state + `OWNER` disclosure), compact 5-phase forecast pips (`"at current speed"`) + movement-gated `Move → Fire → Resolve` band + stacked queued hits, collapsible speed-ordered Participant Drawer (single neutral `"GM resolving"` line for hidden actors), and inline per-value blank-unless-edited overrides (`Map says…`, `Reset to map`, `map said / used / reason` receipt).
2. **Progressive, viewer-safe Canvas Gizmo Layer** *(Option 16 core + Seat 4 N1–N6 fixes + Seat 3 3-tier Zoom/Proximity LOD)*: Separate system-owned container on `ControlsLayer` (passive overlays remain `eventMode = "none"`), `DoorControl`-style pointer isolation, `planVehicleMove` hot path over a hidden-filtered snapshot, named maneuver handles + mount-origin sightlines + `pivotChoices` finishing-pose ghosts + `0.25"` pedestrian cells.
3. **Unified 11-Family Wireframe Blueprint + Standalone Tabbed Equipment Catalogue** *(Option 16 + Option 7 + Option 11 + Option 14)*: Honest proportional bars + exact numeric fractions (no misleading 6-cell packing grid), solid-plastic/dashed-metal armor bars, numbered `0`-space rails, dedicated 6-facing `bedBoxArmor` board, `interiorOrder` traced-front-hit crates, bidirectional Blueprint↔Catalogue filtering, `"All"` + exhaustive tested category tabs, variant folding, ghost delta totals, custom drag-and-drop payload + sticky-footer **`Add to Vehicle: [bay]`** retaining Catalogue focus, and a physically separate zero-tell public exterior view (`seesDecoys` strictly for fake weapon ports `<= 1″`).

Stage 4 specification and independent 6-seat verification loop proceed in `ui-ux-workbench-spec.md` and [its audit record](ui-ux-workbench-audit.md).
