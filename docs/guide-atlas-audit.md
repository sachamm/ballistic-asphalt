# Guide and road atlas audit

Results for [issue #29](https://github.com/sachamm/ballistic-asphalt/issues/29),
December 25, 2026. This is a list of rules in the owned vehicle guides and road
atlases that Classic (2014) and `main` do not have. Nothing here is built, and
Classic (2014) stays the default wherever a book disagrees with it.

Page numbers are the printed ones. The [scan audit](scan-audit.md) says which PDF
page each one is on.

## What was covered

| Title | Result |
| --- | --- |
| Vehicle Guide 1 (1984) | Audited |
| Vehicle Guide 2 (1987) | Audited |
| Combat Showcase (1987) | Audited |
| Road Atlases 1, 2, 3, 4 and 6 | Audited for Classic rules. The setting and GURPS chapters were searched, not read line by line. |
| Vehicle Guide 3 (1990) | **Not finished.** Every page that opens was read. Printed pp. 12, 13, 24, 25 and 28–32 are missing, the lower halves of 11 and 27 are lost, and 23 is blank. |
| Road Atlases 5 and 7 | **Not started.** We only have publisher previews. |
| Expansion Sets 7 and 8 | **Not started.** We only have publisher previews. |
| The Best of Autoduel Quarterly, volume 1 | **Not started.** We have no file. |

The Compendium, the 2035, 2036, 2038 and 2039 catalogues, Catalog from Hell,
Deluxe, Dueltrack, Truck Stop and the other supplements belong to
[issue #26](https://github.com/sachamm/ballistic-asphalt/issues/26). They were
only used here to spot duplicates.

## How it was checked

- The guides and Combat Showcase were read as extracted text, every page. So was
  every mini-scenario in the five atlases (Atlas 1 pp. 19–31, Atlas 2 pp. 26–29,
  Atlas 3 pp. 44–51, Atlas 4 pp. 48–54, Atlas 6 pp. 45–48), plus Atlas 4's engine
  accessories and vehicles (pp. 46–47) and Atlas 6's truck chapter up to p. 42.
- The remaining atlas pages are travel guide, setting, and GURPS campaigns and
  adventures. They were searched for rule wording: dice, hit rolls, damage,
  hazards, speeds, weights and Car Wars statistics. A rule written without any of
  those words could have been missed.
- Every figure in "Rules found", and every edition difference except the
  windjammer's, was compared with the rendered page. The Classic side of those
  differences comes from the publisher's digital text.
- The duplicates and the expressive material were identified from extracted text
  only. A duplicate means the same item is named in the other book. Its figures
  were not compared, so take them from that book through #26.
- The readable pages of Vehicle Guide 3 hold stock vehicles and one suggestion
  (p. 2, checked on the page): in stock-vehicle arena events, only allow armor to be
  moved between sides, and not on a vehicle with a ram plate. That is a house rule
  for a GM, so it is not passed on.

## Rules found

"Needs" is what the system would have to gain first.

### Terrain

| Rule | Source | Needs | Worth building |
| --- | --- | --- | --- |
| **Slopes change speed.** A graded road adds 5 mph a turn downhill and takes off 5 mph uphill. On a slope of about 45° it is 15 mph. | Atlas 4 p. 48. Dueltrack p. 35 has the same 5 mph rule for a steep road. | A slope direction and grade on terrain Regions | Built from Dueltrack p. 35 (#28): the `slope` Region, with the mph a turn set by the GM |
| **Crossing a steep slope sideways.** A vehicle turned more than 15° away from straight up or down goes to Crash Table 1 at once, and again each time it moves. | Atlas 4 p. 48 | The slope Region above | Yes, as an option |
| **Rolling downhill.** The side that lands takes 3d on open slope or 6d on a steep road, and the vehicle gains 5 mph. On the gentler graded road it takes 6d and loses 15 mph. Rolling down onto that road adds collision damage at the current speed and a loss of 20 mph. | Atlas 4 p. 48 | The slope Region above | Low. It replaces Classic roll damage for one arena. |
| **Dense wet woods.** Vehicles are held to 20 mph and people on foot to half speed. The range penalty is -1 per inch instead of -1 per 4 inches. A shot across the tree line takes -1, then range is counted afresh from the line. | Atlas 3 p. 46 | A vegetation Region and range split at its edge | Yes |
| **Light brush.** No effect on movement. Each full inch of brush in the way is -1 to hit, ignored with radar or infrared. Lasers cannot fire through it. | Atlas 6 p. 46 | The same Region | Yes |
| **Hole in the road.** After each inch of movement partly over a hole, roll one die. The vehicle falls if the roll is lower than the number of quarter-inch squares of hole it covers. | Atlas 1 p. 25 | A hole Region and counter overlap | Yes |
| **Pool or pit edge.** Any overlap needs a control roll, and failing it drops the vehicle in. More than half the counter over the edge is an automatic fall. | Atlas 4 p. 50 | The same Region | Choose this or the rule above |
| **Shootable ceiling.** Each one-inch square is +5 to hit. A single attack of 5 or more points drops debris for one die of damage to everything beneath, including top armor. | Atlas 3 p. 48 | A ceiling on a Region | Low |

### People on foot

| Rule | Source | Needs | Worth building |
| --- | --- | --- | --- |
| **Looking for cover in open ground.** Roll one die: 1–2 nothing, 3–4 gives -1 to be hit, 5 gives -2, 6 gives -4. Moving at half speed adds 1 to the die, quarter speed adds 2. | Atlas 4 p. 54 | An on-foot action and a saved cover modifier | Yes |
| **Holding someone at gunpoint.** An unarmed person must surrender when an attacker who needs 7 or less to hit covers them with a personal weapon for two turns. | Atlas 2 p. 28 | A covering state between two characters | Low. The GM can rule it. |
| **Finding a hidden person at night.** They are spotted within 4 inches by infrared, 2 inches by light-intensifier goggles or a searchlight, and 1 inch otherwise. | Atlas 6 p. 46 | GM-hidden tokens and a distance check | Low |

### Scenario tools

| Rule | Source | Needs | Worth building |
| --- | --- | --- | --- |
| **Endless road.** Roll two dice for the next section: 2–3 sharp right, 4–5 right, 6–8 straight, 9–10 left, 11–12 sharp left. | Atlas 2 p. 27 | Original road tiles and a GM tool | Yes |
| **Oncoming traffic.** For each new section, two dice of 10, 11 or 12 bring one, two or three vehicles. One die then picks each type: compact, mid-size, luxury, van, pickup, tractor-trailer. | Atlas 2 p. 27 | Original civilian vehicles | Yes, with the road tool |
| **Drivers nobody controls.** Two dice each turn: 2–4 speed up 2.5 mph, 5–6 swerve right, 7 brake 10 mph, 8–9 swerve left, 10–11 carry on, 12 abandon the vehicle. | Atlas 4 p. 53 | A GM action on unowned vehicles | Yes |
| **Reinforcement clock.** From 30 seconds after the alarm, roll two dice every ten seconds and add 1 for each ten seconds elapsed. Help arrives on 15 or more. | Atlas 6 p. 46 | A GM timer on the encounter | Yes |
| **Jousting.** Cars pass in separate lanes. A kill scores 50, an accepted surrender 30, leaving the lane costs 2 and each breach of the divider costs 10. | Atlas 1 p. 21 | An event scoreboard | Low, but a good first test of one |
| **Two-team batting match.** Runs for crossing lines, immobilizing vehicles and hitting drivers, with penalty runs. | Atlas 4 pp. 49–50 | An event scoreboard and substitutes | No. Too specialized. |
| **Tag.** Damaging the marked vehicle passes the mark, and leaving the arena while marked wins. | Atlas 3 p. 46 | An event scoreboard | Low |

### Equipment

| Item | Source | Needs | Worth building |
| --- | --- | --- | --- |
| **Cryogenic casualty unit.** $15,000, 150 lb, 4 spaces, 8 DP, holds one body for later revival. | Guide 2 p. 56 | Built (#27), except a revival rule, which the page does not give | Low |
| **Portable bridge.** 15 spaces, 2,000 lb, three quarters of an inch long. No price is given. | Atlas 6 p. 45 | A price decision and gap crossing | Low |
| **Cargo barge.** 4 by 2 inches, 12 armor locations, two 25 DP engines, four turrets, 30 mph. Usable as an example of a very large boat, not as a design to copy. | Atlas 6 p. 45 | Boats, through Boat Wars | After boats |

### Problems in the printed pages

- Atlas 4 p. 53 says to roll one die for uncontrolled drivers, but its results run
  from 2 to 12. The table above assumes two dice.
- Atlas 6 p. 45 gives the barge 50 points of armor per location in the text and 60
  in the diagram.

## Where a book differs from Classic (2014)

Keep Classic in each case. `main` follows it for landing slopes. The other rows
were not checked against `main`.

| Subject | Older book | Classic (2014) |
| --- | --- | --- |
| Trike spaces, light to extra-heavy | 6, 8, 10, 12 (Guide 1 p. 54) | 8, 10, 12, 14 (p. 53) |
| Retractable wheelguards on trikes | Not available (Guide 1 p. 55) | No ban in the p. 57 entry |
| Landing slope | Uphill is 1 easier and downhill 1 harder (Guide 1 p. 60) | Downhill is 1 easier and uphill 1 harder (p. 16) |
| Wheels over a cliff edge | +D3 with one corner over, +D5 with two (Atlas 2 p. 27) | Treated as lost tires, or a control roll (p. 16) |
| Windjammer (truck wind deflector) | Cannot share a truck with a turret (Atlas 6 p. 40, text only) | Not in Classic. The Compendium allows the turret but blocks its front arc. |

## Duplicates

These need no further audit here.

| Material | Already in |
| --- | --- |
| Trike design, arcs and targeting (Guide 1 pp. 54–57) | Classic pp. 26–27 and 53–54 |
| Off-road driving, terrain, tires, suspension, brush blade and jumping (Guide 1 pp. 58–60) | Classic pp. 15–16 and 57 |
| Changing a stock vehicle (Guide 1 p. 61, Guide 2 p. 32) | Classic p. 60 |
| Missed shots carrying on to another target at -2 (Atlas 4 p. 50) | Classic p. 37. Not built yet, see below. |
| Equipment and ammunition lists (Guide 1 pp. 62–63, Guide 2 pp. 32–33) | Compendium and catalogues |
| Laser-reactive web, solar panel, glowing paint, TDX mines (Combat Showcase pp. 15, 21, 29, 55) | Compendium or Catalog from Hell |
| Ten-wheel trucks, mini-buses, wind deflector (Atlas 6 pp. 40–42) | Compendium |
| Cargo safe, fake weapons, second set of driver controls (Atlas 6 pp. 43–44) | Catalog from Hell |
| Gasoline engines, fuel tanks, nitrous oxide and turbochargers (Atlas 4 pp. 41–46, written for GURPS) | Dueltrack |
| Helicopters and hang gliders (Atlas 1 pp. 42–46, written for GURPS) | Compendium |

## Not suitable as content

- **Stock vehicles.** Nearly all of the three guides and Combat Showcase, and the
  vehicles in Atlases 1, 2, 3, 4 and 6. Changing the name of one does not make an
  original design. That includes the trailer that carries and controls four
  remote trikes (Guide 2 pp. 58–59): the idea combines existing parts, and an
  original example can be built once remote control and trailers work.
- **Scenarios, arenas and maps.** The stories, forces, layouts and names in the
  atlas mini-scenarios. Only the general rules in the tables above are useful.
- **Travel guide and setting.** City entries, gangs, organizations, laws and
  history in every atlas.
- **GURPS material.** Character statistics, skill rolls, vehicle conversions and
  the long adventures. Converting these would mean inventing Classic values.
- **One-off scenario effects.** For example the simulated arena in Atlas 1
  (pp. 27–29) and the combat drug in Atlas 2 (p. 46).

## Where the work goes

In suggested order:

1. **Missed shots, Classic p. 37:** a base rule that is still outstanding, so it
   comes before anything optional. Handed to
   [issue #37](https://github.com/sachamm/ballistic-asphalt/issues/37).
2. **Looking for cover:** [issue #15](https://github.com/sachamm/ballistic-asphalt/issues/15). Built as an optional
   rule; see "Looking for cover in open ground" in [rules-sources.md](rules-sources.md).
3. **Endless road, traffic, uncontrolled drivers, reinforcements, woods, brush,
   holes, ceilings and event scoring:** [issue #311](https://github.com/sachamm/ballistic-asphalt/issues/311),
   opened because no other issue fits.
4. **Slopes, portable bridge and barge:** [issue #28](https://github.com/sachamm/ballistic-asphalt/issues/28).
5. **Cryogenic unit:** [issue #27](https://github.com/sachamm/ballistic-asphalt/issues/27).
6. **Missing books and pages:** [issue #24](https://github.com/sachamm/ballistic-asphalt/issues/24).

Holding someone at gunpoint, finding a hidden person and the batting match are
recorded only and not passed on.

Issue #29 stays open until the titles marked "Not finished" and "Not started" can
be read.
