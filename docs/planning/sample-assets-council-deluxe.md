# Round 1 (Original / Deluxe 1985) Sample Assets Council Scorecard

Independent council quality tracking for Ballistic Asphalt's 100% clean-room
Round 1 sample assets library (`deluxe-1985`, 90 total assets).

- **Program tracking:** `#836` (`docs/planning/sample-assets-program.md`)
- **Council configuration:** 3-seat Gemini Neon (Medium) audit panel per user
  directive:
  - **Seat 2 — Rules Compliance (40%):** Hard gate **`10.00 / 10.00`**
  - **Seat 3 — Gameplay Realism, Balance & Narrative (30%):** Floor **`>= 9.85 / 10.00`**
  - **Seat 4 — Clean-Room Provenance, Visual Alignment & Foundry v14 Technical (30%):** Floor **`>= 9.85 / 10.00`**
  - **Weighted Approval Floor:** **`>= 9.90 / 10.00`** with **`0`** open blockers
- **Formula:** `Weighted = 0.40 * Seat 2 + 0.30 * Seat 3 + 0.30 * Seat 4`

---

## Wave R1-1 — 25 Original Deluxe 1985 Drivers (`#858`)

- **Status:** **PASS** (25 / 25 assets approved, 0 open blockers)
- **Audited Content SHA:** `9b45feaaa3b47d9a7ff69e3ae81355d94bd4c274`
  (rebased onto `#857` tip `c59471e0c01ce42bac1a84313776ed977b6c0fcd` with Round 4 and Round 5 remediation below)
- **Mean Scores:** Seat 2 **`10.00 / 10.00`** | Seat 3 **`9.93 / 10.00`** (`9.928`) | Seat 4 **`10.00 / 10.00`** | Weighted **`9.98 / 10.00`** (`9.9784`)

### Audit Iteration History

| Round | Commit | Seat 2 (Rules) | Seat 3 (Narrative) | Seat 4 (IP/Visual/v14) | Outcome & Key Remediation |
| --- | --- | :---: | :---: | :---: | --- |
| Round 1 | `d0cd4342` | `9.80` BLOCK | `9.67` BLOCK | `9.55` BLOCK | 25/25 portraits `10.00`. Caught Rookie string `campaign.log` entries, Ace `summary` log fields, duplicate handles/nicknames/hooks, and stat recitations. |
| Round 2 | `9da69fec` | `9.88` BLOCK | `9.87` BLOCK | `9.99` PASS | Unified `{ month, note }` logs across all 25 drivers, shifted 3 Aces' specific SP to 5 specific + 5 general, deduplicated all handles/nicknames/hooks, hardened tests. Caught 3 prose-vs-loadout mismatches (`Priya`, `Hector`, `Samira`) and 3 residual stat-recitation sentences. |
| Round 3 | `9b45feaa` | **`10.00` PASS** | **`9.93` PASS** | **`10.00` PASS** | Fixed all 3 prose-vs-loadout mismatches (`Priya`, `Hector`, `Samira`) and trimmed 6 stat recitations (`Devon`, `Caleb`, `Simone`, `Rafael`, `Yvette`, `Gideon`). Unanimous 25/25 approval with 0 remaining defects prior to independent Codex pre-review. |
| Round 4 | `a6461782` | **`10.00` PASS** | *unchanged* | **`10.00` PASS** | Post-Codex pre-review remediation (foundation `11917f44`): moved 13 vehicle-stowed `tools` from `personalGear` (`storedIn: "vehicle"`) to `vehicleGear`, split 6 grouped grenades into individual entries, linked `system.wornArmor` in `importSampleDriver`, upgraded round-trip tests to verify real `carriedGE`/`grenadeItemRefusal`/`personalLauncherRounds`/`characterSkill`/`fundsBalance`/`wornArmor`, and aligned Hector Salazar's role label to medium cycle & sidecar. Confirmed 25/25 `10.00` by Seat 2 and Seat 4. |
| Round 5 | *post-Codex final* | *delta* | *delta* | *delta* | Addressed final Codex re-check items (foundation `c59471e0`): preserved explicit trailer `gunner` crew assignments in `importSampleDriver` (tested across all 60 driver-vehicle imports including `v-trl-van-d20` and `v-semi-dump-d100`), specified exact vehicle nicknames on all 13 `vehicleGear` notes (resolving Priya/Owen ambiguity), updated Amara's month 44 log to `standard utility airframe`, and aligned Claire/Elena/Gideon descriptions in `sample-assets-program.md`. |

### Per-Driver Weighted Scorecard (25 / 25 Approved)

| # | Key | Driver (Handle) | Tier | Seat 2 (40%) | Seat 3 (30%) | Seat 4 (30%) | Weighted | Status |
| ---: | --- | --- | --- | ---: | ---: | ---: | ---: | :---: |
| 1 | `d-rookie-nadia-okafor` | Nadia Okafor (`Pinch`) | Tier 1 Rookie | 10.00 | 9.95 | 10.00 | 9.99 | PASS |
| 2 | `d-rookie-tomas-herrera` | Tomas Herrera (`Clip`) | Tier 1 Rookie | 10.00 | 9.90 | 10.00 | 9.97 | PASS |
| 3 | `d-rookie-devon-bates` | Devon Bates (`Socket`) | Tier 1 Rookie | 10.00 | 9.90 | 10.00 | 9.97 | PASS |
| 4 | `d-rookie-mei-lin-zhou` | Mei-Lin Zhou (`Waybill`) | Tier 1 Rookie | 10.00 | 9.95 | 10.00 | 9.99 | PASS |
| 5 | `d-rookie-caleb-foster` | Caleb Foster (`Harrow`) | Tier 1 Rookie | 10.00 | 9.90 | 10.00 | 9.97 | PASS |
| 6 | `d-regular-priya-nair` | Priya Nair (`Apex`) | Tier 2 Regular | 10.00 | 9.90 | 10.00 | 9.97 | PASS |
| 7 | `d-regular-hector-salazar` | Hector Salazar (`Switchback`) | Tier 2 Regular | 10.00 | 9.90 | 10.00 | 9.97 | PASS |
| 8 | `d-regular-claire-bennett` | Claire Bennett (`Docket`) | Tier 2 Regular | 10.00 | 9.95 | 10.00 | 9.99 | PASS |
| 9 | `d-regular-kenji-watanabe` | Kenji Watanabe (`Kite`) | Tier 2 Regular | 10.00 | 9.90 | 10.00 | 9.97 | PASS |
| 10 | `d-regular-marcus-reed` | Marcus Reed (`Triage`) | Tier 2 Regular | 10.00 | 9.95 | 10.00 | 9.99 | PASS |
| 11 | `d-pro-elena-morales` | Elena Morales (`Camber`) | Tier 3 Pro | 10.00 | 9.95 | 10.00 | 9.99 | PASS |
| 12 | `d-pro-darius-cole` | Darius Cole (`Axle`) | Tier 3 Pro | 10.00 | 9.95 | 10.00 | 9.99 | PASS |
| 13 | `d-pro-hannah-lindholm` | Hannah Lindholm (`Warden`) | Tier 3 Pro | 10.00 | 9.95 | 10.00 | 9.99 | PASS |
| 14 | `d-pro-rajiv-desai` | Rajiv Desai (`Updraft`) | Tier 3 Pro | 10.00 | 9.90 | 10.00 | 9.97 | PASS |
| 15 | `d-pro-samira-haddad` | Samira Haddad (`Crosshair`) | Tier 3 Pro | 10.00 | 9.90 | 10.00 | 9.97 | PASS |
| 16 | `d-vet-victor-kowalski` | Victor Kowalski (`Kingpin`) | Tier 4 Veteran | 10.00 | 9.95 | 10.00 | 9.99 | PASS |
| 17 | `d-vet-simone-laurent` | Simone Laurent (`Velvet-Brake`) | Tier 4 Veteran | 10.00 | 9.95 | 10.00 | 9.99 | PASS |
| 18 | `d-vet-garrett-shaw` | Garrett Shaw (`Spike-Line`) | Tier 4 Veteran | 10.00 | 9.90 | 10.00 | 9.97 | PASS |
| 19 | `d-vet-amara-mensah` | Amara Mensah (`Hoist`) | Tier 4 Veteran | 10.00 | 9.95 | 10.00 | 9.99 | PASS |
| 20 | `d-vet-owen-callahan` | Owen Callahan (`Redline`) | Tier 4 Veteran | 10.00 | 9.95 | 10.00 | 9.99 | PASS |
| 21 | `d-ace-rafael-ortega` | Rafael Ortega (`Torque`) | Tier 5 Ace | 10.00 | 9.90 | 10.00 | 9.97 | PASS |
| 22 | `d-ace-linnea-bergstrom` | Linnea Bergstrom (`Fifth-Wheel`) | Tier 5 Ace | 10.00 | 9.95 | 10.00 | 9.99 | PASS |
| 23 | `d-ace-malcolm-tate` | Malcolm Tate (`Ceiling`) | Tier 5 Ace | 10.00 | 9.95 | 10.00 | 9.99 | PASS |
| 24 | `d-ace-yvette-delgado` | Yvette Delgado (`Hairpin`) | Tier 5 Ace | 10.00 | 9.90 | 10.00 | 9.97 | PASS |
| 25 | `d-ace-gideon-kessler` | Gideon Kessler (`Dead-Center`) | Tier 5 Ace | 10.00 | 9.95 | 10.00 | 9.99 | PASS |

*(Individual row scores rounded to two decimals: `9.985` displays as `9.99`; exact mean across 14 rows at `9.985` and 11 rows at `9.970` is `9.9784`, rounded to `9.98`.)*

---

## Pending Round 1 Waves

| Wave | Scope | Assets | Status |
| --- | --- | ---: | :---: |
| Wave R1-2A | Light vehicles (14 cars, 5 cycles/sidecars, 5 trikes) | 24 | Pending |
| Wave R1-2B | Heavy & air vehicles (5 ten-wheelers, 4 buses, 4 car trailers, 3 tractors, 4 40' semis, 4 helicopters, 1 hybrid) | 25 | Pending |
| Wave R1-3A | Battlemaps Part A (4 arenas, 3 road encounters) | 7 | Pending |
| Wave R1-3B | Battlemaps Part B (2 truck stops, 3 military bases, 4 off-road scenes) | 9 | Pending |
