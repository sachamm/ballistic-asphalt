# Changelog

## 0.2.0-alpha.1 — first public alpha (unreleased)

- New worlds default to Deluxe Edition (1985) with ten phases per turn.
  Classic (2014) remains available with five.
- Deluxe 1985 adds an 11-beat Phase Strip, Master Phase Matrix, secret ACC
  locks in the active GM browser's local storage with simultaneous reveal,
  reflex-based **Jump In**, per-turn Phase Stops, **Skip** for empty phases
  and immediate firing before or after movement. Chat protects hidden
  participants, and the registered `TacticalToken` supports native Foundry
  movement (#1029). Base-level Luck grants +1 on open rolls as written
  (Classic p. 41, #1034).
- The Tactical Workbench brings together the Tactical Bar, Driver Hub, Vehicle
  Blueprint and Equipment Catalogue, with canvas gizmos and a side-elevation view.
- The Sample Library offers 50 drivers and 105 vehicles across both rulesets
  and 70 shared battlemaps.

- Reconciliation documentation sync (`#39`): updated `docs/reconciliation/`
  (`compendium-1990.md`, `deluxe-1985.md`, `sunday-drivers.md`,
  `catalog-from-hell.md`, `catalog-2039.md`, and `README.md`) to reflect
  currently implemented Track A/B/C rules, `#27` equipment/character systems,
  and enabled `#28` vehicle families on `main`, while preserving unbuilt and
  `#24`-blocked items accurately. A second pass covers the Deluxe and Vehicle
  Guide 2 entries below.
- Compendium moving-vehicle boarding and Sunday Drivers GM tools (`#27`):
  - **Moving-vehicle climbing, dropping, notice & rooftop riding (Compendium
    pp. 45–46):** gated behind `compendium-2e-1990`; `boardMovingVehicle`
    resolves 10–40 mph climbing (non-cumulative tractor/side shifts, Acrobatics
    bonus), dropping from above (body targets, elevation/reach checks, double
    tractor fall damage), vehicle-to-vehicle transfers (measured from actual
    roof offset), being-noticed rolls, 1-second stand-up delay, rooftop
    movement (1–3 sq/turn on oversized vehicles and pickup beds with per-phase
    and per-turn rate tracking), attacking vehicle weapons from atop (auto 1
    damage, 50% armor bypass), swinging down, and D2+ hazard / D3+ maneuver
    stay-on checks.
  - **Sunday Drivers hidden foot movement & faster out-of-contact turns
    (Sunday Drivers pp. 11–12):** gated behind `sunday-drivers-1982`; GM-only
    `hiddenFootMovement` manages `open`/`building`/`park` zones, `token.hidden`
    visibility, GM firing reveals (`markFired`), and re-hide distance rules
    (park ≥3" moved and >6" from enemies); GM-only `fastForwardOutOfContact`
    advances turns phase-by-phase until first hostile line of sight across walls
    and resumes on the next phase.
- Compendium clones and optional weight-based encumbrance (`#27`):
  - **Clone bank & memory storage (Compendium pp. 43–44):** gated behind
    `compendium-2e-1990`; `cloneService` tracks growing clones ($10,000,
    1 month, monotonic unique IDs, tied to `campaign.months`), first programming
    ($1,000), monthly reprogramming ($3,000), unprogrammed upkeep ($1,000/month
    with memory blanking after >1 month and arrears checks derived from campaign
    time), permanent memory storage units ($25,000; 800 lb / 6 spaces cargo),
    dead-body readability checks (unburned, ≤10 hits, ≤24h or ≤168h if frozen
    within 24h), body transport fees (≥$5,000), and GM-confirmed clone
    activation with skill rollback or full-memory dead-body transfer.
  - **Optional weight-based encumbrance (Compendium p. 49):** gated behind
    `compendium-2e-1990` plus explicit opt-in (`alternateEncumbrance` world
    choice setting `"ge"`/`"weight"`, default `"ge"`, or per-character
    `setEncumbranceMode` with persisted holsters 0–6 and slings 0–2), with
    printed item weights, hand/holster/sling/backpack/vest limits enforced in
    `personalEquipment`, Bodybuilding lifting shifts, speed penalties (−1 to −4
    squares, 121–200 lb every-other-turn rest), and body-weight percentage
    swimming encumbrance.
- Fixes to backpacks, sprinting, moving boarding and fast-forward (`#27`):
  - With weight-based encumbrance, a backpack laid down is limited in pounds.
    One left too full after a switch back to Classic can still be unpacked.
  - A sprint takes the full speed loss of a heavy load.
  - Someone who climbs or drops onto a vehicle lands at the nearest point of its
    roof, at its height, and cannot fire until they are standing. A miss puts
    them on the vehicle's own road level.
  - Fast-forward does not run while a guided missile is in flight, and stops
    before two vehicles would meet on the way.
- Window throws land on the destination level and recognize openings in
  older buildings on the thrower's level. Collapse damage accounts for
  climbing and flight. Aimed vehicle fire can build a sustained bonus
  against the same building or lamppost.
- Boarding checks sled cargo and carrying capacity, then clears the throttle.
  Hand and vehicle fire use towing speed. Land equipment changes leave water
  handling intact. Bombs account for darkness and blindness, strike the roof
  section below the impact and apply one cluster burst per actor. Direct
  cluster hits also use burst damage rules for metal armor.
- Compendium combat and physical skills (Compendium 2e 1990, pp. 40–42; `#27`):
  gated behind `compendium-2e-1990`, adding `Acrobatics` (enemy to-hit penalty
  `−⌊level/2⌋` against conscious on-foot targets, `1d6−4` stunt injury when
  missing a skill check by 5+, plus `acrobaticsJumpBonus` GM reference and
  `acrobaticsBoardingBonus` helper for moving-vehicle boarding), `Archery`
  (to-hit bonus on bows/crossbows and +1 Archery point per fight in which the
  character attacks with a bow), `Blade` (edged-weapon to-hit bonus, Compendium
  sword preset at $75 / 3 lb / 2 GE / 7+ / `1d6−3`, and defender-owned Blade
  parry cancelling queued blade hits or rolling standalone against an attacker
  margin), `Bodybuilding` (repeating 3-level cycle updating character max DP
  additively, body weight, and +25 lb lifting helpers for optional alternate
  encumbrance), `Explosives` (2d6 mishap table on failed checks and opt-in
  emplacement checks), `Stealth` (on-foot, not under direct observation, with
  lighting/terrain/camouflage modifiers), and full `Swimming` rules (speed by
  skill, water clothing GE without double-counting diving sets, encumbrance
  penalties/sinking, 90° per-step turn enforcement in deep water, deep-water
  swimming movement, and underwater breath-holding timer alongside existing
  life-jacket and diving-tank checks).
- Aim at building walls or lampposts, shoot at someone leaning out, and
  resolve missed shots by story. Shared walls open on both sides. Collapse
  reaches upper floors and loose objects. Blast reach counts elevation (#37).

- Classic (2014) gaps found by the rules check (#37):
  - Repair damage now replaces a broken or destroyed weapon link or smart link,
    an Easy job at the link's full price (p. 41).
  - No more than three mechanics may work on one item in the same hour (p. 41).
  - Weapons, accessories and power units can be bought damaged at their salvage
    value (p. 52). Resale prices are unchanged.
  - A vehicle destroyed by an exploding fire is a burned-out wreck, with nothing
    to salvage (p. 52).
  - New open roll, two dice plus Luck, for what no skill covers (pp. 38, 41).
  - Races can have checkpoints and can separate vehicles that finish in the same
    phase. The race controls no longer need Dueltrack (p. 5).
  - New highway chase controls: a road-fork roll and six debris counters dropped
    ahead of the lead car (pp. 5-6).
  - A design can put its power plant, crew and cargo in any order from front to
    back (p. 29). Existing designs keep the order they had.
  - Tires can burn while a vehicle with fireproof armor stays unlit. Its fire
    extinguisher and foam put them out (pp. 31, 48-49). A fire weapon aimed at a
    tire now carries its fire modifier.
  - The driver of a struck vehicle may choose the corner it turns about when it
    is pushed, and a push can go on through a maneuver. By default it now turns
    about a corner of the struck side (pp. 19-20).

- Hand throws count height up and down. A ground burst can use a selected
  vehicle's speed. If a counter crosses an arc boundary, the defender gets
  the better movement modifier (#37).

- Added amphibious hull controls and publication-aware boat and helicopter
  fittings to design and campaign purchases. Diver sleds use the personal
  equipment list (#27, #28).

- From Deluxe (1985) and Vehicle Guide 2 (1987), two books a GM can now allow
  (`#27`):
  - Optional critical hits (Deluxe p. 18): a 12 to hit goes past the armor, or
    does double damage where there is none. Off by default.
  - Light tire chains (Deluxe p. 32): $20 a tire, no weight, and no loss of
    speed or handling.
  - Luxury seats in a minibus (Deluxe p. 38), with or without Truck Stop.
  - A body-freezing unit (Vehicle Guide 2 p. 56) carries one dead person, whose
    150 lb count in every kind of craft.
  - A second electric power plant (Deluxe p. 30), beside the first or in the
    cargo area. Change over when one runs down, or let it feed the lasers and
    other electronics. A blast inside the vehicle reaches both plants, a
    plant-shorting rocket empties each one it damages, and neither can be the
    largest car plant with a heavy-duty transmission.

- Mounts and fittings from the 1990 Compendium (`#27`):
  - Metal hubs (p. 85): on a vehicle with metal armor, up to two points of
    metal on a wheel's outside.
  - A turret for one targeting laser (p. 85), fixed or pop-up: for a car of
    any size, or a sidecar, with no other turret.
  - A cover over one weapon's firing port (p. 82): other players do not see
    the weapon listed until its first shot blows the cover away.
  - A second driver position (p. 89): a gunner can take the controls, or the
    driver take them back, as a firing action.
  - Weapon pods on cycles (p. 82): a pair of one-space pods on the sides, for
    a cycle without a sidecar.
  - A mechanic can add extra power cells to a finished car, cycle or trike
    (p. 51), a Very Hard job in the vehicle fittings list.
  - Rocket magazines (p. 84) for every single rocket: armor-piercing,
    incendiary, smoke, tear gas and training loads, guided missiles, the
    plant-shorting rocket and the 1992 catalogue's large rocket. An empty
    magazine is lost when the armor over it is breached.

- Radar-seeking rockets from the 1990 Compendium (p. 83; `#27`): any rocket
  weapon, joined to a radar detector and switched on, fires by itself at a
  radar source in its arc, incoming radar-guided missiles included.

- The 1990 Compendium's radio blocker (pp. 87–88; `#27`): switched on, it
  silences radio, limpet beacons and radar within 3 miles, and takes
  radar-guided missiles and radio-driven vehicles within 1 mile out of control.
  Bomb releases lose the help of radar under a blocker, and against a target
  hidden from radar, as other shots do.

- Two ways to hide from radar from the 1990 Compendium (pp. 50, 87; `#27`):
  radar-proof armor, plain or fireproof, that a radar finds only on a 6 on one
  die once in ten turns, and a radar coat for each armor location that is gone
  with the first hit there. Both need the Compendium setting.

- The 1990 Compendium's tank gun for oversized vehicles, with its three special
  shells, and mines thrown straight at a vehicle by the mine thrower (p. 77;
  `#27`).

- Enabled ten-wheel trucks, drag racers, car trailers, tractors and semitrailers,
  boats and personal watercraft, hovercraft, and helicopters (#28, #186).
  Buses and trucks now use Trucker. Driving reduces the untrained penalty.
  GMs should review existing bus drivers. A driver with Driving alone now
  takes a two-point handling penalty. Bus pods remain available under #680.

- Added standalone torpedo options, wire steering and automatic sonar,
  decoy and hull contacts. Added Compendium laser tuning and a Catalog
  towing sled for divers (#27, #28).

- Radio trigger for grenades from 2039 Catalog Update (p. 32; `#27` Pack V4):
  `+$50` radio fuse option on personal grenades (gated on `catalog-2039-1989`
  and `compendium-2e-1990` radio detonators) replacing the timer so landed
  grenades wait silently until remotely triggered via `radioSignal` with a
  carried detonator transmitter (using the existing radio roll, range penalty,
  and retry cooldown rules).

- Added helicopter bomb drops, cluster bursts and external rack capacity.
  Vehicle anti-aircraft missiles now distinguish flying and grounded targets (#28).

- Sunday Drivers residuals (2nd ed. 1982, pp. 3–5, 11, 22; `#27` Pack V4):
  optional `sunday-drivers-1982` world publication setting; pedestrian-carried
  mines ($50, 2 GE, 5 lb) and spikes ($20, 2 GE, 5 lb) with on-foot
  `dropCarriedHazard` placement (standing, running 1-on-1d6 scatter, window
  1–3-on-1d6 scatter within 1", spotted within 6"); Communications Center
  scrambling radio ($2,000, 0 lb, 0 spaces, 1 DP, 25-mile range) and 30-ft RV
  stock design (`overlandTourer`, built on the `bus30` hull gated with
  `BUSES_OFFERED`); and street scenery rules & GM `resolveStreetScenery`
  service for chains across a street, lamp posts, park trees/grass, overhead
  walkways (10 DP, rubble, collapse injury ignoring body armor underneath),
  and building partitions (3 pts or grenade, never counting toward collapse).

- New foam rockets and one-shot dischargers from Catalog from Hell (pp. 31–32,
  54, 204; `#27` Pack V2): foam warheads for all 11 vehicle rocket weapons at
  1/2× cost with dice-scaled persistent foam counters (1/2" × 1/2", 1" × 1",
  1" × 2"), paint-cloud blinding on struck vehicles, and cumulative fire
  extinguishing (1 on 1d6, +1 per extra hit up to 1–5); plus chaff ($50),
  fake/dummy ($5), foam ($25, 1/2" × 1/2"), hot smoke ($65), and sand ($25)
  dischargers.

- Truck Stop residuals (1983, secs. 3, 7, 10; `#27` Pack V4): optional
  `truck-stop-1983` world publication setting; luxury bus seating (3 spaces,
  200 lb, $500 per seat on buses); flat campaign recharging rates by vehicle
  size ($20 cycle, $50 car, $100 oversized; 10 minutes, alongside Classic's
  unit-rate default); over-5× mass collision placement, speed, and hazard
  outcomes across head-on, rear-end, sideswipe, and T-bone impacts; and GM
  fixed artillery support (10-turn reload, 8d6 direct / 3d6 3" burst, 30 lb /
  $150 shells, 12-mile range, base to-hit 13 with cumulative +1 spotter bonus
  down to 6 stationary or 9 moving at 30 mph or less).

- New sand rounds and hot smoke from Catalog from Hell (pp. 19, 35, 38; `#27`
  Pack V2): sand bags for oil and paint guns ($10 / 5 lb, 1/2" × 1/2" ground
  counter with no direct vehicle effect, negating covered oil and ice and
  extinguishing covered burning oil); and hot smoke at 1.5× shot cost across
  smokescreens, heavy-duty smokescreens, smoke gas streamers, smoke rockets,
  and hot smoke chemical mines ($55 / 5 lb) blocking infrared lasers, sights,
  and goggles.

- Dueltrack residuals (1986, p. 12, pp. 14–17, back cover; `#27` Pack V4):
  explicit HC 8–9 control table columns (safe across all speeds up to 300 mph);
  metal armor wreck salvage (Easy, 1 point lost), same-body/facing reuse (Easy),
  cross-body/facing conversion (Very Hard, 10% weight loss, rounded down with
  leftover scrap), and scrap patching (Hard, 1 point per roll, 1.5× cost and
  1.5× scrap metal weight); articulated mount ($500, 50 lb, 1 space) and ring
  mount ($1,000, 200 lb, 4 spaces, no top armor, max 1, 90°/turn swing); and
  opt-in low-tech campaign setting (`lowTechCampaign`) with rarity multipliers,
  construction limits, bare-skin bodywork (2/1 metal points), 1–2 pass-through
  roll, and whole-crew interior burst damage.

- New ordinary vehicle mines and incendiary spikes from Catalog from Hell
  (pp. 15, 34–35, 38; `#27` Pack V2): military-flagged heavy mine dropper from
  p. 15 text (not the column-shifted p. 204 summary row; $1,500, 250 lb, 4
  spaces, 3 DP, 10 mines at $200 / 20 lb, 3d6 underbody, 2d6 tires and
  pedestrians within 1", plus remote, dual, wide-trigger/spider at $300 /
  2d6+1 underbody / 1d6+1 tires and pedestrians, and proximity-fuse loads);
  antipersonnel mines ($25 / 3 lb, triggered by pedestrians on foot, 2d6 to
  pedestrians and exposed cycle riders within 1", 1d6 to tires, 0 to
  underbody); chemical mines for smoke ($45), paint ($45), and tear gas ($125)
  at 5 lb each releasing a 1" × 1" cloud with no blast damage; and incendiary
  tire spikes ($50 / 5 lb, one-use counter, 1d6−1 to all tires, fire modifier
  2 for 2 turns unless fireproof).

- New ordinary vehicle direct-fire and grenade weapons from Catalog from Hell
  (pp. 6, 17–20, 22–23, 29; `#27` Pack V2): military tagging (`military` flag
  and list label) on the heavy recoilless rifle, super rocket, automatic
  grenade launcher, and high-velocity grenades; heavy rotary machine gun
  (to-hit 6, 4d6, $7,000, 650 lb, 3 spaces, 5 DP, 10 shots at $75 / 15 lb,
  area effect, all machine-gun ammo variants, turret-only on oversized
  vehicles and front/rear-only elsewhere, cumulative D1 firing hazard on
  non-oversized vehicles including area sweeps); and automatic grenade
  launcher (to-hit 7, $5,000, 250 lb, 2 spaces, 3 DP, 20-round built-in
  rotary magazine, 1–3 grenade salvos sharing one to-hit roll with separate
  scatter, standard AGL rounds at +$20 / 5 lb / 400" / 4" per phase, standard
  GL ammo at 4 lb / 60", and military high-velocity grenades at +$50 / 8 lb /
  20"–650" / 8" per phase).

- New Dueltrack low-tech personal weapons (1986, p. 16): bow ($50, 2 GE, 7+,
  1d6−2, 1-turn reload, $2 arrows @ 10/GE), crossbow ($75, 3 GE, 6+, 1d6−3,
  2-turn reload, $2 bolts @ 10/GE), tripod anti-vehicle crossbow ($100, 6 GE
  carried / 0 GE deployed, 7+, 2d6 full vehicle damage, $5 bolts @ 5/GE,
  4-turn solo / 2-turn helper reload, shifted 4"/8"/12" range bands), pike
  ($80, 3 GE, 8+, 1d6−3, 2-square reach, set vs. charge 7+ / 2d6, mounted
  charge 8+ / 1d6 per 25 mph up to 3d6 breaking >50 mph), bricks ($5, 1 GE,
  8+, 1d6−4, 5" range), and fire bomb ($25, 1 GE, 9+, impact 3/4" burning
  square, 1d6 ped / half veh, +4 fire vs. engine or fuel tank).

- Catalog from Hell (#27, pp. 44, 46, 48–49, 52–53, 71, 91). Pickups can
  trade cargo for a larger cab. Side and rear turrets share the facing's
  armor. Retractable brush blades take a firing action to move. Military
  ammunition protection vents through the roof, with overhead damage for
  the GM to apply. Five-space pod data respects existing body limits.

- Catalog from Hell (#27, pp. 61, 73, 76–77, 140). Fit an ammunition
  ejector or a stabilizer before building. Check environmental hazards
  with a vehicle or portable detector. A communications laser can open
  a channel through a working receiver on the facing it hits.

- Added gated boat and helicopter fittings from Catalog from Hell
  (#27, pp. 15, 25–26, 121–122, 126, 129). Check wing loads, mast
  sight lines, external keel effects and quiet propulsion. Track
  depth charges and torpedoes by phase. Charge launches use current
  firing penalties and area sweeps respect sea conditions. Underwing
  pod balance includes protection and fittings. The GM resolves underwater
  contacts and applies blast damage. Both family gates remain off.
- Packed weapons retain the value and weight of fittings. Ejection clears
  burst settings. Communications computers follow computer repair rules.

- New sourcebook personal tactical hardware from the 2036 Catalog Update
  (p. 33), 2038 Catalog Update (p. 37), and Catalog from Hell (p. 141):
  homing beacon ($250, 1 GE, hand-placed on vehicle exterior with active
  switch, +2 to hit for radar- and laser-guided weapons, 2-in-6 diversion
  within 4" with self-fire immunity and multi-beacon chaining), tripod
  wire-guided missile ($500 launcher, 5 GE, 3d6, to-hit 7, 1 shot, $2,000
  CPS, 3 GE reloads, full phase-end wire-guided flight), and pedestrian
  discharger mounts (discharger cost +$25, 2 GE, 2-second setup /
  firing-action takedown, wired plunger and remote detonation for all ten
  field-laying and burst-charge dischargers).

- New personal weapons from Catalog from Hell (pp. 134, 136–137):
  rifle-launched grenade adapter (+$150 on rifles, +$5/grenade surcharge, 15"
  max range, host rifle to-hit, 3-second attach / 1-second remove, blocks
  normal rifle fire until launched or removed), needle gun ($100, 2 GE,
  to-hit 6) and needle pistol ($50, 1 GE, to-hit 7, 15" range) in soporific
  ($1/shot) and neurotoxin ($2/shot) loads with armor penetration rolls,
  end-of-turn drug DP progression and 2d6 action checks, and stun gun ($750,
  2 GE, to-hit 7, unlimited ammo, 5" max range, −2 vs riot shields, blocked
  by vehicular armor, and armor-modified 1d6 stun/unconsciousness table).

- Fit and armor bus airfoils, aim at individual foils, and track life jackets,
  diving gear and leaking tanks on characters (2039 Update pp. 28, 30–31).
  The floating decoy (p. 9) stays behind the existing boat gate.

- Set each smoke or chaff rocket's distance before a fight, deploy or cut
  loose a rear drag chute, and connect automatic weapons to damage sensors
  or crew deadman switches (2036 Update pp. 14–15, 38 and 2038 Update p. 14).

- The 2035 Catalog (pp. 24, 26) adds paid pickup conversions and universal
  turret refits. The 2036 Update (p. 32) adds suppressors for vehicle machine
  guns and rotary machine guns, with sound and flash ranges in attack reports.

- New sourcebook personal gear from the 2036 Catalog Update (pp. 17, 32–33)
  and Catalog from Hell (pp. 140–142): anti-vehicular ammunition for five
  hand weapons (light/heavy/machine pistol, SMG, rifle; 15× shot price, full
  damage to vehicular armor and components), thermite limpet mine ($80, 1 GE,
  fire modifier 3 / burn duration 1), heavy limpet mine ($250, 2 GE,
  emplacement-only with 3d6 direct damage), mirrored goggles ($25, 0 GE,
  glare/searchlight protection like tinted goggles), and hand-weapon silencer
  / flash suppressor (half base weapon cost, 0 GE, audible within 1/2" and no
  visible muzzle flash).

- New gated Compendium tractor and 40-foot trailer gameplay services, refit
  parity and designer controls (pp. 18–19, 62–64; gated behind
  `RIGS_OFFERED = false` until `#186` live checks): fifth-wheel/kingpin
  coupling and GM repair (`coupleTrailer`), in-play kingpin release
  (`releaseTrailer`), linked movement with 90° jackknife checks, GM
  coupling/plate/leg damage (`damageFifthWheel`), 5-phase retractable
  windjammer (`toggleWindjammer`), assault ramp drop/close
  (`toggleAssaultRamp`), vehicle-as-cargo ramp loading (`rampCargo`), 40-foot
  flatbed 3d6 spill checks, loose semi/plate/full-trailer turn-end and firing
  rules, campaign refit parity, and gated sheet designer controls.

- New escape gear from the Compendium (pp. 85–86): vehicle ejection seats
  ($500 standard with hang glider, $400 Option 1 without glider or parachute,
  $500 Option 2 with parachute; 100 lb, 0 spaces, single-seat crew assignment,
  unabortable 3-phase firing delay, lost top armor except turret until $300
  rocket/roof panel replacement between encounters, 10-phase 1"/phase climb at
  −6 to hit, Option 1 `3d6+3` impact-armor-only fall with cloning-scan limit
  note, Option 2 1"/turn parachute descent at −2 to hit and `1d6-4` minus 1
  per prior landing) and hang glider ($500, 60 lb cargo / 1 space, 1 GE
  carried; >=50 ft launch, 20 mph average, HC 2, 15 mph stall requiring
  immediate dive, Veer/Drift only with Rotate refused, GM-updraft climbing,
  and D6 overhead helicopter rotor-wash turbulence hazard).

- New gated Compendium tractor and 40-foot trailer rules, construction and
  schema (pp. 18–19, 29, 42, 62–64, 82; gated behind `RIGS_OFFERED = false`
  until live Foundry v14 verification on `#186`): all four tractor bodies
  (standard/sleeper cabover and longnose, solo HC 0 / coupled HC 1, Heavy
  suspension included, Standard/Heavy/Extra-Heavy chassis, Regular/Large/Super
  truck plants and Large/Super truck gas engines only, 10 matching truck tires,
  sleeper 3-space areas, 8-DP fifth wheel at -6 to hit and $150/DP repair,
  plastic fifth wheel guard up to 200 lb with D3 maneuver cap), all six
  40-foot trailer bodies (flatbed, dual-level flatbed, box, chilled, tank and
  dumper at $40 / 18 lb armor across 10 locations, 8 rear truck tires on semis
  or +2/+4 front on 10-/12-wheel full trailers, 5-DP landing legs at -5 to hit,
  standard/explosive/quick-release kingpins, wheel and assault ramps with
  vehicle-as-cargo space formula, dual turrets, front fixed weapon and
  front-half dropped weapon bans, flatbed 6-space rear box at $11 / 5 lb and
  overload spill checks, tanker 20-plastic/4-metal minimum, dumper 10-space
  weapon cap), semi-trailer emergency plate, tractor windjammer with mileage
  table, retract mechanism and turret front-arc block, `trucker` skill (-2 HC
  with Driver, -4 without), 90° jackknife, 2.5 mph ultra-slow moves, loose semi
  vs full trailer profiles, and big-rig steamrollering.

- New personal weapons from the Compendium (pp. 31, 48–49): one-shot
  anti-aircraft missile launcher ($1,000, 5 GE, 4d6, to-hit 7 vs aerial
  targets / 11 vs grounded targets, 1 shot disposable, 2" burst, full damage
  to vehicles) and portable flamethrower (PFT: $750 empty / $875 loaded, 5 GE,
  1d6, to-hit 6, 5 shots at $25 each, 50 lb empty / 75 lb loaded, 1 space
  cargo, 5" max range, fire modifier 3 / burn duration 2, standard smoke cloud
  toward target, halves pedestrian speed while carried, 2 DP hit on 1–2 with
  fatal explosion + random smoke cloud on a 1 on a second die).

- New personal weapons from the Compendium (pp. 47–48): single-barrel and
  double-barrel rocket-shell guns (single: $1,200, 2 GE, 1 shot; double: $1,500, 3 GE,
  2 shots; to-hit 8, full damage to vehicles, eligible for folding stocks and
  laser targeting scopes), all seven rocket shell types (standard,
  AP, HESH, incendiary, flare, smoke, and paint, 1/2 GE spare shells, 1-second
  break-open reload per shell), and under-rifle launchers (grenade: $200, 1 GE,
  to-hit 7, 1 grenade; rocket shell: $1,200, 1 GE, to-hit 8, 1 shell) attaching to any
  rifle or rocket-shell gun (+1 GE to host). Normally only one of the pair
  can fire per turn. A rocket-shell gun and its attached rocket-shell
  launcher can both fire in the same turn.

- New gated Compendium car trailer bodies, construction, hitches and towing
  rules (pp. 11, 16–17, 29, 58–59; gated behind `TRAILERS_OFFERED = false`
  until live Foundry v14 verification on `#186`): all thirteen car trailer
  bodies (mini cargo trailer and 6'–30' box and flatbed trailers), van
  conversions (chilled, tanker with minimum armor and leak rates, dumper with
  1/6 weapon cap and no top/turret), flatbed 4-space armored weapon box,
  chassis-modified tongue DP, 10 armor locations and dual turrets on 20'+ box
  trailers, towing hitches (light through extra-heavy, explosive and
  quick-release, and hitch armor), Crash Table 3, two-counter movement and
  jackknife rules, towing braking/reversing helpers, schema fields, record
  locks, two-counter towing/hitch/release/Crash Table 3 gameplay services,
  flatbed armored box play parity, and gated sheet designer integration.

- New aquatic personal gear from the Compendium (p. 47): speargun ($200
  unloaded, 2 GE, to-hit 8, 2 damage, 1 shot, 2-second / 10-phase reload,
  $15 standard spare spear or $20 spear with line at 1/3 GE each) and swim fins
  ($50, 1 GE when carried, 0 GE when worn, 2 seconds to put on, 1 second to
  remove together, enabling 7.5 mph swimming in water over 3 feet deep).

- New personal explosives from the Compendium (pp. 46–47 & 89): limpet mine
  ($60, 1 GE, throwable like an explosive grenade without sticking, or
  emplaced by hand with up to a 15-minute timer for standard 2" burst plus
  1d6+1 direct to the armor or weapon port below), plastique ($3,000/brick,
  1 GE, 2 BP, cuttable into halves or quarters), shaped plastique ($4,500/brick,
  half radius, 1.5× damage, full damage to an attached vehicle or weapon port),
  detonators ($50, 0 GE, up to 24-hour timer or wired), plunger ($100, 1 GE),
  and 20" contact wire coils ($25, 1 GE).

- New personal combat gear from the Compendium (pp. 46–47): laser targeting
  scope ($500, 0 GE, +1 to hit on personal ranged and tripod weapons, aim
  without rolling to build sustained fire, and laser guidance at to-hit 6 for
  MPRL, PMML and rocket tripod weapons), riot shield ($750, 3 GE, 7 DP
  vehicular plastic armor intercepting front hits on 1–4 for on-foot
  pedestrians, −1 to hand-weapon fire), and portable searchlight ($100, 2 GE,
  4 seconds full intensity at to-hit 7, $5 recharge).

- A pair of identical weapons on the same facing can draw two rounds
  at a time from a shared magazine. Fit it on their link, choose the
  supply there and refill it through service. Losing either weapon
  destroys the shared magazine.

- Conceal an installed weapon on a land vehicle. Its port disappears
  from the declaration until a crew member reveals it, and the weapon
  must wait until the following turn to fire. Paid upgrades include the
  cost of enlarging the cover for armor, insulation or an extra magazine.

- Underbody mine blasts now hit a latched wind shell. Reflective and
  fireproof lining reduces eligible damage until the lining wears out.
  A hit stopped by the shell still checks for fire, including napalm.

- A cycle without a sidecar can fit an armored wind shell. It improves
  speed and high-speed handling. Riders can raise, latch or jettison it
  from their sheets. A broken shell leaves debris behind the cycle.

- Medium and heavy cycles can take a sidecar with a one- or two-space turret.
  Each sweeps the outer half of the cycle, with an optional universal mount
  for high targets. A shot aimed at it hits the sidecar's top armor first.

- Cars can mount dropped weapons and gas streamers at any corner. Buses
  can use the back two. Damage through either adjoining plate reaches the
  weapon. Corner streamers can fire on a diagonal automatically, starting
  immediately and repeating in the same phase each turn.

- Racing slicks fitted to one end only (front pair or rear wheels) on a four-
  or six-wheel vehicle now grant +1 handling class (Compendium, p. 54), with
  off-road terrain taking back that +1.

- New gated Compendium racing bodies (p. 75, gated behind
  `DRAG_RACERS_OFFERED = false` until live Foundry v14 verification on `#186`):
  the lift-body drag racer and rail dragster. Includes 20 mph/turn base
  acceleration when power factors exceed twice vehicle weight, rear-only
  racing slicks (+1 HC, p. 54), motorcycle front / car rear tires and 1.5" x
  0.5" front-inch counter turning for the rail dragster, front-arc 2-space
  weapon cap, engine-position turret arc blocking, dragster target-size
  modifiers (+1 side, -1 front/rear), unmodified maneuver difficulty caps,
  and the lift-body drag racer's 5-second hinged body shell (bypassing front
  and side armor while raising/open/lowering and granting +1 to mechanic repair
  rolls).

- New personal equipment from the Compendium (p. 46): hollow-point ammunition
  for light pistols, heavy pistols, SMGs, rifles and assault rifles (twice shot
  cost, +1 damage to pedestrians and tires), and folding stocks ($10) for
  pistols, rifles, shotguns and SMGs (+1 GE and +1 to hit unfolded on pistols;
  -1 GE and -1 to hit folded on long arms; folding or unfolding uses a firing
  action during an encounter).

- A paired remote ignition transmitter lets a character start or switch off
  a vehicle, open its doors, sound the horn or flash the lights within 15 inches.
  Each signal takes one firing action (Compendium p. 89).

- A vehicle can fire weapons from a $50 bumper trigger on contact with another
  vehicle. Each switch takes a firing action to arm or turn off. The guns fire
  before collision damage, and losing the facing's armor destroys the trigger
  (Compendium p. 88).

- A $500 autopilot link lets a computer gunner answer an incoming vehicle shot
  immediately, even on a miss. The gunner keeps its standing order and still
  checks for friendly targets and weapons already fired (Compendium p. 87).

- Road autopilots can follow a plotted route using the usual speed and steering
  controls, even without an able driver. The sheet tracks navigation equipment,
  handling, software damage and manual takeover (Compendium pp. 87–88).
  Using the vehicle's radar jammer suspends radar-only driving. Players choose
  the maneuvers and confirm map coverage and positioning.

- A live anti-theft system now stops a mechanic from removing a spent
  launcher. If removal is already complete, the mechanic can still fit
  the paid replacement.

- Vehicles can connect an anti-theft system to one-shot dischargers.
  Opening a door from outside or boarding can set them off while the
  motor is stopped. The GM can record other intrusions. A mechanic can
  attempt to disarm the system without the key between encounters.

- A laser sensor can now raise or conceal a pop-up turret and raise or
  retract paired wheelguards. Choose each position before the encounter.
  The mechanisms move in five phases without using a crew action.

- Each successful laser sweep in a guided rocket salvo can now trigger
  a sensor, even if the rocket misses. Smoke that cuts one guiding line
  leaves rockets on other clear lines in flight.

- Laser sensors can fire fixed cloud streamers, smoke and tear gas rockets
  or illumination shells. A mixed launcher fires the next round in its feed.

- Laser sensors can cover external equipment, including wheelguards and
  weapon pods. Only the first part hit can signal a response. Losing the
  part or its protective armor destroys the sensor.
- Laser response sensors on armor can fire fixed weapons or drop a screen
  after a beam hit. Smoke across the guiding beam can spoil a rocket attack.

- Drivers can choose to push past forward top speed with the Compendium
  enabled. Holding that speed risks damage to an electric plant or a
  combustion engine fault. Slowing down avoids that turn's roll.

- Radar detectors report range and bearing for missile and automatic targeting
  locks. The jammer now uses one power unit per minute of active play and
  switches off when its supply runs out. The vehicle sheet shows elapsed use.

- A timed firing switch starts automatic fire at a chosen turn and phase or
  after a delay. Choose a shot count or let the weapon run until empty.
  Skipped shots leave the count unchanged.

- Lower a convertible top over five phases to fire hand weapons across more arcs.
  Opponents can aim at a numbered crew member while the car keeps its roof armor.

- A sunroof can replace the turret above the crew. Open it in one phase to
  let a gunner or passenger stand and fire in any direction. Opponents can
  aim at that person, and hits from above can reach the interior.

- Vans and oversized vehicles can fit a cargo door on either side. Opening
  or closing one spends a firing action and finishes at the end of the next
  turn. While open, that side's armor offers no protection.

- Bulk ammunition boxes (Compendium, p. 88) can now also hold up to 12
  grenade-equivalents of extra hand-weapon magazines. Buy magazines into a box
  from Campaign service between encounters; anyone aboard can take a magazine
  out from their character sheet (immediately between encounters, or as a
  five-phase firing action during one).

- Cars, cycles and trikes can use stealth equipment. It halves acceleration
  and top speed. The sheet gives the drive's hearing range, and control
  reports show how far tire noise carries.

- A fake weapon adds a port to the vehicle's public declaration. Choose the
  class it imitates on its item sheet. Other players can spot the fake when
  one of their counters comes within an inch.

- With the Compendium enabled, a variable rocket pod can fire one to six
  rockets at one target or ground square. Choose the number before firing.
  Each rocket after the first takes another −1 to hit.

- After a landing under the optional Catalog from Hell rule the game now does
  three things the GM had to do by hand. A jump onto higher ground raises the
  counter's elevation. A vehicle that lands askew and keeps control stops
  skidding and travels the way its counter points. A vehicle that comes down
  with an edge under it has its wheel positions counted, and goes straight
  over when more than half are past the edge.

- Under the optional Catalog from Hell jump and fall rule, a hazard met while
  the vehicle is in the air (a hit, a collision) no longer has its own control
  roll. Its difficulty is kept, shown on the sheet, and added to the landing's
  single hazard, as the book has it. Classic jumps and falls are unchanged.

- New from the Compendium (p. 76): the magnetic needle gun, a three-dice
  area-effect gun that spends half a power unit as well as a round on every
  shot. It cannot fire without a working power supply and power to draw.

- New from the Compendium (p. 88): the bulk ammunition box. It carries up to
  two full loads of rounds for one weapon in a fireproof 5-point box. Between
  encounters, buy rounds into it from Campaign service, and have a mechanic
  reload a weapon from it as a Trivial job at no charge. A destroyed box's
  rounds are lost, and volatile ones then count in a vehicle fire.

- The optional Catalog from Hell rule now covers falls and drops over an edge
  as well as jumps, and its setting is named "Jumps and falls from Catalog
  from Hell (1992) (optional rule)". When on, a vehicle goes over an edge once
  more than half its wheel positions are off it, with a D6 hazard for each one
  that goes off before that, and at 2.5 mph it has an even chance of stopping
  on the edge. It then drops a little faster each phase, and lands like a
  jump: damage and hazard from how fast it is coming down. A fall or a corner
  over an edge recorded before the setting changed finishes under the rules
  it began with. Worlds with the setting off play as before.

- New personal equipment from the Compendium (p. 47): tinted goggles, $20.
  Against a searchlight they protect their wearer as tinted windows protect
  a car: the first turn of light has its full effect, and from the next turn
  the wearer ignores it. While they are dark the wearer fires at 1 worse at
  night. They cannot be worn with other goggles.

- The mine thrower is no longer sold loaded with improved mines, plain or
  napalm: its page (Compendium 1990 p. 77) does not allow them. A thrower
  already carrying them keeps working as before.

- New equipment from the Compendium (p. 91): the solar panel. A crew member
  puts the panels out or takes them in during a fight, one turn each way;
  while out, a panel can be aimed at (-2) and is outside the top armor.
  Between fights, hours of daylight add charge for free under Campaign
  service: 20 power units a panel an hour, half under a partly cloudy sky.

- New optional rule for the GM: jumps from Uncle Albert's Catalog from Hell
  (pp. 150-154). It is off by default and is listed in the settings once the
  world allows that book. When on, a ramp takes some speed and gives a climb,
  the vehicle rises and falls phase by phase, and the landing's damage and
  hazard come from how fast it is falling and how it is pitched. Classic's
  jump stays the default, and a jump already in the air finishes under the
  rules it took off with.

- The personal equipment and tripod weapon lists have a search box, like the
  vehicle equipment list.

- At the end of a fight the game works out what everyone earned: skill points,
  general points, prestige and confirmed kills, with the bonus for a new ace
  (Classic pp. 38-39, 41-43). A window shows the GM the list and why each award
  is there. The GM can correct what happened, leave an award out or add one, and
  records it all with one button. The TV crew roll for a road fight is made when
  the encounter ends. A fight can also be recorded later, from "Fight awards" on
  a sheet, or dropped. Earlier confirmed kills can be entered in the campaign
  record. Totals already on a character stay as they are.

- Optional rule, off by default: people on foot can look for cover in open
  ground (AADA Atlas 4 p. 54). One die gives up to -4 to fire at them until they
  leave that square, and looking carefully slows them for the turn.

- Unfinished reloads, grenade timers, medical kit changes, backpack access and
  grenades taken from cargo are now kept in the GM's records, so editing a
  character can't finish, change or cancel one. Their times are unchanged, and
  an encounter already under way carries on.

- Equipment has clearer names, such as "Machine gun", "Mine dropper" and "Roll
  cage", and every buy list shows the book and page after the name. A search
  also finds an entry by the rulebook's own term or short form. Five skills
  have clearer names too. Items already on a sheet keep their saved names, and
  no number or rule changed. Entries below use the earlier names.

- A skill check or contest on Driving or Cyclist now adds the handling class of
  the vehicle being driven, less 2 (Classic p. 39). The report names the vehicle.
  The check modifier still works, and the GM can leave the vehicle out.

- A vehicle now meets a D2 hazard by itself when its driver is wounded or killed
  (Classic pp. 15 and 30). The GM used to enter it. What body armor stops is no
  hazard.

- Projected spikes that miss their square now land astray by the grenade tables
  (Classic p. 27), as Sacha ruled on 2026-12-25. A miss used to leave nothing.

- Lines of fire follow Classic p. 25, as Sacha ruled on 2026-12-25. A weapon
  now fires from the middle of the side it is mounted on, and a turret from the
  middle of the counter. A target can be fired on when any part of its counter
  is in the arc and in view, where its middle had to be. Ranges for weapons not
  in a turret are up to half an inch shorter on a car.

- Three shooting rules from Classic pp. 27-28, as Sacha ruled on 2026-12-25. A
  hazard met in a phase (debris, a curb, a collision, a hard landing) now takes
  its difficulty off every shot fired from that vehicle in the same phase, as a
  maneuver already did. A person the GM marks as peeking from solid cover is
  shot at at -6 in all, where it was -5. A cycle's rider can be picked as a
  target from the cycle's side, at -3 besides the cycle's size.

- A sheet with an unsaved change now closes when its record is deleted. It
  used to stay on screen, and its Close button did nothing until the page
  was reloaded.

- Power plants and tires show plain names on the vehicle sheet, in reports and
  on new parts: "Large" instead of "car3", with its price and power factors in
  the designer, and "Heavy-duty" instead of "reinforced". The vehicle
  equipment, personal equipment and tripod weapon lists are sorted by kind and
  price. Saved designs, items and every number are unchanged.

- A sheet no longer creeps down the page when its record changes. With a
  section opened above the reader's place, every update from another player
  or the GM moved the page down by that section's height.
- A climber's height now counts, as Sacha ruled on 2026-12-25. A vehicle or a
  runner hits a climber only if the climber's feet are below its top, and passes
  under otherwise. The height also counts for range, blasts, fire, smoke and gas.
- The grenade launcher can go on a tripod. It is sold empty with its tripod
  for $1,100, is loaded in firing order like the other launchers, and has its
  own extra magazines. It fires from its character's sheet with the grenade
  target fields. A tripod weapon fired from a vehicle now counts as a gunner's
  shot for what a fight earns.

- A tripod weapon, its battery or magazine, or a backpack laid down on the
  ground can no longer be used by someone up a climb, and one laid down at the
  top stays out of reach from below. A climber can't pick up a live grenade
  from the ground either.
- A vehicle that is rolling or lies on its side meets a climber by the height
  of the side that is up, as it already did in a fall or a vault.
- People now take falling damage by height. Someone on foot who steps over a
  scene edge falls and lands prone, someone up a climb can jump down, and the
  GM can apply a fall from any height on the character sheet.
- Someone knocked out part of the way up a climb falls from there, hurt as by a
  failed climb. In a saved world, one already unconscious up there falls after
  the next command.
- At the top of a climb nobody can step along the outside of what they climbed
  or onto a heavy arena wall any more. Part of the way up, pace can't be changed.
- A vehicle is no longer harmed by a field it has just laid behind or beside
  itself, as Sacha ruled on 2026-12-25. A parked car that dropped a flame
  cloud or burning oil used to be burned by it. Backing into the field, or
  coming back to it after driving clear, harms it as it does anyone else.
  A drop from the front, top or underbody still lands under the vehicle and
  affects it. Fields already on a scene are unchanged.
- Fix the pale marker of an illumination shell or a flare staying on the
  scene after its encounter ended. The light itself already ended with the
  encounter; the marker now goes with it.
- Beacon mines (Compendium, 1990, p. 80), as Sacha ruled on 2026-12-25: a
  guided rocket drawn off to the mines now bursts there, on people on foot
  within its burst. The mine layer with remote control can be bought holding
  beacon mines; it lays them switched off, and its vehicle switches them on
  by radio as a firing action. Beacon fields already laid stay working.

- Fix retrying a phase-end hit after one of its saves was cancelled or failed.
  In Foundry the retry always stopped with "the target changed since this
  hit's plan was saved", so the GM had to apply the rest by hand and discard
  the hit. It now carries on from where it stopped.
- Tear gas going off inside a vehicle now affects everyone aboard without a
  gas mask, as Sacha ruled on 2026-12-25: each rolls that phase and once a
  turn for the minute it lasts, or until they get out. It used to be left to
  the GM.

- Ten-wheel trucks are worked out by the designer's sums: a cab with a load bed,
  twelve armor places, the bed as the cargo area, weapons and a turret on the
  cab and on the bed, and their firing arcs (Compendium 1990 pp. 60-62). Trucks
  are not offered yet; their rules in play come next.

- Ten-wheel trucks under fire and in a crash (#28, still unoffered): a hit
  crosses the cab or the bed alone and reaches only what that section holds; a
  ram or a scrape lands on the cab or the bed by where the cab ends; weapons
  fire from their own section; a truck that loses control braking goes to the
  second crash table.
- A truck's open bed loaded past its safe figure may shed its load at a D3
  maneuver or hazard (#28, trucks still unoffered): the die, what stays and
  what falls are resolved with the control check. Doors in the back of a cab
  are in the designer's sums.
- Truck combustion engines and the truck turbocharger are built for buses:
  four engines rated by the weight they move, with fuel, tanks, faults and
  mileage as for a car engine. Buses are still not offered in the designer.
- The landing report of an impact grenade names the vehicle or arena wall it
  struck in flight, where it used to print an internal id. A hidden vehicle is
  reported only as "a vehicle".

- A mechanic can change the arming time of a mine layer's proximity fuses
  between fights (Compendium, 1990, p. 81), as Sacha ruled on 2026-12-25: an
  Easy job in the vehicle's service panel, from the usual 2 phases to any
  whole number from 1 to 99. Layers already saved keep the usual 2 phases.

- In a race the GM can correct a vehicle's lap count by hand: not yet over the
  line, a number of laps completed, or finished.

- A bus can carry a second turret toward the back of its top, with its own
  weapons, damage and aimed shots. Turrets already saved are front turrets and
  work as before. One turret is set higher, the front unless the design says
  the back, and the lower one cannot fire into the bus's end arc beyond it.
  Buses are still not offered in the designer.

- The practice window keeps keyboard focus on its status line while a request
  is being sent. Focus used to drop to the page, where Tab could not bring it
  back while a scene was on view.

- Vehicles now have a height that depends on their body, from the Catalog from
  Hell (p. 154): 3.75 ft for cycles, trikes, subcompacts and compacts; 5.6 ft
  for mid-size cars, sedans, luxury cars and station wagons; 7.5 ft for
  pickups, campers and vans. Every vehicle used to count as 3 ft. A falling or
  vaulting vehicle hits or clears others by these heights. A weapon fires from
  half its vehicle's height, or from the roof in a turret, and a shot is aimed
  at the same heights on its target; this matters for smoke between levels.
- A jump that a hit in the air has shortened now keeps its arc over the shorter
  distance, so what it then crosses is hit or cleared by height like the rest.
  Before, each crossing was left to the GM.
- When a fall's impact is resolved, the vehicle's counter is lowered by the
  fall's height to the ground it fell to, as Sacha ruled on 2026-12-25. What
  is under it is read at that elevation, and a wall standing there can be
  picked in the collision controls. It is not lowered below the lowest floor
  of the scene, so scenes with no elevations saved behave as before; its
  scene level is not changed, and the report says when to move it. The GM no
  longer has to set the counter's elevation by hand after a fall.
- A vaulting or rolling vehicle's height now depends on which side is up: its
  body's height on its wheels or roof, its counter's width on its side, and
  its counter's length when it stands on end.
- A turret weapon can fire over a vehicle that is shorter than both the firing
  vehicle and the target, at -2 (Catalog from Hell, p. 154). Any other shot is
  still blocked by a vehicle in the line.
- A crash caused by hard braking now takes effect in the braking phase (Classic
  p. 8), as Sacha ruled on 2026-12-25. The vehicle no longer drives straight
  first. Other crashes still start in the next phase the vehicle moves (p. 17).
  A braking crash already waiting when you update finishes as it would have.
- Vehicles at the same speed now move in order of their drivers' reflex rolls
  (Classic p. 8), as Sacha ruled on 2026-12-25. The better driver moves first or
  presses "Let others go first". Tied drivers roll again as the fight starts,
  until one wins.
- A driver who ends a spinout sideways can break off the forced sideways stop by
  turning into the skid (Classic p. 18), as Sacha ruled on 2026-12-25: a
  maneuver of D1 for each 15 degrees corrected. The vehicle keeps its speed.
- Crash movement now waits for faster vehicles to move first, like any other
  movement.
- People on foot can climb up and down in an encounter (house rule). The GM sets
  the height beside the climb grade. One check a turn moves the climber 3.75 ft
  and is their whole move and firing action; a miss by 5 or more, or a natural
  2, is a fall.
- The vehicle designer now asks whether the driver sits on the left or the
  right (Classic p. 51). It is fixed at the first build and has no effect in
  play. Vehicles already built are left-seated. Cycles have no seat side.
- A Climbing check now takes its grade from the map. The GM sets a climb grade
  in a Region's terrain form, on a fixed obstacle or as "Something to climb".
  Where the map has no grade, only the GM can roll, choosing one for that check.
- Someone carrying an obstacle who falls unconscious or dies now drops it at
  once in their own square. Before, they kept it until the GM set it down.
- Running or sprinting into someone's square is now a collision (Classic
  p. 45): one roll for the combined speed, a fifth of it to each person, and
  the runner stops for the turn. Other steps into an occupied square are still
  refused.
- Fix the service record of a paid mixed load, which listed a load that had
  worked as failed, with no weapon and no minutes. Loads already recorded that
  way (magazines and grenade launchers) are now listed correctly too; saved
  records are not changed.
- Someone on foot beside a stopped cycle that nobody is on can walk it forward
  or push it back, one square a turn (2.5 mph). It takes their whole move and
  their firing action. A rider can still push their own cycle back as before.

- A paid grenade load for a vehicle launcher is now listed in the service
  record with its weapon and as succeeded. It was shown as "failed", with no
  weapon name.

- A cycle that stops with nobody able to hold it up now falls over. Someone
  beside it can pick it up and restart it in 30 seconds (Classic p. 45),
  unless it rolled or is too damaged to ride.
- A falling vehicle now hits what it meets on the way down (Sacha's ruling of
  2026-12-25): people on foot, and vehicles, walls and obstacles the GM then
  resolves. Its height comes from the fall table, so what it clears is not
  hit, and the ground does nothing to it until it lands. A vaulting vehicle
  does the same along a 45 degree arc, and a jumping one along the arc of its
  ramp's angle. After a hit in the air a fall lands when it would have, and a jump
  covers less ground in proportion to its new speed. A vehicle that lands
  across the edge it fell from stays there, and that edge is ignored until it
  has driven clear. Saved worlds need no migration.
- Pulse infrared lasers (Compendium, 1990, p. 78): the five lasers with an
  infrared version, the twin laser among them, can be bought with both
  options, at two and a half times the laser's basic price.
- The twin laser (Compendium, 1990, p. 78): two dice and six, dropping to one
  die and two on its last point of durability. It is also sold as an infrared
  and as a pulse laser. It needs the Compendium allowed in the world. With one
  tube left a shot draws 2 power units instead of 3, in every version, as
  Sacha ruled on 2026-12-25.
- Spike plates (Compendium, 1990, p. 80): a one-use plate dropped straight
  down from the underbody. Every tire of another vehicle that touches it
  takes two dice, or one die for solid and plastic-core tires, and the plate
  stays where it lies. A dummy plate that harms nothing is sold too. Both
  need the Compendium allowed in the world.
- Armored coolers and small safes (Compendium, 1990, pp. 85-86): four cargo
  boxes with their own damage points, which a vehicle fire does not burn. An
  incendiary round or warhead loses against them the points it loses
  against fireproof armor, as Sacha ruled on 2026-12-25.
- Remove the unfinished campaign command modules behind the retired "Campaign
  record review" entry. Nothing in play used them. Records a world already
  holds are left untouched and need no migration; see
  docs/campaign-commands-retired.md.
- A falling vehicle can no longer change speed or maneuver, and its weapons
  fire at -2 (Classic p. 16), as already in a jump flight. It moves straight on
  at its speed until it lands, and goes over no edge again on the way down.
- Buses are closer to being offered (Compendium, 1990, pp. 60-64): the designer
  has a bus's own chassis, plant, tire and wheel choices, a bus takes up to
  three wheelguards a side, and each accessory is allowed or refused for a bus
  with its reason. No bus can be chosen yet: collisions with a long vehicle are
  not finished. Vehicles in saved worlds are unchanged.
- A counter longer than one inch now turns by its front inch (Compendium, 1990,
  p. 18), and a person on foot or a tripod weapon can aim at the back half of
  a long vehicle's side. No vehicle that can be built today is that long, so
  play is unchanged until buses are offered.
- Races can count laps (where the GM allows Dueltrack): the GM draws a Region
  across the track, picks it as the start/finish line with a lap total and a
  racing direction, and each phase report says who starts, completes or
  finishes a lap. Every sheet shows the order. Nothing changes without a race.
- The "Campaign record review" entry in the system settings is gone. It was a
  read-only view of an unfinished campaign design that is no longer planned.
  Campaign play is unchanged, and records a world already holds are left as
  they are.
- Mixed loads (Compendium, 1990, pp. 80-81 and 84): a vehicle weapon's magazine
  can hold rounds of several kinds, fired from the top down. A round selector
  ($500, 10 lb) lets the firer pick any round in its magazine. New vehicles set
  the load in the design; built vehicles buy rounds from service funds. Saved
  weapons are unchanged and need no conversion.
- Fix evening out, which Foundry worlds always refused as unavailable. If the
  GM's page reloads after the maneuver, it is refused for that phase.
- Fix three faults found in a live world: a player's sheet of a built vehicle
  stopped partway through drawing, Import Data and a player's copy of a
  vehicle failed on its funds ledger, and the lock on a built vehicle did not
  apply to a player's import.
- A brushcutter can no longer be fitted with a ramplate (Classic p. 57). A
  vehicle already built with both keeps them.
- A vehicle's size modifier now follows the facing you pick as the target,
  not the arc you fire from (Classic p. 27). Shots at a turret, searchlight,
  cargo rack or satellite station still go by where you fire from.
- New world setting, off by default: concussion from rams (Classic
  pp. 21-22, optional rule). Everyone in a vehicle that collides rolls two
  dice against its speed change, and a low roll stuns them.
- Catalog from Hell weapons can be bought with incendiary rounds (both
  kinetic guns) and squash-head shells (the seven-die recoilless launcher),
  for worlds that allow that catalogue. The Compendium's version of each
  rule applies, as Sacha ruled on 2026-12-25. The nine-die rocket can be
  bought with an incendiary warhead (Catalog from Hell, 1992, p. 32), with
  the page's fire modifier 6 and burn duration 4.
- Explosive rounds now take a point of metal armor on each damage die of 5
  or 6, as Sacha ruled on 2026-12-25; before, only a 6 did. Guns already
  bought follow the rule from their next shot, and nothing saved is changed.
  The two Catalog from Hell kinetic guns can now be bought with explosive
  rounds (p. 28), for worlds that allow that catalogue.
- Explosive rounds for the two machine guns (Compendium, 1990, p. 80), for
  worlds that allow it: twice the price and weight of a shot, the same
  damage, and a burst of half a die, rounded up, on people within half
  an inch of the point struck.
- A vehicle that moves, skids, rolls or slides over a person on foot now hits
  them (Classic p. 45): ram damage to both and a D3 hazard for the vehicle.
  Blades and a front brushcutter each add 2 damage, and bumper spikes add a
  doubled die (pp. 53 and 57). The movement preview names anyone on the path,
  and the GM's vehicle collision control also takes a person as its target.
- Fixed-object collisions no longer ask for the obstacle's damage modifier.
  An obstacle has DM 1 unless the GM sets another on its Region's terrain
  form; Regions already tagged count as DM 1. A working front ramplate now
  works in a front head-on with an object: the object takes double damage
  and the car takes half. Against a crash barrier the car's damage is halved
  again, and an arena wall's breach is judged on the doubled damage.
- A vault caused by a tight bend or hard swerve (D4 or more) now flips the
  vehicle end over end, so its front tires take the takeoff damage (Classic
  p. 18).
- Pulse lasers (Compendium, 1990, p. 78): each of the six damaging lasers can
  be bought as a pulse laser at half as much again, with one more point of
  damage a die, no area effect, and no ability to guide rockets.
- Fixed: a vehicle standing on burning oil or in a burning flame cloud was burned
  every phase instead of once a turn. The field's record of who it had burned was
  lost when saved. Fields saved by earlier versions keep working (#27).
- A burning flame cloud now burns people on foot in it (Compendium, 1990,
  p. 79; Sacha's ruling of 2026-12-25): 1d6-1 on walking in or when the
  cloud lights, and again once a turn while they stay.
- The mine thrower can be bought loaded with napalm mines (Compendium,
  1990, pp. 34 and 81): $60 and 5 lb a mine, or $150 and 10 lb for the
  reinforced kind. A thrown counter acts as any napalm mine counter does.
- One modification of an installed combustion engine can now be fitted or
  taken off as a paid job (Compendium, 1990, pp. 52-53), without buying a
  whole new engine. The sheet lists each change with its price and job.
- An electric vehicle can now be changed to a combustion engine through the
  paid services: buy and fit a fuel tank, salvage the power unit, then buy the
  engine. The sheet offers the tank to an electric vehicle and lists the
  engines once the tank is fitted. Saved vehicles are unchanged.
- Groundwork for long vehicles (Compendium, 1990, pp. 59, 63-64): the
  vehicle record can hold ten armor places, with a front and a back half
  for each side, the top and the underbody. No long vehicle can be built
  yet, and existing vehicles are unchanged.
- Plant-shorting rocket (Compendium, 1990, p. 77), for worlds that allow
  it: a single rocket, to hit 9, 1d6-1 damage, $500, 40 lb, 1 space. If
  it does any damage to an electric power plant, the plant loses all its
  power. A combustion engine is not affected.
- Paint-proof windshield (Compendium, 1990, p. 90), for worlds that allow
  it: $1,000, no weight or space. A paint cloud does nothing to a vehicle
  that has one. A gas mask, a combined mask or the six-point armor's
  helmet can be bought with the same treatment for $100 more.
- Cycles can no longer be fitted with a spoiler or an airdam. A cycle already
  built with one keeps it, and it still works.
- In a linked shot, the neural interface's +3 now applies only to the weapon
  it is assigned to. The other linked weapons still share the best targeting
  computer among them.
- A vehicle's size now counts in every roll to hit it (Classic p. 27). A
  car is -1 from the front or rear, and a compact or subcompact is -1 more
  from any side. Size also counts for a shot at a tire, turret or other
  part, cycles and trikes included. If you typed this in as a modifier
  before, leave it out now.
- Illumination launcher (Compendium, 1990, p. 77), for worlds that allow
  it: $500, 100 lb, 1 space, 2 damage points, 5 shells, mounted on top.
  A shell needs no target. It removes the night penalty over the whole
  scene for the rest of the encounter.
- The "This phase" panel shows players token names, as far as they may see
  them, instead of Actor names, and leaves out the GM's reconcile notes.
  This only hides them from view; Foundry still sends the records.
- Mine thrower (Compendium, 1990, p. 77), for worlds that allow it: $2,250,
  275 lb, 3 spaces, 3 damage points, 5 shots, with ordinary or reinforced
  mines. Aimed at a ground square up to 2 inches away, a hit lays a mine
  counter there. Throwing mines at a vehicle is not built yet.
- Hand flare launcher (2038 Catalog Update, 1988, p. 33), for worlds that
  allow it: $300, five flares at $10. A person fires it for light, which
  lights 20 inches around a point within 15, or at a target as a weak
  shot with a fire modifier.
- Every flamethrower shot now leaves its smoke cloud: 1 by 1/2 inch, from
  the firer's edge toward the target, for a minute. This goes for vehicle
  weapons, automatic fire, area sweeps and tripods.
- Once a vehicle weapon has fired, its sheet names it to every player for the
  rest of the encounter. Until then, other players see only each firing
  port's class and location, as before.
- Satellite station (Compendium, 1990, p. 90), for worlds that allow it:
  $700, 150 lb, 2 spaces, 1 damage point. A crew member sets it up in two
  turns. Set up, it is a target of its own at -2, outside the top armor.
  No roof may hold both this station and a turret, top pod, rocket
  platform or car-top carrier.
- Three hand-to-hand weapons from Dueltrack (1986, p. 16), for worlds that
  allow it: a bat, a heavy chain and a cycle chain. They strike people and
  tires.
- Component armor for a linked set (Compendium, 1990, p. 85): identical
  weapons joined by one link on one mount can be armored together. Each
  gets the same points, the set is priced by its total space, and its
  armor takes one space.
- Car-top carrier (Compendium, 1990, p. 88), for worlds that allow it: a
  cargo box on a car's roof in three sizes, with its own armor on five
  sides. It takes a tenth off the top speed, is a target of its own, and
  its armor on the side struck shields the cargo packed in it.
- Flak jacket (2038 Catalog Update, 1988, p. 31), for worlds that allow
  that book: $150, 3 GE, 3 damage points that stop a weapon hit on a 1 to 4
  on one die. It is worn over ordinary body armor, not improved body armor,
  and can be worn with an armored vest; each layer rolls its own die.
- Cargo rack for a pickup (Catalog from Hell, 1992, p. 79), for worlds that
  allow it: $150, 25 lb, 3 damage points, 8 more cargo spaces outside the
  body. It is a target of its own at -4. The hit that destroys it drops the
  cargo hung on it behind the vehicle.
- Snow tires (Catalog from Hell, 1992, p. 85), for worlds that allow them:
  a tire option at $100 more a tire, $50 on an off-road tire, not for
  racing slicks. Snow and ice add D2 less to a maneuver or hazard, and a
  patch from an ice dropper is a D1 hazard.
- Tire chains (Catalog from Hell, 1992, p. 89), for worlds that allow them:
  $25 and 5 lb a tire. Snow and ice add D3 less to a maneuver or hazard. The
  vehicle is 10 mph slower at the top and one handling class lower, and its
  radial tires or racing slicks give no handling bonus.
- Decoy wheel shrouds and decoy hubs (Compendium, second edition, 1990,
  p. 86), for worlds that allow them: $2 and 1 lb each. The first shot or
  flame that meets one destroys it and loses no damage. A decoy need not be
  of the vehicle's armor type and does not change handling.
- A cargo box of 12 grenades: 50 lb and one space until it is empty, at the
  price of its grenades. Anyone aboard can take one out; in an encounter it takes
  their turn. When the box is hit or the vehicle burns, the report asks the GM to
  decide what happens to it.
- Hand-held grenade launchers can use extended clips: ten grenades in the order
  you choose, $80 plus the grenades, 2 GE. A fitted one makes the launcher 1 GE
  heavier.
- Proximity fuses for the two mine layers (Compendium, second edition,
  1990, p. 81), for worlds that allow them: $100 more a mine. Fused mines
  arm two phases after they are laid. Armed, they go off when a vehicle's
  counter or a person on foot touches theirs, and on 1 to 4 on one die when
  a vehicle passes within a quarter inch.
- Beacon mines for the mine layer (Compendium, second edition, 1990,
  p. 80), for worlds that allow them. They harm nothing. A radar-guided
  missile or laser-guided rocket that passes within 3 inches is drawn onto
  them on a 1d6 roll of 1 or 2. Hits adding up to 5 points disperse the field.
- Glow paint bags for the paint bag launcher (Compendium, second edition,
  1990, p. 80), for worlds that allow them.
- Light-reactive tinted windows (Compendium, second edition, 1990, p. 92),
  for worlds that allow them. A searchlight blinds the occupants only in the
  first turn its light reaches the vehicle. After that the windows are dark
  until five turns after the last light, and the occupants' own fire at night
  is 1 worse while they are.
- Close-defense discharger (Compendium, second edition, 1990, p. 85), for
  worlds that allow it, as Sacha ruled on 2026-12-25. Its charge bursts at
  its facing at the end of the phase it is fired in: one die to everyone on
  foot and to the armor of every vehicle within 1 inch, its own included.
  Tires within 1 inch, and the parts behind armor the burst gets through,
  take half, rounded up. Its own tires are spared unless it was fired from
  the underbody.
- Dart-burst discharger (Compendium, second edition, 1990, p. 85), for
  worlds that allow it. Its charge bursts at its facing at the end of the
  phase it is fired in: one die to each person on foot and each exposed
  cycle rider within 2 inches, and nothing to tires or vehicle parts.
- Napalm mines for the two mine layers (Compendium, second edition, 1990,
  p. 81), for worlds that allow them. They leave a fire modifier of 4 for
  three turns on the vehicle over them, unless it has fireproof armor and
  fireproof tires. They go off when they end a phase under burning oil or a
  burning flame cloud, and their blast melts ice within an inch.
- Oil and paint bag launchers (Compendium, second edition, 1990, p. 77),
  with igniting-oil and ice bags for the oil launcher (pp. 80-81), for
  worlds that allow them. Aimed at a ground square, a hit lays a 1 by 1 inch
  field there. Aimed at a vehicle at 2 less to hit, a hit coats it as paint
  does and leaves a field under it. A paint bag on the front doubles the
  paint penalty for ten turns.
- A vehicle already coated for longer keeps that coat when it drives through
  paint.
- Bursting smoke bomb (Compendium, second edition, 1990, p. 79), for worlds
  that allow it: one shot, $1,000. It lays a heavy-duty smoke cloud. On a
  roll of 6 or more the cloud bursts two phases later: two dice to every
  armor facing and tire of a vehicle in or touching it and to people in it,
  one die to people within 2 inches. Otherwise it is plain smoke.

- Armored hubs on cycles (Compendium, second edition, 1990, p. 85): each
  wheel takes two, one on each side. The hub on the side shot at meets the
  hit first.

- Dart-stream gun (Compendium, second edition, 1990, p. 76), for worlds that
  allow it: to hit 6, 1d6+1, $700. It harms people on foot and tires only.
  Armor and every other part are untouched. Fired at a cycle, it harms the
  rider or a wheel when the location roll gives one.

- High-output cells for a cycle's or a trike's electric plant (2036 Catalog
  Update, 1986, p. 22), for worlds that allow them: twice the plant's price,
  25 lb and 1 DP more, 50 mph on the top speed, and a recharge that takes
  twice as long. Chosen at the first build.

- Surge protector (Compendium, second edition, 1990, p. 92), for worlds that
  allow it: $250. When the power plant is destroyed, the parts otherwise lost
  with it are saved; they have no power until a plant works again. A hit on
  the power plant no longer rolls to scramble computer gunner software.

- The tripod battery (Uncle Albert's 2035 Catalog, 1985, p. 33) can be worn on
  the back. A hit on its wearer strikes it first on a 1 or 2; a struck battery
  catches fire on a 1 at the end of that turn, and then does its wearer 1
  damage at the end of each turn it is worn. The GM puts the fire out.

- Heavy-duty shock absorbers (Compendium, second edition, 1990, p. 86), for
  worlds that allow them: one set at $400 and 5 lb a tire. Every hazard is
  one difficulty easier, and a hazard brought to D0 has no control roll.
  Maneuvers are not eased.

- Chaff dispensers (Compendium, second edition, 1990, pp. 79-80), for worlds
  that allow them, in two sizes. The cloud lasts one second. A radar-guided
  missile, or a weapon fired by a radar sensor's automatic targeting, loses 1
  to hit for each half inch of chaff on its line. Driving through it is a D1
  hazard.

- Computer gunner software (Compendium, second edition, 1990, p. 88), for
  worlds that allow it: +1 to hit for one computer gunner. At the end of a
  turn in which the power plant was hit, a roll of 1 on one die scrambles it
  to -2 until the GM restores it.

- Automatic targeting (Compendium, second edition, 1990, p. 87), for worlds
  that allow it: a unit with laser or radar sensors. A connected weapon fires
  by itself, at the end of the phase, on a vehicle or pedestrian that comes
  inside its critical range and arc. The friend-or-foe identifier (p. 89)
  holds that fire, and a computer gunner's, on a vehicle with the same
  password.

- Guided missiles (Compendium, second edition, 1990, p. 77), for worlds that
  allow them: the radar-guided and the wire-guided missile. A missile is not
  rolled for when fired. It flies 4 inches at the end of each phase and is
  rolled for when it reaches its target; one that loses its target, its fuel
  or (wire-guided) its firer comes down and bursts. Its vehicle's sheet shows
  where each one is.
- The radar jammer and the radar detector (p. 90). The jammer is switched as a
  firing action and blocks a radar-guided missile on a roll of 1 to 4; the
  detector reports a missile's radar.

- The computer gunner (Compendium, second edition, 1990, p. 88), for worlds
  that allow it: $6,000, joined to one weapon or linked set for $50. In an
  encounter someone in the vehicle gives it a target by word of mouth, with
  no firing action, and it fires at skill 0 in that turn and as each later
  turn starts.

- The infrared sight, radar and long-range radar (Compendium, second
  edition, 1990, pp. 89 and 90), for worlds that allow it. With the sight a
  vehicle's weapons take no night modifier; radar takes one off a penalty
  for night, rain or fog. A sensor left on for a trip draws power by the
  hour. Infrared goggles (p. 46) do for a person what the sight does for a
  vehicle.

- Weapon pods in collisions, rolls and as a target (Compendium, second
  edition, 1990, p. 83). A collision on a pod's side strikes the pod first.
  A roll tears off the pod on the side that lands, with its weapons. A side
  pod can be aimed at from its own side at -2; a miss by one or two strikes
  that side. One pod can sit on top in place of a turret and is aimed at as
  a turret is. An ejection system is $250 a pod: a crew member drops the
  side pods together, or the top pod, as a firing action, and the GM places
  the obstacle each leaves.

- The gunner's turret (Compendium, second edition, 1990, p. 82), for worlds
  that allow it: a three-space turret on a van that carries its gunner and
  one space of weapons, plain or concealed. The gunner inside aims its
  weapons at +1, fires nothing else, and is struck before them when fire
  breaks through the top armor.

- Extra power cells and the surge capacitor (Compendium, second edition,
  1990, pp. 51 and 52), for worlds that allow it. The cells are a design
  option for an electric plant: dearer and heavier, with half as many power
  units again. A capacitor is $500 and one space; triggered from the vehicle
  sheet as a firing action, it gives 5 mph more acceleration and 20 mph more
  top speed for three turns and damages the plant. It is recharged for $10.

- Overdrive and the heavy-duty transmission (Compendium, second edition,
  1990, pp. 89 and 90), for worlds that allow it. Overdrive is $100 a wheel
  and is switched from the vehicle sheet as a firing action: 20 mph more top
  speed for 5 mph less acceleration. The transmission lets a car's plant move
  twice the load at 2.5 mph a turn below 25 mph and 5 mph a turn above.
- Heavy-duty brakes (Compendium, second edition, 1990, p. 89), for worlds
  that allow it: one set for the vehicle at $100 a wheel. A 15 mph stop is
  safe, every harder step of the braking table comes 5 mph later, and the
  hardest stop in one turn is 50 mph.
- Plastic-core tires (Compendium, second edition, 1990, p. 54), for worlds
  that allow it: a fifth tire type at $1,000, 150 lb and 25 DP. Spikes do it
  half damage and a jump landing none. Once one has taken 4 points of damage
  the vehicle's handling class is 1 lower until that tire is replaced.
- Lightweight frame (Compendium, second edition, 1990, p. 50), for worlds
  that allow it: a choice on a new vehicle's design. The body costs four
  times as much and weighs half, and the vehicle takes double damage in
  rams, rolls and collisions. It is fixed at the first build.
- Platinum catalysts and superconductors (Compendium, second edition, 1990,
  p. 51), for worlds that allow it: two choices on a new electric vehicle's
  design. They add 5% or 10% to the plant's power factors for 20% or 50% of
  its price, or 15% for 70% together. Both are fixed at the first build.
- Streamlining and sloped armor (Compendium, second edition, 1990, pp. 50
  and 51), for worlds that allow it: two choices on a new vehicle's design.
  Streamlining costs half the body's price, takes a tenth of the space and
  adds a tenth to top speed and fuel mileage. Sloped armor adds a tenth to
  the price of armor, takes a tenth of the space and makes the vehicle 1
  harder to hit. Both are fixed at the first build.
- Weapon pods (Compendium, second edition, 1990, pp. 82 to 84), for worlds
  that allow it: a matched pair of pods on the sides, or rocket pods at half
  the price, fitted from the vehicle sheet. Pod weapons take no room inside.
  Enemy fire on a side with a pod rolls one die; on the pod's spaces or less
  the pod's armor, then its weapons, take the damage before the side armor.
  Any pod takes a tenth off the top speed.
- Rocket magazines (Compendium, second edition, 1990, p. 84), for worlds
  that allow it: one, two or three spaces of heavy, medium, light or compact
  single rockets behind one mount, at $50 and 15 lb a space. A magazine fires
  one rocket a turn, earns sustained fire, and cannot go on a rocket platform.
- Rocket platforms (Compendium, second edition, 1990, pp. 82 and 84), for
  worlds that allow it: a top mount in three sizes that takes no space,
  turns like a turret and holds only rockets that are fired once. Each body
  has its own largest size, and the universal option is offered.
- Flame clouds (Compendium, second edition, 1990, pp. 31, 79 and 85), for
  worlds that allow it: a dispenser, a heavy-duty dispenser, a streamer and
  a one-shot discharger. The cloud lights a phase after it is laid, burns
  for two turns and leaves smoke. A vehicle in it takes 1d6-1 on every armor
  facing and every tire; driving in is a D2 hazard.
- Laser guidance (Compendium, second edition, 1990, pp. 78 and 83), for
  worlds that allow it: a targeting beam that does no damage, tuning for any
  vehicle laser ($500) and guided rockets ($200 each). Fired through a weapon
  link with the laser aimed, each guided rocket hits on 4 or more on two dice
  when the laser hits, and cannot hit otherwise.
- Armored hubs (Compendium, second edition, 1990, p. 85), for worlds that
  allow it: armor on the outside of a wheel, in the vehicle's armor type, at
  $10 and 4 lb a point up to 40 lb. A shot at the tire from that side meets
  the hub first on a roll of 1 to 4, after any wheel shroud. Fitted on the
  vehicle sheet between encounters.
- Fire insulation (Compendium, second edition, 1990, p. 86), for worlds that
  allow it: a jacket around a weapon, an electric power plant or a fuel tank,
  at $150 and 25 lb for each space of the part, plus one space. The part
  takes no damage from a vehicle fire and half from flame weapons, and an
  insulated weapon cannot set the vehicle alight or make it explode. It is
  fitted on the vehicle sheet between encounters.
- Component armor (Compendium, second edition, 1990, p. 85), for worlds that
  allow it: up to 10 points around the power plant or one weapon on each
  mount, at $5 and 2 lb a point for each space of the part, plus one space.
  Damage that reaches the part wears the armor down first. It is fitted on
  the vehicle sheet between encounters.
- One-shot dischargers (Compendium, second edition, 1990, p. 85), for worlds
  that allow it: oil, igniting oil, ice, paint, glow paint, smoke and tear
  gas. Each is 5 lb, takes no space and fires once. A facing holds one for
  each 7.5 feet; a hit on the facing can knock one off and a collision
  destroys every one there.
- Cloud streamers (Compendium, second edition, 1990, p. 79), for worlds that
  allow it: a one-space weapon with two shots of smoke, tear gas or paint.
  A shot lays a straight cloud 5 inches long from its mount side, in a
  direction chosen inside that side's arc. Automatic fire is not supported.
- Two ice patch dispensers (Compendium, second edition, 1990, p. 79), for
  worlds that allow it. Driving onto a patch is a D2 hazard, a maneuver or
  another hazard on it is D4 harder, and burning oil melts it.
- Flare rounds for the twin-die rocket launcher (Compendium, second edition,
  1990, p. 81), for worlds that allow it. Fired at a ground point within 15
  inches, a flare lights 20 inches around it for five turns; at night,
  targets in the light are fired at with -1 where the entry would be worse.
- Smoke and tear gas rockets (Compendium, second edition, 1990, p. 81), for
  worlds that allow it. Fired at a ground point, a rocket lays a line of
  smoke or tear gas counters from the vehicle's side toward that point: two
  counters for each die of the plain rocket. It does no damage.
- The four vehicle weapons from Catalog from Hell (1992) are sold loaded
  with the rounds that book gives them: antipersonnel, high-density, tracer,
  shaped-charge, armor-piercing and training rounds, twelve entries in all.
- Training paint rounds (Compendium, second edition, 1990, p. 90), for worlds
  that allow it: nine guns and launchers at $1 a round and five rockets at
  half price. A hit is reported and does nothing.
- Steep roads from Dueltrack (1986, p. 35), for worlds that allow it: the GM
  can mark a Region as a steep road with its downhill direction. When a turn
  ends, a vehicle climbing that road slows by 5 mph and one descending it
  picks up 5 mph. Existing scenes are unchanged.
- Racing from Dueltrack (1986, pp. 29-30), for worlds that allow it: hire a
  pit crew, take timed pit stops for fuel and tires during an encounter, and
  record a race result's prize, prestige and skill points on a character.
- A combustion engine's oil slick and its patch of burning fuel are now laid
  on the scene behind the vehicle (Compendium, second edition, 1990, p. 53).
  Before, the report asked the GM to place them.
- Cycle and body blades now need the vehicle to have moved in the current
  phase. Before, a path from an earlier phase of the turn, or movement the GM
  waived, also let them strike.
- Turbo lag and the boost bottle (Compendium, second edition, 1990,
  pp. 52-53): a turbocharger's extra acceleration now waits for a turn at
  full acceleration, and a boost bottle gives five turns of extra
  acceleration and top speed for a firing action, a gallon of fuel and a
  fault roll. A new publication switch, 2036 Catalog Update (1986), adds the
  combined turbocharger and supercharger (p. 37).
- A combustion engine's faults can now be repaired as a service job
  (Compendium, second edition, 1990, p. 53). A new publication switch,
  Dueltrack (1986), adds the cooling and fuel fault repairs, fuel tank repair
  and monthly engine upkeep (pp. 8-9).
- A combustion-engined vehicle can now buy a replacement or different
  combustion engine with chosen modifications, more fuel tanks and a beam
  battery through the paid services, in worlds that allow the Compendium,
  second edition (1990).
- A vehicle sheet can now start an area-effect sweep against ticked
  pedestrians, and load and fire a vehicle grenade launcher. These worked only
  by command before.
- Combustion-engined vehicles now burn fuel on trips between encounters, buy
  fuel at $40 a gallon and recharge a beam battery for $10 (Compendium, second
  edition, 1990, pp. 52 and 83). All three are under Campaign service on the
  vehicle sheet.
- A battery for tripod beam weapons ($1,000, 3 GE, twelve power units), from
  the 2035 Catalog (1985, p. 33), a new publication switch. Before, nothing
  could create one, so a tripod laser could not fire on foot. Firing or moving
  tripod gear is now saved in one update.
- Three racing bodies from the Compendium, second edition (1990, p. 75), for
  worlds that allow it: an open-wheel racer, a two-seat sports racer and a
  short-track racer, with handling class 5 or 6 before tires.
- Racing slick tires from the Compendium, second edition (1990, p. 54), for
  worlds that allow it: two more handling classes on the road, none off it,
  double damage from spikes, debris and obstacles, and much harder going on
  oil, rain, snow and ice.
- Electric vehicles now use charge on trips between encounters, and can be
  recharged for $1 per five power units (Classic p. 50). Both are under Campaign
  service on the vehicle sheet. Before, a drained power unit couldn't be
  recharged.
- A vault now lands on its roof or its wheels, depending on how far it flies
  (Classic p. 18), at the speed it began at. Only the tires on the side it goes
  over are damaged when it takes off, and its driver can't change speed in the
  air.
- Handling now recovers as a turn begins (Classic, p. 40) instead of as it
  ends. Handling lost to fire or a nearby explosion at the end of a turn is
  recovered from straight away. Encounters in progress carry on without a
  missed or repeated recovery.
- Spinouts and rolls now end (Classic p. 18). Both are over when the vehicle
  stops, and the driver can try to recover from a spinout before that. A
  vehicle that stops on its side or roof, or without tires on three corners,
  can't be driven on; a motorcycle that rolled never can.
- Combustion engines from the Compendium, second edition (1990), for worlds
  that allow it (pp. 52-53, 55, 83). The designer offers thirteen engines,
  seven engine modifications, four kinds of fuel tank and a beam battery. In
  play a damaged engine or tank can start a fire, a hit engine rolls on the
  fault table, a breached tank leaks, and a burning vehicle can explode.
  Fuel use, refuelling and buying these parts after the first build are not
  built yet.
- In a stopped vehicle whose driver is out, someone else aboard can take the
  driver's seat in five turns (Classic p. 30). The driver is put out beside the
  vehicle.
- Someone else can take over a moving vehicle whose driver is out (Classic
  p. 30). A gunner or passenger in the front seat gets full control, with every
  maneuver at +D2. A sidecar passenger can only steer. Neither can drive and
  fire in the same turn.
- A moving motorcycle without a sidecar now goes out of control when its driver
  is killed or knocked out (Classic p. 30): straight to Crash Table 1 at +4.
- An exploding vehicle now damages those around it (Classic p. 31): one die to
  every vehicle and pedestrian within 2 inches, on the side toward it.
- A vehicle can catch fire when its power plant or a flame weapon is damaged
  (Classic p. 30): 2 in 6 at the end of the turn, or 4 in 6 if a laser, a
  flamethrower or flaming oil did it.
- Shots follow three more Classic rules (pp. 25, 27-28). A pedestrian standing
  in the line of fire now blocks it, as a vehicle does. The GM can set rain (-2)
  or heavy rain and fog (-3) for the encounter; with night, only the worse one
  counts. A weapon fired from a vehicle on oil or gravel is at -1.
- Missed shots can hit someone else (Classic p. 37). The GM marks a scenario as
  having buildings, and the shooter may then let a level miss from a vehicle,
  hand or tripod weapon carry on. The next vehicle or pedestrian exactly in the line of fire
  is rolled for at its own range and a further -2, and takes normal damage.
- Every catalogue entry now records the publication it comes from as well as
  its page, and item sheets show both. A world always has Classic (2014). The
  GM allows each other publication in the system settings; until then its
  equipment is not listed, installed or sold. Items already on a vehicle or
  character stay and keep working.
- First equipment from the Compendium, second edition (1990), for worlds that
  allow it: a two-point scatter gun, a four-die heavy cannon, four-die and
  five-die X-ray beams, heavy and light flame projectors with 15-inch and
  5-inch ranges, and for people on foot a four-shot rocket launcher and an
  eight-shot micro-rocket launcher.
- Fourteen Compendium skills that the referee judges, from Animal handling to
  Theft, for worlds that allow that book. They are learned, improved and
  rolled like any other skill; Engineering needs Mechanic first. A character
  keeps and can still roll such a skill if the book is later hidden.
- Compendium ammunition, for worlds that allow that book: guns can be bought
  loaded with high-density rounds, the recoilless launcher and anti-armor gun
  with shaped-charge shells, the anti-armor gun with sabot shells, rockets
  with armor-piercing warheads, and flame projectors with high-temperature
  fuel. Each is listed as its own entry under the weapon's name.
- Two Compendium one-shot beam tubes for people on foot, three-die and
  two-die. Each fires once, needs no power pack and cannot be recharged.
- Compendium heavy-duty dispensers (p. 79) for smoke, paint, oil and igniting
  oil. Each lays a counter twice as long and twice as wide as the plain one.
- Compendium glow paint (p. 80) for the paint dispenser: at night, a vehicle
  coated by it is fired on at -1 where the dark would give -3.
- Compendium loads for the dropped weapons (pp. 80-81): explosive-tipped
  spikes that go off once and are gone, dummy mines, wide-trigger and
  flat-charge mines for the reinforced mine layer, and high-temperature fuel
  for the igniting oil dispenser, whose slick burns hotter for two turns.
- Compendium tracer rounds (p. 81) for the standard gun, rotary gun and
  automatic cannon: sustained fire gives +3 from the third turn, and every
  die does 1 less.
- Compendium antipersonnel rounds (p. 80) for the standard and rotary guns:
  double damage to a person on foot, and full instead of half damage to each
  person in an area sweep. The light and heavy pistols, the machine pistol,
  the carbine and the rifle can also be bought loaded with them, at five times
  the price of a round; their clips are sold to match.
- Compendium squash-head shells (p. 81) for the recoilless launcher, the
  anti-armor gun and the heavy cannon: same damage, but metal armor loses a
  point on every die of 4 or more.
- Compendium incendiary loads (p. 81): incendiary rounds for the three
  kinetic guns, and incendiary warheads for the four single rockets, the
  six-rocket pod and both rocket launchers. They add a fire modifier (half a
  point for each of the pod's rockets), and fireproof armor takes less
  damage from them. Custom weapons gain a matching field.
- Compendium gear with a price, weight and size but no game effect (pp. 47,
  88-92): a map navigation unit, camouflage net, two crew mannequins, a galley,
  a long-range radio, a loudspeaker system, a tow bar, two vehicle video
  cameras, and a hand-held and a helmet camera for people on foot. They can be
  bought, carried and damaged; what they do in play is the referee's call.
- Compendium passenger bunks (p. 90), which fit only a van, and a long-range
  field radio for people on foot (p. 47). Worn on the back, the radio is
  struck first on a roll of 1 when its wearer is hit, like the worn medical
  kit; a person wears one of the two at a time.
- Seven hand-to-hand weapons from the 1992 catalogue (p. 133): an axe, a
  hatchet, a chain saw, a small knife, a machete, a spear and a sword. The
  axe and hatchet also damage vehicle armor, and rolling 2 to hit breaks the
  chain saw. A two-shot derringer from the 2039 catalogue (p. 38): the
  first one carried has no bulk.
- Four vehicle weapons from the 1992 catalogue that need only their numbers:
  a light and a heavy machine gun (p. 19), a seven-die recoilless launcher
  (p. 22) and a nine-die single rocket (p. 23). Also a compact television
  (p. 67) and a full-size galley (p. 72), which have no game effect.
- Any blade, the Classic bayonet knife included, can now strike a chosen tire
  of an adjacent vehicle, rolling to hit at -3.
- Foam grenades work: a fire foam capsule (or launcher round) that goes off
  within 1/2 inch of a fire rolls one die, and on a 1 puts out every burning
  vehicle and burning-oil field in its 1-inch square. Any vehicle within 1/2
  inch, with nothing solid between, has its windows foamed: -2 to hit, as for
  paint, for the rest of the turn and three more. Inside a vehicle, the same
  roll puts out only that vehicle's fire. All four status grenades are now
  available.
- Personal equipment actions (backpacks, vests, kits, masks and goggles, body
  armor, recharging, cleaning) now save the item and the character together.
  If the save is refused, nothing changes and the request says so, instead of
  reporting it done with the turn's action spent. A timed change whose last
  step is not saved stays pending and is tried again at the next phase end.
- Tear gas grenades work: an irritant gas capsule (or launcher round) leaves a
  1-inch cloud for a minute. Each turn, anyone on foot or riding a cycle in it
  rolls once, at the end of their first phase inside: knocked out for five
  minutes, reduced to crawling at -6 for a minute, or at -2 for a few turns. A
  milder roll does nothing while a worse effect lasts. People in cars and
  anyone with a gas mask are safe. The cloud also hampers fire like smoke.
- A turret or wheelguard pair that finishes moving at a phase end is reported
  as raised, concealed or retracted only once that was saved. If the save is
  refused, the report says it is still moving and the next phase end finishes
  it. Setting their starting positions is checked the same way.
- When an area sweep hits only some of a group, the sheet now shows who must
  choose the casualties: tick the pedestrians hit and confirm. Before, this
  could only be done by a typed command, yet it stopped the phase from ending.
  The GM can also cancel the sweep or let the attacker choose.
- Removing equipment is no longer reported as done when the removal was
  refused, and a removed wheelguard actuator no longer leaves its guards
  marked raised with the actuator still installed. A service that was saved
  but couldn't refresh the vehicle's figures says so instead of failing.
- A reload that can't be finished cleanly waits for the next phase instead of
  risking the clips changing places twice. A grenade that goes off again after
  a failed save no longer places a second cloud.
- Using a hand-carried fire extinguisher spends a use and the turn's action
  together, or neither if the save is refused. If the roll puts the fire out
  but the vehicle can't be saved, the message tells the GM to mark it out. A
  refill that is charged but not saved says so.
- An area sweep or a melee attack whose save is refused no longer reports a
  result: nothing is fired or struck, and the message says what was used.
- Raising or concealing a pop-up turret, or moving a wheelguard pair, now
  starts only if both the mechanism and the crew member's action were saved.
  If either is refused, the request says so and leaves both as they were,
  instead of reporting that it started.
- Throwing a grenade, setting its timer, and loading or firing a vehicle's
  grenade launcher are no longer reported as done when the save is refused.
  The grenade or round stays where it was and the message says what was used.
  If a grenade is spent but its flight can't be saved, the message tells the
  GM to resolve it by hand rather than repeat it.
- Switching a weapon to or from automatic fire now takes effect only if both
  the weapon and the crew member's action were saved; otherwise nothing
  changes. An encounter no longer starts if a vehicle's record could not be
  reset for it.
- A smoke dispenser can be bought loaded with tear gas ($50 and 1 lb a shot).
  Its cloud hampers fire like smoke and affects people on foot or on cycles
  exactly as a tear gas grenade's cloud does.
- Repairs, jury rigs, reloads and disposable replacements now save the part,
  the payment and the service record together. If the save is refused, nothing
  changes and the request says so; before, the vehicle could be charged with
  the part left as it was. A salvage that takes the part off but can't record
  it tells the GM to add the part by hand.
- A crash that moved the counter but could not save what follows now says
  exactly what was saved and warns not to resolve it again; before, it could
  be reported as resolved, or fail with an error that invited a second try.
- Continuing a reversal or sideways stop, and resolving a crash, are no longer
  reported as done when the counter did not move or the vehicle's state was
  not saved. Nothing is applied in that case and the step can be taken again;
  if the counter ended up somewhere else, the GM is asked to put it right.
- Adding or removing a character's equipment is no longer reported as done
  when it was refused. If something was bought and then couldn't be added, the
  message says how much was charged so it isn't bought twice. A reusable tube
  whose reload wasn't saved keeps its spare shell.
- Flash grenades work: at night, a flash charge (or launcher round) blinds
  everyone within 2 inches who can see it for a second, or two with night
  goggles, people inside cars included. Walls, vehicles and smoke or paint
  clouds block it, and in daylight it does nothing. A blinded driver's
  maneuvers are harder, and someone blinded by both a flash and a searchlight
  takes the -10 only once.
- A gameplay request that was cut short by the GM's page reloading or crashing
  partway no longer sits in Chat as "awaiting GM resolution" for good. When
  that GM's page next loads, it closes the request, says that part of it may
  have been saved, and asks the GM to check before it is sent again. Nothing
  is re-run automatically.
- Dropping a sidecar breaks any link between its weapons and the cycle's for
  good: the link must be replaced, not just set up again. A single-weapon aiming
  computer now treats the sidecar's mounts as different positions from the
  cycle's, and an aiming aid on a lost sidecar no longer helps area sweeps or
  the grenade launcher.
- Concussion grenades now handle every kind of cover themselves: an open door,
  a window or a "peeking" mark adds 3 to the effect roll, as does armor worn
  down to nothing on the side the blast hits; a sidecar's own armor protects
  its passenger, and "rubble" gives nothing. Only armor that can't be read is
  still left to the GM.
- A step on foot is no longer reported as made when its counter did not move
  or its movement was not saved (for example because a module refused the
  update). Nothing is spent in that case and the step can be made again; if
  the counter ended up somewhere else, the GM is asked to check it.
- Concussion grenades work: a concussion charge (or launcher round) knocks out
  or stuns people within 2 inches on the Classic table and does 1 point to
  those on foot or on a cycle within 1 inch. Occupants behind intact armor
  are safe, a wall between helps, and cases the rules leave open are reported
  for the GM. Flash, tear gas and foam grenades are still unavailable.
- Height counts in attacks: shooting upward costs -1 for every
  ten feet (saved token elevations), and vehicle and tripod weapons
  cannot reach a target 30 ft or more up unless it is farther away than it is
  high. Universal turrets and hand weapons have no such limit.
- An exploding car now scatters its five debris counters automatically at the
  phase end: each lands at a random spot around the wreck (most often about
  1 in out, widely spread), lined up with the quarter-inch grid, and is
  dropped again if it would leave the board or land on another counter. The
  report says where each went and lists any the GM must drop by hand.
- A newly produced obstacle is now 1/2 in square; debris stays 1/4 by 1/2 in.
  Regions already in a scene keep their shapes.
- A driver can set a grenade timer during an encounter. It uses their firing
  action for the turn; they keep driving while it completes.
- A person on foot can pick up a live timed grenade lying in their square or
  an adjacent one and throw it with one action (Pick up and throw). Its timer
  keeps running; picked up as the timer runs out, it goes off in their hands.
- A grenade dropped inside its own vehicle (a natural 2 or 3 on a throw from
  it) now has effects. An impact grenade goes off at once. A timed one goes
  off when its timer runs out unless an occupant uses Throw grenade out (one
  action, a normal throw, the timer keeps running). Inside, every occupant
  takes its personal damage with no vehicle armor between (body armor still
  counts), and a blast payload damages every interior component by the full
  roll.
- A hand-held grenade launcher can be fired from inside a vehicle, through the
  side you choose (cycle drivers any way). While the vehicle moves, the driver
  takes -3 and anyone else aboard -1. It can't be dropped inside like a thrown
  grenade.
- A ramp marker can be saved only with an angle that can launch a jump (15–45
  degrees). The vehicle sheet's takeoff angle starts with the marker's angle
  under the counter, and the GM can change it.
- Hand-held grenade launchers take spare clips: $50 plus five grenades in the
  order you choose, 1 GE each. Swapping one in takes a turn, like any other hand
  weapon, and the removed clip keeps the grenades it still holds.
- Characters can carry a hand-held two-way radio ($250, 1 GE, three-mile range).
  The rules give it no dice or actions: the table decides what is said.
- During an encounter, a character's vest, backpack, face-equipment and Move
  equipment controls explain why the command would be refused, and link that
  sentence to the control for screen readers.
- The GM's fixed-obstacle and ditch-fall controls preview the chosen
  collision, with its impact dice, or the command's refusal for that choice
  (no contact, earlier contact, a ditch speed that makes no fall, a ramplate),
  before anything is rolled.
- During an encounter, a character's on-foot controls (Set pace, steps,
  Finish movement here, Drop prone and Stand up) explain why the command
  would be refused, and link that sentence to the control for screen readers.
- GMs can mark ramps on the scene: a `ramp` terrain Region records its
  incline. A jump takeoff with no angle entered uses the ramp under the
  counter.
- A link can now join weapons with concealed turrets or wheelguard actuators
  (Classic p. 57): Fire link and raise/lower mechanisms fires the weapons and
  starts the mechanisms with one crew firing action.
- During an encounter, grenade controls (Set grenade timer, Throw / place
  grenade and Fire grenade launcher) explain why the command would be
  refused, and link that sentence to the control for screen readers.
- Record jump takeoffs. A vehicle in flight moves only straight, at most the
  jump distance. It cannot change speed or jump again, and its weapon fire takes
  -2. Recorded landings use the saved ramp angle and takeoff speed.
- During an encounter, explain beside a vehicle's Continue special maneuver,
  Resolve next crash movement and Waive remaining movement controls why the
  command would be refused, and link that sentence to the control for screen
  readers.
- Hand weapons can target a vehicle's searchlight at −3, numbered as for
  vehicle weapons. A light is a vehicle component other than a tire, so it
  takes damage only from weapons that affect vehicles, or 1 point from a
  point-blank shot at a stationary vehicle. Damage resolves at phase end
  through the same light-damage step as vehicle-weapon hits.
- Fix phase-end hits on a searchlight, tire or turret being applied twice. If
  the damage saved but the hazard check after it failed, the hit stayed pending
  and the retry damaged the part again. The damage write now records the hit,
  and a retry skips the damage and finishes the hazard check.
- Refuse a reinforced ram face mounted anywhere but the front, in construction
  and in campaign retrofits, as the decoy already was. While an encounter runs,
  a weapon on automatic keeps its programmed magazine order, and its feed can
  be chosen by hand again once it is taken off automatic.
- A climber can always come down. Someone below no longer stops them from
  climbing or jumping down; they share the space and can step clear.

- Searchlights now affect area sweeps, tripods and melee. A tracked target takes
  no darkness penalty from them, and an area sweep checks each pedestrian
  separately. A gunner in a blinded vehicle takes −10 on area sweeps and tripod
  fire. A blinded driver's maneuvers, including braking of D1 or more, are at
  +D3. Grenades don't use searchlights yet.
- Add the searchlight ($200, 50 lb, 1 space, 1 DP) and the armored searchlight
  ($500, 75 lb, 1 space, 5 DP). At night a crew member rolls to track a target
  (3 or more), which removes the darkness penalty for vehicle-weapon and
  hand-weapon fire at it this turn. A blinding attempt (6 or more, not through
  smoke) also gives the target vehicle's occupants −10 on those attacks. Area
  sweeps, tripods, grenades and melee do not use searchlights yet. Vehicle
  weapons can target a light at −3.
- Fix relative target speed for side-by-side vehicles: headings are compared the
  short way round, so 0° and 10° no longer count as moving toward each other.
- Show each vehicle's declared weapon ports on its sheet: the class from the
  weapon headings (small-bore projectile, rocket, dropped gas and so on) and the
  location, never the exact weapon. A multi-fire rocket pod counts as one rocket.
  Weapons in a lowered concealed turret aren't listed.
- Hide a vehicle's exact weapons from viewers who aren't its owner or the GM.
  They see its weapons only as the declared ports, and its weapon records don't
  open for them. This is display only: Foundry still sends the item data to
  anyone who can view the vehicle. Firing doesn't reveal a weapon yet.
- Add the portable shop as four $1,000, 75 lb, one-space field workshop cases
  with 2 DP each. The +1 portable-workshop repair option now needs a working
  case on the serviced vehicle. With cases missing or destroyed, a 1d100 part
  search (25% per working case) decides each attempt, and a missing part leaves
  the mechanic with the tools they carry.
- During an encounter, explain beside a vehicle weapon's Fire weapon or Start
  auto button why the command would be refused and what would make it legal,
  and link that sentence to the button for screen readers. Cap system windows
  at the viewport height and scroll their content instead of clipping it.
- Add body blades for cars and trikes, priced as three plastic armor points of
  the body. They use the cycle-blade adjacent pass against an on-foot pedestrian
  in a square beside the counter, and a roll destroys them. Add $20 imitation
  blades with no effect.
- During an encounter, explain beside a vehicle's Change speed, Commit movement,
  maneuver choice and hazard controls why the command would be refused and what
  would make it legal, and link that sentence to the control for screen readers.
- Add universal variants of every turret for $1,000 more with no extra weight or
  space. The item sheet shows that they fire straight up while ordinary turrets
  stop at 45°. Add a rules check for street-level fire at targets 30 ft or more up.
- Explain beside a character's Strike adjacent target button during an
  encounter, and beside the GM's Attempt first aid button for the chosen helper
  and contact, why the command would be refused and, where the rules say, what
  would make it legal. Link that sentence to the button for screen readers.
- Explain beside a character's Fire personal weapon and Start reload buttons
  during an encounter, and beside Roll skill check whenever it would be refused,
  why the command would be refused and what would make it legal. Link that
  sentence to the button for screen readers.
- Keep the practice-duel button disabled and announced as busy while its request
  is pending, so a second press cannot create duplicate records. Show a failed
  send in the dialog and return focus to the retry button.
- Add the front brush blade ($100, 20 lb, no space): one per vehicle behind front
  armor, never with bumper spikes, destroyed with the front armor. A new
  "Small tree" hazard control resolves a D2/D3 small tree, which a working blade
  clears without a control roll.
- Keep disabled, focused, invalid and error states distinguishable in Windows
  High Contrast (forced colors) mode, give practice and review errors an opaque
  surface with checked contrast, and keep system windows within the viewport at
  high browser zoom.
- Add front and rear bumper spikes: five armor points of the vehicle's material
  in cost and weight, one set per end on an armored facing, never with a
  reinforced ram face. Spikes at the contact facing add their own die to the
  collision damage their vehicle gives, and are destroyed with that facing's armor.
- Add the decoy ram face: five front armor points of cost and weight, no
  collision effect, destroyed with the front armor. Reject ram faces on cycles.
- Let the GM buy supported campaign accessories such as wheelguards, ramplates,
  stabilizers and weapon links. Each purchase gets a retrofit quote based on the
  vehicle's original fittings, and a failed installation keeps the paid part.
  Weapon links install at the Easy tier. Accessories without a verified
  installation roll stay refused.
- Preserve new encounter reflex dice, modifier components, adjusted totals and
  handling bonuses separately, and show the saved evidence without inventing
  historical dice or changing movement-order decisions.
- Enlarge native checkbox label targets and keep checkbox glyphs at their normal
  size in control grids, preserving text wrapping and keyboard interaction.
- Stack record labels above their inputs in narrow sheets, keeping enlarged text
  readable without splitting short field names beside fixed-width controls.
- Resolve plain outer metal before reflective nonmetal armor, and apply roll-cage
  protection after exposed near weapons. Preserve collision impact dice while
  blocking unresolved exterior excess before either participant changes.
- Allocate a packed spare weapon's attached magazines to cargo space, allowing
  valid full-interior designs without changing ammunition, weight or cost.
- Count rapid braking as the phase's maneuver and retain its effective difficulty
  for the driver firing modifier, including weather and working ABS.
- Correct new crash follow-ups: totals 9–10 retain the minor fishtail, table-two
  firing prohibitions survive follow-up rolls, and new severe skids include the
  minor follow-up's additional 5 mph slowdown. Preserve historical queued values.
- Use the exact printed vehicle collision speed factors, correcting six cells
  where the former ratio approximation disagreed. Unprinted mass factors require
  adjudication before collision dice or writes; sideswipe speeds remain unchanged.
- Correct control-die handling: safe and unavoidable-loss cells no longer request
  an unused control roll; actual crash/follow-up/direction rolls remain distinct.

- Preserve local sheet edits through synchronized updates, offer explicit conflict
  choices and retain focus, scrolling and disclosure state across renders.
- Share movement planning between legal previews and committed moves; clear stale
  previews after relevant document/phase changes.
- Improve narrow-sheet reflow, control target sizes and local light-theme text.
- Label preserved records as unverified legacy rules, freeze new encounter context
  and reject unsupported metadata or command versions before gameplay writes.

- Add seven Classic direct-fire presets, enhanced fire suppressant, and a
  three-space rotating mount with neutral names and verified mechanical values.
- Retain publication/page references on newly installed preset Items and show
  those references on their sheets.
- Start an active TODO list and classic sourcebook collection/coverage inventory.
- Add construction, fire threshold, ammunition/power and phase-end damage checks;
  validate every preset against installed Foundry models. These additions await
  live multiplayer verification and are not installed on the main server.

## 0.1.1 — playable alpha candidate

- Save focused record fields before closing actor/item sheets, including edits
  immediately followed by closing the window.
- Activate the practice arena for the whole group when creating practice records.
- Match practice pilots by identity even when Foundry reorders bulk-created records.
- Omit GM-managed resources from player form submissions during encounters and
  refresh equipment sheets when encounters start or end.
- Live verification uses the installed license in a separate disposable runtime;
  no campaign data or credentials enter the repository or install archive.
- Verified Foundry 14.370 with simultaneous GM/player clients, a six-turn duel,
  persistence, ownership, designer validation, hazards, crashes and collisions.
- Improve error-text contrast in light-themed record sheets.

## 0.1.0 — development

- Original Classic movement, handling, control, attack, damage, collision and
  construction engines with focused behavioral tests.
- Persistent Foundry vehicle, driver and equipment records; crew and mounting;
  phase tracking, movement previews, simultaneous attack resolution and chat results.
- Armor and internal damage, ammunition and power, individual tires, fire,
  linked/automatic weapons and road hazards.
- Vehicle designer, original practice cars/arena and original geometric SVG assets.
- Additive schema checks, copied-prose scan, isolated runtime staging and a local
  installable archive with a checksum.
- Foundry 14.370 core model/template checks pass. Licensed browser and multiplayer
  smoke tests remain pending activation of the isolated test instance.

## 0.0.1

- Initial repository, manifest, record schemas and development plan.
