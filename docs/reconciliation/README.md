# Sourcebook reconciliation

Issue [#26](https://github.com/sachamm/ballistic-asphalt/issues/26). Each page here compares one owned publication with
Classic (2014) and with the repository. It is a guide for the data work in
[#27](https://github.com/sachamm/ballistic-asphalt/issues/27) and the new vehicle families in
[#28](https://github.com/sachamm/ballistic-asphalt/issues/28), not a copy of any catalogue. Entries are described in our
own words and grouped by the mechanics they need. A page reference shows where to read the numbers.

## Progress

| Publication | State |
| --- | --- |
| [Compendium, second edition (1990)](compendium-1990.md) | Reconciled |
| [2035 Catalog (1985)](catalog-2035.md) | Reconciled |
| [2036 Catalog Update (1986)](catalog-2036.md) | Reconciled |
| [2038 Catalog Update (1988)](catalog-2038.md) | Reconciled |
| [2039 Catalog Update (1989)](catalog-2039.md) | Reconciled |
| [Dueltrack (1986)](dueltrack.md) | Reconciled |
| [Truck Stop (1983)](truck-stop.md) | Reconciled |
| [Sunday Drivers, second edition (1982)](sunday-drivers.md) | Reconciled |
| [Deluxe Edition (1985)](deluxe-1985.md) | Reconciled |
| [Classic rules, Fourth Edition (1990)](classic-1990.md) | Reconciled; nothing to add |
| [Catalog from Hell (1992)](catalog-from-hell.md) | Reconciled; its aircraft and tank parts need books we do not own |
| Vehicle guides, Combat Showcase, road atlases | See the [guide and road atlas audit](../guide-atlas-audit.md) (#29) |

Every book we own in full has been reconciled here or audited there, except Vehicle Guide 3, whose copy has missing
pages. Books we have only as a publisher's preview, or not at all, cannot be reconciled. Aeroduel and Boat Wars are the
two that matter most here. All of them are listed on [#24](https://github.com/sachamm/ballistic-asphalt/issues/24), and
a copy that arrives needs its own page in this folder.

## How to read the tables

- **Against Classic:** *Same* means no difference was found. *Different* means both books have it with another value or
  rule. *New* means Classic does not have it.
- **Needs:** the mechanics an entry depends on beyond what an ordinary item of its kind uses.
- **Support:** what the repository can do today.
  - *Yes*: already present and working.
  - *Data*: the present rules can run it once its numbers are entered.
  - *Part*: some of its mechanics exist.
  - *No*: a mechanic must be written first.
- **Page:** the printed page. Truck Stop has no page numbers, so its tables have a *Section* column instead.

Tables without a *Support* column list entries that the Compendium or Classic also covers. Their support is given there.

Classic (2014) values never change because of these pages. A different value belongs to its own rules profile, and a new
item records its source publication and page.

## Work list for #27

In this order, because each step unlocks more entries than the next. Page references are to the Compendium.

1. **Source label on items.** Done: every preset names its publication and page, and a GM setting allows or hides
   each publication other than Classic in a world ([how it works](../sourcebooks.md#publication-labels)).
2. **Items that need only data:** vehicle shotgun and blast cannon (p. 76), X-ray lasers and the light and heavy-duty
   flamethrowers (p. 78), portable rocket and micromissile launchers and one-shot laser tubes (p. 48):
   entered. The fourteen referee skills (pp. 40–42) are entered. Carried gear with no game effect is entered: the
   navigation unit, camouflage net, mannequins, galley, long-range radio, loudspeaker system, tow bar and vehicle
   cameras (pp. 88–92) and the two cameras for people on foot (p. 47). Four rows marked *Data* turned out to need a
   rule. Two are entered with theirs: bunks (a van or larger body) and the field radio (struck first on a 1 when
   its wearer is hit). Training paint rounds are entered with theirs (a hit does nothing). The satellite station
   is entered with its rule (two turns to set up, a target of its own at -2 while set up).
3. **Ammunition variants** (pp. 80–81). The mechanism is built, and the five variants that change only numbers are
   entered: high-density, shaped-charge, sabot, armor-piercing rockets and high-temperature fuel. Incendiary rounds
   and warheads are entered with their rule (less damage to fireproof armor), squash-head shells with theirs
   (metal armor lost on a 4), antipersonnel rounds for the two vehicle guns and five hand weapons (double damage to
   people on foot), the incendiary six-rocket pod (half a fire point a rocket), and tracer rounds (+3 sustained fire from the third turn). Explosive rounds for the two machine guns are entered with theirs (a half-die burst, rounded up; metal armor lost on a 5 or 6). Flare rounds are entered with theirs (a lit
   circle that eases night fire). Smoke and tear gas rockets are entered with theirs (a line of counters from the vehicle's
   side). The 1992 catalogue's four
   weapons are sold with the rounds that book gives them. Loads for the
   droppers are entered with their rules: explosive spikes, dummy, beacon, wide-trigger, flat-charge and napalm mines, and
   high-temperature fuel for the igniting oil dispenser, and glow paint for the paint dispenser. The others each
   need a rule ([list](../rules-sources.md)). Mixed loads and the choice of round (p. 84) are built for vehicle weapons: a magazine lists its rounds from the top
   down, and a round selector (the page's rotary magazine) lets the firer pick.
4. **Larger and longer counters:** the heavy-duty smoke, paint, oil and igniting oil dispensers are entered with
   their 2 by 1 inch counter, the two ice dispensers with their ice patch, and the gas streamer with its three loads (p. 79). Seven
   one-shot dischargers are entered with their per-facing limit and their loss when the facing is hit (p. 85).
   The flame cloud streamer and discharger came with step 7. The flechette charge is entered as a
   burst at its facing, and the point-defense charge as the close-defense discharger.
5. **Protection of single parts:** component armor (p. 85; including repair) and fire insulation (p. 86) are entered
   for weapons and the power plant, insulation for fuel tanks too, and armored hubs (p. 85; both plastic and metal) for
   wheels that face a side and, in pairs, for a cycle's wheels. Decoy shrouds and decoy hubs (p. 86) are entered.
6. **Laser guidance:** the targeting laser, guidance tuning and guided rockets are entered (pp. 78, 83).
7. **Flame clouds:** the two dispensers, the streamer and the discharger are entered (pp. 31, 79, 85). Napalm mines under
   a burning cloud go off; other mines are not set off by flame. The cloud bomb (p. 79) is entered with its burst.
8. **External mounts:** rocket platforms in three sizes, with the universal option, and rocket magazines for every
   single rocket (including special warheads, guided missiles, plant-shorting rockets and the 1992 catalogue's super
   rocket) are entered (pp. 82, 84), and so are paired side weapon pods and rocket pods (including one-space pairs on
   cycles without a sidecar) with their armor, hit die, speed loss and lone-pod handling loss (pp. 82–84). A pod is
   struck first in a collision, torn off by a roll onto its side, and can be aimed at from its side (p. 83). One pod can
   sit on top in place of a turret, and pods can carry an ejection system (p. 83). Lost pods leave obstacle counters
   (#593). The three-space turret that carries its gunner (p. 82) and fixed/pop-up targeting-laser turrets (p. 85) are
   entered; four-space turret presets are not entered yet.
9. **Construction options:** the lightweight frame, streamlining, sloped armor, platinum catalysts and
   superconductors are entered (pp. 50–51), and so are the plastic-core tire (p. 54), heavy-duty brakes, overdrive
   and the heavy-duty transmission (pp. 89–90), extra power cells (initial build and later Very Hard refit) and the
   acceleration capacitor (pp. 51–52). Heavy-duty shock absorbers (p. 86) are entered.
10. **Radar and night sight:** the infrared sight, radar and long-range radar are entered (pp. 89–90), and so are
    infrared goggles (p. 46). The computer gunner is entered (p. 88), and so are the radar-guided and wire-guided
    missiles (p. 77) with the radar jammer and detector (p. 90). Automatic targeting (p. 87), the friend-or-foe
    identifier (p. 89), radar-proof armor (p. 50), radar-hiding coats (p. 87), radar-seeking rockets (p. 83) and the
    radio blocker (pp. 87–88) are entered. The computer gunner's software (p. 88) and chaff dispensers (pp. 79–80) are
    entered.
11. **Remaining Compendium equipment and character rules:** mine thrower direct vehicle throws and the tank gun with
    sabot/shaped-charge/squash-head shells (p. 77), bombs, cluster bombs, bomb racks and vehicle anti-aircraft missiles
    (pp. 76–77, 82), torpedoes and underwater laser tuning (pp. 78, 81), amphibious conversion (p. 87), firing-port
    covers (p. 82), second driver position (p. 89), rocket boosters and jump jets (pp. 89, 91), ramming and radio bombs
    (pp. 89–90), radio detonators and remote control (pp. 90–91), the six combat/physical skills plus full swimming and
    four vehicle skills (pp. 40–42), the clone and memory-storage service (pp. 43–44), moving-vehicle boarding and
    rooftop riding (pp. 45–46), and optional weight-based encumbrance (p. 49) are entered. Still unbuilt from the
    Compendium tables: four-space turret presets, cargo safe, second spike-plate size, junk dropper preset, dummy roof
    carrier/explosive bolts, free-choice rocket magazine and armor-piercing missiles.

### Found only in the other books

The Compendium has no rules for these. For a few carried items it does list a weight (p. 49), as their own pages say. Add
each one with the step it belongs to.

| Entries | Step | Source |
| --- | --- | --- |
| Camper shell refit, refit price for a high-angle mount: entered | 2 | 2035, pp. 24, 26 |
| Flak jacket: entered, as a second worn layer with its own die. Hand flare launcher: entered, as a weapon and fired for light | 2 | 2038, pp. 31, 33 |
| Light and heavy machine guns, heavy recoilless rifle, super rocket, compact television, large galley: entered. The pickup's cargo rack is entered with its rule (a target of its own, cargo lost with it) | 2 | Catalog from Hell, pp. 19, 22, 23, 67, 72, 79 |
| Axe, hatchet, chainsaw, machete, spear, bayonet use: entered, with the page's knife and sword | 2 | Catalog from Hell, p. 133 |
| Derringer: entered | 2 | 2039, p. 38 |
| Chains, bat, bow, crossbow, anti-vehicle crossbow, pike, bricks and fire bomb: entered with turn reloads, shifted tripod range bands, pike reach/charge/break rules and the 3/4" burning square | 2 | Dueltrack, p. 16 |
| Rocket launcher smoke rounds that burst at a set distance; vehicle-piercing hand-weapon ammunition: entered | 3 | 2036, pp. 14, 17 |
| Fire version of the adhesive mine: entered | 3, after the adhesive mine itself | 2036, p. 33 |
| Sand rounds, foam rockets, hot smoke; mines for people and mines that leave a cloud; incendiary spikes: entered | 3 and 4 | Catalog from Hell, pp. 31–38 |
| Largest minedropper; dischargers for chaff, foam, hot smoke and sand, a dummy one, and a tripod for people: entered | 4 | Catalog from Hell, pp. 15, 54, 141 |
| Protected ammunition storage: entered (Part; GM applies overhead blast) | 5 | Catalog from Hell, pp. 52–53 |
| Five-space weapon pod (Part), turret on a side (Part), retractable brush blade (entered) | 8 | Catalog from Hell, pp. 44, 46, 48 |
| Extended pickup cab and snow tires: entered | 9 | Catalog from Hell, pp. 71, 85 |
| Chaff rounds: entered | 10 | 2036, p. 15 |
| Homing beacon, wire-guided missile on a tripod: entered | 10, with guided missiles | 2036, p. 33; 2038, p. 37 |
| Wearing the backpack battery for a tripod laser, silencer, drag chute (Part: trailers gated), damage sensor and deadman switch (Part: items with DP), radio trigger for a grenade: entered | After the list; each needs its own mechanic | 2035, p. 33; 2036, pp. 32, 38; 2038, p. 14; 2039, p. 32 |
| Heavy rotary machine gun, automatic grenade launcher, ammunition ejector (Part), weapon stabilizer, rifle-launched grenade, drug-needle guns, stun gun, mirrored goggles, heavy adhesive mine, gas detector, laser communication (Part): entered | After the list; most need their own mechanic | Catalog from Hell, pp. 17–20, 29, 61, 73–77, 134–141 |
| Fixed artillery piece and recharging prices by vehicle size: entered. Fortified truck stop as a scenario: Part (map missing) | After the list | Truck Stop, section 10 |
| Street scenery: chain across a street, lamp post, tree, overhead walkway, building partitions: entered | After the list, with map scenery ([#311](https://github.com/sachamm/ballistic-asphalt/issues/311)) | Sunday Drivers, pp. 3–5 |
| Mines and spikes carried by a person; hidden movement on foot; faster turns out of contact: entered | After the list | Sunday Drivers, pp. 11–12 |
| Critical hits as a world option (Part: not against buildings and other objects) and a second power plant (Part: cars, pickups, vans, campers and trikes): entered | After the list | Deluxe, pp. 18, 30 |
| Tire chains: entered in both forms, the Catalog from Hell's (p. 89) and Deluxe's cheaper, weightless one | 9, with the new tires | Deluxe, p. 32 |
| Body-freezing unit for one dead person: entered. The page gives no rule for reviving them ([audit](../guide-atlas-audit.md)) | After the list | Vehicle Guide, volume 2, p. 56 |
| Reuse and patching of metal armor; low-tech campaign setting with its two gun mounts: entered | After the list | Dueltrack, pp. 12, 14–17 |

## Work list for #28

All eight vehicle families below are implemented, tested and enabled in construction and play (`*_OFFERED = true`). Live
Foundry v14 tabletop verification remains tracked on [#186](https://github.com/sachamm/ballistic-asphalt/issues/186).

1. **Gasoline engines** (pp. 52–53): done.
2. **Racing cars and dragsters** (p. 75): done.
3. **Shared base for large vehicles:** ten armor locations, long counters and target-size modifiers (pp. 29, 60–64): done.
4. **Ten-wheel trucks and buses** (pp. 60–62, 64): done, including truck combustion engines and truck turbochargers.
5. **Two linked counters:** car trailers (pp. 16–17, 58–59) and tractors with semi-trailers (pp. 62–64): done.
6. **Boats and personal watercraft** (pp. 23–26, 65–68), with torpedoes and underwater lasers (p. 78): done.
7. **Hovercraft** (pp. 19–23, 69–71): done, including facing separate from travel direction.
8. **Helicopters and convertible helicopter bodies** (pp. 26–27, 38, 72–74), with bombs, cluster bombs, bomb racks and
   anti-aircraft missiles: done.

Found only in the other books: the combined turbocharger and supercharger (2036, p. 37; Part: dragster model not
built) and engine upkeep/salvage (Dueltrack, p. 9; Part) are entered with step 1. Control table columns for handling
classes 8 and 9 (Dueltrack, back cover) and race pit stops, crews, laps and awards (Dueltrack, pp. 28–30; Part: race
start stays with GM) are entered with step 2. Foils for trucks, tractors, buses and trailers (2039, p. 28), the 30-foot
recreational vehicle with scrambling radio (Sunday Drivers, p. 22), luxury bus seating (Truck Stop, section 3; Deluxe,
p. 38) and over-five-times collision placement (Truck Stop, section 7) are entered with steps 3 and 4. The floating
torpedo decoy, diving gear and towing sled (2039, pp. 9, 31; Catalog from Hell, p. 142) and life jacket (2039, p. 30;
Part: Boat Wars p. 20 nonswimmer rules remain #24-blocked) are entered with step 6, along with depth charges,
laser-guided mini-torpedo, external keel and propeller silencer (Catalog from Hell, pp. 15, 25–26, 126, 129; mostly
Part). Helicopter weapon wings and rotor-mast camera (Catalog from Hell, pp. 121–122; Part) are entered with step 8.

Fixed-wing aircraft, airships and tanks are not in this list. Catalog from Hell has their construction rules
(pp. 175–199), but the rules to move and fight with them are in books we do not own. They are listed on
[#24](https://github.com/sachamm/ballistic-asphalt/issues/24).
