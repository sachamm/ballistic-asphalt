# Deluxe Edition rulebook (1985)

Issue [#26](https://github.com/sachamm/ballistic-asphalt/issues/26). This compares the book with Classic (2014)
and with the [1990 Compendium](compendium-1990.md). The [index](README.md) explains the columns.

**Coverage.** The rules and equipment (printed pp. 8–52, and the off-road rules on p. 58) were read from the page image.
Setup (p. 7) and the scenarios (pp. 53–57) were read as extracted text. Printed page = PDF page − 2. The copy is complete.
Sample vehicles were not recalculated. The short starter rules (pp. 3–6) are a cut-down version of the same game and were
not compared.

## What the backend selects

The comparison below records differences between books. A matching entry
alone gives no evidence that every service uses it. For #827 through #901,
the [world ruleset](../rules-profiles.md) selects Original (Deluxe 1985) by
default or Classic (2014) explicitly. The publication list separately controls
access to equipment. Enabling Deluxe equipment in Classic keeps five phases.

| Area | Implemented boundary |
| --- | --- |
| Movement and control | The ten-phase planner handles braking, maneuver eligibility and the fractional move. Speed changes close when movement begins in phase 1. Control and crash results use the Deluxe rules, including the automatic-fire restriction on p. 11. |
| Combat and time | Target modifiers, guided missiles, personal effects and vehicle ignition have edition-specific paths. Turn-end work falls on phase 10 or 5. For example, the two-second tripod reload on p. 25 spans 20 Deluxe phases. Phase advance dispatches completion of a due tripod reload. |
| Construction and campaign | Light and heavy construction, armor repairs and character advancement have Deluxe calculations. The family filter includes cars, cycles and trikes, adds trucks, buses, trailers, tractors, semis and helicopters for Deluxe, and requires the Compendium for racing, dragster, boat, watercraft and hovercraft families. Stock and practice choices still undergo source and design checks. |

### Open questions and acceptance

- The [structural burst investigation](../rules-sources.md#structural-impacts-with-law-and-vlaw-889-903)
  finds missing LAW/VLAW pedestrian effects for direct wall hits and misses
  stopped by walls. Cover after a simultaneous breach needs adjudication.
- The Deluxe radar missile currently loses its short-range penalty along
  with the wire-guided missile. Printed p. 15 distinguishes the two. See
  the [guided missile example](../rules-sources.md#original-deluxe-1985-guided-missiles-issue-852).
- For an old encounter with no edition, the world fallback can differ from
  the default of a standalone helper. For example, `phaseStamp(state)` assumes
  Classic without a stored edition. Review pending timers before continuing
  such a save. No migration or exhaustive service audit is implied.
- Paired integration, isolation, stock and service checks belong to #902.
  Setup, badges and sheet controls for ten phases and elective half moves
  remain in #828. Native play, save/reload and manual source conformance
  still need separate verification. The book comparison and backend tests
  cannot establish those results.

## Same as Classic

| Entries | Support | Page |
| --- | --- | --- |
| Every vehicle weapon in Classic except the medium laser and the spike gun | Yes | 15–16 |
| Seven car bodies, chassis, suspension, five electric plants, except top speed and range | Yes | 29 |
| Four tire types. The radial and off-road versions listed as tires of their own come out at the same figures | Yes | 30 |
| Plastic, fireproof, reflective and combined armor, except fireproof repairs | Yes | 31 |
| Cycles, sidecars, trikes, reversed trikes, their plants except top speed | Yes | 35–36 |
| Turrets of one to three spaces, high-angle option, ram face, wheelguards, extinguishers, targeting computers, control helmet, link, extra magazine, portable shop, searchlight | Yes | 31–33 |
| Common hand weapons and grenades; skills in both books; repair chart | Yes | 25–27 |
| Hazards, road conditions, reflex roll, lost tires and wheels | Yes | 10 |
| Collisions, debris, obstacles, off-road rules | Yes | 11–13, 58 |

## New to Classic, same as the Compendium

| Entries | Page |
| --- | --- |
| Heavy-duty flamethrower, smoke, paint, oil and flaming oil; oil gun; illumination launcher; both bombs | 15–16 |
| Four-space turrets, manned turrets | 31 |
| Radar, infrared sight, side door, sound equipment | 32–33 |
| Adhesive timed mine, backpack flamethrower, laser scope | 25, 32 |
| Pushing a plant past its top speed | 29–30 |
| Clone and memory-storage service | 28 |
| Ten-wheel trucks and mini-buses, except tires and top speed | 37–39 |
| Car trailers: bodies, hitches, movement, except the refrigerated body and the loss of a first tire | 40–43 |
| Tractors, semi-trailers, long buses, kingpins, ramps | 44–47 |
| Helicopter bodies, plants except top speed, movement, free fall, rotor checks, arcs; seven of the accessories | 48–52 |
| Convertible helicopter body, for cars only | 52 |

## Different

| Entry | Deluxe | Later book | Page |
| --- | --- | --- | --- |
| Phases in a turn | Ten; faster than 100 mph moves 2" in some of them | Five; faster than 50 mph moves 2" in some (Classic p. 7) | 8 |
| Hard braking | D3, D5 and D7 at 20, 25 and 30 mph; more goes straight to the crash table | Starts at 15 mph with D1, reaches D11 at 45 mph (Classic pp. 8–9) | 8 |
| Control table | Handling 3 to −6, up to 200 mph, with other numbers | Handling 7 to −6, up to 300 mph (Classic p. 10) | 9 |
| Top speed in reverse | 20 mph | One fifth of top speed (Classic p. 14) | 10 |
| Crash tables for cars and cycles | Fewer results: no spinout, and a skid costs no speed | Classic pp. 17–18 | 11 |
| Two-shot radar and wire-guided missiles | Heavier, dearer, half as fast; the wire-guided one needs a parked launcher | One shot each (Compendium p. 77) | 15 |
| Tank gun | Six dice | Eight dice (Compendium p. 77) | 15 |
| Target speed penalty | Always the full speed | Often half, by the arcs both vehicles are in (Classic p. 27) | 17 |
| Smoke or paint in the way | −2 a counter | −1 for each half inch (Classic pp. 27, 33) | 17, 20 |
| Catching fire | A flat chance by damage taken; the fire table is optional | The fire table is the rule (Classic pp. 30–31) | 19 |
| Flaming oil | Adds D3 | A D1 hazard that adds D2 (Classic p. 32) | 20 |
| Tripod weapons | A machine gun and a recoilless rifle with their own clips | Any vehicle weapon up to two spaces (Classic p. 46) | 25 |
| Healing | 1 DP a week | 1 DP every two weeks (Classic p. 42) | 27 |
| Prestige | No award for winning an event | +2 (Classic p. 42) | 27 |
| Top speed | Listed for each plant | One formula (Classic p. 51) | 29, 35 |
| Range | A table by speed, 200 power units for every plant | By plant size and a formula (Classic p. 50) | 30 |
| Best handling class | Never above 3 as built, or 5 with the driver's reflexes | No general cap; a subcompact can start at 4 (Classic p. 49) | 10, 30, 35 |
| Repairing fireproof armor | Three times the normal cost | Twice (Classic p. 48) | 31 |
| Rotating rocket rack | One size, vans and larger only | Three sizes (Compendium p. 84) | 31 |
| Antipersonnel charge after use | Half price to replace | No lower price given (Compendium p. 85) | 31 |
| Spoiler and airdam | One price for all; each makes fast maneuvers D1 easier | Priced by the vehicle's armor; one gives +1 handling, both together D1 (Classic p. 59) | 32 |
| Cycle blades on a near miss | About 1 point for each 10 mph | 1 point for each 20 mph (Classic p. 53) | 32 |
| Remote control | Sending set takes no space | 200 lbs and three spaces (Compendium p. 91) | 33 |
| Truck tires | 6, 9, 14 and 18 DP | 8, 12, 18 and 24 DP (Compendium p. 61) | 37 |
| Top speed of truck plants | Always 100 mph | By formula (Compendium p. 61) | 37 |
| Refrigerated car trailer | More expensive, loses less space, loses some load | Compendium p. 58 | 40 |
| Rig crash table | Results from −1 to 12 | Same kinds of result spread up to 19 (Compendium p. 11) | 41 |
| First of a car trailer's paired tires lost | D1 hazard | D2 (Compendium p. 17) | 43 |
| Helicopter top speed | 180 or 200 mph by plant | By formula (Compendium p. 72) | 48 |
| Where a missed bomb lands | Its own rule by height | The grenade rule (Compendium p. 38) | 52 |

## Only here

Critical hits, the second power plant and the light tire chains work only in a world that allows Deluxe (1985). Our
readings of all three are in [rules-sources.md](../rules-sources.md).

| Entry | Needs | Support | Page |
| --- | --- | --- | --- |
| Critical hits can bypass armor or increase damage | Optional world setting and attack resolution | Part. Off by default. Includes vehicle and personal targets. Deluxe doubles flagged structural criticals for buildings and lampposts. Other object kinds retain ordinary damage. | 18 |
| Second power plant, also in a cargo area at extra cost | Two plants on one vehicle and a switch between them | Part: electric plants in cars, pickups, vans, campers and trikes, with the switch, the cargo-area version and an idle plant that can feed the electronics. None in a cycle, an oversized vehicle, a trailer, a boat, a hovercraft or a helicopter | 30 |
| Tire chains | A tire accessory that lowers the ice penalty and removes the snow one | Yes, as light tire chains. The Catalog from Hell's heavier form (p. 89) is a separate part, and a vehicle takes one set of either kind | 32 |
| Luxury seating in a mini-bus | Passenger space (#28); [Truck Stop](truck-stop.md) has it for long buses | Yes: a mini-bus can have it when either book is allowed. Longer buses still need Truck Stop | 38 |
| Quick collision rules | An alternative to the collision procedure we already have. Not worth building | No | 13, 47 |
| Street scenery | Listed with [Sunday Drivers](sunday-drivers.md), which it repeats | Yes | 56 |

Which weapons can make a burning vehicle explode also differs. The [scan audit](../scan-audit.md) compares the lists.
