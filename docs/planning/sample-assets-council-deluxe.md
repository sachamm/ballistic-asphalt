# Round 1 (Original / Deluxe 1985) Sample Assets Council Scorecard

Independent council quality tracking for Ballistic Asphalt's 100% clean-room
Round 1 sample assets library (`deluxe-1985`, 90 total assets).

- **Program tracking:** `#836` (`docs/planning/sample-assets-program.md`)
- **Council configuration** uses three independent review seats. The wave records identify the reviewers and the authorized Astra fallback.
  - **Seat 2 — Rules Compliance (40%):** Hard gate **`10.00 / 10.00`**
  - **Seat 3 — Gameplay Realism, Balance & Narrative (30%):** Floor **`>= 9.85 / 10.00`**
  - **Seat 4 — Clean-Room Provenance, Visual Alignment & Foundry v14 Technical (30%):** Floor **`>= 9.85 / 10.00`**
  - **Weighted Approval Floor:** **`>= 9.90 / 10.00`** with **`0`** open blockers
- **Formula:** `Weighted = 0.40 * Seat 2 + 0.30 * Seat 3 + 0.30 * Seat 4`

All 90 assets cleared the individual gates. The lowest weighted score was 9.943.
Council approval covers the sample content. Integration and live playtesting
are separate from this assessment.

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

## Wave R1-2A — Light vehicles (#865)

All 24 designs passed on a2e382680b89ac01bccbebabcd06285367da081c.
After Neon reached its quota, three independent Astra 6.3 High reviewers
applied the same thresholds. Rules count for 40%, gameplay and marketing
for 30%, and artwork and technical fit for 30%. After the Rampart Trike re-audit,
the weighted mean is 9.9730 and the lowest score is 9.946.
Every vehicle met the 9.90 floor,
earned 10.00 for rules and scored at least 9.85 on each other seat.

| Key | Vehicle | Rules | Gameplay | Art and import | Weighted |
| --- | --- | ---: | ---: | ---: | ---: |
| v-sub-commuter-d5 | Mesa Pocket 4 | 10.00 | 9.95 | 9.95 | 9.970 |
| v-sub-arena-d5 | Foundry Rivet S | 10.00 | 9.95 | 9.95 | 9.970 |
| v-cmp-courier-d5 | Mesa City Post | 10.00 | 9.95 | 9.95 | 9.970 |
| v-cmp-duel-d10 | Foundry Quarryman | 10.00 | 9.95 | 10.00 | 9.985 |
| v-cmp-patrol-d10 | Sentinel Warder C | 10.00 | 9.95 | 10.00 | 9.985 |
| v-mid-commuter-d10 | Foundry Ridgeway-4 | 10.00 | 9.90 | 9.95 | 9.955 |
| v-mid-arena-d15 | Foundry Anvil GT | 10.00 | 9.98 | 10.00 | 9.994 |
| v-mid-pursuit-d20 | Sentinel Pursuer M | 10.00 | 9.90 | 10.00 | 9.970 |
| v-mid-recon-d25 | Mesa Dusthound XR | 10.00 | 9.85 | 10.00 | 9.955 |
| v-lux-exec-d20 | Meridian Sovereign | 10.00 | 9.95 | 9.95 | 9.970 |
| v-lux-escort-d30 | Meridian Consulate | 10.00 | 9.90 | 9.95 | 9.955 |
| v-wgn-utility-d15 | Foundry Homestead | 10.00 | 9.95 | 10.00 | 9.985 |
| v-pkp-farm-d15 | Mesa Workhand 6 | 10.00 | 9.95 | 9.95 | 9.970 |
| v-van-med-d20 | Sentinel Mercy Van | 10.00 | 9.95 | 10.00 | 9.985 |
| v-cyc-courier-d5 | Cairn Dispatch 1 | 10.00 | 9.95 | 9.95 | 9.970 |
| v-cyc-street-d5 | Cairn Sparrow | 10.00 | 9.95 | 9.95 | 9.970 |
| v-cyc-scout-d10 | Cairn Ridgeback | 10.00 | 9.95 | 10.00 | 9.985 |
| v-cyc-sidecar-d10 | Cairn Tandem Lt | 10.00 | 9.98 | 10.00 | 9.994 |
| v-cyc-heavy-d15 | Cairn Breakwall | 10.00 | 9.98 | 9.95 | 9.979 |
| v-trk-lt-d5 | Cairn Tripod | 10.00 | 9.90 | 9.95 | 9.955 |
| v-trk-med-d10 | Mesa Dune Dart | 10.00 | 9.95 | 10.00 | 9.985 |
| v-trk-rev-d15 | Cairn Wedge R | 10.00 | 9.98 | 9.95 | 9.979 |
| v-trk-hvy-d20 | Sentinel Three-Point | 10.00 | 9.95 | 9.95 | 9.970 |
| v-trk-xl-d25 | Foundry Rampart Trike | 10.00 | 9.95 | 9.87 | 9.946 |

### Review and verification

- Rules reviewers caught invalid weapon links, tool storage and crew targeting
  claims. The recheck confirmed the one-third power threshold and corrected
  payload and trailer limits against Deluxe 1985 pp. 34 and 41.
- Gameplay review checked 31 driver assignments, loaded acceleration, separate
  sidecar limits and the instructions for mixed fire. The Ridgeway-4 accelerates
  at 10 mph/turn unloaded. The Dusthound XR keeps that rate through 95 lb of
  added load, then drops to 5. The Consulate cannot tow the planned Vault-20.
- The visual reviewer inspected all 24 images at 34d5a4b3 after revisions to
  the Wedge, Anvil and Breakwall. The final review confirmed identical artwork
  and provenance, 30 configured wheelguards and 15 driver targeting assignments.
- PR #977 (`eb2bae077016a5f32a883edfb0c2c61e363b9299`) fixed two-paragraph dealer
  brochure rendering in `module/services/sample-library.mjs`. After Seat 4 rated
  the Rampart Trike `9.60` **HOLD** at `1db135ba6f`, the PR replaced
  `assets/samples/deluxe/vehicles/v-trk-xl-d25.jpg` with newly generated artwork
  showing the reversed trike on a proving ground. Claude Opus 5.6 conducted an independent
  read-only Seat 4 re-audit at `29821b18f84390363e908252932bfa14b7b23877`
  (JPEG SHA-256 `7a594ca64de015715a79a3e589005c3132be70119dbe6b1278f7511c50482701`).
  The replacement scored **`9.87 / 10.00` PASS**, above the `9.85` threshold.
  Live Foundry acceptance remains open on #865.
- All 15 sample tests passed. Foundry v14.371 schemas accepted 24 vehicles and
  145 items. All 24 built in a gameplay fixture with the settings below.
  Document creation was simulated. No live Foundry world was tested.

### GM setup and current runtime limits

Enable the Compendium publication for the first build of the Meridian Consulate,
Foundry Homestead, Mesa Workhand 6 and Cairn Dispatch 1. The current runtime
gates their hitches on that setting. Initialize each vehicle and assign crew.
On the Wedge R, assign the front rotary gun and micro-missile launcher to
the weapon link after import. Only the selected weapon receives the aiming bonus.

The general engine recalculates top speed and power capacity, adds a subcompact
handling bonus and uses different aerodynamic equipment costs and weights.
The rules score covers Deluxe construction. Full runtime parity remains unverified.

---

## Wave R1-2B — Heavy vehicles and aircraft (#894)

All 25 designs passed with no open council blockers. Independent Astra 6.3
High reviewers covered the three seats while Neon was unavailable. The
weighted mean was 9.9804 and the lowest score was 9.961.

| Key | Vehicle | Rules | Gameplay | Art and import | Weighted |
| --- | --- | ---: | ---: | ---: | ---: |
| v-10w-open-d30 | Crossroads Flatline | 10.00 | 9.95 | 10.00 | 9.985 |
| v-10w-box-d40 | Crossroads Haulbox | 10.00 | 9.96 | 9.96 | 9.976 |
| v-10w-chilled-d40 | Crossroads Glacier | 10.00 | 9.98 | 9.99 | 9.991 |
| v-10w-tank-d60 | Crossroads Cistern | 10.00 | 9.94 | 9.94 | 9.964 |
| v-10w-tipper-d60 | Crossroads Quarry Tipper | 10.00 | 9.98 | 9.99 | 9.991 |
| v-bus-mini-d25 | Highline Hopper | 10.00 | 9.93 | 9.96 | 9.967 |
| v-bus-mini-lux-d30 | Meridian Parlor Mini | 10.00 | 9.92 | 9.95 | 9.961 |
| v-bus-30-d40 | Highline Crosstown 30 | 10.00 | 9.94 | 9.95 | 9.967 |
| v-bus-40-d80 | Highline Flagship 40 | 10.00 | 9.97 | 9.98 | 9.985 |
| v-trl-mini-d5 | Crossroads Pod-3 | 10.00 | 9.97 | 10.00 | 9.991 |
| v-trl-flat-d10 | Crossroads Deck-10 | 10.00 | 9.98 | 10.00 | 9.994 |
| v-trl-van-d20 | Crossroads Vault-20 | 10.00 | 9.96 | 9.99 | 9.985 |
| v-trl-reefer-d30 | Crossroads Frost-25 | 10.00 | 9.98 | 9.97 | 9.985 |
| v-trc-cab-d40 | Crossroads Draught Cab | 10.00 | 9.94 | 9.98 | 9.976 |
| v-trc-long-d60 | Crossroads Linehaul 60 | 10.00 | 9.98 | 9.91 | 9.967 |
| v-trc-mil-d80 | Sentinel Garrison Tractor | 10.00 | 9.97 | 9.99 | 9.988 |
| v-semi-flat-d30 | Crossroads Deck-40 | 10.00 | 9.96 | 9.99 | 9.985 |
| v-semi-van-d60 | Crossroads Citadel-40 | 10.00 | 9.98 | 9.98 | 9.988 |
| v-semi-tank-d80 | Crossroads Refinery-40 | 10.00 | 9.97 | 9.99 | 9.988 |
| v-semi-dump-d100 | Sentinel Bulwark-40 | 10.00 | 9.98 | 9.94 | 9.976 |
| v-hel-one-d40 | Kestrel Pipit | 10.00 | 9.97 | 9.97 | 9.982 |
| v-hel-small-d60 | Kestrel Goshawk | 10.00 | 9.97 | 10.00 | 9.991 |
| v-hel-std-d100 | Kestrel Petrel | 10.00 | 9.98 | 9.95 | 9.979 |
| v-hel-trn-unl | Kestrel Albatross | 10.00 | 9.97 | 9.93 | 9.970 |
| v-ghp-lux-d60 | Kestrel Nomad Air | 10.00 | 9.96 | 9.97 | 9.979 |

### Review history and limits

- The first pass at aaaf2e40 identified rescue winch installations, cargo
  guidance and six illustrations for revision. Gameplay and visual reviewers
  reassessed all 25 at 12fc9e3c. The sample files survived the base refresh
  unchanged.
- At 2290807b reviewers confirmed the Goshawk's purchased door and 550 lb
  of spare lift, plus the three right-side winch mounts. The Petrel artwork
  passed at 2cfb4b05 after moving the visible winch to starboard.
- At f57082bc rules and gameplay reviewers confirmed the Frost-25's corrected
  35 Deluxe freight spaces. The cross-edition limit is 32 spaces and 2,163 lb.
  Artwork scores carry forward for unchanged images.
- Foundry v14.371 schemas accepted 25 vehicles and 102 equipment items.
  Local gameplay fixtures covered occupied builds and 16 towing combinations.
  Document creation was simulated. No live world was tested. See the
  [program guide](sample-assets-program.md) for publication settings,
  manual helicopter door handling and differences between rulesets.

---

## Wave R1-3A — Arenas and road encounters (#916)

All seven maps passed independent Astra 6.3 High review while Neon was
unavailable. The weighted mean was 9.9580 and the lowest score was 9.943.
No council blockers remain.

| Key | Map | Rules | Gameplay | Art and import | Weighted |
| --- | --- | ---: | ---: | ---: | ---: |
| m-arena-foundry-bowl | Foundry Bowl | 10.00 | 9.95 | 9.97 | 9.976 |
| m-arena-crossfire-pit | Crossfire Pit | 10.00 | 9.90 | 9.98 | 9.964 |
| m-arena-split-oval | Split-Deck Oval | 10.00 | 9.95 | 9.96 | 9.973 |
| m-arena-scrapyard-gauntlet | Scrapyard Gauntlet | 10.00 | 9.90 | 9.95 | 9.955 |
| m-road-overpass-ambush | Interstate Overpass Ambush | 10.00 | 9.90 | 9.91 | 9.943 |
| m-road-canyon-switchback | Canyon Switchback Pass | 10.00 | 9.95 | 9.88 | 9.949 |
| m-road-strip-crossroads | Suburban Strip Crossroads | 10.00 | 9.85 | 9.97 | 9.946 |

The initial review at f169089b found incomplete artwork credits and
ambiguous tie scoring on Interstate Overpass Ambush. At 1f9e083b the
visual reviewer verified the procedural drawing tools and all seven
unchanged JPEGs. Rules and gameplay reviewers confirmed the revised
scenario guides and legal Crossroads maneuvers at 91e46578.

Strict Foundry v14.371 schema checks covered seven scenes, seven journals,
123 Regions and 416 Walls. Local tests covered all 55 drop directions,
road routes, arena clearances and building collapse. The GM tracks scoring
and updates native Walls for breaches where indicated. The road encounters
at the port and canyon use coordinate-based starts. Route checks assume
successful handling rolls and clear paths. Live multiplayer balance remains
untested.

---

## Wave R1-3B — Truck stops, military sites and off-road encounters (#923)

All nine passed independent Astra 6.3 High review at 59ecdd72. The
weighted mean was 9.9667 and the lowest score was 9.958.

| Key | Map | Rules | Gameplay | Art and import | Weighted |
| --- | --- | ---: | ---: | ---: | ---: |
| m-stop-iron-mesa | Iron Mesa Fuel & Rig Plaza | 10.00 | 9.95 | 9.96 | 9.973 |
| m-stop-crossroads-oasis | Crossroads Oasis Compound | 10.00 | 9.94 | 9.95 | 9.967 |
| m-mil-fort-redoubt | Fort Redoubt Checkpoint | 10.00 | 9.90 | 9.96 | 9.958 |
| m-mil-heliport-depot | Heliport Supply Depot | 10.00 | 9.94 | 9.96 | 9.970 |
| m-mil-proving-grounds | Proving Grounds Motor Pool | 10.00 | 9.91 | 9.97 | 9.964 |
| m-off-dry-wash | Dry Wash Badlands | 10.00 | 9.93 | 9.95 | 9.964 |
| m-off-timberline-creek | Timberline Creek Crossing | 10.00 | 9.92 | 9.95 | 9.961 |
| m-off-alkali-flats | Alkali Flats & Sinkholes | 10.00 | 9.95 | 9.94 | 9.967 |
| m-off-quarry-ridge | Quarry Rim Ridge Trail | 10.00 | 9.95 | 9.97 | 9.976 |

The council identified missing sight screens, underspecified boulder
behavior and differences between Deluxe and the shared water rules.
The revised maps have 24 basalt Walls and 38 sight-only rubble Walls.
The GM applies the Deluxe water slowdown and tire targeting restriction,
handles displaced boulders and judges elevated sight over rubble.
After review, 893155b3 clarified exact depletion in the journal and
added a regression for impacts below, at and above 150 DP. That value
is a scenario choice for the large boulders.

Route tests assume successful control rolls and no hostile damage.
On Timberline's straight approaches Copper links earlier. Ice South
can match its timing with two quarter-inch drifts east before the ford.
Strict Foundry v14.371 schema checks covered all 16 scenes and journals,
226 Regions and 862 Walls. Live multiplayer balance remains untested.
