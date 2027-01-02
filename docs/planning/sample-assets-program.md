# Ballistic Asphalt Sample Assets Program

Plan and canonical roster for Ballistic Asphalt's 100% clean-room original sample
asset library, authored in two sequential rounds:

1. **Round 1 — Original (`deluxe-1985` / Deluxe Edition 1985):** 90 assets
   (25 drivers, 49 vehicles, 16 tactical battlemaps).
2. **Round 2 — Classic (`classic-2014` + Compendium 2e / Catalogs):** 97+ assets
   (25 drivers, 56+ vehicles across all 11 families, 16 expansion battlemaps).

Every asset is authored from scratch (zero publisher stock designs, prose,
artwork, coined names, or trademarks) and evaluated individually by a 4-seat
Gemini Neon (High) council:

| Seat | Role | Weight | Gate |
| --- | --- | ---: | --- |
| Seat 1 | Authoring Thread (Neon High) | — | Verifier 0 errors |
| Seat 2 | Rules Compliance Auditor (Neon High) | 40% | **10.00 / 10.00** |
| Seat 3 | Gameplay Realism, Balance & Narrative/Marketing Reviewer (Neon High) | 30% | >= 9.85 |
| Seat 4 | Clean-Room Provenance, Visual Alignment & Foundry v14 Technical Reviewer (Neon High) | 30% | >= 9.85 |

Weighted approval floor: **>= 9.90 / 10.00**, **10.00 / 10.00** rules compliance,
and **0** open blockers.

---

## Non-Overlap Boundary

Sample assets live exclusively in additive paths so in-flight work on `#817`
(UI/UX redesign) and `#827` (Deluxe 1985 ruleset backend) stays untouched:

- `module/data/samples/{deluxe,classic}/*.mjs`
- `module/services/sample-library.mjs`
- `assets/samples/{deluxe,classic}/{drivers,vehicles,maps}/*.jpg` (+ append-only
  7-column SHA-256 rows in `assets/SOURCES.md`)
- `tests/support/deluxe-1985-verifier.mjs`
- `tests/sample-library.test.mjs`, `tests/samples-*.test.mjs`
- `docs/planning/sample-assets-*.md`

---

## Fictional Manufacturers (Original IP)

| Key | Manufacturer | Specialty |
| --- | --- | --- |
| `foundry` | Foundry Motor Works | Industrial sedans, midsize arena builds, pickups, and armored vans |
| `mesa` | Mesa Fabrication | Desert subcompacts, compacts, off-road utility builds, and trail trikes |
| `meridian` | Meridian Coachbuilders | Executive luxury cars, diplomatic wagons, VIP coaches, and road tourers |
| `cairn` | Cairn Cycle & Trike | Solo motorcycles, sidecar rigs, courier bikes, and reversed trikes |
| `crossroads` | Crossroads Heavy Industries | Ten-wheel cabs, carriers, car trailers, tractors, and 40-foot freight trailers |
| `highline` | Highline Transit Corp. | Minibuses, municipal coaches, luxury tour buses, and medical transports |
| `kestrel` | Kestrel Rotorcraft | Utility, rescue, reconnaissance, and transport helicopters plus road-air hybrids |
| `sentinel` | Sentinel Fleet Systems | Police pursuers, armored couriers, convoy escorts, and defense contracts |

---

## Division Brackets

| Key | Label | Maximum Vehicle Cost |
| --- | --- | ---: |
| `div5` | Division 5 | $5,000 |
| `div10` | Division 10 | $10,000 |
| `div15` | Division 15 | $15,000 |
| `div20` | Division 20 | $20,000 |
| `div25` | Division 25 | $25,000 |
| `div30` | Division 30 | $30,000 |
| `div40` | Division 40 | $40,000 |
| `div60` | Division 60 | $60,000 |
| `div80` | Division 80 | $80,000 |
| `div100` | Division 100 | $100,000 |
| `unlimited` | Unlimited (100+) | No cap (> $100,000) |

---

## Skill Tiers (Deluxe 1985 pp. 26–28)

Deluxe 1985 uses exactly **10 core skills** (`driving`, `cyclist`, `trucker`,
`helicopterPilot`, `gunnery`, `handgunner`, `running` [free at `0`],
`martialArts`, `paramedic`, `mechanic` [`-1..+3`]). Starting characters receive
30 points (plus free Running `0`), and every non-Mechanic level costs a flat
**10 points** (even above `+3`). Acquiring a new non-Mechanic skill after
creation costs 10 points, `$1,000`, and 3 downtime months.

| Key | Tier | Primary Skill | Total Career Skill Points | Typical Prestige |
| --- | --- | --- | --- | --- |
| `rookie` | Tier 1 — Rookie | `+0` | 30–40 | 0–3 |
| `regular` | Tier 2 — Regular | `+1` | 50–70 | 2–7 |
| `pro` | Tier 3 — Pro | `+2` | 80–110 | 8–14 |
| `veteran` | Tier 4 — Veteran | `+3` | 120–160 | 15–22 (25% discount) |
| `ace` | Tier 5 — Ace | `+4` to `+6` | 170–260 | 25–42 (50% discount) |

---

## Round 1 Canonical Roster — Original (Deluxe 1985)

### 25 Sample Drivers (5 per Skill Tier)

**Tier 1 — Rookie (`+0`)**
1. `d-rookie-nadia-okafor` — Nadia Okafor (Subcompact arena novice)
2. `d-rookie-tomas-herrera` — Tomas Herrera (Light cycle parcel courier)
3. `d-rookie-devon-bates` — Devon Bates (Municipal commuter & volunteer mechanic)
4. `d-rookie-mei-lin-zhou` — Mei-Lin Zhou (Township minibus apprentice driver)
5. `d-rookie-caleb-foster` — Caleb Foster (Farm pickup hand & trike tinkerer)

**Tier 2 — Regular (`+1`)**
6. `d-regular-priya-nair` — Priya Nair (Division 10 compact arena circuit regular)
7. `d-regular-hector-salazar` — Hector Salazar (Medium cycle & sidecar highway courier)
8. `d-regular-claire-bennett` — Claire Bennett (Regional armored utility wagon parcel runner)
9. `d-regular-kenji-watanabe` — Kenji Watanabe (Reversed trike street racer)
10. `d-regular-marcus-reed` — Marcus Reed (Field paramedic & ambulance van operator)

**Tier 3 — Pro (`+2`)**
11. `d-pro-elena-morales` — Elena Morales (Division 15 arena & desert-trial specialist)
12. `d-pro-darius-cole` — Darius Cole (Long-haul ten-wheel freight captain)
13. `d-pro-hannah-lindholm` — Hannah Lindholm (County sheriff pursuit officer)
14. `d-pro-rajiv-desai` — Rajiv Desai (Utility helicopter charter pilot)
15. `d-pro-samira-haddad` — Samira Haddad (Convoy escort & heavy trike marksman)

**Tier 4 — Veteran (`+3`)**
16. `d-vet-victor-kowalski` — Victor Kowalski (Armored semi-rig freight boss)
17. `d-vet-simone-laurent` — Simone Laurent (Executive close-protection chauffeur)
18. `d-vet-garrett-shaw` — Garrett Shaw (Highway patrol tactical pursuer lead)
19. `d-vet-amara-mensah` — Amara Mensah (Search-and-rescue rotorcraft commander)
20. `d-vet-owen-callahan` — Owen Callahan (Division 30/40 veteran circuit duelist)

**Tier 5 — Ace (`+4` to `+6`)**
21. `d-ace-rafael-ortega` — Rafael Ortega (Championship arena ace & chief builder)
22. `d-ace-linnea-bergstrom` — Linnea Bergstrom (High-threat convoy tractor commander)
23. `d-ace-malcolm-tate` — Malcolm Tate (Special-operations transport pilot)
24. `d-ace-yvette-delgado` — Yvette Delgado (Elite sidecar-and-car mercenary lead)
25. `d-ace-gideon-kessler` — Gideon Kessler (Unlimited-class defense test pilot & master gunner)

### 49 Sample Vehicles (9 Core Deluxe 1985 Families + Grasshopper Hybrids — 10 Distinct Roster `family` Keys, All 11 Divisions)

**Light Vehicles — Wave R1-2A (24 Vehicles)**
*Cars (14):*
1. `v-sub-commuter-d5` — Mesa Pocket 4 (subcompact, Div 5, commuter)
2. `v-sub-arena-d5` — Foundry Rivet S (subcompact, Div 5, arena)
3. `v-cmp-courier-d5` — Mesa City Post (compact, Div 5, delivery)
4. `v-cmp-duel-d10` — Foundry Quarryman (compact, Div 10, arena)
5. `v-cmp-patrol-d10` — Sentinel Warder C (compact, Div 10, police)
6. `v-mid-commuter-d10` — Foundry Ridgeway-4 (midsize, Div 10, commuter)
7. `v-mid-arena-d15` — Foundry Anvil GT (midsize, Div 15, arena)
8. `v-mid-pursuit-d20` — Sentinel Pursuer M (midsize, Div 20, police)
9. `v-mid-recon-d25` — Mesa Dusthound XR (midsize, Div 25, off-road/scout)
10. `v-lux-exec-d20` — Meridian Sovereign (luxury, Div 20, executive)
11. `v-lux-escort-d30` — Meridian Consulate (luxury, Div 30, convoy escort)
12. `v-wgn-utility-d15` — Foundry Homestead (wagon, Div 15, commuter/utility)
13. `v-pkp-farm-d15` — Mesa Workhand 6 (pickup, Div 15, off-road/utility)
14. `v-van-med-d20` — Sentinel Mercy Van (van, Div 20, medical/delivery)

*Cycles & Sidecars (5):*
15. `v-cyc-courier-d5` — Cairn Dispatch 1 (light cycle, Div 5, delivery)
16. `v-cyc-street-d5` — Cairn Sparrow (light cycle, Div 5, arena)
17. `v-cyc-scout-d10` — Cairn Ridgeback (medium cycle, Div 10, off-road/scout)
18. `v-cyc-sidecar-d10` — Cairn Tandem Lt (medium cycle + light sidecar, Div 10, delivery/escort)
19. `v-cyc-heavy-d15` — Cairn Breakwall (heavy cycle + heavy sidecar, Div 15, escort/arena)

*Trikes (5):*
20. `v-trk-lt-d5` — Cairn Tripod (light trike, Div 5, commuter/arena)
21. `v-trk-med-d10` — Mesa Dune Dart (medium trike, Div 10, off-road/scout)
22. `v-trk-rev-d15` — Cairn Wedge R (reversed medium trike, Div 15, arena)
23. `v-trk-hvy-d20` — Sentinel Three-Point (heavy trike, Div 20, police/escort)
24. `v-trk-xl-d25` — Foundry Rampart Trike (extra-heavy reversed trike, Div 25, convoy escort)

**Heavy & Air Vehicles — Wave R1-2B (25 Vehicles)**
*Ten-Wheel Trucks (5 — both cabs, all 5 beds):*
25. `v-10w-open-d30` — Crossroads Flatline (cab-over, open bed, Div 30, construction/utility)
26. `v-10w-box-d40` — Crossroads Haulbox (long-hood, box bed, Div 40, freight)
27. `v-10w-chilled-d40` — Crossroads Glacier (cab-over, chilled bed, Div 40, cold-chain delivery)
28. `v-10w-tank-d60` — Crossroads Cistern (long-hood, tank bed, Div 60, fuel/industrial)
29. `v-10w-tipper-d60` — Crossroads Quarry Tipper (cab-over, tipper bed, Div 60, mining/military)

*Buses (4 — all 3 bodies + luxury seating):*
30. `v-bus-mini-d25` — Highline Hopper (minibus, Div 25, municipal shuttle)
31. `v-bus-mini-lux-d30` — Meridian Parlor Mini (minibus w/ luxury seating, Div 30, executive)
32. `v-bus-30-d40` — Highline Crosstown 30 (30-foot bus, Div 40, regional transit)
33. `v-bus-40-d80` — Highline Flagship 40 (40-foot bus w/ luxury seating, Div 80, executive/command)

*Car Trailers (4 — mini, flatbed, box, Deluxe reefer):*
34. `v-trl-mini-d5` — Crossroads Pod-3 (mini cargo trailer, Div 5, delivery)
35. `v-trl-flat-d10` — Crossroads Deck-10 (10-foot flatbed, Div 10, utility/escort)
36. `v-trl-van-d20` — Crossroads Vault-20 (20-foot box trailer, Div 20, freight)
37. `v-trl-reefer-d30` — Crossroads Frost-25 (25-foot Deluxe reefer, Div 30, cold-chain)

*Tractors (3 — cabover, longnose, sleepers):*
38. `v-trc-cab-d40` — Crossroads Draught Cab (cabover tractor, Div 40, freight)
39. `v-trc-long-d60` — Crossroads Linehaul 60 (sleeper longnose tractor, Div 60, long-haul convoy)
40. `v-trc-mil-d80` — Sentinel Garrison Tractor (sleeper cabover tractor, Div 80, military)

*40-Foot Semi & Full Trailers (4 — flatbed, box/van, tanker, and dumper):*
41. `v-semi-flat-d30` — Crossroads Deck-40 (40-foot flatbed semi, Div 30, freight/ramps)
42. `v-semi-van-d60` — Crossroads Citadel-40 (40-foot box full trailer, Div 60, armored freight)
43. `v-semi-tank-d80` — Crossroads Refinery-40 (40-foot tank semi, Div 80, fuel convoy)
44. `v-semi-dump-d100` — Sentinel Bulwark-40 (40-foot dumper full trailer, Div 100, military)

*Helicopters & Grasshopper (5 — all 4 heli bodies + car Grasshopper):*
45. `v-hel-one-d40` — Kestrel Pipit (one-seat stowaway helicopter, Div 40, scout)
46. `v-hel-small-d60` — Kestrel Goshawk (small helicopter, Div 60, rescue/medical)
47. `v-hel-std-d100` — Kestrel Petrel (standard helicopter, Div 100, patrol/escort)
48. `v-hel-trn-unl` — Kestrel Albatross (transport helicopter, Unlimited, military airlift)
49. `v-ghp-lux-d60` — Kestrel Nomad Air (luxury Grasshopper hybrid, Div 60, executive/tactical)

#### Building the heavy and air samples in Foundry

For the full set, enable **Compendium, second edition (1990)** and **Truck Stop
(1983)** in the world's publication settings before the first build. These are
the sources the current general engine checks for equipment and vehicle types.
The sample designs and their brochure figures use Deluxe 1985. Assign the
listed crew and passengers, including any luxury seats, before building.

- The Dispatch 1 can pull the Pod-3 with 335 lb of parcels on an otherwise
  stock bike. The Homestead and Deck-10 share 885 lb of extra load.
- Use the Glacier for the Vault-20 or Frost-25. The Consulate can escort the
  Vault but lacks the power to tow it. Check acceleration after adding freight.
- All three tractors can pull each of the four 40-foot trailers as supplied.
  The Citadel and Bulwark have front wheels. Trailers have no propulsion
  charge of their own.

The Goshawk includes a purchased right cargo door. The Petrel and Albatross
have that door as standard under Deluxe. All three winches mount on the right.
The current cargo-door controls exclude helicopters, so handle opening and
closing these doors at the table.

The general engine recalculates speed, powered vehicle capacity and truck
tire durability. The Nomad Air's road acceleration rises from 5 to 15 mph
per turn in that engine. Its flight acceleration stays at 5. The Frost-25's
refrigeration conversion also differs between editions.

| Frost-25 | Deluxe 1985 brochure | General engine |
| --- | ---: | ---: |
| Price | $28,950 | $28,630 |
| Total spaces | 42 | 39 |
| Maximum loaded weight | 10,710 lb | 11,900 lb |

Deluxe rounds the refrigeration loss down to four of the original 46 spaces.
The installed equipment and gunner use seven, leaving 35 for freight.
For a build playable under both sets of limits, use at most 39 total spaces
and keep the loaded trailer at or below 10,710 lb.

### 16 Sample Tactical Battlemaps (Base/Deluxe Terrain Only)

#### Importing a tactical map

In a Deluxe test world, a GM can use this Script macro to create a new
Scene and a matching scenario Journal Entry. Replace the key with any
entry below. Each run creates a separate copy and leaves the active Scene
unchanged.

~~~js
const {DELUXE_MAP_BY_KEY} = await import("./systems/ballistic-asphalt/module/data/samples/deluxe/maps.mjs");
const {importSampleMap} = await import("./systems/ballistic-asphalt/module/services/sample-library.mjs");
const sample = DELUXE_MAP_BY_KEY["m-mil-fort-redoubt"];
await importSampleMap(sample, {user: game.user, createScenarioJournal: true});
console.table(sample.spawns);
~~~

Open the scenario guide for starting speeds and victory conditions. Place
vehicle tokens separately. The console table gives counter centers in pixels
from the upper left and headings in degrees clockwise from north. Keep the
original dimensions, zero padding and 100-pixel grid at 15 feet per square.
Changing the background scale alone will separate the markings from their
terrain. The GM tracks scoring and marks breaches over the static artwork.

**Part A — Wave R1-3A (4 Arenas + 3 Road Encounters)**
1. `m-arena-foundry-bowl` — Foundry Bowl (classic walled oval with corner barriers & center hazard)
2. `m-arena-crossfire-pit` — Crossfire Pit (compact indoor arena with four destructible pillars & ramps)
3. `m-arena-split-oval` — Split-Deck Oval (flat high-speed dual-lane oval with elevated inner bunkers, ramps & lane dividers; banked curves deferred to Round 2)
4. `m-arena-scrapyard-gauntlet` — Scrapyard Gauntlet (tight urban scrap maze with rubble, debris & choke alleys)
5. `m-road-overpass-ambush` — Interstate Overpass Ambush (divided highway beneath ramp abutments & drop-off edges)
6. `m-road-canyon-switchback` — Canyon Switchback Pass (winding two-lane cliff road with one-way edge drop-offs)
7. `m-road-strip-crossroads` — Suburban Strip Crossroads (four-way intersection with collapsible storefronts & curbs)

**Part B — Wave R1-3B (2 Truck Stops + 3 Military Bases + 4 Off-Road Scenes)**
8. `m-stop-iron-mesa` — Iron Mesa Fuel & Rig Plaza (fortified interstate truck stop with fuel islands & heavy bay)
9. `m-stop-crossroads-oasis` — Crossroads Oasis Compound (walled highway oasis with service bunkers & outer ditches)
10. `m-mil-fort-redoubt` — Fort Redoubt Checkpoint (armored border gate with heavy walls, guardhouses & barriers)
11. `m-mil-heliport-depot` — Heliport Supply Depot (twin landing pads, bunker fuel depot & perimeter road)
12. `m-mil-proving-grounds` — Proving Grounds Motor Pool (vehicle park, warehouse blocks, ramps & live test lane)
13. `m-off-dry-wash` — Dry Wash Badlands (arroyo floor, gravel bars, rock outcrops & shallow crossing)
14. `m-off-timberline-creek` — Timberline Creek Crossing (dirt trail crossing a fordable creek with deep pools & ditches)
15. `m-off-alkali-flats` — Alkali Flats & Sinkholes (high-speed dust basin dotted with ditches, boulders & rubble)
16. `m-off-quarry-ridge` — Quarry Rim Ridge Trail (terraced off-road ledges with steep one-way drop-off edges)

---

## Round 2 Overview — Classic (2014) + Compendium / Catalogs

Begins only after all 90 Round 1 Original (Deluxe 1985) assets achieve
`>= 9.90 / 10` (`10.00 / 10` rules compliance). Expands to all 11 vehicle
families (`sedan`, `camper`, `car5`, metal armor, gas engines, racing bodies,
boats, personal watercraft, amphibious hulls, hovercraft, dual-flatbed semis)
and expansion terrain (`slope`, `woods`, `brush`, `hole`, `pit`, `ceiling`).
