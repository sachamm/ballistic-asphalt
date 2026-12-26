# Rule sources and provenance

Equipment names follow [the naming rule](licensing.md#names-shown-to-players). Sections written before 2026-12-26
use the names of their time, such as "mine layer" for today's "mine dropper". The preset key in
`module/data/equipment.mjs` or `module/data/personal-equipment.mjs` identifies an entry and does not change.

## Stealth equipment on land vehicles

Compendium, second edition (1990), p. 92. The car fitting costs $6,000 and weighs 150 lb. Cycles and trikes
use the $3,000, 75 lb set. Each takes one space. A vehicle can use one working set on its own body. A set
in cargo does nothing. Buses and trucks are oversized and cannot use it. The aircraft and hovercraft set
waits for those vehicles.

The driver can switch stealth during an encounter. The page gives no firing action or delay for the switch.
We require the vehicle to slow to its reduced limit before engaging, including the reverse limit. Switching
does not change the speed on the counter. Apply the factor of one half to the final top speed and
acceleration, after gearing and temporary boosts. The normal 2.5 mph steps still apply, so a limit below
one step allows no powered increase. Walking a cycle backward uses the rider's effort.

The sheet gives the drive's two-inch hearing range and the barrier rule. A ground control report gives
the separate range for tire noise in inches from the total difficulty. Apply one reduction for anti-lock
braking even on dry pavement, as in the page's 25 mph stop. This changes only the hearing range. The
handling check keeps Classic's reduction for adverse conditions. The table judges who hears each sound.
The system does not hide tokens or change Foundry vision or audio.

See `tests/stealth.test.mjs` for installation, driver control, boosts, braking and maneuver reports.

## Timed firing switch

Compendium, second edition (1990), p. 92, weapon timer. The switch costs $350 with zero weight and
space. Setting it uses the chosen crew member's firing action. As with other small devices without
a printed damage rating, the system uses one point to track whether the switch works.

The sheet uses encounter time. Pick a turn and phase (including the current phase), or a delay
in phases from now. Five phases give one full turn. A switch controls one weapon at a time. Setting
it puts the weapon on automatic immediately, reserving it against hand fire and manual feed changes.
Stop auto cancels the program using the normal firing action. A fresh encounter clears old programs.

The time is the first eligible phase end. Direct fire still runs in phase 5. A dropper fires on
movement phases or in phase 5 at rest. No extra shot occurs at activation. Separate targeting sensors
and computer gunner orders keep their own triggers and share the weapon's firing limit. Only shots
from the timed schedule count toward its program. A spent shot counts even on a miss or an empty
line. A skipped phase or a shot refused on recheck costs nothing. A disabled switch suspends the
schedule. A counted run ends on the specified shot or when empty, whichever happens first. An
open-ended run uses all programmed feeds. Another trigger spending the last round also frees the
switch. A disposable rocket pod empties in one shot. For a laser, the last shot is the one leaving too little
power for another. See `tests/weapon-timer.test.mjs`.

## Fake weapon

Compendium, second edition (1990), p. 86. The $100, 20 lb fitting takes no space. It has the installed/disabled
status used for similar fittings without a listed DP value. It cannot fire. Choose the class to imitate and
the facing on the Item before building. A turret position requires an installed turret. The fake turret
on p. 83 has separate rules and is still outstanding.

At more than one inch a working imitation adds to the count of matching ports. The owner and GM can see
which are fake. A nearby viewer sees the number of fakes in each group, without learning the real weapon
names. Cargo and lowered pop-up turrets hide both kinds of port. This is a sheet display rule. Foundry
still sends the underlying records to clients with access to the vehicle.

For the one-inch limit we use the shortest edge-to-edge gap from a visible vehicle or person the viewer
owns, including elevation, on the same scene level. A visible target and observer are required. Recognition
follows current positions and is not saved as a discovery. Tests in `weapon-concealment.test.mjs`,
`weapon-declaration.test.mjs` and `compendium-weapons.test.mjs` check both sides of the boundary, matching
ports, visibility, mounting and refusal to fire.

## Variable rocket pod

Compendium, second edition (1990), pp. 34 and 77. The table on p. 34 gives the two-inch burst and settles
the price discrepancy on p. 77. At $35 each, 30 rockets add $1,050 and 225 lb to the empty pod. That matches
both the loaded pod ($3,050, 425 lb) and a full spare magazine ($1,100, 240 lb).

Declare one to six rockets from one magazine. Enter the first count for the usual target or ground square.
Under **Split across targets**, give each further vehicle or person a count in firing order. Extra groups
aim at the body or person, using the facing seen from the firer. All lines must fit one firing arc, even
from a turret. A split clears the pod's sustained aim. One crew action covers the whole declaration.

Subtract the number already launched from each rocket's roll, even after changing targets. A miss that
continues to another target keeps that deduction. Ground misses scatter individually. Each hit deals its
own die of damage. Only the disposable pod combines control rolls and loses rockets when damaged.

For laser guidance (pp. 77 and 83), aim a tuned laser in a link with one guided variable pod. We count the
laser as firing once, spending power and dealing its own damage only on the first shot. Check its aim again
for each later rocket with the growing deduction. Only a rocket with a beam on its target rolls for guidance,
still needing an unmodified 4 on two dice. Other links, automatic fire and sweeps use one rocket.

Tests for #658 in `pod-salvo.test.mjs` cover split fire, guidance and interrupted saves. See also
`compendium-weapons.test.mjs`, `ground-burst.test.mjs`, `missed-shots.test.mjs` and `sheet-lifecycle.test.mjs`.

## Weapons that make a burning vehicle explode

Classic (2014) p. 30 names them: any flamethrower, flaming oil jet, rocket or missile weapon, or anti-tank gun. The
presets in `module/data/equipment.mjs` now follow that list. The mine layers (with their remote and dual-trigger
variants) and the vehicle grenade launcher were marked `explosive` before and no longer are; p. 31 and the weapon
entries on pp. 55–56 do not add them. Found by the [scan audit](scan-audit.md) (#25, 2026-12-24).

This changes newly installed weapons only. A weapon already on a vehicle keeps its saved flag until a GM clears
the **explosive** box on its Item sheet. `tests/equipment.test.mjs` checks the full list.

## Terrain-region detection and water/ditch/debris/obstacle rules, December 14, 2026

A bounded pure-rules slice in `module/rules/terrain.mjs` (tested in
`tests/terrain.test.mjs`) implements selected Classic (2014) mechanics from
printed/PDF pp. 22–24 and p. 37 using the recorded PDF SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`:

- Swept terrain-region contact detection (`detectTerrainRegions`,
  `polygonsOverlapInterior`, `polygonsIntersect`, `pointInPolygon`,
  `regionPolygon`) across rectangles, oriented boxes and simple convex or
  concave polygons, using positive-area interior overlap, conservative
  swept-interval subdivision (accounting for both translation and rotational
  arc sagitta) and earliest-contact ordering.
- Debris and loose-obstacle contact/generation (pp. 22–23): `1d6 - 3` tire
  damage floored at zero, D1 once-per-phase debris cap (no re-trigger when
  starting on debris), D3 per distinct obstacle entered, 10+ phase damage for
  debris versus 20+ damage / whole-wheel loss / metal-armor loss for obstacles,
  and rear placement for top/underbody hits.
- Fixed-obstacle impact (p. 22): reciprocal damage capped at remaining object
  DP, stopping on unbroken head-on contact and continuing at supplied
  post-breach speed or sliding on unbroken sideswipes.
- Ditch crossing (p. 24): `< 2 ft` (D3 at `<= 20 mph`, D1 above), `2–4 ft`
  (fall-in below 20 mph, D3 at `25–40 mph`, D1 at `45+ mph`), and `> 4 ft`
  ramp/traverse warning. The speeds p. 24 leaves open on a 2–4 ft ditch, and a
  ditch over 4 ft without a ramp, follow Sacha's ruling of 2026-12-24 (see
  "Ditch crossing: Sacha's ruling" below); `ditchCrossingResult` no longer
  returns an adjudicate or ramp-or-traverse outcome.
- Water travel, submerged tire targeting and dropped weapons in water (p. 24):
  1.5 ft / 3 ft off-road suspension depth limits with non-damaging stall beyond
  the limit, D2 hazard above 0.5 ft, 5 mph per half-foot speed loss per turn
  (counting only depth above 1.5 ft for off-road suspension), D3 maneuver cap
  with no added maneuver difficulty, `-2` tire targeting above 0.5 ft and no
  tire targeting above 1 ft, and ineffective/dispersed oil versus hidden
  mines/spikes. Only whole half feet of the effective depth count (Sacha's
  ruling of December 24, 2026; see Water travel).
- Rubble vehicle-entry blocking (p. 37) surfaced in `evaluateTerrainContacts`.

Unresolved contracts from [the worksheet](classic-procedures.json) remain open,
including concurrent damage aggregation and family-specific exceptions. (The
uncovered 2–4 ft ditch speeds and repeat entries into the same Region were
settled by Sacha's rulings of 2026-12-24, below.)

### Ditch crossing: Sacha's ruling, December 24, 2026 (Issue #13)

Classic p. 24 leaves three ditch cases open. Sacha answered them on #13 on
2026-12-24 ("1 fall in; 2 d3; fall in"):

1. **2–4 ft wide, 20 to under 25 mph: the vehicle falls in.** With the printed
   rule, everything under 25 mph at a 2–4 ft ditch falls in. (The coordinator
   had recommended a D3 crossing here; Sacha chose the fall.)
2. **2–4 ft wide, over 40 to under 45 mph: crossed with a D3 hazard.** So the
   D3 band runs from 25 mph to under 45 mph, and D1 starts at 45 mph.
3. **Over 4 ft wide with no ramp: the vehicle falls in**, hitting the far wall
   at its current speed. Sacha's earlier rulings on the far wall (it does not
   break) and on the vehicle stopping there apply, as for any ditch fall.

Unchanged: under 2 ft (D3 at 20 mph or less, D1 above), and a ditch over 4 ft
with a ramp (the crossing is a jump).

How it is built: `ditchCrossingResult` (`module/rules/terrain.mjs`) returns
only `cross`, `fall-in` and `jump-required`. The adjudicate and
ramp-or-traverse outcomes, their halt codes and report lines, and the
`requiresRamp` field are removed. Movement stops at a ditch it falls into and
reports the fall, and the GM `ditchFall` command and its preview accept every
falling case, widths over 4 ft included. Tests: `tests/terrain.test.mjs`,
`tests/terrain-regions.test.mjs`, `tests/ditch-fall.test.mjs` and
`tests/obstacle-preview.test.mjs`.

**Wide dry gullies (the coordinator's reading).** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.* P. 24 also
lets a vehicle cross a very wide gully with no water in it by descending into it
and climbing out the far side. Such a gully is not marked as a ditch Region: a ditch
Region always means the crossing rule above. The GM leaves the gully untagged,
or marks its sides with other terrain as fits the scene. The terrain form's
ditch fields say so. There is no new Region kind for it.

### Repeat entries: Sacha's ruling, December 24, 2026 (Issue #13)

Classic pp. 22–24 do not say what happens when a vehicle touches the same
obstacle, debris, water or ditch twice in one phase. Asked, Sacha answered
"each one counts once per phase". The option put to Sacha: a second touch of
the same obstacle, debris, water or ditch does nothing and the move carries on;
the same goes for one the car was already on when the phase began; two
different obstacles still count separately.

How it is built (implementation choices). *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- `terrainEventResolver` (`module/rules/terrain-scene.mjs`) takes the Region
  ids already met this phase. An entry into one of them, or a second entry in
  the same move, returns nothing: no effect, no note, no stop. The re-entry
  notes and their halt are removed.
- Debris keeps its own rule as well: one debris hit per phase in total,
  whichever debris it is (`terrainDebrisPhase`).
- The ids are saved per phase in the vehicle's `turnState.terrainCounted`
  (`{phase, ids}`), so the rule holds across several moves in one phase (a
  vehicle can split its phase's movement into more than one move). A move adds
  the Regions under the counter as it begins, which is how a Region the car
  was on when the phase began is counted, and each Region it reaches. The
  record is written before a counted event's effects and again after the
  move's terrain events, each time read back; a save that is not confirmed is
  reported for the GM once, at the end of the move, and does not stop the move.
  If the move's terrain effects fail part-way, the record is saved again and an
  unconfirmed save is sent to the GM as a notice, so it is not lost with the
  error (#284 review). A record from another phase is ignored.
- `turnState` is a free-form `ObjectField` in the vehicle data model
  (`module/data-models/records.mjs`), not a `SchemaField`. Foundry v14's
  `ObjectField` cleaning keeps every key of a plain object, so
  `turnState.terrainCounted` survives cleaning like the other turn-state keys
  (`crash`, `special`). The tests run without Foundry's data models, so no
  test loads the real model; this is checked against Foundry's `fields.mjs`.
- The ids are deduplicated before saving.
- A crash movement that skips the terrain walk (a roll or a vault, which only
  checks for fixed obstacles) still adds the Regions under the counter where it
  began. A later move that phase therefore does not count them again. Jumps and
  falls keep the landing as a fresh contact (below).
- Continuous effects are unchanged: water speed loss at the end of the turn
  and drowning are not entries. A different water Region (a deeper one, say)
  is a different Region and resolves on entry.
- A jump landing keeps Sacha's confirmation of 2026-12-23 (#206): the ground
  under the landing is a fresh contact, so a landing does not skip a Region
  met earlier that phase. What it reaches is added to the phase's record.
- A Region under the counter as a move begins is taken as already met, even
  when the counter was put there by hand between moves rather than by a move.

The coordinator's decisions on #279's review (2026-12-24): keep the jump landing
as a fresh contact, keep a counter placed by hand as already having met what is
under it, and leave the `docs/classic-procedures.json` worksheet as it is.

Tests: the "once per phase" cases at the end of `tests/terrain-regions.test.mjs`
and the rewritten re-entry cases there.

### Scene Region wiring, December 20, 2026

`module/rules/terrain-scene.mjs` converts saved Foundry v14 Region source data
into rule regions. One unrotated, top-left-anchored, pixel-sized rectangle or one
absolute-point polygon is read from its saved data. The shape model was checked
against the installed 14.371 `common/data/data.mjs`.

**Other Region shapes (December 24, 2026, at the coordinator's request).** Any
other Region (rotated, anchored or grid-based rectangles, circles, ellipses,
cones, rings, lines, emanations, several shapes, holes) is read through
Foundry's own outline: the client `RegionDocument.polygonTree` (14.371
`client/documents/region.mjs` and `client/data/polygon-tree.mjs`), which
converts every shape with the scene grid, unions the shapes and cuts the holes
out, as Foundry itself tests tokens against the Region (`regionOutline` in
`module/services/terrain-regions.mjs`, `regionPoints` in
`module/rules/terrain-scene.mjs`).
- Such a Region is read when its outline is one area with no holes, so two
  overlapping shapes, or a hole that only notches an edge, are read too. The
  outline is one simple polygon, which every reader already handles: terrain
  contact during movement, `waterUnder`, `dryCells` and `waterSubmerges`,
  tire water, surfaces, rubble for vehicles and pedestrians, fixed obstacles,
  ditch falls, grenade blasts against obstacles and debris placement.
  Curves follow Foundry's polygon, to its 1/100 pixel precision.
- A Region that makes two or more separate areas, or has a hole inside it, is
  still reported, with the number of areas and holes, and so is one whose
  outline cannot be read (no client polygon tree). A Region restricted by
  walls (Foundry's movement restriction) is read only from a plain saved
  rectangle or polygon, because its clipped outline depends on the walls; any
  other shape on it is reported with that reason.
- The GM terrain form and `configureTerrainRegion` admit exactly what
  movement reads, through the same outline.
- An obstacle read through its outline is met and struck like any other, but
  cannot be picked up: a put-down recreates only a plain rectangle or
  polygon, and the refusal says so.

`terrainEventCandidates` turns contacts into ordered terrain event
candidates and `terrainEventResolver` settles each one as it is reached;
`processZones` resolves them with road-field events after vehicle movement
through `module/services/terrain-regions.mjs` (tests: `tests/terrain-regions.test.mjs`). The
following are automated from the same Classic pp. 22–24 text:

- Debris (p. 22): every tire takes `1d6 − 3` and the hit is a D1 hazard. A
  vehicle is hit at most once per phase, recorded as
  `turnState.terrainDebrisPhase`. Starting on debris does not hit it.
- Obstacles (p. 23): the same tire damage and a D3 hazard for each obstacle
  entered.
- Water (p. 24): a D2 hazard when the vehicle hits water deeper than 1/2 ft.
- Ditches (p. 24): the crossing hazard by width and speed.

Regions are skipped when their saved elevation range (matching the 14.371
`RegionDocument._testElevation` bounds) or scene levels exclude the token's
saved elevation and level.

**Road-field levels (Sacha's decision, December 23, 2026; Issue #204).** A
dropped road field affects only counters on its own scene level. This covers
every road field: mines (contact, remote-only and dual-trigger, ordinary and
reinforced), spikes, oil, burning oil, smoke and paint.

- A newly laid field records the laying counter's level in the Drawing's
  native `levels` set (Foundry v14). A spike counter placed by a projected-spike
  shot records the firer's level.
- Crossing and proximity contact, the oil and burning oil under a vehicle,
  pedestrian oil, spikes and paint, every mine blast (tires, underbody and the
  pedestrian burst, by contact or by remote control) reach only counters on
  the field's level. Smoke, paint and burning-oil clouds on any line (fire,
  grenade flights and searchlight beams) are traced in 3D instead (see "Lines
  of fire through clouds" below). A vehicle on another level does not cover a pedestrian
  from a mine burst.
- A field saved before levels were recorded has an empty `levels` set and
  keeps affecting every level, as Foundry itself treats a Drawing with no
  levels. The rule is `fieldReachesLevel` in `module/rules/field-levels.mjs`.
- Grenade clouds and blasts follow the same rule under Issue #206 (see Grenade
  blast levels). Terrain Regions and obstacles met by movement are outside this
  decision.

Tests: `tests/road-field-levels.test.mjs`.

**Lines of fire through clouds (Sacha's decision, December 23, 2026; Issue
#225).** A shot checked against smoke, paint or burning-oil clouds follows
its line of fire in 3D, and a cloud matters only where that line actually
passes through it. This replaces the earlier reading (Issue #210) that
counted every cloud on the firer's level and none on any other.

Classic gives no heights for weapons or clouds. Sacha first confirmed house
values of 3 ft for a vehicle's body and 5 ft for a turret, on every vehicle.
**On December 25, 2026 Sacha replaced them with heights by body** (#37; see
"Vehicle heights by body" below). The values now are:

- A weapon fires from above its counter's own elevation: half its vehicle's
  height for a body-mounted weapon, the vehicle's roof for a turret weapon,
  and 5 ft for a pedestrian's weapon. A hand weapon or tripod fired from
  inside a vehicle uses half that vehicle's height.
- The point aimed at sits at the same heights for its target: half the
  vehicle's height (its roof when its turret is targeted), 5 ft on a
  pedestrian, and the firer's own elevation for a ground square.
- Every cloud, whatever its kind, fills its footprint from the floor of the
  level it was laid on (`Level.elevation.bottom`) up to 10 ft above that
  floor. A cloud with no recorded level, or recorded on every level of a
  scene with more than one, starts at elevation 0; on a one-level scene it
  keeps that level's floor. A level the scene no longer has counts as floor 0.

The counter's elevation is read as saved, so the GM's elevation edits count.
Every in-cloud length becomes its half-inch steps through one rule,
`cloudSteps` in `module/rules/combat.mjs`, which the visibility penalty and the
infrared beam reduction share. A length within 1e-9 in of a step boundary
counts as that step, so floating-point noise (a line measuring
1.0000000000000002 in, Issue #231) gives the same penalty as an exact inch.
No penalty value changes.
Only the stretch of the line inside a cloud's footprint and between its floor
and top is measured, by its ground distance, as the flat check did. Counters
on the same level stay below the 10 ft top, so shots between them measure
exactly as before. A counter whose elevation was left below its level's floor
is measured from where it actually sits.

This covers aimed vehicle weapons (and beam weapons blocked by a cloud), area
sweeps, hand weapons and tripods. Since Issue #229 it also covers grenade
throws and launches and searchlight beams, so every line through a cloud
follows one rule:

- A grenade is thrown or launched from the firer heights above: 5 ft for a
  pedestrian's throw or a hand-held launcher, half the vehicle's height for a
  throw from inside one, and a vehicle launcher's mount height (half the
  vehicle's height, or its roof in a turret).
  Its line ends at the target square, taken at the firer's own elevation.
- A searchlight shines from its mount height. Lamps record no mount, so a
  searchlight uses half the vehicle's height unless it is recorded as
  turret-mounted.
  The beam ends at the target's point, and the smoke-only check that refuses
  blinding through smoke uses the same 3D line.

The geometry is `cloudLineDistance`,
`cloudVolumes`, `firingHeight` and `targetHeight` in
`module/rules/cloud-lines.mjs`; the scene reads are in
`module/services/cloud-lines.mjs`. One volley's cloud volumes are read once
per scene and grid scale, no longer per firer level. Tests:
`tests/cloud-lines.test.mjs` and, for grenades and searchlights,
`tests/cloud-lines-grenades-searchlights.test.mjs`.

**Chronological zone resolution.** `processZones` resolves every zone event of
a move in one path-ordered loop. Events are terrain Region entries, re-entries
included, rubble or fixed-obstacle touches, and contacts with the system's
Drawing road fields (mines, spikes, oil, smoke, paint).

- **Positions:** each event has an exact entry position, a fractional index into
  the 0.05 in sampled path (`sampleMovementPath`). Terrain entries and
  re-entries come from `detectTerrainRegions`' earliest-contact search
  (`entryPoints`). Road-field contacts come from `firstContact`, which scans
  between samples and bisects to the boundary. Neither is rounded to a sample.
- **Ordering:** events resolve strictly by position, one at a time. Terrain
  state changes only when the loop reaches an event: debris counts once per
  phase from the first debris hit actually resolved, so debris beyond a stop
  neither suppresses earlier events nor is dropped from the report.
- **Tie rule (confirmed ruling, Sacha, 2026-12-20; recorded on #13):** at the
  same position, terrain events resolve before road fields. Terrain events
  then keep scene Region order, and road fields keep scene Drawing order.
  Positions within 0.004 samples (0.0002 in) of each other count as the same
  position. That is inside the precision of both contact searches, so a
  Region and a road field that share an edge always tie. One helper applies
  it everywhere: ordering events, ordering terrain on its own, and deciding
  whether a spikes or mine proximity contact comes before a stop. A proximity
  edge tied with a terrain stop is therefore not reached. This is a settled
  project ruling, not an open interpretation. Change it only on new source
  evidence.
- **Spikes and mines:** direct contact is preferred over a proximity (1/4 in)
  contact, but only where the vehicle actually gets that far. Terrain stops
  depend only on geometry, speed and suspension, so the first one is known
  before anything resolves. A field reached by proximity before it, with its
  direct contact at or beyond it, is an adjacent contact at its proximity
  position and resolves in path order like any other event. A loss of control
  cannot be known in advance. When one cuts off a direct contact, fields
  already reached by proximity resolve as adjacent contacts just after the
  event that cost control, in path order, up to the first one that also costs
  control; the rest are reported and not applied. Moving past a blocker never removes
  an effect met before it.
- **Stops:** the move stops being automated at the first event that stops or
  could stop the vehicle: rubble, a fixed obstacle, drowning out, any ditch
  result other than a crossing. (Until Sacha's ruling of 2026-12-24, a repeat
  entry into water or a ditch also stopped it; a repeat now has no effect, see
  Repeat entries.) Automation also stops once an event costs the vehicle control: a
  failed or forced control check, or a forced wheel-loss crash. That crash
  result begins at that point. Every later event, terrain or road field, is
  reported for the GM and not applied, so mines are not set off and nothing
  changes. A road field at exactly the stop's position comes after it under
  the tie policy.
- **Where effects are read:** each event's effects, including direct hazards,
  tire damage and the tire-loss hazards that follow, underbody hazards and
  crash headings, resolve at that event's own entry pose. `applyControl` reads
  oil at the supplied `at` pose, never the saved final pose. A mine detonates
  at its entry pose, which is also where its 1 in tire check is measured. The
  vehicle's selected road conditions are actor settings, not a position, and
  still apply. Field occupancy is recorded where automation stopped (the
  terrain stop or the loss-of-control event), or at the end of the move.
- **Repeat entries (Sacha's ruling, 2026-12-24):** each debris, obstacle,
  water or ditch Region counts once per phase; see "Repeat entries: Sacha's
  ruling" above. A repeat has no effect, no GM note and no stop. Debris stays
  at one hit per phase in total. After a stop, each Region not yet met is
  listed once, and debris that can no longer hit this phase is not listed. A road field the vehicle already
  occupied is not an event, unless burning oil is due to burn again.

Hazards use the ordinary control workflow, so road conditions still modify them
(Classic pp. 15, 23). Falling into a ditch, ramp jumps over wide ditches, rubble blocking and fixed-obstacle collisions are reported
for the GM, not applied. Drowning out is now applied; see the Drowning out section. Fixed-obstacle collisions,
ditch falls and rubble collisions are now resolved by GM commands, and planned moves into rubble are refused; see
the Fixed-object collisions, Ditch falls and Vehicles and rubble sections. Re-entering a Region already met this phase
has no effect (Sacha's ruling of 2026-12-24, "Repeat entries: Sacha's ruling" above).
Pedestrian terrain effects are built: rubble under #13 (see Pedestrians in
rubble) and water and ditches under #278. Live Foundry v14 verification is not
done; its checks are listed under #186. The GM Region terrain form (`module/sheets/terrain-region-config.mjs`,
December 21, 2026) adds no rules: it saves through `configureTerrainRegion`,
whose admission (`terrainTagAdmission`) is the same conversion the movement
engine applies, so the form cannot store a tag movement would ignore.

### Surface Regions, December 21, 2026

Classic p. 15 lists the road conditions that modify maneuvers and hazards.
Gravel adds D1 to both, and off-road adds D1 to maneuvers. Classic p. 23 gives
the off-road handling-class reduction by vehicle family (cycle −2, trike −1,
car −3; none with off-road suspension) and the off-road crash-table modifier.
`module/rules/conditions.mjs` already implemented these for a surface the GM
chooses. Surface Regions now choose it from the scene:

- `surfaceAtPoint` (`module/rules/terrain-scene.mjs`) returns the surface
  under a point, and `conditionsChange` (`module/rules/conditions.mjs`)
  returns the record change. Handling class and handling status move by the
  off-road difference, and handling status keeps its −6 floor. The GM
  conditions action uses the same helper.
- `settleSurfaceRegion` (`module/services/terrain-regions.mjs`) runs after a
  vehicle move, a crash movement and a bootlegger or T-stop step. It writes
  through `writeRoadConditions`. That function takes one snapshot of every
  field the change derives from (conditions, handling class and status, and
  the design fields the off-road rule reads), compares it immediately before
  the write. Afterwards it reads the whole record back, which must equal the
  snapshot with only the written fields changed. A rejected write counts as
  unconfirmed, so the already-committed move still finishes. If any check
  fails, the GM action refuses with the same explanation as the move result.
  The surface is reported as unchanged only when the read-back record still
  equals the snapshot. A partial write, or a field changed by someone else
  during the write, is reported as needing review, never as unchanged. The
  read-back decides, whatever the update call returned or threw. An unreadable
  record, or any other unexpected settlement failure, becomes a note for the
  GM instead of interrupting the committed move. A failed equipment-handling
  refresh after a saved surface is also reported rather than thrown. The
  surface is read under the saved counter, and it is left unchanged when that
  counter is more than 0.01 in from where the move (or a roll or vault crash
  step) should have ended.
- Terrain Regions' saved shapes and flags are part of the movement scene read
  set, so a Region edit during move preparation refuses the move.

The interpretations first flagged here on #13 ("centre point", "surface
after the maneuver" and "kept when unsure") are replaced by Sacha's ruling of
2026-12-23 (#245), described in the next section.

- **Road shoulder surface (Classic 2014, p. 6; issue #583).** A map maker can
  treat a road's shoulder as plain pavement (`paved`), as a surface that adds
  D1 to maneuvers only (`shoulder`), or as off-road ground (`offroad`).
  `shoulder` adds D1 to maneuvers (including rapid braking, Classic p. 8, which
  likewise adds D1 on `offroad` and is not eased by ABS since ABS eases only
  rain, snow, ice, oil and gravel per p. 59), never to straight moves or
  hazards, and has no handling-class loss, off-road wear, crash-table modifier
  or firing penalty. Under the whole-counter surface rule (#245) it sits
  between `paved` and `gravel` in `SURFACE_KINDS`, and wheels split between
  pavement and shoulder count as straddling (+D1 to maneuvers).

Tests: `tests/terrain-surfaces.test.mjs`, `tests/surface-footprint.test.mjs`, `tests/conditions.test.mjs` and the Region cases in
`tests/movement-scene-inputs.test.mjs`.

### Surfaces under the whole counter, December 23, 2026 (Issue #245)

Classic (2014) has no rule for a vehicle on two surfaces at once (p. 23
covers off-road driving, p. 6 the optional shoulders). Sacha ruled on
2026-12-23, as a house rule:

- **Any part counts, and the worst surface wins.** A vehicle is on the worst
  surface under any part of its counter. Off-road is worse than gravel, gravel
  is worse than road shoulder, and road shoulder is worse than paved.
  Overlapping surface Regions of different kinds no longer stop automation:
  the worst applies.
- **Straddling adds +D1, once.** When the vehicle's wheels are on different
  surfaces, its maneuvers take one extra +D1, however many surfaces are
  involved. Like off-road's own +D1 (p. 23), it never applies to straight
  movement or to hazards.
- **Wheels are at the counter's corners.** A car or six-wheeler has four
  wheel points, at the corners. A trike has three: the single wheel at the
  centre of its end (the front, or the rear on a reversed trike) and the pair
  at the corners of the other end. A cycle has two, at the front and rear
  centres.
- **The move uses the surface it crosses onto.** A maneuver's control roll
  uses the worst surface under any part of the counter anywhere along its
  path. It takes the straddle +D1 if the wheel points are on different
  surfaces at any point along it. A bend from road onto a field therefore
  takes both the off-road +D1 and the straddle +D1. After the move, the
  recorded surface is the worst under the counter where it ends, and the
  record notes whether it ends straddling (the record sheet shows it).
- **Unmarked ground follows the scene.** The GM sets "unmarked ground is" to
  road or off-road in the scene's configuration, saved as the scene flag
  `unmarkedGround`. Ground that no surface Region covers takes that surface.
  This replaces keeping the last surface and telling the GM. With no setting,
  unmarked ground is road.

How it is built:

- `module/rules/surface-footprint.mjs` holds the pure rules: the wheel points
  per body type, the surface under a counter, the surface along a path, and
  the straddle difficulty.
- `planVehicleMove` works the surface out along the move's swept path. The
  move's maneuver difficulty then uses that surface and the straddle +D1. The
  scene setting, like the Regions, is part of the movement read set, so
  changing it during move preparation refuses the move.
- `settleSurfaceRegion` records the surface and the straddle under the saved
  counter, with the same checked write and read-back as before. It still
  leaves the surface to the GM when automation stopped earlier in the move, or
  when the saved counter is not where the move ended.
- A recorded straddle is cleared wherever the system does not settle the
  surface: on a scene without surface rules, when the surface is left to the
  GM or not confirmed saved, and when the GM sets the road conditions.

Sacha's rulings of 2026-12-24 on the readings put to them (#245): readings 1–3
below are confirmed as built, and reading 4 is replaced ("option a").

- **Scenes without surface rules (confirmed).** A scene with no surface
  Regions and no unmarked-ground setting keeps the GM's recorded surface, as
  before. The road default applies once a scene has a surface Region, unless
  the scene is set to off-road, so older scenes with hand-set surfaces are not
  reset.
- **Interior overlap and sample points (confirmed).** A Region counts when it
  overlaps the counter's interior. A Region that only meets the counter's edge
  does not count, as edge-to-edge contact counts for nothing elsewhere in the
  terrain rules. Unmarked ground is found by testing 15 points spread over the
  counter (its corners, edge midpoints, quarter points and centre), so a
  sliver of unmarked ground between those points can be missed.
- **In flight (confirmed).** A counter in flight is off the ground and uses no
  surface.
- **Hazards where they happen (ruled, "option a").** Sacha: "A hazard uses the
  worst surface under the car at the point where it happens. Oil already works
  from that point." (Replaced: hazards met during a move used the recorded
  surface.)

The maneuver check (Sacha's ruling of 2026-12-23): the move that crosses onto a
worse surface already counts as being on it. So the maneuver control check for
that move uses the worst surface along the move for its difficulty and also for
its handling. That means the off-road handling difference (p. 23), including
the loss of the radial-tire bonus, and the off-road crash-table modifier. The
recorded surface still changes only after the move, and the handling class and
handling status change with it then. The handling status saved by the check is
measured against the recorded surface, so the off-road difference is not
counted twice.

The coordinator's readings of the hazard ruling, as built (2026-12-24). *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- A hazard uses the same surface calculation as the maneuver check: gravel
  adds +D1 to the hazard, off-road adds no level but brings its handling
  difference and crash-table modifier, and nothing is counted twice when the
  recorded surface changes at the end of the move.
- The straddle +D1 never applies to a hazard.
- The point is the hazard's exact entry pose (the worst surface under the
  whole counter there, read by `surfaceReader` in
  `module/services/terrain-regions.mjs`).
- A scene without surface rules keeps the recorded surface, and so does a
  hazard outside a move (a hit, a tire loss between moves).

My choices. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
The edge-drop hazard is checked after the move, at the counter's
final position (see Scene edges), once the surface there has been recorded, so
it already uses the surface at its own point. A maneuver's own control check keeps the
surface along its path, as before.

My choices. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
When a hazard is met on a surface that gives better handling than
the recorded one (the road, after leaving a field), the recorded surface is
moved to it at that point, by the same checked write as at the end of a move,
and the hazard is then checked there. The hazard's report says so. Otherwise a
vehicle at -6 off-road would lose nothing to a hazard on the road, because the
saved status is floored at -6 against the recorded surface (pre-review
finding). The end of the move still settles the surface where the car ends. If
the write is not confirmed, the report leaves the surface to the GM and the
check still uses the surface at the hazard. A worse surface at the hazard is
handled inside the check, as for a maneuver, and recorded when the move ends.
A position whose surface cannot be read falls back the same way, and no later
hazard of that move reads the scene again (#284 review).
The scene's surface Regions are read only when the first hazard of
the move needs them. If they cannot be read, the hazard falls back to the
recorded surface and the GM is told once.
- Evening-out (Sacha's ruling of 2026-12-24, see Evening-out below) may
  put the car on a different surface. After the shift the surface and the
  straddle are settled for the whole counter by `settleSurfaceRegion`, as
  after an ordinary move.

Tests: `tests/surface-footprint.test.mjs` (including debris met on gravel,
on the road after gravel, and off-road with and without off-road suspension),
the updated cases in
`tests/terrain-surfaces.test.mjs`, and the unmarked-ground case in
`tests/movement-scene-inputs.test.mjs`.

### Pedestrians in rubble, December 21, 2026 (Issue #13, slice d)

Classic p. 37 limits pedestrians crossing rubble to one square each second
(one turn), moving only in phase 1. The pedestrian step command now applies
this to rubble Regions:

- A step counts as rubble movement when the pedestrian's destination
  quarter-inch square overlaps a rubble Region's interior: entering rubble, or
  moving from rubble to rubble. Touching the Region's edge does not count.
  (Replaced on December 24, 2026: this first counted a square in rubble at the
  start of or during the step too, including a diagonal step clipping a
  corner. See Sacha's rulings below.)
- A rubble step is allowed only in phase 1, and only if the pedestrian has not
  moved, or finished moving, yet that turn. Finishing movement records an
  explicit marker for the turn, so a crawler that declines in phase 1 (where its
  schedule gives it nothing) has still given up the square. It is the pedestrian's whole
  movement for the turn, so no open-ground step follows it.
- The square replaces the pace's phase schedule. Any pace that can move
  (running, sprinting, or crawling while prone) may take it. Standing still,
  resting, standing up and having fired this turn still prevent it.
- A rubble Region whose shape cannot be read is named in the step report.
- The rubble square is the whole turn's movement, so it is recorded as the
  turn's full movement budget. Turn-wide limits then treat it as a full move:
  melee, which needs no more than half the turn's movement, is refused after it.

Sacha's rulings, December 24, 2026 (recorded on #13: https://github.com/sachamm/ballistic-asphalt/issues/13#issuecomment-8042254115):
- **Leaving rubble (changed).** Only entering rubble or moving within it is
  limited. A step that starts in rubble and ends wholly outside it is an
  ordinary step at the pedestrian's pace. It does not use the phase-1 rubble
  square and may be taken in any phase where the schedule allows a step.
- **Corner clips (confirmed).** Only the destination square decides. A
  diagonal step that crosses a corner of rubble but ends on open ground is an
  ordinary move.
- **Earlier movement (confirmed).** A pedestrian who has already moved this
  turn on open ground cannot enter rubble until the next turn's phase 1.
- **Crawling (confirmed).** Crawlers normally move only in phases 2 and 4.
  They still take their rubble square in phase 1 like everyone else.

Limits: a pedestrian standing in rubble in phases 2-5 shows its ordinary
unspent movement, which it may use to step out. Otherwise "Finish movement
here" declines it. A tagged building becomes a rubble Region when it falls
(#18). Rubble's attack modifiers are applied separately (below).

Tests: `tests/pedestrian-rubble.test.mjs`.

### Pedestrians fighting in rubble, December 21, 2026 (Issue #13, slice i)

Classic p. 37 says fire at a pedestrian in rubble is at -4 (also listed in the
to-hit table as a target in a rubble area), and that a pedestrian in rubble
fires as though the rubble were not there and counts as braced, taking the
to-hit table's +1 for a pedestrian braced against a solid object. P. 38 gives
-5 for a pedestrian prone in rubble, which was already applied.

- **In rubble** (`pedestrianInRubble`, `module/services/terrain-regions.mjs`):
  the pedestrian's quarter-inch square overlaps a rubble Region's interior,
  on its level and elevation, as rubble movement reads it. The GM's existing
  rubble cover choice also counts, with or without a Region.
- **Target** (`pedestrianTarget`, `module/rules/pedestrians.mjs`): -4
  standing, -5 prone. Applied to vehicle weapons, hand weapons, tripod
  weapons, area-effect sweeps and searchlight aiming, through
  `pedestrianPosture`; it is part of the attack's `other` modifier, like
  the other cover penalties. Standing rubble cover used to add nothing, which
  contradicted p. 37.
- **Firer**: a pedestrian on foot in rubble firing a hand or tripod weapon
  gets `braced: +1`.

Confirmed by Sacha on December 24, 2026, as built (recorded on #13:
https://github.com/sachamm/ballistic-asphalt/issues/13#issuecomment-8042254115):
- **The GM's other cover wins.** A pedestrian the GM marked peeking from, or
  completely behind, solid cover keeps that effect (-2, or untargetable) even
  when its square is in a rubble Region; rubble applies only with open or
  rubble cover.
- **Melee is not fire.** The -4 is for being fired on, so a standing target
  in rubble takes no melee penalty. Prone in rubble is -5 in melee too, now
  also when the rubble is a Region rather than the GM's cover choice.
- **Searchlight aiming** uses the to-hit table, so its rubble entry applies.
- **Braced elsewhere.** Bracing against other solid objects (the to-hit
  table's general +1) is not detected; the GM adds it as a modifier.
- **Line of sight.** Rubble still blocks sight as the building did (p. 37);
  that, and seeing over it from an elevated position, are left to the scene's
  walls and the GM.

Tests: `tests/pedestrian-rubble-combat.test.mjs`.

### Water travel, December 21, 2026

Classic p. 24 limits how sharply a vehicle can maneuver in water: nothing rated
over D3 before modifiers is allowed. It also says
that water slows a vehicle by 5 mph per turn for each half foot of depth (for
off-road suspension, each half foot over 1.5 ft). Classic p. 8 calls braking
of 20 mph or more a maneuver (D2, D3, D5 and so on), so the cap covers braking
too.

- `waterUnder`, `waterManeuverLimit`, `waterManeuverRefusal` and
  `waterTurnDeceleration` (`module/rules/terrain-scene.mjs`) find the water
  under a counter, word the cap and compute the per-turn loss.
- `planVehicleMove` refuses a maneuver over D3 if any pose of its path
  overlaps a water Region. It reads the terrain Regions in the movement scene
  read set (added in PR #147), so the preview refuses it too. For a
  bootlegger or T-stop, the later stages are checked before it starts, along
  the path the continuation will take on the saved travel heading: the
  bootlegger's second stage, or the rest of the T-stop's slide after its first
  1 in step (the T-stop loses 20 mph per inch, p. 13). Water added or moved
  onto a stage's path after the maneuver began is Sacha's ruling of
  2026-12-24, below. (Replaced: the stage resolved and its report asked the GM
  to rule.) A speed change
  refuses braking over D3 while the vehicle's counter is in water. Outside a
  move command, that counter is the token actor's own token or the vehicle's
  single linked counter across all scenes. Unlinked copies are ignored. Two
  or more linked counters, in any scenes, are refused as ambiguous when any
  of them is in water; when none is, no water rule applies either way. Water
  contact along a path is tested on the sampled counter poses the movement
  preview already uses, not on a continuous sweep.
- `settleWaterDeceleration` (`module/services/terrain-regions.mjs`) runs in
  the end-of-turn vehicle pass, after the existing engine-out and crash
  slowdowns. It takes one snapshot (speed, suspension and counter),
  compares it before the write and reads the saved speed back. The snapshot
  also covers which counter it is, its elevation and the water it is in, so a
  change to any of them during the write is flagged for the GM.
  A loss that brings the vehicle to rest is an ordinary stop. It records the
  stop time, so the vehicle can reverse after a full stationary turn, and it
  ends a pending bootlegger or T-stop, whose continuation would need movement
  the stopped vehicle no longer has. Each field of that write is read back
  separately, so a stop record saved without its speed, or a speed saved
  without the whole stop record, is reported as such. A failure
  becomes a GM note, and the turn still ends.
- The vehicle sheet shows the first sentence of the service's refusal while the
  counter is in water, linked to the maneuver select and the speed button.

Sacha's rulings, December 24, 2026 (recorded on #13): the first three readings
are confirmed as built, and in-between depths are now ruled.
- **Original difficulty (confirmed).** It is the maneuver's own chart difficulty, so it
  includes a controlled skid's distance. The reverse +D1, road, weather, oil
  and blinding modifiers are left out. For a bootlegger it is D7, and for a
  T-stop it is the speed divided by 10, rounded up.
- **In water, for maneuvers (confirmed).** A maneuver counts as in water if any part of its
  path overlaps a water Region (interior overlap, as for terrain entry). For
  braking, the saved counter must be in the water.
- **Per-turn loss (confirmed).** The loss applies at the end of each turn to a vehicle
  whose counter is in water then. The deepest water Region it overlaps
  applies. No control roll is made, because the rule gives no hazard for it.
- **Whole half feet only (ruled).** Only whole half feet of depth count
  towards the loss, so 1.2 ft costs 10 mph a turn and 0.25 ft costs nothing.
  With off-road suspension, the whole half feet of the depth above 1.5 ft
  count, so 2.2 ft costs 5 mph. The GM no longer sets the loss for in-between
  depths. (Replaced: the GM set the loss for depths that weren't half-foot
  multiples.) Depths past the vehicle's limit still get no speed loss; the
  vehicle drowns out instead (see Drowning out). The "in water" test and the
  depth limits are unchanged.

### Water on a running bootlegger or T-stop: Sacha's ruling, December 24, 2026 (Issue #13)

Classic p. 24 refuses a maneuver over D3 in water but does not say what happens
when water is added or moved onto the path of a bootlegger or T-stop already
under way. Sacha ruled (2026-12-24): the "car loses control when it reaches the
water". The option put to Sacha added that it rolls on the crash table from
that point.

The coordinator's readings, as built. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- It applies only when the maneuver's base difficulty is over D3 (a bootlegger,
  or a T-stop begun above 30 mph). A T-stop of D3 or less goes through water
  as ordinary water travel.
- The roll is on Crash Table 1 with the maneuver's own failed-roll modifiers
  (the T-stop's crash modifier). The difficulty is the one saved on the
  maneuver record when it began (the base difficulty for older records).
- No control die is rolled and handling is left as it is: the vehicle goes
  straight to the crash table.
- The loss happens at the exact water entry in the path-ordered terrain walk,
  and no D2 water hazard is rolled for that entry. Water already under the car
  when the stage begins counts as reached at the start position.
- The speed used is the speed the stage began at for a bootlegger. For a
  T-stop it is that speed less 20 mph for each inch slid before the water.
  That speed is also the saved speed. (*Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
  My choice: the slide is counted in whole
  quarter inches, the movement step, so the speed stays a multiple of 5 mph, and
  is never under 5 mph, because the car has not finished stopping. A
  final T-stop stage that would have stopped the car keeps its earlier stop
  record and speed-change turn.)
- The crash roll uses the surface under the car at the water (#245), so water
  on off-road ground brings the off-road crash-table modifier.
- Water speed loss and drowning work as before. The pending stage is cancelled
  as any other crash cancels it. A retry is refused because no stage is
  pending, so the loss is never applied twice.
- An earlier event in the same stage that already cost control comes first:
  the water is then listed as touched after the loss of control and not
  applied.

Separately, the coordinator asked that other losses of control during a
bootlegger's second stage use the same speed (p. 13: the bootlegger's speed
drops to 0 only once the stage is done). Before, the stage wrote speed 0 before
its terrain walk, so a debris hazard on the way was checked at 0 mph. Now the
speed and the stop record are written only once the stage ends without a
crash. The crash heading for a loss during a stage is the saved travel
heading, not the counter's facing.

T-stop tire wear needed no change: a T-stop begins at 35 mph at most, so its
first 1 in costs 20 mph (one full step and its tire wear), and no later stage
of the same T-stop can lose another full 20 mph step.

Tests: the "pending bootlegger" and "pending T-stop" cases in
`tests/water-travel.test.mjs`.

### Water on off-road ground: Sacha's ruling, December 24, 2026 (Issue #13)

Asked whether water on off-road ground takes the water rules, the off-road rules
or both, Sacha answered "both apply". Water adds no maneuver difficulty of its
own (it only refuses maneuvers over D3), so a maneuver in water on off-road
ground takes the off-road +D1 and handling difference, and off-road wear still
runs each turn. This is how it already worked. Test: "a maneuver in water on
off-road ground" in `tests/water-travel.test.mjs`.

Tests: `tests/water-travel.test.mjs`.

### Drowning out, December 23, 2026

Classic p. 24: a vehicle in water deeper than its limit (1.5 ft, or 3 ft with
off-road suspension) drowns out and does not work again until it has dried
out, which takes 1d6 hours. Decided by Sacha on 2026-12-23, in our words:
- **A state, not damage.** Drowning out is recorded on the power unit
  (`system.drowned`) and never changes its DP. While it is drowned the unit
  gives no power: every check that asks for a working power unit
  (`installedWorking` in `module/rules/equipment.mjs`, which acceleration,
  starting, beam weapons and plant-powered aiming aids already use) refuses
  it, and the end-of-turn slowdown treats it like an engine that is out. The
  record sheet shows "drowned" next to the power unit.
- **Entering.** The unit drowns when a move is stopped by water past the
  limit, or when the vehicle ends a turn in such water.
- **Leaving.** At the end of the first turn the vehicle's counter is no
  longer in water past its limit (or is in flight), the active GM rolls 1d6
  hours and saves the roll with the world time it dries out at
  (`game.time.worldTime` plus those hours, in the world calendar's hours) in
  the same write. The unit stays drowned while it dries.
- **Drying out.** When the world clock reaches that time (Foundry's
  `updateWorldTime` hook, on the active GM), the state is cleared and a chat
  card says so. The GM can also clear it by hand at any time with the record
  sheet's "Clear drowned power unit" button (a GM query on the one queue).
- **Back in the water.** Going back into deep water before it has dried out
  makes it drowned again and discards the drying time; a new roll is made on
  leaving.
- **No world clock.** If the world clock never advances, the unit simply stays
  drowned until the GM clears it. If the clock is unavailable when the vehicle
  leaves the water, no roll is made and the GM is told to clear it by hand.

- **Between encounters (December 24, 2026, applying the same ruling at the
  coordinator's request).** When a drowned vehicle's counter is moved (its
  position, elevation, level, size or facing changes) and the vehicle is not
  in an active encounter, the active GM settles it on the one GM queue
  (`settleDrowningOutside` in `module/services/drowning.mjs`): out of the
  deep water, it rolls 1d6 hours and saves them with the dry-out time in one
  write, as at an end of turn; a drying unit moved back into deep water is
  drowned again and its drying time discarded. A vehicle in an active
  encounter is left to its end of turn.
  - Duplicate rolls are guarded by the record itself: only the active GM
    acts, the task reads the counter and the record again when it runs, and
    only a unit still marked in the water rolls. So several clients seeing
    one move, a counter moved back and forth on dry ground, and an end of
    turn that already rolled for the same exit all roll once.
  - A vehicle that is not drowned is never drowned by being moved into deep
    water between encounters: the ruling's two ways in are both encounter
    events (the implementer's reading).
  - A vehicle with several linked counters (on any scenes) keeps the earlier
    handling: it stays drowned and the chat says the GM clears it by hand,
    once per drowned state and only while a counter is confirmed out of the
    deep water. One with no counter at all is never moved, so nothing
    changes for it.
  - A drying unit whose dry-out time has already passed (the world clock
    moved on before its hook ran) is dried out when the vehicle is moved,
    not drowned again. Water that cannot be read settles nothing.
  - Only counter moves are noticed. A water Region edited or deleted around a
    parked counter does not start the drying until the counter is next moved
    or an encounter's turn ends.

Notes on the build: a power unit salvaged while drowned keeps its state. Every write
carries the step that made it (`stamp`) and is read back; a failure is a GM
note. Code: `module/rules/drowning.mjs`, `module/services/drowning.mjs`.

Tests: `tests/drowning-out.test.mjs`.

### Water and off-road combat effects, December 21, 2026

Classic p. 24 also covers fighting in water and rolling off-road. The pure
functions `submergedTireTargeting` and `waterDroppedWeaponEffect`
(`module/rules/terrain.mjs`, December 14) are now applied, together with
`submergedTireRefusal`, `waterPortFlooded`/`WATER_PORT_DAMAGE` and
`offroadRollDamage`:

- **Tire targets.** `tireWaterTargeting` (`module/services/terrain-regions.mjs`)
  is checked by vehicle weapon attacks, hand-weapon attacks and tripod fire
  when a tire is the target. Over 6 in of water gives -2 (shown as `water` in
  the attack's modifiers); over a foot refuses the shot before anything is spent.
  The depth is read at the targeted tire's own position on the saved counter
  (see Sacha's ruling below).
- **Dropped weapons** (`aimDrop` and `resolveDrop` in
  `module/services/gameplay.mjs`, `droppedFieldWater` in
  `module/services/terrain-regions.mjs`, `dryCells` and `waterSubmerges` in
  `module/rules/terrain-scene.mjs`): what counts is the water under the area
  of the field being dropped, not the vehicle's counter.
  - An oil field wholly in water has no effect, and burning oil there
    disperses: no field is placed, but the shot is used.
  - Mines and spikes wholly in water are placed as hidden drawings, and the
    report says only that they were dropped in water, not where they lie.
  - A field that touches water rolls 1d for the open port; on 1 or 2 the
    weapon takes 1d-3 durability damage (never less than 0), in the same
    update as the shot. A field on dry ground makes no roll.
  - Smoke and paint dropped from water deeper than the vehicle's depth limit
    are refused before anything is spent.
- **Off-road rolls** (`resolveCrash`): a rolling vehicle whose road surface is
  off-road takes 1d-2 on each side that hits the ground, and 1d-2 to each
  tire when the underbody lands. Tire damage from any formula is now floored
  at 0, so a negative roll never repairs a tire.

Sacha's ruling, December 24, 2026 (recorded on #13): "each tire is
independently rated for tire depth". This replaces the earlier reading that
every tire took the deepest water under the whole counter.
- **Which water, for tires (ruled).** Each tire is rated by the water at its
  own position (`wheelPoint` in `module/rules/surface-footprint.mjs`, shared
  with the mixed-surface rule, and `waterAtPoint` in
  `module/rules/terrain-scene.mjs`). A car's or six-wheeler's tires stand at
  the counter's corners, and a six-wheeler's second rear pair shares the rear
  corners. A cycle's wheels, and a trike's single wheel, sit at the centre of
  their end; a reversed trike has its pair at the front. The positions turn
  with the counter. A tire on dry ground has no modifier. Where more than one
  water Region covers the tire, the deepest applies. A sidecar's wheel is not
  a separate tire target; shots at the sidecar target the sidecar. A tire
  index the vehicle does not have is refused first, before the map is read;
  only then does a map with no water give no modifier at all. A tire whose
  position cannot be found (an unknown corner, or a tire count that matches
  no layout) takes the deepest water under the whole counter rather than
  being refused. The speed
  loss, the drown-out limit and the D3 limit still use the whole counter;
  dropped weapons use the field's own area (below).

Sacha's rulings, December 24, 2026 (recorded on #13):
- **Dropped weapons (changed).** "Dropped weapons are only affected insofar as
  their results touch water": the field's own area decides, not where the
  vehicle is. (Replaced: a dropped weapon counted as used in water whenever the
  dropping vehicle's counter overlapped water.)
- **Hidden mines and spikes (confirmed).** They are Foundry-hidden drawings,
  seen by the GM and not by players, and they trigger as usual.
- **Smoke and paint (ruled).** They "work normally in drivable water".
- **Off-road rolls (confirmed).** Off-road means the vehicle's road-conditions
  surface is off-road (set by hand or by a surface Region) when each roll step
  resolves.

Readings of those rulings (the coordinator's, December 24, 2026):
- A field with no part in water is unaffected, even when the vehicle is in
  water, and makes no port roll.
- Oil and burning oil do nothing on the part of the field in water and work on
  the dry part. A field wholly in water is not placed, but the shot is used.
- Mines and spikes are hidden only when the whole field is in water; a field
  partly on dry ground stays visible.
- Drivable water is water within the vehicle's depth limit (1.5 ft, or 3 ft
  with off-road suspension). Smoke and paint dropped from deeper water are
  refused before the shot is spent, with the reason.

How the code applies them:
- A field touches water when its area overlaps a water Region's interior. It
  is wholly in water differently for the two uses (December 24, 2026, at the
  coordinator's request):
  - Oil and burning oil have no effect when the field touches water and none
    of its quarter-inch cells is dry (`dryCells`, below), so a field whose
    only dry ground is a sliver smaller than a whole cell is not placed.
  - Mines and spikes are hidden only when every cell is wholly in water: each
    cell's corners and centre, a hair inside it, lie in some water Region
    (`waterSubmerges`). Two touching Regions can still cover the field
    together, but a thin strip of water across every cell (along the centre
    line, say), or a dry sliver at one edge, leaves the counter visible, so
    a counter mostly on dry ground is never hidden. (This replaced, the
    same day, a rule that hid them whenever no cell was dry, which had itself
    replaced a check of sample points over the whole field.)
- An oil or burning-oil field partly in water is placed whole as a drawing,
  and its hazard record keeps the dry part as a list of quarter-inch cells
  (`dryCells` in `module/rules/terrain-scene.mjs`, saved as `dry`). Every
  reader of the field's area goes through `zonePolygons`
  (`module/rules/hazards.mjs`): contact for vehicles (the oil difficulty and
  the oil roll), pedestrians, starting on oil (stationary burning-oil exposure
  and oil under the counter at a control roll), cloud lines and evening out. So
  a vehicle or pedestrian meeting only the wet part is unaffected, and one
  meeting the dry part is affected as usual, with no GM step. The report names
  the water and says only the dry part works.
- A cell that is itself partly in water is not dry; only cells with no part in
  water count (the implementer's choice).
- When burning oil burns out, its smoke covers the whole field, not only the
  dry part (the implementer's choice, the simpler one): the record limits only
  oil and burning oil.
- A field with no `dry` record (every field dropped on dry ground, and fields
  placed before this change) covers its whole rectangle, as before.
- Lines of sight through burning oil follow the dry cells too: every line of
  fire, beam and throw reads clouds through `sceneCloudVolumes`
  (`module/services/cloud-lines.mjs`), which takes each field's
  `zonePolygons`, and the overlapping parts of neighbouring cells are counted
  once. `cloudDistance` measures only the polygons it is given, and
  `rayIntersection` is used on counters, never on fields, so neither reads a
  field's rectangle. Mine blasts (`zoneDistance`, and whether a counter lies
  over the mine) still use the whole rectangle; they never apply to oil.
- The drawing itself still shows the whole field, so on the map a partly wet
  oil field looks as if all of it works; the report says which part does.
- The depth limit for smoke and paint uses the deepest water under the
  dropping vehicle's counter, as the drown-out rule does.

Tests: `tests/water-offroad-combat.test.mjs`.

### Debris and obstacle production, December 21, 2026

Classic pp. 22–23: a car that takes 10 or more points of damage in one phase
leaves a debris counter next to it at the point hit, and debris from top or
underbody damage goes behind it. Losing a wheel (not only a tire), taking 20 or
more points in a phase or losing any metal armor leaves an obstacle instead.
An exploding car scatters five debris counters. The pure rule
`debrisOrObstacleGenerated` (December 14) is now applied, with
`phaseDamageTaken` and `producedCounterCorners` (`module/rules/terrain.mjs`)
and the service `module/services/debris-production.mjs`:

- **Phase damage.** The encounter keeps each vehicle's damage points as the
  phase began (`damageBaseline`, set when the encounter starts and at each
  phase end). At the phase end, after pending hits and end-of-turn fire, the
  vehicle is compared with that record.
- **Placement.** A debris or obstacle terrain Region (a polygon) is created
  touching the middle of the side hit, its long edge along that side. Its name
  gives the vehicle, turn and phase. It goes on the scene of the vehicle's
  counter, whichever scene the GM is viewing, and covers only that counter's
  level and exactly its elevation, so a road above or below is unaffected. A
  vehicle whose counter cannot be found is reported for the GM to place by
  hand, and so is a Region that could not be created or read back (its kind,
  source, placement, polygon (not a subtractive hole) and floor are all
  checked). The phase still ends.
- **Saved once per phase end.** Steps after the debris (the next phase's
  grenades, for example) can damage vehicles before the phase advance is
  saved. So straight after the debris step, the new phase-start records and
  the reports are saved in their own GM setting (`phaseDebris`), marked with
  the encounter, turn and phase and confirmed by read-back. A retry after a
  failed advance repeats those reports and takes those records, so damage
  dealt after the debris step counts toward the next phase. If that save
  fails, the phase end stops before the grenades without giving the
  reports (a counter placed by hand then would have no source record, and the
  retry would place another); the GM advances again, and the retry runs the
  debris step again as below. At the end of phase 5, the end-of-turn
  effects (fire, speed losses, deceleration and the rest)
  are marked begun in the same record before any is applied, and saved as
  done (with their reports) before the debris step, so a retry repeats their
  reports instead of applying them again. An attempt that stopped after
  they began is not run again on its own: the advance stops, and the GM
  checks the vehicles and either confirms them applied or discards and
  re-runs them (undoing by hand any already applied). The debris step is
  marked begun too; running it again is safe. Only these steps are
  checkpointed: general resumable phase ends remain #149/#164's scope. While
  a step is marked begun or saved and waits on the advance, or the record is
  damaged, every actor command is refused ("Finish advancing
  the phase first"), so play in the old phase cannot change what was
  recorded; the GM encounter controls still work. Starting an encounter
  clears the record. When several Regions record the same counter, the
  report says so and asks the GM to keep one. Limit: a record reset to empty by hand is
  taken as no record, so the next advance works the debris out again and
  may count damage dealt after the debris step toward this phase; wiping the
  GM-only setting is a deliberate GM action. The record's digest covers its phase mark,
  records, reports and placements, and is checked before the mark is trusted.
  A record that fails its check, or one that cannot be read, stops the
  advance before any phase-end effect (and again at the debris step), with a
  note: working the
  debris out again could count later damage toward this phase. The GM checks
  the table and discards it (GM-only command `discardPhaseDebris`, a sheet
  button shown only then), and the next advance works the debris out again.
  A repeated report checks that each Region it says is in place (by the id
  it was found under) is still there as placed; one that is not gets a note to check it. Limit: the
  other steps before the debris (and the end-of-turn effects when the GM
  discards and re-runs them) are not resumable, so a
  retry runs them again, and damage they deal on the retry counts toward the
  next phase (resumable phase ends are #149/#164's scope). A damaged record
  also refuses actor commands until it is discarded. The records
  hold the same values as the vehicles' own data, which every client
  already receives. (The encounter itself can't take a separate save
  before the advance, because the store refuses a phase change made over a
  save it did not read.)
- **Retries of the debris step.** Each Region records the encounter, turn, phase and vehicle it
  came from, and its id is derived from that source, so a phase end that is
  retried after a failed save finds it (by id only when its record was lost:
  a Region recording another source is never taken for it; Foundry also
  refuses a second Region with the same id) instead of creating it again. The Region found is checked like a fresh read-back (record,
  polygon, elevation including its inclusive top, and level); one that does
  not match is reported for the GM to fix. Each phase end goes through every
  scene's Regions once (the scene recorded for each counter at the phase
  start and the counters' current scenes included), but reads in full only
  candidates: a Region with one of this phase end's derived ids, or whose
  flags name one of its sources (flags that cannot be read make the check
  inconclusive). It indexes them by source. The scan runs at every phase
  end, even when no vehicle reached 10 damage, because a retry whose damage
  was lowered or restored must still find the Region an earlier attempt
  placed. If the retry calls for another kind or
  side (more damage since), the report asks the GM to change it. A retry whose
  damage no longer produces anything (lowered or restored after the failed
  save) reports the Region to remove. When a Region may exist but could not be
  confirmed, the report asks the GM to check before placing one by hand; an
  unreadable Region gives one note that the check was inconclusive, and no
  counter is placed while it might duplicate one. Tires are assumed to have
  distinct corners, as the vehicle's wheel positions give them. Tires are matched by position, or by a corner only one tire has, so
  a reordered tire list neither adds nor hides damage. Limit: a produced
  obstacle picked up before its phase end is retried loses its source record,
  so the retry places another; the GM removes it.
- **Explosions.** The five debris counters are scattered automatically by
  the debris step on the active GM's client, once per vehicle per encounter
  (see Explosion scatter below), and the report says where each went. When a vehicle's first explosion is rolled, a
  pending note (`explosionPending`) is saved before its effects. The vehicle
  update that destroys it also marks the vehicle with this encounter, turn
  and phase (`turnState.explosion`). Once that update is confirmed, one save
  turns the note into the five-counter reminder (`explosionReminders`) and
  records the vehicle in `exploded`, so the reminder and the record cannot
  diverge, and a wreck that rolls another explosion adds no more. A retry
  that finds a pending note and the vehicle's mark for this phase end
  completes that save, even if it rolls no explosion; a vehicle marked in
  this encounter never gives a second instruction. Every attempt at that phase
  end repeats both kinds of note, and they are cleared in the save that
  advances the phase. If the effects were interrupted and the retry rolls no
  explosion, the report says a possible incomplete explosion needs checking
  instead of asking for counters. A retry after the end-of-turn effects were
  saved does not roll fire again; one after they began but were not saved
  waits for the GM (see Saved once per phase end). Discarding and re-running
  them also removes this phase end's explosion records and vehicle marks, so
  the re-run decides afresh; explosions of earlier phases stay recorded.
  After a discard, play stays refused until the phase is advanced. The discard
  saves its list of vehicles first, so an interrupted discard is finished
  from that list; the list holds every vehicle with explosion provenance from
  this phase end (a pending note, a five-counter reminder or its mark), and a mark that cannot be cleared
  leaves the discard to be finished. A pedestrian whose record of this encounter a failed advance already moved
  on to the next phase counts as having finished this phase's
  movement and cannot move again in it. With a damaged or discarded record,
  movement and casualty selection (what the advance needs first) stay
  possible; other play waits for the advance.

- **Explosion scatter (December 24, 2026).** Sacha's ruling 5 below, with
  the pure rule `placeScatter` (`module/rules/debris-scatter.mjs`). Each
  wreck in `explosionReminders` is scattered after the phase's own debris and
  obstacles are placed, so it avoids them too. The drops are saved in the
  begun debris record (`phaseDebris.scatter`, inside its digest) before any
  of their Regions is made; a retry reuses them and draws nothing. Each
  counter's source is the encounter, the vehicle and the counter's index
  (no turn or phase), and its Region id derives from that source and is
  created with that id, so a retry or a re-run after a discard finds the
  Regions already there, keeps them and drops only missing ones. A repeated
  report checks every Region it says is in place. Classic p. 22: a counter
  that misses the board or lands on another counter is dropped again, and
  counters are placed as near to the road grid's alignment as they can be. The Regions
  go on the wreck's scene, level and elevation, as other produced debris.
  A wreck whose counter cannot be found, or whose scenes cannot all be
  checked, gets the by-hand instruction instead.

Ruled by Sacha on #13 (December 24, 2026; these replace the interpretations
flagged there):
- **1. What counts as damage.** Armor, parts and tires all count towards the
  10 or 20 points; occupant injuries and personal gear do not. Plastic and metal armor (sidecar armor and
  wheelguard armor included; a wheelguard's metal counts as lost metal armor,
  and its loss is placed at its wheel's side), every other item's DP except
  personal gear stowed in the vehicle (any item marked personal, tripod gear included), and tire DP. A wheelguard's own DP is a
  marker that stays 1 while its armor lasts, so it is not counted. Only
  losses count, value by value: a part added or a value raised in the phase
  does not offset damage elsewhere. Occupant injuries are not vehicle damage.
- **2. One counter per phase.** A car that qualifies for both debris and an
  obstacle in one phase leaves only the obstacle.
- **Known limit.** The phase end compares values with the phase start, not
  each write, value by value: no gain offsets a loss elsewhere. A single
  value that is raised and then damaged in the same phase counts only its
  net loss. No command raises a vehicle value during an encounter (magazine
  hardware, repairs and parts are fitted between encounters), so only a GM
  edit can do this; Classic has no repairs within a phase.
- **3. The point hit** is the side whose armor (a sidecar's sides count as the
  vehicle's) and tires lost the most in the phase (top and underbody count as behind; a tire counts on its own side, or
  at the front or back for a centre wheel). Component damage has no side. A
  wheel lost with no armor or tire loss on any side (its tire was already at
  0 DP) puts the counter at that wheel's side. Otherwise, with
  no armor or tire loss, or a tie, the counter goes behind the vehicle and the
  report says the point is unclear so the GM can move it.
- **4. Counter size.** Debris is 1/4 in by 1/2 in (p. 22); an obstacle is
  1/2 in by 1/2 in. Only newly produced counters use the obstacle size:
  Regions already in a scene keep their shapes, and picking up, carrying and
  putting down an obstacle keep the Region's own shape. No other code makes
  or assumes an obstacle size.
- **5. Explosion scatter.** The system places an exploding car's five debris
  counters at random on the map, in a circular spread centred on the blast,
  widely spread, with the most likely distance about 1 in from the blast.

Implementation choices:
- **Scatter distance** (the coordinator's choice). Uniform direction, and a
  distance in inches from a gamma distribution with shape 2 and scale 1:
  mode 1 in, mean 2 in, standard deviation about 1.4 in. It is drawn as
  -ln((1-u1)(1-u2)) from two uniform draws in [0, 1), so a draw of 0 gives a
  finite distance. The blast point is the middle of the wreck's counter.
  Draws come from Foundry's `CONFIG.Dice.randomUniform` when present.
- **What a counter is, for the redrop.** Every vehicle and pedestrian
  counter on the wreck's scene level (the wreck itself included; occupants
  inside a vehicle have no counter of their own), and every debris and
  obstacle Region on that level and elevation, including this phase's own
  counters and earlier counters of the same scatter, and the counters of
  another wreck scattered at the same phase end. A retry that cannot check
  every scene's Regions creates nothing that might duplicate one. Rubble, fixed obstacles,
  ditches, water and road fields are not counters, so a counter may land on
  them. A debris or obstacle Region whose shape cannot be read is not
  avoided, and the report says so. Touching a counter's edge is not landing
  on it.
- **Grid alignment.** Each dropped counter turns to the nearer of
  north-south or east-west (an even chance), then moves to the nearest
  position with its edges on the quarter-inch grid (counted from the
  canvas's upper-left); an exact tie goes north or west.
- **Redrop cap.** A counter is dropped up to 25 times. One still not placed
  is reported for the GM to drop by hand; the others stay placed.
- **The board** is the scene's playable rectangle (without padding).
- **Explosion damage** also counts as phase damage, so an exploding car gets
  its own counter at the point hit as well as the five scattered ones.

Tests: `tests/debris-production.test.mjs`, `tests/debris-scatter.test.mjs`.

## Collision geometry and conforming movement helpers

The pure-rules helpers in `module/rules/collision-geometry.mjs` extend counter
geometry (`module/rules/geometry.mjs`, tabletop inches, north at rotation zero,
clockwise-positive angles) to support Classic 2014 vehicle-to-vehicle collision
categories (`head-on`, `rear-end`, `t-bone`, `sideswipe`, including
opposite-direction sideswipes and physical contact facings distinct from
travel-leading ends; Classic pp. 18–21, matching the collision-type contract in
`module/rules/collision.mjs`).

The following behaviors are deterministic implementation-level geometric
conventions rather than printed publisher formulas:

- **Contact & swept detection**: oriented bounding-box SAT contact with
  order-invariant canonical half-plane axis tie-breaking, symmetric
  clipped-polygon contact-point averaging, exact continuous SAT for
  non-rotating sweeps, and directional conservative interval advancement with a
  sampled tail fallback for rotating sweeps.
- **Impact face & classification**: normalized local-extent face mapping
  (`front`, `right`, `rear`, `left`) with outward-normal corner tie-breaking
  and leading/trailing end selection from resolved travel headings (honoring
  explicit heading overrides as well as negative reverse speeds).
- **Conforming separation & deflection**: minimum-translation-vector overlap
  separation (`shareA` defaulting to keep a stationary target fixed and split
  equally when both move, plus optional `clearance`), optional caller-supplied
  `pushDistance`, `followThrough`, and `deflectionAngle` with a non-overlapping
  post-condition guard, and original-pose T-bone lever-arm / yaw-direction sign
  reporting.

No new source-approved collision damage, speed-table, or involuntary-spin
formula is introduced.

### Collision command geometry and continuing contact, December 20, 2026

`module/rules/collision-contact.mjs` connects the GM collision command in
`module/services/gameplay.mjs` to these helpers. Checked against Classic 2014
(PDF SHA-256 `6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`):

- p. 18: every collision is one of the four types, and the type is decided with
  common sense when "front" or "side" is unclear. The command accepts "auto" for
  the type and for each facing. It then uses the classification from the saved
  token poses and signed speeds above. The sector tests below follow Figure 9.
- p. 20: when a collision sits on the border between two types, the defender
  decides. An explicit GM selection therefore always wins over geometry, and
  the report lists any field where the GM selection and the geometry differ,
  including the sideswipe direction.
- pp. 20–21: in Rear-End and T-Bone collisions, V1 is the ramming vehicle, and
  `collisionResult` treats the commanding vehicle as V1. For either type,
  whether geometry or the GM chose it, the command rejects the request before
  rolling when the geometry identifies the target as the rammer. It asks for the
  collision to be resolved from the rammer's record. It does not swap roles silently.
  On a border case the GM can instead confirm that the commanding vehicle rammed.
  The report always lists that confirmation as an override of the geometric rammer.
- p. 21: Figures 9d and 9e separate same-direction from opposite-direction
  sideswipes. When the GM leaves the direction unset, it comes from the travel
  headings (more than 90 degrees apart counts as opposite). The sheet now offers
  this choice. Before, it never sent one, so every sheet sideswipe counted as
  same-direction.
- A vehicle that loses control after a collision crashes along its direction of
  travel: backwards, opposite its facing, when it was reversing.
- p. 20: later phases in which the same vehicles remain in contact are not new
  collisions. A resolved collision records the vehicle pair and its tokens in
  the encounter state. A repeat collision command for that pair is rejected
  before dice or writes unless a fresh impact is detected. Each phase end drops records whose counters no longer touch, or whose tokens
  are missing, fail to resolve, no longer represent the recorded vehicles, or are
  on different scenes. The references are resolved before any phase-end effect
  is applied. At most 64 pairs are recorded. A full list rejects a new pair
  before any dice instead of evicting a contact that may still be active.
  The record is saved after damage is prepared and before the first effect is
  applied, marked as applying. It is marked as applied only after every effect
  has been saved. If the first save fails, nothing is applied. If a later effect
  fails, the report says the collision is interrupted and may be partly applied,
  with the signed final speeds, and a repeated command is refused so nothing
  applies twice. The GM adjudicates the remaining effects. Duplicate pairs and
  overlong saved lists stop mutation for GM review.
### Vehicle impacts, December 25, 2026 (#580-582, #22, Q73)

These readings implement the preference for automatic outcomes. The sector
limits, movement comparisons and order of damage come from Classic 2014.
The choices for counter geometry, simultaneous contacts and odd points are
implementation decisions.

- **Figure 9, pp. 18-20.** Use the angle between travel headings, reversing a
  backing vehicle's heading. Between 45 and 135 degrees the approach is across
  the other vehicle. The vehicle aimed more directly along the contact normal
  is the rammer. Near parallel or opposed headings, contact along the flank
  gives a sideswipe. At an end, use rear-end or head-on respectively. At 45
  or 135 degrees the defender picks the type. Keep the physical armor places
  separate from travel direction. Two trailing ends placed together moving
  apart have no clear approach and retain the manual-placement fallback.
- **Movement, pp. 19-21.** The counter moved into contact has the phase.
  With no observed placement use the faster vehicle still due to move, with
  the commanding vehicle first on a tie. Compare departure DMs strictly.
  The rear rammer needs the greater DM, as does a T-boned vehicle moving
  when struck. In a sideswipe the lighter mover may slide parallel to the
  other flank. A fishtail from that check swings the rear away from contact.
  A stopped vehicle cannot continue. End a disallowed move using the phase
  allowance at the new speed, without counting waived inches as travel.
- **Conforming, Figures 9-10.** During a continuing straight push the struck
  counter moves with the rammer. For a T-bone pivot the nearer end away,
  taking the front on a central hit, around the opposite end's corner.
  Turn only as far as the advancing counter requires. A hit with no further
  rammer movement gives no free displacement. Block a push through another
  vehicle or a fixed obstacle. The GM positions the pair at an intervening
  contact. Choosing a different pivot, pushes during a maneuver, and road
  effects on the displaced vehicle remain outside this implementation.
- **Fresh impacts, p. 20.** Save the two shapes after resolution and after
  a push. A turn or inward translation that increases overlap by more than
  half a pixel diagonal (the Token rounding limit) is a new blow.
  Sliding, changing armor halves, or a repeated command alone adds nothing.
  During a run-over the larger counter can keep moving across the smaller
  one in later phases. Increasing overlap remains part of that same hit
  until the pair separates (Compendium 1990 p. 19, L12 below).
  Observed separation ends an applied contact. Phase end also checks for
  separation, including older records without measurements. An interrupted
  pair stays protected against replay.
- **Q73.** Resolve one pair at a time. The active GM records ground
  placements in order and uses the fraction along each sweep to order
  contacts within a placement. The earliest unresolved pair in a connected
  pile-up goes first. Only a tie lets the GM choose the first pair.
  Recompute each collision at the speeds and damage then saved. This uses
  saved token updates, not animation frames. Pre-existing contact without
  a recorded approach has no recoverable chronology. The GM still places
  vehicles at contact and initiates each collision.
- **Damage, pp. 29-30.** Repeatedly divide remaining collision points among
  surviving exposed components of the current face. Assign indivisible
  points in the existing component order on each pass. Only a cleared face
  passes damage onward. A part receives a single combined loss in the result.

Tests in `tests/vehicle-impact.test.mjs` cover the boundaries, motion,
contact order and new blows. Live Foundry verification is tracked by #186.

### Sheet collision preview (issue #22)

The vehicle collision control previews the collision with the targeted counter
before any dice. It adds no rule and no interpretation. `planVehicleCollision`
(`module/services/gameplay.mjs`) holds the command's admission and plan, and both
the command and the preview call it. The preview therefore gives the command's own
refusal, or the plan from `collisionResult` with no roll: the type and facings
(pp. 18-21), the impact speed and ram dice (p. 21), each vehicle's damage factors
(the other vehicle's DM, a ramplate doubling or halving (p. 57) and a bumper-spike
die at the contact facing (p. 57)), the speeds after and the control hazards. The
damage itself depends on the roll and is shown as a formula.

The canvas preview draws that same plan for the GM's client only: a PIXI graphic on
the controls layer (`module/sheets/collision-overlay.mjs`), drawn from the pure
`collisionOverlay` geometry (each facing's counter edge, the `obbContact` contact
point and an outcome label, in scene pixels). This vehicle's face is a wide stroke under
the other's narrow one, each inset by half its width, so both stay visible at any
contact or overlap. It writes no document. It is shown only
while the GM adjudication panel is open on the source counter's scene. It is redrawn or
removed with each preview refresh, and removed when the sheet closes.

## Fixed-object collisions, December 20, 2026 (Issue #22)

`module/rules/fixed-obstacle-collision.mjs`, the GM `obstacleCollision` command
in `module/services/gameplay.mjs` and `tests/fixed-obstacle-collision.test.mjs`
implement Classic 2014 printed p. 22 (Fixed Objects). It uses the Head-On and
Sideswipe procedures on pp. 20–21 that p. 22 refers to. The obstacle is a scene
Region tagged `fixedObstacle` with a DP value, as added for Issue #13.

Sourced outcomes:
- The vehicle's ram damage (the p. 19 speed-table roll plus any bumper-spike
  die per p. 57, times its own DM, as for vehicle collisions) is dealt to the
  object. The object deals exactly
  the damage it takes back to the vehicle, never more than its remaining DP.
  Damage equal to the DP destroys it. Both p. 22 worked examples are tests.
- The GM classifies the collision as Head-On or Sideswipe. An unbroken obstacle
  stops a Head-On. A destroyed one leaves the vehicle at its Temporary Speed
  (p. 21 TST). A Sideswipe never changes speed (p. 21, step 7), and the vehicle
  slides along an unbroken obstacle.
- Hazards: one step per 10 mph of speed change for a Head-On and per 10 mph of
  Swipe-Speed for a Sideswipe, at least D1 (pp. 20–21). The control roll uses
  the speed before the collision, through the same path as vehicle collisions.
- Later phases still in contact are not new collisions (p. 20, which names
  sliding along a building as an example). The contact is recorded with the
  vehicle collision contacts and cleared at a phase end once the counter is
  clear of the Region, or the Region is gone or no longer a fixed obstacle.
- Contact (implementation choice): a counter touches the obstacle when their
  areas overlap or their outlines are within √½ pixel, converted to inches at
  the scene scale. Foundry v14 saves token x and y as whole pixels, so a counter
  stopped exactly at the boundary may be saved up to that far away. A margin of
  a millionth of an inch keeps a gap of exactly √½ pixel from being lost to
  floating-point error. The allowance is far below the ¼-inch movement step,
  and terrain zones use the same saved poses.
- A reversing vehicle that loses control crashes backwards along its direction
  of travel.

Interpretations for confirmation:
- **Obstacle DM.** The TST is cross-indexed with the opposing vehicle's or
  obstacle's DM, but p. 22 gives no DM for fixed objects. Settled by Sacha's
  ruling of December 25, 2026, below: DM 1 unless the GM sets another on the
  Region. (Before the ruling the GM entered a DM for every Head-On.)
- **Collision speed.** A Head-On uses the vehicle's own speed, which matches the
  p. 22 examples. A Sideswipe uses a net speed equal to the vehicle's speed
  (the object is stationary), divided by 4 and rounded up to 5 mph.
- **Remaining DP.** The Region's `dp` is read as the object's current DP and is
  lowered after each collision. A destroyed object's `fixedObstacle` tag is
  removed.
- **Impact facing.** A Head-On strikes with the leading face (front, or rear
  when reversing) unless the GM names front or rear. A Sideswipe needs the GM
  to name left or right.
- **Not automated.** A stationary vehicle is refused, since there is no
  collision speed. (A front ramplate impact was refused until the ruling of
  December 25, 2026, below.) The wall breakthrough update below (#595) supersedes the original stop
  at a double breach (pp. 22, 36).

### Object DM and ramplates: Sacha's ruling, December 25, 2026 (Issue #22)

Classic pp. 22, 57. Sacha's ruling of December 25, 2026 (question 71):
- A fixed object has damage modifier 1 by default. The GM can set a different
  one for each object.
- Ramplates work on objects: the object takes double damage and the car takes
  half.

The coordinator's readings (not Sacha's words). *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The DM is saved on the obstacle's Region, and a crash uses it without
  asking.
- As on p. 57, normal damage is worked out first. The object then takes twice
  the ram damage, up to its remaining DP. The car takes half of what it would
  normally have taken, rounded as in vehicle collisions.
- This also applies to arena walls, where the 80-point breach check uses the
  doubled damage, and to crash barriers, where the car's damage is halved
  again.
- Only a working front ramplate in a front Head-On counts. A fake one does
  nothing.

Implementation choices:
- The Region's terrain tag takes an optional `dm`, a printed TST value (1/3,
  2/3 or 1 to 20), chosen on the Region's terrain form. DM 1 is saved as no
  value, so a Region tagged before the ruling reads as DM 1 and is not
  changed. A surviving obstacle keeps its DM when a crash lowers its DP.
- The collision command and the record sheet no longer take a DM, and the
  refusal for a missing one is gone. A command that still sends a DM
  different from the Region's is refused with the reason; sending the same
  one is accepted.
- "What it would normally have taken" is the smaller of the normal ram damage
  and the object's remaining DP, since an object gives back only what it
  takes. That figure is halved and rounded down: a car giving 9 to a 6 DP
  object destroys it and takes 3.
- The doubling is applied before the one rounding down, as `collisionResult`
  does for vehicles: the object is given the roll times the vehicle's DM times
  2, rounded down. For a vehicle with DM 1/3 or 2/3 that can be one more than
  twice the rounded normal damage (a roll of 10 at DM 2/3 gives 6 normally
  and 13 with a ramplate). The report shows both figures.
- The doubled damage decides whether the object is destroyed, and so whether
  the car stops or continues at its Temporary Speed. Damage equal to the
  remaining DP destroys it, as without a ramplate.
- A bumper-spike die, where a vehicle has one at the contact face, joins the
  roll before the doubling, as in `collisionResult`. (A vehicle cannot be
  built with both spikes and a ramplate.)
- For an arena wall, a break-through (twice its DP in one crash) is also read
  from the doubled damage, like the breach. The car's normal share stops at
  the wall's DP before it is halved.
- For a crash barrier, the car takes a quarter of its crash damage, rounded
  down once. The barrier takes none, so the doubling changes nothing.
- "Working" and "front" are what vehicle collisions use (`ramplateAtContact`):
  an installed, undestroyed ramplate at the front, with a contact face of
  front. A reversing or rear Head-On and every Sideswipe have no ramplate
  effect.
- Not covered by the ruling, so still refused and left to the GM: a ramplate
  impact with a ditch's far wall or with rubble.

Code: `fixedObstacleCollision`, `crashBarrierCollision` and
`selectFixedObstacleCollision` in `module/rules/fixed-obstacle-collision.mjs`;
`terrainRegionData` in `module/rules/terrain-scene.mjs`; the
`obstacleCollision` command. Tests: `tests/fixed-obstacle-collision.test.mjs`,
`tests/obstacle-preview.test.mjs`.

### A move that drives into a fixed object: resolved by the game, December 25, 2026 (Issue #22)

Source: Classic 2014 pp. 20-22 for the collision itself, as built above. What the vehicle does next follows
Sacha's instruction and rulings.

**Sacha's instruction, December 25, 2026.** Fixed obstacles on the ground are to work by very simple, intuitive
physics, and the same is then to apply to vehicles in the air.

**Sacha's rulings, December 25, 2026** (the three choices of the proposal, confirmed through the coordinating
thread).
- *Head-on or glancing is decided by angle.* A vehicle that meets the object's face at 45 degrees or steeper hits
  it head-on. At a shallower angle it scrapes along it (a sideswipe).
- *After breaking through, the move ends where the object stood for that phase.* From the next phase the vehicle
  drives on at its new speed.
- *A scrape along a face that holds turns the vehicle to lie along the face*, and it finishes that phase's move
  along it, the way it was heading. While it stays touching, no new collision is charged (p. 20).

**The four cases.**

| The vehicle meets the object | The object holds | The object breaks |
| --- | --- | --- |
| Head-on | It stops at the object. | The object is gone; the vehicle is slowed (p. 21 table) and its move ends there. |
| At a shallow angle | It keeps its speed, is turned along the face and slides on. | The object is gone; it keeps its speed and heading, and its move ends there. |

**In the system.** When an ordinary move reaches a fixed obstacle, an arena wall or a crash barrier, the counter is
put where it met the object and the collision is resolved at once by the same rules as the GM's control
(`strikeObstacle` in `module/services/gameplay.mjs`). `obstacleImpact` in
`module/rules/fixed-obstacle-collision.mjs` reads the angle, and `slideAlongFace` places a scraping counter.
A player's own move resolves it; no GM is needed. The GM's control stays for corrections. Tests:
`tests/obstacle-crash.test.mjs`.

**Our readings** (P1 to P8). Decided as written under Sacha's standing instruction of 2026-12-25 (build the recommendation for open details; raise only what is major).
- P1. *The face met is the nearest one, and of faces as near as each other the one the vehicle is driving at.*
  Where two such faces meet, as at a corner, the one squarer to its travel counts.
- P2. *Exactly 45 degrees is head-on.*
- P3. *The angle is taken from the way the vehicle travels*: the straight line from where the move began to where
  it met the object. One backing up is judged by that line and hits with its back, and one drifting is judged by
  its drift, not by the way it faces.
- P4. *In a scrape the side of the counter toward the face is the side struck.*
- P5. *The slide covers what was left of that move's distance*, measured straight from where the vehicle met the
  object to where the move would have ended.
- P6. *After the slide the counter lies beside the face with one pixel to spare*, so that driving on along the
  wall next phase is not a new collision and steering into it again is.
- P7. *A vehicle that loses control in the crash does not slide*: its crash result moves it.
- P8. *A vehicle already recorded as touching the object is put back at the object and charged nothing* when its
  move drives at it again (p. 20).

**Crash movement (#588, decided 2026-12-25 under Sacha's standing instruction).** Classic pp. 15–16, 20–22.
The ground part of a crash move ends at the first fixed obstacle, arena wall or crash barrier it reaches.
A roll still ignores road hazards. During a skid the impact uses the original travel direction and speed.
After the skid the remaining distance uses the new direction and reduced speed. If the skid brings the
vehicle to rest, it covers no further ground. The collision hazard uses
the speed at impact and competes with the saved follow-up crash in the usual way. Keep the lower of the
speed left by the skid and that left by the collision. A scrape during a crash leaves the counter where it
met the face, without turning it along the object.

**Limits.**
- A maneuver's own control roll is made first, at the maneuver's speed. A vehicle that loses control in it, or on
  the way to the object, still has its crash resolved by the game (Sacha, 2026-12-25: prefer what the game can
  work out over leaving it to the GM); it is only not turned along the face, and its crash result moves it next.
- A slide that the obstacle's own outline or another vehicle would block stops short of it, by the same instruction
  of Sacha's: the counter is turned along the face and goes as far as is clear, measured in steps of a fiftieth
  of an inch, and the report says what stopped it. With no room even to turn, the counter stays where it met the
  object. Touching the other vehicle is not made a collision by the slide. The GM may still move the counter.
  What the slide crosses (road fields, people on foot, other terrain) is resolved as for any move, and a second
  fixed object met during the slide goes to the GM.
- A special maneuver (a bootlegger or a sideways stop) whose first stage ends in a crash the game resolved is not
  begun, and a controlled skid is not carried on: the crash ended the move.
- The crash's control roll uses the way the vehicle was travelling and the surface where it met the object. The
  scene's edges are checked only along the ground the vehicle actually covered.
- A vehicle in the air is covered by the next section.
- Live Foundry checks are listed on [#186](https://github.com/sachamm/ballistic-asphalt/issues/186).

### The same in the air: falling, jumping and vaulting into a fixed object, December 25, 2026 (Issue #22)

Sacha's instruction was to get fixed objects working on the ground first and then apply the same to vehicles in the
air. A vehicle that is falling, jumping or vaulting meets a fixed object when its counter reaches the outline while
its height is between the object's saved bottom and top (see "Hitting things while falling or jumping"). When that
happens the game now resolves the crash exactly as on the ground: the counter is placed where it first touches, the
45 degree rule picks head-on or scrape, and the ordinary fixed-object collision is applied. What happens to the
flight afterwards is unchanged (Sacha's ruling of 2026-12-25 on hits in the air): a fall lands when and as it would
have, a jump covers ground in proportion to the speed left, and a stopped vehicle comes straight down where it is.

**Our readings** (A1 to A5). Decided as written under Sacha's standing instruction of 2026-12-25 (build the recommendation for open details; raise only what is major).
- A1. *A scrape in the air slides as on the ground*: a falling or jumping vehicle under control that scrapes a face
  that holds is turned along it and covers the rest of that move beside it. What the slide meets is judged by the
  vehicle's height as the fall or jump goes on.
- A2. *A vehicle already tumbling out of control (a vault, a roll, or any crash result or special maneuver stage
  carried through the air) is not turned along a face.* Its crash is resolved and its move ends at the object.
- A3. *The impact uses the vehicle's speed over the ground*, as for any hit in the air; the height of the hit adds
  nothing.
- A4. *Use the Region's bottom and top when both are set and the top is higher.* For a fixed obstacle,
  arena wall or crash barrier without that range, the GM enters its height in feet when tagging it
  (`heightFeet` in the terrain flag, separate from climbing distance). Measure up from a saved bottom or
  down from a lone top. With neither bound, measure from elevation zero. This is our reading for #589,
  decided 2026-12-25 under Sacha's standing instruction. No standard object height is assumed.
  A legacy tag with no usable height still needs a GM decision until edited. Damage preserves the height.
- A5. *A vehicle that comes down inside an object's outline* (it was passing over a low wall when it dropped to the
  wall's height) is judged against the outline's nearest face, like any other contact.

**Limits.**
- Flights with no known height (a jump or vault saved before its arc was kept) still only name what they cross.
- Coming straight down onto an object at the landing is reported at the landing, as before.
- A slide in the air stops short of another vehicle only when that vehicle is at the sliding vehicle's height.
- The rest of a vault after a hit is the GM's to decide, as before.
- Live Foundry checks are listed on [#186](https://github.com/sachamm/ballistic-asphalt/issues/186).

### Collisions with a long counter, and running small vehicles over, December 25, 2026 (Issue #22)

Source: Compendium (1990) pp. 9, 19 and 63, read from the page images.

- Oversized vehicles collide by the rules cars use (p. 19). Nothing in the collision procedure changes for a bus:
  the type, the speed, the damage and the speeds after come from the same tables.
- A long vehicle is armored in ten places, with each long side split into a front and a back half (p. 63). A
  collision on a side therefore lands on one half.
- A ten-wheel truck or anything larger that hits a cycle in any collision but a sideswipe may drive over it. One
  die is rolled: 1 or 2 is an ordinary collision, 3 to 6 runs the cycle over (p. 19).
- Buses and big rigs can also run over compact and subcompact cars and light and medium trikes (p. 19).
- A vehicle run over stops, and takes twice the ordinary collision damage shared evenly over the whole vehicle.
  The big vehicle drives on over its counter (p. 19).
- For the big vehicle that is one more hazard on top of the collision's own: D1 for a cycle (pp. 9, 19), D3 for a
  car or a trike (p. 19).

**In the system.** `longCollisionPlace` in `module/rules/collision-contact.mjs` names the half from the point of
contact, and `counterCollisionGeometry` and `selectCollision` use it when a vehicle is long. The GM's facing lists
add the two back halves when the world holds a long vehicle. A scrape along a fixed obstacle, rubble or a wall
uses `longSideHalf` in `module/rules/fixed-obstacle-collision.mjs`, and a person on foot hit by a long vehicle
uses the person's place along the side. The canvas preview draws the half. The run-over rule is
`module/rules/run-over.mjs`; the GM collision command rolls its die with the damage, and the sheet preview says
when a die will decide. Tests: `tests/long-counter-collisions.test.mjs`.

Buses are now offered together (`BUSES_OFFERED = true`, December 26, 2026; Q175, after live Foundry v14 checks passed on [#186](https://github.com/sachamm/ballistic-asphalt/issues/186) comment 8087688347).

**Our readings** (L1 to L12). Decided as written under Sacha's standing instruction of 2026-12-25 (build the recommendation for open details; raise only what is major).
- L1. *The half of a long side that is struck is the one the point of contact lies on.* The pages give the ten
  places and send collisions to the car rules; they do not say which half a collision strikes.
- L2. *Contact exactly at the middle of the side counts as the front half.* The GM may name the other.
- L3. *When the GM names "left" or "right" on a long vehicle, that is the front half*, as everywhere else on a
  long vehicle's record. The back halves are named apart.
- L4. *Against a fixed obstacle, the half whose edge lies nearer the obstacle is struck*, and the front half when
  neither is nearer or both reach into it.
- L5. *All three buses can run small vehicles over, the minibus included.* The page says buses.
- L6. *In a rear-end or a T-bone only the ramming vehicle can run the other over; in a head-on either can.* A
  cycle that drives into a bus's side is not run over. The page says the big vehicle "hits" the small one.
- L7. *The big vehicle's own side of the collision is unchanged*: its damage, its speed after and its collision
  hazard are worked out as usual, and the run-over hazard is added to that hazard as one control roll.
- L8. *"Shared evenly over the whole vehicle" is an equal share to each of the small vehicle's six armor places*
  (front, back, both sides, top and underbody), with spare points going to the first places in that order. What a
  place's armor does not stop goes on inside the way collision damage does. The other reading gives every tire,
  weapon, power plant and person a share of its own.
- L9. *The doubled figure is twice the damage the small vehicle would have taken*, after its own ramplate or a
  lightweight frame has been counted.
- L10. *The stopped vehicle's collision hazard is one step for each 10 mph it lost*, as for any speed change in a
  collision, and never less than the ordinary collision would have given it.
- L11. *No run-over is rolled while either vehicle is falling, jumping or vaulting, or when the big vehicle is
  standing still or the collision has no impact speed.* A parked bus that is hit drives over nothing.
- L12. *After a run-over the counters are left where they are*; the continued contact is recorded, so driving on
  over the small vehicle is not a second collision.

**Limits.**
- Each share is checked before anything is written and read again as applied. Exterior excess follows #580.
- Against a fixed obstacle the GM cannot name the half; the nearer one is always used (L4).
- A vehicle run over takes its shares one after another. If one fails to save, the collision is reported as
  interrupted with its numbers, as any collision is, and is not repeated.
- A roll onto a long vehicle's side (a crash-table result) still damages the front half of that side only.
- Ten-wheel trucks and big rigs are not bodies in play; the rule already names what a ten-wheel truck can run over.
- Live Foundry checks are listed on [#186](https://github.com/sachamm/ballistic-asphalt/issues/186).

### Ditch falls, December 21, 2026 (Issue #13, slice b)

Classic p. 24: a vehicle that tries to cross a 2–4 ft ditch at less than
20 mph falls in. It strikes the opposite side without losing speed first, and the
impact damage is not reduced. Sacha's ruling of 2026-12-24 extends the fall to 20 to under 25 mph on a
2–4 ft ditch and to any ditch over 4 ft without a ramp (see "Ditch crossing:
Sacha's ruling"). The GM `ditchFall` command (`module/services/gameplay.mjs`, through the
fixed-obstacle collision path) resolves it for a ditch Region the counter
touches. The pure rule is `ditchFallCollision` in
`module/rules/fixed-obstacle-collision.mjs`, and the tests are in `tests/ditch-fall.test.mjs`.

- Eligibility comes from the existing ditch crossing rule. Any other outcome is
  refused before dice with the rule's reason: a crossing or a ramp jump. A stationary
  vehicle is refused.
- The fall is a Head-On at the vehicle's speed with its leading face (front, or
  rear when reversing). The ram dice are those for that speed (p. 20), times
  the vehicle's DM.
- The vehicle stops (final speed 0) and records its stop time. The control
  hazard is the Head-On speed change: one step per 10 mph, at least D1 (pp.
  20–21). The contact is recorded like a fixed-obstacle contact and kept while
  the counter touches the ditch, so a fall is not repeated in place.

Interpretations confirmed by Sacha on 2026-12-23, as built:
- **The far wall does not break.** p. 24 gives no DP for it and says the
  vehicle takes "full damage for its speed". Here the wall is a fixed object
  (p. 22) with no DP limit, so the vehicle takes all the ram damage it gives and
  the ditch Region is not changed.
- **No bumper spikes.** Spikes add to the damage a vehicle gives, as in the
  fixed-obstacle collision.
  Against a wall that cannot be damaged they would only increase the vehicle's
  own damage, which the "full damage for its speed" wording does not suggest,
  so they are not rolled.
- **The GM triggers the fall.** Movement still stops at the ditch and reports
  the fall; the GM then resolves it from the record sheet. Sacha added that
  striking the ditch's opposite side brings the car to a halt, which is what
  the command already does (final speed 0, reported as stopping in the
  ditch). Where the counter rests in the ditch, and how the vehicle gets out,
  stay with the GM, since p. 24 does not say.

Limits: the command uses the vehicle's speed when the GM resolves the fall,
which is the speed movement reported unless the GM changed it in between. A
contact record names the Region, not its terrain kind: if the GM retags a
Region from fixed obstacle to ditch (or back) while a counter still touches it,
the earlier record stands until a phase end finds the counter clear.

### Vehicles and rubble, December 23, 2026 (Issue #13)

Classic p. 37 says vehicles cannot drive into rubble, but gives no procedure
for a vehicle that is pushed or slides into it. Sacha decided on 2026-12-23
(option 3, combined) how the system handles this:

- **Planned moves are refused.** A move the driver chooses (straight, maneuver
  or the first stage of a special maneuver) whose path would enter a rubble
  Region is refused before anything is written, and the refusal names the
  rubble. A counter in a jump flight is not refused: rubble at its height is
  reported for the GM (see "Hitting things while falling or jumping"). The check is `rubbleEntered` (`module/rules/rubble-vehicles.mjs`),
  called from `planVehicleMove`. A counter that starts in rubble, because the
  GM placed it there, may drive out of it but may not stay in it.
- **Forced moves are never refused.** Crash movement (skids, fishtails, spins
  and rolls) and a later stage of a T-stop or bootlegger reversal already
  under way are cut where the counter first meets the rubble. The counter is
  saved against the rubble's edge, and the report asks the GM to resolve the
  collision (`rubbleStop`, used by `resolveCrash` and `continueSpecial`). Since
  no forced move is ever refused, a vehicle can never be stuck with movement
  it is not allowed to make. A vault is not cut at rubble. Rubble at its height is reported for the GM,
  as other solid things are (see "Hitting things while falling or jumping").
  The cut is at the first real entry, so a counter saved half a pixel into
  the edge, or one leaving one arm of a rubble Region, still moves until it
  meets the rubble. A counter that starts in rubble and would stay in it (the
  GM placed it there, or it landed there) stays where it is, and the report
  asks the GM to resolve the collision or reposition it.
- **The collision.** The GM resolves it from the record sheet's GM adjudication
  panel (the `rubbleCollision` command), through the same fixed-object
  collision path as ditch falls. Rubble is an immovable object (p. 22) that
  never breaks: it has no DP limit, the vehicle takes all the ram damage it
  gives (its modified ram roll times its DM), and the Region is not changed.
  The GM picks Head-On or Sideswipe as for any fixed object. A Head-On is at
  the vehicle's speed with the leading face and stops it. A Sideswipe is at
  its Swipe-Speed on the side the GM names, keeps its speed and slides along.
  No obstacle DM is asked for, because the rubble is never destroyed. Bumper
  spikes are not rolled, as for a ditch's far wall. The control hazard is the
  speed change of a Head-On, or the Swipe-Speed of a Sideswipe, at one step
  per 10 mph and at least D1.
- **Repeated contact.** The collision is recorded like other fixed-object
  contacts and kept while the counter touches the rubble. A later forced move
  that presses into the same rubble leaves the counter where it is, and the
  report says this is continued contact, not a new collision (p. 20). The
  command refuses a repeat until a phase end finds the counter clear.
- **Edge tolerance.** Foundry saves whole pixels, so a counter stopped at the
  edge may be saved up to half a pixel into the rubble. Vehicle checks for
  being in rubble use the counter shrunk by that rounding on every side
  (`rubbleFootprint`), so a counter resting at the edge never counts as in the
  rubble, while one moved any real distance into it does. A forced move that
  starts saved that slightly into the rubble stops no deeper in it than it
  started, so repeated saves cannot creep the counter in. A counter in rubble
  that has already collided with it is told that the contact continues, not
  offered a second collision.

Pedestrians are not affected: they still move through rubble one square per
turn in phase 1 (see Pedestrians in rubble). A vehicle that lands in rubble at
the end of a jump, or that the GM placed there, is still reported for the GM,
who can resolve it with the same control or reposition the counter. Tests:
`tests/rubble-vehicles.test.mjs`.


## Curbs, crash barriers and banked turns, December 24, 2026 (Issue #12)

Three more terrain Region kinds the GM can mark: `curb`, `crashBarrier` and
`banked`. The GM terrain form offers all three.

### Curbs

Classic's main hazard list (p. 15) and a later scenario page (p. 62) give
different difficulties for hitting a curb. Sacha ruled on 2026-12-24: "D3 for
every curb". The option as put to Sacha: it follows the main hazard list over
p. 62's D1; a curb counts once per phase, like other obstacles, and does no
tire damage. The GM marks curbs on the map.

The coordinator's readings (not Sacha's), as built. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- A curb is a terrain Region kind that uses the once-per-phase record (see
  "Repeat entries: Sacha's ruling").
- Crossing it in either direction is a D3 hazard.
- A curb is not a fall.

My choices. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
A curb is "crossed" when the counter enters its Region, as for an
obstacle, so the GM draws it as a narrow strip along its line. A curb under the
counter as a move begins counts as already met. A counter in the air passes
over it. Like any hazard met in a move, it uses the surface under the car
where it happens.

### Crash barriers

Classic p. 5 has a car that hits a crash barrier take half damage; p. 22 covers
fixed objects. Sacha ruled on 2026-12-24: "barriers can't be broken and stop
the car". As put to Sacha: the car takes half its normal crash damage, rounded
down, and a head-on hit stops it dead, as with the wall of a ditch; a sideswipe
slides along it, as with any fixed object.

The coordinator's readings (not Sacha's), as built. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The damage is halved after the vehicle's damage modifier and before armor.
- An unbreakable barrier has no DP to enter in the form.

How it is built (my choices). *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
A crash barrier is its own Region kind, not a
fixed obstacle with a flag, so nothing that reads a fixed obstacle's DP
(grenade blasts, the collision's DP save) can meet one without a DP.
`crashBarrierCollision` (`module/rules/fixed-obstacle-collision.mjs`) works
out the collision, and the fixed-obstacle collision command resolves it:

- "Normal crash damage" is the full ram damage the vehicle gives (its modified
  ram roll times its damage modifier, rounded down), as against a ditch wall or
  rubble. The vehicle takes half of that, rounded down. The barrier takes none
  and its Region is never written.
- A Head-On is at the vehicle's speed and stops it. A Sideswipe is at
  Swipe-Speed, keeps the vehicle's speed and slides along the barrier.
- No obstacle damage modifier is asked for: it only sets the speed after a
  breach, and a barrier is never breached.
- Bumper spikes are not rolled, as for a ditch wall or rubble: they would add
  only to damage the barrier never takes. This also means they do not add to
  the damage that is halved. The coordinator accepted this because Sacha ruled
  the same way for ditch walls. It is not a ruling by Sacha on barriers.
- The control hazard is the usual one for the collision: one level per 10 mph
  of speed lost in a Head-On, or per 10 mph of Swipe-Speed, at least D1.
- A move that reaches a barrier is resolved by the game, as at a fixed obstacle
  (see "A move that drives into a fixed object"). Continued contact is not a new collision.
- Grenade blasts leave a crash barrier alone (it has no DP).
- The same collision command resolves a plain fixed obstacle (needs its DM,
  loses DP), an arena wall (#290: keeps its DP, saves a breach) and a crash
  barrier (no DP, half damage). A test runs all three through it.

### Banked turns

Classic p. 15: a banked turn makes bends and swerves toward the inside one
level easier and those toward the outside one level harder; drifts go the
other way; a very steep bank makes it two levels. The conditions rules already
applied this from a bank the GM set by hand on the vehicle, as the inside
lying to the vehicle's left or right. No ruling was needed.

A `banked` Region carries the map direction of the inside of the turn
(clockwise degrees, 0 up the map, as counter rotations are) and whether it is
steep. `module/rules/banking.mjs` turns that into the existing setting for one
vehicle, and `planVehicleMove` applies it to the maneuver's difficulty, so the
preview shows it too. The move's report names the Region and the bank used.

The coordinator's readings (not Sacha's), as built. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- Banking applies to a maneuver when the car's centre is in the banked Region
  at the start of the maneuver.
- Overlapping banked Regions with different settings are left to the GM: the
  bank set by hand applies and the report says so.
- Inside and outside follow from the marked direction, whichever way the car
  is facing.
- A car facing within 45 degrees of the marked inside direction, or of its
  opposite, counts as flat (it is driving down or up the slope); otherwise the
  inside is to its left or right, whichever side the marked direction is on.
  Exactly 45 degrees counts as flat.
- A curved bank can be marked with several Regions, each with its own
  direction. The form's hint says so.

My choices. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
Inside a banked Region its bank replaces the hand-set one for that
maneuver; outside every banked Region the hand-set bank still applies. The
Region's bank is not written to the vehicle's road conditions: a bank changes
only maneuvers, so nothing else would read it. A counter in flight is on no
bank. Regions marked with the same direction and steepness agree.

Tests: `tests/curbs-barriers-banking.test.mjs`.

## Evening-out, December 21, 2026 (Issue #12)

Classic p. 14: after a maneuver that leaves the counter parallel to the grid
lines, the owner may shift it by less than a square, in any direction, to line it up
with the grid. The shift is rated D0 and leaves speed and handling
unchanged. The `evenOut` encounter command and the sheet's "Even out
onto the grid" control apply it:

- The counter must face a multiple of 90 degrees, and its length and width
  must be whole quarter-inch squares.
- For each axis that is off the grid, the owner chooses which grid line to
  move to. The near edge (left or top) lands on that quarter-inch line, so the
  move on each axis is under one square. An axis already on the grid takes no
  direction.
- There is no control roll. Speed, handling and the phase's movement are
  unchanged by evening-out itself; only a resulting road-surface change
  alters handling, as after an ordinary move (ruling below).

**Sacha's ruling, 2026-12-24 (recorded on #12), option a.** Items 1 to 3
below (When, Grid, and Contact apart from road surfaces) are confirmed as
written. Item 4 is changed: the shift may put the car on a different road
surface, and the surface is then worked out again for the whole car under
the mixed-surface ruling (Surfaces under the whole counter, above).

How the change is built (implementation choices). *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- Surface Regions (paved, gravel, off-road) no longer count as something new
  to touch, and the check that the counter's centre keeps one surface is
  gone. Every other terrain Region, road field and counter still refuses the
  shift.
- Once the counter is confirmed at the checked position, `settleSurfaceRegion`
  settles the surface and the straddle for the whole counter, the same code
  an ordinary move uses: any part counts, the worst surface wins, the straddle
  is recorded when the wheels are on different surfaces, and unmarked ground
  takes the scene's setting. A surface change shifts handling class and
  handling status by the off-road difference exactly as in an ordinary move.
  Evening-out itself still costs no handling, makes no control roll, changes
  no speed and triggers no hazard.
- The settlement comes after spend, move and read-back. Its write is guarded
  by the conditions snapshot and judged by read-back, as for a move, and a
  failure is reported in the result (the GM sets the surface). A settlement
  that throws is caught and reported the same way, so the saved shift is
  still reported as done. The phase's use
  is spent by then and never refunded, so a retry is refused and cannot apply
  the surface twice. A counter update that is redirected settles no surface:
  it is already reported for GM review.

The readings as put to Sacha:
- **When.** Evening-out is allowed in the phase of a maneuver move (any kind
  other than straight), once per phase, after the maneuver. It doesn't use up
  the phase's one maneuver, since it is part of coming out of one. Only the
  counter that made the maneuver may even out, and only while it is still
  where the maneuver left it (not after it has moved, turned or changed scene
  level, or been resized). Its landing snapshot (saved position, size,
  rotation, scene level and elevation) is read as it lands, before road
  effects, along with a stamp counting the changes the GM's client has seen to
  the token (Foundry keeps no modification time on tokens). Every pose
  confirmation compares that whole snapshot. Any later
  change to the token, even a move away and back, changes that stamp and ends
  eligibility. The count is lost if the GM's page reloads or another GM takes
  over; evening-out is then refused with that reason, so the
  check fails closed, including after unrelated edits to the token. Braking and special-maneuver continuations don't qualify. It
  is refused while a crash or special maneuver is pending.
- **Grid.** Grid lines are every quarter inch from the canvas's upper-left
  corner (including any blank border), the origin the movement preview reports. Saved token positions are whole
  pixels, so a counter within half a pixel of a line counts as on it and keeps
  its saved coordinate on that axis, and the
  contact check below uses the whole-pixel position the token will be saved at.
- **Contact.** Nowhere in the area it sweeps may the move bring the counter
  into contact with anything it was not already touching: terrain Regions (surface Regions excepted since the 2026-12-24 ruling),
  road fields such as oil or mines, and other vehicle or pedestrian counters
  on the same scene level. Evening-out is a tidy-up, not travel, so it
  triggers no hazards or zone effects. Only the GM's refusal names what would
  be touched, since a player may not be able to see it.
  Ending exactly edge to edge with something (a road field included) is not
  contact, as for movement and terrain elsewhere. Road fields are checked on
  the counter's level, as ordinary movement treats them (a field with no
  recorded level on every level); terrain Regions follow the counter's level. (Until the 2026-12-24 ruling,
  the counter's centre also could not pass over or end on a different road
  surface, because evening-out settled no road conditions.) Walls and
  scene bounds are checked with the same native endpoint check as ordinary
  movement, and a move they would shorten is refused.
- **Recording.** A maneuver move allows evening-out only when the counter is
  saved at the maneuver's end. The record is written after the move's road
  effects, so a failure there is reported and the move still completes.
  The record is confirmed by reading back all of it, the whole snapshot
  included.
  The phase's use is the source of truth. Evening-out runs every check, then
  spends the use with a confirmed write before the counter moves. It then
  repeats the same checks against the scene as it now stands, with no await
  before the counter update. If that second check refuses, nothing moved and
  the use is refunded through a guarded write; the report then says separately
  whether the counter can still even out, since an edit in between may have
  ended its eligibility. If the refund cannot be saved, the use stays spent. Every write is judged by reading it back, whether or not
  the call threw. A spend that is saved but reports an error is refunded
  (nothing has moved); if that refund cannot be confirmed, the outcome is
  reported as uncertain for the GM. A counter update that is saved but reports
  an error counts as done. A landing whose token's changes are not tracked
  records no eligibility, and the move result says evening-out is unavailable.
  Once the counter update has been attempted, the use
  stays spent: a refused update leaves it spent, and an update that puts the
  counter anywhere but the checked snapshot (position, size, rotation, level
  or elevation) is reported to the GM for
  review. Moving the counter back to where the maneuver left it never regains
  the use.

Tests: `tests/evening-out.test.mjs` (the surface cases added 2026-12-24).

## Jumping, falling, and edge drops, December 14, 2026

The pure rules module `module/rules/jumping.mjs` and its behavioral tests in
`tests/jumping.test.mjs` implement a bounded slice of Classic 2014 (PDF SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`, printed/PDF
pp. 15–16) corresponding to inventory candidates `terrain.jump-launch`,
`terrain.jump-landing`, `terrain.fall-flight-and-impact`,
`terrain.unsupported-corner`, `terrain.side-over-edge` and
`terrain.end-over-edge`.

Sourced numeric and procedural outcomes from pp. 15–16:
- Ramp takeoff yields 15 feet (1 tabletop inch) of flight per 10 mph above
  20 mph on 20–40 degree inclines, half that distance on 15–19 or 41–45 degree
  inclines, and no jump launch outside 15–45 degrees.
- Jump landing imposes a D1 base hazard plus +1 per complete 30 feet of flight,
  modified by -1 on a downward landing slope or +1 on an upward slope; each
  non-solid tire rolls 1d6 and takes 1 point of damage on 1–3.
- Upward launches use jump rules first and fall if no solid ground lies at the
  end of the jump. Airborne vehicles cannot accelerate, decelerate, maneuver or
  start another jump; weapon fire remains permitted at -2.
- The 16-row fall table spans quarter-inch through four-inch drops (`0.25"`
  through `4"`, 2 through 10 elapsed phases, `1d6-2` through `3d6` collision
  damage), counted from the phase in which the vehicle completely leaves
  support and assessed at the start of its first movement phase at or after
  landing.
- Support corners are four for cars, two for cycles, and three for trikes
  (single front, or single rear on reversed trikes). Dropping one corner applies
  temporary all-tires-lost corner consequences (HC -2, handling loss to -6, D6
  hazard) that clear on ground return. Dropping a lateral side requires a
  control roll (success: underbody impact and 30 mph/turn deceleration; failure:
  roll one side per movement phase, landing handling -6, control check at
  original speed, ignition on 4–6 on 1d6). Dropping the front or rear end flips
  one facing per movement phase (`underbody`, `front`, `top`, `back`, reversed
  for rear drops), with front-first landings tipping onto `top` for `1d6`
  (30 mph/turn roof slide) and rear-first landings tipping onto the tires for
  `1d6` per tire (normal driving).

Implementation policies and open obligations (distinct from source approval):
- Linear scaling of intermediate takeoff speeds (`(speed - 20) * 1.5` ft),
  flooring slope-modified landing difficulty at `0`, skipping already-destroyed
  or missing tires during jump landing checks, applying the literal Classic
  p. 16 landing-facing settle rule (`front` -> `top`, `back` -> `tires`) for
  both front and rear end drops were implementation policies. On 2026-12-24
  Sacha confirmed three of them: the takeoff scaling, the landing difficulty
  floored at 0, and the tipping rule for end drops. Skipping destroyed or
  missing tires stays an implementation policy. The same ruling replaced the
  refusal of other fall heights; see Fall heights between and beyond the
  printed rows below.
- The `docs/classic-procedures.json` worksheet entries remain unfrozen;
  independent source-review signoff of the 16-row fall oracle and complete
  contracts remain open.
- The Foundry services and scene persistence are built: the jump-landing
  command (#103), flight state between takeoff and landing (#111), fall
  timing and impact (#211), and scene edges with corner, side, end and full
  drops (#213, #216). See the sections below. Live Foundry verification
  remains open and is tracked under #186.

### Jump-landing service command, December 20, 2026

`module/services/jumping.mjs` wires `jumpLaunch` and `jumpLanding` into a
GM-only `jumpLanding` encounter command with a GM sheet control. It is tested
in `tests/jump-landing-workflow.test.mjs`. It uses the same Classic 2014
source and pages (pp. 15–16). Crash Table 2 is used for the landing hazard
because Classic p. 10 assigns Table 2 to hazards. The GM places the counter
at the landing point first, as with collision positioning.

Implementation policies (not settled source contracts):
- The takeoff speed is the vehicle's saved speed magnitude when the command
  runs. Airborne vehicles cannot change speed, so this equals the launch speed
  if the GM resolves the landing before the vehicle's next speed change.
  Reverse travel uses the magnitude; the source does not distinguish direction.
- Solid tires are exempt when the vehicle design's tire type is `solid`.
  Missing, wheel-lost and zero-DP tires are skipped (the existing pure-rule
  policy). Landing tire damage bypasses wheelguard interception because it is
  not an attack.
- Tire damage and its tire-loss consequences resolve before the landing
  hazard. Pp. 15–16 do not order the two.
- A slope-reduced D0 landing still goes through the normal control check,
  matching the existing GM hazard command. Road-condition difficulty applies
  as it does for other hazards.

Wheels-down fall timing and impact are wired (next section), and so are scene
edges with the single-corner drop and the side, end and full drops ("Scene
edges and the single-corner drop" and "Side, end and full edge drops",
below).

### Wheels-down fall impact, December 23, 2026

P. 16 does not name the armor location for a plain fall ("collision damage
assessed to the vehicle"), and it does not say whether the collision damage
modifier applies. Sacha decided both on 2026-12-23 (issue #209):

- The fall table's damage is divided equally among the tires still on the
  vehicle. Destroyed or missing tires get no share.
- Remainder points go one each to tires chosen at random.
- Points beyond a tire's remaining DP carry on to the underbody. With no tires
  left, the whole amount goes to the underbody.
- Solid tires are exempt: a vehicle on solid tires takes no damage at all from
  a wheels-down fall.
- The collision damage modifier does not apply; the table's dice are used as
  printed.
- Fall heights between or beyond the 16 printed rows follow Sacha's ruling of
  2026-12-24; see Fall heights between and beyond the printed rows.

`module/rules/falls.mjs` holds the split and the fall record. It is tested in
`tests/falls.test.mjs`. `module/services/falls.mjs` wires two GM-only
encounter commands with a GM sheet control:

- **Record fall** saves the height, departure phase and speed, and the fall
  table's landing and impact phases.
- **Resolve fall impact** is refused until the impact phase. It rolls the
  table's damage, then picks remainder tires one at a time with 1dN among the
  tires not yet picked. The tire and underbody damage is queued as hits for
  phase end. The encounter save that queues them also records the fall's id,
  so a repeated request never queues the fall twice. The vehicle's fall record
  is removed last.

Implementation policies (not settled source contracts):
- A roll below 0 (for example 1d6-2) does no damage.
- Each tire's queued damage is capped at its DP when the impact is resolved.
  Its excess goes to the underbody hit. Fall damage to tires is not intercepted
  by wheelguards and causes no damage hazard; tire-loss consequences follow the
  ordinary tire rules when the hits resolve.
- Movement and weapon fire during the fall: see Moving and firing while
  falling, below.

### Moving and firing while falling, December 25, 2026

Issue #37, after a live check found a falling vehicle could still brake, turn
and fire without a penalty. Rechecked on the page image of Classic 2014, p. 16,
the Falling text:
- In flight a vehicle keeps its speed and heading: no acceleration, braking,
  maneuver or further jump. Its weapons fire at −2.
- It keeps going forward meanwhile. The printed example has a car at 20 mph
  drive off a 1" cliff and hit the ground after 2" of forward movement, at the
  start of its move in the landing phase. A vehicle that goes over by its side
  or end continues at its original speed.

So from the moment a fall is recorded, by the GM or over an edge Wall, until
the GM resolves its impact:
- Speed changes and every move but a straight one are refused, and so are a
  special maneuver's later stages, spinout recovery and evening out. Once the
  impact phase arrives, straight moves and crash travel are refused too until
  the impact is resolved.
- Nothing else slows or speeds it up: coasting, lost wheels, engine faults, a
  steep road, water, scheduled deceleration and a skid's slowdown wait or are
  skipped, as in a jump flight.
- All weapon fire that takes the −2 in a jump flight takes it in a fall, and
  gravel or oil below no longer counts.
- The vehicle goes over no edge again during the fall. The record keeps the
  ids of the edge Walls it went over (`edges`). Crossing any other edge is
  reported to the GM and records no new drop.

Implementation policies (not settled source contracts):
- Sacha's 2026-12-23 decisions for a vehicle in flight (issue #205) are read as
  covering a fall: personal weapons and thrown grenades used aboard take the
  −2, and dropped weapons have no effect.
- A special maneuver under way when the vehicle drops is kept and waits for the
  landing. The GM waives the movement it cannot make.

All three questions this left open were ruled by Sacha on December 25, 2026; see
"Hitting things while falling or jumping" below.

Code: `offGround` in `module/rules/airborne.mjs`, `requireFallMovement` and
`requireStillFalling` in `module/rules/falls.mjs`. Tests:
`tests/falling-controls.test.mjs`, which presses the sheet's own buttons as the
vehicle's owner.

### Hitting things while falling or jumping, December 25, 2026

Issue #37. **Sacha's ruling, December 25, 2026:** "a falling or jumping vehicle
should hit things on the way down if they intersect with the fall/jump". This
replaces the earlier rule that a vehicle in the air passes over everything.

**Heights used.**
- *A falling vehicle.* Classic 2014, p. 16, gives how long each fall takes. A
  vehicle that has fallen for some phases is as far down as the tallest fall
  the table finishes in that time, and it moves evenly between phases. A 1"
  fall is 15 ft up at the start, 11.25 ft after two phases, 7.5 after three,
  3.75 after four and down after five (`fallHeightFeet`).
- *What it can hit.* A vehicle is as high as its body (3.75 ft to 11.25 ft;
  see "Vehicle heights by body") and a person on foot 5 ft. A wall, fixed
  obstacle, crash barrier or rubble is as high as its Region's saved elevation
  range. Until Sacha's ruling of December 25, 2026 was built, every vehicle
  was 3 ft high. Every vehicle's height in these rules is read through
  `vehicleHeightFeet` (`module/rules/cloud-lines.mjs`).
- *Where the ground is.* A counter saved at the same elevation as the falling
  one stands on the ground below the drop, because many scenes save no
  elevations. Counters saved at different elevations are compared by those.
- *Where the counter is after it lands.* **Ruled by Sacha, December 25,
  2026:** at landing the counter's saved elevation is lowered by the fall's
  height, to the ground it fell to. The road, terrain, walls and counters
  under it are then read at that elevation, and a wall standing on that
  ground is offered by the collision controls. The counter and the vehicle
  are separate documents, so the landing first lowers the counter in one
  Token update that also marks the fall on it (`flags.ballistic-asphalt.landedFall`,
  the fall's id and the feet lowered), read back before the fall record is
  removed. A repeat that finds the mark lowers nothing; if the record's
  removal fails the counter is put back (`lowerCounter` in
  `module/services/falls.mjs`). *Our reading, decided under Sacha's standing instruction of 2026-12-25 ("go with your recommendation for all edge cases, raise anything major to me"):* the
  counter is not lowered below the lowest floor of the scene's levels. A
  scene with no elevations saved therefore keeps the counter where it is,
  which is where the reading above already puts the ground. When the fall
  would end below that floor the GM is told how far and sets the elevation
  if the ground really is lower. A wall the vehicle came down onto that stands wholly above the
  landing elevation is still reported to the GM.
- *Landing level (#623, December 26, 2026).* In the live check for #186,
  part 6, Foundry 14.371 kept the original level when a counter fell from
  30 ft to 15 ft. Our reading for falls and jumps is to take the highest
  floor at or below the arrival elevation. Keep the current level if it
  ties for highest or there is no eligible floor. Otherwise scene order
  breaks ties. Save level, elevation and the landing mark together and
  read them back before checking edges on the new level. A pedestrian who
  steps off an edge checks only roofs on that same destination level. Restore all three
  if the landing fails. A counter already below every floor keeps its level.
  See `landingLevel` in `module/rules/falls.mjs` and the tests in
  `tests/fall-contact.test.mjs` and `tests/catalog-falls.test.mjs`.
- *A vault.* Page 18 gives only the 1 to 6 inches it flies. **Sacha's ruling,
  December 25, 2026:** it follows the arc of a 45 degree launch, so its height
  in inches is the distance flown times (1 − distance flown ÷ whole distance).
  A 2" vault peaks at 7.5 ft (`vaultHeightFeet`).
- *A jump.* Pages 15–16 give only its distance. **Sacha's ruling of December
  25, 2026, as read by the coordinator; the arc is pending Sacha's correction
  if wrong:** Classic stays the default and keeps its distances, with the arc
  of the ramp's angle for height. Asked to choose, Sacha said "make it an
  optional rule set", which the coordinator reads as: the Catalog From Hell's
  jumping and falling become an optional rule set (separate work, not built
  here). The height in feet is the distance flown times (1 − distance flown ÷
  whole distance) times the tangent of the ramp angle. A 4" jump from a 30
  degree ramp peaks at 8.7 ft (`jumpHeightFeet`). It is measured from the
  ground the jump left, which is taken to be the ground it lands on.

**What happens.**
- A falling, jumping or vaulting vehicle hits a person on foot whose height it is at
  when its counter reaches them, by the pedestrian collision rules. It does
  the same to anyone under it when it lands, after a fall, a jump or a vault.
- Another vehicle at its height stops the move with "resolve the collision
  instead", as on the ground, and the GM resolves it with the collision
  control. A vehicle on the ground passes under a falling or jumping one
  until that one is down to its height. Landing on a vehicle is reported for the GM to
  resolve the same way.
- A fixed obstacle at its height is resolved by the game since Issue #22 (see
  "The same in the air"). Where the game cannot, it is reported, and the GM places the
  counter at contact and uses the collision tools; whatever lies beyond it on
  that move is then reported and not applied.
- What the path clears is not hit.
- Driving over an edge Wall divides that move: up to the drop it is on the
  ground, and from there it is falling from the edge's height.
- **Sacha's ruling, December 25, 2026:** a jump whose length a hit in the air
  has changed follows the same arc shape over its new length, from the point
  of the hit, so what it then crosses is resolved like the rest. What was left
  of the first arc is fitted to the distance now left (`arcPosition` in
  `module/rules/airborne.mjs`): the height is unbroken at the hit and the jump
  comes down at its new end. The flight record keeps where the hit came
  (`reachFrom`) and how far along the first arc it was (`reachArc`). A record
  saved after a hit but before these were kept has no known height: what its
  path crosses is still named once for the GM.

**After a hit in the air. Sacha's ruling, December 25, 2026:**
- The vehicle goes on at the speed the collision leaves it and lands in the
  same phase as before. A falling vehicle keeps its fall height and landing
  damage. The fall record is not changed. No move is allowed from the landing
  phase on (`requireStillFalling`).
- A jumping vehicle covers less ground, in proportion to its new speed, and
  one that was stopped comes down where it is. Nothing else changes a flying
  vehicle's speed, so a speed other than the one last counted means a hit.
  The distance left is then scaled, and the next move or the landing saves it
  in the flight record as `reach` and `reachSpeed` (`flightAtSpeed`).
  Flights saved before this change have neither field and read as before.

**The ground. Coordinator's reading, stated to Sacha:** things that act only on
contact with the ground do nothing until the vehicle is at their height,
normally when it lands. So while a vehicle falls, mines, spikes, oil, ice,
debris, water, curbs, ditches, the road surface, drowning and phase-end road
effects are all skipped, and control rolls ignore the road under it. When the
impact is resolved the ground under the counter is a fresh contact, as after a
jump. A vehicle that does not land on its wheels gets the people under it
hit, and the road fields and terrain under it named for the GM.

**Landing across the edge. Sacha's ruling, December 25, 2026:** a vehicle
that lands with part of it still over the edge it fell from stays where it
landed, and that edge is ignored until the vehicle has driven clear of it.
The landing saves those Walls' ids in `turnState.edgesBehind`, in the same
write that removes the fall record. A move that ends with no part of the
counter across such an edge removes it from the list.

**A bootlegger or sideways stop under way at the drop. Sacha's ruling,
December 25, 2026:** it stays as built. The maneuver is kept and does nothing
while the vehicle falls. The drop's report and the refusal both tell the GM
to waive the movement it cannot make and to decide how the maneuver ends
after the landing.

Readings Sacha confirmed on December 25, 2026, except the second, which Sacha
changed:
1. A vehicle that comes down on a person has no face that met them first. It
   rams them with the face that leads, a T-bone at its own speed. A falling
   vehicle that lost control still makes the D3 hazard check; a rolling or
   vaulting one does not.
2. **Changed by Sacha:** "a vaulting vehicle changes height depending on which
   side is up". On its wheels or roof a vaulting or rolling vehicle is as high
   as its body; on its side, as high as its counter is wide; on its nose or
   tail in an end-over-end vault, as high as its counter is long
   (`turnedHeightFeet`, `tumbleOf` in `module/rules/vehicle-heights.mjs`).
   *Our reading of when, for Sacha:* page 18 turns a vault half over for each
   inch it flies, so it is on its wheels for its first half inch and makes a
   quarter turn every half inch after that. A roll uses its own count of
   quarter turns, and a vehicle a roll left on its side stays that high. A
   vault's own move reads the height at each point along it; anything else
   reads the vehicle as it is at that moment. The height is used for what it
   hits in the air and what hits it; lines of fire still use the body's
   height.
3. The landing after a jump cut short still uses the takeoff speed and the
   full jump's hazard, as the landing rule already reads them from the record.
4. A vault that hits something goes on at the speed it was left with. Whether
   its remaining inches are cut short is not ruled, so the GM is told to
   decide.
5. If a hit speeds a jumping vehicle up, the distance left grows in the same
   proportion.

Left to the GM, with a message: every crossing on the path of a jump whose
record was saved after a hit but before its arc was kept; a solid
Region with neither a usable elevation range nor a saved height (older obstacle tags or rubble); a person in
cover; a drop the edge rules already leave to the GM (corners the rules do
not name together, or edges of different heights); a vault saved before its
inches were kept.

A vehicle that comes straight down, with no move in its last phases, is
checked at the landing against what is under it over the descent since its
last move in the air. That move saves the height it ended at in
`turnState.fallSwept`; with none saved, the whole drop is checked.

A vehicle a hit in the air left at another speed may be due to move before
the impact phase worked out when the fall began. It does not move from its
landing phase on, so its impact can be resolved from the landing phase.

Existing worlds need no migration. Saved falls and flights are read as before.

Code: `module/rules/fall-contact.mjs`; `fallContacts`, `fallLanding`,
`crossingNotes` and `aloftNote` in `module/services/gameplay.mjs`;
`flightAtSpeed` in `module/rules/airborne.mjs`; `edgesBehind` in
`module/services/edges.mjs`. Tests: `tests/fall-contact.test.mjs`, with moves
pressed on the sheet as the vehicle's owner.

### Ramp markers, December 22, 2026

A GM can tag a scene Region as `ramp` with its incline `angle`.
`rampAtPoint` in `module/rules/terrain-scene.mjs` reads it, and
`tests/ramp-markers.test.mjs` covers it. The source is the same Classic 2014,
pp. 15–16: the ramp angle decides the jump distance.

Decisions by Sacha, December 23, 2026 (issue #207):
- **A marker must be valid when it is drawn.** Saving a ramp tag, through the
  GM's Region form or `configureTerrainRegion` (`terrainTagAdmission`),
  refuses an angle outside the launch range, 15–45 degrees
  (`LAUNCH_ANGLES` and `launchAngleProblem` in `module/rules/jumping.mjs`).
  Markers saved before this change may hold another angle from 0 to 90. They
  are still read, so the scene's other terrain keeps working, and the jump
  rules refuse a takeoff from them, as before.
- **The marker's angle is the default wherever the GM chooses a launch
  angle.** The vehicle sheet's takeoff angle field starts with the angle of
  the ramp marker under the counter's centre, and follows the counter and
  its markers until the GM types their own value (choosing another source
  counter makes it follow that counter's marker again). The value in the field is
  the one sent and used as entered, still subject to the launch-range check.
  With no marker, or markers of different angles, the field starts blank, and
  a blank field still uses the marker under the counter, or asks for an angle,
  as before. A takeoff sent with an angle (the prefilled one included) does
  not name the marker in its report.

Confirmed as built: the ramp is read under the centre of the counter.

Implementation policies (not settled source contracts):
- A takeoff with no angle entered uses the ramp Region under the counter's
  centre, on the counter's level and elevation, as surfaces are read. Ramps of
  different angles there, or none, need an entered angle.
- A ramp is passive: driving over it has no terrain effect, and the GM still
  records the takeoff at the ramp's edge. Upward-slope landings, cliff markers
  and drop-offs are not inferred from ramp Regions.

### Scene edges and the single-corner drop, December 23, 2026

Issue #209. Sacha decided these on 2026-12-23 (Classic 2014, pp. 15–16):
- An edge is a Foundry Wall carrying `flags.ballistic-asphalt.edge`, the drop
  height in inches. Its one-way direction marks the drop side, and its levels
  say which scene level it is on. It must not block movement, sight, light or
  sound. Checked against the installed Foundry 14.371 Wall schema.
- The GM marks an edge on Foundry's Wall form, which gains a drop-height field.
  A save is refused unless the height is more than 0 and at most 100 inches
  (see Fall heights between and beyond the printed rows), the direction is
  one-way and every restriction is none.
- After each move, each support corner is checked against the edges on the
  vehicle's level: four for cars, three for trikes, two for cycles.
- One corner over an edge: HC -2, handling to -6 and a D6 hazard, rolled once
  when the corner drops. While the corner stays over, handling stays at -6
  with no further hazard. Both clear when the corner is back over ground.
- A cycle with a wheel over an edge tumbles as an end drop: front wheel front
  first, rear wheel rear first.
- Trikes are treated like cars: a trike's single wheel over an edge takes the
  single-corner penalty and does not tumble.

Implementation (`module/rules/edges.mjs`, `module/services/edges.mjs`,
`module/sheets/edge-wall-config.mjs`; tested in `tests/edges.test.mjs`).
Implementation policies (not settled source contracts):
- The drop side is the side Foundry's direction arrow points to. A corner goes
  over when its path crosses an edge onto that side, and comes back when it
  crosses the same edge back. A counter placed over an edge by hand, or a
  corner driven up from the drop side, is not detected.
- Corner wheels sit at the counter's corners; a single wheel at the middle of
  its end.
- The check runs on ordinary moves, special-maneuver stages and crash slides,
  along the move's path. On a roll or vault there are no wheels down: crossing
  an edge is reported for the GM to resolve. A move stopped part way, or a
  counter not where the move ended, leaves the edges to the GM.
- Two or more corners over make a side, end or full drop (next section); a set
  the rules do not name is reported for the GM. The trace stops where the
  vehicle goes over.
- The HC penalty follows the saved record (`turnState.edgeCorner`). It is kept
  across a new encounter's start, with handling at -6. The GM can clear a stale
  record from the sheet, which gives the 2 back.
- A corner whose tires are already gone goes over with the HC penalty only: no
  handling loss and no hazard. This is `edgeDropOutcome`'s
  `previouslySupported`.
- As each turn begins, handling recovers as usual but no higher than -6
  while a corner is over.
- The hazard uses Crash Table 2, like a tire-loss hazard, at the vehicle's
  direction of travel.
- A flagged Wall that cannot be an edge (one saved before the form check, or
  edited outside it) is not used. The GM gets the reason, and the move result
  notes it.

### Side, end and full edge drops, December 23, 2026

Issue #209 again, Sacha's decisions of 2026-12-23 (Classic 2014, pp. 15–16):
- **End over** (front or rear first): the vehicle tumbles one facing per
  movement phase.
  - Top down: the fall damage goes to the top armor, and the vehicle stays
    upside down.
  - Underbody down: the plain wheels-down rule.
  - Rear down: the full fall damage goes to the rear armor. The vehicle then
    tips onto its wheels, which take 1d6 each. "Each" is an assumption Sacha
    was told.
  - Front down: the mirror image, also told to Sacha. The full damage goes to
    the front armor. The vehicle then tips onto its top for 1d6 and slides on
    its roof, slowing 30 mph a turn.
- **Side over:** a control roll at D3.
  - Success: the vehicle lands on its tires with the plain fall damage and
    slows 30 mph a turn.
  - Failure: it tumbles one side per movement phase, and the side down takes
    the fall damage. Then handling goes to -6, a control check is made at its
    original speed, and it catches fire on 4–6 on 1d6.
- A cycle wheel going over is an end drop: front wheel front first, rear wheel
  rear first. Trikes are treated like cars.

Implementation (`module/rules/edge-drops.mjs`, `module/services/edges.mjs`,
`module/services/falls.mjs`; tested in `tests/edge-drops.test.mjs`).
Implementation policies (not settled source contracts):
- When the trace finds a drop, the fall is recorded at once from the edge's
  height, departing in the current phase. It leaves at the speed the step
  began with, before any slowing from a crash or special-maneuver stage. The
  record carries the drop. A full drop (every wheel over in one step) is a plain
  wheels-down fall.
- The side drop's control roll is made as the vehicle goes over, and the
  handling it leaves is saved with the fall.
- The drop is left to the GM in these cases: edges of different heights, a
  vehicle outside the encounter, a fall or flight already recorded, or a
  corner set the rules do not name. The counter is not moved back to where it
  went over; the GM places it.
- A single-corner record is cleared, with its HC back, when the vehicle goes
  over.
- The number of facings or sides turned is the fall table's movement phases
  over the fall: `countMovementPhases` at the speed the vehicle left with,
  from the departure phase. A side roll goes drop side, then top, then the
  other side, then underbody.
- **Resolve fall impact** places the landing. The fall damage and any tip's 1d6
  are queued together as hits at the landing, without waiting a phase for the
  tip. Tip dice go only to tires still on the vehicle. As for the plain fall,
  there is no wheelguard interception, no damage hazard and no collision
  damage modifier.
- What the landing changes on the vehicle is saved in the encounter with the
  queued hits, and written in one update that also removes the fall record. A
  repeat after a failed write applies the same landing without new dice. The
  changes are: upside down, the 30 mph slide, handling -6, a stop after a held
  landing check, and fire.
- A held landing check after a failed side drop stops the vehicle, as
  `edgeDropOutcome`'s `stopsOnLanding` reads. A lost one leaves it rolling,
  and the GM resolves the roll.
- The slide takes 30 mph off at each turn's end, after other end-of-turn
  slowing, until the vehicle stops; then the slide record is removed. It
  waits while the vehicle is falling or in a jump flight, and a new drop over
  an edge ends it: that fall's landing decides any new slide.
  The speed is written with a mark naming the encounter and turn, so a phase
  end retried after a later step failed slows the vehicle only once.
- The upside-down mark stays until the GM clears it with **Clear edge landing,
  roll or fall** on the sheet. No rule reads it yet. It and the slide are kept across a new
  encounter's start.

### Recorded jump flight, December 20, 2026

`module/rules/airborne.mjs` keeps a saved flight record in the vehicle's
`turnState.airborne`. The GM-only `jumpTakeoff` command
(`module/services/jumping.mjs`) creates it. Tests are in
`tests/airborne.test.mjs` and `tests/airborne-workflow.test.mjs`. The source
is Classic 2014, pp. 15–16. Vehicles in flight cannot accelerate, decelerate,
maneuver or jump, and their weapon fire is allowed at −2. The printed
sentence sits in the Falling text, and the existing `AIRBORNE_RESTRICTIONS`
constant already applies it to jumps.

- Speed changes, non-straight moves (including special maneuvers) and a second
  takeoff are rejected while the record exists.
- Vehicle weapon fire adds −2 to the other modifier in the aimed, automatic
  and area-sweep paths. The penalty still applies when a record is present but
  unreadable, so it is never silently removed.
- When a recorded flight lands, the landing uses the takeoff angle and speed
  from the record, not the sheet input or the current speed. The landing
  follows the same pattern as queued hits (work out, save, then one write):
  1. Read the facts the outcome depends on: tires, handling and handling
     class, any pending crash, speed, driver and skill, conditions, oil under
     the counter, working brake control, the tire options and whether the
     vehicle is an encounter participant.
  2. Roll every die and work out the whole landing without writing: each
     tire check, the tire damage and its tire-loss consequences (handling
     class, the wheel-loss crash or each tire hazard for a participant), then
     the landing hazard at the recorded takeoff speed. Each step reads the
     handling and crash the previous one left.
  3. Save the slope, the dice in order and the facts in the flight record,
     confirmed by reading it back.
  4. Apply everything in one vehicle update that also removes the flight
     record. The removed record marks the landing done.

  The update is judged by reading the vehicle back, whether or not it threw.
  Every value written and the removed record mean the landing is done. An
  unchanged vehicle means nothing was applied: the record and its in-flight
  restrictions remain, and a retry replays the saved dice. Anything else is
  reported as partly saved for the GM to review. A retry whose facts differ
  from the saved ones, or that asks for other dice, stops without writing.
  The unrecorded shortcut runs only when no flight record exists. It uses
  the same single update, without a record. A sheet request names the
  recorded flight by its unique id (records saved before ids existed fall
  back to the takeoff turn and phase), so a repeated request after that
  flight has landed, or a request for an earlier flight, is refused.
- A saved landing record is admitted only if the jump distance matches the
  recorded speed and ramp, the slope is a landing slope, each saved die is a
  well-formed 1d6 or 2d6 result and the facts include the tires.
- Another vehicle's flight record is read before a counter moves past it: a
  valid record lets the counter pass over or under it, and an unreadable one
  refuses the move and asks the GM to review it, instead of skipping the
  contact check.
- Water under a vehicle still in flight at the end of the turn does not slow
  it; the water deceleration applies only to vehicles on the surface.
- The takeoff write is confirmed by reading it back. A cancelled or rejected
  takeoff reports that the vehicle is not in flight.
- A move in flight saves its progress, confirms it by read-back (flight
  distance, movement spent and phase; progress saved before its write threw
  counts, and a partly saved write is put back), then moves the counter and confirms
  its whole saved snapshot: position, size, rotation, level and elevation. If the counter does not move, the previous
  progress is restored and confirmed. If that restore also fails, the GM is
  told to review the flight. Grounded moves keep their existing write order.
  The counter's saved position decides the outcome, whether or not its
  update throws:
  - At the intended position, the move succeeded.
  - At the original position, the previous progress and movement spent are
    restored and confirmed.
  - Anywhere else (an adjusted or partial position), the progress keeps the
    full move, so a retry is not granted extra movement. Movement is recorded
    as started for the phase, and the command then reports that position for
    the GM to reconcile. Like every flight move, it touches no ground.
- Landing progress is accepted only after the whole jump distance is flown.
- Contact is symmetric and goes by height since December 25, 2026 (see
  "Hitting things while falling or jumping"). A counter in a jump flight is
  stopped by a ground counter its arc brings it down to, and passes over one
  it clears. Grounded movement, special-maneuver continuation and crash
  movement pass under a counter in flight while it is above them. Line-of-fire obstruction is
  unchanged in both directions. The GM collision command is unchanged.
- Only the counter that took off is in flight. The vehicle's other counters
  stay grounded, keep blocking, and are refused flight-restricted actions
  (moves and crashes).
- A flight touches no ground: road fields, terrain and surface under its path
  are skipped, phase ends included. After the landing, the ground under the
  counter is a fresh contact, ignoring occupancy recorded before takeoff.
  Terrain Regions there (debris, obstacle, water, ditch, rubble, fixed
  obstacle) apply their entry effects. The source has no rule for landing in
  terrain; Sacha confirmed this reading on December 23, 2026 (Issue #206). The landing hazard reads
  the pre-takeoff road surface; oil under the landing spot counts.
- Crash travel in flight counts toward the jump distance, stops at its end,
  and keeps the speed. Its writes are confirmed like a flight move.
- No evening-out in flight. Landing rolls that read back other than rolled are
  removed, so a retry rolls afresh.

Implementation policies (not settled source contracts):
- Flight timing. Pp. 15–16 give jump distance but no jump flight time; the
  fall table times falls only. The flight is therefore treated as ordinary
  movement at the takeoff speed. It starts with any movement left in the
  takeoff phase, and moves may not carry the counter past the jump distance.
  When less than the quarter-inch minimum move remains, one quarter-inch move
  completes the flight. The record's expected landing turn and phase are
  derived from the movement schedule and shown for reference. Movement
  enforces the distance.
- The GM records the takeoff when the counter reaches the ramp edge. A pending
  crash or special maneuver must be resolved first.
- The −2 applies to every vehicle weapon fired from the airborne vehicle:
  aimed and automatic fire, area sweeps and grenade launchers. The source
  states no exception for automatic fire.
- Personal weapons and hand-thrown grenades used by someone aboard the
  airborne vehicle also take the −2 (Sacha's decision, 2026-12-23, issue
  #205). It shows as `airborne: -2` among the shot's modifiers, and a thrown
  grenade's report adds "(airborne -2)". Tripod weapons are excluded and
  unchanged.
- A dropped weapon fired from the airborne vehicle has no effect (Sacha's
  decision, 2026-12-23, issue #205): the shot and the firing action are spent
  and no field is placed. This covers mines of every trigger (contact, remote
  and dual), spikes, oil, burning oil, smoke and paint, fired by hand or
  automatically. No water-port roll is made over water, because the vehicle is
  not in the water. As with the −2, a present but unreadable flight record
  counts as airborne.
- Starting an encounter resets turn state, which clears a saved flight.
- "Cannot decelerate" also covers passive slowing. While the record exists,
  end-of-turn coasting and crash slowing (including a skid's slowdown when the
  skid is resolved in flight) are skipped, and a scheduled
  deceleration waits until after the landing. The flight therefore keeps its
  takeoff speed across a turn end. Turn-start off-road wear is also skipped
  while the vehicle is in flight, because its tires are off the ground.
- Since December 25, 2026 a flight move is stopped by a counter at its height
  on the path and passes over one it clears (see "Hitting things while falling
  or jumping"). A landing on another counter is reported for the collision
  tools.

Known gaps, left for GM adjudication: after a collision changes the speed of
a vehicle in flight its distance is rescaled (December 25, 2026), but its
height is then unknown, so what it crosses is named for the GM. Jumps that end
without ground are still the GM's: a fall cannot be recorded while the flight
record exists, so jump-then-fall is not wired. Landing without a
recorded takeoff keeps the PR #103 shortcut, using the sheet angle and the
current speed.

## Vehicle heights by body, December 25, 2026

Sacha's ruling (#37, 2026-12-25): use the Catalog From Hell's vehicle heights
everywhere, lines of fire included, in place of the single 3 ft. The source is
Uncle Albert's Catalog From Hell (1992), p. 154, read from the page image and
turned into feet at 15 ft to the inch. The rules are in
`module/rules/vehicle-heights.mjs`; tests are in
`tests/vehicle-heights.test.mjs`. Heights are always on: they are not part of
the optional jumping rule set below and do not depend on the world allowing
the publication.

| Height | Bodies |
| --- | --- |
| 3.75 ft | cycles, trikes, subcompact, compact; the three racing bodies; a sidecar, as its cycle |
| 5.625 ft | mid-size, sedan, luxury, station wagon |
| 7.5 ft | pickup, camper, van; minibus |
| 11.25 ft | ten-wheel truck cabs; 30 ft and 40 ft buses |

The page lists the first three rows' car, cycle and trike bodies, and
ten-wheelers. **Sacha's rulings of the same day** set the rest: the racing
bodies and sidecars at 3.75 ft, the minibus at 7.5 ft, the two long buses at
11.25 ft, and a person on foot stays 5 ft. The page's 15 ft for an 18-wheeler
waits for that vehicle.

**Where a weapon fires from and where a shot is aimed (Sacha's ruling).**
Body weapons, and shots at the body or any part other than the turret, sit at
half the vehicle's height. Turret weapons, and shots at the turret, sit at the
roof. A compact gives 1.9 ft and 3.75 ft, a mid-size car 2.8 ft and 5.6 ft, a
van 3.75 ft and 7.5 ft.

**Firing over a vehicle (p. 154; Sacha's ruling: add it).** A vehicle in the
line of fire normally blocks the shot. A turret weapon may fire over one that
is shorter than both the firing vehicle and the target, at -2. The check is
`canShootOver`, applied in `requireOpenLine`
(`module/services/shot-conditions.mjs`) to aimed and automatic vehicle fire
and to area sweeps; the report shows the modifier as `shootOver`.

Readings of ours on that rule, decided under Sacha's standing instruction of 2026-12-25 ("go with your recommendation for all edge cases, raise anything major to me"):

1. "Taller" compares tops: each counter's saved elevation plus its height. A
   compact on a deck 10 ft up is taller than a van on the road.
2. The target may be a person on foot (5 ft) as well as a vehicle. A ground
   square is never fired at over a vehicle.
3. Several vehicles in the line can all be fired over if each is shorter; the
   -2 is taken once.
4. People on foot in the line still block. The page speaks only of vehicles.
5. Only a vehicle's turret weapon qualifies. Hand weapons and tripods do not,
   and neither does a missed shot that carries on to the next target or a
   guided missile already in flight.
6. A body with no height recorded here (a custom one, or a record with no
   body) counts as 3.75 ft.

What changes in play. On one level, shots between vehicles that can be built
today (none taller than 7.5 ft) measure the same smoke as before, because
every height stays under the 10 ft top of a cloud. A ten-wheeler's or long
bus's turret, at 11.25 ft, will sit above it once those can be played. Between levels the smoke measured changes by a fraction
of an inch. A falling or vaulting vehicle now has to be 3.75 ft up to
clear a cycle or compact and 7.5 ft up to clear a van; before, 3 ft cleared
any vehicle.

Saved worlds are unchanged: a height is worked out from the body whenever it
is needed, and no record stores one.

## Catalog From Hell jumping and falling (optional rule set), December 25, 2026

Sacha asked for the later book's jumping and falling as an optional rule set
(#37, 2026-12-25: "make it an optional rule set"). Classic's jump distances and
fall table above stay the default. The source is Uncle Albert's Catalog From
Hell (1992), pp. 150-154, publication `catalog-from-hell-1992`. Every number
was read from the page images, because the text layer loses fractions.

The pure rules are in `module/rules/catalog-flight.mjs`, tested in
`tests/catalog-flight.test.mjs`. Jumps, falls and drops over an edge use them
in play (see "Catalog From Hell jumps in play" and "Catalog From Hell falls
and edge drops in play" below).

What the pages give, in our words:

- **Takeoff (p. 153).** Leaving a ramp, a vehicle climbs a quarter inch a
  phase plus an eighth for every step of speed, and loses 2.5 mph for every
  step. The steps are 30 mph on a 15 degree ramp, 15 mph at 30 degrees and
  10 mph at 45 degrees. Steeper rows (60, 75 and 90 degrees) are in the chart
  for ramps built from those three. It leaves pitched up at the ramp's angle.
- **Gravity (p. 151).** Every phase, after any forward movement, a vehicle in
  the air drops a quarter inch, and a quarter inch more after every third
  phase. A jump is the same fall taken from the takeoff climb.
- **Pitch (p. 151).** The leading end drops 15 degrees after every third
  phase. At 10 mph or less it drops 15 degrees at once as well. A cycle turns
  the other way.
- **Landing damage (p. 152).** The collision speed is 5 mph for each eighth of
  an inch of downward speed, less 10 mph on the wheels and another 10 with
  heavy-duty shocks; water halves it instead. A wheels-down landing divides
  the damage among the wheel positions, and a position with no wheels left
  passes its share to the underbody.
- **Landing hazard (p. 152).** D1 for each quarter inch of downward speed or
  part of one, D1 for each 15 degrees between the surface's slope and the
  pitch, D3 when the counter does not point along its travel, every difficulty
  taken in the air, and 1 less with heavy-duty shocks. Past 45 degrees of
  difference the vehicle lands on its leading side; past 60 it goes over onto
  its top.
- **Edges (p. 150).** A vehicle falls in the phase that more than half its
  wheel positions are off the edge (Sacha's ruling, below). One with more than
  two positions takes a D6 hazard for each position that goes off before that. At 2.5 mph it has an
  even chance of stopping on the edge.
- **Long ramps (p. 154).** A vehicle on a ramp for more than five phases gains
  or loses the chart's speed at the start of its 6th phase, its 11th, and so on.

Readings taken where the page leaves a choice (ours, decided under Sacha's standing instruction of 2026-12-25 ("go with your recommendation for all edge cases, raise anything major to me")):

1. Only full steps of speed add to the climb. The page says "per 30 mph" for
   the climb and "each full 30 mph" for the speed lost, and its examples use
   exact multiples.
2. A landing uses the pitch held through its phase, before the turn that
   follows every third phase. The page's example lands in phase 15 pitched
   30 degrees down.
3. A vehicle with no forward speed does not rotate. The falling diagram says
   so for a car dropped from a cable.
4. **Ruled by Sacha, 2026-12-25: more than half.** The page says "half" twice
   and "more than half" once; the first build took half. A car falls with its
   third wheel position off and takes a D6 hazard for each of the first two. A
   trike has three positions, so it falls with its second, after one hazard,
   as it did under "half". A cycle has two, so it falls when both are off; the
   page gives hazards only to vehicles with more than two wheels, so the first
   brings none. Neither leaves a choice.
5. Heavy-duty shocks take their 10 mph off only when the vehicle lands on its
   wheels, and the hazard never goes below 0.
6. Each odd point of wheel damage goes to a position picked at random, and two
   odd points may go to the same position.
7. The pitch is not limited: a long fall keeps turning, and the difference
   from the landing slope is measured the shorter way round.
8. The landing dice are the collision table's dice for the landing's speed.
   How the vehicle's weight changes them is left to the play work, which will
   follow the fixed-object collision.

A flight or fall keeps the rules it began under: a saved record carries a mark
(`recordedFlightRules`), and one with no mark is a Classic flight. The rule set
applies only when the GM has turned it on and the world allows the publication
(`flightRuleSet`).

Not built, because the vehicles or gear do not exist here yet: jump jets;
rocket boosters, drag chutes and parachutes used in the air; boats and
aquabikes; hovercraft; aircraft and helicopters; trailers (the hazard takes a
trailer flag, but no trailer exists to set it); snowmobiles; ramplate heights.
Vehicle heights by body (p. 154) are separate work under #37.

## Catalog From Hell jumps in play, December 25, 2026

The GM's world setting "Jumps and falls from Catalog from Hell (1992)
(optional rule)" (`catalogJumps`, off by default; it was named for jumps
alone until falls were built) turns the rule set on (#37). It is
listed only while the world allows that publication, and it changes nothing
unless both are on. Code: `module/rules/catalog-airborne.mjs` (the flight
record) and `module/services/catalog-jumps.mjs` (setting, takeoff, landing),
tested in `tests/catalog-jumps.test.mjs`. Not run in live Foundry; the steps
are on #186.

- **Which rules a jump uses.** A takeoff is recorded under the rules the world
  uses at that moment, and the flight record carries the mark
  (`rules: "catalog-from-hell-1992"`). A record with no mark is a Classic
  jump. The landing follows the record, so a jump in the air when the GM
  changes the setting finishes under the rules it took off with.
- **Takeoff (p. 153).** One write saves the record and the speed the ramp
  leaves the vehicle. The GM enters the ramp angle, which must be one of the
  chart's (15, 30, 45, or 60, 75, 90 for a built-up ramp), and how far the
  ground the vehicle will land on lies below the top of the ramp. A jump that
  never rises to higher ground is refused: it would meet the face of it.
- **Flight (p. 151).** The vehicle moves straight each phase and changes height
  after its movement. Other vehicles, people and solid Regions are met only
  where its height meets theirs. Its height is measured from the ground it
  will land on, or from the height it took off at when it will land higher.
  It cannot maneuver or change speed, and its
  fire takes Classic's -2 for a vehicle in the air (the later book gives no
  other number).
- **Landing (p. 152).** When its landing phase's movement is done, the GM
  chooses the slope of the landing ground and resolves it. The collision speed
  and its dice, the hazard, and what it lands on come from the pure rules. A
  wheels-down landing is divided among the wheel positions; past 45 degrees
  the leading end takes it; past 60 the vehicle also goes onto its top, takes
  a sideswipe's damage at its speed, is marked upside down and loses control
  on crash table 1 at the landing hazard's difficulty. The damage is queued
  for phase end like any hit, and the control result is written with the
  removal of the flight record. The landing's id is saved with the encounter,
  so resolving again rolls and queues nothing twice. A landing below the
  takeoff lowers the counter's saved elevation as a fall's does.

Readings taken in play (ours, decided under Sacha's standing instruction of 2026-12-25 ("go with your recommendation for all edge cases, raise anything major to me")):

9. The phase a vehicle leaves the ramp in is the first phase of its flight:
   it finishes that phase's movement in the air and then climbs. The page's
   example counts from the phase the car leaves.
10. The landing dice are multiplied by the vehicle's weight modifier, as when
    it hits something fixed (reading 8). Classic's fall, by Sacha's ruling of
    2026-12-23, uses no weight modifier; the later book says "collision
    damage" and "roll the damage normally", which we read as the usual
    collision arithmetic.
11. A wheel position is a corner the tires name, so two tires at one corner
    share its part. A part goes to the tires there in order; what they cannot
    take goes on to the underbody, as in Sacha's ruling for Classic falls.
    Solid tires are not exempt: the later book does not say so.
12. A landing on the leading end puts the damage on the front, or on the rear
    when reversing. Damage to armor from a landing is collision damage. A lightweight frame's extra damage applies there and on
    the top, not to damage placed on tires.
13. Onto its top: the sideswipe is at a quarter of its speed, rounded up to
    5 mph, as a sideswipe with something fixed; "roll on Crash Table 1" is a
    lost control roll on that table at the landing hazard's difficulty.
14. Heavy-duty shocks take their 1 off the hazard where the control roll is
    made, as for any hazard, and not on a landing that goes onto its top.
15. "Lands at an odd angle" is read as: a crash is carrying the vehicle along
    a heading other than the one its counter points.
16. Water is read from the water Regions under the counter where it lands.
17. The vehicle's height is constant through a phase's movement and changes
    at once after it, as the page orders it. Something it steps down through
    between phases is met only if it is still there on the next move or at
    the landing.

The landing level follows the same rule as a fall (#623), including jumps
onto higher ground. Long ramps still do not change speed. See also the
list above under "Not built".

## Catalog From Hell falls and edge drops in play, December 25, 2026

The same setting puts falls and drops over an edge under the rule set (#37;
pp. 150-152). Code: `catalogFall` in `module/rules/catalog-airborne.mjs`,
`traceWheelPositions` in `module/rules/edges.mjs`, the edge rule in
`module/services/edges.mjs` and the recording in
`module/services/catalog-jumps.mjs`, tested in `tests/catalog-falls.test.mjs`.
Not run in live Foundry; the steps are on #186.

- **A fall is a flight with no climb.** It is saved where a jump is, marked
  as a fall, level when it starts. It moves straight each phase and drops
  after its movement: a quarter inch a phase, and a quarter inch more after
  every third phase (p. 151). What it meets on the way is found by its height,
  as for a jump. It lands by the jump's landing: collision speed from how fast
  it is coming down, the damage divided among the wheel positions, one hazard.
- **Which rules a fall uses.** A fall recorded by the GM, or begun at an edge,
  starts under the rules the world uses at that moment. Classic's fall record
  is a different record, so a fall saved under Classic finishes on Classic's
  table. A vehicle with a corner recorded over an edge under Classic stays
  under Classic's edge rule until that record is gone, and one with wheel
  positions recorded under this rule set stays under it.
- **Edges (p. 150).** After each move the wheel positions are traced over the
  scene's edge Walls. Each position that goes off is a D6 hazard for a vehicle
  with more than two positions. Once more than half are off (Sacha's ruling,
  reading 4) the vehicle falls from the edge's height, in that phase. There is
  no handling class penalty. At 2.5 mph or less it rolls a die: on 1 to 3 it
  stops, stuck on the edge, and on 4 to 6 it goes over.
- **A landing with a wheel still behind the edge** keeps Sacha's ruling of
  2026-12-25 for Classic: the vehicle stays where it landed and that edge is
  ignored until it has driven clear.

Readings taken in play (ours, decided under Sacha's standing instruction of 2026-12-25 ("go with your recommendation for all edge cases, raise anything major to me")):

18. The phase in which more than half the wheel positions go off is the first
    phase of the fall: the vehicle finishes that phase's movement level with
    the edge and then drops. The page's example moves an inch and then drops.
19. Positions that go off on the very step that takes the vehicle over bring
    no hazard; those that went off earlier, even earlier in the same move,
    each bring one. The page gives hazards "until" the vehicle falls.
20. The hazards replace Classic's single-corner rule (handling class 2 worse,
    handling held at -6) while the rule set is on; the later book gives only
    the hazards.
21. A vehicle that stops stuck on the edge stops where its move ended, at
    0 mph, and keeps its record of the positions off. If it later moves and
    still has more than half off at the end of that move, it goes over (with
    the even chance again at 2.5 mph or less). A collision with a vehicle or
    fixed object knocks it over immediately. A pedestrian contact does not.
    This is our reading of Catalog p. 150 for #610, decided 2026-12-25 under
    Sacha's standing instruction. The fall starts in the collision phase at
    the speed left by the impact, straight down if stopped. The saved wheel
    positions identify the edge Walls. Count each Wall once and use their
    common drop height. Missing or conflicting heights leave the wheel record
    for the GM to check. Unspecified situations on that page stay with the GM.
22. Every wheel position counts, whether or not its tires are left; the later
    book does not exempt a bare corner as Classic's ruling does.
23. A side-first or end-first drop has no separate outcome under this rule
    set: the vehicle noses down 15 degrees after every third phase and the
    landing is judged from its pitch. Its leading end takes a landing past
    45 degrees (front, or rear when reversing), also when it left sideways.
24. Edges of different heights under one vehicle, a vehicle outside the
    encounter, and one tumbling in a roll or vault go to the GM, as under
    Classic.
25. A fall may be up to 100 inches, the limit a jump's drop has. A vehicle
    with no speed can fall: it drops straight down and does not rotate.
26. The fall controls resolve the landing of a fall saved under this rule
    set, with the landing ground chosen in the jump controls; the jump
    landing control does the same.
27. **Hazards met in the air (p. 152).** While a jump or fall under this rule
    set is in the air, a hazard has no control roll and does not lower the
    handling status when it happens. Its difficulty is kept with the flight
    (`turnState.airDifficulty`, in `applyControl`) and added to the
    landing's one hazard, which then lowers handling and is rolled once.
    Heavy-duty shocks take their 1 off that total once. The road adds nothing
    to a hazard in the air. The difficulty still counts against that phase's
    shots, as any hazard does. A loss of control that is already decided (a
    forced crash result) is not a hazard and is resolved at once. Handling
    recovers at the end of each turn as usual, as the page says. Classic
    jumps and falls roll hazards when they happen, as before.
28. **After the landing, in place of GM steps** (Sacha, 2026-12-25: "prefer
    automated solutions over gm-fiat"). A landing on higher ground raises the
    counter's saved elevation by the rise, in the same way a fall lowers it,
    and puts it back if the landing's own write fails.
29. A vehicle that lands askew and keeps control goes on along the heading
    of its counter (p. 152): the skid or spin that carried it is ended with
    the landing's write. One that loses control, or goes onto its top, keeps
    its crash.
30. A landing with an edge under the counter counts the wheel positions over
    each edge that passes between its wheels. More than half: it goes over at
    once, a new fall from that edge, starting in the phase the landing is
    resolved. Fewer: they are recorded, as if it had driven there. No hazard
    is rolled for positions that are off because it landed there, and there
    is no chance of stopping on the edge; the page gives neither for a
    landing. The edges the flight itself left stay under Sacha's ruling of
    2026-12-25 (ignored until the vehicle is clear). A vehicle that landed on
    its top, or already has a corner or wheel record, is left to the GM. An edge
    is as long as it is drawn: a wheel is over it when the way to that wheel
    from another wheel crosses the edge onto its drop side, so a wheel past
    the end of an edge or beside the inner corner of a pit stays on the
    ground, and the far wheel of a vehicle hanging over an outer corner is
    off.

## Grenade foam, exposed rider, and destructible-object pure helpers

Pure deterministic helpers in `module/rules/grenade-interactions.mjs` (tested in
`tests/grenade-interactions.test.mjs`) implement a bounded rules slice from the
selected `classic-2014` PDF (SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`), using
original wording. The helpers themselves do no scene integration or world
writes; the playable grenades and their scene workflows came later under #19
and are recorded in the December 24, 2026 grenade sections:

- **Foam payloads (`foamGrenadeEffect`, `FOAM_GRENADE`; Classic 2014 pp. 33, 36;
  `effects.foam-grenade`, `effects.paint-on-windows`)**: Within 0.5 inches of a
  fire in area mode, extinguishing succeeds only on a d6 roll of 1 and clears
  fire across a 1-inch square (including burning-oil suppression). Interior
  vehicle use (`distance === 0`) extinguishes that vehicle's fire only on a 1.
  Offensive use within 0.5 inches blocks visibility like paint (`-2` to-hit for
  the remainder of the current turn plus three turns). Missing required dice
  return `needs-roll` (`1d6`) rather than fabricating outcomes. The scene
  workflow, with its area geometry and what counts as a fire, is recorded under
  "Foam grenades, December 24, 2026".
- **Exposed riders (`riderExposureProfile`, `exposedRiderGrenadeEffect`; Classic
  2014 pp. 28, 33, 35–36, 52; `damage.burst-effect`, `effects.concussion-grenade`,
  `effects.flechette-grenade`, `effects.flash-grenade`, `effects.tear-gas`,
  `construction.cycle-armor`)**: cycle riders take flechette hits and exposure
  to status payloads subject to cover, gas protection and flash obstruction.
  The explicit `openTop` rules input describes an exposed position. The scene
  has no such crew seat type (see the #18 interpretation below).
  `enclosedIntact` occupants are shielded from pedestrian blasts, concussion
  and irritant gas; they see a night flash when sight and smoke/paint are clear
  (corrected for Sacha's ruling of December 24, 2026, Q3 on #19: people inside
  cars are blinded by a flash). As a bounded interpretation, `enclosedBreached`
  occupants receive the `+3` opening/breached-armor concussion modifier, take no
  direct 1-inch concussion injury, and see a night flash when sight and
  smoke/paint are clear. They are safe from irritant gas, breached armor or
  not (corrected for Sacha's ruling of December 24, 2026, Q4 on #19: people
  inside cars are safe from tear gas), unless it goes off inside with them. Direct
  blast-fragment penetration through breached vehicle armor remains an open
  scene-geometry contract.
- **Buildings and destructible scene objects (`buildingGrenadeInteraction`,
  `destructibleObjectGrenadeDamage`; Classic 2014 pp. 22, 28, 36–37;
  `damage.building-breach`, `damage.building-collapse`, `damage.burst-effect`)**:
  Only structural blast payloads (`fragmentation`, `thermal`, `smokeFire`) deal
  structural damage within 0.5 inches using `grenadeBlastDamage(..., "vehicle")`.
  Building walls require a single hit meeting `wallDp` to breach (smaller hits
  do not accumulate); the first breach degrades `"solid"` cover to `"opening"`,
  two breaches allow vehicle passage, and reaching `collapseAt` triggers a
  collapse requiring `${wallDp}d6` actual collapse dice (`needs-collapse-roll`
  until valid dice are provided, never a fixed damage value). A shared-wall
  breach flags `sharedWallBreached` without collapsing adjacent buildings.
  Non-building destructible scene objects accumulate structural DP damage and
  lose cover (`"open"`) at 0 DP. The scene uses actual gaps for passage and
  sight. Two breaches in different walls do not create one car-sized hole.

## Flechette grenade blasts against exposed cycle riders

`cycleRiderBlastPlan` (`module/rules/grenade-interactions.mjs`) and the grenade
blast service (`module/services/grenades.mjs`) apply the selected `classic-2014`
PDF (SHA-256 `6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`)
as follows. Tests: `tests/grenade-rider-blasts.test.mjs`.

- Classic p. 36 gives the flechette grenade 1d damage to pedestrians *and exposed
  cyclists* in a 2-inch burst radius, with no damage to vehicle components. A
  saved `needles` blast now queues the same personal-burst damage for each rider
  of a cycle whose counter lies within 2 inches of the blast point.
- Classic p. 26 says every part of a cycle is exposed, and p. 52 places cycle
  armour only front and back. The cycle's own armour therefore does not shield
  its riders. Classic p. 28's pedestrian cover rule (an intact wall or vehicle
  between the blast and the target) does, using the same scene-obstacle test as
  for pedestrians.
- Riders are the cycle's crew records, excluding the sidecar passenger (a sidecar
  carries armour in all six locations, p. 52), anyone represented on foot, and anyone
  seated in a different vehicle. An unlinked token copy reaches only people
  seated in exactly that synthetic vehicle, so linked crew are never hit twice.
- **Decided 2026-12-25 under Sacha's standing instruction (#18).** Apply
  a separate rider hit only when the payload specifies exposed cyclists.
  Explosive and phosphorus blasts name pedestrians. Thermite hits the cycle
  as a target and gives no additional roll against each person riding it.
  Flechettes and concussion explicitly include riders. A missing roof armor
  point, a door standing open or an open cargo bed does not turn a seat in
  the cab into an exposed position. Use the normal occupant rules for those
  seats and the sidecar. No Classic crew record identifies an open-top seat.
  Flash, tear gas, concussion and foam use the #19 workflows below.
- Each blast's hits are planned in full before any is queued. A cloud-producing
  blast queues its hits only after exactly one Drawing has been created; a
  rejected or hook-vetoed creation (no document returned) counts as a failed
  write. A failed write or a planning error therefore leaves the grenade pending
  without queueing any damage, so a retry cannot duplicate hits. Exposure is
  evaluated per token, and each actor or rider is struck at most once per blast.
- People aboard a vehicle on the scene (crew or attached-sidecar passengers not
  represented on foot) are never treated as pedestrians through their linked
  scene tokens, so token order cannot change who is struck or how. Membership is
  keyed on the resolved actor UUID: an unlinked token copy is its own synthetic
  actor and is judged as an independent pedestrian.

## Selected existing vehicle-component values

The [bounded component contract](vehicle-component-values-contract.md) and frozen
literal fixture record twenty listed component rows and selected roll-frame,
aerodynamic, front-reinforcement and car-wheelguard increments from Classic 2014
pp57–59, with armor inputs independently read on pp48–49/52. Independent source
review approved the expectations before comparison tests. All 49 focused tests
agree with existing values; no runtime numeric correction follows. Unprinted
durability defaults, operational procedures, other material/family domains,
communications, catalogue completeness and the source denominator remain open.
The [verification record](vehicle-component-values-verification.md) identifies
the actual archive and matching source used for the same forty-nine comparisons.

## Construction precision and departure mass, December 4, 2026

The [bounded reconciliation](mass-precision-audit.md) links existing page-19
trip-start damage-modifier and pages 48–52 construction obligations. The selected
source and independently checked 112.5-pound tire intermediate are unchanged.
Page 52's nearest-whole-dollar/pound paragraph lies under Modifying Vehicles;
scope, stage order, half ties and downstream quantities remain contract questions.
Neither exact fraction representation nor the legacy helper's Number thresholds
selects those policies. Legacy collision fallback receives the rounded aggregate
design weight, while current performance uses the pre-round total; these are
alpha characterizations, not new source approvals. Five existing records gain
review links/questions and the provisional trip facet retains its rounding
obligation. IDs, known effects, evidence, sixteen partial mappings and all null/
unfrozen coverage claims remain unchanged. No runtime mechanic is changed.

## Vault audit boundary

A selected original-page recheck on December 4, 2026 uses the Classic PDF SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`.
Independent source review distinguishes page 18's initial-speed/striking-face
landing instruction from page 19's inflicted-versus-received damage modifiers.
Using the vehicle's own modifier for ground damage additionally assumes the
ground is a nonbreaking fixed object under page 22; those passages do not directly
settle that assumption. Page 17 delays physical crash effects, so queue-creation
speed is not proven identical to vault-start speed through every interrupt.
Page 16's height-based falls are a separate procedure.

No new vault formula or queued mass/speed snapshot is admitted from this audit.
Launch-tire selection, rotation/end-over-end geometry, actual landing face,
occupant protection interactions, timing and legacy association remain open.
Early validation of the unchanged alpha calculation is an engineering correction,
not source approval of its fixed top face, current speed or current design mass.

## Selected vehicle-accessory enumeration, December 4, 2026

The selected Classic PDF’s original pages 57–59, with retained supporting pages
18/33/34/51/54, support 22 accessory candidates and ramplate/link extensions.
Independent source review checked selected locators, values, choices and constraints
without further correction. The worksheet remains unfrozen at 356 candidates,
fourteen partial mappings and eight related gaps. All additions and the link
amendment remain unmapped; prior ramplate contact evidence is unchanged and does
not verify the added construction/lifecycle facts. Complete contracts, equipment
eligibility, allocation/rounding, timing, numeric fixtures, chapter/book enumeration
and the denominator remain open. No runtime, schema, behavioral fixture or profile
availability changed. See [the inventory](classic-inventory.md).

## Selected vehicle-weapon enumeration, December 4, 2026

The selected Classic PDF’s original pages 55–56 support eleven vehicle-weapon
candidates. Independent source review checked selected locators, values, choices
and constraints, including weapon disclosure, mixed ammunition order, projected
spikes, disposable rockets/pod, infrared attenuation and field-generation effects.
Corrections retain ten smoke shots, explicit rocket burst tags with pod inheritance
open, and mandatory disclosure outside discretionary choices. The existing smoke
preset already used ten. The worksheet remains unfrozen at 334 candidates, fourteen
partial mappings and seventeen related gaps. All additions are unmapped with pending
contracts and empty evidence. Full twenty-six-entry numeric fixtures/catalogue,
family eligibility, tag inheritance, geometry/timing and complete chapter/book
enumeration remain open. No runtime, schema, fixture or profile availability changed.
See [the inventory](classic-inventory.md).

## Selected cycle/sidecar/trike enumeration, December 4, 2026

The selected Classic PDF’s original pages 52–54 support 17 cycle/sidecar/trike
candidates. Independent source review checked selected locators, values, choices
and constraints, including frame/power/body rows, attachment/load rules, tire mass,
weapon links, guards, jettison, blades, reversed construction and widened trike
arcs. Review removed an unsupported maximum guard count: the text establishes
that one guard is needed per tire. The worksheet remains unfrozen at 323 candidates,
fourteen partial mappings and 16 known related-ID gaps. All additions are unmapped
with pending contracts and empty evidence. Full family workflows, geometry, numeric
fixtures, material/top/rounding interpretations, detachment timing and chapter/book
enumeration remain open. No runtime, schema, fixture or Classic profile availability
changed. See [the inventory](classic-inventory.md).

## Selected car construction/service enumeration, December 4, 2026

The selected Classic PDF’s original pages 48–52 support 27 car construction,
electric-energy and service candidates. Independent source review checked selected
locators, values, choices and constraints: nine body rows, six power-unit rows,
four tire rows/modifications and selected armor/performance/energy/service values.
Corrections distinguish unconditional van handling from the strict pickup-weight
threshold and require internal component damage for the stated fireproof-armor
internal-fire condition. The existing van/pickup helper was already correct.
The worksheet is unfrozen at 306 candidates, fourteen partial mappings and 19
known related-ID gaps; all additions remain unmapped with pending contracts and
empty evidence. Existing numeric fixtures and runtime/schema/profile availability
were unchanged. Rounding stages, the travel-energy formula/range interpretation,
role/family eligibility, complete service/refit workflows and full chapter/book
enumeration remain open. See [the inventory](classic-inventory.md).

## Portable extinguisher fire source, December 4, 2026

Classic PDF/printed page 46 specifies success on one or two for a vehicular fire,
or only one for a gas-burner fire. It does not classify those checks by vehicle
propulsion. The prior command and prompt incorrectly offered electric versus
gasoline. New commands use ordinary vehicle versus gas-burner source categories;
an explicit supported category is required before dice or equipment/state writes.
Rejecting missing or legacy fuel labels is an implementation admission policy.
No historical outcome is reinterpreted and no persisted fire-type field is migrated.

The original twelve-case fixture is
`tests/fixtures/classic-2014-portable-extinguisher.mjs`; independent source review
approved all six die outcomes for each category and the fixture's limited domain.
The pure result helper is separate from Foundry. Complete range/action/source
identification, interruption, durable write and recovery contracts remain open.

## Selected pedestrian/equipment enumeration, December 4, 2026

The selected Classic PDF's original pages 43–47, with retained page 24, support
43 pedestrian/personal-equipment candidates and a movement extension. Independent
source review checked the selected statements and corrected the extinguisher’s
special category to gas-burner fire. Subsequent oil squares explicitly retain
threshold eleven; reset/timing questions remain separate. At that inventory signoff
the worksheet had 279 unfrozen candidates, thirteen partial mappings and 23 known
related-ID gaps. All additions and the amendment were unmapped with pending contracts and empty
behavioral/workflow evidence. Full hand-weapon fixtures/catalogue assessment,
geometry/timing, role/family eligibility and chapter/book enumeration remain open.
No runtime, schema, behavioral fixture or profile availability changed in this
inventory pass. See [the inventory](classic-inventory.md).

## Selected character/campaign enumeration, December 4, 2026

The selected Classic PDF's original pages 38–43 support 35 character/skill,
repair, medical and campaign candidates. Independent source review checked their
selected locators, numeric values, choices and constraints, including all 25 repair
threshold cells. Corrections retained milestone participation, both-move-and-fire
departure conditions and the teammate/friend rescue suggestion. An alias now uses
the existing handling-recovery ID. The worksheet remains unfrozen at 236 candidates,
thirteen partial mappings and 36 known related-ID gaps. All additions are unmapped
with pending contracts and empty behavioral/workflow evidence. Full chapter/book
enumeration, generic versus special skill-check rules, role/family eligibility,
medical timing and campaign transactions remain open. No runtime, schema, numeric
fixture or profile availability changed. See [the inventory](classic-inventory.md).

## Selected weapons/effects enumeration, December 4, 2026

The selected Classic PDF's original pages 31–37, with retained page 22, support
45 additional automatic/dropped/link/hand/grenade/building candidates and an
extension to the existing breach record. Independent source review approved their
selected statements after correcting adjacent spike/mine vehicle-trigger wording
and cover-modified concussion lookup. This leaves 201 unfrozen candidates, thirteen
partial mappings and 35 known related-ID gaps. All additions and the amendment
remain unmapped with pending contracts and empty behavioral/workflow evidence.
Grenade damage precedence/rounding, fuse timing, spike-tire identity, geometry,
family eligibility and full chapter/book enumeration remain open. No runtime
behavior, schema, behavioral oracle or profile availability changed. Necessary
equipment prices and numeric effects use original wording and presentation;
reference material stays in the external library. See [the inventory](classic-inventory.md).

## Selected combat-resolution enumeration, December 4, 2026

Original pages 25–31 support 43 additional selected combat/targeting/damage/crew/
fire candidates, with bounded independent source-fact review after four author
corrections. No runtime rule, preset, schema, behavioral fixture or profile
availability changed. That pass left the worksheet unfrozen at 156 candidates, thirteen
partial mappings and 47 known related-ID gaps. Full contracts, combat-chapter
enumeration, source ambiguities, numeric oracles, family and workflow verification
remain open. The draft medium-laser rating was corrected to one/zero; existing
runtime data was already one/zero. See [the inventory](classic-inventory.md).

## Selected movement/contact enumeration, December 4, 2026

The selected Classic PDF's pages 15–24 support 44 additional original procedure
candidates in [the worksheet](classic-procedures.json). Independent source review
checked their selected locator/numeric/choice/trigger/timing statements and five
author corrections. Complete contracts, family eligibility, runtime behavior,
chapter/book enumeration and the denominator remain open. No engine behavior or
profile availability changed. That pass left the worksheet unfrozen at 113 candidates,
thirteen partial mappings and 29 related-ID gaps; these counts are not fidelity
percentages. Reference pages and author/review processing remain in the central
external library. See [the inventory](classic-inventory.md) for source identity
and [the audit](rule-audit.md#coverage-accounting) for evidence limits.

## Plain-skid direction selector, December 4, 2026

The selected `classic-2014` PDF hash recorded below, printed/PDF pp. 10, 12 and 17,
supports four queue-only vectors in
`tests/fixtures/classic-2014-skid-direction.mjs`. Independent review checked them
before production changes. At 90 mph, handling minus six and a D1 bend, control
loss is automatic. Speed plus two cancels difficulty minus three, giving crash
totals two/four/six/eight for the selected dice pairs. Each is a plain skid along
the prior path, with no random direction selector.

Both queue producers now skip that unused die only for a skid without a fishtail
component. Other directions keep their existing alpha behavior without new source
approval. Omitting the unused field is an implementation representation; retained
historical queues keep their stored fields, while newly selected replacements
use the new shape. Wheel-loss triggers, geometry, timing, physical continuation
dice and deterministic replay remain separate. See
[the audit](rule-audit.md#plain-skid-direction-selector).

## Selected ramplate contact audit, December 4, 2026

The selected `classic-2014` PDF hash recorded below, printed/PDF pp. 18, 51 and
57–58, supports the bounded contact/installation cases in
`tests/fixtures/classic-2014-ramplate.mjs`. Independent review approved twelve
contact cases and three even-damage outcomes before the command correction.
The command now uses an installed working front-mounted plate only when the
adjudicated physical contact facing is front. Cargo, another body facing or a
destroyed marker grants no plate effect. Malformed rear mounting is rejected as
an active plate by implementation policy; this does not relocate the equipment.

Collision classification or travel-leading “effective front” does not establish
physical front involvement. The fixture assumes upright cars and supplied working
status. Other families, special poses, actual contact geometry, destruction timing,
fake plates, both-plated rounding and complete collision eligibility remain
separate. No new family prohibition is introduced. Existing collision arithmetic
and recorded historical damage are unchanged. See
[the audit](rule-audit.md#selected-ramplate-contact).

## Selected reflex evidence audit, December 3, 2026

The same selected `classic-2014` PDF hash identified below, printed/PDF pp. 8–9,
supports eighteen positive skill-modified die/handling-bonus cases in
`tests/fixtures/classic-2014-reflex.mjs`, approved independently before changes.
The numeric result and the handling bonus are distinct. New encounter setup
retains its actual die and applied modifier with that result; old bonuses are
not converted into fabricated dice. P. 8's equal-speed timing choice and optional
alternating increments remain separate, unimplemented workflow contracts.
Raw-versus-adjusted reflex comparison and exact ties are not settled by this
recording increment. See [the audit](rule-audit.md#selected-reflex-evidence).
Both are answered under "Three movement rulings" below.

## Selected damage audit, December 3, 2026

The selected `classic-2014` PDF (SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`),
printed/PDF pp. 28–30, 48–49 and 58, supports the bounded armor and cage-stage
examples in `tests/fixtures/classic-2014-damage.mjs`. The independent review,
exterior barrier decision, adapter evidence and unresolved allocation/rounding/
layout/protection domains are recorded in
[the damage audit](rule-audit.md#selected-armor-and-internal-damage).
The publisher's historical mixed-edition FAQ has not been admitted as Classic
errata; its collision statements require edition reconciliation. No source prose
or retrieval copies are stored here.

## Agreed direction

The prior chat, "Foundry Car Wars Search" (December 2, 2026), settled on:

- A fresh, independently written classic Car Wars implementation for Foundry v14.
- Full mechanics automation, including movement, handling, combat, damage, and
  construction. Permission from the publisher is not a prerequisite imposed by
  this project's workflow for writing original mechanics code.
- Original code, explanatory prose, examples, artwork, and interface.
- No imported code or assets from Foundry-Car-Wars-Deluxe.
- Ballistic Asphalt as the project name; `ballistic-asphalt` as system/repository ID.

The initial records track state only. No rule tables or equipment catalogues have
been copied into the scaffold. No rulebook files belong in this repository.

## Edition decisions

The first profile uses **Car Wars Classic, 2014**, the publisher's 64-page PDF:
https://www.sjgames.com/car-wars/games/classic/img/car-wars-classic-rules.pdf

Printed page numbers match PDF page numbers. The reference is kept outside Git.
Pocket Box and Deluxe procedures are not silently mixed into this profile.

## Implementation references

For each implemented procedure, record its publication, edition, page/section,
the original function or data file implementing it, and behavioral checks. Record
mechanics as formulas, values, or concise original descriptions. Do not transcribe
publisher explanations, crash narratives, worked examples, or equipment prose.

| Procedure | Pages | Original implementation | Behavioral checks |
| --- | --- | --- | --- |
| Phase timing, distances, speed changes | 7-8, 14 | module/rules/movement.mjs | tests/movement.test.mjs |
| Printed braking amounts and rapid-braking phase bookkeeping | 8-9, 14-15, 27, 59 | module/rules/movement.mjs, module/services/gameplay.mjs | tests/classic-braking-oracle.test.mjs, tests/braking-workflow.test.mjs |
| Bends, drifts, swerves, pivot geometry | 11-14 | module/rules/geometry.mjs | tests/movement.test.mjs |
| Handling, reflexes, recovery, control | 9-10, 15, 40 | module/rules/handling.mjs, module/services/gameplay.mjs | tests/movement.test.mjs, tests/handling-recovery.test.mjs |
| Printed control thresholds and conditional control die | 10 | module/rules/handling.mjs, module/services/gameplay.mjs | tests/classic-control-oracle.test.mjs, tests/control-workflow.test.mjs |
| Crash effects | 17-18 | module/rules/handling.mjs | tests/movement.test.mjs |
| Selected crash classification and named follow-ups | 17-18 | module/rules/handling.mjs, module/services/gameplay.mjs | tests/classic-crash-oracle.test.mjs, tests/crash-workflow.test.mjs |
| Attack modifiers, natural-two failure, ammunition | 25-27, 33 | module/rules/combat.mjs | tests/combat-construction.test.mjs |
| Armor, internal penetration, fire | 28-31, 48-49 | module/rules/combat.mjs | tests/combat-construction.test.mjs |
| Collision speeds and opposing mass | 19-21 | module/rules/collision.mjs | tests/combat-construction.test.mjs |
| Printed collision mass bands and temporary-speed factors | 19, 21 | module/rules/collision.mjs | tests/classic-collision-oracle.test.mjs, tests/collision-workflow.test.mjs |
| Body, chassis, suspension, plant, tires, armor and load limits | 48-54 | module/rules/construction.mjs | tests/combat-construction.test.mjs |
| Selected car construction values, loaded totals and performance boundaries | 48-52, 55, 57 | module/rules/construction.mjs | tests/classic-construction-oracle.test.mjs, tests/construction-workflow.test.mjs |
| Automatic and linked fire; road weapons and clouds | 31-33, 55-58 | module/services/gameplay.mjs, module/rules/hazards.mjs | tests/gameplay.test.mjs, tests/hazards.test.mjs |

Movement distances are generated mathematically using a repeating phase order.
Control thresholds are numeric functional relationships; no table artwork,
explanatory prose or crash narratives are reproduced.

The [motion author audit](rule-audit.md) compares all 61 printed p. 7 rows,
their ram formulas and p. 8 intermediate speeds against an independently entered
numeric fixture. An independent review agent approved all 61 printed numeric rows;
30 intermediate cases remain a qualified interpolation interpretation. The selected
source hash and printed/PDF mappings are recorded there and in the fixture. This does
not close the chapter, phase-order discretion or collision-procedure audit.

The [collision numeric audit](rule-audit.md#collision-numeric-correction) separately
checks all 484 temporary-speed factors, seven printed vehicle mass bands and
seven derived weight-extension cases. A rounded mass ratio differed in six cells;
the exact factors now govern new resolutions. Modifiers outside the printed
matrix require adjudication before collision dice or handling/damage writes.
This preserves saved outcomes and does not establish complete collision fidelity.

The [selected crash audit](rule-audit.md#selected-crash-outcomes) checks table-one
numeric categories, table-two rear-corner square counts/follow-up/fire restrictions
and modifier arithmetic. New results correct the minor fishtail for totals 9–10,
preserve table-two firing prohibitions during follow-up, and record the severe
skid's minor follow-up slowdown. Existing queued states retain their recorded
values. Geometry, timing, worst-result retention and roll/vault continuation
remain separately unverified. A subsequent p. 15 check supports the selected
15/30-degree turning-key angles; pose, pivot and grid implementation are not yet
certified as complete source geometry.

The [braking audit](rule-audit.md#braking-and-declaration-bookkeeping) confirms
printed difficulties/tire expressions and original-speed control. Rapid braking
now consumes the phase's maneuver and records effective difficulty once for the
existing firing ledger. The single-driver contribution is checked on dry roads,
in heavy rain and with working ABS. Gunner treatment remains a
source-interpretation domain. Physical crash timing was one too, until Sacha's
ruling of December 25, 2026 ("Three movement rulings" below).

The [car-construction audit](rule-audit.md#selected-car-construction-and-performance)
checks printed car values and independently calculated selected designs. It
corrects a packed spare's attached-magazine space allocation. Installed and turret
feeds retain their interior accounting; cargo assemblies use cargo capacity.
The fixture distinguishes unrounded tire-factor intermediates from aggregate
rounding, without claiming that every rounding stage or construction workflow is
settled. Existing Item resources are preserved and no source profile is converted.

The P0 extraction in `module/rules/move-plan.mjs` reuses these existing helpers
for both preview and commit, including the same allowance, order, surface,
equipment and collision checks. It changes preview admission, not the numeric
movement profile. `tests/move-plan.test.mjs` and the architecture comparison are
explicit alpha characterization; independent source-conformance audit remains open.

Construction includes bare specifications in original data structures. Distinctive
publisher product names are replaced with neutral plant/tire identifiers. Descriptive
equipment text, layout, illustrations and stock vehicle designs are not included.

The temporary-speed relationship is calculated by rounding the damage-modifier
ratio to quarters. Maximum powered speed is rounded down in 2.5 mph steps.

Original practice vehicles, ready-made stock designs (`module/data/stock-designs.mjs`,
issue #533) and the arena are new compositions, not transcribed or renamed book
vehicles, scenarios or maps. Every stock design uses original names, original
part combinations and original descriptions, covers each supported body type
across multiple price points, is verified by automated construction tests, and
can be loaded in the vehicle designer or chosen for the practice scene. The
vehicle and weapon SVGs are authored directly as simple geometric shapes.
Equipment presets use concise original names and bare numerical mechanics, with
no publisher catalogue prose.

## Expanded data coverage

Tire blowouts use Classic (2014), p. 15: first tire loss in a pair is D2; losing
the last tire at a position is D6, sets handling status to -6 and reduces handling
class by two. This is distinct from whole-wheel destruction's three-point loss.
Direct hits and area tire damage share `module/rules/tires.mjs`; existing loss is
not charged again. Service uses p. 41 for tire removal, replacement and salvage,
and construction's tire specification for purchased replacement cost/DP/weight.
Removed tires remain absent after recalculation. Fitting saved components uses
their supported repair difficulty, keeps existing damage/ammunition and checks
the proposed construction. Unsupported repair categories remain rejected rather
than receiving invented installation outcomes. Salvage transfers are recorded in
both vehicle ledgers; the outbound record retains the part snapshot for recovery
if a cross-document update fails.

Character progression uses Classic (2014), pp. 38-43: free baseline skills,
general/restricted point balances, stepped improvement costs, new-skill training,
general skill rolls and natural-two failure, mechanic-only full-time advancement
and wages, prestige thresholds, personal vehicle/repair discounts, arena prize
bonuses and weekly upkeep. `module/rules/characters.mjs` calculates outcomes;
character document updates retain the ledger. The GM records awards, available
downtime and transactions; no kill, surrender or prize is automatically inferred.
Downtime must be recorded before training can consume it. Generic skill checks
do not replace specialized handling, firing or repair procedures. Skill-specific
points are spent only on their named skill, ahead of general points.
`tests/characters.test.mjs` checks cost/discount boundaries and training exceptions.

Magazine mechanics use Classic (2014), p. 57: each extra feed adds $50, 15 lb,
one interior space and one weapon DP. Its ammunition has the original weapon's
capacity and adds its own loaded cost/weight. Extra magazines occupy interior
space even when their weapon is turret-mounted. The $250 selector changes feeds
without a firing action; exhausted feeds advance automatically. Reloads use the
p. 41 trivial service procedure and debit missing-round costs. Single-use
launchers use pp. 55-56 and two p. 41 service stages: remove the spent unit, then
install its replacement at the weapon's repair difficulty. A purchased
replacement remains recorded across failed installation attempts. Mixed grenade
loads remain a separate, explicit TODO until their individual effects are ready.
`tests/ammunition.test.mjs` and saved gameplay tests cover these relationships.

The p. 57 magazine switch entry also says a weapon on automatic fires all of one
magazine before moving to the next feed the player programmed before combat.
During an encounter the selector therefore refuses to change the feed of a
weapon on automatic; taking it off automatic (p. 31, a firing action) makes the
selector available again. Programming the order stays a between-encounter
action. The page does not say what happens when a firer selects an empty feed,
or what a weapon without a selector does when its feed runs dry. The existing
behaviour is kept and recorded as an interpretation: the shot comes from the
first loaded feed in the programmed order, then in record order, and that feed
becomes the selected one. No weapon draws more than one round from a magazine
feed per firing (rocket pods are single-use with no extra magazines), so a burst
split across two feeds cannot arise and is not modelled.
`tests/ramplate-magazine.test.mjs` covers these cases.

The campaign maintenance procedure uses Classic (2014), p. 41, in
`module/rules/maintenance.mjs`: dedicated repair thresholds, tools, time,
three-point armor work, one-point component work, one-time jury-rigging and
component salvage. The dedicated repair chart governs these service rolls,
including its trivial-job thresholds; the general natural-two skill failure is
not substituted for that chart. Unsupported component repairs are rejected.
`tests/maintenance.test.mjs` checks boundaries; saved-workflow tests cover failed
attempt time, authority, salvage transfer and avoiding repeated jury rigs.
Recalculating a design preserves existing damage and consumables. Reference
records and campaign histories remain distinct from free-form GM resource edits.

The portable shop uses rendered Classic p. 59 with the p. 41 tool modifier, in
`module/rules/portable-shop.mjs`. The p. 59 entry lists four separate cases of
2 DP with $1,000, 75 lb and one space. The page leaves it unclear whether the
price, weight and space are per case or for the whole shop. This project reads
them per case, as the 1985 Deluxe Edition rules state outright and as
the procedure inventory already records, so a full shop costs $4,000, weighs
300 lb and fills four spaces. Each case is one separately recorded vehicle item
("Field workshop case"), fitted or stowed as cargo; construction refuses grouped
case records and more than four cases. Cases take ordinary component damage and
keep working until their second DP is gone.

The +1 "Portable workshop" service tool is no longer an unchecked GM
declaration. It needs at least one working case on the vehicle being serviced,
and that check runs before any roll, payment or write, including campaign
purchases with installation. With all four cases working, the mechanic gets +1
with no search. With one to three, a 1d100 roll at or below 25% per working
case finds the part; otherwise the shop is no use for that attempt and the
mechanic falls back to the tools they carry (a tool kit at +0, a compact kit
at -1, or improvised tools at -2). The page states a percentage, so this is the
only non-d6 roll the gameplay roller accepts. Each attempt searches again,
reading "the particular repair attempted" as the single attempt. The search is
rolled on the GM client and saved only in that attempt's service-log entry, in
the same update as the attempt; a search result in the request is ignored, and
malformed case records block the shop rather than raising its chance.

Not implemented: a shop carried in a different vehicle from the one being
repaired and cases carried by pedestrians. Campaign retrofit purchases of cases
install at Easy, the salvage difficulty for unnamed parts (Sacha, 2026-12-23;
see Issue #23 accessory installation). Readings Sacha confirmed on December
20, 2026: per-case pricing; the search is repeated for every attempt; a
damaged (1 DP) case still counts; and a missing part leaves carried tools in use.

Sacha requested all classic sourcebook data on December 2, 2026, using neutral
AI-assisted naming and original wording. The [active TODO list](todo.md) and
[sourcebook inventory](sourcebooks.md) track that work. Publication listings and
physical ownership do not establish that a section has been implemented or checked.

Sacha subsequently confirmed a starting physical collection; see
[sourcebooks.md](sourcebooks.md). The [digital reference index](digital-editions.md)
links the matching publisher listings and their 25 free previews.
Preview coverage is partial and is not recorded as a complete rulebook reference.

The [reference editions list](third-party-references.md) records the exact editions,
edition differences and titles without a full reference. Having a reference does
not establish rules accuracy: verify page coverage and numbers against rendered
pages before adding mechanics or data, and keep reference files outside Git.

Reference copies, including the 1992 Catalog from Hell (211 PDF pages; printed
pages are PDF pages minus two), are held outside Git; see
[external references](reference-ingestion.md) and verify values against the
printed page before use.

The first additional Classic batch in module/data/equipment.mjs uses pp. 55-56
for seven direct-fire presets, p. 58 for the improved fire extinguisher and
three-space turret, and pp. 30-31 for explosion eligibility and beam fire ratings.
New preset Items carry publication/page references in flags; existing Items are
unchanged. tests/equipment.test.mjs checks loaded construction totals, fractional
spaces, van-only mount capacity and suppression thresholds. tests/gameplay.test.mjs
checks installation, expenditure, queued damage and phase-end application for all
seven weapons. scripts/check-foundry.mjs validates every preset with native models.

Weapons requiring ammunition-specific effects, multiple separate attacks or new
scene actions remain unimplemented rather than receiving generic success behavior.
Later editions require explicit conflict/errata decisions before their values are
selected. Assess individual compilations and expressive entries while preserving
verified mechanical outcomes and independently written code, names and explanations.

Infrared beams use Classic (2014), pp. 33 and 56. All four sizes retain ordinary
beam construction and power ratings, with twice the purchase cost. Smoke/paint
length uses the union of crossed clouds; the p. 33 rounded-up half-inch measure
also governs p. 56 attenuation. Each measure subtracts one damage point per
rolled damage die, with damage floored at zero. The ordinary visibility penalty
still applies. Burning oil uses its smoke-cloud behavior on p. 56. Ordinary beams
remain blocked, with rejection before resource expenditure. Infrared configuration
persists on Items and distinguishes otherwise matching linked weapons.

Disposable rocket pods use Classic (2014), pp. 55-56: six one-die rockets,
two active rockets destroyed per lost structural point, separate hit and damage
rolls, and combined damage for the handling hazard. Damage entries remain separate
through phase resolution, with only the last hit carrying the combined hazard.
Saved live-rocket counts decrease under impact and fire; structural repairs do
not recreate destroyed rockets. The spent pod uses the existing paid replacement
workflow and cannot take extra magazines or reloads. Building breaches and debris
remain part of the outstanding obstacle workflows.

Improved mines and burning oil use Classic (2014), pp. 31-33 and 56. The improved
mine retains the ordinary trigger and one-inch tire blast range but uses 1d6-3
tire damage and 2d6+3 underbody damage. Every vehicle whose counter overlaps the
mine counter takes the underbody attack (confirmed, see Remote-controlled
mines); nearby vehicles' tires are included in the blast. Wheel points
use the recorded front/rear/left/right counter corners (paired tires share their
position); these are explicit counter geometry, not image recognition. Mine and
spike drawings are half-inch squares; liquids/clouds are one by half an inch.
Turret drops offer a direction, and automatic dropped fire is placed behind the
vehicle as specified on p. 32.

Burning oil begins as oil, ignites one phase later, burns for 25 phases, then
leaves a normal one-minute smoke cloud. Its contact damage repeats after each
five phases of continued exposure, as specified on p. 33. Fire ratings are 3/2
from p. 31. Contact itself is D1; the slick's D2 modifier applies to other
hazards and maneuvers without repeatedly charging stationary contact. Pure phase
timers retain precision across turn boundaries; older turn-based drawing expiry
flags remain readable. Tests cover staged ignition, repeat exposure, cloud
expiry, blast range, wheel triggers and loaded construction values.

Projected spikes use Classic (2014), p. 55. Aimed ground fire uses p. 26's ground
target modifier and creates a half-inch spike field on a hit, with ordinary p. 32
spike contact behavior. Coordinates are tabletop inches from the scene origin;
the complete counter must fit inside the scene. A missed shot lands astray: see
"A missed shot at the ground".
Direct tire shots receive both the ordinary tire targeting modifier and the
weapon's additional -4 penalty, and queue one-die tire damage without damaging
armor. Armor targets are rejected before ammunition is spent. Pedestrian targets
and the explicit automatic ground profile are now described in their sections below.

Whole-wheel destruction uses Classic (2014), p. 15. The last wheel at a position
costs three handling-class points; changing an already bare tire position to a
lost wheel costs the additional point. Losing two car wheel positions, or one
cycle/trike wheel position, forces Crash Table 1, prevents steering and commanded
acceleration/braking, and makes the vehicle coast down 30 mph each turn. Paired
wheels retain their independent loss states. Recalculation and native-model
round trips preserve wheel loss. GM adjudication records destroyed/replaced wheel
assemblies separately from tires; recording a replaced wheel fits no tire and
does not invent a wheel price or service difficulty. Tire service refuses an
absent wheel until that replacement has been adjudicated and recorded.

Classic p. 9 distinguishes the final damage source: mines, grenades and enemy
weapon fire destroy the whole wheel when they finish a tire. Direct tire attacks
and mine blasts therefore carry wheel-destruction context; tire wear, road spikes
and burning damage do not. Tests verify this distinction, including nearby mine
blast targets. The GM's manual tire-damage tool keeps its tire-only default and
the explicit wheel control records separately adjudicated wheel destruction.

Cycle/trike driver selection uses Classic pp. 9 and 40: cycles and regular
trikes use Cyclist, while reversed trikes use Driver. Untrained penalties are
three and two handling-class points respectively, without repeatedly accumulating
across encounter starts. The selected skill affects reflexes, crash modifiers and
handling recovery, including wounded-crew penalties. Cycles reject powered
reverse. Classic p. 14 instead lets the rider push a cycle backward at 2.5 mph:
the speed command accepts −2.5 mph for a cycle and refuses any other reverse
speed. The push needs no running engine, fuel or acceleration, and the
unpowered end-of-turn slowdown doesn't stop it; only a missing or incapacitated
rider does. It is
reached from a stop through the ordinary full-turn stop before reversing
direction, which p. 14 applies to all reverse travel. Reverse maneuvers stay
one difficulty class higher. Sacha confirmed three readings on 2026-12-25: the
push needs a rider aboard (the cycle's driver, as for any speed change), it is a
speed of exactly 2.5 mph rather than "up to", and it needs no engine or fuel.
Someone on foot can move a cycle too; see "Walking a cycle".

Classic pp. 53-54 govern the shared cycle tire specifications for trikes, the
reversed-trike three-point HC maximum, front-pair wheel placement, regular-trike
ram-face restriction and expanded side arcs. Identical front/side trike weapons
can link against a target in the common front arc. Opposite-side and rear targets
remain outside inappropriate mounts. Sidecars, rider hits and
the remaining family-specific damage/movement rules are still outstanding.

Classic pp. 5 and 11 use half-inch square cycle counters, with a cycle replacing
the front half of the ordinary car counter. Creation and design recalculation
now normalize physical counter dimensions at 15 feet per tabletop inch, adjusting
for the scene's grid distance. Recalculation keeps the counter center fixed and
preserves custom artwork. The included cycle SVG is original geometric artwork.

Self-service repair parts use Classic p. 52: armor's $50 per repaired point with
p. 48's repair multiplier (plastic ×1, fireproof ×2, reflective ×2, combined ×4),
and component repair bills of 10% for one
missing point, 30% for two, 50% for three, continuing in 20-point percentage
increments. Doing the work oneself removes one third of that bill. Each p. 41
repair attempt charges the difference between the remaining before/after repair
bills, rounded in cents, so multiple one-point repairs do not repeat the complete
bill or accumulate cent drift. Power plants use their actual design price; ammo
is excluded and fitted magazine hardware is included. Funds are checked before
rolling; successful work pays for restored points, while failed work records time
without an unspecified parts-loss charge. Rental/garage fees and negotiated
discounts remain explicit campaign transactions. The zero-armor case follows
p. 52's armor repair procedure; the destroyed-component restriction on p. 41 is
retained for weapons and other components. Later-edition armor repair multipliers
are not substituted into Classic.

Reflective armor's repair multiplier is explicitly independent of its construction
price. The first service implementation reused construction factors; the p. 48
audit corrected this before release. Existing service receipts remain historical
records rather than being silently repriced.

Starting characters use Classic p. 38: thirty points, ten per purchased level,
with Running, Climbing and hometown Area Knowledge free at base level. The
initial allocation is separate from p. 39 advancement, so learning costs and
downtime are not charged at creation. Mechanic may be selected at creation,
including +1/+2 as discussed on p. 42. A GM initializes an unused record once;
the recorded allocation prevents repeating it. Existing characters retain their
saved skills. Vehicle gunnery uses p. 40's −3 untrained penalty, plus p. 30's
wounded penalty where applicable; the general untrained skill-check penalty is
not substituted for this weapon-specific rule.

Road conditions use Classic p. 15's weather, gravel and bank modifiers, p. 23's
off-road handling/crash adjustments, p. 49's off-road suspension exemption and
p. 50's radial/off-road tire effects. These were checked against rendered pages.
Conditions modify existing hazards or maneuvers; straight travel creates no
weather control roll. Maneuvers apply their conditions once before the check;
damage hazards apply the weather/gravel and existing oil-zone modifiers too.
Bank direction is explicitly GM-set relative to the vehicle: inward bends and
outward drifts receive the reductions. Steep-bank adjustments use two difficulty
steps. Off-road changes replace the prior terrain adjustment rather than stacking
it, and survive design recalculation and tire service. A reversed trike's capped
radial bonus is not removed twice. Pure deterministic terrain-region detection
and water/ditch/debris/obstacle rules are now recorded in the December 14, 2026
entry above; Foundry scene-region integration, command wiring and UI remain
separate outstanding workflows.

The p. 23 ordinary-car off-road wear procedure now runs at encounter start and
subsequent turn beginnings above 10 mph, adding one check beyond each further
20 mph threshold. Rolls 2–3 affect underbody armor without internal penetration;
4–5 select one tire. Off-road suspension protects the underbody, solids protect
tires, and p. 50 off-road tires prevent normal off-road wear. Wear-induced tire
loss retains a rim and uses the existing tire-loss handling workflow. Reports
include actual wear rolls and outcomes. The stated ordinary-car check is not
extended to cycles/trikes by an invented roll procedure; their family-specific
terrain interactions remain part of the outstanding family audit.

Controlled skids follow Classic pp. 12–13: the firing penalty begins with the
declared maneuver, speed loss occurs at the beginning of the next phase, and
tire wear follows the skid. A successful planned skid no longer postpones its
deceleration until movement resolution. If a fractional phase provides less
distance than the declared skid, the unfinished skid continues on the next move;
it is not silently discarded, and tire wear is applied once on completion.
This continuation makes the distance instruction explicit without adding movement
allowance. A failed control check retains its actual crash instead of applying
the successful controlled-skid schedule.

Classic p. 17 starts crash effects in the next phase with movement, restricts
post-skid movement in that phase to straight travel, and preserves the worst
subsequent crash. Crash records now store their earliest phase; their firing
penalties apply immediately. Resolving a crash records its physical trace and
movement-start state, stops grounded counter overlap for GM collision resolution,
and checks road contact for skids, fishtails and spins. Skid paths retain both
legs around their change in travel direction. Tire loss during resolution cannot
be overwritten by the older completed skid. Rolls/vaults still need their separate
ground/airborne contact audit; these checks do not claim complete crash physics.
The controlled-skid distance continuation above is an explicit interpretation
for declared controlled skids, not a change to the p. 17 half-move limit for
uncontrolled table skids.

Crash Table 1 (p. 17) moves a skidding or spinning vehicle along the direction
it was travelling before the maneuver or hazard that caused the crash, which may
differ from where it points. Every crash heading is therefore its direction of
travel: the counter's facing, or the opposite direction while it reverses. This
covers maneuvers, controlled skids, speed-change and GM hazards, road zones,
jump landings, tire and wheel loss, bootleggers, cycle blades, sidecar jettison
and queued hits (gunfire, grenade blasts, melee and personal fire), as well as
collisions. Maneuvers keep the pre-maneuver direction, and queued hits use the
target's speed when the hit is queued. A control roll given no heading (sidecar
jettison, area-sweep and mine-burst hits) reads the counter's current facing and
speed; it used to default to 0 degrees. GM hazards, braking and jump landings
also read the counter's current facing rather than the facing recorded at the
last move, because crash movement such as a fishtail can turn the counter
without recording a move.
A crash that replaces one under way, or pending from an earlier phase, keeps the
recorded heading, since the vehicle is still moving that way. Later replacements
in the same phase keep it too (the record marks the heading as inherited). A crash recorded
earlier in the same phase has not moved the vehicle yet, so a worse one replacing
it (for example a maneuver's crash after a road hazard on the same move) uses its
own heading. After a skid's slide, the rest of
the phase's move is ordinary travel, so a reversing vehicle continues backwards.
A road zone met while a crash moves the counter takes the crash's heading on the
slide itself and ordinary travel on the rest of a skid's move, including in the
crash's final phase after its record is cleared. A crash from a contact on that
ordinary-travel part takes the ordinary heading even when a follow-up skid is
already pending.

Classic p. 32 checks mines/spikes when a vehicle crosses a counter or its adjacent
area. Merely advancing a phase with a stationary counter is not a crossing.
Solid road fields therefore check movement paths, while burning-oil exposure
still has its separate timed stationary check. A dispenser records its existing
contact when creating a solid field; leaving that contact clears it, so returning
to the field triggers the ordinary check. This is contact history, not permanent
immunity for a vehicle's own mines. Earlier stationary-mine test fixtures were
replaced with real movement across wheel-contact paths.

Aiming hardware uses Classic pp. 57–58, checked on rendered pages: station
processors +1/$1,000 and +2/$4,000; type-limited processors +1/$500 and +2/$2,500;
the neural interface +3/$16,000/100 lb/one space; the utility processor +1/$4,000.
Station processors follow one vehicle crew position. The driver position persists
through a change of driver; each gunner assignment identifies its existing seat.
Type-limited aids additionally retain the configured crew member, weapon's bare
mechanical type and mount. The neural interface retains the particular Item and
crew member, honoring its specific-weapon restriction. Identical other weapons
can share a type-limited aid; a different mount/type cannot. A sidecar's mounts
(p. 53) are positions of their own, so an aid set to a cycle's front gun does not
aid the same gun on the sidecar's front. Applicable bonuses
use the largest value and do not stack. Automatic fire gets no aiming-aid bonus.

Plant-dependent aiming hardware and suppressants are destroyed with their plant;
repairing/replacing the plant does not restore that equipment. The utility
processor's p. 58 comparison to an ordinary targeting computer is interpreted to
include the same plant dependency. The neural interface survives the plant's
destruction, because the page does not say otherwise. Sacha confirmed both
readings on 2026-12-25 (#11). Ram faces are destroyed when front armor is
depleted (p. 58). Cargo spares neither operate nor follow installed-equipment destruction. Aiming-aid
durability is an installed/disabled status marker, not a fabricated independent
damage-point specification. Their sheets omit a numeric durability control.
Saved manual crew aiming modifiers remain available only on vehicles with no
installed aiming aids; installing hardware makes explicit assignments authoritative.

Explicit weapon links use Classic p. 33 ($50, no weight/space) and smart links
use p. 58 ($500, no weight/space). A link can contain other links; repeated leaves
fire only once. Cycles, missing members and cargo weapons are rejected. Ordinary
links require a common aimed location; smart links can bridge locations but every
weapon must still have a valid arc to the same target. A nested smart link may
join an ordinary link where that ordinary group shares one of its locations.
The existing trike common-front exception remains target-dependent. Unlike
dropped effects may share any link, including an aimed weapon's trigger, because
they need no hit roll. For unlike direct-fire members, the firer selects one type
to aim; matching weapons aim together and the others make immediate fixed-line
shots under p. 33. Individual weapons retain their independent trigger, including
those in saved legacy link-name groups. A saved legacy group's selected weapon
determines its aimed type; explicit links expose a separate selector.

All members preflight before a linked volley spends ammunition or rolls attacks;
an invalid arc, empty/disabled weapon, scheduled automatic weapon or inadequate
shared power rejects the whole declaration. Each valid shot still rolls/spends
separately with one crew action. Per p. 33's shared modifier instruction, the best
applicable aiming-aid bonus among the aimed members applies to that aimed volley
without stacking; the configured weapon must be part of it. A computer assigned
only to a dropped effect cannot transfer a nonexistent hit bonus. The neural
interface is the exception: its +3 applies only to the weapon it is assigned to
(p. 58), and the other linked weapons use the best targeting computer among them
or nothing. Sacha ruled this on 2026-12-25 (#11). Before that, the whole volley
shared the +3.

Immediate unaimed shots use p. 31–32's fixed firing line and the movement traces
already accumulated before the trigger is pressed; future movement is not used.
This applies the automatic-fire crossing instruction to p. 33's immediate timing.
The nearest intersected counter/recorded pose supplies the target location and
facing, rather than aiming toward its later position. Automatic fire at turn end
uses the same solution, and all traces remain available until every participant's
automatic weapons have checked them. Unaimed shots have no crew skill, computer,
manual aimed modifier or sustained bonus; their expenditure and resulting queued
damage are reported separately. Missing/blocked modeled targets still consume the
shot, including all live rockets in a pod. A turret cannot supply a fixed unaimed
line (p. 31). Pedestrians and automatic projected-spike ground placement now have
their own implemented workflows below. An aimed level shot that misses can go on
to the next target ([Missed shots](#missed-shots-classic-p-37)). Buildings and
other missed-shot terrain effects remain outstanding.

Decoy ram faces implement the fake ramplate on rendered Classic pp. 57–58. Each
costs and weighs five points of the vehicle's front armor, using the vehicle's
plastic material multipliers. A front facing carrying only metal armor uses
metal's 2.5 cost and five weight factors instead; a mixed metal/plastic front
uses the plastic material. The page does not address layered fronts; Sacha
confirmed this reading on 2026-12-23 with the campaign pricing (#23). A decoy has no collision effect and uses no space.
Like a real face it mounts only at the front (construction and campaign
retrofits refuse any other mount for both; p. 57 sets no per-vehicle count, so
none is enforced), and front-armor depletion destroys
it through the same dependency as the real plate. Cargo spares neither operate
nor follow that dependency. The p. 57 ram-face family list (cars, trucks, boats
and reversed trikes) is now enforced in construction for cycles as well as
ordinary trikes, matching the campaign purchase check. Page 58 says a fake
plate cannot be told from a real one without a close inspection. A viewer who
is neither the vehicle's owner nor the GM therefore sees every real or decoy
face the vehicle carries under the neutral name "Ram face" on the vehicle
sheet, with no link to its record, and that ram face's own record does not open
for them; an open one closes if an ownership change (including one an unlinked
token inherits) or losing the GM role removes their right to inspect it. The owner and GM keep the true names. This is presentation only:
Foundry still sends the full Item data to any client that may view the Actor,
so it does not hide the decoy from someone reading document data directly.
Page 58 defines no close-inspection procedure, so revealing a decoy remains a
GM ruling and has no automation. Campaign retrofits price it as described
under "Campaign spikes and decoy faces" below. Bumper spikes and the brush cutter,
which also follow armor destruction on p. 57, are implemented below.

Bumper spikes implement the rendered Classic p. 57 entry. Each set costs and
weighs five armor points of the vehicle's material at the body's armor rates
(p. 49). A facing carrying only metal armor uses metal's 2.5 cost and five
weight factors, following the decoy face's documented interpretation. Separate
front and rear presets record the only two permitted facings; construction
rejects other facings, more than one set per end, sidecar mounting and any
vehicle that also carries a real ram face. The page forbids fitting spikes
together with a ram plate; this is applied to the whole vehicle,
as an explicit interpretation, because the page does not limit it to one facing.
The decoy face is not a ramplate and is allowed. The page does not state that
the facing must be armored, but it prices spikes from that armor and destroys
them with it, so construction requires armor on the spiked facing rather than
let an unarmored facing count as already destroyed. Sacha confirmed both
readings on December 25, 2026 (#9, question 5): spikes never share a vehicle with
a ramplate or brushcutter, even at the other end, and both need armor on their
side.

In a collision, spikes participate only when their facing is the adjudicated
contact facing, as the ram face does. Each participating set rolls its own 1d6,
which is added to the shared impact roll for the damage that vehicle gives,
before that vehicle's damage modifier and any ram-face transformation. An impact
with no damage dice (zero relative speed) rolls no spike die. The roll is made
before any write, and a blocked exterior-excess decision records it with the
impact dice so the collision is never repeated. Depleting all plastic and metal
armor on a facing destroys the spikes there; cargo spares neither operate nor
follow that dependency. Against a pedestrian the spike die alone is doubled, after
the vehicle's damage modifier (Sacha, 2026-12-25); see "Vehicles hitting
pedestrians".

Campaign spikes and decoy faces (issue #23): Sacha decided on 2026-12-23 that
a bumper spike set or a decoy ram face bought between encounters is priced the
way construction prices it, from the facing's installed armor at the moment of
purchase: five points of the vehicle's armor material at the body's rates, or
five metal points (2.5 cost, 5 weight) when that facing carries only metal; a
facing with both layers uses the material. The usual ten-percent retrofit
charge (p. 52) is added unless the part fills a vacant original fitting, and
it installs at Easy like other accessories the repair chart does not name.
Spike sets are matched to original fittings by end (front or rear), so a set
on the other end pays the charge; an accessory plan recorded before this
distinguished ends counts its spike sets for either end. Later armor changes
do not reprice a part already bought. Tests are in
`tests/spike-decoy-purchases.test.mjs`.

Body blades implement the rendered Classic p. 57 entry, which defines them by
reference to the p. 53 cycle blades. A set costs and weighs three points of
plastic armor at the body's rate (p. 49), whatever armor the vehicle carries,
because the page says they need not match its armor. Construction admits one
installed set on the main body of a car or trike. Cycles are refused because
they have their own cycle blades; trikes are admitted because p. 54 lets them
use car or cycle accessories. The adjacent-pass action used for cycle blades now
also serves a car or trike with working body blades: the same 1d6 (hit on 1–3),
one point per full 20 mph and D2 hazard for the striking vehicle, queued for phase
end. Adjacency for body blades uses the existing adjacent-square test against the
vehicle's counter (the melee rule), since the cycle's 0.75-inch centre distance
assumes a cycle-sized counter; the cycle test is unchanged. As for cycle blades,
adjacency is checked at the counter's position when the action is taken, not along
the path moved during the phase. A roll destroys body
blades as it destroys cycle blades. Imitation blades ($20, no weight or space,
pp. 53 and 57) are one record for both families with no effect, and survive a
roll because neither page destroys them. Sacha confirmed on December 25, 2026
(#9, question 6) that cycles use cycle blades only, that trikes may use body
blades, and that fake blades survive a roll. Campaign retrofits quote the
plastic-armor price and install at Easy (Issue #23 accessory installation).
The +2 damage to a
pedestrian the bladed vehicle hits is in "Vehicles hitting pedestrians". Both blade checks need movement in the current phase: a path
recorded earlier in the turn, or movement the GM waived, does not count
(`movedThisPhase`, Issue #36).

Vehicle communications was rechecked for this slice. Classic 2014 has no
vehicle-radio entry, price or operating rule on pp. 45–59. The p. 47
walkie-talkie only compares itself to a vehicular CB, and the p. 58 utility
computer leaves "data communications" programs to the referee, so
`equipment.vehicle-communications` stays open and no radio action is added.

The walkie-talkie itself is a carried item (`radio` in
`module/data/personal-equipment.mjs`, issue #16) with the three values the
rendered p. 47 prints: $250, 1 GE and a three-mile range. The character sheet
shows the range; the players and GM decide at the table what is said and who
hears it. Rechecked for this item: the Compendium index and Uncle Albert's 2038
catalogue repeat the same entry, and no ingested edition adds a talking action,
channels, jamming or interception, so none is invented. The one-point condition
is an available/destroyed marker like other small gear, not a printed DP value.

Integral roll frames implement the roll cage on rendered Classic p. 58: one
space, $150 per armor facing and one metal armor point's weight per facing.
Cycles have two facings; cars and trikes have six. The first-build installation
guard and salvage-install rejection enforce original construction. A single
working installed frame prevents internal rolling damage and halves incoming
internal ram damage once, rounded upward, after armor has taken its full damage.
Weapons, plants, occupants and cargo inside the armor receive that protection;
tires and exterior armor do not. Ordinary weapon hits and vault landing impacts
are distinct causes and receive no cage reduction. The frame's one-point saved
durability is an installed/disabled marker, not a new damage-point rating.

The front brush blade implements the brushcutter entry on rendered Classic
p. 57: $100, 20 lb and no space, whatever the body or armor material. It mounts
only at the front of the main vehicle (not a sidecar), one per vehicle, and
construction rejects it alongside bumper spikes at either end, which also
covers the bumper-spike entry's exclusion of this accessory. As with spikes,
"not with bumper spikes" is applied to the whole vehicle. The page gives no
family restriction, so cars, cycles and trikes may carry it. It also does not
state that the front must be armored, but because the blade is destroyed with
the front armor, construction requires front armor (plastic or metal) rather
than treat an unarmored front as already destroyed. Depleting all front plastic and
metal armor destroys an installed blade; cargo spares are unaffected.

**No brushcutter with a ramplate: Sacha's ruling, December 25, 2026** (#9,
question 5). The two do not go together unless the rules say otherwise. Page 57
does not: its brushcutter entry allows regular armor and rules out bumper spikes,
and neither that entry nor the ramplate's mentions the other. So the pair is
refused in the equipment list, at the first build, and when one is bought or
installed later. This replaces our earlier reading, which allowed it.

- A vehicle built with both before the ruling keeps them, and both still work.
  Its record lists them as before, with no warning. Its other refits are not held
  up. If either one is taken off, it cannot go back on while the other is fitted.
- A vehicle that has both but was never built has to drop one before its first
  build.
- A fake ramplate may still go with a brushcutter, as it may with bumper
  spikes, because it is not a ramplate. Sacha confirmed this reading on
  December 25, 2026.
- A spare carried as cargo does not count.

The tree clearance uses p. 23, which rates small trees as D2 or D3 hazards.
Trees are not map features, so the hazard command takes an explicit small-tree
flag that is accepted only with D2 or D3. A working installed front blade then
mows the tree down with no control roll and no document write. Without one,
the flagged request is the ordinary hazard. Only forward travel uses the
blade; a reversing vehicle takes the hazard. The flag is for frontal travel
through a small tree; the GM adjudicates side contacts and larger trees
(fixed barriers) as before. The blade's lack of effect on rocks and vehicles
needs no code: it has no collision or debris effect. The two extra damage to a
pedestrian struck by the front are in "Vehicles hitting pedestrians". Campaign retrofits quote the
listed price and install at Easy (Issue #23 accessory installation).

Restrained impact seats use rendered Classic p. 59: $500, 25 lb and no space;
cycles and future sidecars cannot install them. Between encounters each seat
records one assigned occupant and whether its harness is engaged. The protected
occupant's own collision/roll share is halved before health/body-armor loss and
overflow; absorbed damage does not pass to another component. Other occupants
take their full shares. Ordinary weapon damage receives no reduction. Odd shares
round upward because the page supplies an even example without an odd-damage
rule; Sacha confirmed this reading on 2026-12-25 (#11). Roll-frame and seat
reductions apply in sequence to their respective internal and individual shares. Seat durability is
an installed/disabled marker. Timed boarding/exit (five/three turns harnessed,
one turn without a harness) remains part of the pedestrian workflow; the current
assignment control sets crew already seated before encounter start.

Searchlights implement rendered Classic p. 59 with the p. 27 to-hit entries
that name them. The plain light is $200, 50 lb, one space and 1 DP; the armored
light is $500, 75 lb, one space and 5 DP and otherwise behaves the same. Page 59
gives no mounting, facing, family or count restriction, so construction only
counts price, weight and space. Night is the existing encounter night-combat
setting (see the personal optics section below); with it off, the operate
command is refused and no recorded light has any effect.

During an encounter a crew member other than a passenger operates the light
against a vehicle or on-foot participant token. It is a to-hit roll: 2d6 plus
range, stationary, speed, target-size (every vehicle body, and pedestrian), the
operator's gunnery skill, maneuver and crash penalties, smoke/paint distance,
a paint coating on the operator's vehicle, the operator's own impairment and
paint, any searchlight blinding the operator's own vehicle, posture and an
explicit extra modifier. Like aimed fire, it is refused after a crash that
prevents aimed fire, and while a bootlegger reversal or sideways stop keeps
the vehicle moving. The darkness entry is left out, as p. 59 directs. Aiming
computers and sustained fire are left out because they belong to weapons. A natural 2 misses. A total of 3 or
more tracks the target. On a blinding attempt (vehicles only), 6 or more also
blinds the occupants of the target vehicle. Blinding is refused when any
smoke cloud lies between the light and the target. Interpretations:

- A missed blinding attempt records no lesser tracking effect.
- Each light rolls once per encounter turn, and its result lasts until that
  turn ends. This reads the book's duration rule (lasting only while the beam
  stays on target) as the turn's roll.
- Operating the light does not use up the operator's weapon fire for the turn.
  Page 59 requires a crewman but does not say whether operating counts as his
  action.
- The page gives no arc or range for the light. Only walls and vehicles
  between the light and the target block it, as they block a firing line.

The roll result is saved as one replacement of the light's own
`searchlightState` record, which carries a digest of its written fields. One
validity rule decides the record's effect, the once-per-turn limit and the
command's report: the record must belong to the current turn, match its
digest, and show an outcome consistent with its roll. The command reads the
record back after saving:

- A cancelled update, or a record whose written fields a hook changed, is
  reported as not recorded. It has no effect, and the light may roll again.
- Extra fields a hook adds are ignored, so the record still counts.
- If a hook replaces it with a different but valid record, the report gives
  that saved outcome, which is the one that applies.
- An error raised after the matching record was saved is reported as recorded,
  with the error shown.

On the read side, an attack against a target that a working light tracked this
turn takes no night penalty. That includes the reduced −1 for night optics,
since the entry is "no penalty for darkness". Vehicle weapon fire (aimed,
linked and fixed automatic), hand-weapon fire, area sweeps, tripod weapons and
melee read searchlight state. An area sweep checks each pedestrian in its
cluster separately, so only the tracked ones lose the night entry.

Grenades (thrown on foot or from a vehicle, vehicle grenade launchers and the
hand-held launcher) read searchlight state too. A grenade is aimed at a point
(p. 35), not at an object. Interpretation: it attacks a tracked object when the
aimed point lies on that object's counter, edges included, so it then takes no
night penalty (confirmed by Sacha, December 25, 2026; #9, question 7). A point off every tracked counter keeps the night entry, even if
the blast would reach a tracked object. A grenade placed in an adjacent square
makes no landing roll, so no modifier applies to it. A grenade thrown from a
vehicle, or fired from its launcher, takes the blinded −10 when that vehicle's
occupants are blinded this turn. A launcher fired from the lamp car is not
blinded by its own light, and on-foot throwers and hand-held launchers are
never blinded, as above. The throw or launch report names either adjustment.
Counter levels are not compared for this aim check; the blast itself reaches
only its own level (see Grenade blast levels).

A firer whose vehicle's occupants are blinded this turn takes the p. 27 "firer
blinded by searchlight" −10. This applies to vehicle weapon fire, hand weapons
fired from the vehicle, area sweeps and tripods fired by a tripod gunner inside
the vehicle. Page 59 states no exemption: blinded people may shoot, at −10. Fixed automatic fire is exempt, consistent with its
exemption from personal impairment, because no character aims it (an
interpretation). Area sweeps and tripods are never automatic, so the −10 always
applies to them. Page 59 blinds "the driver and crew of another vehicle", and a
blinding attempt at a pedestrian is refused. An on-foot tripod gunner and a
melee attacker, who is always on foot, are therefore never blinded by a light.
Melee takes only the tracking effect. A destroyed or packed light stops having
any effect at once.

A blinded driver's maneuvers are "at +D3" (p. 59). Classic writes maneuver
difficulty in this D-notation, as in the p. 8 controlled skid's "+D3
difficulty", so this is a flat +3 difficulty, not a die roll. The movement plan
adds it to every maneuver, special maneuvers included, after road, weather,
bank and aerodynamic adjustments and alongside the oil +D2. A braking
deceleration that is itself a maneuver (D1 or more, p. 8) also takes +D3.
Straight movement and hazards are not maneuvers and take nothing. The vehicle's
driver counts as blinded when its occupants are. The higher difficulty decides
the control roll, and it is recorded as the phase's maneuver difficulty, as
weather and oil already are. That record also sets the existing fire penalty
for maneuvering (confirmed by Sacha, December 20, 2026). The move and speed reports say
when the +D3 applied.

Vehicle weapons can target a light at −3 (p. 27), exempt from armor-facing
checks like a turret. The sheet's target searchlight number counts the
target's installed lights in item order, and the chosen one must be working.
A light on a detached sidecar can't be operated or targeted and has no effect.
At phase end the hit reduces the
light's DP. Page 59 does not route excess
damage, so it is reported and not applied (confirmed by Sacha, December 20, 2026). The
write is a step of the queued hit (below): if it was cancelled or refused, the
command raises an error, the hit stays pending and the phase does not
advance, so the GM can review it. Once the damage is recorded, the target
vehicle takes the usual enemy-fire hazard for the full incoming damage (p. 15
rates it by the hits the vehicle takes, with no exception for components), as
turret hits already do.

Hand weapons can also target a light. Page 59 says lights "can be targeted at
−3" without limiting the weapon, and p. 34 applies every vehicular-weapon
modifier to hand weapons except computer aiming, so the personal attack takes
the same −3 and chooses the light by the same number. Like a turret, the light
is exempt from the armor-facing checks and the off-facing −2. A light is
treated as a non-tire vehicle component: p. 34 gives hand weapons full effect
on tires only, and otherwise affects components through the weapon's p. 47
vehicle profile. A weapon with no vehicle effect therefore does nothing to a
light, except the p. 45 point-blank hit on a stationary vehicle, which does 1
point. Half-effect weapons do half, rounded down, and full-effect weapons do
full damage. That is the profile that turret and body hits already use. A hit
that does damage is queued like a vehicle weapon's hit on the light. At phase
end it goes through the same DP write and the same control check,
with no second write path. The light is chosen before the roll and before any
write, and the hit is queued against the target token's own actor, so an
unlinked token's light is the one damaged. A pedestrian has no light to target.

Queued (phase-end) hits are made retry-safe; this is bookkeeping, not a rule.
What the phase end resolves before its queue (automatic fire, a grenade's
landing and detonation, and the hits they queue) is saved before any hit's
record or write, so a stopped hit is in the saved queue and a retry never
rolls a landing again.
Each pending hit gets a key from the encounter id and the count of hits
resolved so far, which is saved with the queue shift.

Records: before its first effect, the queue head gets a record in a GM-only
store: a flag on a hidden journal entry with default ownership none. This
hides it from view, as Foundry hides concealed equipment; it is not a security
boundary (Foundry v14 sends every world document, flags included, to every
user). The encounter setting keeps only the entry's id. The record holds a random hit id, a random token per step, the queued hit
itself (a retry of a hit whose amount, target or another field changed since
stops for the GM) and,
for an armor or turret hit, the inputs its damage reads (struck and opposite
faces, door, items, crew gear, turn) and every die rolled (door, layer picks,
location, interception). Damage is a pure function of these (Classic pp. 41,
48–49). A record that cannot give a plan stops the hit before any effect. Once the record exists the
encounter marks the head started (`hitStarted`, the key alone, cleared when it
settles or is discarded); a started head whose record is missing stops for
the GM. The store holds only the queue head's record, written only by the
active GM. A store that is gone or player-readable stops a started head for
the GM to discard; with no head started (between two hits of an encounter) a
new store replaces it. A duplicate made by another GM session is deleted.

Steps: each effect is one update of one document, writing absolute values from
the record and, in the same update, the step's marker
(`flags.ballistic-asphalt.hits.<step token>`). The tokens are kept only in the
store, so a marker shown on an owner's sheet reveals neither the hit id nor
any other step's token (this guards what the UI shows, not the client's data). A marker is only a completion token: an owner can edit it, so
it carries no data. What a step works out that a retry needs (a tire step's
interception and tire-loss events, a sidecar's passenger share, a trike's
location roll, a light's DP, an injury's protection and dice) is kept in the
GM-only record before the step writes. So are every step's dice (a control
check's control, crash, direction and vault dice, a wheel-loss crash's roll,
direction and vault dice, a
wheelguard's interception die, a sidecar's picks): kept once before the first
write, in the same record write as the step's outcome (a sidecar's passenger
protection included), and replayed on every later attempt, whether or not the step's marker
saved, so a cancelled or failed write is retried with the dice it rolled, and
the step's values are worked out again from those dice and what is saved. The
marker only says whether the step landed. A step that rolled no dice keeps
an empty list. A retry that calls for other dice than were kept, more or
fewer (the target changed meanwhile), stops for the GM, and kept dice their
formula cannot give make the record malformed. The first plan saved wins: a
retry that works out another outcome for a step (a sidecar whose passenger
has left, a light or tire changed meanwhile; every step saves, before it writes, each value it writes with the
value it found there, items by id, so any change to them is caught) stops for the GM instead of
rewriting it. The values found are those the write was worked out from: a snapshot of the
document taken before the step's first wait (dice or a store write), for the
control check, tire, wheel-loss crash, injury and sidecar steps (damage, airfoil
and light steps work out their write with no wait before it). Each step also
reads its inputs, every other fact its outcome depends on, with that snapshot:
a control check or wheel-loss crash the speed, handling, conditions, the
crash it may replace, the driver's eligibility and skill, whether a sidecar
is attached (the design has one and it is attached), the effective travel heading (the hit's, else the counter's), working brake
control and the oil under the vehicle; the damage step every fact its plan read (items, mounts, crew and
their protection, cage, doors); an injury the protection worn, a pedestrian's
pose, on-foot state and encounter and a sidecar passenger's seat; a tire step the tires, HC, design, active suspension and
working shrouds (armor and armor type); a light step the light's kind and DP;
the airfoil step its changes; a sidecar step the sidecar, its armor type,
attachment and items (DP, rocket pod and rockets), its passenger aboard and
their protection (a recorded passenger share other than the penetration left after the items, a
missing injury when the saved inputs show a passenger aboard and penetration left,
or an injury otherwise, is malformed; a retry compares the step's mechanical outcome, never its report text). A control check or crash works out its outcome from these facts as
read before its dice. The inputs save with the plan in the same store write and
are read again right before the step writes, so a change to any of them stops
the hit with nothing more applied. A first plan the document no longer matches
when it would be saved (changed during the step's dice) is never saved: only
the dice (or a protection snapshot) are, with the values and inputs the step
was worked out from (raw values by path, never derived fields), so every retry
stops until the GM restores them, and then applies with the same dice. A
saved step plan whose dice are missing is malformed, as is a saved injury plan whose protection record is missing; they, and an injury's protection (crew
or pedestrian), are read again after the last store write, with no wait before
the step writes; a pedestrian's protection and dice save with the injury's plan
in one store write; a plan already saved is not
written again. A damage hazard whose dice saved but never applied, and that is
no longer due (its driver changed), stops for the GM; a hazard skipped because
the driver was unable is recorded skipped (only while it has no dice, plan or
base; with any, it stops for the GM), so a retry after the driver
recovers or is replaced skips it too; the driver is checked again after the
handling refresh, right before the hazard's write. Tire corners added after a
hit began never make its record malformed. A cancelled handling refresh stops the
hit instead of settling it on stale HC; a step's base saved without its dice is
malformed. A vehicle hit's armor faces,
fire effect and damaged items are one update of the vehicle; each crew injury,
with the person's worn gear (shield, kit, vest, fire suit, worn armor), is one
update of that person; the airfoils, the damage hazard, a wheel-loss crash and
each tire-loss hazard are one update each. A light hit saves the light's DP
through its vehicle's update. A tire hit saves the wheelguard's interception (a recorded shroud change exactly when its saved inputs and die give one),
the tire, HC and handling in one update; its interception and tire-loss
events drive the steps after it (a replay refreshes handling equipment too).
A sidecar hit saves the sidecar's armor, fire and items in one update (its
plan names the face and each item struck, with their values before and after),
with the passenger's share, protection and interception dice recorded before it
(a retry of a sidecar step that never saved still checks that protection, and a
saved one without that protection is malformed); a hit that had begun on a
sidecar since removed stops for the GM instead of dropping what is left; the
passenger's injury and the damage hazard are steps of their own. A trike hit
on its exposed-wheel side keeps its location roll and the route it chose (the
wheel at its corner, or the body), so a retry goes the same way; a recorded
wheel that is gone stops for the GM. A passenger whose protection changed
after a cancelled sidecar write stops the hit with none of the sidecar hit
applied, and the GM applies every effect of it by hand. A cycle hit is not
yet split into steps: a queued one marks its start, and a retry after that
stops for the GM. A retry checks the route the hit began on (cycle, trike
roll, body) first, so a design changed meanwhile (body, reversal) stops for
the GM; a trike's route is worked out from its design and whether its exposed
wheel is present, as read before the location roll, and both are read again
after the roll and route save, before any damage (a wheel added or removed
meanwhile stops for the GM); the route's inputs (for any trike hit routed by facing, its design and reversal) stay inputs of every later step of the hit, read again right before each writes. A cycle's design is read again after its start
marker saves, before any damage. A sidecar's attachment is compared with the one its damage
recorded after the dependents and handling refresh, right before its hazard. A queued sidecar injury applies only to the passenger still in the
sidecar; one who left or moved seats after it applied (by its marker) goes on
to the hazard, and a passenger's protection change stops with the injury and
hazard for the GM. Right before the sidecar write, the sidecar's presence, attachment and passenger, and the struck passenger's protection, are read again; any change stops the hit with nothing of the sidecar hit applied. The sidecar outcome records whether the sidecar was attached, so a retry after a detach stops before the hazard rather than dropping it. A direct (unqueued) sidecar hit whose passenger is gone after the sidecar writes reports that injury unapplied and stops before the hazard. A recorded trike route must be exactly the one its roll and recorded wheel presence give (wheel, corner and body alike), and a route missing or
contradicted by later steps' records is malformed (never rolled again). The
sidecar seat, and that the sidecar is still there, are checked again right before the passenger's injury writes and before the hazard. Destroyed dependents and handling
equipment are worked out again from what is saved. On retry a step whose
marker is present is skipped; one whose marker is absent is applied. Markers
under any other key are ignored, and the markers of settled hits drop off
when a later step writes. A crew member who no
longer exists, or whose protection (worn kit, vest, armor and fire suit,
health, body armor) changed since the hit struck, stops the hit for the GM, so an injury is never worked out against other
protection or with dice the hit did not roll; the same change, or a missing crew member, found before the damage step (after a cancelled damage write) stops the hit with nothing applied, since the penetration was worked out with that protection; the damage step checks the crew again right before its write, after its plan saves. Every such stop gives the GM one recovery instruction: apply by hand every effect of the hit not yet applied (remaining crew injuries, airfoil damage, the damage hazard, tire or light effects), then discard it. A sidecar stop lists the sidecar hit's own effects instead. Right before the damage write, the hit's inputs are read again from the vehicle and compared with the recorded ones (all but the turn). If an item was moved, remounted, added or removed, a rocket pod's status changed, or the cage, doors or crew differ, the hit stops with nothing applied. A pedestrian target and a
sidecar passenger get the same safeguard: their protection (with an active
tripod gunshield, by item and DP) and interception dice are recorded before the injury, a
retry uses those dice, and a protection change stops the hit (checked again
after the record saves, just before the injury applies the recorded protection). Likewise an armor step not yet
applied first compares the struck and opposite faces, and each item it
damages (DP and rockets), with the values the hit found; if any changed or
the item is gone, it stops with nothing applied rather than writing its
absolute values over the change, so a weapon destroyed meanwhile is never
restored. A stored record missing a token it was made with is malformed,
since a new token would hide the saved marker; so is one whose inputs lack
the item facts (rocket pod or not, rockets) of any item they name, so a pod
never loses DP without its rockets; a record made by the earlier
damage-only version lacks the later steps' tokens, so its hit stops for the
GM to discard.

Foundry facts this relies on (v14): a document and its embedded items in one
update are one database batch (common/data/fields.mjs,
EmbeddedCollectionField), so a marker saves exactly with its values. A
cancelled update resolves to undefined (common/abstract/document.mjs); every
step writes a new marker, so undefined means cancelled and the hit stays
pending with a GM note. Phase ends (with discards and acknowledgments) and store writes each run one
at a time on the active GM's client (common/utils/semaphore.mjs), each checking
the active GM again when its turn comes; an identical stop reason already stored
counts as stored; a queue save that landed but could not be confirmed is read
again, and a hit no longer at the head is reported settled (nothing to discard) and the store is cleared of its record; a GM handoff
or changed encounter writes no note and publishes only that the hit stopped. A saved plan is never replaced. The store is made
only when the phase end has queued hits. Limits: steps on different documents
are not atomic together; a hook that strips values but keeps a marker is taken
as applied; an owner can forge markers only on documents they can edit anyway.

Upgrade: an encounter started before hit records (no `hitRecords` mark) saves
(on GM load or its next command) which hit is at the queue's head, the only one
the earlier version could have left interrupted (taken only once the hit count
is well formed; a saved cutoff that cannot be read stops the head as
malformed). That version kept no record for armor or turret hits, so such a
head may be partly applied: it waits on a stored GM note (with its own warning and Release button) until the GM has undone
any part already applied and acknowledged it, then applies in full. A light or
tire head waits the same way, but only the queue head present at the upgrade
(recorded as `legacyStepHead` on the GM's load, or before the first advance or
discard; hits queued after it are never held this way), in an encounter started before light steps (no `stepHits` mark), whatever its documents show: an earlier version could save the damage with its marker (`componentHit`) stripped by a hook and then fail the hazard, and one that absorbed nothing wrote neither DP nor marker, so no document tells whether it applied. A light or tire record from part one under such a
marker stops as malformed (discard it) before any hold note. An encounter saved by the earlier record version kept its records in
the encounter (`hitProgress`), which every client reads; they are deleted (from
an ended encounter too; kept while the queue head cannot be named), and a
queue head they name waits on the same note; an acknowledgment of that note
given before the upgrade is dropped, so it releases nothing. If a grenade bursts at the phase end
the upgrade finds (whatever is queued, then or later), the earlier version may have applied its
hits before its first queue save, so the phase end waits on a note
(`legacyGrenadeHold`, with the same warning and Release button) until the GM
releases it, even when the hit counter is malformed (the hit cutoff then waits for it to be repaired). The cutoff that takes it runs before any advance or discard. A hold is released only by the
GM's recorded acknowledgment of its own note (acknowledging every note at once
releases none; a note lost without one is saved again). Any error that stops a
queued hit leaves one note for it, replaced on each stop; a participant that
cannot be read leaves one only when it is the hit's own target (any other
fails the advance without a note, since discarding the hit would not fix it),
and a delayed stop reason of a hit no longer at the queue head is not saved. The note, in the
encounter every client reads, says only that the hit stopped; its reason
(which may name crew, damage or concealed equipment) is kept in the GM-only
store (until the hit settles), shown on the GM's record sheet and in the
GM's own error notice; the public command message says only that the hit
stopped, or for an upgrade hold the hold's generic note; an upgrade hold's note names no target either; a hold waits on its
own note. A gone target whose hit has a record or a hold, or was started, stops for the GM; the
sheet leaves out an earlier reason when a stop's own could not be stored. A
held or stopped head is never stuck: the GM may discard it (a Discard button on
the note, GM-only), which drops it unapplied; any part already applied stays.
Every phase-advance report repeats the open notes until the GM acknowledges
them; they carry into the next encounter. Not covered: direct GM damage
commands, which keep no record (a cycle body hit stops for the GM once started,
as above).

Relative target speed (p. 27) treats two vehicles as moving toward each other
when their headings differ by more than 90°, measured the short way round.
Before this change the comparison didn't wrap, so headings of 0° and 10°
counted as approaching while 0° and 350° did not. The fix applies to vehicle
weapons, hand weapons, tripods, area sweeps and searchlights.

Not implemented:

- The table convention that a blinded player turns away from the board.
- Tracking's removal of the darkness penalty, and the −10 for blinded
  characters, for thrown or launched grenades. PRs #108 and #110 own those
  paths.

The anti-lock brake controller uses rendered Classic p. 59 ($1,000, no weight
or space). A working installed controller prevents tire wear from rapid braking.
When braking creates a hazard, it reduces the combined adverse weather, gravel
and oil modifier by one, never the base dry-road braking difficulty. This applies
one reduction to the combined conditions rather than one per overlapping source.
It does not reduce ordinary maneuver or enemy-fire hazards, or skid wear. Cargo
and disabled controllers do not operate. All currently supported vehicle families
are permitted; the stated oversized-vehicle exclusion must also be enforced when
that separate family is introduced.

Adaptive suspension implements active suspension on rendered Classic p. 59:
$4,000, 100 lb, no space and one additional handling-class point on-road only.
Saved equipment contributions let terrain changes and controller disablement
remove that point once without overwriting unrelated handling adjustments.
Working controllers reduce each lost whole-wheel penalty from three to two and
replace the automatic handling/crash loss with the ordinary D6 hazard check.
Tire-only losses retain their existing consequences. Off-road travel suppresses
the HC bonus, not the separately stated wheel-loss benefit. Missing-wheel
immobilization and thirty-mph coasting still apply. Multiple controllers do not
stack, and cargo or disabled controllers provide neither benefit.

The per-turn fire procedure reduces components that have damage-point ratings.
An installed/disabled marker on unrated hardware is not a one-DP specification:
ordinary fire does not erase that equipment after one turn. Explicit dependencies
(plant loss, front armor loss) still operate, and an explosion disables all Items.
This also corrects the earlier status markers on suppressants and turret mounts.

Front/rear aerodynamic stabilizers implement the airdam/spoiler on rendered
Classic p. 59. Each costs twenty-five base armor points and weighs ten, modified
by its independently selected material; metal adds the ordinary 2.5 cost and five
weight factors. They occupy no space. Either working aid supplies one HC point
strictly above 60 mph, with no second HC point for the pair. Both together reduce
maneuver difficulty by one at 60 mph or more. Speed changes, crash deceleration,
collisions and lost equipment refresh the saved contribution rather than stacking.

Front aids follow front armor; rear aids follow rear armor. Normally depletion
of that end's armor disables its aid. A nonmetal aid on an end with installed
metal armor instead fails after thirty accumulated damage points to that end;
its saved counter includes incoming damage before armor absorption, including
ram/roll impacts and per-turn fire. This is the explicit cumulative-damage
interpretation used here. Opposite-end armor penetrated by a through-shot also
updates that end's aid using the damage reaching it. Cargo aids do not operate
or follow these installed dependencies. Armor repair does not restore lost aids.
Classic p. 54 permits only a rear spoiler on an ordinary trike; its front aid
is rejected. Reversed trikes may use either end or both.

Sacha ruled on 2026-12-25 (#11):
- **Cycles.** A cycle cannot use either aid. The equipment list, the first build,
  campaign purchases and installation from parts inventory all refuse them. A
  cycle that was already built with one keeps it, with its effects, and needs no
  migration. Once it is taken off, it cannot be refitted to a cycle. An item the
  GM adds directly to a built cycle through Foundry counts as already fitted.
- **Both ends.** A vehicle with both aids gets both benefits: the HC point above
  60 mph and the easier maneuvers at 60 mph or more.

Fixed wheel armor shrouds implement wheelguards on rendered Classic pp. 53–54
and 59. Car-style guards cost $10 and weigh 4 lb per plastic point, capped at
40 lb; cycle-style guards weigh 2 lb per point with a 20 lb cap. The single
wheel of a trike uses the cycle profile, the paired axle the car profile.
Car guards intercept on 1–4, cycle guards on 1–5, rolled separately per hit.
Raised front guards impose one HC penalty on cars/reversed trikes, without
stacking for two front guards; ordinary trikes and cycles have no guard penalty.
Destroyed guards stop intercepting and their HC penalty is removed.

Each guard has its own plastic/metal armor and installed maxima. Its plastic
material matches the vehicle; metal requires installed vehicle metal armor.
Standard material multipliers and metal's 2.5 cost/five weight factors apply.
First configuration sets a purchased guard's armor; subsequent changes cap its
current points rather than restoring them. Rebuilding never repairs a guard.
Interception applies to aimed tire hits, including direct projected spikes,
and bypasses ordinary wear, mines and spikes crossed on the road. Intercepted
damage uses ordinary metal/reflective penetration; excess reaches the tire.
That overflow is an explicit Classic armor interpretation, also consistent with
the 1990 Compendium scan's separate armored-hub description (printed p. 85,
PDF p. 86, checked on the rendered page), not an imported hub profile.
Enemy tire attacks now produce their normal damage hazard as well as any distinct
tire-loss consequence. Burning erodes guard plastic armor rather than its status
marker. Guard layers have separate campaign-service repair targets.

Paired shroud actuators implement retractable wheelguards on Classic p. 58:
$250, 50 lb and one space per pair, in addition to both guards' armor. A pair
contains opposite wheels on one axle, with the trike axle restrictions from
p. 54. The initial raised/retracted position is configured between encounters.
Raising or retracting consumes one eligible crew member's firing action and
completes five phases later, preserving its old protection and HC until then.
This uses a full elapsed turn from the declaration phase as the explicit timing
interpretation of one second. The saved deadline survives reconnect/restart;
a newly initialized encounter clears an unfinished old encounter's operation
while retaining the last completed position. Unavailable pairs cancel without
moving a surviving guard. Removing actuators between encounters restores their
former guards to fixed raised positions. All removals now use the authenticated
ownership-checked command and retain pending-replacement service locks.

Wheelguard armor service uses Classic pp. 41, 48–49 and 52, applying the ordinary
armor procedure to the selected guard layer: up to three restored points per
successful attempt, recorded mechanic time and two-thirds of the shop parts/labor
price. Plastic uses its repair-specific material multiplier. Metal uses 2.5;
the reflective finish additionally doubles repair cost, interpreting p. 48's
reflective repair rule to include that finish. Metal's inherent fireproofing adds
no further fireproof premium. Failed attempts retain both damage and funds but
record time. A successful repair from zero reactivates the guard and its HC
penalty; design recalculation and reassignment never substitute for paid repair.

Road-contact chat now reports the actual trigger and damage dice from the existing
Classic pp. 15, 31–33 and 56 procedures, including no-effect checks, each nearby
tire's applied loss, underbody penetration and consumed fields. Ordinary/crash
movement and timed stationary exposure return these details through the same
command result. Non-random oil/cloud/coating contact no longer consumes an unused
trigger die. Control feedback exposes a required control die and identifies an
already worse pending crash when a lesser result is discarded. These are reporting
changes to the recorded procedures, not new damage or automatic-success rules.

Classic p. 52 prohibits changing chassis or suspension from the original design.
The first successful build records both choices outside transient encounter state.
Their sheet selectors then lock, and rebuild/start commands reject discrepancies
before changing resources or initializing participants. Existing initialized
vehicles with no construction record use their current saved choices at the next
build/start, marked `legacy-current`; no earlier design history is invented.
The unrestricted GM chassis change used in the earlier browser fixture predates
this enforcement and is not evidence of a legal campaign retrofit. Pricing and
installation of paid campaign modifications, including the p. 52 ten-percent
surcharge, remain separate from the current design/setup equipment tools.

Supported campaign weapon purchases now use p. 52's original-design comparison
and ten-percent retrofit surcharge, with p. 41 installation checks. A separate
original-weapon plan records mechanical type, mounting and counts at first build;
older initialized vehicles record their current weapons as a labeled legacy
snapshot. Renaming a weapon changes no mechanical identity. Replacing an original
weapon in a vacant matching slot incurs no premium; an extra weapon, changed
mechanical type or changed mounting does. Cargo spares create no original slots.

The quote charges the full new weapon price and its initial ammunition, plus
ten percent of the weapon price for a modification. Ammunition retains its normal
per-round price, interpreting the retrofit rule as a weapon/part surcharge rather
than a new ammunition premium. This is purchase/installation pricing, not the
self-repair discount. The UI shows the breakdown and uses the selected mechanic
and tools. Standard weapons use Medium installation, rocket/laser types Hard,
directly following the repair categories on p. 41. Unsupported accessory purchases
are rejected rather than assigned an invented installation threshold.

Purchase records debit vehicle service funds and store the part before attempting
installation. A failed attempt consumes time and retains that paid part; ordinary
inventory installation retries it without another purchase. Existing design/setup
tools remain available for preparing designs and GM fixtures and are explicitly
labeled separately. Further accessory, armor and other campaign modification
categories remain on the TODO list.

Deterministic campaign modification quotes, original-profile checks and
installation-stock resolution in `module/rules/purchases.mjs` now extend this
Classic pp. 41, 48 and 52 model to vehicle armor facings, armor-based exterior
fittings (wheelguards, ramplates, spoilers and airdams), power plants, tires and
fixed-cost accessories. Original vehicle profiles record immutable body, chassis
and suspension alongside original armor facings, tire specification and installed
equipment slots (excluding cargo spares and cosmetic renames). Armor additions
charge construction unit rates per facing layer and apply the ten-percent
retrofit surcharge only to points exceeding the original facing count or using a
changed armor material; paid armor installs in three-point Medium batches and
retains remaining paid stock across failed attempts. Integral roll frames and
personal gear remain rejected from vehicle retrofits. Accessories with
no p. 41 repair difficulty install at their salvage difficulty (see below).

Issue #23 accessory installation verification (Classic 2014, p. 41; the
Deluxe-era repair chart in the reference library gives the same categories):
installing a part uses the same roll as repairing it. The chart names an Easy
job for replacing a weapon link, so a purchased or stored trigger link
(`weaponLink`) installs at Easy. Sacha decided on 2026-12-23 that this Easy
job also covers a coordinated (smart) link (p. 58, `smartLink`): a smart link
is treated like an ordinary link here, as it already is for what it may hold
(#219), so its campaign purchase and any later installation from stock roll at
Easy. It is priced like any other accessory: its $500 cost, plus ten percent
unless it fills a vacant original slot.

Sacha's decisions of 2026-12-23 (Classic 2014, p. 41) cover the accessories the
repair chart does not name:

- **An accessory with no repair difficulty installs at its salvage
  difficulty.** That is Easy for anything the salvage list does not name
  ("salvage other items"): extinguishers, turrets, restraint seats, brake and
  suspension controls, guard actuators, searchlights, brush cutters, portable
  shop cases, body and imitation blades and cycle accessories, for example. A
  part the repair list does name keeps its repair difficulty (armor fittings
  Medium, power units and radios Hard, weapons by their class).
- **A computer installs at Medium**, its salvage difficulty: aiming,
  type-limited, neural and utility processors. "Impossible" in the chart is
  read as applying to repairing a damaged computer only, as tires cannot be
  repaired but can be replaced. Computers were gated only for the missing
  roll; the utility processor's non-aiming actions stay gated separately
  until their procedures are implemented (equipment gating), which does not
  affect installing it.
- **Confirmed as built:** an older vehicle's original armor record is taken
  from the armor installed when the record is first needed, with no GM tool.

The lookup is `componentInstallDifficulty` in `module/rules/purchases.mjs`,
used by the GM-queued purchase and the resumable installation alike; tests are
in `tests/salvage-install-difficulty.test.mjs`. Still refused:

- Integral roll frames, which cannot be retrofitted.

Power plant replacement purchases are now wired (see the "Issue #23 replacement
power units" entry below).

Campaign GM purchases of
component presets now share the weapon purchase path. They debit service funds,
store the paid part, make the installation roll and leave the part in inventory
if the roll fails. Every purchasable accessory preset now has an installation difficulty.
Tires and ammunition keep their own replacement and reload services; magazine
hardware has its own paid purchase (see "Issue #23 paid magazine hardware").
Wheelguards take the chosen built wheel position and the vehicle's armor
material, and refuse a position that already has a guard. Vehicles record an
original accessory plan at first build, or a labeled `legacy-current` plan for
older records. A replacement for an original fitting that is still vacant pays
no retrofit premium. Inventory installation of any stored part now uses this
same installation procedure. Stored links install with empty members and must
be configured again.

Issue #23 paid armor (Classic 2014 p. 41 for the Medium armor job and three
points per successful roll, p. 49 for per-body armor prices and the metal
multipliers, and p. 52 for the ten-percent retrofit charge). The GM can now buy
armor points for one facing and layer of the main vehicle body between
encounters. The purchase is checked first: the mechanic must be able to attempt
a Medium job, the vehicle must have the funds, and the design must stay valid
with the new points and any armor still waiting in stock. The charge and the
paid stock are then saved in one vehicle update, and the installation roll
follows. Each successful roll adds up to three points to both the facing's
installed and current armor. Points still in stock after a failed roll can be
installed later from the sheet with no further charge. Plastic additions must
match the vehicle's armor material. Vehicles record an original armor profile
at first build, or a labeled `legacy-current` profile from the armor installed
at the time for older records. Points that refill a vacant original facing pay
no retrofit charge, and points already in stock count as fitted, so two
purchases cannot both claim that waiver. Paid stock that no longer fits a changed
body or armor material blocks further armor quotes and purchases until resolved.
The connected GM resolves both steps, one request at a time (see the trust
boundary in docs/architecture.md). The purchase saves the charge, the stock and
the original profile in one update; a cancelled or rejected save charges
nothing. Installation reads the stock and the vehicle again after its roll and
saves the result in one update; a cancelled save changes nothing and the paid
armor stays in stock. Armor keeps no saved roll, so a retry rolls again.

Issue #23 replacement power units (Classic 2014 p. 49 for the unit's price,
p. 52 for the ten-percent charge on parts that differ from the original
design, p. 41 for the Hard power-unit job). Classic does not say what charge a
newly bought unit holds. **Sacha decided on 2026-12-23 that a newly bought
replacement unit arrives fully charged, and the old unit's charge leaves with
it**, so no recharge service is needed. Built as follows:

- The GM buys a unit of the design's own type (the only one the vehicle
  accepts) between encounters, once the old unit has been salvaged. A
  vehicle that still has a unit installed, or that already has a bought unit
  waiting in its parts inventory, is refused before anything is charged.
- The purchase uses the paid-part path: the charge and the paid unit are saved
  together, and the Hard installation roll follows. A failed roll leaves the
  unit in the parts inventory, to be installed later from the sheet with no
  further charge.
- The bought unit's inventory entry carries an `arrivesCharged` marker. When
  its installation finishes, the vehicle's charge is set to the unit's full
  capacity in the same save that releases the entry. The value is written as
  a total, not an addition, so finishing a stopped installation again sets it
  once. The marker is not copied onto the installed unit.
- Reinstalling a salvaged unit keeps the vehicle's current charge, as before.
- A first build records its accessories before it creates the power unit, so
  a recorded accessory plan with no plant slot counts the design's own unit as
  original and charges no retrofit premium for it. A plan that records a
  different unit (a legacy plan, for example) makes the replacement pay the
  ten percent. After a type change (below), "the design's own unit" means the
  original design's type (`originalPlant`), not the current one.
- The connected GM resolves the purchase as a GM query on the one command
  queue (see the trust boundary in docs/architecture.md). Finishing a stored
  installation goes through the ordinary service command on the same queue.

The rules are `purchasedPlantPart` and `installedPlantCharge` in
`module/rules/purchases.mjs`, and the command is `purchasePlant`. Tests are in
`tests/plant-purchase.test.mjs`.

Issue #23 power units of another type (same pages). **Sacha decided on
2026-12-23 that a campaign may buy a power unit of a different type, an upgrade
or a change, and that it arrives charged to its own full capacity**, as a
same-type replacement does. Built as follows:

- The GM picks the type when buying (the sheet lists the vehicle family's
  types with their prices). The old unit must have been salvaged first, as for
  a replacement. The price is the new type's p. 49 price. The p. 52
  ten-percent charge applies unless the type is the original design's. The
  first build records that type (`originalPlant`). A vehicle built before the
  record existed takes its installed type, and the record is saved before its
  first type change. So a vehicle that upgraded from car3 to car4 still pays
  the charge for another car4 unit, and pays none to go back to car3.
  Installation is the Hard power-unit job, on the same paid stock and
  resumable installation as a replacement.
- The design must still pass with the new type: space, weight, load and the
  body's family (a cycle or trike unit only on a cycle or trike). A type that
  fails is refused before anything is charged, and the same check runs again
  when stored stock is installed later.
- The bought unit's entry names its type (`system.plant`). When its
  installation finishes, the design's type, the recorded installed type, and
  the new full charge and capacity are saved in the same update that releases
  the entry. The unit's DP comes from its type. Top speed and acceleration are
  then recalculated from the new type. The installed item does not keep the
  type field; the design holds it.
- **The type is no longer a free design edit after the first build.** This
  works like the chassis and suspension lock, the only other construction
  choice the system locks; weapons, accessories and armor have no such lock.
  The first build records the type (`installedPlant`), and the sheet's power
  unit select is then disabled. Building, starting an encounter, and any
  campaign purchase are refused while the design's type differs from the
  recorded one. A vehicle built before the record existed adopts its design's
  type at its next build or encounter start.
- Limit: a salvaged unit carries no type, so reinstalling an old unit after
  a type change is checked only against the current type's DP.

The lock is `installedPlantType` in `module/rules/construction.mjs`. Tests are
in `tests/plant-type-change.test.mjs`.

Issue #23 paid magazine hardware (Classic 2014 p. 57 for the extra feed's $50,
15 lb, one space and one weapon DP and the $250 selector; p. 41 for the
installation rolls; p. 52 for the ten-percent charge). Between encounters the
GM can buy an extra feed or a selector for one installed weapon from the
weapon's row on the vehicle sheet. It goes through the paid-part path: the
charge and a paid stock entry bound to that weapon are saved together, then
the installation roll follows, and a failed roll leaves the entry in the parts
inventory to be installed later with no further charge.

- A feed installs as a Trivial job, because the p. 41 salvage list names
  magazines. A selector installs at Easy, its salvage difficulty under
  Sacha's 2026-12-23 rule for parts the lists do not name.
- A bought feed arrives empty; its rounds are bought by reloading. It adds one
  DP to the weapon, as a feed fitted at construction does.
- Installing fits the hardware to the weapon instead of creating an item. A
  feed takes the installation's saved id, so finishing a stopped installation
  again finds it fitted and adds no second feed; the selector is a flag set
  once. A weapon that is gone, destroyed, jury-rigged, grouped or already has
  a selector refuses the installation before the roll; a beam or single-use
  weapon cannot take hardware at all. Hardware bound to a weapon cannot be
  transferred to another vehicle.
- The vehicle records its original hardware per weapon slot (mount and weapon
  type) at first build, or the hardware fitted when the record is first needed
  on an older vehicle (`legacy-current`). Hardware that refills a vacant
  original slot (for example on a replacement weapon in an original weapon's
  slot) pays no retrofit charge; hardware already bought and waiting counts as
  fitted, so two purchases cannot both claim one waiver. Only one selector per
  weapon can wait in the inventory.
- The design check counts the new feed, and any feeds already bought for the
  weapon, before anything is charged.
- The free "Add empty magazine" and "Install selector" buttons remain design
  tools, like the other design and setup tools.

Tests are in `tests/paid-magazines.test.mjs`.

Issue #23 paid sidecar armor (Classic 2014 p. 52 for the sidecar frames'
per-point armor cost and weight, armor in all six locations and one material
per sidecar that may differ from the cycle's; p. 49 for the material and metal
multipliers; p. 41 for the Medium armor job and three points per roll; p. 52
for the ten-percent retrofit charge). The GM buys sidecar armor through the
same paid-armor purchase, choosing the sidecar instead of the body. A point
costs and weighs the frame's armor rate times the sidecar's material factors
(metal 2.5 and 5); plastic additions must match the sidecar's armor material.
The vehicle records the sidecar's original armor at first build, or, on a
vehicle built before this or a sidecar first fitted later, the sidecar armor
installed when the record is first needed (labeled `legacy-current`), as the
body's armor record does. Points refilling a vacant original sidecar facing pay
no retrofit charge; a sidecar of another frame than the recorded one is not
the original, so all its points pay it. Stock entries for the sidecar carry its
frame; stock that no longer matches the vehicle's sidecar blocks armor
purchases and installation until resolved, like body stock. Sidecar armor is
bought and installed only while the sidecar is attached (an application
choice: a detached sidecar is no longer part of the vehicle). Tests are in
`tests/sidecar-armor-purchases.test.mjs`.

Issue #23 sidecar-mounted parts (Classic 2014 p. 53 for what a sidecar may
carry and where its weapons face; p. 52 for the ten-percent charge; p. 41 for
the installation rolls, which are the same as for the part on the body). The
GM's weapon and accessory purchases take a "Mount on the sidecar" choice on a
vehicle with a sidecar. The part is marked as sidecar-mounted, and the design
check applied before any charge enforces the sidecar's rules as construction
does: a weapon faces front, rear or the sidecar's outer side (no turret), the
sidecar's space and load limits hold, and parts that construction keeps off a
sidecar (bumper spikes, body blades, brush blades) are refused. Wheelguards are
bought only for the vehicle's built wheel positions, since no source rule fits
one to the sidecar's wheel. A sidecar part is bought and installed only while
the sidecar is attached; paid stock for a detached or missing sidecar waits in
the inventory.

Original weapon and accessory plans now record sidecar parts under their own
keys (the plan carries `sidecarKeys`), so a sidecar part fills only an
original sidecar slot and a body part only a body slot. Plans recorded before
this kept one key for a part wherever it was mounted; they keep matching that
way, so their original slots stay shared between the body and the sidecar as
they always were. Tests are in `tests/sidecar-mount-purchases.test.mjs`.

Issue #23 sidecar frame purchase and fitting (Sacha's decision of 2026-12-23).
The GM can buy a sidecar frame for a cycle with none between encounters. The
price is the frame's p. 52 table price plus the ten-percent retrofit charge
(p. 52). The charge is waived when the frame refills the cycle's original
sidecar fitting, meaning the frame recorded with its original sidecar armor
when the cycle was first built. The design is checked before any money moves:
only medium and heavy cycles can pull a sidecar, and the design must still
pass with it attached. Fitting is an Easy job. Sacha's rule is that an
unlisted part installs at its salvage difficulty, and fitting or removing a
sidecar is Easy. It goes through the ordinary paid purchase and resumable
installation (`sidecarFrameQuote`, `purchaseSidecar`). A frame left in the
parts inventory after a failed roll is fitted later the same way, and only
one frame waits there at a time. The fitting saves, in the one update that
releases the inventory entry:
- the design's sidecar frame, side, suspension and armor material;
- the sidecar's live record (attached, frame, side, spaces, no passenger);
- unarmored sidecar facings.

Implementation readings. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- **Price.** The frame's price is its p. 52 cost times its suspension factor,
  plus one tire of the cycle's type, as construction prices a sidecar. Armor
  and mounted parts are bought separately with the existing sidecar armor and
  sidecar part purchases.
- **Original fitting.** Only the frame is compared with the original fitting.
  Suspension, side and armor material are not. A cycle built without a sidecar
  has no original fitting. Fitting a bought frame records exactly that
  (original sidecar armor with no frame), so a later build or encounter start
  does not take the bought frame for an original one.
- **Load.** An empty frame cannot exceed its own load, and the cycle's chassis
  load does not count the sidecar, so in practice the design check comes down
  to the body rule and any errors the vehicle already has.
- **Sale.** A stored frame has no DP rating, so it sells for half the
  base price it was bought at (Classic p. 52; see the #236 sale section below).

**Sidecar lock.** Sacha (2026-12-23) made the sidecar frame and its
suspension paid changes, locked the way #23 locks the power unit type. The
first build records them in `originalConstruction`, alongside the chassis
and suspension (`sidecarRecorded`, `sidecar`, `sidecarSuspension`). After
that, build, encounter start and campaign purchases refuse any design whose
sidecar frame or suspension differs from the record (`SIDECAR_LOCKED`),
including adding or removing a sidecar by a design edit. The paid frame
fitting updates the record in the same write that releases its inventory
entry. Removal and refitting (below) do the same, and so does the paid
suspension upgrade. A vehicle recorded before this takes its current sidecar as
the built one at its next build or encounter start. Tests are in
`tests/sidecar-frame-purchases.test.mjs`.

**Sidecar removal and refitting.** Sacha (2026-12-23): taking a sidecar off a
cycle is an Easy job. The sidecar goes into the cycle's parts inventory as one
entry, and installing that entry refits it with an Easy roll, to the same
cycle or to another eligible cycle after the usual transfer. Sacha's inventory
rule is that a player can install a stored part on one of their cars, so a
stored sidecar refits free, like every other stored part, with no retrofit
charge. The removal is GM campaign service ("Remove sidecar" on the record
sheet), between encounters, with the mechanic and tools chosen there
(`module/rules/sidecar-removal.mjs`, `module/services/sidecar-removal.mjs`).

The stored entry keeps:
- the frame, suspension and side;
- the armor material and metal finish;
- each facing's armor with its damage (current and full points, plastic and
  metal);
- the parts mounted on the sidecar (#234), each with its own damage.

The roll's result, the stored entry, the cleared sidecar and the lock record
are one ledger write. Deleting the parts from the cycle is a second write. The
entry keeps a `removing` marker until the parts are gone. Running the removal
again finishes it without another roll. A marked entry cannot be installed,
transferred or sold. Refitting creates the parts first, under ids derived from
the installation's saved id, so a stopped refit makes none twice. It then sets
the design, the live sidecar, the stored armor and the lock record in the
update that releases the entry. Removal clears the sidecar's recorded armor
material and metal finish (the armor type lock, #241 and #246). Any sidecar
fitting records the fitted ones, so a refitted sidecar of another material
passes the next build or encounter start.

Removal is refused while:
- someone rides in the sidecar;
- the sidecar is detached or jettisoned;
- an encounter is running;
- a replacement or saved installation is pending on a sidecar part;
- paid sidecar armor stock is waiting.
- magazine hardware bought for a sidecar weapon is waiting.

A new sidecar cannot be fitted while a removal is unfinished.

Implementation readings. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- **Jettison joining.** An installed jettison joining goes with the sidecar,
  since construction allows it only with an attached sidecar. A saved
  installation of one also blocks the removal.
- **Links.** A link that stays on the cycle drops the sidecar's weapons, and
  stops aiming at one of them. Sacha confirmed on 2026-12-25 (#11) that removing
  the sidecar in the workshop keeps the link, while a jettison breaks it (p. 53).
  A link mounted on the sidecar is stored empty. The GM sets links up again
  after a refit, because the parts' ids change.
- **List price.** The entry is listed at the frame's price with its suspension
  and wheel, as the frame purchase prices it.
- **Sale.** An empty stored frame sells as a bought one does.

**Selling a stored sidecar.** The price was agreed with the orchestrator for #23
and now follows Classic p. 52 (Q166, 2026-12-25): each piece is worth its list
price less the shop price of its repair, and sells for half of that. A
stored sidecar that carries armor or parts sells as the sum of its pieces. The
code is `storedSidecarSaleQuote` in `module/rules/inventory-sale.mjs`, and
each line is half of a salvage value:
- **Frame.** The frame with its suspension and wheel, which has no DP rating.
- **Armor.** Each facing's plastic and metal armor, priced at full points.
  The per-point price is the one the sidecar armor purchase uses: the frame's
  armor cost times the plastic type's factor or the metal finish's factor
  (#246), with no retrofit charge. The repair is $50 for each missing point
  times the plastic type's repair multiplier or the metal repair multiplier for
  its finish (pp. 48, 52).
- **Parts.** Each mounted part, valued by its own DP, as it would sell alone.
  A weapon's price is its hardware price, without loaded ammunition.
  An armored accessory is priced with the sidecar's plastic type and metal
  finish (p. 49).

Each line is rounded to the cent before the lines are added. The sale
message and the log record list every line. If any mounted part can't be
priced, the whole sale is refused and names that part. The sale is still one
ledger write, as for any other entry.

Tests are in `tests/sidecar-removal.test.mjs`.

Issue #23 cycle and sidecar suspension upgrades. **House rule:** Sacha
approved this on 2026-12-23 as a deliberate departure from Classic p. 52,
which fixes a vehicle's suspension once it is built. It applies only to
cycles and sidecars; car and trike suspensions stay as built.
- **What can change.** A campaign may change a cycle's suspension, or its
  sidecar's, between encounters through a GM purchase (`purchaseSuspension`,
  through the GM query).
- **Price.** The new suspension's p. 53 percentage of the frame cost
  (Improved 100%, Heavy 200%, Off-road 300%), plus the ten-percent retrofit
  charge (p. 52) (`suspensionUpgradeQuote`). A cycle's frame cost is its
  body's base price, the figure construction multiplies by the same
  percentages. A sidecar's frame cost is its frame's price.
- **Fitting.** An Easy job under the unlisted-part rule, through the ordinary
  paid purchase and resumable installation. The kit is not an item. One
  update fits it, releases its inventory entry, and sets both the design's
  suspension and the built-construction record (`originalConstruction`'s
  `suspension` or `sidecarSuspension`). The lock therefore keeps refusing a
  free change, and the paid one becomes the built suspension.
- **Handling.** The combined cycle and sidecar handling class stays the sum of
  the two (p. 53). It is recalculated after the fitting.
- **Refused before any money moves:** a car or trike, a suspension the cycle
  or sidecar already has, a missing or detached sidecar, a design that fails
  with the new suspension, or a kit already waiting in the inventory.

Implementation choices. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- **Downgrades** are allowed and refund nothing. Like any fitting, a
  downgrade costs the lesser suspension's own percentage plus the retrofit
  charge, so a change to light suspension costs $0.
- **Retrofit charge.** It always applies, including when the vehicle returns
  to its first-build suspension.
- **Sale.** A stored kit has no DP rating, so it sells for half its
  base price (Classic p. 52).
- **Frame cost.** A kit records the frame cost it was priced for. It fits
  only a cycle or sidecar of that frame cost, so a kit transferred to another
  vehicle cannot fit a dearer frame than it was paid for. Tests are in `tests/suspension-upgrade.test.mjs`.

Issue #236 selling from the parts inventory (Sacha's decision of 2026-12-23).
Anything bought, and anything taken off a vehicle, waits in that vehicle's parts
inventory. From there the owner or the GM can install it or sell it.

**Sale price: Classic p. 52 (Q166, Sacha, 2026-12-25).** This overrides the
first #236 ruling. That ruling (a quarter of the list price, scaled by current
DP over full DP) was made on 2026-12-23 in the belief that the rules gave no
resale figure. Page 52 does give one, in our words: a part's salvage value is
its original price less what repairing it would cost, and a part sells for half
of that salvage value. The rules-check entry `campaign.salvage-prices` (#34)
found the figure. So a sale now pays half of (list price minus repair cost)
(`inventorySaleQuote` and `salvageRepairCost`,
`module/rules/inventory-sale.mjs`). An undamaged part sells for half its list
price where it sold for a quarter. Sacha's other #236 points stand: the price is
the part's list price without the ten-percent retrofit charge, and the money is
credited to that vehicle's service funds through the funds ledger as an
idempotent transaction. Implementation readings.
*Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- **List price.** This is the price the campaign purchase quote gives for the
  part on the vehicle that holds it, without the retrofit charge. A weapon's
  list price is its hardware price; ammunition loaded in it is not included.
  An ammunition entry's list price is its own price. A part whose price cannot
  be worked out for that vehicle is not offered for sale, and the reason is
  shown.
- **Repair cost.** This is the full shop price of mending everything the part
  has lost, as p. 52 prices repairs: for a part rated in DP, a tenth of its list
  price for one hit lost, three tenths for two, half for three, and so on; for
  stored armor, $50 for each missing point times the armor's repair multiplier
  (p. 48) or the metal repair multiplier for its finish. It is the shop's whole
  price, not the owner's two thirds, because salvage values a part as it stands,
  and the page sets the value against the repair's own cost.
- **Unrepairable kinds.** Parts p. 41 does not let a mechanic repair (tires,
  computers), and fuel tanks where Dueltrack's repair is not allowed, are still
  valued by the general p. 52 scale, since the page gives that scale for any
  component.
- **Special repair prices.** Where the shop's repair has its own price, the
  salvage value uses it, as the shop repair (#575) does. A fuel tank, where the
  world allows Dueltrack's repair, costs a tenth of the empty tank's price for
  each missing point. A plant's points that a surge capacitor damaged cost half
  (Compendium 1990 p. 51).
- **No DP rating.** Nothing to repair, so half the list price.
- **Damage.** A destroyed part (0 DP) has no repair on p. 41 (it must be
  replaced), so it is worth nothing and sells for nothing. Armor worn to 0 can
  still be patched, so it is valued by its patching price. A repair dearer than
  the part leaves it worth nothing; a value never goes below nothing. Amounts
  are rounded to the cent.
- **Not built.** Buying a damaged part at its salvage value, and a burned wreck
  being worthless (p. 52), are not built.

How it is written:
- **Payment.** The money goes to that vehicle's service funds. The ledger
  credit, the removal of the entry and the sale's service-log record (list
  price, repair cost, salvage value, condition, amount and the part as sold) are one actor update. A sale
  is therefore its own idempotency marker: once it is saved, the entry is gone
  and a repeat is refused.
- **Who and when.** The vehicle's owner or the GM sells (owners since
  2026-12-24; see "Players run refit on their own cars"), between encounters,
  on the vehicle's record sheet (the parts inventory's Sell button shows the price). The sale
  goes to the active GM as a query and runs on the same one-at-a-time queue
  as purchases. Entries that are being installed or transferred are refused.

Tests are in `tests/inventory-sale.test.mjs`. Moving a part to another of the
player's vehicles stays the existing transfer, followed by a normal
installation.

Issue #575 shop repairs, bay hire and whole-armor replacement (Classic p. 52;
the repair prices themselves are p. 52's, with p. 48's armor repair
multipliers). In our words, the page says a repair's price covers parts and
labor. Owners who do the work themselves take a third off. Many shops rent
their bays to owners for $50 an hour. A vehicle's entire armor can instead be
replaced for its cost under the building rules plus 10%. Before this, every
repair was the owner's mechanic's roll at the do-it-yourself price. The Campaign
service form now has a place of work (`serviceVenue`, `module/rules/maintenance.mjs`):
- **Own mechanic and tools.** As before: one roll restores 1 DP, or 3 armor
  points, at two thirds of the shop price.
- **A shop repairs it** (`venue: "shop"`). The shop charges the whole p. 52
  price for every missing point and restores the part or armor layer to full
  in one job. There is no roll, no mechanic and none of the owner's time
  (`repairPartsCost` with `shop`, `shopRepairCost`).
- **Own mechanic in a hired bay** (`venue: "bay"`). The owner's mechanic rolls
  as usual with the shop's garage tools. The bay costs $50 an hour of the job's
  recorded time (`bayFee`) whether the roll succeeds or not. Parts are paid only
  on a success, at the do-it-yourself price.
- **Replace the whole armor** (`armorReplacementPlan`,
  `module/rules/armor-replacement.mjs`; the "Replace the whole armor at a shop"
  button under Paid armor). It costs the building price of every installed
  plastic and metal point on the body and an attached sidecar, as the paid
  armor purchase prices them before any retrofit charge, plus 10%, rounded to
  the dollar (p. 52's rounding). Every facing goes back to its full points. The
  payment, the armor, the stored old armor and the service record are one actor
  update.

Implementation readings. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- **What a shop does.** It repairs damage only. Jury-rigging, salvage,
  installation and the other jobs stay with the owner's mechanic, since the
  page prices only repairs. A shop can't mend a destroyed component, which p. 41
  says must be replaced; armor worn to nothing can still be patched.
- **Shop time.** The page gives no time for a shop's work. A shop repair is
  recorded with no minutes, because the service minutes count the owner's
  mechanic's time.
- **Fuel tanks and capacitor damage.** A shop charges Dueltrack's tenth of the
  empty tank's price for every missing point of a tank, where the world allows
  that repair. Points a surge capacitor damaged still cost half (Compendium 1990
  p. 51). They are the first points mended, as they are for the owner's mechanic.
- **What a bay covers.** Repairs, jury-rigging, salvage, reloads and launcher
  replacement: the jobs of the general service form. The other jobs (installing,
  armor removal, sidecar removal and so on) keep their own tool choice. The
  bay's tools are the garage (+2) whatever tools are chosen. The fee is the
  job's time at $50 an hour, prorated to the minute, so a Mechanic +3's
  30-minute job costs $25. Funds must cover the fee and the parts before the
  roll.
- **Whole armor.** "Entire armor" means every facing's plastic and metal on the
  body, and on the sidecar while it is attached. Armor on accessories
  (wheelguards, hubs, component armor) has its own records and is not
  included. The old armor comes off into the parts inventory with its damage,
  as #236 stores every removed part: one stored armor entry for each facing and
  layer that has intact points left. Armor with no intact points is gone.
  The replacement is refused while paid armor waits in stock, since those
  points would land on armor being replaced. It is also refused when no armor
  is damaged, since nothing would be gained. There is no roll, because the shop
  does the work.

Tests are in `tests/shop-repair.test.mjs`.

Issue #592, slice A: repairing the armor on fitted parts. Component armor
(Compendium 1990 p. 85), an armored hub's armor (p. 85), a weapon pod's armor
(p. 83) and a car-top carrier's armor on each side (p. 88) had no repair job,
so the GM set the points by hand. Those pages give no repair of their own, so
the armor is patched the way any vehicle armor is (Classic pp. 41, 48, 52, in
our words). It is a Medium job restoring up to 3 points a roll, at $50 a point
times the armor's repair multiplier, with a third off for the owner's mechanic.
A shop (#575) mends it all at its full price, and a hired bay works as for any
repair. The targets are in the Campaign service form's Target list
(`partArmorRepair`, `repairablePartArmorTargets`,
`module/rules/part-armor-repair.mjs`).

Implementation readings. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- **Repair multiplier.** An armored hub carries the vehicle's armor type
  (p. 85), so it takes that type's multiplier (p. 48). Component armor, pod
  armor and carrier armor are priced on their pages as plain armor of their
  own, so their multiplier is 1.
- **Linked sets.** Linked weapons share the space for component armor. Each
  weapon takes damage separately, so a repair restores only the selected
  weapon's armor. The sheet shows its current and fitted points.
- **Not repaired.** A decoy hub carries no armor, and a pod torn off the vehicle
  is not on it; refit them instead. A repaired hub with armor counts as working
  again.

Repair tests are in `tests/part-armor-repair.test.mjs`.

### Paid fittings on installed parts (#592, Q174)

Classic 2014 pp. 41 and 52 provide the installation roll and ordinary retrofit
charge for changes after the original build. Compendium 1990 pp. 85–88 set
the construction prices and restrictions for component armor, insulation and
automatic targeting. Q174 adopts the ordinary retrofit procedure for those
fittings. The GM can still correct the record without ordering work.

Implementation readings under the December 25, 2026 standing decision

- Charge the increase in construction price for the affected fittings. Take
  nothing off the bill for old wear and give no refund for removal. A working
  link needs only one targeting sensor. Disconnect weapons before changing
  a link if the new arrangement would add a sensor. The attached parts of a plant count
  toward its armor as in construction. Its own price and weight count once.
  Existing vehicles with protected plants now include the protection in their
  weight, space and price. A removal can ease an existing overload so long as
  it introduces no new design error.
- Add 10% to a new fitting. Restoring armor within its original points on
  the same item, its original insulation or the original number of sensors
  avoids that charge. A replacement item has a new identity. For vehicles
  without this history, record the existing fittings on the first rebuild or
  successful refit. Later rebuilds retain that record.
- One fitting or linked set takes one installation roll, including removal.
  Component armor uses the Medium armor job. Insulation and sensors use the
  ordinary Easy accessory job. A failed attempt records time alone. On a
  success the GM saves the fitting, log and debit together. Changing a sensor
  range alone costs nothing.
- For hubs, pods and carriers (Compendium 1990 pp. 83, 85–86 and 88), compare
  each position with the original build. Returning to the same specification
  at that position avoids the surcharge. Record missing history on the first
  rebuild or successful order. Changes in wear do not change the specification.
- The first hub order on a cycle wheel buys both sides. Each side can then
  change independently. Removal takes off both. Use the Medium armor job.
  Changing between real and decoy hubs or replacing a spent decoy buys a
  whole fitting. Repair worn armor separately in Campaign service.
- Side pods share one Easy installation roll. A top pod or carrier takes its
  own Easy roll. Charge increases separately for the shell, ejector and armor.
  A missing pod costs its full price including options. Moving an installed
  weapon uses its installation difficulty and buys no parts. Removing pods
  or a carrier returns weapons or cargo inside if the design can hold them.
- Price carrier armor per face. Added points cost the new size's rate. For
  retained points charge only a rise in that rate. Adding armor leaves earlier
  damage in place. No downgrade or removal earns credit toward another part.
  GM corrections remain separate from orders.

See `module/rules/gear-refit.mjs`, `module/rules/external-refit.mjs`,
`tests/gear-refit.test.mjs` and `tests/external-refit.test.mjs`.

Successful stored-part installation and campaign component removal now refresh
saved acceleration, powered speed limit and derived handling from current equipment
weight (Classic pp. 49–52). This refresh changes no ammunition, power, armor,
tire condition or component durability, and never creates a missing power plant.
It corrects a live-observed purchase workflow whose design display updated while
its saved speed limit retained the preceding equipment load.
Encounter initialization also refreshes those limits on initialized saved vehicles,
so upgrading an earlier record does not carry a stale equipment load into play.

Rendered Classic p. 49 separates lost-plant restrictions from braking: an
unpowered vehicle cannot accelerate or fire beams, but its other systems continue
and it coasts five mph slower per turn unless braking more. Acceleration now
requires a live installed plant and remaining fuel; braking remains available
subject to its ordinary driver, wheel and timing restrictions. Manual, linked
and immediate unaimed beams reject before spending supplies or crew actions.
Scheduled automatic beams skip without power expenditure or blocking phase
advancement, while ordinary automatic weapons still operate. Cargo plants cannot
supply the installed plant requirement. Existing electric fuel/deceleration and
damage procedures otherwise retain their separate state.

Rendered Classic p. 29 puts turret weapons between top armor and the internal
compartments for top/underbody penetration. Top hits pass through turret weapons
before selecting an internal location; underbody hits select that location first,
then pass through turret weapons before top armor. This corrects their earlier
omission from vertical hits. Ordinary side shots still bypass turret weapons,
while called side shots at a turret use top armor and discard remaining damage
above the body. GM top-facing damage represents attacks from above rather than
that distinct side-shot target declaration.

Rendered Classic p. 58 supplies the three concealed turret profiles and their
body limits. The baseline supports one installed turret per vehicle; cargo spares
provide no firing capacity. Conceal/raise consumes the selected driver's or
gunner's firing action. Completion occurs after five elapsed phases, retaining the
previous exposure and firing availability until then. That endpoint convention is
an explicit interpretation of the one-turn operation, matching retractable guards.
The deadline is saved on the Item; missing/disabled mechanisms cancel completion,
and a new encounter discards unfinished operations without changing position.
Between encounters the initial position can be set without a combat action.
Concealed mounts cannot fire or be selected as a called turret target. Ordinary
vertical damage still follows p. 29. Installed operational hardware is required
for turret fire; a cargo spare cannot operate weapons. Classic p. 31 excludes
turrets from automatic fire, including legacy saved flags on dropped weapons.
Those flags can be switched off without being allowed to fire automatically.

Universal turrets implement the rendered Classic p. 58 entry: any turret,
including a concealed one, can be upgraded for an extra $1,000 with no added
weight or space. Ordinary turrets are limited to 45 degrees of elevation, while a
universal turret can fire straight up. Each of the six turret presets has a
universal variant with the surcharge included and a saved `universal` flag;
body capacity, the one-turret limit and concealment work as for the base turret.
Construction refuses the flag on any installed component other than a turret.
Campaign purchase plans add a universal marker to the turret's design key only
when the flag is set, so keys recorded for ordinary turrets are unchanged. The
p. 37 building rule supplies what the elevation limit decides: each building level
is ten feet high, and a target on a third-story rooftop or the fourth floor and
above cannot be hit by regular vehicle weapons at street level unless the distance to
it exceeds its height; hand weapons and universal turrets have no such limit. `streetLevelElevationCheck` implements that test, reading "third-story
rooftop, fourth floor or higher" as 30 ft or more and "farther away" as strictly
greater horizontal distance. Exactly equal distance (a 45-degree line) is refused
because p. 37 states the specific test; p. 58's general "no higher than 45°" would
admit it. Sacha confirmed this boundary on December 25, 2026 (#9, question 4). The item sheet shows
each turret's elevation reach.

Attacks apply both height rules (December 24, 2026, Issue #9). Heights are the
saved elevations of the two counters, in feet, and one tabletop inch is 15 ft.

- **Penalty.** Firing at a target on a higher level is at −1 for every full ten
  feet of difference (p. 37). Firing down costs nothing. This covers vehicle
  weapons (aimed, linked and automatic), area sweeps, tripods and hand weapons.
  Searchlights take it too, because p. 59 gives them the normal modifiers.
- **Limit.** A vehicular weapon is refused a target 30 ft or more above it
  unless the target is farther away than it is high, before anything is rolled
  or spent. A weapon in an installed universal turret is exempt; other weapons on
  the same car are not. Hand weapons are exempt. An automatic weapon whose fixed
  line meets such a target spends its shot, as it does when a wall is in the way.

Readings Sacha confirmed on December 25, 2026 (#9, question 4):

- Height is measured from the firer's own elevation, not from the street. Page
  37 speaks of weapons at street level; p. 58 states the limit as an angle.
- A tripod's weapon keeps the limit, because p. 37 names universal turrets and
  hand weapons as the only exceptions and tripods carry vehicular weapons (p. 46).
- A searchlight has no elevation limit, since it is not a weapon.

Not implemented: the p. 37 penalty for throwing things down (a grenade is aimed
at a square on the thrower's own level), and where a missed shot at a building
goes. `aimHeight` in `module/rules/turrets.mjs` holds the rule, and
`tests/aim-height.test.mjs` covers every attack path above.

Weapon declaration implements the rendered Classic p. 55 rule: a vehicle's
description to other players gives only the class and location of each weapon's
firing port. The exact weapon stays unknown until it fires, and a multi-fire
rocket pod counts as a single rocket. The classes are the eight pp. 55–56 weapon
headings: small-bore projectile (autocannon, machine gun, recoilless rifle, Vulcan
machine gun), large-bore projectile (anti-tank gun, grenade launcher, spike gun),
rocket (every rocket, the micromissile and rocket launchers and the pod), laser
(including infrared), flamethrower, and dropped solid, liquid and gas.
`weaponDeclarationClass` assigns non-projectile kinds by kind and rockets by their
rocket repair class. The plain projectile kind covers both bore classes, so it
uses an exact match with a catalogue preset's weapon signature. An edited record
that matches no preset is reported as an unclassified weapon instead of being
guessed into a class. `weaponDeclaration` counts installed vehicle weapons by
class and location, with sidecar locations kept separate. It leaves out packed
and personal weapons, records with a zero quantity, and turret weapons on a hull
(main vehicle or sidecar) whose installed turrets are all lowered concealed
turrets. That omission
follows p. 58, where a retracted pop-up turret sits concealed within the body so an
opponent may think it lightly armed; Sacha confirmed it on December 20, 2026. A
missing mount takes the schema's front default; an unknown mount is reported as
an unrecorded location. The vehicle sheet shows the declaration as read-only
text and writes nothing. Fired single-shot rockets and destroyed weapons stay
declared until their records are removed.

Weapon concealment applies the same p. 55 rule to the rest of the vehicle sheet.
It uses the decoy ram face's inspection check (p. 58): only the vehicle's owner
or the GM may inspect it. Any other viewer, at observer or limited permission,
gets no weapon rows in the equipment list. They see the vehicle's weapons only
as the declared ports above, with a note saying so. A weapon link's member list
names each linked weapon by its declared port and leaves out a weapon with no
declared port (packed, or in a lowered pop-up turret). The note appears only
when the vehicle declares at least one weapon, so a vehicle whose weapons are all
hidden looks unarmed, as p. 58 intends. The link's controls, aimed-weapon
choices, aiming notes and command explanations are left out, and so is an
aiming aid's weapon choice. The automatic
projected-spike distance list is also left out. A vehicle weapon's own record
doesn't open for these viewers. An open one closes if an ownership change, or
losing the GM role, removes the right to inspect it, as with the decoy. The owner
and the GM see every weapon as before. This is presentation only: Foundry still
sends the full Item data to any client that may view the Actor, so it doesn't
hide weapons from someone reading document data directly. Chat reports of
attacks, construction totals and validation messages in the vehicle designer
aren't changed.

A weapon that has fired is known. Page 55 says the exact weapon stays unknown
until it fires, but not how long it stays known after that. Sacha ruled on
December 25, 2026 (#9, question 2, "all recommended"): for the rest of the
encounter. The vehicle sheet lists those weapons by name and location, for every
viewer, under "Weapons seen firing" (`knownWeapons` in
`module/rules/weapon-declaration.mjs`). It reads the encounter id each shot already
stamps on its weapon, so nothing more is saved, and the list empties when the
encounter ends. A weapon in a turret lowered since stays listed. Only the name is
given: its record and its equipment row, with its damage points and ammunition, stay
closed to other players. A radar-guided missile that a jammer keeps on its launcher
is listed as well, since the attempt used the weapon's shot for the turn and the chat
report names it. Tests: `tests/known-weapons.test.mjs`.

## Bootlegger reversals and T-stops

Rendered Classic pp. 13–14 supply the two maneuvers, their start-of-turn 20–35 mph
restriction, aiming restrictions and diagrams. Both current and turn-start speed
must be in that interval in this profile. The latter is saved on encounter start
and every new turn; older active encounters without it must reach a new turn.
Cycles cannot reverse this way. Oversized families are not yet supported.

The reversal is D7 and costs one point per tire at the first stage. Its saved
second stage automatically stops the vehicle facing 180 degrees from its starting
heading, on the next phase with movement. As an explicit timing interpretation,
that fixed second placement consumes the remaining movement up to one inch even
when the phase offers only a fractional move. Tire loss cancels success; if its
ordinary tire hazard produces no crash, roll Table 1 for the failed D7 reversal.
Other crashes also cancel the planned continuation and retain their actual outcome.

The T-stop makes its initial control check at the original speed: D1 per 10 mph
of planned deceleration, rounded up for intermediate speeds. Its additional crash
modifier is one per 20 mph or fraction of that deceleration, alongside the normal
speed modifier. It loses 20 mph per inch, including fractional continuation, and
wears each tire once per full 20 mph lost cumulatively. Final movement stops at
the exact remaining slide distance. Speed changes and other maneuvers cannot
replace either pending operation. Aimed fire is blocked until stopping; dropped
and automatic weapons retain their separate action rules.

Figures 6–7 establish the counter placements. The initial sideways placement
aligns the leading edge past the former front edge by half an inch for the
reversal, or one inch for the T-stop. The second reversal placement shifts one
counter width into the return lane and completes the remaining 90-degree turn.
During the sideways travel the movement heading is independent of the facing.
Collision and road contact use sampled swept poses as for existing maneuvers;
precise physical corner trajectories and automatic collision conforming remain
separate TODO work. No publisher diagrams are included in the system.

## Personal injury and Paramedic care

Rendered Classic pp. 42 and 44 distinguish wounded (2 DP), unconscious (1 DP),
fatal but potentially rescuable (exactly 0 DP), and dead (below 0 DP). Character
health now preserves negative values. Crew penetration, collision/seat shares,
fire and vault injuries use the same personal armor/injury procedure. Surplus
damage both records the person's negative DP and continues through the existing
interior damage layers; it is not applied twice to another person. A vehicle
explosion records death rather than creating a rescuable zero-DP survivor.
Driverless/unconscious vehicles may participate in encounters without a reflex
bonus; their existing steering, firing and coasting restrictions remain.

New zero-DP injuries record the encounter and phase. First aid accepts a rescue
through exactly 100 elapsed phases (twenty turns); the next phase records death.
Failure of the one permitted fatal rescue attempt also records death at zero DP.
Success stabilizes without restoring DP and awards the helper two restricted
Paramedic points. The general skill check and wounded-helper modifier use Classic
pp. 38–39. A successful check on a one-DP casualty permits brief responsiveness,
without restoring health or vehicle actions. Its unspecified few-minute duration
is ended explicitly by the GM rather than replaced with an invented timer.

The GM confirms that the helper has reached the casualty; automated pedestrian
reach/boarding is separate work. Medical mutations and elapsed recovery time are
GM-resolved. Natural recovery restores one DP per fourteen days, carries partial
periods and caps at the character's maximum; it cannot revive dead or unstabilized
casualties. An older zero-DP record receives no fabricated injury time. A separate
GM ruling with a recorded reason can identify prior stabilization or death.

## Pedestrian encounter movement

Rendered Classic pp. 42–44 provide the Running skill, movement schedule, occupied
square, sprint limits and posture. Driver-type scene tokens marked on foot join
the shared encounter; assigned crew represented separately on foot cannot also
operate vehicle controls. The active counter uses only the occupied quarter-inch
square, rather than the printed counter's extra handling space. It scales to
scene feet and aligns to quarter-inch squares. New characters use original art;
existing custom art is preserved when older counters resize.

Normal speed is 12.5 mph plus 2.5 per Running level, capped at 25. Movement uses
the chart's four-times-speed line and quarter-inch steps, including diagonals.
Faster participants act first; pedestrians precede equal-speed vehicles. A
pedestrian may decline remaining steps. Firing ends that person's movement for
the turn; personal attacks are a separate implementation. Counter contact rejects
walking through another occupied person/vehicle; boarding and collision outcomes
are separate work. Terrain, stairs and scene-wall traversal remain on the TODO.

Sprinting adds five mph, capped at 25, for at most ten seconds. It permits up to
ten more seconds before forcing rest. Rest debt is half the sprint time, rounded
up to the next elapsed phase when necessary; this fractional-time convention is
explicit. Choosing rest begins an uninterrupted recovery period; pace changes,
skill checks and treatment cannot cancel mandatory rest. Fatigue persists across
new encounters rather than granting recovery on restart. Sprinting prohibition
on hand fire will be enforced with personal attacks.

Dropping prone is immediate. Crawling moves one square in phases two and four.
Standing takes five elapsed phases, saves its deadline and retains the prone
position until completion. Pace changes are allowed before the person's movement
in a phase; they cannot add a second movement allowance after stepping. New
encounters clear unfinished standing without changing the saved prone position.

Rendered Classic p. 44 gives separate pedestrian road effects. Entering a spike
square checks 2d6, with 2–3 causing `1d6-4` injury, clamped at zero. Vehicle mines
do not trigger from pedestrian weight. Oil checks standing pedestrians against
5, then 7, 9 and 11 on successive oil squares. Consecutive steps are counted until
leaving oil, including across phase boundaries; waiting does not erase that count.
A fall leaves the person prone with the crawl pace. Finishing a one-second stand
on oil checks 2d6 against seven, retaining prone position on failure. Burning oil
causes one personal injury at turn end, including stationary/prone pedestrians,
and body armor absorbs it normally. Overlapping fields of the same road effect
check once per entered square or turn, rather than multiplying the same exposure.

Vehicle crew assignments reserve construction space; they do not place an
on-foot character inside the armor. A separately represented pedestrian is
excluded from assigned-vehicle interior damage, fire, vault occupant damage,
driver bonuses and controls (Classic pp. 29, 43–45). Known on-foot state persists
across encounters until boarding changes it. Legacy assignments without an
on-foot representation retain their existing seated interpretation.

## Doors, boarding and ignition

Rendered Classic pp. 45 and 59 provide stationary entry/exit, vehicle startup and
impact-seat timing. Current support uses an owned, stopped vehicle and a crew
position reserved before the encounter; hostile boarding/capture and jumping out
of moving vehicles remain separate. A standing pedestrian must occupy an adjacent
quarter-inch square beside the selected left/right door. Cycles omit the door.
Opening/closing takes five elapsed phases. Entry takes five phases normally, or
twenty-five with an installed impact seat and engaged harness. Exit takes five,
or fifteen while harnessed. These elapsed-time and endpoint conventions retain
the person's original inside/outside position until the operation completes;
the door likewise retains its previous position until its deadline. Harness
protection begins only on completed entry. Each door/seat operation consumes the
person's action and blocks other controls while pending.

Entry hides the on-foot token and records the occupied vehicle. Exit restores
the pedestrian counter at a free adjacent quarter-inch square, retaining any
preexisting GM hidden state. The nearest free square is offered automatically;
explicit center coordinates can select another legal square. Reservations do
not add free construction space or occupants to other vehicles. Exit placement
is checked again at completion. Unavailable people/vehicles, missing seats,
closed doors and new encounters cancel unfinished operations without completing
the move. Moving exits other than the jump below, opposed boarding and automatic handling of doors on
additional body facings remain unsupported.

Open doors remain open until closed. For burst/area-effect hits on that side,
half the attack goes to armor and the remainder directly inside; odd damage uses
the rounded-up interior half as an explicit profile choice. Other weapon hits
roll an actual d6: 1–3 bypass the struck armor. Collision damage retains its
ordinary armor procedure. Reports identify the bypass roll or area split.

Starting a switched-off power unit takes fifteen phases and requires an intact
plant and fuel at completion. Acceleration remains unavailable during startup;
weapons can fire immediately as p. 45 specifies. An explicit stop/start control
models a parked vehicle. Existing prepared vehicles default to running, preserving
saved behavior rather than inventing an earlier shutdown. An interrupted start
does not turn the engine on when another encounter begins. With ignition off,
normal unpowered coasting and braking still apply.

### Jumping from moving vehicles

Rendered Classic p. 45 lets a driver or passenger jump from a moving vehicle.
The jumper is injured as though struck by a damage-modifier-1 vehicle moving
10 mph slower, then lands in an adjacent square and may move or fire from the
next turn. Classic p. 25 also lets occupants jump from a rolling vehicle at any
time. This profile rolls the shared collision ram dice for the reduced speed
(reverse speed uses its magnitude; 10 mph or less rolls nothing), clamps a
negative modified roll at zero and applies the result at once as physical-impact
injury. Classic p. 46 therefore applies: ordinary and improved body armor do not
absorb it, while intact impact armor halves it before absorbing it.

Explicit profile choices, because the page does not address them: the jumper
leaves through the selected left/right side. The jump rule names no door step,
so it needs no separate door action (the timed door procedure applies to stopped
vehicles) and leaves the saved door state unchanged; an engaged impact-seat harness
must be released through the ordinary timed exit; the jump does not use the
firing action, but it sets the turn's firing/movement marker so the jumper
neither moves nor fires again until the next turn. The landing square reuses
the automatic or explicit exit-square placement. The vehicle continues without
that occupant; an abandoned driver's seat leaves the vehicle driverless under
the existing controls. Crew-position reservations are retained.

A landing square counts as a square the pedestrian enters (Classic p. 44). After
the jump or a completed ordinary exit is saved, the landing runs the existing
on-foot road effects once: spikes roll their entry check, and oil starts a
fresh consecutive-square count with its footing roll. A jump applies its own
injury before those checks.

Write order (an implementation safeguard, not a rule): a jump first saves the
occupant's encounter membership, then places the landing counter, then saves the
on-foot state. Each write is confirmed by reading it back, because an update can
resolve without applying. Before the on-foot state is saved, a failure restores
the counter and leaves the occupant seated, so the jump can be retried; the
restored counter is read back, and any part not restored is reported for the GM. After it,
the jump is never repeated, and an injury or landing-effect failure is reported
for the GM to resolve. A stopped exit uses the same placement, and its on-foot
write also clears the exit record, so no state exists in which the person is
outside with the exit still pending. Harness release and landing effects follow
once. A leftover record for someone already outside is cleared, not replayed.
Counter pixel positions use the first whole-pixel rounding, away from the
vehicle first, whose final pixel rect stays inside the scene rectangle (token
coordinates include scene padding) and clears the vehicle and every neighbouring
counter; a square with no such rounding is refused, so a landing never overlaps
the vehicle. The saved counter is checked again. Explicit exit squares sit on the
quarter-inch grid. Pedestrian steps are relative to the counter, so automatic
placement may also use a position flush with the door side when a diagonal
vehicle leaves no clear quarter-inch square inside the door band. If the
on-foot write fails while the person is still seated, the counter and the seat,
phase and pedestrian records are restored, and anything not restored is
reported for the GM.

Classic p. 24 gives off-road jumps a different sideswipe-based figure without
stating the striking vehicle's damage modifier or which sideswipe case applies.
That case is not inferred. A jump from a vehicle whose saved surface is open
country is rejected, and the GM records the adjudicated injury with the existing
impact-injury control.

## Pedestrian targets and projectile bursts

Rendered Classic pp. 27–28, 44–45 and 55 support individual pedestrian targets,
their three-point targeting penalty, prone/cover adjustments, phase-end injury
and minimum one point on a successful weapon hit. The occupied quarter-inch
square supplies the firing point. GM scene-cover choices distinguish open ground,
prone rubble (five-point penalty), peeking from solid cover (three, so -6 with the
pedestrian's own), and complete protection. Prone open-ground targets impose one additional point. Scene walls
and vehicle obstruction also retain their ordinary line-of-fire checks. Seated
tokens cannot be selected as exposed pedestrian targets. Projected spikes apply
their extra four-point direct-fire penalty, roll ordinary damage and create no
road field when aimed at a person. Automatic fixed-line shots inspect pedestrian
traces as well as vehicle traces; all traces remain available through that pass.

The public Classic PDF references a weapon-table insert that is absent from the
download. For **burstRadius only**, this implementation explicitly adopts matching
entries in **Car Wars Compendium, second edition (1990), printed p. 34 / PDF p. 35**.
The rendered comparison confirms half-inch compact-rocket bursts, one-inch light
and medium rockets and micromissiles, and two-inch heavy rockets, launcher, pod,
recoilless, automatic cannon and anti-armor gun. New Item flags identify this
supplemental field source; sheets display it separately from their Classic source.
No other Compendium table values are imported. In particular, its larger spike
field does not replace Classic's half-inch square. This is an explicit numeric
completion profile, not a claim that Classic's missing insert was acquired.

Existing weapons with matching mechanical signatures can derive that radius
without rewriting their resources or saved fields. An entered nonzero radius
overrides the profile and is identified as an entered value. Unrecognized custom
burst weapons require a verified radius before firing around exposed pedestrians;
manual volleys reject before spending, and scheduled automatic fire skips with a
report. This avoids inventing a radius from the burst flag alone.

Classic p. 28 adds a separate d6 burst injury to exposed pedestrians in radius,
including an otherwise directly hit pedestrian. This profile rolls per affected
person, measures to the occupied square and uses the struck vehicle's first
contact point as blast origin. Solid walls/vehicles and GM-recorded solid cover
protect against the burst. A primary automatic pedestrian target uses its traced
pose for this check; collateral targets currently use their phase-end positions.
Each pod rocket retains its own burst, while vehicle handling still receives one
combined direct-damage hazard. Reports include actual burst dice. Multi-person
area sweeps and their defender-selected victims, grenade effects and mine burst
interactions remain separate TODO work; these are not inferred from this profile.
## Personal firearms and carried loadouts

Classic (2014), rendered pp. 25, 34, 41, 44–45 and 47 supply hand-weapon arcs,
twenty-inch range, personal skill, firing restrictions and the numeric firearm
profiles. Thirteen ordinary firearms now have independently named presets in
character loadouts. Prices distinguish the unloaded weapon from its initial
ammunition. Setup does not debit funds; an explicit campaign purchase does.
Six GE limits additions and firing; records remain individual weapons. The
one-point availability marker is not an invented weapon DP rating. Vehicle
mounts reject personal weapons; reserved crew can fire their own carried weapons.

Untrained personal fire uses −2 (p. 41), with the existing −2 wound adjustment.
It uses no aiming-computer bonus. Moving drivers suffer −3 and other moving
occupants −1. Occupants fire through left/right arcs; cycle drivers and on-foot
characters have full arcs. Firing shares the character's vehicle-weapon action,
stops on-foot movement for the turn and is unavailable during sprinting,
crawling, standing, mandatory rest or boarding. Phase-end injury retains body
armor and the minimum one-point personal hit.

Tires take full hand-weapon damage. Other vehicle components use the explicitly
stored none/half/full profile; half damage rounds down as this implementation's
stated interpretation of the otherwise unspecified fraction. A stationary
vehicle within one inch is hit automatically, for at least one point. The
dual-barrel shotgun chooses one or two shells, dealing two or four points.
Power packs, melee and body protection are implemented in the separate workflows
below. Grenades and further carried gear still require their own effects before
being exposed as functional presets.

Classic pp. 45 and 47 now also supply timed personal reloads and carried spares.
Ordinary clips take five phases to exchange. Standard and eligible extended
clips use their separate empty-clip price, ammunition capacity and GE value;
an installed extended clip adds the difference in carried bulk. The removed
clip retains its actual remaining rounds. Spare reusable-launcher shells cost
$50 and one GE, are consumed at completion and take ten phases to load, or five
with another conscious adjacent character (or an occupant of the same vehicle).
Both reloaders are occupied throughout. Completion checks the weapon, spare,
helper and health again. Interruptions and new encounters clear unfinished work
without refilling or spending those ammunition records. State persists across
phases/reconnects. Reloading blocks walking, firing, skills, treatment, doors and
driver controls; a moving driverless vehicle still follows its coasting rules.
Between encounters, missing ammunition is explicitly purchased with character
funds. Disposable weapons must be replaced, never refilled.

The p. 47 beam rifle and two magnetic personal weapons retain independent
ammunition and power. A beam rifle has two internal shots; a carried $1,000,
three-GE pack provides twenty beam, sixty magnetic-rifle or one hundred
magnetic-pistol shots. An original 300-unit internal tracker charges 15/5/3 per
shot respectively so mixed usage stays exact. Selecting pack power does not
refill the two internal beam shots. Magnetic weapons still spend ammunition;
beam shots do not. The beam uses ordinary smoke/paint blocking and reflective
armor rules; the rifle has half vehicle effect and the pistol none, while
tires retain full effect. Eligible magnetic clips use the normal clip workflow.

The magnetic pistol row prints $500 unloaded, twenty shots at $5 each, but also
$500 loaded. This profile explicitly computes $600 loaded from the component
prices; it does not silently discard the $100 ammunition charge. Recharge access,
time and price are absent from the adopted paragraph. An explicit GM-only
between-encounter recharge ruling with a recorded reason can restore internal
charge or a pack; purchasing ammunition never restores power for free.

## Adjacent unarmed and improvised melee

Rendered Classic pp. 41, 45 and 47 support occupied-square adjacency, the base
two-die threshold of two before targeting modifiers, omission of point-blank
bonus, half-turn movement limit, and one-die fist/object damage adjustments.
The implementation now accumulates actual distance across phases rather than
resetting that limit on each phase or when choosing a stationary pace. It
retains the allowance used while moving, so stopping cannot erase the history.
Martial Arts repeats its extra attack, accuracy and damage steps every three
levels. No general untrained-skill penalty is invented for an ordinary fist.
The first melee strike uses the turn's character firing action; additional
strikes are limited to the Martial Arts allowance. A gunshot cannot precede or
follow that melee sequence in the same turn. All injuries resolve at phase end.

This profile treats the explicit fist damage formula as permitting zero injury;
a held heavy object is a weapon and therefore retains p. 45's minimum one-point
successful weapon hit against a person. That reading is stated explicitly because
the minimum-damage paragraph does not separately discuss fists. Adjacent vehicle
armor instead takes the distinct one-die-minus-five improvised strike, once per
turn without an accuracy roll or Martial Arts damage increase. Striking vehicle
armor with a carried firearm makes it unavailable for shooting even when no
damage results; it can still serve as a club. A loose heavy object requires GM
confirmation of availability. Walls and protected cover prevent contact. Blade
and bayonet skill treatment remains a separate unimplemented profile decision;
these attacks do not claim to complete all personal weapons or melee equipment.

## Automatic projected-spike ground profile

Classic pp. 31–32 establish fixed-line automatic fire after the turn's movement,
without crew, computer or sustained bonuses. Page 55 permits projected spikes
to target ground. Combining those procedures needs a ground distance that the
automatic-fire paragraph does not specify. This profile explicitly saves the
chosen positive distance when automatic mode is enabled; each turn's shot uses
that distance on the fixed mount center line from the current vehicle pose,
rather than tracking an aimed world point or choosing a tire. This is a declared
implementation profile, not an additional published automatic-fire instruction.
The normal ground modifier and actual hit roll determine whether a half-inch
field is placed on its square; a miss strays ("A missed shot at the ground").
A wall/vehicle obstruction or off-scene destination spends
the scheduled shot without placing a field. Unconfigured legacy automatic
projectors skip with a report and can be switched off/reconfigured; they cannot
block the phase or silently invent a firing distance. Turrets retain the ordinary
automatic-fire prohibition. Wall tests use document coordinates even when the
token has no rendered canvas object.

## Worn personal body armor

Rendered Classic p. 46 supplies the three-DP/$250 standard, six-DP/$1,500 heavy,
six-DP/$2,000 impact, and concealed three-/six-DP base prices of $750/$5,000.
Concealed heavy armor keeps the heavy armor penalties but has no fire/gas
protection. These are stored equipment records with explicit between-encounter
wear/remove actions; only one body armor profile is worn. The character's armor
resource remains authoritative while worn, and damage synchronizes the stored
Item. Removing/re-equipping never refills it. Earlier untyped armor is preserved
as a legacy stored record when first replaced, with its actual saved condition.
Unworn armor represents stored equipment; no unsourced in-combat donning time
or transport bulk is invented. Existing untyped resources retain standard armor
behavior until an explicit profile is chosen.

Heavy, impact and concealed heavy armor reduce carrying capacity to five GE,
running/sprint speed by five mph, and the driver reflex roll by one. Their bulk
penalties remain until removal even when armor DP is exhausted. The separate
p. 44 fixed crawling schedule is retained. Intact heavy armor makes an actual
d6 vehicular-fire check each turn: 1–3 prevents that exposure, 4–6 applies it.
This does not extend its fire protection to oil or other weapon hits.

Standard, heavy and concealed body armor do not absorb falls/collisions. Intact
impact armor halves such injury before its armor resource; the profile rounds
this half down. When depleted it loses that protection. Vehicle interior layer
accounting applies this reduction once and forwards the pre-armor personal share
to injury resolution, so overkill and overflow are neither lost nor doubled.
An impact-seat/harness reduction remains separate and precedes body impact
armor. GM injury controls now identify physical-impact damage explicitly.
Spiked armor, armored vests, fireproof suits and the gas/vision interactions
remain separate workflows and are not implied by these five armor presets.

## Fireproof suits and exposure

Rendered Classic p. 46 supplies the $500 suit, worn under body armor, with no
added bulk. Its one-point availability marker is not an invented DP rating.
Wearing/removing it is a between-encounter setup operation because that paragraph
does not specify a combat donning duration. Only an explicitly worn available
suit supplies protection; it combines with body armor without adding armor DP.

Vehicular fire, burning oil and GM-recorded building/oil exposure add one saved
environmental turn per encounter turn. The suit prevents the first thirty,
then allows one point per ten further exposed turns (40, 50, etc.). This profile
tracks cumulative exposure on the individual suit; removal, reconnect and a new
encounter do not reset it. The paragraph provides no cooling/reconditioning
schedule, so no automatic reset is invented. A GM can adjudicate and edit the
saved cumulative exposure between encounters. Separate GM exposures outside an
encounter each represent an explicitly elapsed turn.

Direct flamethrower hits instead halve damage, rounded down, without spending
environmental exposure turns. An explicit queued flame-weapon flag distinguishes
them from unrelated weapons with ignition ratings. Interior crew layers apply
this reduction exactly once and preserve overflow. The suit does not reduce
ordinary weapon hits, collisions or falls. Explicit GM injury kinds distinguish
these cases, with an override to bypass protective equipment. Character sheets
show the suit's saved exposure rather than an ammunition or durability count.

## Carried medical and mechanic kits

Rendered Classic p. 46 supplies the $1,000 three-DP field medical kit, with a
non-stacking +2 Paramedic modifier. When carried it fills the person's entire
current carrying allowance, including a heavy-armor wearer's reduced allowance;
the stored full-load marker is not a zero-bulk kit. Cargo metadata retains the
explicit fifty pounds and two spaces. A working carried kit automatically affects
both first-aid rescue and ordinary Paramedic checks; the actual bonus is reported
and retained with treatment history. It does not heal DP or invent consumable
charges. A depleted kit supplies no bonus but still occupies its carried load.

The $50 one-GE compact mechanic tools use an availability marker because p. 46
gives no DP rating. The $600 six-GE field tool case has the published two DP;
the first hit damages its case without disabling the tools, while zero DP removes
their benefit. A working owned case improves an improvised/compact tool choice
to basic tools; a compact kit improves an improvised choice to the sourced −1
modifier. Better GM-confirmed shops retain their existing bonuses. This applies
to ordinary repairs, inventory fitting and paid weapon installations, with the
effective tool selection retained in the service record. A GM's explicit tool
selection still represents externally available equipment; owning a carried kit
does not replace that existing access adjudication. Parts bills, repair time and
failed-attempt accounting remain unchanged.

The portable medical kit is implemented separately below. Container access,
vests, gas/vision protection, portable extinguishers and tripods still require
their remaining effects before being exposed.

## Portable medical kits and equipment changes

Rendered Classic p. 46 supplies the $750 kit, two DP, three GE worn/five carried,
two-second don/remove time, +1 Paramedic modifier and one-in-six interception.
The bonus applies from an available carried or worn kit and never stacks with
the full medical kit. Only a worn kit intercepts incoming weapon hits; this
profile does not extend that benefit to falls, collisions or periodic fire
exposure. A worn available kit rolls an actual d6 when its wearer is hit: one
routes damage through the kit first, with remaining damage continuing to the
person. Destruction removes both its interception and skill benefit, with no
free replacement or repair.

During an encounter, wear/carry changes take ten phases and use the character's
action. The shared personal-equipment busy state blocks other actions while
changing it. The previous position, GE and protection remain until completion;
missing/unavailable gear, incapacitation or a new encounter cancel unfinished
work. Completed between-encounter changes record the two-second action directly.
This profile permits one worn portable kit; taking it off requires the carried
load to fit, without inventing a free ground-storage workflow. Condition remains
unchanged on either operation.

For vehicle penetration, pure interior layers first identify actually struck
crew. Their interception dice are rolled once, then the layers are recomputed
with the observed shields before applying any document changes. Injury uses
those same dice, so kit absorption, subsequent suit/body-armor protection and
overflow agree. Direct pedestrian hits retain their phase-end timing. Reports
and injury history identify actual interception rolls and damage stopped.

## Concussion, flash and irritant duration helpers

Rendered Classic pp. 35–36 supply the concussion die outcomes and distinct cover
modifiers. The helpers track unconsciousness separately from controls-disabled
stun, including the additional two minutes after the ten-second or one-minute
unconscious interval. Solid cover adds five, an opening/breached vehicle adds
three, and intervening intact vehicle armor protects its occupant. Durations
are represented as five phases per second and combined by the remaining maximum,
not added repeatedly to extend identical effects.

Flash has no daytime effect and lasts five phases at night, ten while wearing
night-enhancement optics. A turn-end application can add the boundary phase so
the next turn still receives the full specified interval. Irritant rolls retain
separate five-minute unconscious, one-minute severe and current-plus-three-turn
mild clocks. Severe/mild gas penalties use the worse active result, never −8.
An actual protected exposure has no gas effect. The helpers use the p. 27 blinded
accuracy penalty as an explicit general-blindness interpretation.

Saved character clocks now advance on each encounter phase, including seated crew
and represented scene actors. Unconsciousness prevents actions without changing
health DP. Controls-disabled stun prevents weapon and vehicle controls, while
conscious manual handling and medical checks remain available. Severe gas permits
only remaining still or crawling three quarter-inch squares per turn (phases one,
three and five); ordinary crawling retains its separate schedule. Blindness and
gas affect human attack accuracy, not automatic guns or unrelated skill checks.
Interrupted reloads preserve both ammunition records. Already-started ignition
continues independently of the operator.

GM-only exposure controls roll actual concussion/irritant dice, apply the selected
cover or worn protection, and record history. Between encounters the GM can advance
temporary-effect time in fifth-second steps; natural recovery days also advance
these clocks. Expiry removes the temporary restriction but does not restore injury
DP. Automatic status-grenade exposure and its inventory presets remain separate
unimplemented work; these adjudication controls do not claim to implement them.

The [internal on-foot status proposal contract](status-exposure-plan-contract.md)
adds isolated concussion/flash planning from selected original pp.28,35–36. It
requires explicit normalized distance, injury exposure, cover, visibility and
timing inputs; unknown or out-of-domain conditions do not imply immunity. The
module has deterministic source-based expectations and no production importer,
presets or world writes. Gas history, scene/occupant classification and automatic
payload adoption remain unimplemented; this does not certify a Classic profile.

## Grenade blast levels

Sacha decided on December 23, 2026 (Issue #206) that a grenade blast affects
only targets on the scene level it goes off on, the same rule as road fields
(Issue #204). It replaces the earlier reading that elevation is ignored.

- Each grenade records the level of the counter it was thrown or fired from:
  the on-foot thrower, the vehicle it was thrown from or thrown out of, the
  vehicle carrying the launcher, or the hand-held launcher's firer. Flight does
  not change level, so the grenade bursts on that level.
- Its blast reaches only vehicles, pedestrians and exposed cycle riders whose
  counters are on that level, and only fixed obstacles (terrain Regions) whose
  levels include it. A Region on every level (an empty level set) is always
  reached.
- Only walls and vehicle counters on that level shield targets or deflect the
  grenade in flight, and only those are recorded for its flight.
- Its smoke, paint or burning-oil cloud records the level, so it affects
  counters on that level only, like a road field.
- A grenade recorded before levels were tracked has none and still reaches every
  level, as do walls on every level.
- A grenade that goes off inside a vehicle affects that vehicle's occupants and
  interior as before.

The rule is `blastLevels` and `levelsMeet` (with `fieldReachesLevel` for
counters) in `module/rules/field-levels.mjs`. Tests:
`tests/grenade-levels.test.mjs` and `tests/grenade-rider-blasts.test.mjs`.

## Building footprints and collapse (#18)

Classic 2014 pp. 22 and 36-37. The following readings use Sacha's
standing instruction of 2026-12-25 to implement the recommended resolution.

- On a fixed obstacle choose **Building footprint**. Use one axis-aligned
  rectangle per building. Give it a wall DP, height or elevation range and
  optionally a separate number of breaches to collapse. For example, 3 DP
  with a threshold of 5 requires five openings and rolls 3d6 on collapse.
  Leaving the threshold blank uses the DP. A wall is a one-pixel strip
  inside the rectangle. Keep the interior clear of duplicate Foundry walls.
  Set Region visibility to Always to show the openings to players.
- A structural grenade uses its vehicle damage and reach against the nearest
  unshielded wall segment on its level, once per building. A blast out of
  reach of every wall does nothing to the structure even if it is indoors.
  A hit meeting DP opens a quarter-inch gap as in #595. Smaller hits leave
  no mark. The blast uses the cover in place before that hit. Matching
  outer edges make a common wall where they overlap. A grenade opening
  there counts in each building even if the partition on the far side
  has a different DP. Each building checks its own collapse threshold.
  A ram can make a single or double opening in the building it hits.
- A falling building becomes rubble over its footprint. Its collapse alone
  causes no damage to adjacent buildings. Use one roll of a d6 per wall DP
  for all driver and vehicle counters whose centers are inside on the
  affected level. A rider takes the impact personally. A car takes it on top,
  with the normal damage path through armor to its contents. If roof armor
  remains after that hit, occupants must wait five phases per DP to leave.
  A pending exit is interrupted. These are physical impacts.
- Scatter twelve debris counters using the explosion drop procedure around
  the footprint center. Open board represents street. Reject counters off
  the board, in structures, water or ditches, or overlapping other counters.
  After 100 attempts per counter the report gives the shortfall. Keep the
  drop positions and dice with the grenade's Region record for a retry.
  If collapse planning fails, a grenade leaves the last breach unapplied
  and continues to other targets. A ram still stops against the rubble.
  The collision report flags unresolved effects for reconciliation.
- Limits: the building tag covers a single rectangular footprint. A ram
  applies to the struck Region only. Ordinary aimed and missed shots do not
  damage building walls. Separate damage to untagged scenery, loose gear
  and additional floors is outside the grenade workflow. Test live on #186.

Tests: `tests/grenade-buildings.test.mjs`, `tests/obstacle-crash.test.mjs`
and `tests/grenade-rider-blasts.test.mjs`.

## Grenade blasts against fixed obstacles

Issue #18 connects the destructible-object helper to the scene. When a
fragmentation, thermal or smoke/fire grenade bursts, each Region tagged as a
fixed obstacle with DP left takes the blast's structural damage if any part of
the Region is within half an inch (Classic 2014 pp. 22, 28, 35–36; the same
vehicle-scale d6 the blast uses for vehicles). Needle grenades never damage
obstacles. The code is `module/rules/grenade-obstacles.mjs` (reach) and
`module/services/grenade-obstacles.mjs` (the Region write), tested in
`tests/grenade-obstacles.test.mjs`.

Readings Sacha confirmed on December 23, 2026 (Issues #196 and #206):

- Fixed obstacles accumulate grenade damage, sharing one total with collision
  damage, as other destructible objects do. The building rule (a single hit
  must meet the wall's DP) is not applied to them.
- Reach is measured to the Region's nearest point, not its centre. A blast inside
  the Region always reaches it.
- Walls and vehicle counters between the burst and that nearest point shield the
  obstacle, as they shield people and vehicles.
- Fire from thermal and smoke/fire grenades does nothing to obstacles.
- A blast reaches only obstacles on its own scene level (see Grenade blast
  levels); this replaces "elevation is ignored".

Decided 2026-12-25 under Sacha's standing instruction (#18):

- At 0 DP the obstacle is destroyed and loses its fixed-obstacle tag, matching a
  collision that breaks it.

Each damaged Region records the blast in the same update as its DP: the
grenade's id, its d6, the reported result, where it burst and which obstacles
it reached. A phase end retried after a
failed save therefore never applies one blast twice. Every target reuses the
recorded roll, a thrown grenade still recorded as in flight bursts at the
recorded landing instead of rolling it again, only the obstacles the first
attempt reached are damaged (even if a shielding vehicle has since moved, and one whose
shape has changed since is left to the GM), and obstacles the blast destroyed are still reported, because
they keep the record after losing their tag. Only records of grenades still
unresolved in the encounter are kept, since a retry re-resolves exactly those.

Every terrain write the system makes (the GM form, fixed-obstacle collisions
and grenade blasts) waits its turn in one queue on the active GM's client.
A save from the form or the console on another GM's client is sent there by
GM query and queued with the rest (#197). A blast's
damage is decided inside that queue, against the obstacle's DP at that moment,
so a GM edit saved first is damaged rather than overwritten. A form edit
decided against a view older than a queued blast is refused and asks the GM to
review it. Reach and damage share one boundary test, so an obstacle measured a hair over
half an inch by floating-point error is both reached and damaged. An obstacle whose shape changed meanwhile is not damaged, and the
report asks the GM to apply the damage. Raw Region edits made outside these
services (Foundry's own Region sheet, a macro updating the Region itself) are
not queued, because Foundry has no conditional update; the read-back and the
form's overlap check report what they can (#197). A fixed obstacle whose shape cannot be converted (see Other Region
shapes) is not skipped: the public report says only that some obstacles could not be
checked, and the GM gets each name and reason to judge, since the obstacle may
be somewhere the players have not seen. Any other failed or unconfirmed write is reported publicly
without its reason, and the GM gets the reason and checks the DP. Buildings
(breaches and collapse) still need scene geometry and remain open.

## Grenade blast and fire payloads

Rendered Classic pp. 28 and 36 supply the implemented fragmentation, needle,
thermal and smoke/fire grenade profiles. These use original names with bare
numeric mechanics. Fragmentation costs $25, reaches people within two inches
and vehicles within half an inch. Needles cost $20 and affect people within two
inches without vehicle/tire damage. Thermal costs $100 and affects modeled targets
within half an inch with fire 2/1. Smoke/fire costs $75, affects people and vehicles
within half an inch, halves vehicle damage, applies fire 2/1 and produces a one-
inch smoke square. All use one actual d6 per detonation, shared across affected
targets with each profile's full/half scaling. Halves round down in this explicit
vehicle-component profile; personal damage remains full.

There is a source conflict: p. 28 generally halves grenade damage to vehicle
components, while p. 36 specifically gives explosive and thermal grenades full
d6 vehicle damage and explicitly halves the smoke/fire type. This implementation
uses the type-specific p. 36 body result, with the p. 28 half-damage rule retained
for nearby exposed tires on fragmentation devices. Thermal's all-target wording
gives full tire damage, smoke/fire halves tires and needles never affect them.
This is an identified Classic interpretation, not a silent edition substitution.

Planar walls and intervening vehicle bodies protect people and other vehicles.
GM-recorded complete/peeking solid cover also protects people from the burst.
Damage reaches a modeled vehicle once on its facing toward the blast, plus each
recorded nearby tire position. These hits retain ordinary wheelguard, armor and
penetration handling; a vehicle receives one combined raw damage hazard rather
than repeated tire/body hazards from that grenade. Actual body/tire/person
damage is queued for phase end, with no extra projectile burst applied a second
time. Fire effects use the existing vehicle ignition lifecycle. Thermal and
smoke/fire are not flamethrowers and receive no direct-flamethrower suit reduction.
An impact exactly on an obstacle keeps cover checks on the incoming side of its
surface, avoiding a blast passing through a wall merely because its ray began
on the wall's mathematical boundary.

This unit covers on-foot people and supported vehicle bodies/tires. Rider
exposure, buildings/destructible objects, concussion/flash/gas/foam and other
delivery workflows remain open. It does not treat renaming a grenade as proof
that those missing interactions have been implemented.

## Saved on-foot grenades and cloud payloads

Rendered Classic pp. 34–36 supply one-GE smoke/paint ($20), burning-oil ($75)
and inert ($5) devices. These four supported presets use independently written
names and no publisher imagery or expressive descriptions. Initial impact fuses
add $50 to setup value or the actual purchase debit; the fuse replaces the timer.
One-to-five-second timer settings can be established between encounters or changed
through a persisted five-phase combat operation. Incomplete setting retains the
prior delay and never activates a grenade. Interruption/new encounters cancel it.

On-foot throws consume one actual retrieved device and the character's firing
action. The expended Item remains as a zero-GE/zero-availability record; it cannot
be thrown or refilled. Stored devices must be retrieved first. The flight/landing
state persists independently of subsequent actor injury, with actual dice rolled
only at arrival. This explicit throw profile uses the specific p. 35 range bonuses,
Handgunner/wound modifiers, personal night/paint, cloud visibility and an explicit
GM modifier; it does not additionally stack generic stationary-ground bonuses on
top of the grenade threshold. Launch conditions are retained during flight.

Movement-blocking scene walls (excluding open doors) and vehicle-counter edges
provide planar solid-object contacts. At landing, the final deviated ray checks
their current document geometry. Timer fuses reflect once with an actual d6−1
bounce; impact fuses activate at contact. This is a two-dimensional profile, not
an arc-height or historical moving-obstacle simulation. Adjacent placement rejects
a blocked reach before spending inventory. Flights never finish behind the
thrower, including a reflected endpoint. Off-scene detonation is reported for GM
resolution rather than inventing off-map targets.

Impact cloud payloads appear at arrival; timer payloads appear at the appropriate
turn end after that phase's declared automatic fire. Smoke and paint create one-
inch squares with their existing sourced lifetimes. Burning oil creates a half-
inch square, initially ordinary oil, igniting next phase through the existing
burn/cloud lifecycle. An inert device has no mechanical payload effect. Active
flights/timers block ending an encounter; completed delivery metadata retain a
bounded history and actual landing/bounce reports. An unavailable recorded scene
keeps the projectile pending for resolution when that scene returns.

Explosive/status payloads, moving-vehicle throws, live-obstacle history, retrieval
and launcher load order remain separate. No such unsupported grenade presets are
exposed by this unit.

## Grenade timing and landing helpers

Rendered Classic pp. 34–35 establish one-second flight, landing-phase accuracy
rolls, one-to-five-second timers and impact fuses. Deterministic helpers schedule
five-phase flight and the end of the turn in which a timer expires; impact fuses
detonate at contact. Placement into one's own/adjacent square needs no roll
outside a vehicle. This profile treats placement as immediate ground placement,
rather than a thrown flight, while retaining its timer. Vehicle throws use no
automatic adjacent placement and natural two/three produce the specified
inside-vehicle disaster. Handgunner improves grenade throwing but its untrained
aimed-weapon penalty does not apply; the ordinary wound penalty still does.

Natural twelve gives the exact selected square. Other rolls select the sourced
distance expression according to their modified shortfall, with separate rolls
for lateral and longitudinal directions. Negative distance from d6−3 becomes
zero; specified one-square and eight-square minima remain distinct. The saved
direction convention uses even for long and odd for short. Local throw axes
handle diagonal flight with quarter-inch distances, close throws cap deviation
at two squares per axis, and excessive short deviation returns to the thrower's
feet. Bounce reflects the flight vector across the struck surface normal and
uses d6−1 quarter-inch squares; an impact fuse stays at contact.

These helpers have focused numeric/geometry tests. They do not expose grenade
presets or claim saved delivery, automatic solid-object detection, fuse editing,
launcher load order or explosion/cloud/status effects before those workflows are
implemented. The acquisition/coverage ledger retains their separate scope.

## Personal masks and night optics

Rendered Classic p. 46 supplies the $30 mask, $300 night goggles and $400
combined item, each one GE. Worn masks protect against irritant gas; ordinary
improved body armor also supplies its built-in mask while it retains DP.
Impact and concealed improved armor do not supply that protection. These flags
are available to the gas-exposure workflow; grenade delivery and gas effects
remain separate work. One mask feature and one goggles feature can be worn;
the combined item occupies both. Carried items supply neither benefit.

Classic pp. 27 and 46 establish night −3, reduced to −1 with working unpainted
goggles. A painted mask/goggles supplies a non-stacking −2; paint also removes
the affected goggles' night improvement. Thus painted combined optics at night
produce −5. Worn personal gear affects its character's personal/melee and crew
vehicle attacks; fixed automatic fire retains the ordinary night penalty and
receives no benefit from someone's goggles. Smoke/cloud penalties still apply
independently. A GM-recorded encounter lighting flag persists across encounter
starts; it does not infer nighttime from Foundry's darkness slider or claim
searchlight/headlight geometry. The GM can adjudicate local illumination through
the existing additional attack modifier.

On-foot paint-cloud movement/contact and stationary phase checks coat worn face
gear, including the built-in mask's armor record. The GM can also record explicit
exposure. Coating remains on the Item across removal/re-wear; removing it ends its
active penalty, without silently cleaning it. Cleaning requires a GM reason
between encounters because the equipment paragraph supplies no cleaning price
or time. Combat donning/removal uses one firing action in this explicit workflow;
the mask paragraph does not itself specify an action duration. Busy, ownership,
current-phase and movement checks still apply. No fabricated protective DP is
assigned to masks or goggles.

## Armored vests

Rendered Classic p. 46 supplies the $225 armored vest with three protective DP
and a d6 interception chance of 1–4. It retains ordinary vest storage/bulk.
The armor cannot combine with improved or impact body armor; this includes the
concealed improved variant as an improved-armor profile. Both putting on a vest
and changing body armor enforce the restriction. Directly edited incompatible
states provide no armored-vest protection until corrected.

This implementation treats it as ordinary personal weapon protection rather
than impact or environmental protection: weapon hits, including direct flame,
roll interception; collision/falls and periodic vehicle/oil/building exposure do
not. With a worn portable kit, the outer kit intercepts first, then the vest,
then fire-suit/body-armor protection. The source does not specify the order when
both conditional items are worn; this explicit order preserves a single
consistent result. Reports and injury history retain each actual roll and
absorption. Vehicle penetration computes the same shields before its interior
overflow and reuses those dice during document updates; it never rerolls them.
If the kit absorbs the entire hit, no vest die is rolled or DP spent.

The vest's remaining DP persist when it is removed and worn again. Depleted
plating supplies no interception; this profile retains its ordinary pockets and
carrying bulk without inventing free repairs. Setup and paid additions can start
vests, backpacks or portable medical kits already worn between encounters, with
normal final-load, duplicate-worn-item and armor compatibility checks. This
permits legal initial combinations without requiring both worn items to fit
simultaneously in their larger carried positions. Encounter changes still use
their firing action or elapsed-time procedures.

## Vest storage

Rendered Classic pp. 45–46 supply the $75 vest, three GE while worn, six while
carried, and contents of one pistol, two grenades, two hand-weapon magazines and
one blade. A compact mechanic kit can occupy a grenade slot. Contents use those
typed slots rather than a generic GE pool; pistol magazines and extended clips
retain their own saved ammunition/capacity. This profile permits one worn vest.
Stored contents are included in its fixed bulk, not charged again individually.

Putting the vest on or taking it off uses a firing action. Adding/retrieving
contents from a worn vest is immediate and leaves that action unchanged, even
after another action or while a crew member's vehicle has movement left. The
subsequent attack/reload still obeys its own action and movement requirements.
Carried vests do not grant this access benefit. Stored weapons and tools must be
retrieved before use; no automatic reload, repair bonus or shot is supplied by
ownership of stored equipment. Backpack transfers still require their actual
timed ground access. Armored-vest protection is separate from this storage unit.

## Blades, bayonets and armor spikes

Rendered Classic p. 47 gives the melee-only blade one GE, $50, threshold eight
and d6−2 damage. A rifle-mounted bayonet adds no GE. The blade retains its own
Item and condition, with an explicit rifle attachment. Attachment/detachment
occurs between encounters because this table supplies no combat fitting time.
Detaching requires room for the blade, and either record must be detached before
removal. A packed rifle also makes its attached bayonet unavailable.

Classic p. 34 assigns Handgunner to hand weapons; p. 41 supplies its aimed-weapon
untrained penalty and describes Martial Arts bonuses for hand-to-hand combat.
The blade row's note on p. 47 restricts it to that combat. This implementation
explicitly combines these passages: threshold eight, Handgunner accuracy plus
Martial Arts accuracy, Martial Arts strike count and damage bonus, ordinary
wound penalty once, and the p. 45 adjacency, half-movement and no point-blank
bonus. This is the chosen Classic interpretation, not a publisher clarification
of their overlap. Unarmed/improvised strikes retain their separate threshold and
do not receive Handgunner. Blades cannot be thrown, fired or reloaded. This
profile does not invent blade damage to vehicle armor; the existing improvised
heavy-object strike remains separate. Successful blade hits have the ordinary
minimum one personal weapon damage and resolve at phase end.

Classic p. 46 adds $100 for spikes on any body armor and one extra melee damage.
The upgrade is tracked on that armor Item, with separate setup/paid actions,
campaign receipt and no repair or DP increase. This profile applies the bonus
only while the armor is worn and retains DP; it adds one to the melee damage
expression before the ordinary minimum is applied. It gives no additional hit
bonus, ranged damage, improvised vehicle damage or protection.

## Backpack storage and access

Rendered Classic p. 45 supplies the $40 pack, separate five-GE contents limit,
zero bulk when worn and five GE when carried by hand. Putting it on or taking it
off uses the character's firing action. Contents can change only while the pack
is laid down, with an actual d6 determining the seconds required. Each second
is five phases; unfinished access retains the prior item position. Gear condition
and ammunition remain unchanged. Packed weapons cannot fire, serve as clubs or
reload, and packed spares must be retrieved before use. Records cannot be deleted
while stored or while a backpack contains them.

This profile includes hand weapons and their spare ammunition within the pack's
hand-weapon allowance; it does not extend that wording to medical kits, power
packs or arbitrary gear. It permits one worn backpack. Combat use is implemented
for pedestrians; storage on a vehicle floor is arranged between encounters.
Laying a pack down records its scene and position. Pickup and content changes
require an adjacent occupied quarter-inch square with no intervening wall;
this reach convention follows the existing personal-equipment workflow rather
than inventing ranged retrieval. Position is rechecked when timed access ends,
and relocation, incapacitation or a new encounter cancels incomplete access.
Between encounters the completed access records its actual elapsed die result.
Backpacks have an availability marker, not an invented damage-point rating.
Battle vests, their slots and armored interception remain separate work.

## Portable extinguishers

Rendered Classic p. 46 supplies $150, three GE, twenty uses, the $20 refill,
and explicit cargo metadata of twenty pounds/half a space. An actual d6 of
1–2 extinguishes an ordinary vehicular fire, while a gas-burner fire requires one.
The source-category correction and its limits are recorded above. Fire source is
explicit GM-adjudicated resolution context. Each attempt spends
one use and the character's firing action, including failed attempts. The
availability marker is not a fabricated DP rating. Charges remain separate
from firearm ammunition and power so generic reloads cannot refill it for free.

This profile permits use from the occupied vehicle or an adjacent occupied
square while on foot, with a wall check; the source paragraph gives no distance
scale for spraying from farther away, so longer-range use is not invented.
Other movement must be resolved first and sprinting/crawling or busy characters
cannot operate it. Successful use changes only the target's burning state; it
does not repair damage, restore destroyed vehicles or remove ignition history.
An on-foot responder can put out an adjacent wreck. Refills occur between
encounters and cost the flat $20 even when only one use was missing, with a
campaign receipt and no change to the item's availability state. Reports retain
the chosen fire type, actual die, outcome and remaining uses.

## Paired-wheel handling penalty

Original Classic PDF pages 9, 15 and 59 distinguish losing a tire from losing its
wheel assembly. At a paired corner, the first lost whole wheel already imposes
the three-point HC penalty; waiting for its mate to disappear is incorrect.
Working active suspension changes the whole-wheel penalty to two and substitutes
a D6 hazard, including that first paired-wheel loss. Its separate on-road HC
bonus is not included in the loss coefficient. Tires lost while both wheels
remain intact retain their separate first/last-tire treatment. A corner receives
one loss penalty, without stacking tire and wheel penalties.

Fourteen static states and ten single-loss transitions were independently checked
before production changes in `tests/fixtures/classic-2014-tire-loss.mjs`.
Paired active cases and sums across corners are cross-page derivations, not copied
examples. The correction retains existing batch/immobilization counting and
immediate service timing without certifying them. The page-nine next-turn HC
wording versus page-fifteen status consequences remains a separate contract gate.
Stored HC has no applied-penalty version, so unchanged saved records are not
silently charged again. Explicit recalculation and existing initialized-vehicle
encounter startup recompute present HC; uninitialized legacy/GM-adjusted records
need review. Historical effects and rolls are not replayed. See
[the bounded audit](rule-audit.md#paired-wheel-loss).

## Ordinary collision departure mass

Original Classic PDF page 19 bases collision DM on weight at trip start and keeps
it as ammunition is expended. The checked mass bands remain in the existing
collision oracle. The [departure-mass contract](trip-mass.md) separates that source
fact from explicit GM recording, positive whole-pound input and trip-boundary
policies. Construction's full-magazine estimate is not an automatic assessment
of a partially loaded vehicle's departure mass.

The optional versioned Actor record supplies ordinary collision mass until the
GM explicitly records a new departure between encounters. A new encounter does
not create a trip. Both participants are admitted before impact dice or gameplay
writes. Only absent or exact-empty metadata uses the qualified legacy estimate;
malformed/unknown data is preserved and rejects. Native AnyField storage retains
unsupported JSON values for export; ObjectField would coerce nonobjects to empty
legacy data. No construction/performance rewrite or historical replay is implied.
Existing vault queues and their page-18 mass association remain separate.

## Ordinary braking: classification at zero and unresolved timing

A bounded reread of Classic pp. 8–9, 13–15 and 17–18 and the authenticated cached
2015-04-02 errata preserves the ordinary-braking physical-timing conflict. At most
one voluntary acceleration/braking change may be declared per turn. A zero target
speed still requires Table 1 classification after control loss and retains the
selected further-aimed-fire restriction. The adapter fixtures check those branches
without certifying an ordinary crash speed basis, physical start, wear sequence or
full procedure. T-stop and controlled-skid instructions remain separate. This
source-review increment changes no runtime mechanic or profile certification.
Sacha settled the timing on December 25, 2026: see "Three movement rulings" below.

## Point-based ordinary skill settlement candidate

Classic PDF/printed pages 38–39 and 41–42 support the independently checked
[settlement contract](skill-advancement-contract-review.md). The original pure
[planner](skill-advancement-planner.md) implements its point bands, controller
allocation, Running restriction and new-skill acquisition costs. Mechanic learning
and character creation remain separate operations. Candidate numeric admission,
training attestation and completion-time accounting are explicit application
policy. No command imports the new module, no saved character is converted and
no certified Classic profile or full workflow is claimed.

## Completed Mechanic learning stage candidate

Classic PDF/printed pages 38, 39, 41 and 42 support the reviewed full-time
[stage settlement contract](mechanic-stage-contract-review.md). The original
[pure planner](mechanic-stage-planner.md) implements the four additional-period
and net-income transitions, separate from creation, ordinary point advancement
and continuing +3 employment. Whole-period attestation, net accounting and
technical numeric admission are explicit application policy. The module is
unused by current commands and introduces no saved-character conversion or
certified Classic profile.

## Explicit GM personal-fall amount

A bounded reread of Classic 2014 pages 16, 40 and 46 distinguishes vehicle
height-based falling, Climbing and personal fall/collision protection. Those
selected pages do not supply a generic personal height-to-damage formula.
The [injury form](personal-injury-input-verification.md) therefore clarifies the
existing GM-adjudicated incoming amount and matching protection choice, without
introducing a formula, profile or new protection outcome. Numeric admission and
the readable current choice are UI policy. The typed `movement.falling-damage`
obligation remains open.

Older material does contain contextual personal-fall outcomes: Sunday Drivers
second edition (1982), printed pages 4 and 7; Truck Stop (1983), unpaginated PDF
page 11, section 8; and equipment-specific Compendium/Catalogue treatments.
The central external library retains the bounded source audit and printing hashes.
Those contextual procedures are not silently adopted into Classic 2014, extrapolated
beyond their stated ranges or promoted to a certified inventory mapping here.

A fall from a known height is now rolled; see "Falling damage to people". This
control remains for an amount the GM has already decided.

## Portable-kit advance explanation and bounded equipment audit

The [advance-help contract](portable-medical-kit-help-contract.md) records a bounded
reread of the hash-verified Classic 2014 pp. 46–47 and applicable official errata.
Fresh high-resolution renders confirm the selected p46 personal-gear values and
seventeen implemented p47 hand-weapon scalar rows; no numeric change follows.
Earlier low-resolution rifle/Gauss readings were resolved and retracted, not treated
as conflicting sources. The central external audit retains the PDF/render hashes,
interpretations, errata applicability and independent checks.

The existing p46 portable kit workflow remains two seconds, three GE worn and five
GE carried. UI help now states current saved mode/bulk and existing timing before
activation, with protection conditional on position and condition. The
[native record](portable-medical-kit-help-verification.md) verifies this bounded
presentation and two between-encounter changes; it does not certify all kit
interactions. The bounded radio search leaves `equipment.vehicle-communications`
open. No new source inventory mapping, denominator or certified profile follows.

## Selected vehicle-weapon values and loaded magazines

Original Classic 2014 pp55–56 support the selected listed aim/damage/DP/price/
weight/space/ammunition values and the four infrared price derivations. Page 57
supports magazine interior space, including turret feeds. The
[prepared numeric contract](vehicle-weapon-values-contract.md) distinguishes
printed facts, omitted fields, scoped damage and application encodings before
tests. Twenty-five base rows, sixteen printed loaded/magazine pairs and four IR
variants now pass the [bounded comparisons](vehicle-weapon-values-verification.md)
and installed component replay; no numeric correction was found.

That review found flamethrower smoke missing from the firing code; it was added on
December 25, 2026 (see Flamethrower smoke, below). Nonweapon links, mixed launcher ammunition, portable-shop
cases, searchlights and universal-turret elevation retain separate implementation
obligations. These numeric checks certify none of those workflows or a complete
catalogue/profile. Source inventory status and denominator remain unchanged.

## Seat and door advance help

Original Classic pp45 and 59 support the existing one-second normal boarding,
separate door operation, five-second harnessed entry, three-second harnessed exit,
and conditional individual impact-seat reduction. Both independent reviewers
checked the original rendered pages. The [prepared UI contract](safety-seat-help-contract.md)
distinguishes those numeric mechanics from current application admission and
pending-action restrictions. Exit reads saved harness state; the entry checkbox
alone grants no protection, and configured pre-seated crew remain supported.
The [native UI record](safety-seat-help-verification.md) verifies advance help,
associations, visibility and canceled request routing, without changing or
certifying the timed service. No source mapping or certified profile is promoted.

## Ordinary links of deployment mechanisms

Classic p57 permits one firing action to activate multiple equipment pieces.
Page 58 supplies the existing one-turn concealed-turret and one-second retractable
guard operations. Page 33's weapon nesting/aiming conditions remain distinct from
the bounded nonweapon graph policies. Both independent reviewers checked original
renders before the [prepared contract](nonweapon-link-contract.md) was frozen.
The application retains its exact phase-stamp-plus-five endpoint convention.

Ordinary links now support installed guard actuators and concealed turrets under
one requested direction, preserving their separate timers and individual controls.
Nesting, deduplication, grouped-quantity refusal, shared-guard refusal and whole
preflight policy are explicit application integrity choices. Smart links may
hold mechanisms under the same rules (Sacha, 2026-12-23; see "Design-time link
validation"). Mixed links are covered there too. The
[verification record](nonweapon-link-verification.md) separates real timed starts
from synthetic layout positions and canceled weapon UI routing. This subset
changes no printing reconciliation, canonical inventory mapping or certified profile.

The crew firing action is recorded first; the mechanisms then start in one
vehicle update. "All or none" is the preflight: every mechanism is checked
before that update, and one that can't move starts none. The update itself is
read back, and a partial save is reported for the GM to complete. If that
update fails, the action stays used.
This is an application choice.

## Design-time link validation

Classic (2014), pp. 33, 54, 57 and 58 (original PDF in the external library).
`module/rules/link-validation.mjs` checks a saved link against its current
members before an encounter. It reuses the fire-time weapon checks rather than
adding new outcomes. Page 33 lets the firer choose which direct-fire type a link
aims, so each distinct type is checked as a candidate. An ordinary link stays
usable while at least one candidate passes. Candidates that fail are shown on
the record sheet. These include identical weapons in different locations, which
need the p. 58 smart link. A link with no passing candidate shows its reason and
no fire control. All-dropped links have no aimed candidate (p. 33). The p. 54
trike common-front-arc case is noted on the sheet because it depends on where
the target is.

Saving a link's members also checks every link that contains it, directly or
through nesting. Before this, reconfiguring a nested link could leave a parent
link that only failed when fired. A save is refused if a containing link that
fired as saved before would no longer do so. This includes the case where only
the parent's saved aimed weapon stops passing or stops being a member. The
parent is never rewritten; the message asks for that link to be reconfigured
first. Containing links that already failed are left for their own
reconfiguration. When a save names no aimed weapon, the saved choice is kept
while it still passes; otherwise the first passing type is stored. This is
application integrity policy, not a source rule.

Page 57 lets one link join two or more items of any kind, and a single firing
action then activates them all, including weapons together with other equipment.
An ordinary link mixing weapons with raise/lower mechanisms is fired with one
chosen direction for its mechanisms, using the crew member's firing action:
- Its weapons follow every ordinary link rule; mechanisms take no part in the
  volley. The mechanisms start the five-phase operation of p. 58 and never
  move on their own.
- An attack is prepared, rolls every die, then commits once in one vehicle
  update. A synchronous check just before the write must reach the same plan
  (shots, targets, burst bystanders), or no vehicle value is written. The crew stamp
  is written first; once it saves, any later refusal or failure leaves the
  firing action used. Damage and fields follow the commit; a failure reports
  what to apply by hand.
- Every vehicle update is read back by its planned leaf values, so fields
  Foundry adds don't count. All present: saved, even if the update rejected.
  A rejection with none present saved nothing. Anything else is reported as
  saved only in part: nothing is queued; a weapon whose ammunition, rockets or
  power saved counts as fired, and the GM gets its damage, its field and any
  other field to set. A rejected damage-queue save is confirmed by each hit's
  id in the queue. A field creation that rejects is looked up in the scene by its
  placement id before it is reported unplaced.
- Scheduled automatic fire is planned again after its dice. If the encounter,
  turn, phase or active GM changed meanwhile, the phase's automatic fire stops
  and nothing more is spent.
- A request to fire and move mechanisms is refused once its link no longer
  holds mechanisms, and a link refused because of its mechanisms (a grouped
  quantity) gives that reason, not a weapon error.
- Limits: follow-ups aren't atomic with the commit, and a change saved on the
  server after the local check is not detected.

These ordering and refusal choices are application policy, not source rules.

Smart links with mechanisms (issue #219): Sacha decided on 2026-12-23 that a
smart link (p. 58) may hold mechanisms as well as weapons, under the same rules
an ordinary link follows for them. Concretely:
- Its mechanisms take one requested direction, keep their separate timers and
  individual controls, and move only when a link that also holds weapons is
  fired.
- The nesting, deduplication, grouped-quantity and shared-guard refusals apply
  as for ordinary links.
- Its weapons keep the smart-link rule: they may bridge locations, but each
  needs a valid arc to the same target.

The same classification and deployment code serves both kinds: only the
weapons' location check depends on the link kind. The record sheet now offers
mechanisms as smart-link members, and design-time validation no longer refuses
them. Tested in `tests/smart-link-mechanisms.test.mjs` and
`tests/link-validation.test.mjs`.

Classic does not define a link that moves some members up and others down at the
same time. A link activates its equipment with one firing action, and p. 58 gives
each concealed turret or retractable guard a single raise or lower operation. The
application therefore keeps one requested direction for every member of a
deployment link. It does not implement per-member opposite directions, and it
uses individual controls or separate links instead.

## Tripod weapons and gunshields

Classic (2014), pp. 40 and 46–47, governs tripod mounts, external tripod
magazines, gunshields and vehicle tripod gunners in `module/rules/personal-tripods.mjs`
and `module/services/personal-tripods.mjs`. Mounting adds ten percent to the
weapon cost, uses five GE carried and two spaces as vehicle cargo, and holds up
to two spaces of non-dropped vehicular weapons. External tripod magazines
use two GE carried, sit outside the tripod's
two-space limit and retain the $50/15 lb magazine hardware cost/weight plus
loaded rounds. Powered tripod weapons require an operational battery on foot or
vehicle plant power when operated by a dedicated three-space `tripodGunner`;
normal vehicle passengers cannot operate tripod weapons.

Linked tripods (#562, Classic pp. 33, 46–47, implementation reading of
2026-12-26) pay $50 for one link, with the ten percent surcharge calculated
on all the weapons together. One item carries the mount, shield and deployment
position. Its first weapon sets the aimed type. Each member has its own load
and firing history. Even identical weapons are numbered for reloading. Six
one-third-space rockets fit. A zero-space targeting aid supplies no shot and
cannot be a firing member.

Vehicle and sidecar designs count the cost and weight of a full load for
every linked weapon, following the same convention as a single gun. The
character sheet shows the mount's current weight with its shield and the
rounds still in each weapon. External magazines are separate items.

The tripod swivels as a unit, so the common firing line goes through the
selected counter. Matching weapons aim at the chosen part. Other types fire
at the counter on that line without a called part, gunner skill, manual
modifier, sustained bonus or follow-through on a miss. All members must be
ready and share an open line. One reachable battery or the carrier's plant
must cover the entire draw. Each member rolls separately and spends its
own shot, using one action for the volley. A failed check cancels the whole
volley before any dice roll.

Tripod firing uses Gunner skill with its p. 40 untrained −2 penalty and wounded
−2 penalty. Optional gunshields add one GE, cost $10 and four pounds per armor
point up to forty pounds (ten points), intercept incoming weapon hits on 1–4 as
a vehicular component before personal interception/armor, and apply hand-weapon
vehicular damage reductions (`none`/`half`/`full`). Classic asks for a battery
(p. 47) and prints no price, bulk or capacity for one.

The 2035 Catalog (1985), p. 33, does, so its battery is offered in worlds that
allow that publication (`catalog-2035-1985`, Issue #36): $1,000, 3 GE, 2 DP and
twelve shots of the tripod-mounted light laser. It is held as twelve power
units, one light-laser shot each. It can be carried or set on the ground beside
the tripod (no bulk while there). Recharging ($10, five minutes) is recorded by
the GM, as for the hand-weapon power pack.

- **Our reading, confirmed by Sacha (December 25, 2026).** The page has only the
  light laser. A larger beam draws its own power units a shot from the same twelve.
- **Decided by Sacha (December 25, 2026).** A world with Classic alone has no
  battery. The nearest Classic entry is the hand-weapon power pack, which has the
  same price and bulk but is written for three hand weapons, so it does not run
  tripods. A world that wants powered tripods allows the 2035 Catalog.
- **Worn on the back (Issue #27, December 25, 2026).** The battery can be worn
  as a backpack. A hit on its wearer strikes the battery first on a 1d6 roll of 1 or 2.
  It has 2 DP. A struck battery catches fire on a 1 on one die, and alight it
  does its wearer 1 damage each turn it is on. Decisions.
  *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases, except where a point says it is open.*
  - The battery takes what its DP allow and the rest of the hit goes on to the
    wearer, as with the worn medical kit and field radio. The page says the
    battery is hit "instead"; read strictly, the wearer would take nothing.
    **Decided (2026-12-25, PM under Sacha's authorization; flagged in final
    summary to Sacha):** keep as built, so that every worn item works the same
    way (Q167).
  - The fire die is rolled when the turn that saw the battery struck
    ends, once for each hit that struck it. The burn damage starts at the
    end of the next turn, so the wearer has a turn to take it off.
  - Putting it on or taking it off is the tripod position change, and uses the
    turn's firing action, as picking it up does. Worn, it is 3 GE and powers
    the tripod as a carried battery does.
    Someone aboard a vehicle can move it between the hands and the back in an
    encounter; setting it down or picking it up is still done on foot. A
    destroyed battery can be taken off but not put on.
  - One thing is worn on the back: a medical kit, a field radio or a battery.
  - The burn is 1 point of ordinary damage, so body armor takes it first.
  - The page gives no way to put the fire out. Taking the battery off stops
    the damage; the GM puts the fire out with a button on the sheet.
  - A fire check not rolled because the encounter ended is dropped.
  - A hit outside an encounter makes no fire check. A battery destroyed while
    alight still burns its wearer until it is taken off.

**The grenade launcher on a tripod (Issue #15, December 25, 2026).** Page 46
lets a tripod hold up to two spaces of any vehicular weapon and leaves out only
dropped weapons, so the two-space grenade launcher qualifies. It costs $1,100 on
its tripod and is added empty. It is loaded, and fired, with the same commands as
the hand-held launcher, but as a vehicle weapon on a tripod: ten grenades, the
vehicle launcher's range and Gunner skill. On foot it must be deployed and beside
the shooter; in a vehicle its tripod gunner fires it through one side. An extra
magazine is $50, 15 lb and 2 GE plus the grenades put in it, and a reload moves
grenades to the launcher in firing order. `tests/tripod-grenade-launcher.test.mjs`
covers it. Details the page leaves open are ours.
*Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The launcher and its magazines are sold empty, and each grenade is paid for by
  type, as for the vehicle's launcher.
- From a vehicle it takes the vehicle's maneuver, hazard and crash penalties but
  not the hand weapon's penalty for a moving vehicle, nor the one for a vehicle
  in the air. Other tripod weapons are treated the same way.
- Hand-held launcher clips do not fit it.

`tests/tripod-battery.test.mjs` covers the battery. `tests/personal-tripods.test.mjs` covers
pure rules, construction accounting and saved encounter workflows; sheet UI and
live Foundry verification remain separate.

## Vehicle grenade launcher mixed load order

Classic (2014), p. 55, governs the vehicle grenade launcher (`grenadeLauncher`
in `module/data/equipment.mjs`): to hit 7, 2 DP, $1,000, 200 lb unloaded, 2
spaces, 10-grenade capacity at 4 lb per grenade (240 lb loaded) and $50/15 lb
extra magazines (55 lb loaded plus exact grenade costs). Exact FIFO mixed load
order is enforced in `module/rules/grenade-launcher.mjs`, `module/rules/construction.mjs`
and `module/services/grenades.mjs` across both primary and extra magazines,
respecting `selectedMagazine`, `magazineSwitch` and `magazineOrder`. Only
grenade payloads with an automatic effect are permitted: at first eight
(`smoke`, `paint`, `burningOil`, `inert`, `fragmentation`, `needles`,
`thermal`, `smokeFire`, Classic p. 36), and since #19 also `concussion`,
`flash`, `irritant` and `foam`. Each round
records its fuse (`timer` default or `:impact` at +$50 per Classic p. 34–36) so
construction and paid reloading include impact-fuse surcharges and firing uses
the loaded fuse rather than granting free impact fuses. Loading validates
chassis load limits before persisting. Each fired round pops the next recorded
payload and resolves through `resolveGrenades` with `required: 7`. `tests/grenade-launcher.test.mjs` covers pure rules, construction
totals, schema fields and saved encounter workflows. The launcher's row on the
vehicle sheet loads and fires it (`docs/sheet-verification.md`). Live Foundry
verification remains separate.

## Hand-held grenade launcher

The Classic (2014) p. 47 hand-weapon table supplies the personal launcher row:
2 GE, to hit 7, $300 and five shots, with damage and per-shot cost set by grenade
type and a pointer to the grenade rules on pp. 34-36. Those pages say launched
grenades activate when fired, take one second (five phases) to land and make
their to-hit roll on landing; p. 34 caps other hand weapons at 20 inches and
applies the ordinary vehicular-weapon modifiers with Handgunner skill.

`grenadeLauncher` in `module/data/personal-equipment.mjs` is sold empty for
$300. `module/rules/personal-grenade-launcher.mjs` reuses the vehicle launcher's
payload list, per-type costs and `:impact` surcharge, and keeps one ordered
load, five rounds or ten with an extended clip, whose count must match the saved
rounds. Setup loading may
replace or append; a setup replacement can also unload the launcher or repair a
mismatched record. A purchase always appends and debits campaign funds for the
added rounds only. This loading happens between encounters, and the refill and
ordinary firearm actions reject the launcher.

Spare clips follow the rendered p. 45, which names grenade launchers directly
(an earlier version of this section said Classic had no such clip; that was
wrong). A clip costs $50 plus a full load, so all five grenades are listed in
firing order when it is added, and it takes 1 GE. An extended clip costs $80 plus
ten grenades and takes 2 GE; while fitted, the launcher is 1 GE heavier. The page
gives that bulk but lists only pistols, submachine guns and rifles as having
extended clips. Sacha ruled on 2026-12-25 that launchers have them too (#16, 1A).
The same page gives every hand
weapon a one-turn reload that replaces one magazine and allows nothing else, so
the launcher uses the ordinary five-phase reload: on foot or seated, the clip
and the launcher's own magazine change places, each with its grenades in order.
Both records are saved in one write. Between encounters a spare clip can be
loaded or topped up like the launcher itself, and it fits a vest's magazine
slot.

`module/services/personal-grenade-launcher.mjs` fires the next round for a
pedestrian or a vehicle's occupant (below). On foot it uses the throw's on-foot
guards. Both use the throw's carry limit, the
shared firing action, range modifiers (+4 under one inch, otherwise −1 per full
four inches), Handgunner skill with the wound penalty, and the throw's vision and
cloud penalties. The record goes into the existing grenade lifecycle with
the effective landing roll from the item (7 for the preset). Following the vehicle launcher, the timer delay is chosen when
the grenade is fired, and impact-fused rounds detonate on landing. There is no
adjacent placement. A document write counts only when Foundry returns the document
and a re-read shows the saved fields, so a hook-cancelled update is treated as a
failure. A shot is committed when its grenade ID is found in the re-read encounter,
even if the save call itself reported an error; if the encounter cannot be re-read,
nothing is refunded and the error says so. After a failed write, only writes this
command attempted are rolled back, and only while the document still holds what it
wrote. A document changed elsewhere in between is reported, not overwritten, and a
write is refused when its document no longer matches the state the command planned
against. The token is resolved once and every firing check, and the pose, is taken again
after it, just before the snapshots. A hook-cancelled write (which persists nothing) is
never rolled back, and a document found at the written state after its write rejected
is reported and left as found rather than reverted, since another editor could have
saved the same values (a purchase then keeps its payment). A purchase is refused, and
refunded, if an encounter started or the launcher became unusable while it was paid,
and any load is undone if an encounter started while the launcher write was pending.
Only a ledger entry this attempt created stands in for a lost payment response. A shot
is recorded only while both the launcher and the firing action still show it, and
while every firing check (position, controls, carrying limit, an available launcher
with a valid record) still passes. Each tracked document is also fingerprinted apart from the
fields the command writes, so any other edit to the launcher or character (range,
to-hit, storage, durability, magazines, wounds, skills and so on; only funds, ledger and
campaign log are left to the funds service) while a command runs is a conflict, and the
token must still be the character's, in the scene, where the shot was planned from. The
landing roll is planned again from the latest encounter, scene and equipment, and a
changed plan (smoke, lighting, vision gear) refuses the shot. Rounds are sold only
for a launcher whose firing limits are valid. Encounter
and campaign-log persistence are shared with the other grenade and funds services,
whose writes are serialized by the primary GM's command queue. A queued command still carries its requested phase, which
is compared with the encounter read when it runs. and a restoration or refund whose call rejects after it persisted is recognised
by re-reading the document or ledger. A setup
load never writes campaign data. The original error is always kept.

### Firing it from a vehicle

The launcher is on the p. 47 hand-weapon list, so it follows the p. 34 rule for
any hand weapon: minus 3 for the driver of a moving vehicle, minus 1 for a gunner
or passenger, nothing when the vehicle is stopped. Page 25 limits it to the left
or right arc of a car, truck or sidecar and gives a cycle's driver every
direction. These are the rules the other hand weapons already use here, with
the same maneuver, crash and airborne penalties.

*Ruled by Sacha on 2026-12-25 (#16, 2A):* the p. 35 rules for a vehicle, a flat
minus 2 and a natural 2 or 3 that leaves the grenade inside, are worded for a
grenade that is thrown or dropped. They are not applied to a launched one, so a
natural 2 or 3 is an ordinary bad miss. The flight record keeps the vehicle, so
its own counter never deflects the shot, and leaves out `fromVehicle`, which is
what marks a throw. The seat, role, speed, maneuver state and counter are checked
again after the launcher and firing action are written; a change undoes both.

### Purchase and save order

A purchase pays first through the keyed funds ledger (#141): one entry under the
command's transaction id, with the planned load in the campaign log of the same
update, so resolving the same command again is refused rather than charged. The
launcher write follows, and is refused if the load changed while the payment was
recorded (rounds, count or capacity). If the payment call fails after its ledger
entry persisted, the entry is found by transaction id and the load continues as
paid, so it is charged once. If the launcher write fails and the launcher is confirmed at its earlier
load, a compensating credit keyed to the payment (`<id>-refund`) refunds it. If the
launcher may already hold the rounds, the payment is kept and the error names it.
Launcher commands run one at a time and plan against fresh state, a write
that would change nothing is skipped, and a shot appends its grenade to the
encounter as re-read just before saving, within the same phase. The sheet shows
the rule-computed landing roll and maximum range, and offers Fire only for a
launcher with a valid, nonempty load; the timer input is checked only when the next
round is timer-fused.

The launcher's live Foundry checks passed on December 25, 2026 (14.371): clips and
their reload, firing from a vehicle (#16), and the status payloads (#19).
`tests/personal-grenade-launcher.test.mjs` covers the rules, saved workflows,
sheet input grouping and failed-write recovery.

## Mine pedestrian bursts and multi-person area sweeps

Classic (2014), pp. 28 and 32, governs mine pedestrian bursts and area-effect
weapon sweeps in `module/rules/area-sweeps.mjs`, `module/services/area-sweeps.mjs`
and `module/services/gameplay.mjs`. When a mine or improved mine detonates in
`processZones`, exposed pedestrians within its one-inch burst radius take 1d6
burst damage queued for phase end, respecting wall and vehicle cover via
`burstHits`.

Area-effect sweeps (`areaSweep` and `selectSweepCasualties`) require an
area-effect weapon (Classic pp. 55–56: machine gun, vulcan machine gun, lasers
and infrared lasers, flamethrower, or spike gun) and at least two exposed
pedestrians standing within one inch of one another. The attacker rolls one 2d6
to-hit roll per intended victim to determine the hit count, rolls damage once,
and inflicts half damage rounded up (`Math.ceil(rolled / 2)`), except
flamethrowers which inflict full rolled damage against all hit targets. When
some but not all targets are hit, the sweep is held in `state.pendingSweeps`
until the defender selects contiguous adjacent casualties (or the attacker/GM
selects on multi-owner disagreement via `contested: true`). Phase advance and
encounter end reject while area-sweep casualty selection remains pending.
`tests/area-sweeps-and-mine-bursts.test.mjs` covers pure rules, mine bursts,
saved workflows and schema fields. The vehicle sheet's **Area-effect sweep** panel
starts one, and the defender's sheet chooses the casualties
(`docs/sheet-verification.md`). Live Foundry verification remains separate.

## Cycle, trike and sidecar gameplay

Classic (2014), pp. 26–27 and 52–54, governs cycle, trike and sidecar gameplay
in `module/rules/cycles-trikes.mjs`, `module/services/cycles-trikes.mjs`,
`module/rules/construction.mjs`, `module/rules/vehicles.mjs`,
`module/rules/equipment.mjs` and `module/services/gameplay.mjs`:

- **Targeting modifiers and trike top/wheel hits:** `targetSizeModifier`
  (`module/rules/target-size.mjs`, see Target size below) applies the Classic p. 27
  size modifiers, with the additional `-2` slope penalty for trike top shots. Trike top shots are
  permitted from the front or either side (never from behind) and automatically
  strike an exposed turret with no extra turret penalty. Weapon hits on a
  regular trike's front or a reversed trike's rear roll 2d6; 11–12 strikes the
  exposed single wheel with excess damage lost.
- **Cycle exposed hit-location tables:** Front/rear weapon hits on a cycle roll
  2d6 (11–12 hits the exposed tire; 2–10 hits armor, overflowing onto the side
  table). Side weapon hits roll 2d6 (2–5 driver, 6–7 power plant, 8–10 weapon
  with reroll if none, 11–12 random tire). Only one cycle component takes damage
  per attack; excess passes through harmlessly unless a sidecar is mounted on
  the opposite side, where 1d6 less than or equal to the sidecar's spaces hits
  the sidecar.
- **Sidecars, jettison joining and cycle blades:** Medium and heavy cycles may
  pull a light (2-space, 400 lb max load) or heavy (3-space, 750 lb max load)
  sidecar with separate load/space limits, combined weight for acceleration and
  top speed, additive handling class, and front/rear/outward-side weapon arcs
  (cycle-to-sidecar weapon links require dropped weapons only). Whole-cycle fire
  from the sidecar's side splits 1–4 cycle / 5–6 sidecar on 1d6, and direct
  sidecar targeting is blocked from the opposite side. `jettisonSidecar` spends
  a firing action with an operational `jettisonJoining`, inflicts a D2 hazard,
  detaches the sidecar, destroys cycle-to-sidecar links (p. 53 says such a link
  is broken and must be replaced, so it can't be set up again or jury-rigged;
  links whose weapons are all on one side stay whole), disables detached
  sidecar vehicular weapons and refreshes cycle HC and speed ratings.
- **Loose sidecar (Classic 2014 pp. 7-8, 15-18, 22-23, 53, #577).** The half-inch square starts flush with
  the chosen side. It keeps the departure heading, even in reverse. Release comes after movement, so it first
  travels at the end of the following phase. Count its footprint as an ordinary road obstacle for a vehicle
  entering it at that level and elevation. The counter stays there at rest until the encounter ends. A saved
  release lacking coordinates resumes beside the cycle when it has one counter on the encounter scene.
  A missing scene pauses that sidecar. Deleting its cycle actor retires the counter and reports the loss.
  At turn end roll two dice on the first crash table at the incoming speed, without driver or difficulty shifts.
  Apply the usual five mph coast loss, or the normal twenty for a continuing spin or roll. Resolve the crash
  on the next scheduled travel, including skid slowdown, follow-up skid, spin, rolling damage or vault landing.
  A worse continuing crash takes precedence over a lesser new roll. Keep the passenger aboard, using the
  sidecar's position, arcs, speed and crash limits for hand fire. Its weapons stay disabled.
  These readings follow the 2026-12-25 direction to automate edge cases. A failed marker move applies no damage.
  If a crash stops during writes to separate documents, a retry reports the interruption and skips that crash
  so damage cannot be applied twice. The GM checks for outstanding effects in that case.
  `cycleBladePass` resolves adjacent pedestrian passes at 20+ mph (1–3 on 1d6
  hits for `Math.floor(speed / 20)` damage and a D2 hazard), and cycle rolls
  destroy installed `cycleBlades`.
- **Verification limits:** `tests/cycles-trikes-gameplay.test.mjs` covers pure
  rules, construction, schema fields and saved encounter workflows; sheet UI,
  live Foundry verification, dedicated sidecar tire targeting,
  and cycle-blade ram/path-wide adjacency remain separate follow-up
  items.

## Pedestrian stairs movement

Classic (2014), p. 44, governs on-foot stair traversal in
`module/rules/pedestrian-stairs.mjs`, integrated with floor movement and
sprinting checks in `module/rules/pedestrians.mjs` and phase-advancement
settling in `module/services/pedestrians.mjs`. Reaching the current floor's
numbered stair square ends floor movement for that turn; stair movement begins
on phase 1 of the next turn at one stair square per turn in phase 1, plus one
additional stair square per turn per positive Running skill level up to five
(phases `1..N`, matching the Running +2 example of phases 1, 2, 3 and then
phase 1 of the following turn). Sprinting is prohibited on stairs. Reaching the
destination floor's numbered square resumes normal floor movement on the next
turn, while leaving a roof hatch square for an adjacent square requires one
full turn (five phases). `tests/pedestrian-stairs.test.mjs` covers pure stair
rules and floor/sprint interactions; scene stair-square map geometry, saved
Foundry stair commands, sheet UI, and live Foundry verification remain
separate.

## Carrying obstacles

Classic (2014), p. 23, lets a pedestrian move any movable obstacle. Picking it
up takes one turn, the carrier moves one square per turn and cannot use a
weapon, and putting it down takes one turn. Fixed hazards such as potholes
cannot be moved. `module/rules/obstacle-carrying.mjs` holds the pure rules,
tested in `tests/obstacle-carrying-rules.test.mjs`.
`module/services/obstacle-carrying.mjs` runs the pick-up and put-down
commands, tested through the real command path in
`tests/obstacle-carrying.test.mjs`.

- Movable obstacles are `obstacle` terrain Regions (PR #106). The GM marks a
  pothole with `immovable: true`. Debris, rubble and fixed obstacles are not
  carried.
- A carried obstacle is recorded on the carrier as an id and a name
  (`carriedObstacle`); the movement and weapon limits read that record.
- One square per turn is applied as the 2.5 mph pedestrian pace (p. 44:
  multiply mph by four for the movement-chart row), so the carrier moves one
  quarter inch once a turn. The one-square limit also applies when the pace is
  set to crawling by gas or a fall rather than by choice. Stairs are also
  limited to one square per turn. Choosing to sprint or crawl is refused.
- A carried copy of the Region keeps only the name, display settings, ownership,
  movement restriction settings (copied whole), one supported shape,
  elevation, levels and the movable-obstacle terrain flag. Admission is a
  positive allowlist: every key of the Region must either be kept unchanged
  by the copy, or sit at its inert value (no behaviors, no token attachment,
  no shape constraints). Anything else, such as another module's flags,
  terrain data beyond the supported fields, elevation fields other than the
  bounds, more than 64 levels, shape settings beyond the supported fields,
  invalid obstacle data, or a setting the copy can't keep, refuses the
  pick-up rather than being stripped.
- Foundry 14.371 supplies a hidden flag and an ownership map on plain Regions
  (#186 part 7, December 26, 2026). Keep these and all five visibility modes
  through a carry. For older copies with no such settings accept an unhidden
  Region with no user overrides, default access of zero and layer visibility
  (0 or 4). An explicit zero for one user must survive even if other users
  have access. Check these settings again when recovering a put-down.
- Our reading for play is that layer display alone does not stop a character
  handling an ordinary obstacle. Hidden and GM-only Regions are for the GM.
  An observer-only Region requires observer access. Respect an explicit denial
  for the requesting player, even when the GM executes the command. Recheck
  at completion in case access changed during the turn.
- A placed Region is compared with the copy field by field, point for point
  in the same type, count and order: to a pixel for coordinates and sizes (a polygon's bounding box included), exactly for
  anchors and rotation, ignoring field order and inert native defaults. A
  copy that omits locking or visibility can't gain them. It may gain no active movement restriction
  the copy lacks, gains nothing a pick-up would refuse (behaviors, a token
  attachment, other flags), and keeps the copy's display, restriction,
  elevation bounds (zero is not an open bound), levels and terrain settings. A placement made from another floor keeps the copy's
  elevation span and open bounds and is on at most one level. A placement that
  may have moved is accepted only if the translation of its first point
  brings every other point within that pixel.

Commands and records:
- In an encounter, pick-up and put-down are five-phase personal operations
  (like backpack access); between encounters they complete at once. A new
  encounter cancels an unfinished one.
- GM-only records: a world setting (`carriedObstacles`, GM-writable,
  player-readable) holds each carried copy, keyed by a record id and naming
  the carrier's UUID, and each authorised operation under
  `operation:<carrier UUID>`. The carrier's `carriedObstacle` and
  `personalOperation` only mirror them for display: editing, forging or
  clearing a mirror can't create, speed up, complete or cancel anything, and a
  mirror with no GM record is cleared. Other timed personal actions have
  their own GM records; see "Timed personal actions" below. The store is
  written only by the primary GM's serialised command queue.
- Each write is read back; a write that throws after saving counts as saved,
  and a failed later write undoes earlier ones as far as they persisted. An
  operation is saved uncommitted and committed once the mirror saves, and its
  record is removed before it runs, so it runs at most once a phase; if that
  removal fails, it is tried again next phase. Cleanup failures are reported,
  never thrown. A put-down operation names its carried record and is
  cancelled if the carrier then holds a different one.
- A put-down first saves its destination (a new Region id, the scene and the
  exact Region data) with the copy, creates the Region under that id, checks
  it against the copy (see above; anything else is removed and the copy
  kept), then consumes the copy and clears the mirror. A put-down interrupted
  after placing is finished, not repeated, only if the Region at the saved
  destination matches it exactly; it is found by id even without its transfer
  marker, and can't be picked up meanwhile. Completion reads what is carried
  from the GM's store, not the mirror. A pick-up interrupted before the Region was
  removed is finished by picking it up again; nobody else can take that Region
  meanwhile. A Region edited during the pick-up's final writes is left in
  place.
- GM corrections, by stored entry: set down for a carrier who can't act or
  lies prone; take over a reservation, or give a copy whose carrier no longer
  exists to another character (a recreated unlinked counter included); cancel
  an interrupted pick-up (the Region stays); finish an orphaned put-down whose
  placement matches; clear a record no copy backs; repair a character's record
  that misses the stored copy it holds. A failed adoption puts the stored copy
  back first; the record it wrote once the copy no longer names the character,
  and its cleared pending action only once every stored key reads back as
  before; its message comes from reading every restored field back, and says
  it was undone only when all are.
  While the stored copy still names the character, nothing on it is restored;
  the adoption is said to stand only when nothing blocks it (a returned source
  or placed Region, a copy picked up meanwhile, the former carrier's pending
  action back in the store or the carrier back, or a recipient no longer able
  to carry it).
  A record the adoption didn't write is reported, never overwritten, by the
  rollback or by settling.
  A message that leaves a character's record naming a copy whose carrier is
  gone names the correction the sheet offers for that copy, or asks the GM to
  check it when none is offered. It never advises a GM put-down, which would
  act on that copy rather than clear the record.
- During an encounter, three kinds of put-down complete at once instead of
  being scheduled: a GM release, a put-down through a recreated carrier, and
  one whose copy already has a placement to recover. Any other put-down,
  including a GM's, is scheduled like a player's. A release
  (`putDownObstacle` with `{release:true}`, GM only) sets the obstacle down
  for a carrier on foot who can't act or lies prone; it ends
  the pending operation it checked and stops if the carrier can act again,
  stands up or leaves foot before the copy is consumed. A put-down through a
  recreated carrier (its stored copy's carrier no longer exists) is the GM's
  only; it ends the departed carrier's pending operation and its matching
  mirror, and stops if that carrier returns or its operation changes. Every
  put-down decides on the stored copy and the character's record as read
  before its counter is found, is refused if either changed meanwhile, and
  stops before consuming the copy if the record changes or the carrier leaves
  foot.
- A transfer's writes also need the carrier to hold no other stored obstacle.
- The carrying weapon condition is registered with the shared weapon-use
  guard (#151), so every command in `WEAPON_ACTIONS` is refused while
  carrying. Switching automatic fire off, turrets and wheelguards stay
  allowed. Boarding isn't refused: the obstacle stays on the person's record
  (p. 23 implies it can be carried aboard); its weight isn't added.

**Confirmed by Sacha, December 25, 2026** ("incapacitated carrier drops, otherwise yes"): reach is the carrier's square
and the eight around it; the obstacle is put down centred on the carrier's own square; there is no melee while carrying;
and boarding while carrying isn't refused. An incapacitated carrier used to keep the obstacle, and now drops it.

- "In or beside": the Region must overlap the carrier's square or one of the
  eight adjacent squares.
- The obstacle is put down with an interior point of its shape on the centre
  of the carrier's square (for a rectangle, its centre), keeping its saved
  shape and tabletop size. A concave shape therefore always lands partly
  under the carrier. A shape that would collapse at the new scene's scale
  (a side or edge under one pixel before rounding, an outline that touches
  itself, or a drop point that isn't strictly inside the rounded shape) is
  refused. Scaled offsets are taken from the shape's first corner, so the
  result doesn't depend on where it sat. A pick-up first runs the same
  placement at the carrier's own centre and scale (`putDownRefusal`), so an
  admitted obstacle can always be put down where it was picked up.
- "Cannot use a weapon" refuses every weapon command, on foot and aboard a
  vehicle, because both hands hold the obstacle (`carryingWeaponRefusal`,
  which the obstacle commands register with the shared weapon-use guard).
- A carrier who falls unconscious or dies drops the obstacle at once, centred on
  their own square (Sacha's ruling). The GM's client does it as soon as the
  command or phase end that put them out has resolved, by the same one-time put-down as a
  GM release, and it ends any pick-up or put-down under way. Page 23 is silent.
- Our reading of "incapacitated" is unconscious or dead. A carrier who is only
  stunned or prone keeps the obstacle, and the GM can still release it.
- One aboard a vehicle has no square of their own, so they keep it until they
  are on foot again. A drop that can't be made (no single counter to drop from
  is skipped; a failed save is reported to the GM) is tried again after the next
  command, and the GM's release still works.
- **Existing worlds.** Nothing is migrated. A carrier already out when the world
  is updated drops the obstacle after the next command the GM's client resolves,
  in an encounter or between them.
  Tests: `tests/helpless-carrier.test.mjs`.

## Graded Climbing checks

Classic (2014), p. 40, gives everyone Climbing at base level and grades the
task: a tree is −1, a fence −2 and some buildings −3 to −5. The roll itself is
the ordinary skill check from p. 39: 2d6 plus skill and modifiers, succeeding
on 7 or more, and a natural 2 always fails. `CLIMBING_TASKS` and
`climbingTask` in `module/rules/characters.mjs` hold the five grades. The
existing `skillCheck` command adds the grade's modifier on top of the free
additional modifier, the wounded −2 and the character's Climbing level, and
names the grade in the report. A grade sent with any other skill is refused
before rolling.

**Sacha's ruling, December 25, 2026:** the grade is set by the map maker and is
stored on the map.

- *On the map.* The GM sets a **Climb grade** in a Region's terrain form: on a
  fixed obstacle, or as the kind **Something to climb**, which has no other
  effect. An arena wall takes none, since page 5 already says what people do at
  those.
- *The check* uses the graded Region the climber's square is in, or else one it
  touches, on their level, and names it in the report.
- *No grade there* (our choice): a player's check is refused before rolling,
  with a message asking for the GM. The same goes for a climber with no
  counter, or Regions there with different grades.
- *The GM* can choose a grade, or none, for a single roll on the sheet. Players
  can't.
- *Existing scenes* keep working and need no migration. Their Regions simply
  hold no grade, so until the GM sets one the GM makes the roll.

Page 40 doesn't give a climbing duration, height per check or the result of a
failed climb. This plain check still reports only success or failure and moves
nobody. In an encounter, the house rule below decides the rest.
`tests/climbing-check.test.mjs` drives the command path.

### Climbing in an encounter (house rule; issue #15)

**Sacha's house rule, December 25, 2026.**
1. *One check a turn.* A success climbs one square of height, 3.75 ft. The check is the climber's whole move and firing
   action for the turn. Climbing down works the same way. The map maker sets the height on the map beside the grade.
2. *Failure* is no progress. The climber falls only on a miss by 5 or more, or a natural 2.
3. *A fall* is from the height reached, and the climber lands prone. The damage is that of jumping from a moving vehicle
   (p. 45) at the speed of landing. Body armor doesn't help and impact armor halves it.

| Height fallen | Damage |
|---|---|
| 3.75 ft | none |
| 7.5 or 11.25 ft | 1d-4 |
| 15 ft | 1d-2 |
| 30 ft | 1d |

The landing speed is the one used for falling vehicles, by the fall table's row for that height. The jumping rule then
counts 10 mph less.

**Example.** A climber with Climbing +2 goes up a 15 ft building graded −3, so needs 8 or more on the dice. A 9, an 8 and
a 10 take them 11.25 ft up in three turns. A 3 then misses by 5: they fall 11.25 ft and roll 1d-4.

Other falls use the same damage; see "Falling damage to people" below.

**Sacha's rulings on the first version, December 25, 2026.**
1. Someone knocked out part of the way up falls from the height reached, hurt as by a failed climb.
2. A climber's lowest point, against a vehicle's height, decides whether they collide, and it counts for range, blasts,
   fire and smoke. See "A climber's height" below.
3. The readings below stand.

**Our readings, all confirmed by Sacha on December 25, 2026.**
- *The last climb* is shorter when the height isn't a multiple of 3.75 ft.
- *Starting.* The climber stands, not sprinting, resting, carrying an obstacle or on stairs, and hasn't moved or fired
  this turn. A failure on the ground is never a fall.
- *Part of the way up* they can't step, change pace or drop prone. They may still fire in a turn without a check.
- *At the top* they may step about on what they climbed, and onto anything climbable of the same height that joins it.
  Each step passes over it and ends on it or at its edge, so nobody walks along its outside. A heavy arena wall stops
  them, as on the ground. Water, ditches and rubble below don't affect those steps. Leaving it means climbing down. This
  is how a fence is crossed: up, a step across, and down.
- *Off the ground at all*, part of the way up or at the top, they can't board a vehicle, handle an obstacle or walk a cycle.
- *The GM's* **Put on the ground** is a correction: it takes any climber down without a roll or damage.
- *Between encounters* no height is kept.
- *No height on the map* refuses the climb before any roll. A Region saved with only a grade keeps working for the plain
  check.

**How it is saved.** The dice are rolled first and everything is read again. One write saves the height, the turn's
movement and firing action, and any fall. The injury is queued in one save of the encounter, so it can't apply twice; if
that save fails, the report tells the GM the amount to record.

#### Knocked out part of the way up

They fall as soon as the command or phase end that knocked them out is done, and land prone. The dead land without a
roll. Someone only stunned holds on, and someone at the top lies where they are. In a world saved before this rule, a
climber already unconscious part of the way up falls after the next command. One save of the encounter records the fall
and queues the injury; the landing is then written. If that write fails it is tried again after the next command, and
nothing is rolled or applied twice.

#### A climber's height

Sacha's ruling 2 above. A climber's lowest point is the height they have climbed, over their counter's own elevation. They
are 5 ft tall from there, as in lines of fire. Heights are compared only where someone is up a climb; everything else is
as it was.

- *Vehicles.* A vehicle on the ground hits a climber whose lowest point is below its top, exactly as it hits anyone on
  foot. Otherwise it passes under, and the report says so. Its top is that of the side that is up: a vehicle rolling or
  left on its side is as high as its counter is wide ("Hitting things while falling or jumping", reading 2), and a roll
  makes its next quarter turn as it moves. That height
  also counts for its explosion, for a blast that reaches it from a climber, and for whether it is in a climber's way. A
  falling, jumping or vaulting vehicle hits a climber where their heights meet.
- *Runners* are 5 ft tall, so they run into someone 3.75 ft up and pass under anyone higher. Walkers may pass under too.
- *Smoke, gas and fire* reach 10 ft above the floor they lie on, as clouds do for lines of fire. That covers tear gas,
  paint, burning oil, flame clouds and bursting smoke clouds. A climber is in one if their lowest point is below its top
  and their head above its floor, by the elevation saved on their counter.
- *Lines of fire* run to and from the climber's real height, through clouds or over them. The penalty for a higher
  target and the limit on steep shots (p. 37) count it. A miss at or by a climber doesn't carry on, as it wasn't level.

**Our readings where the rules had no height.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- *Range* to or from a climber is the straight line between the two lowest points, at 15 ft to the inch. A steep shot's
  limit still uses the distance on the map, as p. 37 does. A throw or launch by a climber is measured the same way, and
  they can't set a grenade down on the ground by hand.
- *Blasts.* A grenade, mine or exploding vehicle is on the ground, and its reach is measured in a straight line to the
  nearest part of the climber, counting the elevation saved on the counter it came from or went off at. A mine
  or cloud bomb on the road is at its level's floor. A missile that comes down short counts as on the ground under the climber. A burst on a climber, or
  a grenade still in their hands, is at their lowest point, so people below may be out of its reach. An exploding vehicle and a bursting cloud are as tall as they are.
- *What lies on the ground* (oil, spikes, mines, ice) does nothing to someone up a climb. A mine's burst still can.
- *Hand to hand.* A blow, or a vehicle's blades in passing, needs the two heights to meet.
- *Equipment laid down* (a tripod weapon, its battery or magazine, or a backpack) is worked and picked up only at the
  height it was laid down at, and a tripod's gunshield covers only someone at that height. It can be laid down at the top
  of a climb but not part of the way up. A live grenade on the ground is out of a climber's reach. As with a climber, no
  height is kept after the encounter.
- *Hit but awake*, a climber holds on.
- *In the way.* A climb up is refused, before any roll, if it would bring the climber into someone's space. Nobody can
  bar the way down: climbing or jumping down goes ahead, hurts nobody below, and leaves the two in the same space. As
  after a fall onto a person or a vehicle, anyone there may then step clear, or head away from its middle if one step
  isn't enough. If what they climbed is gone from the map, they jump down. So no climber waits for the GM (Sacha,
  December 25, 2026: prefer automatic outcomes).

**Not changed.** Vehicles, people and walls between two others still block a shot or shield from a blast at any height,
except that a turret fires over shorter vehicles (#37), and a climber counts as tall as they stand there.
A thrown grenade still lands on the ground, not on top of what was climbed.

Pure rules: `module/rules/climbing.mjs`. Services: `module/services/climbing.mjs` and
`module/services/climb-height.mjs`. Tests: `tests/climbing.test.mjs`, `tests/climber-height.test.mjs` and
`tests/climber-fire.test.mjs`.

### Falling damage to people (issue #15)

**The question.** Classic 2014 gives no damage for a person's fall. The climbing falls above follow Sacha's house rule.
Older books do give numbers, for jumping from windows and roofs or missing a drop onto a vehicle (Sunday Drivers, second
edition, p. 7; Truck Stop, the section on boarding vehicles). In both, body armor doesn't help. The numbers were read from
the page images.

| Height fallen | Sacha's climbing rule | The older books |
|---|---|---|
| up to 3.75 ft | none | 1d-4 |
| 7.5 ft | 1d-4 | 1d-4 |
| 15 ft | 1d-2 | 1d |
| 30 ft | 1d | 1d+1 |

**Our reading:** *decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.* Every fall by a person uses the climbing rule, so one height always does the same
damage. The older numbers are not used.

**Where it applies.** *Decided the same way.*
- *Over a scene edge.* Someone on foot who steps over an edge onto its drop side falls its height, lands prone and has no
  further movement that turn. The middle of their square decides. Their counter goes down to the ground below, as a
  vehicle's does. Someone up a climb is above the ground's edges.
- *Jumping down to the ground from a climb*, from any height reached. There is no check. The damage is that of a fall, but they land
  standing, as someone jumping from a vehicle may move the next turn (p. 45). It is the whole turn's movement and firing
  action.
- *The GM's* **Fall from a height**, for anything the map doesn't show. The GM gives the feet. In an encounter the person
  lands prone and comes off any climb; between encounters only the injury is applied.

**How it is saved (#621).** The landing and any rolled injury share the person's update. The encounter
saves the injury and a receipt together. If that write fails, the next command checks the receipt before
queuing the saved amount. The receipt remains after the injury is applied, so a failed cleanup on the
person cannot make them take damage twice. This also covers the GM's correction in an encounter.

Code: `module/services/personal-falls.mjs`, used by `climbing.mjs` and `pedestrians.mjs`. Tests:
`tests/personal-falls.test.mjs`.

### Climbing an edge and dropping onto a vehicle (#621, December 26, 2026)

**Our reading of the edge.** A Wall with a drop can carry one of the usual climb grades
(Classic, p. 40). Begin on its low side where an adjacent step would cross the Wall.
Use its full drop as the height. At the top, a step across the lip raises the saved
elevation in the same counter update. The person stands on the ground again there.
A grade prevents walking straight up the drop. Ungraded edges keep their old behaviour.

**Dropping onto a vehicle.** Truck Stop, section 8, and Sunday Drivers, second edition,
p. 7. Use the square's centre after stepping off a ledge or directly below a person jumping
from a climb. Choose the highest roof between the road and the starting height. The GM's
fall and a lost grip while climbing still give an ordinary fall.

Roll two dice. A bus needs 4, a pickup or van 6, a compact or subcompact 8 and other cars 7.
For a fixed truck we treat its cab as a tractor (5) and its bed as a trailer (4, or 6 for a
tank). A ten-wheeler has no separate trailer to hit on the way down. Rain or fog costs one.
Speed in either direction costs one from 20 mph and three from 35 mph. We continue that
progression by two per further 10 mph. A successful drop is noticed except on a bus where
a 1 on one die goes unnoticed.

Success leaves the person prone at roof height. Use the existing five-phase stand action.
The landing point turns and moves with that particular counter until the person jumps
down or the GM puts them on the ground. Walking about a large roof, attacks through
the roof and holding on during maneuvers are separate boarding rules. A miss puts
the person prone behind the vehicle. Keep the injury rule above for the full
distance to the road. The person's armor cannot absorb it.

For a jump **off** a moving roof we use the moving vehicle exit (Classic, p. 45).
Use the speed at departure, reducing its magnitude by 10 mph for impact. Do not
add a second injury for height. The same off-road limitation as a jump from a
seat applies. From a stopped roof use the usual jump down from that height.

See the rules and service in `roof-landing.mjs` and the tests in
`tests/personal-falls.test.mjs` and `tests/walk-cycle.test.mjs`.

### Looking for cover in open ground (optional, AADA Atlas 4 p. 54; issue #15)

A world setting, off by default, because the rule comes from one scenario in a later book. The page was read from its
image. Someone on foot rolls one die to find cover in cleared ground.

| Die | Fire at them |
|---|---|
| 1 or 2 | no change |
| 3 or 4 | -1 |
| 5 | -2 |
| 6 or more | -4 |

Keeping to half speed that turn adds 1 to the die, and quarter speed adds 2.

**Our readings.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
The page says no more than the above.
- *One look a turn, and one in each square.* Otherwise someone standing still would soon always find the best cover.
- *The cover is where they looked.* It counts until they leave that square, and again if they come back before looking
  anywhere else.
- *It adds to lying prone* (-1), as rubble does. Like rubble it counts against fire and not hand-to-hand strikes. It gives
  nothing against blasts, and nothing where rubble or the GM's cover choice already counts.
- *Half and quarter speed* are shares of the character's own running speed, for the whole turn and rounded down to whole
  squares: two squares and one for an ordinary runner. Squares already moved this turn count, and a look that allows
  fewer is refused. Standing still allows the most careful look.
- *It takes no firing action*, and they needn't lie down.
- *The die alone decides whether there is anything to hide behind.* The GM isn't asked. The GM's scene cover is a
  correction afterwards: recording any for a person, open ground included, ends the cover they found.

The die is rolled first, the facts are read again, and one confirmed write saves the result with its square. A new
encounter starts without it.

Pure rules: `module/rules/open-cover.mjs`. Service: `module/services/open-cover.mjs`. Tests: `tests/open-cover.test.mjs`.

### Timed personal actions are held by the GM (issue #15)

A reload, a grenade's timer, moving a medical kit or radio, backpack access and taking a grenade from cargo each take some
phases. How long they take and what they do is unchanged. The record of an unfinished one used to be only on the
character, where its owner could edit it. Now the world setting `personalOperations`, which only GMs can write, holds it,
as `carriedObstacles` does for moving an obstacle.

- The character's `personalOperation` is a copy, for display and for the checks that they are busy. Editing, forging or
  clearing it can't start, speed up, change, finish or cancel anything. A changed copy is put back before the next command,
  whoever gives it, and at the phase end. A copy with no GM record is cleared at the phase end, and the report says so.
- An action starts once the GM's record is saved. If that fails, the character's copy, firing action and pace are put back.
- At its phase end the record is taken out first, so an action never runs twice. If the character's update is then refused,
  the record goes back and the next phase end tries again.
- All of this runs on the active GM's client in its one command queue.
- *Existing worlds.* An encounter already under way takes over the actions its characters show, once. Nothing else is
  migrated, and a new encounter starts with none, as before.
- As with all world data, players' clients receive the record. It is protected from their edits, not secret.

Code: `module/services/personal-operations.mjs`. Tests: `tests/personal-operations.test.mjs`.

## Contests of skill

Classic (2014), p. 39, lets the referee set two characters against each other
in a contest of skills. In an ordinary contest each side makes the usual skill
check with whatever modifiers the referee sets. One success against one
failure wins. Two failures are inconclusive, and so are two successes unless
one side succeeds by 5 or more than the other. A quick contest is a single
roll each with modifiers, and the higher score wins; a tie is inconclusive.
`CONTEST_KINDS` and `skillContest` in `module/rules/characters.mjs` decide
the result from both sides' rolls on the existing `skillCheck` rule. The
GM-only `skillContest` command rolls 2d6 for this character and for another
conscious world character. Each side has its own skill and whole-number modifier, plus
its own wounded −2, untrained −4 and Paramedic equipment bonus, and passes the
same readiness checks as a single skill check. Nothing is saved: the report
names the winner, or says the contest was inconclusive and may go on. The GM
section of the sheet's skill controls picks the opponent, their skill and
modifier, and the kind of contest.

Confirmed by Sacha on December 25, 2026: both sides need 7, so "succeeds by 5 or
more" compares modified totals. A quick contest compares scores only, so a
natural 2 is just a low score there rather than an automatic loss. The
opponent is a world character, as for first-aid helpers; an unlinked counter's
own copy isn't offered. Whether an inconclusive contest continues is left to
the GM, who rolls it again.
`tests/skill-contests.test.mjs` drives the command path.

## Checks on a vehicle skill (Classic p. 39, issue #587)

A skill check on Driving or Cyclist adds the handling class of the vehicle the character is driving, less 2: +1 for a
handling class of 3, −1 for 1. The game works it out and names the vehicle in the report. A contest does the same for
each side, since the page has contests use the same rolls. The check modifier is still added on top.

*Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases:*
- The handling class is the vehicle's present one, so lost tires and off-road ground count.
- What an untrained driver takes off a vehicle's handling class isn't counted again: the roll already has its own −4.
- The vehicle is the one whose controls the character is at, and only for the skill that drives it: Cyclist for a
  cycle or a trike with one front wheel, Driving for the rest. In an encounter only those taking part count, when
  there are any. A driver of several picks one on the sheet.
- Someone driving nothing rolls with no adjustment, and the report says so. The GM can leave the vehicle out of a roll.
- Control rolls don't change. The page keeps this roll for when a control roll doesn't fit.

Code: `module/services/vehicle-skill.mjs`. Tests: `tests/vehicle-skill-check.test.mjs`.

## Cargo box of twelve grenades

Source: Classic (2014) p. 34, checked on the rendered page. A box of 12 grenades
carried as cargo is 50 lb and one space, and getting a grenade out of cargo takes
one turn. The page says nothing else about the box. Sacha ruled on 2026-12-25
(#16, 3B) on the rest:

- The box keeps its full weight and space until it is empty, then has neither.
- Anyone aboard can take one grenade out per turn. In an encounter this is a
  five-phase operation that uses the character's firing action, like a reload, so
  a driver doing it is away from the controls. Between encounters it is immediate.
- When the box's cargo space is hit, or the vehicle burns, the report tells the GM
  to decide what happens. Nothing is applied to the box automatically.

`module/rules/grenade-box.mjs` holds the helpers and
`module/services/grenade-box.mjs` the two actions. The box is a cargo Item listing
its grenades (`grenadeRounds`), with the vehicle launcher's payload names, prices
and `:impact` surcharge. The grenade taken out is the ordinary hand grenade, its
timer at one second until it is set.

*Choices made here, not from the page:*

- No price is given for the box, so it costs what its grenades cost, bought from
  the vehicle's service funds.
- It is packed full, between encounters, with any mix of supported grenades.
- No damage points are given, so it has none: damage that reaches the cargo space
  and picks the box passes on, as through an empty cargo space. The GM is told
  after a hit that reaches it, a blast inside the vehicle, damage past the armor of
  a car-top carrier holding it, and each end of turn at which the vehicle takes
  fire damage. The chat report is public, so which box it was and what is left in
  it go to the GM's own notice. A destroyed cargo rack leaves a cargo obstacle (#593).
- A box on a cargo rack or in a car-top carrier is outside the body. It has to be
  brought inside, between encounters, before anyone can take a grenade from it.

## Moving-vehicle grenade throws, in-flight obstacle history and retrieval helpers

Classic (2014), pp. 7–8 and 34–35, supplies the sourced rules underlying the
pure deterministic helpers in `module/rules/grenades.mjs`; implementation
conventions where Classic leaves operational detail open are explicitly
distinguished below:

- **Moving-vehicle grenade throws (`vehicleGrenadeThrow`):** Classic p. 35 establishes the `-2` moving-vehicle
  throw penalty, point-blank (`< 1"`) `+4` and ordinary `-Math.floor(range / 4)`
  range modifiers, five-inch thrown range, no automatic adjacent-square
  placement from a vehicle, and natural 2–3 inside-vehicle mishaps. Sacha's
  ruling, December 25, 2026 (#17): grenades target a square or object, and the
  speed of the thrower's vehicle is irrelevant to where they go. Only the
  printed `-2` depends on it.
- **In-flight solid-object history (`grenadeFlightSegment`,
  `recordGrenadeFlightObstacles`, `resolveGrenadeFlightHistory`):** Classic
  pp. 34–35 establish five-phase flight, reflected timer-fuse bounces
  (`1d6 - 1` quarter-inch squares), and impact-fuse detonation at contact.
  Partitioning flight into `(0, 1]` phase sub-segments, deduplicating
  multi-edge hits per obstacle ID within a phase, selecting the earliest
  `(fraction, stamp)` entry, and clamping reflected endpoints behind the
  thrower to `origin` (matching `module/services/grenades.mjs` and the
  behind-the-thrower restriction recorded above) are explicit implementation
  conventions.
- **Unexploded grenade retrieval (`evaluateGrenadeRetrieval`):** Classic does
  not specify a dedicated ground-retrieval timing table separate from general
  equipment access. This profile models retrieval as an on-foot firing action
  (`actionPhases = 1` default, stationary pace), requires adjacent quarter-inch
  reach (`<= 0.25"` Chebyshev) unobstructed by solid segments, checks 1 GE
  carrying capacity, and refuses flying, impact-fused or already-detonated
  devices. Live-fuse safety classifies whether detonation occurs before
  retrieval completes (`detonates-during-retrieval`) or at the end of the
  current turn before a subsequent turn's rethrow action
  (`detonates-before-rethrow`), refusing unsafe live retrievals by default
  unless explicitly overridden (`allowUnsafe: true`); inert devices remain
  classified `inert` and safe.
- **Verification limits:** `tests/grenades.test.mjs` covers these pure
  deterministic helpers; wiring into `module/services/grenades.mjs`, persisted
  encounter state/sheet UI, live Foundry v14 verification, and gated
  status-grenade inventory (#18/#19) remain separate follow-up work.

### Saved grenade throws by vehicle occupants

The `throwGrenade` command now accepts a seated character (crew member or
attached-sidecar passenger) in an active encounter. Sources and choices:

- Classic p. 35 gives the vehicle-throw rules applied here: `-2` while the
  vehicle moves, no automatic adjacent placement, the ordinary point-blank `+4`
  and range modifiers, the five-inch thrown range, and a natural 2 or 3 meaning
  the grenade drops inside the vehicle. Classic p. 34 says any occupant may use
  a hand weapon in a turn they do not fire a vehicle weapon. The throw therefore
  spends the shared crew firing action. Classic p. 25 gives a hand weapon
  used from inside a car, truck or sidecar the left or right side arc, chosen on
  the sheet. A cycle driver throws in any direction.
- Sacha's ruling, December 25, 2026 (#17): p. 34 also has a general
  moving-vehicle hand-weapon penalty (driver `-3`, others `-1`). The specific
  p. 35 grenade `-2` is applied instead of it, not on top of it. This matches the on-foot profile, which uses the
  specific grenade modifiers. Hand weapons get no computer aiming. The vehicle's
  current maneuver and crash fire penalties apply, as they do for the vehicle
  grenade launcher.
- Range, deviation axes and the never-behind-the-thrower clamp use the counter
  centre at the moment of the throw. The vehicle's speed never carries the
  grenade along (Sacha's ruling, December 25, 2026, #17). The rules helper once
  had an option for that; no throw in play ever used it, and it is removed, so
  a grenade saved in flight needs no change. The thrower's own counter is not treated as a solid object along the flight.
- Classic gives no mechanical outcome for the inside-vehicle mishap. A natural
  2 or 3 records the grenade as inside the vehicle at the counter's current
  position. Sacha decided its effects on 2026-12-23; see "Grenades dropped
  inside the vehicle" below.
- Live in-flight obstacle history is described below. Picking up a grenade from the ground
  is described under "Picking up a live grenade" below. `tests/grenade-vehicle-throws.test.mjs`
  covers the saved workflow in the gameplay fixture. It has not been verified
  live in Foundry v14.

### Picking up a live grenade

Classic gives no rule for picking up a live grenade. Sacha decided a house rule
on 2026-12-23 (issue #17), implemented by the `pickUpGrenade` command and
`module/rules/grenade-pickup.mjs`:

- Only a person on foot may pick up a grenade, and only a live timed grenade
  lying on the ground (not in flight, not inside a vehicle) on their scene and
  level.
- Reach is the reach the obstacle pick-up uses (`obstacleInReach`, unchanged):
  the grenade's point must lie strictly inside the 0.75-inch square centred on
  the pedestrian, which is their own quarter-inch square and the eight around
  it. A point on that square's boundary is out of reach. Along an axis this
  reaches 0.375 inch from the pedestrian's centre, and towards a corner about
  0.53 inch. Sacha was earlier told "touching or within a quarter inch"; the
  coordinator chose to reuse the obstacle reach as it is.
- One action covers picking it up and throwing it. There is no roll to pick it
  up. The throw follows every normal on-foot throwing rule: the five-inch range,
  the modifiers, placement without a landing roll in the thrower's own or an
  adjacent square, the landing roll and the firing action.
- The timer it was armed with keeps running. If it runs out while the grenade
  is held, it goes off at the holder's position and the holder takes its full
  effect.

Sacha confirmed five of these choices on December 25, 2026 (#17): a grenade picked
up as its timer runs out goes off in the holder's hands; the holder is hit even in
cover; pick-up reach is the obstacle reach; a timer that runs out in flight brings
the grenade down to go off there; and a holder who has boarded a vehicle has it go
off inside. The choices:

- The pick-up and the throw are one action in one phase, so the grenade is held
  at a timer's end only when the pick-up happens in the phase whose end the
  timer runs out at. Then there is no time left to throw it: it goes off in the
  holder's hands at the end of that phase, and the target entered is not used.
  This differs from Throw grenade out, which in that phase still throws the
  grenade and it comes down where its landing roll puts it.
- "Full effect" means the holder is struck whatever cover they are in. The
  outside blast otherwise skips a pedestrian in safe or peeking cover.
- "At the holder's position" is read when the timer runs out, not at the
  pick-up: if the holder is moved or knocked back during the phase, it goes off
  at their counter then. If the holder has boarded a vehicle meanwhile, it goes
  off inside that vehicle as a grenade dropped inside it ("Grenades dropped
  inside the vehicle" below), so the holder takes it as an occupant. If the
  holder has no counter left on the grenade's scene, it goes off where it was
  picked up and the report says so.
- No one else can pick up a grenade that is already held.
- When the timer runs out during the new flight, the grenade comes down where
  its landing roll puts it and goes off at the end of that phase, as for a
  grenade thrown out of a vehicle.
- The older unwired `evaluateGrenadeRetrieval` helper (above) is not used. Its
  reach and safety assumptions predate this decision.
- `tests/grenade-pickup.test.mjs` covers these through the throw, phase-advance
  and pick-up commands in the gameplay fixture, plus the sheet's rows. It has
  not been verified live in Foundry v14.

### Grenades dropped inside the vehicle

Classic p. 35 says a natural 2 or 3 on a throw from a vehicle drops the grenade
inside, without a mechanical outcome. Sacha decided the outcome on 2026-12-23
(issue #17):

- An impact grenade goes off at once, in the phase it lands.
- A timed grenade goes off inside when its timer runs out, unless an occupant
  grabs it and throws it out first. Throwing it out (`throwOutGrenade`) takes
  one action, with no roll to grab it, and the throw follows every rule of a
  throw from a vehicle: the side arc, the five-inch range, the modifiers, the
  firing action, and a natural 2 or 3 dropping it inside again. The timer it
  was armed with keeps running.
- When it goes off inside, every occupant takes its damage. The vehicle's armor
  gives no protection; personal body armor still protects its wearer.
- For blast-damage payloads, every interior component takes the full damage
  roll. Payloads with no blast damage do no component damage.

Sacha confirmed two readings below on December 25, 2026 (#17): a needle grenade
inside damages the components, and an inside blast reaches the body's weapons,
plants and cargo but not turret weapons or sidecar items. Tear gas inside is
ruled too; see "Tear gas grenades" below. The rest are implementation choices:

- One 1d6 is rolled. Each occupant gets a queued personal hit of the payload's
  personal damage for that roll (`grenadeBlastDamage`, "person"). It goes through
  the ordinary personal-injury path, so body armor and the occupant's own
  protective gear apply and the vehicle's armor never does. Occupants are the
  crew and the attached-sidecar passenger seated in that vehicle, as the
  outside blast counts them aboard.
- The blast-damage payloads are those with a blast profile: fragmentation,
  needles, thermal and smoke-and-fire. Needles do no damage to vehicles outside,
  but a needle grenade inside also damages the components (Sacha's ruling). Smoke, paint, burning oil and the inert
  device do no damage inside and place no cloud or fire field; the GM gets a
  report and resolves any other effect. A thermal or smoke-and-fire payload's
  fire chance inside is likewise left to the GM.
- "Full damage roll" is the 1d6 itself, unscaled. The interior components are
  the item components the existing interior-damage path can damage: the body's
  weapons (every mount but the turret), its power plants and its cargo items.
  Turret weapons sit in the turret and sidecar items are outside the body, so
  neither is reached (Sacha's ruling). Each loses the roll from its DP, and a rocket pod loses
  two rockets per DP, as for any interior hit. The vehicle gets one queued
  interior hit that writes every component in one step of the existing
  pending-hit path, with the same retry markers. Armor, tires and the handling
  check are not involved.
- A thrown-out grenade's new flight lasts the usual five phases from the throw.
  When its timer runs out before then, it comes down where its landing roll
  puts it and goes off at the end of that phase, instead of flying on. A
  one-second timer always runs out in flight this way.
- `tests/grenade-inside-vehicle.test.mjs` covers these through the throw,
  phase-advance and throw-out commands in the gameplay fixture, plus the
  sheet's rows. It has not been verified live in Foundry v14.

### Setting a grenade timer while seated

The `setGrenadeTimer` command now accepts a seated driver, gunner, passenger or
attached-sidecar passenger in an active encounter. Sources and choices:

- Classic p. 34 says setting or changing a grenade's delay takes one second, and
  that any occupant may use a hand weapon in a turn they do not fire a vehicle
  weapon. The seated setting therefore uses the same five-phase operation as the
  on-foot one and spends the shared crew firing action for the turn it starts.
  The grenade is not activated, the previous delay stays until the operation
  completes, and an interruption or a new encounter cancels it.
- While the operation runs, the occupant is busy with personal equipment, so
  they cannot fire vehicle weapons, throw or take other crew actions. A moving
  vehicle must finish the phase's movement first, as for a throw.
- Sacha decided on 2026-12-23 (issue #17) that a driver may set a grenade timer
  in combat: "Setting the timer uses the driver's action for the turn, the same
  as it does for anyone else. The driver gives up firing that turn to do it."
  Until then drivers were refused.
- So the cost is the firing action, not control of the vehicle. The setting
  takes the same five phases as for any occupant. Throughout, the driver stays
  the vehicle's available driver: speed changes, maneuvers, movement, control
  rolls and hazards treat them as at the controls (`operationBlocksDriving`).
  Everything else a pending operation blocks for any occupant (vehicle or hand
  weapon fire, throws, other personal actions) still blocks the driver.
- The exception covers only the grenade-timer operation. Every other personal
  equipment operation keeps the busy-crew rule and leaves the vehicle without
  an available driver until it completes.
- The operation and the firing action are recorded in one actor update, which is
  re-read; an update cancelled by a hook is reported and nothing is claimed.
- `tests/grenade-seated-timer.test.mjs` covers the workflow in the gameplay
  fixture. It has not been verified live in Foundry v14.

### Vehicles crossing a grenade's flight

Classic p. 35 says a thrown grenade striking a large solid obstacle (such as a
car or building) mid-flight bounces `1d - 1` squares, and an impact-fused grenade
goes off at the point of impact. Classic pp. 34–35 give a one-second (five-phase)
flight with the landing roll at touchdown. Sacha confirmed on 2026-12-23
(issue #17) that the one-second flight is five equal phase segments, as built,
since Classic (2014) has five phases a turn. The saved workflow now tracks vehicle
counters across that second instead of only where they stand at touchdown:

- At the end of each phase a grenade is in the air (after that phase's movement
  is final), the encounter records where every other vehicle counter stands
  (`recordGrenadeFlightCounters`). The record for the end of the throw phase
  covers the first fifth of the flight, and so on, so the fifth share uses the
  positions at touchdown. The thrower's own counter is left out, as before.
- At touchdown the landing roll fixes the actual path from the thrower to the
  landing square. Each fifth of that path is checked only against the counters
  recorded for its phase (`grenadeFlightImpacts`, using the existing
  `recordGrenadeFlightObstacles` helper). Walls do not move and are checked along
  the whole path. The earliest contact along the path wins
  (`resolveGrenadeFlightHistory`), and the existing bounce, impact-fuse and
  never-behind-the-thrower handling applies to it.
- Interpretation: Classic does not say how the grenade's position is divided
  across the second. Equal fifths of a straight path, sampled at the end of each
  phase, are an implementation convention. A placed grenade has no flight and is
  checked against counters as they stand when it is placed.
- Gap, not invented: a counter is detected only when one of its edges crosses
  that phase's share of the path. A counter that covers a whole share without an
  edge crossing it in that phase's record does not deflect the grenade, because
  Classic gives no rule for where or how such a grenade would bounce.
- A grenade saved before this change, or one whose scene was unavailable at an
  end of phase, has no record for some shares. Those shares use the counters at
  touchdown (the earlier behaviour), and the landing report lists them.
- Records are validated strictly. A malformed record stops the phase advance
  before anything is applied, and an end of phase that repeats never replaces an
  earlier record for the same share.
- `tests/grenade-flight-obstacles.test.mjs` covers the helpers and the saved
  workflow in the gameplay fixture. It has not been verified live in Foundry v14.

## Remote-controlled mines, December 22, 2026 (Issue #9)

Classic (2014) p. 32 lets mines be set off by remote control, by radio or by
cable. Doing so is a firing action, and the mines go off when the controller
chooses. Mines that can be triggered both by remote control and by contact cost
double. The p. 32 blast itself is unchanged: the mine's tire damage goes to
every tire no more than 1" from the counter's edge, the vehicle over the mines takes
the underbody damage, and the counter is removed.

- **Layers.** The mine and reinforced mine layers each have a remote-only
  variant and a dual-trigger variant (`remoteMine`, `dualMine`,
  `remoteImprovedMine`, `dualImprovedMine`). The weapon records its
  `mineTrigger`.
- **Laying.** A field laid by one of these layers records its trigger and the
  laying vehicle. Placing it works as for any dropped weapon: one vehicle
  update charges the ammunition and firing action, then the counter is placed.
  Once the counter is placed, the encounter records the deployment (field
  UUID, layer, kind and trigger), confirmed by read-back. If that record does
  not save, the GM is told that the field cannot be set off by remote control.
  Only a field matching a recorded deployment can be set off remotely, so
  hazard flags on a hand-made drawing are not enough.
- **Contact.** Crossing a remote-only field never sets it off. Dual fields keep
  the ordinary p. 32 crossing check. Any mine set off by contact (ordinary or dual) rolls all its damage first.
  One save then does three things: it records the field as gone off, puts its
  vehicle hits (each struck tire, and the crossing vehicle's underbody) at the
  head of the queued hits, and queues its burst. The vehicle hits then resolve
  at once, as recorded steps. The crossing vehicle's tire-loss and underbody
  hazards are read at the contact pose.
  - The counter is flagged spent before that save. If the save fails, the
    stored encounter is read back, giving one of three outcomes:
    - Record absent: nothing applies, the flag is cleared and the field
      stays live.
    - Record landed: its hits resolve at phase end and the counter is removed.
    - Record unreadable: the field stays inert until the GM checks the
      encounter. The GM then either lets the queued hits resolve or re-arms
      the counter. An unreadable record is never taken as not saved.
    Remote detonation follows the same rules.
  - Reports and chat never carry a failure's raw text. A removal or
    registration failure gives the reason in the GM's notice only.
  - An interrupted hit, and those after it, resume at phase end, so nothing
    applies twice. The counter is still removed, and the public message keeps
    the GM-only reason out of chat.
  - The field never goes off again, even if its counter cannot be removed (a
    removal that does not read back is reported for the GM). Before removal
    the counter is flagged spent on the drawing itself, so a surviving counter
    stays spent in later encounters too (remote fields as well).
  - Mines set off over a queued hit that has already started stop with nothing
    applied, until the GM resolves that hit. No field recorded as
  gone off goes off again, by contact or by remote control, even if its
  counter is still on the scene.
- **Setting off.** The `detonateMines` command, also on the record sheet, lets
  a crew member of the laying vehicle who is not a passenger set off one of its
  recorded fields on the vehicle's scene, after movement is complete. It runs
  in this order:
  1. Every die is rolled.
  2. The crew member's firing action for the turn is recorded, judged by
     read-back.
  3. One encounter save queues the hits and records the field, by its
     scene-qualified drawing UUID, as gone off. If that save does not land,
     the firing action is given back and the mines stay live.
  4. The counter is removed. If removal fails, the GM is told to remove it.
- **Who the blast reaches.**
  - Each vehicle is hit once, however many of its tokens are in the blast.
  - Its hits carry the heading of its first token that the blast reaches.
  - As for contact mines, the tire damage is wheel damage that wheelguards do
    not intercept, and it brings only tire-loss hazards, not the weapon-hit
    hazard.
  - Pedestrians in the burst radius take the ordinary mine burst, and a vehicle
    over the mines does not shield them.
- **Resolution.** The queued hits resolve at phase end like any other queued
  hit, as recorded steps (component-hits.mjs). A cancelled or failed write
  retries without applying anything twice, and a mine tire hit's record calls
  for no wheelguard die.

Readings Sacha confirmed on December 23, 2026 (Issues #188 and #204):

- Dual-trigger doubling applies to the mines only, which are the layer's
  ammunition; the layer costs the same. Remote-only mines cost the same as
  ordinary mines.
- The underbody damage, which p. 32 gives to the vehicle that set the mines
  off, goes to every vehicle whose counter overlaps the mine counter at
  detonation. Vehicles merely within 1" take only tire damage.
- The remote control has no range limit, and the laying vehicle does not need
  to keep its layer. A destroyed vehicle cannot set off its mines.
- A mine field affects only counters on its own scene level, by contact or by
  remote control (see Road-field levels). A field laid before levels were
  recorded carries none and still reaches every level.

Reading Sacha confirmed on December 25, 2026 (#9, question 8):

- Setting mines off is a firing action, so its damage resolves at phase end
  with weapon fire. Mines that are run over still take effect at once.

Not implemented: choosing radio or cable (p. 32 gives them no different
effect), cutting a control cable, and remote control of fields laid before the
encounter or outside it.

Tests: `tests/remote-mines.test.mjs`.

## Armor type changes, December 23, 2026 (Issue #23, slice A)

Sacha decided on 2026-12-23 that a campaign changes a vehicle's armor type
under Classic p. 49. Our reading of p. 49, checked against the 2014 text:

- A vehicle's armor locations and its armored accessories all use one armor
  type.
- The only exception is one metal type layered over one non-metal type, each
  the same everywhere on the vehicle.
- The non-metal types are normal plastic, fireproof (FP), laser-reflective
  (LR) and LRFP. Metal may be left plain or given an LR finish, which costs
  10% more and weighs nothing extra.
- A cycle's armor is one type, and so is its sidecar's, but an attached
  sidecar may use a different type from its cycle.

The system already records one plastic type for the body (`design.armorType`)
and one for the sidecar (`design.sidecarArmorType`), so the one-type rule is
part of the data. A change is therefore a job on a whole layer. Slice A
(this one) changes the plastic layer:

- **What changes.** The GM chooses the body or the sidecar and a new plastic
  type. Every plastic point of that section is replaced. Metal is untouched.
- **Price.** The new type's per-point price (p. 49 for the body, p. 52's frame
  price for a sidecar) for every point, plus p. 52's 10% on the points beyond
  the original design's. The existing armor quote is used with the new type,
  so returning to the original design's type pays no surcharge on the
  original points.
- **Checks before any money moves.**
  - The new type must differ from the current one.
  - The sidecar must be present and attached.
  - Nothing of that section may be in paid armor stock.
  - For the body, no plastic-armored wheelguards, spoilers or airdams may be
    fitted, since they share the vehicle's type (p. 49). They are salvaged
    first, and new ones of the new type are fitted afterwards.
  - The design must pass with the new type.
  - The mechanic must be able to attempt Medium, and the funds must cover it.
- **One write.** A single funds-ledger update, keyed by the payment's id,
  saves all of this:
  - the section's new type and its recorded type;
  - every facing's plastic points at 0;
  - one paid stock entry per facing for all its points of the new type,
    marked as part of the change (`refit`);
  - each facing's old points in the parts inventory;
  - the original armor plan and the log.

  A retry finds the type already changed and is refused, so it can't charge
  twice.
- **Installation.** The new points go on through the existing paid armor
  installation, facing by facing, three points per successful Medium roll
  (p. 41). The first batch is attempted at once.
- **Mid-refit.** Until every point is on, the section's material is already
  the new type, the unfitted points are in stock, and starting an encounter
  is refused for that vehicle.
- **Old armor** (issue #236). Each facing's old points become one inventory
  entry of the old type, with their damage (current points over full
  points), priced at the old type's per-point price. It can be sold for a
  quarter of that, scaled by the damage, or transferred. It doesn't go on a
  vehicle whose armor is now another type: armor of another type goes on
  only through a type change, which buys new points. Since 2026-12-24 it does
  go back on a vehicle with the same type; see "Taking armor off and
  reinstalling it" below.
- **No longer a free design edit.** After the first build the armor type works
  like the power unit type and the chassis.
  - The build records the body's and the sidecar's types (`armorTypes`), and
    the sheet's armor material select is disabled.
  - Building, starting an encounter and campaign purchases are refused while
    the design's type differs from the recorded one.
  - A vehicle built before the record adopts its design's types at its next
    build or encounter start.
- Additions and removals point by point within the current types are
  unchanged.

**Slice B.** The LR metal finish and the paid change of a built vehicle's
metal finish are described in the next section.

Code: `module/rules/armor-type-change.mjs`, `changeArmorType` in
`module/services/purchases.mjs`. Tests: `tests/armor-type-change.test.mjs`.

## Laser-reflective metal finish, December 23, 2026 (Issue #23, slice B)

Classic p. 49 allows a laser-reflective (LR) finish on metal armor by polishing
and treating it. The finish adds a tenth to the metal's price and nothing to its
weight. p. 48 describes what LR does for plastic: lasers do half damage,
rounded down, and repairs cost twice as much. The rulebook does not say how
the finish acts on metal, which stops damage differently. Sacha decided on
2026-12-23:

- **Effect.** A laser is halved, rounded down, before it meets finished
  metal, so less gets through. The metal still loses 1 point for each 6 on the
  damage dice (5 or 6 for burst weapons), because the dice are unchanged.
- **No stacking.** Finished metal over LR plastic halves a laser once in all,
  not once per layer. Plain metal over LR plastic keeps the existing reading:
  the plastic halves whatever gets past the metal.
- **Repair.** Finished metal repairs at twice plain metal's price, the same
  multiplier LR plastic has over plain plastic. The metal's own finish
  decides this. The earlier reading doubled a metal repair when the plastic
  layer was reflective; that is now fixed.

How the system records it:

- Each section's metal has one finish, following p. 49's rule of one type per
  layer. The body's finish also covers a cycle (`design.metalFinish`). The
  sidecar has its own finish, like its own plastic type
  (`design.sidecarMetalFinish`). Both default to plain.
- The finish is on the record sheet's design choices. After the first build
  it is locked, like the plastic type. Encounter start and armor purchases
  refuse a design whose finish differs from the recorded one. A vehicle built
  before the record adopts its design's finish.
- **Metal finish change.** Sacha decided that a built vehicle's metal changes
  finish, plain to LR or back, on the plastic type change's path. The GM runs
  it from the record sheet, one section at a time (the body, which also covers
  a cycle, or the sidecar):
  - Every metal point of the section is replaced by metal of the new finish at
    its per-point price. The p. 52 retrofit charge applies to points beyond
    the original design's. A metal point counts as original only in the
    original design's finish, so changing back to the original finish refills
    the original slots without the charge.
  - The old metal of each facing goes to the parts inventory with its damage,
    named and priced by its finish. It can be sold or transferred. Like stored
    plastic armor, it goes back on only where the metal has its finish (see
    "Taking armor off and reinstalling it").
  - The charge, the new finish, the cleared metal, the stored metal and the
    paid stock are saved in one ledger update, so a retry cannot charge twice.
    The new metal goes on by the ordinary armor installation, three points per
    Medium roll (p. 41). An encounter cannot start until it is all on.
  - The change is refused while paid armor for the section is in stock, or
    while metal wheelguard armor or metal aerodynamic parts are fitted. Those
    parts share the finish and must be salvaged first.
  - A vehicle's original armor plan now records its metal finish. A plan
    recorded before finishes existed takes the vehicle's current finish, which
    could not have changed without this job.

My implementation readings. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- Metal on armored accessories takes its section's finish, since p. 49 keeps
  every armored part to one type per layer. The tenth is added wherever a
  price is worked out from metal armor points: metal wheelguards, a
  reinforced ram face, a decoy ram face or bumper spikes on a metal-only
  facing, and metal aerodynamic parts. This applies at construction and in
  purchase quotes. Metal wheelguard armor also halves lasers when the finish
  is LR.
- Finished metal worn to 0 points halves nothing, as with absent LR plastic.
- The repair price change applies to wheelguard metal and, since #275, to
  metal on the body's and the sidecar's facings.

Code: `module/rules/metal-finish.mjs`, `penetrateArmor` in
`module/rules/combat.mjs`, and the `layer: "metal"` path of
`armorTypeChangePlan` and `changeArmorType`. Tests:
`tests/metal-finish.test.mjs`, `tests/metal-finish-change.test.mjs`, and the
guard metal repair cases in `tests/gameplay.test.mjs`.

## Spare tires and body fit (Classic 2014 p. 50, #576)

Decided 2026-12-25 under Sacha's direction to implement the recommended reading.

- A stored tire can travel as cargo. Each one aboard consumes one space and
  contributes its own weight and value to construction. The same inventory
  entry holds its damage in storage, aboard and during transfer. Loading
  costs nothing. Unload before selling or transferring. Fitting a carried
  tire consumes that entry and frees its cargo space.
- The two shared sizes are luxury with station wagon, and pickup with camper
  and van. Each other body uses its own size. Size affects fit only. The
  physical size is recorded on removal and follows the tire between stores.
  Older unsized stock can still be fitted locally under the previous matching
  rule. Loading or transferring such a tire records the current vehicle's
  size. Editing a built design cannot change its original body for service.

## Tire type changes and removed parts, December 23, 2026 (Issue #236)

The service procedure follows #236 (2026-12-23). Axle choices extend that decision
under the 2026-12-25 instruction to apply the recommended reading of edge cases.

- **Axles (Classic 2014 p. 50, #578).** A blank rear selection follows the front, including on existing vehicles. On four- and six-wheel cars
  treat all wheels behind the front pair as one group. An odd type or option within either group costs one HC in
  total. A complete set is required for vehicle-wide handling and weather benefits. Any slick exposes the vehicle
  to slippery-surface penalties. Use the actual wheel for cost, weight, DP, spike and debris damage and wear.
  On a Classic jump landing, check each wheel separately. A solid or plastic-core tire skips its own roll.
  For a wheels-down fall, only surviving non-solid tires share the damage. A full solid set stays exempt.
  Fitting a new option from storage checks its publication. Matching replacements can keep an existing option.
  The single-tire service preserves the other positions and their damage. Replacing the last odd tire clears the loss.
- **Tire type change.** A change swaps the selected axle or the whole set.
  The new set costs the new tires' normal price
  (the construction tire table, with p. 50's options) for each selected wheel, with
  no p. 52 retrofit charge, and installs as a Trivial job (p. 41). The GM
  client handles it between encounters. The design must still pass
  with the new tires. The charge, the new set at full DP, the stored old
  tires and the service log are saved in one ledger update, so a retry
  cannot charge twice. Repeating the request is refused ("already has these
  tires"), and a failed roll charges nothing.
- **Old tires.** Each tire still on a wheel becomes its own parts-inventory
  entry with its current damage, in the shape tire salvage already stores.
  It can be transferred, sold or installed like any stored tire. A missing
  tire has nothing to store, though its wheel still gets a new tire. A stored
  tire must fit the body size. A different type may be fitted to a single car wheel.
- **Every removal path stores the old part.** Audit of the existing paths:
  - Tire and power-unit replacement need the old part salvaged first, and
    salvage already stores it with its damage.
  - Disposable replacement already stores the spent part.
  - An armor purchase adds points and discards nothing.
  - The tire type change was the remaining gap and now stores the old tires.

My implementation readings. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- A wheel the GM has not yet recorded as replaced (a lost wheel) blocks the
  change.
- Radial and off-road tires cannot be combined, as in construction.

**The free Remove button (decided by Sacha, 2026-12-23).** The earlier open
question was whether Remove on an initialized vehicle should store the part.
Sacha decided instead to restrict who may use it:

- Before a vehicle's first build, Remove is unchanged. It is a design tool for
  anyone who may edit the vehicle.
- After the first build, only the GM may use Remove, as a correction tool. It
  still deletes the part outright, so nothing goes to the parts inventory.
- Players take parts off a built vehicle with the maintenance salvage action.
  Its roll stores the part in the parts inventory.

The service enforces this, not just the sheet. A player's Remove request on a
built vehicle is refused with a message that points to salvage. The sheet
hides the button from anyone who may not use it. "First build" uses the same
marker as the other first-build locks, the vehicle's `initialized` flag.

Tests: `tests/tire-change.test.mjs`, `tests/remove-after-build.test.mjs`.

**Tire lock and Add to design after the first build (issue #23).** The
closing audit for #23 found two free routes around the paid modifications.
The orchestrator ruled that both follow from rulings Sacha has already made.

- **Tire lock.** This follows the power unit (#237) and sidecar (#242) locks.
  - The first build records the tire type and tire options (steelbelted,
    radial, off-road, fireproof) in `installedTires` (`builtTires`,
    `module/rules/tire-change.mjs`).
  - After that, a rebuild, an encounter start or a campaign purchase is
    refused while the design's tires differ from the record.
  - The paid tire type change updates the record in the same ledger write as
    the new set.
  - A same-type tire salvage or replacement is not a change, so it works as
    before.
  - Tire salvage and replacement are refused while the design's tires differ
    from the record, because a replacement fits the design's type.
  - A vehicle built before the record takes its current tires as the built
    ones at its next build or encounter start.
  - The sheet shows the tire choices as locked after the first build.
- **Add to design.** This matches Sacha's Remove ruling above.
  - Before the first build, anyone who may edit the vehicle can add
    equipment outright.
  - After it, only the GM can, as a correction tool.
  - A player's request is refused on the server, with a message that points
    to the paid campaign purchase. The sheet hides the button from them.

Tests: `tests/tire-lock.test.mjs`.

**Body, wheel count and reversed-trike lock (issue #23).** Sacha ruled on
2026-12-24 that the body, the wheel count and the reversed-trike layout lock
after the first build, like the chassis and suspension. The rule basis:
- p. 52 fixes the chassis and suspension from the original design.
- p. 49 prices a six-wheeled chassis, and p. 54 prices the reversed trike as
  an addition to the chassis price. Both are treated as chassis choices.
- Changing the body means building a different vehicle. This is Sacha's
  ruling.

The values sit in the existing `originalConstruction` record, under
`bodyRecorded`, `body`, `wheels` and `reversed` (`builtBody` and
`BODY_LOCKED`, `module/rules/construction.mjs`). The recorded wheel count is
the design's own, or its body family's default.

The lock mirrors the chassis lock exactly:
- The sheet disables the body, wheels and reversed controls once the
  construction is recorded.
- Every rebuild, encounter start and campaign purchase refuses a changed
  design. This holds for players and the GM alike. As with the chassis, the
  GM has no bypass, so a direct edit of the document must be set back before
  the next rebuild.

Before the first build, all three are free design choices. A record from
before this lock takes the current values as the built ones at the next build
or encounter start, as the sidecar record did (#242). Tests:
`tests/body-lock.test.mjs`.

## Record locks after the first build, December 24, 2026 (Issue #23)

**Sacha's rulings (2026-12-24).** A campaign runs in phases: design, build,
fight, repair and refit, then fight again. Sacha: "Armor and components can be
changed after build phase, car structural components can generally not be
changed after the design phase (chassis, axels, body)." For the four routes
that the #23 close-out audit found still open, Sacha ruled:
- **Armor points.** After the first build, a player can't type in new armor
  values. Points are added through the paid armor purchase. Combat damage and
  repairs work as before. The server keeps a record of the points built and
  paid for, and refuses a rebuild or encounter start that goes over it. This
  includes the sidecar's armor.
- **A part's own stats.** These are GM-only after the first build: cost,
  weight, durability, damage, to-hit, range, ammunition cost and weight,
  power per shot, the property checkboxes, and a spoiler's or airdam's armor
  material. The server enforces this and the sheet disables the fields,
  matching #243 and #252. The system's own writes still go through: damage,
  ammunition, repairs and purchases.
- **Movement and power.** Fields calculated from the design are shown
  read-only. A manual correction to live state is GM-only after the first
  build.
- **Sidecar side.** Left or right locks with the sidecar's frame and
  suspension.

A vehicle that is already built takes its current values as the built ones.

**How it works.**
- **The armor record.** `system.installedArmor` holds plastic and metal points
  per facing for the body and the sidecar (`armorRecord` and `builtArmor`,
  `module/rules/record-locks.mjs`).
  - The first build records the points. After that, every build and
    encounter start refuses a design whose maximum points exceed the record
    in any cell (`ARMOR_EXCEEDS_RECORD`). This holds for the GM too. A
    rebuild with fewer points lowers the record.
  - Current points (damage and repair) aren't recorded, so combat and the
    repair service work as before.
  - In the same write as the points, the paid armor installation raises the
    record, the armor type change zeros the replaced facings, and the sidecar
    removal and the paid sidecar fitting move the sidecar's record.
  - A vehicle built before the record adopts its current points at its next
    build or encounter start.
  - Every campaign purchase and installation, the armor type change and the
    sidecar removal refuse to start while the armor is over its record. This
    stops typed-in points from being recorded by the next paid installation,
    or stored as inventory. A cycle's sidecar armor counts only while it has
    a sidecar.
- **Field classification** for the record and resources panel
  (`module/rules/record-locks.mjs`):
  - Calculated from the design at each build: handling class, acceleration,
    top speed and power capacity (`power.max`). The build already computes
    these (`module/services/gameplay.mjs`), so no new formula was needed. The
    sheet shows them read-only to everyone, the GM included, because the next
    build overwrites them.
  - Live state: speed, handling, current power, and each facing's current
    plastic and metal points. These are GM-only by hand after the first
    build. The game's own commands change them.
  - Armor maximums are the paid-for points covered by the armor record.
    They are GM-only by hand after the first build.
- **The sidecar side.** This is recorded in `originalConstruction` as
  `sidecarSideRecorded` and `sidecarSide` (`builtSidecarSide`,
  `module/rules/construction.mjs`). A changed side is refused with
  `SIDECAR_LOCKED`, which applies to the frame and suspension. A record
  from before this lock adopts the current side. A sidecar removal records
  no side, and the paid fitting records the fitted one.

**My implementation choices (not Sacha's words).** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- **Where the locks are enforced.** Foundry has no server-side system code.
  Three things enforce the locks:
  - The GM-side rebuild and encounter-start checks, which are
    authoritative for armor and the sidecar side.
  - Pre-save hooks (`preUpdateActor` and `preUpdateItem`,
    `module/services/record-locks.mjs`). These refuse a non-GM's direct edit
    of the locked fields. They follow the trusted-hook model and the edge-wall
    precedent in `docs/architecture.md`.
  - The sheet, which disables the same fields.

  System commands run on the active GM, so the hooks don't block them.

  The vehicle hook also refuses a non-GM's changes to the build and service
  records, and to the flag marking the first build. These are the
  construction, power unit, armor type, armor, tire, weapon and armor
  originals, and the service ledger. It also refuses a non-GM's changes to
  parts made through the vehicle's own update (`items`). It reads Foundry's
  replace and delete key prefixes (`==` and `-=`), and a
  non-recursive update, as changes to the whole subtree they replace or
  delete. Both hooks use this reading.
- **Adding or removing a part directly.** The `preCreateItem` and
  `preDeleteItem` hooks stop a player creating or deleting a built vehicle's
  part directly, for example by dropping an item on the sheet. This extends
  the #252 Add-to-design and Remove rulings to that route.
- **Extra part stats locked.** Beyond Sacha's list, these part stats are also
  GM-only by hand after the first build: spaces, quantity, mount, location,
  kind, repair class, capacity, burst radius, rocket count, fire modifier,
  burn duration, link, and current ammunition and durability. Each one is a
  design value or live state that the game's own commands change.
- **How the GM adds armor.** The GM gets no typed-in exception for adding
  armor. Adding points goes through the paid purchase for everyone, as the
  chassis lock has no GM bypass. A GM can still lower the points by hand,
  which lowers the record at the next rebuild.

Tests: `tests/record-locks.test.mjs`.

## Taking armor off and reinstalling it, December 24, 2026 (Issue #23)

**Sacha's ruling (2026-12-24).** Armor can be changed after the build phase. A
built vehicle's points come off into the parts inventory with their damage,
as issue #236 stores removed parts. They sell for half of their price less the
shop price of patching their missing points (Classic p. 52; this replaced the
quarter price of #236 on 2026-12-25, Q166). Stored armor reuses #241's stored armor entry. The
earlier refusal to install stored armor was our own choice, not one of
Sacha's rulings: it guarded against armor of another type going on outside a
type change. So stored armor now goes back on a vehicle with the same armor
type.

**Rule basis.** Classic p. 41, in our words:
- Salvaging a part takes that part's repair roll.
- Installing a part takes the same roll.
- Patching armor is a Medium job, and each successful armor roll works three
  points.

So both directions are Medium, up to three points per successful roll
(`module/rules/armor-removal.mjs`).

**How it works.**
- **Taking armor off.** The vehicle's owner or the GM runs it from the paid
  armor controls (owners since 2026-12-24), using the
  facing, layer and points chosen there, with the mechanic and tools of the
  campaign service. Each roll takes up to three of the requested points off one
  facing's plastic or metal layer, on the body or the attached sidecar.
  - One ledger write saves all of the following, so a point is never both on
    the vehicle and in storage:
    - the roll's result;
    - the lowered points;
    - the lowered cell of the record of armor built and paid for
      (`installedArmor`, #23);
    - the inventory entry.
  - The entry is `Stored <type> armor (<facing>, <n> points)`. Its
    durability is its intact points over its points. It is priced at the
    layer's per-point price; a sale pays half of that less the patching price
    of its missing points (Classic p. 52).
  - It is refused in these cases:
    - before the first build, when armor is still a design choice;
    - for a non-GM who doesn't own both the vehicle and the mechanic;
    - on a layer with no points;
    - while the armor is over its record;
    - while the design's body, sidecar frame, armor type or metal finish
      differs from the built one, because an edited design would price the
      points as something they are not.

    Reinstalling is refused in the same cases. Reinstalling is also refused
    before the first build, when the build will record whatever armor is on.
  - A failed roll spends the time and moves nothing.
- **Reinstalling.** Install selected stored part puts stored armor back on
  the facing it came from, up to three points per successful Medium roll. One
  ledger write saves all of the following, so stored points can't be
  duplicated or turned into unpaid ones:
  - the raised points;
  - the raised record cell;
  - the smaller or removed inventory entry.

  A failed roll keeps the entry. The design must pass with the added points
  before the roll. The check is repeated after the roll.
- **Points taken off can't be typed back in.** The record went down with
  them, so a rebuild or encounter start over it is refused.

**My choices.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- **Which points come off a damaged facing.** Intact points come off first,
  and the facing keeps its damage. A destroyed point is armor that is already
  gone, so there is nothing to take off. When more points are taken than are
  intact, the rest are holes. They leave the facing's count and are stored as
  damage. Example: taking 3 from a facing at 1 of 4 leaves it at 0 of 1 and
  stores 1 of 3.
- **Damaged stored armor goes on damaged.** Its intact points go on first,
  then its holes, which raise the facing's maximum but not its current
  points. The repair service then patches them as usual.
- **Where stored armor fits.** Stored armor needs:
  - the same plastic type, or metal of the same finish (p. 49: one type per
    layer);
  - the same body, or the same sidecar frame, because a point's price and
    weight follow the body or frame it was made for;
  - the facing it came from.

  It may go on another vehicle that meets these, after a transfer.
- **One roll per command.** Each command is one roll of up to three points.
  The GM repeats it for more points. The report says how many requested
  points are still on.

**Follow-ups to the #256 review (P3s).**
- Every inventory service also refuses to start while the armor is over its
  record.
- Comments explain two choices:
  - an installation sets the record cell to the facing's new points;
  - a type change zeros every facing of the layer, because the facings it
    changes are the ones with points.
- The sheet's part-stat checkboxes and the vehicle's locked fields were
  already disabled for a player (`resourcesLocked` and
  `recordFieldLocked`). An audit found no player-side direct item updates.

Code: `module/rules/armor-removal.mjs` and `module/services/armor-removal.mjs`.
Tests: `tests/armor-removal.test.mjs`.

## Players run refit on their own cars, December 24, 2026 (Issue #23)

**Sacha's ruling (2026-12-24, recorded on #23).** "Players run refit on their
own cars. They can buy, install, take off, sell and repair between fights. The
GM's client still checks every rule, makes the rolls and moves the money, so
nothing is free. A GM needs to be connected. Corrections and free edits stay
GM-only."

**How it works.**
- **One shared check** (`module/rules/refit-access.mjs`): the requester is a
  GM or owns the vehicle. It opens these, which were GM-only before:
  - every campaign purchase (`purchaseContext`): weapons, accessories,
    magazines, power units, sidecar frames, suspension kits and armor;
  - the paid armor installation;
  - the armor type and metal finish changes, and the tire type change;
  - every service operation (`performService`): repair, jury-rig, salvage,
    reload, launcher replacement, installing a stored part, tire salvage and
    replacement, transfers, sidecar removal and taking armor off;
  - sales from the parts inventory.
- **Who the requester is.** The requester is the authenticated user Foundry
  names: the chat command's creator, or the GM query's sender. It is never a
  payload field.
- **Where the work runs.** Unchanged: on the active GM's client, through the
  one command queue, and between encounters only. Prices, difficulties, rolls
  and results come from the GM's side. The payload only chooses what to do,
  for example the preset, facing, points or target. Each choice is checked
  against the vehicle as it is.
- **A GM must be connected.** Without one, a request is refused with a
  message saying why, and the sheet's campaign service panel says so too.
- **GM-only still:** these are corrections, free grants or the GM's
  judgement:
  - service funds adjustments;
  - clearing a stuck transfer;
  - adjudicating a lost wheel;
  - departure mass;
  - Add to design and Remove after the first build;
  - clearing a drowned power unit. Classic p. 24: after leaving
    the water, the unit dries out and works again in 1d hours. Clearing it
    records the GM's judgement that this has happened, with no roll, cost or
    service time, so it stays a GM grant rather than refit work.

**Garage work (Sacha's ruling, 2026-12-24, question 55).** Classic p. 41 gives
a mechanic working in a regular garage +2 to the roll. Sacha chose: "Players
can choose it themselves, and the chat report shows it."
- Whoever may ask for the job may choose garage tools: the vehicle's owner or
  the GM. The sheet's tools selector offers "Garage (+2)" to everyone who sees
  the campaign service panel, and the readiness explanations
  (`module/rules/purchase-readiness.mjs`, `module/rules/service-readiness.mjs`)
  no longer refuse it.
- Every job done with garage tools ends its chat report with "Garage tools
  were used (+2 to the mechanic's roll), chosen by <user>", for players and
  the GM alike. The line is added in one place, the command dispatcher
  (`execute` in `module/services/gameplay.mjs`, `garageToolsNote` in
  `module/rules/refit-access.mjs`), so it covers chat commands and the GM
  query purchases (armor, paid armor installation, power units, sidecar
  frames, suspension kits, tire type changes). It covers every route that
  puts a mechanic to work: each service operation except a stock transfer,
  which uses no mechanic, every purchase, and the armor type and tire type
  changes.
- Who may do what is otherwise unchanged: a non-owner is still refused, and a
  player's mechanic must still be their own character.
- The line is added only when the job's mechanic roll was made. Finishing an
  interrupted job from its saved roll, a purchase whose installation stopped
  before its roll, and a refused request don't name the tools. Commands run
  one at a time on the GM's queue, so the rolls counted are that job's.

**Defaults and choices (the orchestrator's and ours, not Sacha's rulings).**
- **A player's mechanic must be one of their own characters.** The GM may use
  anyone. The mechanic's tools come from that character and any portable
  shop from the vehicle, so no other document in the payload is used.
- **Both cars in a transfer must be owned by the player.** The transfer
  already required an owned destination.
- **Service records can't be hand-edited by players.** A player can't edit
  service funds, the funds ledger or the parts inventory, including a stored
  part's price, by hand. This holds before the first build as well as after
  it, and is enforced in the pre-save hook (`LOCKED_SERVICE`,
  `module/rules/record-locks.mjs`). As with #256's locks, that hook runs on
  the player's own client. Foundry runs no system code on its server, so the
  hook is a trusted-client check; the GM's work and checks stay
  authoritative.
- **Taking armor off runs the design check.** It now checks the design
  before and after the roll, so a removal can't leave a vehicle that won't
  build. The follow-up below narrows this to errors the removal adds.

Tests: `tests/player-refit.test.mjs`, and the earlier player refusals in the
purchase, service and sale tests, which now check a non-owner instead.

### Follow-up: new copies, imports, removal checks and the sheet (Issue #23)

These are the orchestrator's requests and our choices, not new rulings from
Sacha. (Garage work was GM-only here until Sacha's ruling on question 55,
recorded above.)

- **New vehicles start with an empty service record.** When a player who may
  create actors makes a vehicle (a compendium import, a duplicate or a plain
  create), its service funds, ledger, refit time, history, parts inventory,
  stored armor and pending replacements are cleared, with a notice. The rest
  of the vehicle is kept. Clearing was chosen over refusing so an honest
  player can still import or copy a car. The GM's creations, and the system's
  own (the practice scene, which is GM-only), keep their service record.
- **Import Data keeps the vehicle's own service.** Foundry's Import Data into
  an existing actor saves with `noHook`, so the `preUpdateActor` lock never
  saw it. For a player, the imported service is set back to the vehicle's
  current one, with a notice, and the other locks then apply: a vehicle that
  isn't built takes the rest of the import, and a built one refuses it as a
  record change, as an ordinary edit would be refused. Any other way of
  replacing the whole system is still refused by `LOCKED_SERVICE`.
- **Where this runs.** Both rules are in `VehicleData._preCreate` and
  `_preUpdate` (`module/data-models/records.mjs`, with the helpers in
  `module/rules/record-locks.mjs` and `module/services/record-locks.mjs`).
  Foundry calls these on every create and update, with or without `noHook`.
  They still run on the client making the change, so they are trusted-client
  checks like the other locks: a modified client can skip them. The GM's
  commands and checks stay authoritative.
- **Taking armor off a vehicle that already fails the design.** The removal
  is refused only for design errors it would add, compared by message with
  the vehicle's current errors. Taking armor off an overloaded vehicle, for
  example, is allowed and may be what fixes it.
- **The sheet's explanations use the services' own check.** The purchase and
  service readiness mirrors call `refitRefusal`, so they can't drift from
  the services.
- **The no-GM notice follows GMs.** Open vehicle sheets re-render when a user
  connects or disconnects, or a role changes, if the notice they show is out
  of date.

Tests: `tests/refit-followups.test.mjs`. It includes a test of the owner's
prepared sheet context (`_prepareContext`) under the gameplay fixture.
Handlebars isn't a project dependency, so the template itself is still checked
by pattern rather than rendered.

**Limit: a copied car can feed its parts to the original.** This came up in
#261's review and is not closed. Clearing a new copy's service record keeps
the rest of the vehicle, including its fitted parts and armor. So a player
who may create actors can copy a car they own, take the copy's parts off
through the ordinary refit services and transfer them to the original car, or
sell them to build up the copy's funds. Each step still takes the GM's rolls and the
normal service time, and a sale credits only the copy's own funds, but the
parts themselves are duplicated. By default only Assistant GMs and GMs may
create actors (Foundry's "Create New Actors" permission, `ACTOR_CREATE` in
Foundry's `common/constants.mjs`). A GM who grants it to players should watch
for this. A complete fix would need a record of which vehicle each part was
built or bought on. No such record exists, and none is planned in #23.

## Paid modifications close-out audit, December 24, 2026 (Issue #23)

Issue #23 extends paid campaign modifications beyond weapons to the other
part categories, after checking each one's installation roll (Classic p. 41)
and how its original fitting is recorded. This section is the completion
record. The sections it points to hold the rules and readings.

**Built, with the merged PRs.**
- **Rules for quotes and installation** (#88): checks against the original
  profile, armor and part quotes, installation procedures, and paid stock
  kept after a failed installation.
- **Accessories** (#100, #220, #224): verified installation rolls, the
  original accessory record and the retrofit charge waiver. Sacha's
  salvage-difficulty rule covers parts with no repair difficulty, and
  computers install at Medium. Smart links install at Easy, as weapon links.
  Integral roll frames stay refused, because they can't be retrofitted.
- **Armor** (#112, #222): body and sidecar armor points, priced by facing and
  layer, installed three points per Medium roll, with the original armor
  record.
- **Resumable writes on the GM queue** (#202): part installation and
  inventory transfers, with purchase receipts.
- **Other paid parts**:
  - bumper spikes and decoy ram faces (#226);
  - a replacement power unit (#227) and a unit of another type (#237);
  - extra magazines and the magazine selector (#233);
  - weapons and accessories mounted on the sidecar (#234).
- **Paid changes to built choices**:
  - plastic armor type (#241) and metal finish (#246, #250);
  - a sidecar frame bought and fitted (#242), removed into the parts
    inventory and refitted (#248), and sold whole (#249);
  - cycle and sidecar suspension (#244, a house rule);
  - tire type (#240 under #236).
- **Locks after the first build**, so changes go through the paid services:
  - tire type and options, and Add to design (#252);
  - body, wheel count and reversed-trike layout (#254);
  - armor points, part stats, movement and power fields, and the sidecar
    side (#256);
  - Remove (#243 under #236).
- **Taking armor off** into the parts inventory and reinstalling it (#257).
- **Who runs refit**: players run refit on their own cars (#259), with the
  follow-ups for new copies and imports (#261), and choose garage tools
  themselves (#273).

**Sacha's rulings** (dated in the sections above): installation at the
salvage difficulty and computers at Medium; smart links at Easy; spike and
decoy pricing; power units arriving fully charged, of the same or another
type; the plastic armor type change; the laser-reflective finish answers; the
sidecar frame, its removal and its lock; the original armor record taken from
installed armor; the four first-build lock rulings; the body, wheel and trike
lock; taking armor off; players running refit; and garage work.

**House rule.** Cycle and sidecar suspension upgrades depart from Classic
p. 52 by Sacha's approval (2026-12-23). Car and trike suspensions stay as
built.

**Our readings and choices.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
Each is listed where it is
used:
- the sidecar frame's price, original-fitting comparison and sale;
- the sidecar removal readings (jettison joining, links, list price, the empty
  frame's sale), and the stored sidecar's sale as the sum of its pieces;
- the metal finish readings (armored accessories, worn finished metal);
- the tire type change readings (a lost wheel blocks it; radial and off-road
  don't combine);
- where the record locks are enforced;
- how armor comes off and goes back on;
- the player refit defaults (the mechanic is the player's own, both cars in a
  transfer are theirs, service records aren't hand-edited);
- the follow-ups for new copies, imports and the removal check;
- the garage line's wording and its tie to the mechanic's roll.

**Limits.**
- The copied-car limit above.
- The pre-save locks run on the editing client. Foundry runs no system code
  on its server, so a modified client can skip them. The GM's commands stay
  authoritative.
- An item created and then deleted by native edits before its installation
  entry is released is created again on resume. One receipt can back entries
  duplicated by native edits or imports (#202).
- Metal armor on a facing has no repair job yet. Only wheelguard metal can be
  repaired. This is repair work rather than a paid modification.
- The template is checked by pattern, not rendered, because Handlebars isn't
  a project dependency.

**Checks.** The repository checks and the full test suite passed on every
merged PR. Results are in each PR.

**Not checked in live Foundry.** Only the December 3 weapon purchase was run
live (see [live verification](live-verification.md)). Nothing since then has been:
- the GM query round trip and its report card;
- the purchase, change, removal, sale and installation sheet controls for
  accessories, armor, magazines, power units, sidecars, suspension, tires, armor
  type and metal finish;
- the stuck-transfer button;
- an owner running refit with a connected GM, and the no-GM notice;
- the first-build locks in a real client;
- clearing the service record on new copies and imports;
- the garage option and its chat line.

## Repairing facing metal and sidecar armor, December 24, 2026 (Issue #275)

The #23 close-out audit found that metal on a vehicle's facings had no repair
job, and neither layer of a sidecar's armor did. Classic 2014, in our words:
- **Job (p. 41).** Rewelding or patching armor is Medium. Each successful roll
  restores 3 armor points, and each attempt takes the mechanic's usual time
  (an hour, or 30 minutes at Mechanic +3).
- **Price (p. 52).** Armor damage is repaired at $50 a point times the
  armor's cost modifier. A third comes off the price when the vehicle's own
  mechanic does the work, as every service repair here assumes.
- **Modifiers.** Plastic uses its repair multiplier (p. 48): fireproof and
  laser-reflective twice, the combined type four times. Metal uses the
  existing metal repair multiplier of 2.5 (the reading recorded for wheelguard
  metal), doubled for a laser-reflective finish (Sacha, 2026-12-23, #246),
  using the finish of the section the metal is on.
- **What a repair restores (p. 49).** Metal loses a point for each 6 on the
  damage dice, so its current points drop while its installed points stay.
  A repair raises current points toward the installed points and never above
  them.

How it works:
- **Targets.** `armor:<facing>:metal` for body metal, and
  `sidecar:<facing>` and `sidecar:<facing>:metal` for an attached sidecar.
  Body plastic keeps `armor:<facing>`. Each layer is its own job, as for
  wheelguards. The sheet's service list offers each layer that has armor
  installed (`repairableArmorTargets`). The pure check is `facingArmorRepair` in
  `module/rules/armor-repair.mjs`. The service and the readiness explanation
  both use it.
- **The armor record bounds a repair** (`installedArmor`, #256). A repair
  is refused while a facing's installed points are above the record, for
  either layer and either section. Metal also needs the record itself. A
  vehicle with no record yet, because it was never built or was built before
  the record existed, can't show its metal was built or bought, so its metal
  repair is refused. The message says to rebuild or start an encounter, which
  takes the record, and the sheet's explanation shows that step as its
  remedy. Plastic repair keeps working without a record, as it did before.
- **Body plastic repair can now be refused.** Before #275, patching body
  plastic didn't look at the armor record. Now, like every facing repair, it
  is refused while that facing's installed plastic points are above the
  record, for example points a player typed in. Setting the armor back to the
  points built and paid for clears it.
- **Everything else is the existing armor repair.** The funds are checked
  before the roll, a failed roll records time without charging, and a
  success saves the points, the log and the payment in one update on the
  GM's queue. Owners and the GM may ask (#259), and any tools may be used,
  garage tools included (#273). A detached sidecar's armor is refused until
  the sidecar is attached again.

Readings, not rulings:
- Metal worn to 0 points can be rewelded, as plastic at 0 can be patched.
- The sidecar's repair price is the same flat $50 a point as the body's. Page
  52 gives a flat price per hit, not one tied to the frame's armor cost.

Tests: `tests/armor-repair.test.mjs`. They include the sheet's target list,
and a sidecar frame and sidecar armor bought after the build. Those purchases
raise the armor record, so that armor can be repaired. Not yet checked in live
Foundry.

## Concussion grenades, December 24, 2026 (Issue #19, slice 1)

Classic (2014) p. 35. A concussion grenade injures anyone on foot
or exposed on a cycle within 1" for 1 point, and every person within 2" rolls
1d6 on its effect table: unconsciousness of 10 minutes, 1 minute or 10
seconds, followed by stunning (no vehicle or weapon controls) for an extra 2
minutes, 30 seconds or 10 seconds; 7 or more has no effect. Occupants behind
intact vehicle armor are safe. Any intervening wall, building or similar solid
barrier adds 5 to the roll; a doorway, a window or breached armor between adds 3. Code:
`module/rules/concussion-grenade.mjs` (`concussionExposure`,
`concussionOutcome`, using the reviewed `concussionEffects` table) and
`concussion` in `module/services/grenades.mjs`. The concussion charge preset
($40, 1 GE) and the grenade launcher now accept it; flash, tear gas and foam
stay gated. Cover follows Sacha's December 24 rulings below.

Applied automatically:
- **People on foot** within 2" of the blast, measured to their quarter-inch
  square on the blast's level, as for other grenades. A wall or vehicle counter
  between (the same line check as blast shielding, from the bounce point after
  a bounce) or the GM's "safe" cover is a solid object: +5 to the roll and no
  1-point injury (p. 28's covered pedestrians). The grenade's holder has no
  cover against it, whatever the GM marked.
- **Exposed cycle riders** (the same rider records as #110's flechette rule),
  measured to the cycle's counter, with the same line check.
- **Occupants of other vehicles**: safe when the vehicle's armor on the side
  facing the blast (the side blast damage takes) has points left; +3 to the
  roll and no 1-point injury when it is down to 0.
- **An attached sidecar's passenger**: as an occupant, behind the sidecar's own
  armor on that side.
- **Openings and the GM's marks**: +3 when the line to the blast crosses an
  open door or a window, or the GM has marked the person "peeking"; nothing
  for "rubble".
- **A concussion grenade going off inside a vehicle** (p. 35's natural 2 or 3,
  Sacha's ruling of December 23, 2026): every occupant takes its personal damage,
  1 point (body armor counts), and rolls with no cover.

Reported for the GM instead (never treated as immunity):
- an occupant whose armor on the side the blast hits can't be read;
- a cycle occupant who is neither a rider nor the attached sidecar's
  passenger (no current crew record produces one; the guard stays so an
  unexpected record is never treated as safe).

Sacha's rulings, December 24, 2026 (Q1 and Q2 on #19, follow-up slice):
- **Q1, "side facing the blast, sidecar armor protects":** the armor on the
  side the blast hits is what counts, breached when it is down to 0 (+3 to the
  roll). A sidecar passenger is treated the same way, using the sidecar's own
  armor.
- **Q2, "+3 for doors, windows and peeking, nothing for rubble":** an open door
  on the map between the person and the blast, a window (a map wall that
  blocks movement but can be seen through), or the GM's "peeking" mark gives
  +3; the GM's "rubble" mark gives nothing.
- Unchanged: a solid wall or vehicle between, or the GM's "safe" mark, gives +5.

The coordinator's readings (not Sacha's words). *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- Bonuses don't add up; the best single one applies. A solid object anywhere on
  the line gives +5 even if an open door or window is on it too.
- "Nothing for rubble" means the GM's rubble mark gives +0. A wall or door on
  the line still counts for that person. (The coordinator also read standing in
  a rubble Region as +0; the concussion code reads no Regions for cover, so
  that needs no code.)
- Armor that can't be read stays reported to the GM.

Implementation choices for the follow-up slice. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- **Whether +3 cover stops the 1-point injury** is not settled by the ruling.
  The book gives the 1 point only to people on foot or exposed on a cycle within
  1 inch, and applies the modifiers to the effect roll. The code keeps
  the recorded burst-shielding readings: an occupant behind breached armor is
  not an exposed pedestrian or cyclist, so no injury; a window is a wall that
  stops movement and shields bursts like any other wall line (p. 28), so no
  injury; the GM's "peeking" mark is covered for bursts (p. 28's covered
  pedestrians), so no injury; an open door shields nothing, so a person within
  1" through a doorway takes the 1 point.
- **Which map walls are windows** (Foundry 14.371's wall sense types): a wall
  that blocks movement is a window when its sight is None or Limited, or
  Proximity or Distance with a sight threshold set (sight passes inside or
  beyond that distance). It is solid when its sight is Normal, or Proximity or
  Distance with no threshold (Foundry then blocks sight as Normal). An open
  door is an opening; a closed door is solid unless its sight is see-through
  as above.

Implementation choices:
- Each exposed person rolls their own die ("Victim" on the table).
- The roll is made when the grenade goes off, and saved with the queued hits.
  The 1 point is an ordinary personal hit. The effect clocks are a separate
  queued hit, written by the active GM in one update carrying the hit's marker,
  so a retried phase end never applies them twice. Clocks combine with any
  already running by keeping the longer.
- Grenade hits are always resolved before the phase end's clock tick, so the
  clocks get one extra phase (`phaseOffset` 1) and run their full length from
  the next phase. An impact grenade that goes off at the start of a phase is
  resolved at that phase's end, like the other hits of that phase.
- Clocks that outlast the encounter are elapsed by the GM between encounters,
  as for manually applied effects.

Tests: `tests/concussion-grenade.test.mjs`.

## Flash grenades, December 24, 2026 (Issue #19, slice 2)

Classic (2014) p. 36, with the searchlight blindness of p. 59. At night, a flash
grenade blinds every person within 2" who has a line of sight to it, for 1
second, or 2 with light-intensifier goggles. People with no line of sight are
immune, and smoke and paint block the line. A flash does nothing in daylight.
Code: `module/rules/flash-grenade.mjs` (`flashExposure`, using the reviewed
`flashEffects` durations), `flash` in `module/services/grenades.mjs` and
`sightPenalty` in `module/rules/personal-effects.mjs`. The flash charge
preset ($150, 1 GE) and the grenade launcher now accept it.

Sacha's ruling, December 24, 2026 (Q3 on #19): "people inside cars are affected
too, works like a searchlight". As put to Sacha: anyone in a car with a clear
line to the grenade is blinded through the windows, at -10 to fire, and a
blinded driver's maneuvers are D3 harder.

The coordinator's readings (not Sacha's words). *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- Everyone within 2" is covered: pedestrians, exposed riders, sidecar
  passengers and enclosed occupants. People aboard a vehicle are measured and
  traced to its counter, as for concussion, and share its line: one counter
  cannot tell one seat from another.
- A see-through wall or an open door does not block the line; solid walls and
  vehicle counters do. The GM's "safe" mark has no line; "peeking" and rubble
  have one unless a wall blocks it.
- Unlike a searchlight, a flash also blinds people on foot, so the -10 applies to
  their hand weapons, tripod weapons and throws too. A person blinded both by a
  flash and by a searchlight takes the -10 once.
- A flash going off inside a vehicle blinds everyone in it at night and nobody
  outside.
- "Night" is the encounter's night combat setting, the one the darkness penalty
  uses.

Implementation choices:
- Walls are classified as for concussion: see-through when sight is None or
  Limited, or Proximity or Distance with a sight threshold; solid otherwise.
- The cloud check traces from the blast, on the floor of the grenade's own
  level, to a person's eyes: 5 ft above their counter for someone on foot, half
  the vehicle's height for people aboard. Any length of smoke or paint on that
  line blocks it, the smoke a burnt-out oil fire leaves included; burning oil
  does not.
- Automatic fire keeps exactly what the searchlight rules give it (no blinded
  penalty), whatever the gunner's own blindness.
- The holder of a live flash grenade always has a line to it.
- "Light-intensifier goggles" are the worn night-enhancement goggles, alone or
  combined with a filter mask, as the GM's manual exposure already reads them.
- Blindness is the personal `blind` clock, which already gives the -10 for
  every attack by that person (automatic fire excepted). It is a queued hit with
  no roll, written by the active GM in one update carrying the hit's marker, and
  combines with a running clock by keeping the longer. Like concussion clocks
  it gets one extra phase (`phaseOffset` 1), because grenade hits resolve before
  the phase end's clock tick.
- A driver who is personally blind, from a flash or the GM's manual exposure,
  now maneuvers at +D3 as a searchlight-blinded driver does. The -10 from a
  searchlight is no longer added on top of a person's own blindness, in every
  attack that takes both.

Tests: `tests/flash-grenade.test.mjs`.

## Tear gas grenades, December 24, 2026 (Issue #19, slice 3)

Classic (2014) p. 36. A tear gas grenade makes a 1" by 1" cloud that lasts one
minute and affects weapon and laser fire as smoke does. Unprotected
pedestrians and cyclists make one 1d6 roll per turn spent inside a cloud; results
do not add up, the worst so far applies: on a 1, unconscious for 5 minutes; on
2 to 4, -6 to hit and crawling only (3 squares a turn) for 1 minute; on 5 or
6, -2 to hit for four turns, counting this one. Code: `module/rules/tear-gas.mjs`
(`tearGasRoll`, `tearGasExposed`, using the reviewed `irritantEffects`
table), `module/services/tear-gas.mjs` (`tearGasExposures`) and
`tearGasUpdate` in `module/services/personal-effects.mjs`. The cloud is the
`irritant` field kind. The irritant gas capsule preset ($30, 1 GE) and the
grenade launcher now accept it; foam stays gated.

Sacha's ruling, December 24, 2026 (Q4 on #19): "use your suggested set for
tear gas". The set as put to Sacha:
- Each person rolls once per turn, at the end of the first phase they are in
  the cloud.
- An equal or worse roll starts its time again from that point. A milder roll
  changes nothing while the worse one lasts.
- People inside cars are safe, and so is anyone wearing a gas mask.

The coordinator's readings (not Sacha's words). *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- "In the cloud": the person's quarter-inch square, or an exposed rider's
  cycle counter, overlaps the cloud's interior at the phase end, on its level.
  Touching its edge is not in it.
- One roll per person per turn, however many tear gas clouds they are in or
  move between.
- "Worse" follows the table's order: 1, then 2 to 4, then 5 or 6. Once a worse
  effect has run out, a later milder roll applies normally.
- Protection is what the system already treats as a gas mask: a worn filter
  mask or combined optics, or working improved body armor.
- A sidecar's passenger is protected by the sidecar, extending Sacha's
  concussion ruling. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

Sacha's ruling, December 25, 2026 (#17): tear gas going off inside a vehicle
affects everyone aboard without a gas mask, as if they were in the cloud. This
replaces the earlier hand-off to the GM. A cloud outside still does not reach
people inside a car. How it is built:
- Everyone aboard means the crew and the attached-sidecar passenger seated in
  that vehicle, as for the other grenades that go off inside.
- The gas stays in the vehicle for the cloud's one minute. This follows from
  "in the cloud". Decided December 25, 2026, under Sacha's standing instruction
  to follow our recommendation on edge cases. The first
  roll is at the end of the phase it goes off in, then one each turn, under
  the same table and once-a-turn list as a cloud outside. Someone who gets out
  stops rolling, and someone who gets in starts.
- A second tear gas grenade inside starts the minute again; it adds no roll.
- No cloud is placed on the scene, so nothing outside is affected and fire
  from or at the vehicle is not modified. Opening a door or window, or a
  breach in the armor, does not clear the gas.
- The encounter keeps one record per gassed vehicle (`insideGas`), saved with
  the detonation and dropped when it runs out or the encounter ends.

Implementation choices:
- The roll is made at the phase end, after that phase end's grenades have
  gone off, so a cloud made at a phase end is rolled for at once. It is saved
  in one encounter save with its queued hit and the turn's list of who has
  rolled (`gasRolls`), so a retried phase end never rolls again, and a hit the
  GM discards is not rolled again that turn. The active GM then writes the
  clocks and the person's log entry, which records the roll and its turn, in
  one update carrying the hit's marker.
- An effect on its last phase ends with that phase end, so it no longer counts
  as running: a milder roll made then applies.
- The roll is weighed against the clocks as they stand when it is written.
  The clocks do not record their cause, so unconsciousness from anything else
  (a concussion grenade, say) also counts as the worst effect while it lasts:
  a 2 to 6 changes nothing until the person wakes, and they roll again each
  turn they stay in the cloud.
- An equal or worse roll sets its own clock to its full time. Other clocks keep
  running; the to-hit penalty is the worse one's, never the sum.
- Times run from the next phase: 5 minutes and 1 minute in full, and for a 5
  or 6 the rest of this turn and 3 more turns.
- The dead take no roll. A person the GM has marked "safe" or "peeking" is
  still in the cloud; cover does not keep gas out.
- Severe gas uses the existing effect: the person drops prone and can only
  crawl, as with the GM's manual exposure.
- A tear gas cloud counts wherever smoke counts for fire: the cloud to-hit
  penalty, blocked lasers, area sweeps, tripods and hand weapons, and the
  penalty on a searchlight operator's roll. The book ties it to weapon and
  laser fire only, so it does not block a flash grenade's line (p. 36 names
  smoke and paint) and does not stop a searchlight from blinding (p. 59 names
  smoke). Both follow the pages. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
- Vehicles drive through it with no effect.

Tear gas in a smokescreen (p. 33) was added under Issue #9; see the next
section.

After the review of slice 3: who can be gassed matches blasts, concussion and
flash, which is every person counter on the encounter's scene that is on foot
and not aboard a vehicle, and every exposed cycle rider, whether or not they
joined the encounter. A queued roll names the person, so it is still written
if a rider has dismounted before the queue reaches it. A vehicle crossing a
cloud gets the same "direct contact" report line as for smoke and the field's
record of who is in it; nothing else changes.

Tests: `tests/tear-gas.test.mjs`.

## Tear gas in a smokescreen, December 25, 2026 (Issue #9)

Classic (2014) p. 33: a smokescreen can be loaded with tear gas, at $50 and
1 lb per shot. The gas affects targeting as smoke does and has the p. 36
effects on unprotected pedestrians.

- The `tearGasSmoke` preset is the p. 56 smoke dispenser with only the shot's
  price and weight changed. Its `gasLoad` flag makes `droppedFieldKind`
  (`module/rules/equipment.mjs`) lay an `irritant` field instead of smoke.
- The cloud is a dispensed smoke cloud's size and place, and lasts the minute
  p. 33 gives smoke and p. 36 gives tear gas. Every smokescreen rule still
  applies: automatic fire, links, water depth and drops in flight.
- Who rolls, when, and what counts as protection is the grenade section above,
  Sacha's Q4 ruling included.
- A dispenser holds one kind of shot. The book does not describe mixing smoke
  and tear gas in one weapon, so that is not offered.

Tests: `tests/tear-gas-dispenser.test.mjs`.

## Foam grenades, December 24, 2026 (Issue #19, slice 4)

Classic (2014) pp. 33, 36. A foam grenade that goes off within 1/2" of a fire
extinguishes every fire inside a 1" by 1" square when 1d6 rolls 1. Going off inside a
vehicle, the same roll puts out all fire in that vehicle. Used against a
vehicle within 1/2", it covers the windows as paint does: -2 to hit for the
rest of the turn and the next three. Code: `foam()` in
`module/services/grenades.mjs`, `applyFoamHit` in
`module/services/gameplay.mjs`, and the older `foamGrenadeEffect` and
`FOAM_GRENADE` in `module/rules/grenade-interactions.mjs`. The fire foam
capsule preset ($30, 1 GE) and the grenade launcher now accept it. No status
grenade is gated any more: `BLOCKED_STATUS_GRENADES` is empty, and the
equipment audit now fails any personal grenade preset whose payload has no
automatic effect.

Sacha's ruling, December 24, 2026 (Q5 on #19): "option a", which was put to
Sacha as: follow the book, 1 in 6. A success puts out every burning car and
all burning oil in the 1-inch square. Separately, any car within 1/2 inch gets
the -2 for foamed windows, with no roll needed.

The coordinator's readings (not Sacha's words). *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- One die for the grenade, not one for each fire.
- The 1" square is centred on the blast and lined up with the map grid. A
  burning vehicle is in it when its counter overlaps the square's interior.
- A burning-oil field that overlaps the square is put out whole.
- "Within 1/2 inch" for foamed windows is measured to the counter, on the
  blast's levels, with the solid-cover check other blasts use: a solid wall, a
  heavy arena wall or another vehicle's counter between the blast and the
  counter's centre keeps the foam off.
- Foamed windows are the existing painted-windows record. The later of the two
  end turns stands, and the -2 is never doubled.
- A foam grenade inside a vehicle does not foam that vehicle's own windows.

Implementation choices:
- The fires the system records are a vehicle's `burning` flag and burning-oil
  fields, so those are what "all fire" takes in. It records no burning tires,
  people or buildings; a pending ignition chance (`fireEffects`) is not a
  fire and is left alone.
- The fire that allows the roll is a burning vehicle's counter or a burning-oil
  field within 1/2" of the blast, with no cover check. The square reaches
  0.71" at its corners, so a fire there can be put out by a roll that a nearer
  fire allowed, but does not allow one itself. A fire exactly 1/2" away only
  touches the square's edge; it allows the roll, so it is also put out.
- A whole field is put out, not only the covered part: a field's `dry` cell
  list is in the field's own turned frame, and many fields have no cells, so
  clearing part of one is not a small change.
- A field put out becomes the smoke a burnt-out oil fire leaves, for the rest
  of the field's time. The book does not say what foam
  leaves behind. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
- Any vehicle counter can be foamed, as any can be painted, including cycles.
- Each vehicle's change (fire out, windows foamed, or both) is one queued hit
  written as one marked update on the active GM's client. A field is put out
  when the grenade goes off, in one update that records the grenade and its
  roll, so a detonation resolved again after a failed save reuses that roll.
  A cancelled write stops with the hit or the grenade still pending. The
  report of a detonation resolved again names the fields it had already put
  out.
- Inside a vehicle with no fire aboard, nothing is rolled.

Tests: `tests/foam-grenade.test.mjs`, and the heavy-wall case in
`tests/arena-walls.test.mjs`.

## Pedestrians in water and ditches (house rule), December 24, 2026 (Issue #278)

Classic gives pedestrians no water or ditch movement rules. This section is a
house rule, kept apart from the printed vehicle rules in the Terrain and Water
travel sections.

**Sacha's ruling (2026-12-24, house rule).** A pedestrian moves at half speed
in water over 1½ feet deep, can't enter water over 3 feet deep, and spends a
full turn climbing out of a ditch 2 feet wide or more. Debris, obstacles and
off-road ground still do nothing.

**The coordinator's readings.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The destination quarter-inch square decides, by interior overlap, with the
  same level and elevation checks as rubble. A clipped corner is an ordinary
  move. The deepest water Region under the square applies.
- Exactly 1½ ft is not slowed; exactly 3 ft can be entered.
- Half speed halves the current pace on the ordinary movement chart, and a
  slowed pedestrian must never be left unable to move at all.
- "Can't enter" refuses a step from shallower ground into water over 3 ft. A
  pedestrian already in such water moves at half speed, including out of it.
- Entering a ditch is an ordinary step. Leaving one needs one full turn (five
  phases) spent in the ditch without moving first. Moving along inside is
  ordinary. Ditches under 2 ft do nothing.
- Leaving a vehicle, boarding and stairs are not refused.

**Our choices.**
- **Rounding.** The chart works in 2.5 mph steps, so a halved speed rounds
  down to the next 2.5 mph step, never below 2.5 mph
  (`halvedPedestrianSpeed`). The phases with a square at half speed are then:
  - running at 12.5 mph (every phase) becomes 5 mph: phases 1 and 3;
  - sprinting at 17.5 mph becomes 7.5 mph: phases 1, 3 and 5;
  - running at 25 mph becomes 12.5 mph: every phase;
  - 2.5 mph stays 2.5 mph: phase 1;
  - crawling (phases 2 and 4) becomes phase 2 only; the irritant crawl
    (7.5 mph) becomes 2.5 mph, phase 1.
  A halved phase never has more squares than the ordinary one.
- **Which steps are slowed.** A step is at half speed when its destination
  is in water over 1½ ft, or when it starts in water over 3 ft. A step from
  shallow water onto dry ground is ordinary, by the destination reading.
- **Climbing out.** A full turn without moving can't be read back reliably
  from movement alone, because a pedestrian can reach a ditch by leaving a
  vehicle or by a GM move. So, as with standing up, the climb is an explicit
  action, **Climb out of the ditch**. It stops movement for five phases. After
  that, the next step from the same square may leave the ditch. Any step ends
  the climb, so moving along the ditch afterwards needs a new climb. The climb
  belongs to the current encounter. It starts only in a phase without moving,
  so the phase of a step, or of arriving on foot by leaving or jumping from a
  vehicle, never counts toward the five. It doesn't start while resting,
  standing up, or picking up or putting down an obstacle. While it lasts,
  standing up, dropping prone, pace changes and obstacle handling are refused
  too, as for the other five-phase commitments. Boarding a vehicle ends it. A
  GM move during the climb doesn't end it. The sheet shows the Climb out of
  the ditch button with its reason when it is unavailable, like the other
  pedestrian actions.
- **Rubble first.** A step into rubble uses the rubble rule (one square per
  turn, phase 1) and is not halved again.
- **The phase gate** still counts the ordinary allowance, because a step onto
  dry ground isn't slowed. A pedestrian with no half-speed step left declines
  the rest with Finish movement here.
- **Melee.** Half speed doesn't change the melee turn budget.

Pure rules: `module/rules/pedestrian-water.mjs` and `pedestrianAllowance` in
`module/rules/pedestrians.mjs`. The step and the climb run on the active GM
through the pedestrian command queue. The record sheet names the water or
ditch under the pedestrian and explains a refused step or climb.

Tests: `tests/pedestrian-water.test.mjs`.

## Fall heights between and beyond the printed rows, December 24, 2026 (Issue #12)

**Sacha's ruling (2026-12-24).** "keep 1-3, An in-between height uses the next
row up, falls over 4 inches scale in a similar way". Items 1-3 are now
confirmed as built:
- takeoff distance scales evenly between the printed speeds;
- landing difficulty never goes below 0, and the control check is still made;
- landing on the front tips onto the top and landing on the back tips onto the
  wheels, whichever end went over first.

**The coordinator's reading of "scale in a similar way".** **Decided
(2026-12-25, PM under Sacha's authorization; flagged in final summary to
Sacha):** keep as built (Q169), because one formula gives every printed damage
row too. The printed fall
table (Classic p. 16) is the ram damage (p. 21) at the speed of the falling car.
A landing speed of 22 × √(height in inches) mph, rounded down to 5 mph and
looked up as a ram, reproduces all 16 printed damage rows. The printed times fit
round(4.841 × √height) phases, except 1.25 and 1.75 inches, which print one
phase longer. So:
- 4 inches or less: the printed row at or above the height. Anything under a
  quarter inch uses the quarter-inch row.
- Over 4 inches: round the height up to the next quarter inch and use both
  formulas. For example, 5 inches is 4d and 11 phases, 6 inches is 5d and 12
  phases, and 10 inches is 8d and 15 phases.

**Our choices.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The upper bound is 100 inches (1,500 ft at the usual scale), a landing speed
  of 220 mph, 39d and 48 phases. Higher falls, and heights of 0 or less, are
  refused and left to the GM. This applies to the GM's Record fall control,
  edge drop heights and jumps that end in a fall.
- The entered height is kept for display and in the fall record. The numbers
  come from the row or rounded height (`tableHeightInches`).
- The two printed timing exceptions stay as printed. The formulas apply only
  over 4 inches.

Pure rules: `fallProfile`, `fallLandingSpeed`, `fallPhases` and `fallDamage`
in `module/rules/jumping.mjs`. Tests: `tests/jumping.test.mjs` (including the
check that the formula reproduces the 16 printed damage rows),
`tests/falls.test.mjs` and `tests/edges.test.mjs`.

## Arena walls and pedestrian bunkers, December 24, 2026 (Issue #12)

**Printed (Classic 2014, in our words).**
- p. 5: heavy arena walls have 80 DP, and cars can't see or shoot through
  them. Vehicles shoot over a low wall but can't cross it, and a crash into
  one is a crash into a regular wall. A pedestrian crosses a low wall without
  stopping, and one lying down behind it can't be hit from the other side. A
  pedestrian who enters a bunker's notch is safe but out of the event.
- p. 22: breaking through a wall or building by ramming takes two breaches,
  and the wall returns damage up to its DP.
- p. 36: one hit of at least a building's DP makes a breach at that spot.
  Smaller damage has no effect and isn't tracked.

**Sacha's ruling (2026-12-24, "option b") for low walls.**
- A low wall has 80 DP, like a regular arena wall.
- It gives cars and standing pedestrians no cover, except that tires can't be
  targeted across a low wall (house rule).
- Someone lying down behind it can't fire over it. To shoot, they peek out and
  can be hit at -2.

**The coordinator's readings.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases, except where a point says it is open.*

- "Behind" a low wall means the line of fire crosses it, at any distance.
- A low wall is solid blast cover only for someone lying down with the wall
  between them and the blast. It is none for anyone standing.
- The tire rule covers aimed shots at a tire. Mines, spikes and random hits
  are unchanged.
- Peeking is the GM's existing cover choice. Someone lying behind a low wall
  can fire, and be hit at -2, only while the GM has it set.
- Pedestrians can't climb a heavy wall.
- Wall damage follows pp. 22 and 36. Each hit is compared with the original
  DP. The wall retains its rating and the car's share is capped at that DP
  before any ramplate reduction. Ordinary fixed obstacles still lose DP.
- A heavy wall blocks every line a Foundry wall blocks, grenade bounces,
  blasts, the concussion +5 and flash included.
- For someone lying down with a low wall between them and a grenade, the wall
  is solid cover in full: no blast damage, the concussion +5, and no line to a
  flash. Peeking cancels all of it; a peeker has the usual peeking cover.
- The GM's cover control brings a pedestrian back from a bunker.
- The ruling on lying down behind a low wall is about firing. Someone lying
  down may still throw a grenade over the wall.

**Our choices.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases, except where a point says it is open.*

- **Marking.** A wall is a fixed-obstacle Region with the Arena wall option
  (low or heavy); the form fills in 80 DP when none is entered. A bunker's
  notch is a Region of the new kind "bunker". Nothing needs a Foundry Wall. The
  GM may draw one over a heavy wall so the map's vision matches.
- **Crossing.** A line crosses a wall when it cuts through the Region's
  outline. A low wall counts only when neither end of the line is on it, so a
  pedestrian standing on a low wall is not behind it. A heavy wall counts
  whenever the line meets it, with one exception: a line with one end inside
  a heavy wall may leave through the face nearest that end
  (`lineLeavesWall`). A car resting against a wall after a crash can overlap
  it a little, and this keeps it from being walled in on every side. A line
  through the wall's body to another face stays blocked, and so does a line
  with both ends inside.
- **Heavy walls** are checked in the shared wall helper
  (`module/services/scene-walls.mjs`), so every line that a Foundry wall
  blocks stops at them: fire, melee reach, searchlights, bursts and grenades.
  Vehicle and personal fire, tripod weapons and area sweeps name the wall.
- **Low walls** refuse an aimed tire shot across them, a shot at someone
  lying down behind one, and a shot by someone lying down behind one, unless
  that person has peeking cover. A hand or tripod weapon fired from a vehicle
  isn't fired lying down. A vehicle burst and a grenade blast don't reach
  someone lying down behind a low wall.
- **Arena wall openings (#595, Classic pp. 22, 36).** A qualifying hit
  opens a quarter inch at the struck face. A head-on ram giving twice the
  rating cuts half an inch. Lesser hits never add up. A structural grenade
  uses the closest reachable section and makes one opening even if several
  pieces of the same wall are in range. Saving the cut with the blast record
  prevents a retry from cutting the wall again. The same blast keeps the
  cover that was in place before its first attempt, even if saving the
  encounter fails after the wall opens.
- **Placement and travel.** Following Sacha's December 25, 2026 direction
  to automate the recommended reading, measure a single opening along the
  struck face and a double across the vehicle's direction of travel. At an
  end or the side of a gap, measure along the local wall run and clip the
  opening at the edge. An end-on ram opens only that end. A car straddling
  an existing gap widens both lips along its centreline. Measure thickness
  on the original wall, even between nearby holes. At a bend, stop the cut
  at the back of the struck run so a return behind it still blocks fire.
  A scrape that opens a gap still slides along the surviving wall. A breakthrough
  uses the fixed object's temporary speed rule with the saved DM (default
  1) and checks the hazard for speed lost. A moving car still under control
  finishes the unused part of its declared move, including any drop beyond
  the wall, checking contacts again at its new speed. On the ground or in
  flight, remaining material stops the counter without a second charge for
  the same collision. The separate collision command has no path left to spend.
- **On the map.** Openings use scene pixels on the original Region and
  follow its visibility. Choose Always to show them outside the Regions
  layer. Treat these as stationary walls. Clearing the terrain tag and
  tagging the Region afresh repairs it. A separate Foundry Wall document
  across the same line would still block the gap.
- **Stepping out.** Only a step that newly enters a heavy wall is refused. A
  pedestrian whose square already overlaps one can step out or move on.
- **Aboard a vehicle.** Lying down and peeking count only for people on
  foot. A posture left on the record of someone aboard is ignored.
- **Bunkers.** Stepping into the notch sets safe cover and records the
  bunker. While it is recorded, the pedestrian's movement, stance and weapon
  commands are refused. Setting any cover with the GM's control clears it, and
  so does the next encounter's start.

**Limits.**
- A bunker stops the pedestrian's movement, stance and weapon commands. Other
  commands, such as boarding or medical aid, aren't refused.
- A wall Region whose shape can't be read is ignored for lines, as movement
  ignores it. The Region form says so.
- An error while reading the scene's wall Regions is treated like unreadable
  Foundry walls: a burst leaves that pedestrian to the GM, and other checks
  fail with the reason.
- A peeking pedestrian is already covered from vehicle bursts by the existing
  cover rule, so the low wall changes nothing for them there.
- The exception for a line leaving a heavy wall is strict: a line through a
  corner of the nearest face, or out of a neighbouring short edge of a curved
  or many-sided wall, stays blocked.
- Grenade flight and blast lines still stop at the outline of a heavy wall
  the grenade starts inside. Only lines of fire and sight get the exception
  above.

Pure rules: `module/rules/arena-walls.mjs`, and the wall branch of
`fixedObstacleCollision`. Tests: `tests/arena-walls.test.mjs`.

## Combustion engines, fuel tanks and engine modifications, December 25, 2026 (Issue #28, step 1)

**Source.** Compendium, second edition (1990): engines, mileage, tanks and
modifications pp. 52–53; the fault table p. 53; top speed p. 55; fire, the
suppressant odds and explosions p. 32; the beam battery p. 83. Each number was
checked against the page image. Classic (2014) has no combustion engines, so no
Classic value changes.

**What this step is.** The pure rules only, in `module/rules/gasoline.mjs`,
with `tests/gasoline.test.mjs`. The designer, the sheets and play do not use
them yet, so no vehicle can have a combustion engine. Damage and fire in play
come next, and the designer last, so the engines appear only once their rules
work.

**As printed.**
- Thirteen engines from 10 to 700 cubic inches: price, weight, spaces, DP,
  power factors and base mileage.
- Acceleration uses the same power-to-weight steps as an electric plant. Top
  speed is 240 × power ÷ (power + weight), rounded down to 2.5 mph.
- Four tank kinds, priced and weighed by the gallon, with 2, 4, 4 and 8 DP.
  All of a vehicle's tanks together take no space up to 5 gallons, then one
  space for each 10 gallons or part. Fuel weighs 6 lb and costs $40 a gallon.
- Seven modifications. Their power changes are percentages of the unmodified
  engine, added together and applied once.
- A breached tank leaks one die × 20% of its capacity (× 5% for the two
  baffled kinds), then carries on at half its original DP.
- Fire at the end of the turn: 1 in 6 after 5 or more points to the engine in a
  turn, 2 in 6 after more than half its DP in a turn, 3 in 6 for a breached
  light or reinforced tank, 2 in 6 for a baffled one, and 1 more when the
  damage came from beams, flame, incendiary rounds or burning oil. A hit on the
  engine adds 2 to a weapon's fire modifier and a tank breach adds 3.
- A fitted suppressant works on one less in six, a hand-held one on 1 in 6. A
  burning gasoline vehicle explodes on a 1, or a 1–2 if it also carries
  volatile weapons.
- The fault table: two dice plus one for each full 5 points of the hit.

**Our readings, confirmed by Sacha December 25, 2026.**
1. *Mileage steps are tenths of the base mileage*, not compounding. The page
   caps the gain at 120% of the base, which fits two flat steps.
2. *The engine's two fire rows do not add.* More than half its DP in a turn
   gives 2 in 6 even when that is also 5 points or more.
3. *A tank is breached when its DP reach 0*, the same point at which any other
   component is lost. The page says "in excess of" for the second breach only.
4. *A leak of 100% or more empties the tank and ends it.* A die of 5 or 6 on
   the two plain kinds is 100% and 120% of capacity. The leak is a share of
   capacity, so a part-full tank can empty on a lower die.
5. *The plain turbocharger's power factors always count; only its 5 mph of
   acceleration waits for a full turn at maximum acceleration.* The page calls
   the lagged part "the bonus" without saying which.
6. *The variable-pitch turbocharger adds power only.* The page gives it 25%
   more power and names no acceleration bonus and no lag.
7. *The "$1 per added power factor" is counted on that part's own gain* from
   the unmodified engine, whatever else is fitted.
8. *A "grinding" result's second roll is unmodified.* The page gives modifiers
   for the timed rechecks and none here.
9. *A fuel-system fault gives a 2 in 6 fire chance each turn until the engine
   stops.* Page 53 says to roll two dice each turn and gives no target; page 32
   gives 2 in 6 for this result. We use page 32's odds at page 53's frequency.
10. *The single carburetor's smaller mileage loss* (1 instead of 2 when the
    base is under 10) is built as printed, though no printed engine is under 10.

**Not built here.** Pushing any plant past its top speed (pp. 53–54) is a
separate entry in `docs/reconciliation/compendium-1990.md` and belongs to all
plants. Truck and boat engines use other speed formulas (pp. 61, 65) and come
with those families.

## Missed shots (Classic p. 37)

**The rule.** Normally a miss is gone. Where a scenario has buildings, a level
miss keeps its line to the edge of the map or the first obstacle. Any other
vehicle or pedestrian standing right on that line may then be rolled against,
at their own range and at -2 for not being the one aimed at. Damage is as for
any hit.

**What the system does.**
- The GM marks the encounter as a scenario with buildings (`buildingScenario`,
  off unless set). Without it, a miss is gone.
- The page says the roll *can* be made. So the shooter chooses, with each firing
  action and before any die, to let misses carry on.
- The line runs from the firing vehicle through the point the shot aimed at. The
  first vehicle or on-foot participant past the target whose counter it crosses
  is the second target. The range is measured to where the line enters that
  counter, as for automatic fire.
- The second roll is an ordinary shot at the body and the facing toward the
  shooter: the second target's own size, speed, cover, clouds and range, and -2.
  The gunner's skill, computer and entered modifier still count. Sustained fire
  doesn't, since nobody fired at that target.
- Each weapon of a volley and each rocket of a pod that misses carries on by
  itself. It costs no more ammunition, and sustained fire stays with the aimed
  target.
- Both shots are planned together, all dice are rolled first, and the damage
  joins the phase's queue with the rest of the volley.

**Limits.**
- One further target only. A second miss ends the shot; see the ruling below.
- "Level" means that the shooter, the target and the next counter have the same
  elevation and scene level. Shots upward and downward follow the page's
  building rules (stories hit, 1 to 6 inches of overshoot). Building footprints
  do not specify stories.
- An intact building wall, a Foundry wall that blocks sight, a heavy arena
  wall or a cloud that stops a beam ends the shot. A stray shot does no damage
  to those barriers.
- Automatic and unaimed linked shots don't carry on, nor do projected spikes.
- Hand weapons and tripods follow the same rule, up to their own maximum range.
  A shot from inside a vehicle stays within the chosen side's arc. The sheet has
  no tripod firing button yet, so for a tripod the choice is a field of the
  `fireTripod` command.
- An automatic point-blank hit can't miss, so nothing carries on.

**Ruled by Sacha, December 25, 2026.** A second miss goes no further, and
automatic fire doesn't carry on.

Pure rules: `module/rules/missed-shots.mjs`. Scene side:
`module/services/missed-shots.mjs`. Tests: `tests/missed-shots.test.mjs`.

## What blocks and hinders a shot (Classic pp. 25, 27-28)

**Pedestrians block the line of fire** (p. 25), as vehicles already did. This
covers vehicle, hand and tripod weapons and area sweeps. Only on-foot
participants of the encounter count.
- The line is the shot's own: see "Where a line of fire starts and ends".
- A pedestrian's counter can overlap a vehicle's. One within the firing
  counter, or no nearer than the target's edge, blocks nothing.
- The targets of one area sweep don't shield one another.
- Grenades are thrown and launched at a square and are not affected.

**Weather** (p. 27). The GM sets the weather for firing for the encounter:
clear, rain (-2), or heavy rain or fog (-3). It applies wherever the night
modifier does, including grenades, melee and automatic weapons.
- Bad sight counts once: the worse of night and weather. The page gives heavy
  rain, fog and night a single entry. *Our reading, confirmed
  by Sacha December 25, 2026.*
- Night goggles and searchlights reduce only the night's part.
- Each vehicle's road weather stays separate. It changes handling, and rain can
  have stopped while the road is still wet.

**Oil and gravel** (p. 28). A weapon fired from a vehicle that touches oil or
burning oil, or whose road surface is gravel, takes -1, once. This covers
vehicle weapons, launchers and hand and tripod weapons fired from aboard.
- A vehicle in the air takes nothing.
- "Bad road" is not defined in the edition and the system has no such surface.
  The GM can use the other-modifier field. Open country (p. 23) is not counted.
- Thrown grenades and pedestrians standing in oil take no modifier here.

Pure rules: `module/rules/shot-conditions.mjs`. Scene side:
`module/services/shot-conditions.mjs`. Tests: `tests/shot-conditions.test.mjs`.

## Compendium weapons that need only numbers, December 25, 2026 (Issue #27, step 2)

Publication: Compendium, second edition (1990), id `compendium-2e-1990`. These entries are hidden in a world until
its GM allows that publication ([publication labels](sourcebooks.md#publication-labels)). Classic (2014) entries are
unchanged. Names and descriptions are ours.

| Key | Our name | Entry | Second reading |
| --- | --- | --- | --- |
| `scatterGun` | Two-point scatter gun | p. 76 | p. 34 list |
| `heavyCannon` | Four-die heavy cannon | p. 76 | p. 34 list |
| `xrayLaser` | Four-die X-ray beam | p. 78 | p. 35 list |
| `heavyXrayLaser` | Five-die X-ray beam | p. 78 | p. 35 list |
| `heavyFlame` | Heavy flame projector | p. 78 | pp. 31 and 35 |
| `lightFlame` | Light flame projector | p. 78 | pp. 31 and 35 |
| `portableRocketLauncher` | Four-shot shoulder rocket launcher | p. 48 list | its loaded-cost column |
| `portableMicroLauncher` | Eight-shot shoulder micro-rocket launcher | p. 48 list | its loaded-cost column |

Each number was read from the page image, then checked against a second place that prints it. For every weapon with
ammunition, price plus shots times cost per shot equals the list's loaded cost, and the same holds for weight.

**Decisions.**
- **Scatter gun effect.** Its p. 76 entry names no effect; the p. 34 list gives it area effect. The list is followed.
- **Heavy cannon burst.** 2-inch radius from the p. 34 list, recorded as a supplemental source like Classic's radii.
  The p. 32 list of weapons that can blow up a burning vehicle does not name it, so it is not volatile.
- **X-ray beams and fire.** The p. 31 fire table has no row for either one. No fire modifier is entered rather than
  borrowing another laser's. They have no infrared version (p. 78).
- **X-ray beam is invisible** (p. 78). Nothing in the system shows a beam's path, so this needs no rule.
- **Flame projectors.** Fire modifier and burn duration from p. 31, maximum ranges from p. 78. Both are volatile:
  p. 32 names any flamethrower.
- **Firing-port class.** Scatter gun small-bore, heavy cannon large-bore, by their p. 76 headings.
- **Portable launchers.** The list gives a price per rocket and no spare load, so none is sold; the launcher is
  refilled between encounters at the per-rocket price. The list gives no burst radius, so none is entered. This
  differs from the vehicle launchers of the same sizes and is left for the #26 catalogue comparison to settle.
- **Tripods.** A tripod takes up to two spaces of weapons (Classic p. 46), so the scatter gun and light flame
  projector qualify. Such a tripod carries the weapon's own publication label and needs that publication allowed.

**One-shot beam tubes (p. 48), added later the same day.** `beamTube` (Disposable three-die beam tube) and
`lightBeamTube` (Disposable two-die beam tube) take their row from the p. 48 list. The list gives one shot and no
cost per shot, so each holds a single internal shot, draws on no power pack, and cannot be recharged or refilled; it
is replaced once fired, like Classic's disposable tubes. As a beam it is stopped by smoke, paint and gas clouds and
counts as laser fire against the target.

Data: `module/data/equipment.mjs`, `module/data/personal-equipment.mjs`. Tests: `tests/compendium-weapons.test.mjs`.

## Compendium skills the referee judges, December 25, 2026 (Issue #27, step 2)

Publication: Compendium, second edition (1990), pp. 40–42. Fourteen skills have no numbers of their own: the book
describes what each covers and leaves the result of a roll to the referee. They are entered as named skills that are
bought, improved and rolled like any other. Labels are ours.

| Key | Our label | Page |
| --- | --- | --- |
| `animalHandling`, `communications`, `engineering`, `espionage` | Animal handling, Communications, Engineering, Espionage | 40 |
| `hobbies`, `journalism`, `law`, `leadership` | Hobbies and arts, Journalism, Law, Leadership | 41 |
| `navigation`, `politics`, `science`, `survival`, `teaching`, `theft` | Navigation, Politics, Science, Survival, Teaching, Theft | 42 |

**Rules applied.**
- **Offered by publication.** A world lists these only when its GM allows the Compendium. In a world that hides it,
  none can be chosen at the start, learned, improved or picked for a roll.
- **Kept when hidden.** A character who already has one can still roll it, be put in a contest with it and earn points
  for it. Improving it waits until the publication is allowed again.
- **Engineering needs Mechanic** at base level or better (p. 40), at the start and when learned later.
- **Cost.** The ordinary prices: 10 starting points a level; later $1,000, three months and 10 points to learn.

**Left to the referee, as the book leaves it.**
- What a success or failure means, including the worse results some entries describe for a roll missed by five.
- Science is one skill here. The book splits it into fields; record the field in the character's notes. A character
  with two fields cannot hold two levels yet.
- Teaching's time and level limit (p. 42) are not enforced; nothing trains another character automatically.
- The bonus Animal handling gives when fighting an animal is not applied: animals are not in the system.

**Not entered.** The skills with numbers of their own (acrobatics, archery, blades, bodybuilding, explosives,
stealth, swimming) and the four vehicle skills need rules first and stay on the work list.

Rules: `module/rules/characters.mjs`. Tests: `tests/referee-skills.test.mjs`.

## Combustion engines and fuel tanks in play, December 25, 2026 (Issue #28, step 2)

**Source.** Compendium, second edition (1990): fire, suppressants and explosions
p. 32; tanks p. 52; the beam battery p. 83; internal locations p. 30.

**Still dormant.** The designer cannot build a combustion engine yet, so these
rules run only in tests. They are here first so the engines appear only once
their rules work. The engine fault table (p. 53) is the next step.

**What happens in play.**
- A combustion-engined vehicle moves on the fuel in its installed tanks, not on
  power units. With no fuel it cannot accelerate or start. A destroyed tank's
  fuel and a tank stowed as cargo do not count.
- An installed tank is hit with the cargo, and a blast inside the body reaches
  it.
- The damage that strikes an engine or tank records the hit on that part in the
  same write. At the end of each phase the recorded hits and any tank left at
  0 DP are settled.
- A tank at 0 DP for the first time is breached: one die for the leak, then half
  its original DP. At 0 DP again it is destroyed with its remaining fuel.
- Each engine hit adds 2 to the vehicle's fire modifier and a breach adds 3.
- At the end of the turn the vehicle rolls the engine's fire check for that
  turn's damage and one check for each tank breached that turn.
- A fitted suppressant works on one less in six. A hand-held one always meets
  the harder fire (1 in 6). A burning vehicle explodes on a 1, or on a 1–2 if
  it also carries volatile weapons with ammunition.
- Beam weapons need a working beam battery as well as the engine.

**How it is saved.** `system.gas` on the engine and tank items is new and
additive, and is locked with a part's other stats after the first build. The
settlement rolls first, reads the vehicle again, and applies everything in one
update that also clears the recorded hits. A refused update applies nothing and
the next attempt rolls again. Recorded hits and the turn's fire record carry
their encounter's id. Hits left from another encounter are dropped unsettled,
and nothing is recorded outside an encounter. A retried end of turn whose fire
step was already saved skips the settlement, so a tank the fire has just burned
to 0 DP is breached at the next phase end, in the turn its fire check belongs to.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on from step 1).
11. *The +2 and +3 are fire modifiers in their own right, for that turn only.*
    They add to any weapon's modifier still burning. With no weapon modifier, an
    engine hit alone starts a fire on a 2 on two dice.
12. *The fire checks are rolled only if the vehicle is not already burning*, one
    die for each cause.
13. *The fuel tank is hit with the cargo.* Page 30 gives three internal
    locations and puts everything that is not crew or power plant with the cargo.
14. *The beam battery is lost when the engine is lost* and has no hit location of
    its own. The page says it is destroyed after the power plant.
15. *A vehicle "contains a gas engine" for the explosion roll whenever one is
    installed*, working or not, with or without fuel.
16. *A hot hit is one from a beam, a flame weapon or anything with a fire
    modifier.* The tank's check uses the hit that breached it.
17. *A tank destroyed by its second loss of DP gets no new fire check.* The page
    gives one for a breach only.

**Limits.**
- Driving does not use fuel during an encounter. At 10 mpg and 100 mph a turn
  uses under 0.003 gallons. Fuel use over a journey came later (see "Fuel
  use, refuelling and the beam battery's recharge").
- Fire's own damage to the engine each turn records no hit, so it earns no
  further fire check. A tank burned down to 0 DP is still breached at the next
  phase end.
- On a cycle the side-hit table has no tank row, so a cycle's tank is reached
  only by a blast inside or by fire.
- Several hits on the engine in one phase are each recorded, but they are
  settled together at that phase end.

**With the damaged power plant fire check (Classic p. 30, #37).** A combustion
engine rolls its own printed chance (Compendium p. 32) in place of the power
plant's 2 or 4 in 6: the two are not both rolled for one engine. A damaged
flamethrower or flaming oil jet on the same vehicle still rolls its check.
Hits that a phase 5 explosion deals after the fire step are recorded on the
engine or tank and settled at the next phase end.

Rules: `module/rules/gasoline.mjs` (in-play readers), `beamPowerWorking` in
`module/rules/equipment.mjs`, `fireEndTurn` in `module/rules/combat.mjs`.
Service: `module/services/gasoline.mjs`. Tests: `tests/gasoline-play.test.mjs`.

## Ammunition variants that change only numbers, December 25, 2026 (Issue #27, step 3)

Publication: Compendium, second edition (1990), pp. 80–81, with the loaded rows of the pp. 34–35 weapon list as the
second reading. Hidden in a world until its GM allows the publication.

**Mechanism.** A variant is the same weapon sold loaded with another round. `AMMUNITION_VARIANTS` in
`module/data/equipment.mjs` gives each variant its weapons and factors, and every weapon and variant pair becomes its
own catalogue entry: the weapon's name followed by our name for the round. The entry records the variant and its
weapon in `flags["ballistic-asphalt"].ammunition`. The Classic weapon's own entry never changes.

| Variant (our name) | Weapons | Damage | Cost of a shot | Weight of a shot | Other | Page |
| --- | --- | --- | --- | --- | --- | --- |
| High-density rounds | Standard gun, rotary gun, automatic cannon | +1 a die | ×2 | ×2 | – | 80 |
| Shaped-charge shells | Recoilless launcher, anti-armor gun | +1 a die | ×1.5 | same | No burst | 80 |
| Sabot shells | Anti-armor gun | +2 a die | ×2 | ×1.5 | No burst | 80 |
| Armor-piercing warhead | Every single rocket, the six-rocket pod, both rocket launchers | +1 a die | ×1.5 | same | No burst | 80 |
| High-temperature fuel | The three flame projectors | +2 a die | ×4 | ×1.5 | Fire modifier +1, burn duration 1 | 81, 31 |

**Decisions.**
- **Single rockets.** A single rocket is its own ammunition, so the cost factor applies to the rocket's price.
- **Per-die bonus on a formula with a modifier.** The bonus is added to the modifier: the compact rocket's one die
  less one becomes one die.
- **Volatile weapons stay volatile** whatever they are loaded with.
- **Firing-port class, tripods, magazines and reloads** follow the weapon. Reloads and extra magazines are priced at
  the variant's cost per shot.

**Limits.**
- A weapon holds one kind of round. Mixing rounds in a magazine and choosing the round for each shot (p. 84) are not
  built, so the book's notes on which variants may be mixed do not apply yet.
- Changing a weapon's kind of round means selling it and buying the other entry. There is no reload into another kind.

**Not entered: each needs a rule first.** Antipersonnel (entered later for the vehicle guns, see "Antipersonnel rounds" below), explosive (entered later, see "Explosive rounds" below),
incendiary rounds and rockets (entered later, see "Incendiary rounds and warheads" below), tracer (entered later, see "Tracer rounds" below), squash-head
(entered later, see "Squash-head shells" below), high-temperature fuel for burning oil, explosive spikes and three mine loads (entered later, see "Loads for the spike, mine and
igniting-oil layers" below), glowing paint (entered later, see "Glow paint" below), flare rounds (entered later, see "Flare rounds" below), smoke and tear gas rockets (entered later, see "Smoke and tear gas rockets" below), and the other mine loads and fuses.

Tests: `tests/ammunition-variants.test.mjs`.

## Fire from a damaged power plant or flame weapon (Classic pp. 30-31)

When enemy fire takes DP from a vehicle's power plant, flamethrower or flaming
oil jet, one die is rolled for that vehicle at the end of the turn. It catches
fire on 1-2, or on 1-4 if a laser, a flamethrower or flaming oil did the
damage. This is besides a weapon's own fire modifier.
- One roll a turn, at the highest chance any hit gave. *Our reading, confirmed by Sacha December 25, 2026:* the page
  gives a chance for the turn, not one for each hit.
- The component must lose DP. Fireproof armor doesn't help, because damage that
  got this far has already breached it (p. 31).
- "Enemy fire" is a weapon hit, whoever fired it, or burning oil on the road.
  Collisions, mines and grenades don't count. *Our reading, confirmed by Sacha December 25, 2026.*
- Fire extinguishers, fire damage and explosions then follow as for any fire.
- A sidecar's own flame weapon counts for the cycle it is attached to.

The mark is saved with the damage in the same update
(`turnState.componentFire`), so a retried hit can't lose or double it.

Pure rules: `module/rules/component-fire.mjs`. Tests:
`tests/component-fire.test.mjs`.

## What an explosion does to others (Classic p. 31)

A vehicle that explodes does one die of damage to each vehicle and pedestrian
within 2 inches, on the side toward it. The hits join the queue at the end of
that turn and resolve before the phase changes.
- The 2 inches run from counter to counter, edge to edge.
- Each target gets its own die. *Our reading, confirmed by Sacha December 25, 2026;* the page doesn't say whether one
  die serves for all.
- The page lets the owner pick when two sides are exposed. The system takes the
  side that faces the wreck, as it does for grenades.
- A wall that blocks sight between the two counters, or complete cover for a
  pedestrian, stops the damage. Other vehicles don't. *Our reading, confirmed by Sacha December 25, 2026.*
- Only counters on the wreck's scene level are reached. Vehicles already
  destroyed are skipped.
- A vehicle damaged this way can lose control as from any hit. It isn't "enemy
  fire", so it makes no component fire check.

**Retries.** The hits are queued in the same save that records the explosion, so
a repeated phase end neither loses nor doubles them. Discarding an unfinished
phase end removes them with the explosion.

Pure rules: `module/rules/explosion-blast.mjs`. Tests:
`tests/explosion-blast.test.mjs`.

## A motorcycle that loses its driver (Classic p. 30)

A moving cycle without a sidecar goes straight to Crash Table 1, at +4, when its
driver is killed or knocked unconscious. Any other ground vehicle, a cycle with
a sidecar included, goes straight and slows by 5 mph a turn, as before.
- The roll is made when a phase end has settled its hits, and again after the
  end-of-turn fire, so every cause of injury counts. The crash takes effect at
  the cycle's next movement. Until then a passenger may jump.
- The speed and ground modifiers apply. The driver's skill is lost (p. 30). No
  maneuver or hazard caused the crash, so no difficulty is added. *Our reading, confirmed by Sacha December 25, 2026.*
- A worse crash already pending stays (p. 17).
- A stunned driver doesn't count: the page names only death and unconsciousness.
- A cycle in flight is checked after it lands.
- A cycle being pushed backward at 2.5 mph (p. 14) only stops at the end of the
  turn, as before. *Our reading, decided December 25, 2026, under Sacha's standing instruction
  on edge cases:* its rider is walking it, not riding.
- After a mild result the cycle keeps going straight and slows by 5 mph a turn,
  like other driverless vehicles. *Our reading,
  decided December 25, 2026, under Sacha's standing instruction on edge cases.*

**Retries.** `turnState.driverLost` names the driver the roll was made for. It is
saved with the crash, so a repeated phase end doesn't roll again. It clears when
the driver comes round.

Tests: `tests/lost-driver.test.mjs`.

## A driver who is wounded or killed (Classic pp. 15 and 30, issue #586)

A vehicle meets a D2 hazard when its driver is wounded or killed. The game rolls it by the usual control check, on
Crash Table 2 if control is lost, whatever hurt the driver: fire, a collision, a burning vehicle, a hard landing or an
injury the GM enters. Damage that body armor stops whole is no hazard (p. 30).

*Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases:*
- It is a hazard of its own, besides the one for the damage the vehicle took. Each hit that takes DP from the driver is
  one hazard, however many DP it takes.
- "The driver" is whoever is at the controls, so a substitute counts and the driver they replaced doesn't. Someone
  already unconscious isn't driving, so hurting them again is no hazard. A driver only stunned still counts.
- Being knocked out is a wound too. The roll is then made without the driver's skill (p. 30).
- A moving cycle without a sidecar whose driver is put out goes straight to Crash Table 1 (the section above). That
  takes the place of this hazard; a driver who is only wounded still causes it.
- It is a hazard like any other: the road adds to it, shock absorbers ease it, and one met before the phase's shots
  counts against them. One from a phase's own fire comes after the shots and doesn't.

**When.** Right after the hit that hurt the driver, or at the end of the command that did.

**Retries.** The injury names the vehicle in the person's medical log, in the same write as the lost DP. The vehicle
lists the injuries it has answered (`turnState.driverInjuries`) in the same write as the control roll. A roll that
could not be saved is reported to the GM and made after the next command. While a queued hit is stopped part-way, the
hazard waits until that hit is settled or discarded. Injuries saved before this rule existed name no vehicle and are
not rolled for. DP the GM types over on the sheet is a correction, not an injury.

Code: `module/services/driver-injury.mjs`. Tests: `tests/driver-injury.test.mjs`.

## Compendium gear with no game effect, December 25, 2026 (Issue #27, step 2)

Source: Compendium, second edition (1990), pp. 47 and 88-92. Each number was read from the entry on its page. These
parts have a price, a weight and a size, and the book gives them nothing that changes a roll, a move or a shot. They
are entered so a vehicle or person can buy, carry and lose them; what they achieve in play is for the referee.
Their names and descriptions are ours.

| Key | Page | Cost | Weight | Spaces | Damage points |
|---|---|---|---|---|---|
| `navigationUnit` | 88 | $500 | none | none | 1 |
| `camouflageNet` (covers one square inch of counter) | 88 | $35 | 20 lb | 1/2 | 1 |
| `mannequin` | 89 | $50 | 25 lb | 1 | 1 |
| `movingMannequin` | 89 | $150 | 25 lb | 1 | 1 |
| `galley` | 89 | $750 | 150 lb | 2 | 1 |
| `longRangeRadio` | 90 | $600 | none | none | 1 |
| `soundSystem` | 91 | $1,000 | 100 lb | 1 | 2 |
| `towBar` | 92 | $500 | 25 lb | 1 | 2 |
| `vehicleCamera` | 92 | $1,500 | 25 lb | 1/2 | 1 |
| `largeVehicleCamera` | 92 | $1,700 | 25 lb | 1 | 1 |

For people on foot (p. 47): `portableCamera`, $400 and 1 grenade equivalent; `helmetCamera`, $600 and no bulk.

Choices made here:

- The book prints damage points for the mannequin (1), the loudspeaker system (2) and the tow bar (2). The others
  hold 1, the least a part that can be hit may have.
- Vehicle parts are of kind `carriedGear`. The equipment gate gives them one action, `carried`, which says plainly
  that the part has no built effect. Nothing reads them during movement or combat.
- The tow bar is only the part. Towing another vehicle belongs with the vehicle families of #28.
- The vehicle cameras are entered as carried parts. Mounting one in a weapon position is not built.
- A net is bought per square inch of counter; a vehicle carries as many as it needs.

Left out, because each needs a rule and would otherwise look like working equipment:

- Bunks (p. 90): bought per passenger and limited to vans and larger bodies; that limit is not built.
- Satellite station (p. 90): takes two turns to set up, is easier to hit and unarmored while set up, and cannot
  share a roof with a turret or similar roof mount. Added later: see "Satellite station" below.
- Long-range field radio for people on foot (p. 47): a hit on the wearer strikes the radio first on a 1 in 6.
- Training paint rounds (p. 90): ammunition that marks instead of damaging, so it belongs with the ammunition
  variants of step 3 (entered later, see "Training paint rounds" below).

Data: `module/data/equipment.mjs`, `module/data/personal-equipment.mjs`. Gate: `module/rules/equipment-gating.mjs`.
Tests: `tests/compendium-carried-gear.test.mjs`.

## Incendiary rounds and warheads, December 25, 2026 (Issue #27, step 3)

Source: Compendium, second edition (1990), p. 81. Hidden in a world until its GM allows the publication. Built on
the variant mechanism above; names are ours.

| Entry | Damage | Price | Weight | Fire modifier | Burn duration | Less to fireproof armor |
|---|---|---|---|---|---|---|
| Incendiary rounds: standard gun, rotary gun, automatic cannon | unchanged | round ×1.5 | same | 2 | 1 | 1 |
| Incendiary warhead, single compact rocket | +1 a die | rocket ×2 | ×1.5 | 1 | 0 | 1 |
| Incendiary warhead, single light rocket | +1 a die | rocket ×2 | ×1.5 | 2 | 1 | 1 |
| Incendiary warhead, single medium rocket | +1 a die | rocket ×2 | ×1.5 | 3 | 2 | 2 |
| Incendiary warhead, single heavy rocket | +1 a die | rocket ×2 | ×1.5 | 4 | 3 | 3 |
| Incendiary warhead, one-die launcher | 1 die + 1 | $35 a round | 6 lb a round | 2 | 1 | 1 |
| Incendiary warhead, twin-die launcher | 2 dice + 2 | $60 a round | 11 lb a round | 3 | 2 | 2 |

**The rule.** The book gives the rounds normal damage and 1 point less to fireproof armor, and gives the warheads
an extra point a die that fireproof armor does not take. Both are one rule here: the entry's damage is the amount
against ordinary armor, and `fireproofLess` is how many points a fireproof layer takes off it.
`penetrateArmor` in `module/rules/combat.mjs` applies it, and `fireproofLessFor` reads it for the armor struck.

**Decisions.**
- The points come off only where the hit meets a fireproof plastic layer that still has points. Metal armor in
  front takes its normal share first. The points come off the whole hit, including the part that goes on through
  that layer: 8 points with 2 less against 3 points of fireproof armor leave 3 inside, not 5. A hit that meets no
  such layer (the armor is already gone) does normal damage inside. Tires and people on foot are never reduced.
- The reduction is applied once, at the first armor the hit meets. Damage that passes through to the far facing is
  not reduced again. A hit on a cycle's side meets no cycle armor, so if it passes into the sidecar the sidecar's
  armor is that first armor.
- A burst from these weapons reaches only people on foot here, and people are never reduced.
- It applies to car, cycle, sidecar and wheel-shroud armor, each by its own armor kind, and to these weapons on a
  tripod.
- The fire modifier follows the existing rule: fireproof armor stops it unless damage gets past the armor.
- Custom weapons can set the same number on the item sheet. The field is new and starts at 0, so saved weapons are
  unchanged.

**Limits.**
- The six-rocket pod is entered. The page prices it as a single rocket is priced (twice the price, half again the
  weight: $900 and 225 lb), and gives each of its rockets a fire modifier of one half for one turn. A weapon's fire
  modifier can now be a half; the points a target collects in a turn are added before the fire roll, so two
  rockets that hit make one point and a lone half makes none. Saved weapons keep their whole numbers.
- The book bars mixing incendiary and plain rounds in the twin-die launcher's magazine, and bars an incendiary
  rocket from also being armor-piercing. Both hold already, because a weapon holds one kind of round.
- Other guided rockets the book lists for this warhead are not in the catalogue.

Tests: `tests/ammunition-variants.test.mjs`.

## Taking over from a driver who is out (Classic p. 30)

While the vehicle moves, someone aboard can take the controls from a driver who
is killed, unconscious, stunned or gone. "Take control" is on the vehicle sheet.
- **Cycle:** only the passenger of an attached sidecar. They can steer but not
  brake or accelerate, so the cycle still slows by 5 mph a turn. They can fire
  any weapon, the cycle's included, but not in a turn in which they steer.
- **Any larger vehicle:** a gunner or passenger in the front seat. Every
  maneuver, hard braking included, is at +D2. Each turn they can use the vehicle
  controls or weapons, not both.
- Front seats aren't recorded, so the player says who sits there. A vehicle has
  at most two, so only one person can take over; the GM can correct the choice.

*Our readings.* *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- Taking control needs no roll; the page gives none.
- The +D2 is in the paragraph on larger vehicles, so a sidecar passenger doesn't
  have it.
- Changing speed and every maneuver use the controls. Going straight doesn't. In
  a turn in which the front-seat substitute fires, nobody holds the accelerator
  and the vehicle slows by 5 mph.
- "Weapons" includes hand weapons.
- The substitute drives with their own skill and unskilled penalty. The driver's
  reflex bonus is lost (p. 30).
- Once the vehicle stops, a new driver needs the driver's seat, which takes
  five turns. Until then the vehicle can't move off.
- A driver who is able again has the controls back when that phase ends.
  Whoever steered that turn still fires nothing until the next one.

Pure rules: `module/rules/substitute-driver.mjs`. Tests:
`tests/substitute-driver.test.mjs`.

## Changing drivers in a stopped vehicle (Classic p. 30)

Once a vehicle without an able driver has stopped, anyone else aboard can take
the driver's seat. It takes five turns (25 phases). From the same phase of the
sixth turn the new driver may accelerate and fire. The action is on the
character sheet with the doors and seats.
- The old driver is put out in a free square on the chosen side. If they had
  already left, the change still takes five turns. *Our reading,
  decided December 25, 2026, under Sacha's standing instruction on edge cases.*
- The new driver does nothing else meanwhile. The change is cancelled if the
  vehicle moves or is destroyed, the new driver is knocked out, or the old
  driver can drive again.
- The two swap crew places, so the old driver keeps a reserved seat and can
  board again later. No door needs to be open; the five turns cover it.
- The new driver uses their own skill, without the +D2 of a substitute. The old
  driver's reflex bonus is lost.

Tests: `tests/change-driver.test.mjs`.

## Concussion from rams (optional, Classic pp. 21-22)

*Sacha's ruling, 2026-12-25:* a world setting, "Concussion from rams (optional
rule)", off by default.

When it is on, everyone in a vehicle that collides rolls two dice against a tenth
of its speed change, rounded up. A lower roll stuns them for as many phases as they
missed by, lasting no shorter than the remainder of the turn. A harnessed safety seat, impact
armor and a roll cage each add 1. If the driver is stunned, the collision's
control hazard is D2 harder.
- *T-bone:* both vehicles use the ramming vehicle's speed change.
- *Sideswipe:* speeds don't change, so nobody rolls.
- *Fixed objects, ditch falls, rubble and crash barriers* count too (p. 22).

*Our readings.* *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
The phase of the collision counts as the first one stunned. A
harness must be fastened, as for the seat's damage protection. A cycle's roll cage
doesn't cover the sidecar. The D2 applies only if the driver could act before the
collision, and it covers whoever is at the controls. A target of 2 or less can't be
missed, so it isn't rolled.

*Not covered:* hitting a pedestrian, falls and vaults, and collisions the GM
resolves by hand. The collision preview shows the hazard before any D2.

The dice are rolled with the collision's damage, before anything is saved. The stuns
are part of the recorded collision, so a repeat can't apply them twice.

Pure rules: `module/rules/ram-concussion.mjs`. Service:
`module/services/ram-concussion.mjs`. Tests: `tests/ram-concussion.test.mjs`.

## Rulings on #37's Classic questions, 2026-12-25

Sacha accepted every recommendation, so these stay as built:
- *Missed shots (p. 37):* a second miss goes no further, and automatic fire
  doesn't carry on.
- *Weather at night (p. 27):* only the worse penalty counts.
- *"Bad road" (p. 28):* only oil and gravel give the -1 to hit.
- *Component fires (p. 30):* one fire roll a turn; mines and grenades don't count
  as enemy fire.
- *Explosions (p. 31):* one die for each victim; walls protect, other vehicles don't.
- *Lost drivers (p. 30):* no extra difficulty on the crash, no roll to take over, and
  no +D2 for a sidecar passenger who steers.
- *Spin recovery (p. 18):* one try in each phase the vehicle moves. Breaking off the
  T-stop that can follow was left to the GM until December 25, 2026 (see "Turning
  into the skid out of a forced sideways stop").
- *Power drain above top speed (p. 50):* not built until something can take a vehicle
  past its top speed.

## Charge for trips and recharges (Classic p. 50)

- *Trips.* Each mile uses full charge x speed / (top speed x 100). A full charge
  lasts 100 miles at top speed. The owner records the miles and speed between
  encounters. A trip the charge can't cover is refused, with the miles it can.
- *Recharges.* $1 for every five units from the vehicle's service funds, and ten
  minutes. It always fills the power unit.

*Our readings.* *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
A trip's use is rounded up to a whole unit, because charge is
kept in whole units. Driving during an encounter uses none: a one-second turn
at top speed is a few hundredths of a percent of the charge.

**Decided (2026-12-25, PM under Sacha's authorization; flagged in final summary
to Sacha):** keep the printed formula as built (Q168). The page also says a
vehicle goes about 200 miles at 60% of top
speed. Its formula gives 167, and the formula is what we use. The extra drain above
a power unit's top speed waits until something can take a vehicle past it. Where a
recharge is for sale is left to the GM.

Pure rules: `module/rules/power-supply.mjs`. Service:
`module/services/power-supply.mjs`. Tests: `tests/power-supply.test.mjs`.

## Where a vault lands (Classic p. 18)

A vault flies 1-6 inches and turns two sides for each, so after an odd number it
lands on its roof and after an even number on its wheels. Before, it always
landed on its roof, and all its tires took the vaulting damage.
- Only the tires on the side it goes over take 3d6 each. A cycle's two tires and
  a trike's single one are on both sides.
- The side that lands takes collision damage at the speed the vault began at.
- It then rolls on from the side it landed on. The driver can't change its speed
  once the vault is due.

*Our readings.* *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
The crash's left or right die gives the side it goes over. On its
wheels, each tire takes the landing damage, as p. 16 says for a roll over an edge;
with no tires left the underbody takes it.

**End over end.** After a tight enough bend or hard enough swerve, the vehicle flips end over
end from its front tires, so those take the 3d6. The page doesn't say how tight or
hard. *Sacha's ruling, 2026-12-25:* D4 or more. *Our readings, decided the
same day under the standing instruction on edge cases:* that is the
maneuver's own difficulty from its angle, so a bend of 60 degrees or more, or a
swerve of 45 or more. A controlled skid counts by its bend or swerve. The road, reversing and who drives
don't count. In reverse the back tires lead, so they take the damage. The landing side
is the same either way.

The vehicle's own weight still sets the damage modifier, as before (see "Vault
audit boundary").

Pure rules: `module/rules/crash-endings.mjs`. Tests: `tests/vault-landing.test.mjs`.

## When handling recovers: Sacha's ruling, December 26, 2026 (Issue #34)

Classic 2014 disagrees with itself: p. 9 restores handling at the end of each
turn, p. 40 at the beginning. Sacha ruled for p. 40. The amount and its limit
are unchanged.

- **Order.** When the GM advances from phase 5, everything that ends the turn
  comes first: the phase's hits, fire and what it burns, engine faults, speed
  losses (a spin or roll included), nearby explosions, and an edge drop's slide.
  Handling recovers next. Off-road wear, road hazards and contacts of the new
  turn follow.
- **What changes in play.** Handling lost as a turn ends is recovered from at
  once. A tire that burns away at the end of the turn leaves -6, then the next
  turn's recovery is added. Before, that recovery had already been used.
- **Whose skill counts.** The driver as the turn begins: one put out of action
  by the turn's fire gives nothing, and one who has just taken the controls
  gives their own skill.
- **Spinouts.** A spinning or rolling vehicle recovers like any other. A try to
  end a spinout is still rolled at -6 (p. 18), whatever the handling.
- **Encounter start.** Vehicles start at full handling, so the first recovery
  comes with turn 2. A vehicle cannot join an encounter under way. A person who
  gets out of one can, and has no handling.
- **Encounters under way at the update.** The next recovery comes with the next
  turn, once. If an earlier version had applied the end of a turn but not
  finished the advance, its saved record shows the recovery was made, so it is
  not made again. The vehicle's `turnState.recovered` names the turn it last
  recovered in, so an advance tried again does not repeat it either.

Tests: `tests/handling-recovery.test.mjs`. Not run in live Foundry.

## How spinouts and rolls end (Classic p. 18)

A spinout or roll is over once the vehicle has stopped. Before, the record
stayed, and the spin or roll started again with the next acceleration.

**Recovering from a spinout.** The driver rolls for control at handling -6. On a
success the spin stops, and what follows depends on where the vehicle faces:
- *Along its travel:* it drives on.
- *Sideways:* it goes straight into a T-stop, with that maneuver's difficulty,
  control roll and crash modifier. The 20-35 mph limit is for choosing a T-stop,
  so it doesn't apply.
- *Backward:* it now moves in reverse. Above its reverse limit (a fifth of top
  speed, p. 14) it loses at least 5 mph a turn until it is under it.

*Our readings, confirmed by Sacha December 25, 2026:* one try in each phase the vehicle moves, before it moves. Facing
goes to the nearest quarter turn, and exactly halfway counts as sideways. The
page also lets the driver break off that T-stop by turning into the skid; it
doesn't say what that costs. Sacha ruled on that on December 25, 2026: see
"Turning into the skid out of a forced sideways stop" below.

**After a roll.** The quarter-rolls made give the side the vehicle lies on. It can
be driven on only if upright on its wheels with working tires remaining on at least
three corners. No cycle can be driven after rolling. Otherwise its speed can't change until the
GM clears the mark ("Clear edge landing, roll or fall"). While it rolls, the driver
can't change its speed.

A spinning or rolling vehicle loses 20 mph a turn even without a driver or
working power plant; the driverless 5 mph used to replace it.

Pure rules: `module/rules/crash-endings.mjs`. Tests:
`tests/crash-endings.test.mjs`.

## The engine fault table in play, December 25, 2026 (Issue #28, step 3)

**Source.** Compendium, second edition (1990), p. 53. Still dormant: the
designer cannot build a combustion engine yet.

**What happens in play.**
- Each recorded hit on a working engine rolls on the fault table at the phase
  end: two dice, plus one for each full 5 points of that hit. A hit that
  destroys the engine rolls nothing.
- Smoke and a "grinding" result that finds nothing worse are reported and leave
  nothing behind. Every other result is saved on the engine as a fault.
- At the end of each turn the engine's faults move on one second:
  - the four wear faults count the seconds the engine runs and roll on the
    table again, at their own modifier, each time their period is up;
  - a transmission fault takes 5 mph of acceleration and 10 mph of top speed,
    and the vehicle slows to the new top speed;
  - a cooling fault may seize the engine from the 11th second it runs, an oil
    fault from the 4th (on a 5 as well with a turbocharger);
  - a fuel fault rolls a 2 in 6 fire check and stops the engine at its time;
  - a breakdown slows the vehicle 15 mph a turn to 20 mph, then kills the
    engine 5 seconds later. It cannot accelerate meanwhile.
- A seized or dead engine has 0 DP, is marked ruined and is switched off. A
  stalled or ruined engine draws no fuel, so the vehicle cannot accelerate or
  start.
- Recalculating a vehicle's performance keeps a transmission fault's loss.

**How it is saved.** `system.gas.faults` (one record of each kind),
`system.gas.stalled` and `system.gas.ruined` on the engine item. Hit rolls are
part of the phase-end settlement's single update. A turn's fault changes go
into the existing end-of-turn update with the vehicle's other fields.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
18. *A fault of a kind already running is not added twice.* The running one
    carries on. A second "breakdown with fire" still lights the fire.
19. *Faults are rolled at the end of the phase the hit happened in*, not in the
    middle of it, with the tank breaches.
20. *A stopped engine's wear, cooling, oil and fuel faults do not advance.* A
    transmission fault and a breakdown advance every turn, engine on or off,
    until the engine is destroyed or ruined. Then every fault stops, and a
    finished breakdown's record is removed.
21. *"Runs" means working, dry, switched on, fed and not stalled.*
22. *The oil slick is due once*: when the gauge drops at 5 seconds, or when the
    engine seizes before that.
23. *A cooling fault's turbocharger does not matter.* Only the oil row names it.
24. *A breakdown met at 20 mph or less keeps its speed* for the 5 seconds, and
    the turn it is met is the first of them. A turn spent slowing to 20 mph is
    not one of the five.
25. *One turn ends an engine once.* A breakdown is settled before the other
    faults. When it kills the engine, no seize or fuel check is made that turn.
    When the engine seizes instead, the breakdown says nothing more and forces
    no speed. A transmission fault counts the turn either way.
26. *A breakdown cannot slow a vehicle in flight.* While it is still slowing
    it waits for the landing: no turn is counted and nothing is reported. The
    last 5 seconds, once begun, run on in the air.

**Limits.**
- The oil slick and the patch of burning fuel are laid on the scene since
  "An engine's oil slick and burning fuel on the scene" below.
- Trips now count towards all four wear checks. See “Engine wear on trips” below.
- Repairing a fault came later: see "Repairing engine faults and fuel tanks,
  and engine upkeep" below.
- Fire's own damage to the engine each turn rolls no fault.
- The boost bottle came later: see "Turbo lag, the boost bottle and the
  combined unit" below.

Rules: the fault functions in `module/rules/gasoline.mjs`. Service:
`module/services/gasoline.mjs`. Tests: `tests/gasoline-faults.test.mjs`.

## Squash-head shells, December 25, 2026 (Issue #27, step 3)

Source: Compendium, second edition (1990), p. 81; metal armor's usual loss is Classic p. 50. Hidden in a world until
its GM allows the publication. Name ours.

| Weapons | Damage | Price of a shot | Weight of a shot | Metal armor loses a point on |
|---|---|---|---|---|
| Recoilless launcher, anti-armor gun, four-die heavy cannon | unchanged | ×1.5 | same | each die of 4, 5 or 6 |

**The rule.** A weapon may carry `metalLossFrom`, the lowest die that costs metal armor a point. `penetrateArmor`
uses it in place of the usual 6 (5 for a burst weapon). Zero means the usual rule. The damage metal stops is
unchanged, and the loss never exceeds the metal there.

**Decisions.**
- The shell keeps the weapon's burst; the book changes nothing else.
- The number travels with the hit to every armor step that already counted the dice: car, cycle, sidecar and
  wheel-shroud armor, the far facing, and these weapons on a tripod.
- Custom weapons can set it on the item sheet. The field is new and starts at 0, so saved weapons are unchanged.

**Limit.** The book also lists a tank gun for this shell; that weapon is not in the catalogue.

Tests: `tests/ammunition-variants.test.mjs`.

## Antipersonnel rounds, December 25, 2026 (Issue #27, step 3)

Source: Compendium, second edition (1990), p. 80. Hidden in a world until its GM allows the publication. Name ours.

| Weapons | Damage | Price of a shot | Weight of a shot | Effect |
|---|---|---|---|---|
| Standard gun, rotary gun | unchanged | ×5 | same | Double damage to a person on foot |

**The rule.** A weapon marked `antipersonnel` doubles the damage of a hit on a person on foot
(`onFootDamage` in `module/rules/combat.mjs`). In an area sweep it does the full rolled damage to each person hit,
where a plain round does half (`areaSweepDamage` in `module/rules/area-sweeps.mjs`).

**Decisions.**
- "Full damage to all targets" in a sweep is read as the rolled amount, not twice it: the doubling cancels the
  sweep's halving. This is our reading of one sentence, confirmed by Sacha December 25, 2026.
- People inside a vehicle are not on foot and take normal damage, as do vehicles, tires and objects.
- The doubling comes before body armor, like any damage.
- It applies to aimed fire, to a missed shot that carries on to a person, to sweeps, and to these guns on a tripod.
- The field is new and off for every saved weapon. It is not on the item sheet.

**Hand weapons.** The page also sells these rounds for light and heavy pistols, machine pistols, submachine guns
and rifles. Each of our five matching weapons has a second entry loaded with them: the same weapon, five times
the price of a round, double damage to a person on foot and normal damage to a tire or vehicle
(`personalDamage` in `module/rules/personal-equipment.mjs`).
- The loaded weapon has its own profile (`module/rules/personal-rounds.mjs`), so its spare clips and refills carry
  the round's price, and a plain clip does not fit it. That keeps one kind of round in a weapon, as on vehicles.
- Holster slots, clip sizes and bulk, and the bayonet go by the weapon itself, so they are unchanged.
- "Rifles" is read as the plain rifle. The assault rifle and the anti-armor rifles are separate rows in the
  weapon list and are not given the round. This is our reading, confirmed by Sacha
  December 25, 2026.
- No saved item changes: a weapon bought before this keeps its plain rounds.

Tests: `tests/ammunition-variants.test.mjs`, `tests/hand-rounds-pod-incendiary.test.mjs`.

## Tracer rounds, December 25, 2026 (Issue #27, step 3)

Source: Compendium, second edition (1990), p. 81; sustained fire is Classic's. Hidden in a world until its GM allows
the publication. Name ours.

| Weapons | Damage | Price of a shot | Weight of a shot | Effect |
|---|---|---|---|---|
| Standard gun, rotary gun, automatic cannon | 1 less on every die | same | same | Sustained fire gives +3 on the third turn |

**The rule.** A weapon marked `tracer` earns +1 on its second consecutive turn at the same target and +3 from the
third, where a plain weapon earns +2 (`sustainedLimit` and `nextSustained` in `module/rules/combat.mjs`).

**Decisions.**
- The book says a third-turn bonus of +3 "is possible". We read that as: the third turn's +2 becomes +3. The other
  reading, a fourth turn at +3 after a third at +2, is not what is built.
- The damage loss is part of the entry's formula: one die less one, two dice less two, three dice less three. A
  hit on a person on foot still does at least 1, as for any weapon.
- It applies to these guns in a vehicle and on a tripod.
- The field is new and off for every saved weapon. It is not on the item sheet.

**Limit.** The book mixes tracers into whatever the gun is already loaded with, at that load's price and weight.
A weapon holds one kind of round here, so tracers are entered only with plain rounds.

Tests: `tests/ammunition-variants.test.mjs`.

## Loads for the spike, mine and igniting-oil layers, December 25, 2026 (Issue #27, step 3)

Source: Compendium, second edition (1990), pp. 80–81. Hidden in a world until its GM allows the publication. Names
ours. Each load is its own catalogue entry: the layer itself, sold holding that load.

| Entry | Layer | A round | What the field does | Page |
|---|---|---|---|---|
| Explosive-tipped spikes | Spike dropper | $50, 5 lb | 1d+1 to each tire, 1d−1 to a solid tire; then the counter is gone. No burst. | 80 |
| Dummy mines | Mine dropper | $10, 5 lb | Nothing. | 80 |
| Wide-trigger mines | Improved mine dropper | $150, 10 lb | A plain mine's damage (2d underbody, 1d tires), set off from ½ inch away where others need ¼ inch. | 81 |
| Flat-charge mines | Improved mine dropper | $100, 10 lb | 1d+3 to tires, 1d−2 to the underbody. | 81 |
| High-temperature fuel | Flaming oil jet | 4× price, 1½× weight | 1d where the plain slick does 1d−2; fire modifier 4 for one more turn; the slick burns two turns. | 81 |

**The rule.** The weapon carries the load (`fieldLoad`), the field it drops carries it too (`load` on the field's
flag), and `zoneEffect`, `zoneProximity` and `hazardTiming` in `module/rules/hazards.mjs` read it. A field with no
load, or with one its layer cannot hold, is the plain field, so every saved field and weapon is unchanged.

**Decisions.**
- Explosive spikes go off when plain spikes would strike: the same trigger die, the same tires. The page says only
  that a vehicle hitting them sets them off. Solid tires take 1d−1 in place of the half damage plain spikes do to
  them. Racing slicks still take double, since these are spikes. People on foot are treated as with plain spikes.
- A set-off spike counter is removed the way a mine counter is, and is recorded as gone off if it cannot be removed.
- Dummy mines roll the usual trigger die and report no effect. Set off by remote control they do nothing and
  throw no burst. The entry's name and the field's data say what they are: Foundry sends both to every player, so
  the deception is at the table, not in the data.
- Wide-trigger mines keep the usual chances: 1–4 on direct contact, 1–2 from beside the counter.
- Flat-charge and wide-trigger mines keep the burst every mine has; the page does not take it away.
- High-temperature fuel: the page gives a burn duration of 1 and also says the burning oil lasts two turns. We
  read the first as how long the fire modifier stays on a vehicle and the second as how long the slick burns
  (ten phases after it lights, where the plain slick burns twenty-five). This is our reading of two sentences,
  confirmed by Sacha December 25, 2026.

**Not entered.**
- Napalm mines were entered later; see "Napalm mines" below.
- Beacon mines were entered later; see "Beacon mines" below.
- Proximity fuses were entered later; see "Proximity fuses for mines" below.
- Mixed loads in one magazine (Sacha's decision to leave for now).
- The load is not on the item sheet; a custom layer gets one by starting from a catalogue entry.

Tests: `tests/dropped-loads.test.mjs`.

## Glow paint, December 25, 2026 (Issue #27, step 3)

Source: Compendium, second edition (1990), p. 80. Hidden in a world until its GM allows the publication. Name ours.
Entered for the paint dispenser: four times the price of a shot ($40), the same weight.

**The rule.** A vehicle that drives through a glow paint cloud is coated as by paint and is also marked as glowing.
At night, fire at a glowing vehicle takes a night entry of −1 where it would take −3, and none at all from a
firer whose night optics had already cut it to −1 (`glowNight` in `module/rules/searchlights.mjs`). The mark is
read with the searchlight conditions, so it applies to vehicle weapons, hand weapons, tripods and area sweeps.

**Decisions.**
- The page does not say how long the paint glows. The mark lasts for the rest of the encounter and is cleared when
  the next one starts. This is our choice.
- A searchlight on the target still removes the whole night entry.
- Only vehicles are marked, as the page speaks of a vehicle. A person on foot who walks through the cloud is not.
- Grenades are aimed at a point, not at a vehicle, and get no benefit.
- The page offers this paint for any paint weapon. The dispenser is entered here; the paint bag launcher's glow
  bags came later (see "Glow paint bags for the paint bag launcher"). The pigment capsule is not entered.

**Still not entered from pp. 80–81 and 90, each for want of a rule.**
- Flare rounds: they light an area, and no area lighting exists yet (entered later, see "Flare rounds" below).
- Smoke and tear gas rockets: they lay a line of clouds, and the page does not say where the line lies (entered
  later with the 1992 catalogue's answer, see "Smoke and tear gas rockets" below).
- Training paint rounds (p. 90): a hit must do nothing at all, and the firing code gives a person on foot at least
  1 point from any hit. That needs changes in each firing path (entered later, see "Training paint rounds" below).
- Burning-oil and ice rounds: their weapon is not in the catalogue yet (step 4).

Tests: `tests/glow-paint.test.mjs`.

## Heavy-duty dispensers and their larger counter, December 25, 2026 (Issue #27, step 4)

Source: Compendium, second edition (1990), p. 79. Hidden in a world until its GM allows the publication. Names ours.

| Entry | DP | Price | Weight | Spaces | Shots | A shot | Lays |
|---|---|---|---|---|---|---|---|
| Heavy-duty smoke dispenser | 4 | $500 | 50 lb | 2 | 10 | $40, 20 lb | Smoke |
| Heavy-duty paint dispenser | 3 | $800 | 50 lb | 2 | 10 | $40, 8 lb | Paint |
| Heavy-duty oil dispenser | 4 | $500 | 50 lb | 3 | 10 | $40, 8 lb | Oil |
| Heavy-duty igniting oil dispenser | 4 | $550 | 60 lb | 3 | 10 | $140, 8 lb | Burning oil |

**The rule.** A dispenser marked `heavyField` lays a counter 2 inches long and 1 inch wide, where the plain one lays
1 inch by ½ inch (`droppedFieldSize` in `module/rules/equipment.mjs`). Everything a field does is read from the
counter's own outline, so the cloud or slick works as the plain one does over the larger area. Saved weapons and
fields are unchanged: the mark is new and off.

**Decisions.**
- The page prints the size as "1 × 2" for three of these and "2 × 1" for the fourth. We read all four as the same
  counter, laid with its long side along the vehicle's path: twice the plain counter's length and twice its width.
  This is our reading, confirmed by Sacha December 25, 2026.
- From a side mount the counter lies against that side, as the plain one does.
- The heavy igniting oil dispenser keeps the plain one's damage, fire modifier and burn time; the page changes
  only the size.
- High-temperature fuel and glow paint are sold for the heavy igniting oil and paint dispensers too, since their
  pages offer them for any such weapon.

**Not entered from this page yet.** The cloud bomb and the flame cloud weapons, with the flame cloud streamer
(step 7). The two ice dispensers and the gas streamer were entered later; see "Ice dispensers and ice patches"
and "Cloud streamers".

Tests: `tests/heavy-droppers.test.mjs`.

## Designing a vehicle with a combustion engine, December 25, 2026 (Issue #28, step 4)

**Source.** Compendium, second edition (1990), pp. 52–53 (engines, tanks and
modifications), p. 55 (top speed) and p. 83 (beam battery). Hidden until the
world's GM allows the publication. A vehicle built while it was allowed keeps
working if it is hidden later.

**What the designer does.**
- The power unit list offers the thirteen combustion engines beside the
  electric plants. An engine brings its own price, weight, spaces, DP and
  power factors; its top speed uses the 240 formula.
- Engine modifications are chosen in the design and change the engine's price,
  weight, spaces and power as the pure rules of step 1 work them out.
- A fuel tank is added with a type and a size in whole gallons. A beam battery
  is added as its own part and gives 100 power units for beam weapons.
- The first build creates the engine item with its engine and modifications
  recorded, which is what the rules in play read.

**How it is saved.** `system.design.plant` holds the engine key and the new
`system.design.engineMods` list holds the modifications. The list is empty on
every existing vehicle, so no migration is needed.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
27. *The design weighs and prices each tank full.* The page prices fuel by the
    gallon; a new vehicle is delivered with full tanks.
28. *Installed tanks share their space.* The 5 free gallons are counted once
    for the vehicle, not once for each tank.
29. *A plain turbocharger's acceleration is not in the design's figure.* It
    applies only after turbo lag (built later; see "Turbo lag, the boost
    bottle and the combined unit" below). A supercharger's 5 mph always
    applies.
30. *A cycle or trike may take any engine that fits its spaces and load*: the
    book says cycles can use these engines and prints no size limit.
31. *A combustion engine must have at least one installed tank.* A tank is
    installed in the vehicle, never carried as cargo: the page gives tanks no
    cargo size.
32. *Tanks and beam batteries are added only to a design with a combustion
    engine.* An electric plant reads no engine modifications; fitting one in
    place of an engine clears them from the design.
33. *A tank's repair is priced from the empty tank's price*, an engine's from
    the engine's price with its modifications.

**Limits.**
- Engines, tanks and batteries went in before the first build only. Buying
  and replacing them through the paid services came later (see "Buying
  engines, tanks and beam batteries").
- Fuel use on trips, refuelling and the beam battery's recharge came later;
  see "Fuel use, refuelling and the beam battery's recharge" below.
- The boost bottle came later; see "Turbo lag, the boost bottle and the
  combined unit" below.
- No live Foundry check was possible; the sheet controls are listed on #186.

Rules: `construction` in `module/rules/construction.mjs`, `fuelTankPart` and
`beamBatteryPart` in `module/rules/gasoline.mjs`. Service: the `fuelTank` and
`beamBattery` commands and `buildVehicle` in `module/services/gameplay.mjs`.
Tests: `tests/gasoline-design.test.mjs`.

## Bunks and the field radio, December 25, 2026 (Issue #27, step 2)

Source: Compendium, second edition (1990), pp. 90 and 47. Hidden in a world until its GM allows the publication.
Each number was read from the entry on its page; names and descriptions are ours. These are two of the four rows
that the carried-gear section above left out because each needed a rule.

| Key | Page | Cost | Weight or bulk | Spaces | Damage points | Rule |
|---|---|---|---|---|---|---|
| `bunk` | 90 | $500 | 100 lb | 2 | 1 | One for each passenger; only in a van or larger body; may use cargo space |
| `fieldRadio` | 47 | $500 | 3 GE | n/a | 1 | Worn on the back; struck first on a 1 when its wearer is hit |

**Bunks.** A design that holds a bunk, installed or in cargo space, is refused unless its body is a van, the
largest body built so far. The larger bodies of #28 join `BUNK_BODIES` as they arrive. The book prints no damage
points for a bunk; it holds 1 like the other carried gear. It has no other effect in play.

**Field radio.** The book gives it the worn medical kit's rule (Classic p. 46) in the same words, so it uses the
same code: when a weapon hit injures the wearer, one die is rolled, and on a 1 the radio takes the damage first, up
to its 1 damage point, and the rest goes on to the wearer. Falls, collisions and fire exposure are not such hits. A
destroyed radio is no longer rolled for.

Choices made here:

- The radio and the portable medical kit are both worn like a backpack, so a person wears one of them at a time.
  The book states no limit; this keeps one worn back unit and one die for it. A carried one is unaffected.
- Putting the radio on or taking it off uses the kit's two-second change. The book gives the radio no time of its
  own.
- The radio is 3 GE worn or carried; the book prints one figure.
- Its 25-mile range and what can be said over it are for the referee, as with the vehicle radio.

Rules: `module/rules/personal-gear.mjs`, `module/rules/construction.mjs`. Data: `module/data/equipment.mjs`,
`module/data/personal-equipment.mjs`. Tests: `tests/compendium-bunks-field-radio.test.mjs`.

The satellite station (p. 90) was added later: see "Satellite station" below. Training paint rounds (p. 90) belong with the ammunition variants of step 3.

## Hand-to-hand weapons and the derringer, December 25, 2026 (Issue #27, step 2)

Sources: Catalog from Hell (1992), p. 133, and the 2039 Catalog Update (1989), p. 38. Each book is its own
publication (`catalog-from-hell-1992`, `catalog-2039-1989`), hidden in a world until its GM allows it. Each number
was read from the page image; names and descriptions are ours.

| Key | Bulk | To hit | Damage | Price | Also |
|---|---|---|---|---|---|
| `axe` | 3 GE | 9 | 1 die | $50 | Damages vehicle armor |
| `hatchet` | 1 GE | 8 | 1 die - 2 | $25 | Damages vehicle armor |
| `chainsaw` | 4 GE | 9 | 1 die + 1 | $150 | Rolling 2 to hit breaks it |
| `knife` | 1 GE | 5 | 1 die - 4 | $25 | |
| `machete` | 2 GE | 7 | 1 die - 3 | $75 | |
| `spear` | 3 GE | 7 | 1 die - 2 | $50 | |
| `sword` | 2 GE | 7 | 1 die - 1 | $200 | |
| `derringer` | none | 8 | 2 points | $30, $1 a shot, 2 shots | First one has no bulk; each further one 1/4 GE |

The page's bayonet knife has Classic's numbers and stays Classic's `blade`. The knife's to-hit number of 5 is as
printed.

**Rules built for these entries.**

- *Own damage.* A blade's strike rolls one die with that weapon's modifier. A person who is hit takes at least 1
  (Classic p. 45), with Martial Arts and armor spikes added as before.
- *Tires.* Every entry on the page, like Classic's knife (p. 47), damages people and tires. A blade may now strike a
  chosen tire of an adjacent vehicle: it rolls to hit with the tire's -3, and the tire takes the bare result, which
  can be 0. This applies to Classic's bayonet knife too, which could not strike a tire before.
- *Vehicle armor.* Only the axe and hatchet say "vehicles". They roll to hit against the facing they stand beside
  and damage it. This is a weapon attack: it does not ruin the weapon and is not the one improvised strike a turn.
  Other blades are refused against armor.
- *Chain saw.* If its to-hit roll is a natural 2 it breaks (0 DP) in the same update as the attack, and a roll of 2
  always misses. The book calls the repair an easy job for a mechanic; no repair action for hand weapons exists, so
  a GM restores its damage point.
- *Derringer bulk.* `personalLoad` counts no bulk for the first derringer carried and 1/4 GE for each one after.
  It fits a vest's pistol slot. Packed in a backpack it counts 1/4 GE there, since only one carried on the person
  is free.

Choices made here:

- Only the bayonet knife fits a rifle. Only it and the small knife fit a vest's knife slot.
- Which tire a person on foot can reach is not checked; the player names the tire and the GM judges the position,
  as for other melee strikes.
- The catalogue marks nothing on this page as barred from sanctioned duels.

Not entered from the same rows of the work list: the flak jacket (2038, p. 31) needs a second worn layer with its
own die in the hit records; the hand flare launcher (2038, p. 33) waits for the flare rules of step 3; the Dueltrack
hand weapons (p. 16) belong to its low-tech setting, with half-die damage and reload times of their own.

Rules: `module/rules/personal-blades.mjs`, `module/rules/personal-equipment.mjs`. Service:
`module/services/melee.mjs`. Data: `module/data/personal-equipment.mjs`. Tests: `tests/catalog-hand-weapons.test.mjs`.

## Catalogue vehicle weapons and gear that need only numbers, December 25, 2026 (Issue #27, step 2)

Source: Catalog from Hell (1992), pp. 19-20, 22, 23, 67 and 72, with the weapon table on pp. 200-202 as a second
reading of each weapon's row. Hidden in a world until its GM allows the publication. Names are ours.

| Key | Page | To hit | Damage | DP | Cost | Weight | Spaces | Shots | A shot | Effect |
|---|---|---|---|---|---|---|---|---|---|---|
| `lightGun` | 19 | 7 | 1 die - 1 | 2 | $850 | 100 lb | 1 | 20 | $20, 2.5 lb | Area effect |
| `heavyGun` | 19 | 7 | 2 dice - 2 | 4 | $1,500 | 250 lb | 1 | 20 | $50, 5 lb | Area effect |
| `heavyRecoilless` | 22 | 7 | 7 dice | 9 | $9,000 | 1,000 lb | 8 | 10 | $150, 15 lb | 2-inch burst |
| `superRocket` | 23 | 9 | 9 dice | 2 | $15,000 | 150 lb | 1 | 1 | none | 2-inch burst, one shot |

Carried gear with no game effect, entered like the Compendium's: `compactTelevision` (p. 67, $700, no weight or
space) and `deluxeGalley` (p. 72, $2,000, 500 lb, 8 spaces). Each holds 1 damage point, since the book prints none.

Choices made here:

- The rocket's burst radius is the table's (p. 202); its own entry says only that it bursts. It is volatile like
  the other rockets, so it counts among the weapons that can make a burning vehicle explode.
- For declaring weapons, the machine guns are small-bore and the launcher is large-bore, as the table groups them.
- The book marks the launcher and the rocket as military equipment and bars them from sanctioned duels (p. 6).
  That is a matter for the event's organizer; no rule reads it.
- The eight-space launcher fits one facing only on a van, where a third of the body is 8 spaces.

Not entered:

- Ammunition variants for these weapons. The book lets machine guns and the launcher take several special rounds;
  the variant lists here still name the Compendium's weapons only (entered later, see "The 1992 catalogue's rounds
  for its own weapons" below).
- Cargo racks for a pickup (p. 79): they add cargo space, can be shot at as a target of their own, and drop their
  cargo when destroyed. None of that is built.
- The heavy rotary machine gun (p. 20), which is a handling hazard to fire and has a mounting limit.

Data: `module/data/equipment.mjs`. Headings: `module/rules/weapon-declaration.mjs`.
Tests: `tests/catalog-vehicle-gear.test.mjs`.

## Racing slick tires, December 25, 2026 (Issue #28, racing step 1)

**Source.** Compendium, second edition (1990), p. 54 (the tire option) and
p. 15 (off-road). Hidden until the world's GM allows the publication; a
vehicle already on slicks keeps them.

**What it does.**
- A tire option beside steelbelted, radial, off-road and fireproof: four times
  the tire's price, twice its weight, one more DP and two handling classes.
  It cannot be combined with radial or off-road.
- Off-road the two handling classes do not count, and open country wears a
  slick two points where it wears another tire one.
- On oil, or in rain, snow or ice, a maneuver or hazard is D4 harder in all.
- Driving into an oil field is a D3 hazard.
- Tire spikes, debris and obstacles do double damage to slicks.

**How it is saved.** `system.design.slick` and `system.installedTires.slick`,
both off on every existing vehicle. A stored tire's key gains a marker only
when the tire is a slick, so tires stored before this change still match.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
34. *The D4 replaces what the slippery surface already adds*, it is not added
    on top: oil's D2 becomes D4, and ice, already D4, is unchanged.
35. *"Hitting" oil is driving into an oil field.* Rain, snow, ice and water
    are conditions the GM sets, so their D3 on arrival is the GM's to apply.
    The same goes for driving into a water region on the map: the D4 and the
    D3 are not applied there automatically.
36. *Double damage covers spike fields, debris, obstacles and open-country
    wear.* Mines, weapons and crash results are not doubled.
37. *A design fits slicks to every wheel.* The one-class bonus for slicks at
    one end only is not offered; it comes with the dragster and funny car.
38. *A handling class above 7 is always safe.* The control table's highest
    column, 7, is safe at every speed, so a higher class needs no new column.

**Limits.** The one point of wear for each ten minutes on an open road is the
GM's to apply. No live Foundry check was possible.

Rules: `SLICK` in `module/rules/construction.mjs`,
`module/rules/racing-slicks.mjs`, `terrainHandling` and `offroadTireWear` in
`module/rules/conditions.mjs`. Tests: `tests/racing-slicks.test.mjs`.

## Racing bodies, December 25, 2026 (Issue #28, racing step 2)

**Source.** Compendium, second edition (1990), p. 75; figures checked against
the page. Hidden until the world's GM allows the publication.

**What it does.** Three racing bodies join the body list under our own names:
the open-wheel racer, the two-seat sports racer and the short-track racer.
Each has the printed price, weight, load, spaces and armor figures.
- A racing body's suspension is part of its price and sets its handling
  class: 6 for the open-wheel racer, 5 for the other two.
- The open-wheel and short-track racers seat the driver only. The sports racer
  seats one gunner or passenger as well.
- The open-wheel and short-track racers cannot mount wheelguards.
- Engines, armor, weapons, chassis, tires and accessories are a car's.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
39. *The design's suspension choice stays at heavy for a racing body* and is
    not read: no cost, no handling. This keeps every rule that asks about an
    off-road suspension from finding one on a racer.
40. *The chassis still changes a racing body's load and price* as on any car.
41. *"Up to a two-space turret" is the ordinary car limit*, so nothing new is
    checked.
42. *Racetrack only is not enforced.* The GM decides where a racer may appear.

**Not offered yet.** The two remaining bodies on the page need rules of their
own first: acceleration of 20 mph, limits on the maneuvers they may attempt, a
longer and narrower counter for one of them, a lift-off body shell, different
tires front and rear, a limit on front weapons, turret arcs that depend on
where the engine sits, and a to-hit change by facing (a row for the table under Target size).
Race starts, laps, pit stops and crews (Dueltrack pp. 28–30) and slopes that
change speed (#29 audit) are not built either.

Rules: `RACING_BODIES` in `module/rules/vehicles.mjs`, `construction` in
`module/rules/construction.mjs`. Tests: `tests/racing-bodies.test.mjs`.

## Fuel use, refuelling and the beam battery's recharge, December 25, 2026 (Issue #28)

**Source.** Compendium, second edition (1990), p. 52 (mileage and the price of
fuel) and p. 83 (the beam battery); each number read from the page image.
Classic's own trip and recharge rule (p. 50) is unchanged for electric plants.

**What it does.** Three actions under Campaign service on the sheet of a
combustion-engined vehicle, all between encounters:
- *Record trip.* The miles and a steady speed give the fuel burned: miles over
  the mileage at that speed. The base mileage is the engine's with its
  modifications and holds at 60% of top speed. A trip the fuel cannot cover is
  refused, with the miles it can.
- *Buy fuel.* $40 a gallon from the vehicle's service funds, to fill the tanks
  or for a stated number of gallons.
- *Recharge beam battery.* $10 and two minutes; it always fills the battery.

**How it is saved.** A tank's `system.gas.fuel`, the service record and the
payment's ledger entry are one update of the vehicle, read back before the
result is reported. Nothing new is stored, so no migration is needed.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
43. *Fuel is kept to a hundredth of a gallon*, and a trip's use is rounded up
    to one. The page gives miles per gallon and no smallest measure.
44. *Tanks are drawn on and filled in the order the vehicle lists them.* The
    page treats several tanks as one capacity.
45. *A breached tank that still has DP can be filled and drawn on.* The page
    has it leak once and carry on "still holding fuel". A destroyed tank and
    one stowed as cargo are neither filled nor drawn on.
46. *The recharge is $10 and two minutes for each working battery*, whatever
    charge is left. The page gives one price for "a recharge".
47. *Buying fuel takes no recorded time.* The page gives none; the electric
    recharge's ten minutes are not borrowed.
48. *A trip needs a working engine that a fault has not stopped.* A stopped or
    ruined engine can still have its tanks filled.

**Limits.**
- Where fuel is sold, and for how much more or less than $40, is the GM's to
  decide; the page says prices vary by region.
- Driving during an encounter still burns nothing: a turn uses a few
  thousandths of a gallon.
- See “Engine wear on trips” below for trips interrupted by damage.
- No live Foundry check was possible; the sheet controls are listed on #186.

Rules: `module/rules/fuel-supply.mjs`. Service:
`module/services/fuel-supply.mjs`, reached through `powerService`. Tests:
`tests/fuel-supply.test.mjs`.

## Engine wear on trips, December 26, 2026 (Issue #596)

Compendium, second edition (1990), pp. 52–53. **Our reading.** Recording a trip
means the engine ran, even if it was switched off when the encounter ended.
The only between-encounter record of engine time is a trip. Service, upkeep
and elapsed world time say nothing about how long the engine ran.

Distance divided by speed gives hours. Count complete seconds, carrying the
fraction on the engine across trips until the last fault is repaired. Each
wear clock keeps its own progress across encounters. Check at 3,600, 600, 120
or 30 seconds, including the last second of a trip. Resolve ties in saved
order. A new fault starts counting on the following second. A duplicate
leaves the existing clock alone.

Use the encounter rules for faults that can stop or slow the engine. A trip
is one stretch at a steady speed. End it on a stall, seizure, engine death,
new fire or forced drop below that speed. An engine already breaking down
cannot set out. Check fuel for the requested trip before rolling, then charge
only for the distance covered at the starting mileage. The trip has no scene
on which to lay spills. A command needing over 4,096 individual steps asks
for shorter legs. Seconds with no possible event are skipped in bulk.

The trip log keeps the rolls and elapsed seconds with the fuel and engine
changes in a single vehicle update. The rounded minutes shown for travel
never advance wear. See `tests/fuel-supply.test.mjs`.

## Buying engines, tanks and beam batteries, December 25, 2026 (Issue #28)

**Source.** Compendium, second edition (1990), pp. 52-53 (engines, tanks and
modifications) and p. 83 (the beam battery) for the prices. The retrofit
charge, the mechanic's job and the paid stock are the ones every part already
uses (Classic pp. 41 and 52). Hidden until the world's GM allows the
Compendium.

**What it does.**
- *A combustion engine* is bought once the old one is out, like any power
  unit: any of the thirteen sizes, with any modifications the engine may
  carry. It is a Hard job. A replacement of the design's own engine keeps the
  design's modifications unless others are chosen.
- *A fuel tank* of any type and whole size, and *a beam battery*, are bought
  for a combustion-engined vehicle and installed as an Easy job.
- Each is checked against the design before any money moves: weight, spaces,
  and the rule that a combustion engine needs an installed tank.
- Fitting an engine sets the design's engine and modifications to its own, so
  the vehicle's acceleration, top speed and mileage follow.
- A taken-out engine goes back in with its own modifications and faults, and
  sells for its own price.

**How it is saved.** A bought engine is paid stock that names its engine and
modifications (`system.plant`, `system.gas`); the release of its installation
writes `system.design.plant` and `system.design.engineMods` in the same
update. A fitted battery adds 100 to `system.power.max` in that update, and a
battery taken out removes them with the salvage. The original engine and its
modifications are written into the original accessory plan
(`system.originalAccessories`) by the first purchase made for the vehicle, or
by the release of the first power unit fitted to it, whichever comes first.
Either happens before the design's modifications can change, so the original
engine is still known afterwards. No new field is stored and no migration
is needed.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
49. *A bought tank arrives empty and is priced empty.* Fuel is bought by the
    gallon. The design still weighs every tank full (reading 27).
50. *A bought beam battery arrives charged; a taken-out one goes back in with
    no charge.* The same as a bought power unit (Sacha, 2026-12-23).
51. *An engine with other modifications than the original design's is another
    engine* for the retrofit charge, even at the same size. So is a tank of
    another type or size.
52. *Installing a tank or a battery is an Easy job.* Neither has a repair
    difficulty in the Compendium, so each installs at its salvage difficulty
    (Sacha, 2026-12-23, for parts with no repair difficulty).
53. *An engine that replaces a combustion engine does not recharge the beam
    battery.* The battery is its own part.

**Limits.**
- An electric vehicle is changed to a combustion engine in two steps: see
  "Changing an electric vehicle to a combustion engine" below. The other
  direction works once the tanks and batteries are out.
- A vehicle built with tanks before this change recorded them under one
  shared key, so a replacement tank for it pays the retrofit charge.
- The modifications of an installed engine are changed one at a time: see
  "Changing one engine modification" below.
- No live Foundry check was possible; the sheet controls are listed on #186.

Rules: `purchasedPlantPart`, `partPurchaseQuote` and `accessoryDesignKey`
in `module/rules/purchases.mjs`. Service: `plantPurchaseRequest` and
`purchaseEnginePart` in `module/services/purchases.mjs`, the release in
`module/services/inventory-service.mjs`. Tests:
`tests/engine-purchase.test.mjs`.

## Repairing engine faults and fuel tanks, and engine upkeep, December 25, 2026 (Issue #28)

**Source.** Compendium, second edition (1990), p. 53, for the repair job each
row of the fault table names. Dueltrack (1986), pp. 8-9, for what the
Compendium leaves out: the cooling and fuel faults' repairs, a fuel tank's
repair and the engine's monthly upkeep. Dueltrack is a new publication
switch (`dueltrack-1986`), off until the world's GM allows it.

**What it does.**
- *Repair fault* is a service job on the installed engine, between
  encounters, with a mechanic and tools like any repair. One success removes
  the chosen fault.
  - The four wear faults: an Easy job for the mildest, Medium for the other
    three. No parts charge.
  - A transmission fault: a Hard job, garage tools only. Its lost speed
    returns with the repair.
  - An oil fault: a Medium job at a tenth of the engine's price.
  - A cooling fault (Dueltrack): an Easy job at a tenth of the engine's price.
  - A fuel fault (Dueltrack): a Medium job at one die x 10% of the engine's
    price. A repaired one lets a stopped engine start again.
  - A breakdown has no repair. The engine is replaced.
- *A fuel tank's repair* (Dueltrack) is an Easy job at a tenth of the empty
  tank's price for each point restored.
- *Engine upkeep* (Dueltrack) is paid by the month: $100 for a duelling
  vehicle, $500 for a racing one. It needs no mechanic.
- Without Dueltrack, a cooling fault, a fuel fault and a fuel tank cannot be
  repaired through the services, and upkeep is not offered. The refusal says
  so and names the setting.

**How it is saved.** The fault's removal, the service record and the payment
are one update of the vehicle through the funds ledger, read back before
anything is reported. Every die is rolled first and the engine is read again
after the rolls. No new field is stored and no migration is needed.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
54. *The engine's price is the design's engine with its modifications.* Each
    share of "the engine's cost" is taken from that.
55. *The wear and transmission repairs cost no parts.* The Compendium's table
    gives each a job and no price.
56. *One success clears one fault.* A failed job costs its time and no parts.
57. *The funds must cover the most a fuel fault's repair can cost (60% of the
    engine's price) before its die is rolled*, so a roll can never be refused
    for money afterwards.
58. *A ruined or destroyed engine's faults cannot be repaired.* A seized
    engine is replaced. So "shut off in time" for the oil and cooling faults
    means the engine has not seized.
59. *A tank repaired to its full DP is whole again*: losing all its DP later
    is a first breach.
60. *A racing vehicle, for upkeep, is one built on a racing body.* Dueltrack
    does not say how to tell the two apart.
61. *Upkeep has no effect in play.* The book gives a price and no penalty for
    skipping it, so paying it is only recorded.
62. *Damage to the engine itself keeps the Compendium's power-unit repair*
    (a Hard job at the general repair price). Dueltrack's Medium job at a
    tenth of the engine's price a point is not used, because the Compendium
    is the later book.

**Limits.**
- Dueltrack's salvage values (roadside parts at half the engine's price, each
  usable on a 1 in 6; a whole engine sold from a garage at 80%) are not
  built. They differ from the quarter-price sale Sacha ruled on 2026-12-23.
  Sacha settled this on December 25, 2026: a salvaged
  engine follows the quarter-price ruling (see "Sacha's answers for the large
  vehicles"). Since 2026-12-25 (Q166) that sale is Classic p. 52's half of
  the salvage value; see the #236 sale section.
- See “Engine wear on trips” above for checks between encounters.
- No live Foundry check was possible; the sheet controls are listed on #186.

Rules: `module/rules/engine-repair.mjs`, `serviceDifficulty` in
`module/rules/maintenance.mjs`. Service: `module/services/engine-repair.mjs`,
the tank branch of `performService` in `module/services/maintenance.mjs`,
the upkeep branch of `fuelService` in `module/services/fuel-supply.mjs`.
Tests: `tests/engine-repair.test.mjs`.

## Turbo lag, the boost bottle and the combined unit, December 25, 2026 (Issue #28)

**Source.** Compendium, second edition (1990), pp. 52-53, for turbo lag and
the boost bottle. Dueltrack (1986), p. 7, for the bottle's refill.
2036 Catalog Update (1986), p. 37, for the combined turbocharger and
supercharger; it is a new publication switch (`catalog-2036-1986`), off
until the world's GM allows it.

**What it does.**
- *Turbo lag.* A plain turbocharger adds its 5 mph of acceleration only on
  the turn after one spent at full acceleration. Any turn that gains less,
  holds speed or slows loses it until another full turn.
- *The boost bottle* is a one-space part ($500, 20 lb) for a combustion
  engine. It is added to a design, or bought through the paid services.
  - Opening one is a crew member's firing action for the turn.
  - For five turns, the one it is opened in included, the engine has 10 mph
    more acceleration and half again its top speed.
  - It burns one gallon of fuel and rolls once on the fault table at -3, at
    once.
  - Only one bottle works at a time.
  - From the end of the fifth turn, a vehicle above its own top speed loses
    10 mph a turn until it is back at or under it. This is not braking and
    has no hazard.
  - With Dueltrack allowed, a used bottle is refilled for $200.
- *The combined turbocharger and supercharger* is an engine modification:
  $3,500, a quarter of the engine's weight, 2 spaces. It adds 5 mph of
  acceleration at any speed, 5 more from 40 mph, and 20 mph of top speed. It
  adds no power factors and does not change mileage. It replaces a
  turbocharger, a variable turbocharger and a supercharger.

**How it is saved.** `system.turnState.turbo` ({encounter, turn}: the last
turn at full acceleration) is written with the speed change.
`system.turnState.boost` ({encounter, opened}) is written when a bottle is
opened, in one update of the vehicle with the bottle (`system.gas.spent`),
the fuel and any fault. The crew member's firing action is recorded first and
read back, and is given back if the vehicle's update does not land. The
slowing is part of the existing end-of-turn update. Both records are new
optional fields; existing worlds need no migration.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
63. *A turn at full acceleration is one that gains all the engine allows*,
    counting a turbocharger bonus already earned. The last, smaller step up
    to top speed counts.
64. *Lag applies in reverse as it does forward.*
65. *The boost's five seconds are five turns: the one the bottle is opened in
    and the next four.* Opened after that turn's speed change, the first of
    the five gives nothing.
66. *The boost needs a running engine and a whole gallon of fuel*; without
    them the bottle is not opened.
67. *The slowing stops once the vehicle is at or under its own top speed.*
    The last step may leave it under. Dueltrack says "back below".
    In reverse its top speed is a fifth of the forward one, as for any
    speed change.
68. *The boost's slowing is not added to another slowing in the same turn*
    (coasting, a breakdown): the greater one applies.
69. *A vehicle in flight does not slow*; the slowing starts when it lands.
70. *An engine whose acceleration has fallen to 0 gains none from a
    turbocharger, the combined unit or a bottle.* The bottle still raises its
    top speed.
71. *The combined unit uses its catalogue's own speed rule* (5 mph more from
    40 mph) and not the Compendium's turbo lag, and it has no minimum engine
    size, because its entry names none.
72. *The combined unit's 20 mph is added to the top speed the engine's power
    gives.* The catalogue predates power factors and gives the part no power.
73. *A bought or refilled bottle is full; a bottle taken out keeps its
    state.*
74. *The combined unit counts as a turbocharger for an oil fault*, which
    seizes the engine on a 5 or 6.

**Limits.**
- The dragster version of the combined unit is not offered: that body is not built.
- The rule that a vehicle may be driven past its top speed at the risk of
  engine damage (p. 53) is not built; only a bottle lifts the limit.
- Fitting a modification to an installed engine one part at a time is still
  not built, so the combined unit comes with a new design or a bought engine.
- No live Foundry check was possible; the sheet controls are listed on #186.

Rules: `module/rules/engine-boost.mjs`, `ENGINE_MODS` in
`module/rules/gasoline.mjs`. Service: `module/services/engine-boost.mjs`,
the speed change and end of turn in `module/services/gameplay.mjs`, the
refill in `module/services/fuel-supply.mjs`. Tests:
`tests/engine-boost.test.mjs`.

## An engine's oil slick and burning fuel on the scene, December 25, 2026 (Issue #28)

**Source.** Compendium, second edition (1990), p. 53: an oil fault leaves an
oil slick behind the vehicle once its gauge drops or the engine seizes; a
fuel fault that catches fire leaves a 1/2 by 1 inch patch of burning fuel,
treated as a flaming oil slick.

**What it does.** When the turn in which either comes due ends, the field is
drawn on the scene just behind the vehicle, and works like one dropped by a
weapon: the slick is an oil field, and the patch is a burning oil field that
lights the next phase and burns for five turns. Before, the report asked the
GM to place them.

**How it is saved.** The fault's own record (`slick`, or the fuel fault's
count) is saved first, in the end-of-turn update. The field is created only
once that update reads back, so a refused update lays nothing and a slick is
never laid twice. When the field cannot be created, the report says so and
asks the GM to place it by hand. Nothing new is stored on the vehicle.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
75. *Both fields are the standard dropped size, 1 inch long and 1/2 inch
    wide.* The page sizes the fuel patch and not the slick.
76. *"Behind" follows the direction of travel*: behind the rear of a vehicle
    moving forward or standing still, beyond the front of one reversing. The
    field touches the vehicle's edge and does not lie under it.
77. *A vehicle in flight lays nothing*, and oil or burning fuel that falls
    wholly in water has no effect, as for a dropped weapon. A field partly in
    water works on its dry part.
78. *The burning patch is laid when the fuel fault's own fire check starts the
    fire*, once. A fire from another cause lays none.

**Limits.**
- A vehicle with no counter, or more than one, on a scene has nothing placed;
  the report asks the GM to place the field.
- If the game stops between the vehicle's update and the field's creation,
  the field is not laid on a retry. The interrupted phase end already asks
  the GM to check.
- No live Foundry check was possible; this is listed on #186.

Service: `placeEngineSpills` in `module/services/gameplay.mjs`; the spill
list and its read-back in `module/services/gasoline.mjs`. Tests:
`tests/gasoline-faults.test.mjs`.

## Pit stops, pit crews and race results, December 25, 2026 (Issue #28)

**Source.** Dueltrack (1986), pp. 28-30. Hidden until the world's GM allows
Dueltrack.

**What it does.**
- *A pit crew* is hired for one event: $500 a member, and 5, 10 or 25 times
  that for Mechanic +1, +2 or +3. It is kept on the vehicle's service record
  until it is dismissed.
- *A pit stop* is taken in an encounter by a stopped vehicle that has a crew.
  - Fuel takes a second for each 3 gallons, rounded up, and at least 6. One
    crew member does it.
  - One or two tires take 8 seconds; more take 12. Each tire needs one crew
    member, and one more works the jack.
  - Each task rolls one die, plus the best Mechanic bonus among those doing
    it. A 5 saves a second; 6 or more saves two. Refuelling is one task and
    each tire is one.
  - With enough crew for every task at once, the stop takes as long as its
    longest task. A smaller crew does the tasks one after another.
  - The fuel and the new tires are paid from the service funds. The vehicle
    cannot change speed until the stop's seconds have passed.
- *A race result* is recorded by the GM on a character. First place pays a
  tenth of the entrants' total value, second half of that, third half of
  second. Prestige is 3 for a win, 2 for second and 1 for still running, plus
  1 for entering a combustion-engine event and 1 for escaping a burning
  vehicle alive. A win gives 3 points toward the Driving skill and 3 general
  points; still running gives 1 and 2.

**How it is saved.** The crew is `system.service.pitCrew`, a new optional
list (each member's Mechanic bonus); existing vehicles read as having none,
and no migration is needed. A pit stop rolls every die first, reads the
vehicle again, and saves the fuel, the tires, the payment, the service record
and `system.turnState.pit` ({encounter, until}) in one update through the
funds ledger, read back before anything is reported. A race result is one
update of the character's campaign record with its ledger entry.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
79. *The best mechanic works the jack*, and so has a hand in every tire of
    the batch: each tire's die gets the crew's best bonus. With the whole
    stop worked at once, the next best mechanic takes the fuel.
80. *A crew too small to work every task at once works them in turn*: the
    fuel first, then the tires in batches of one fewer than the crew. A tire
    change needs at least two.
81. *Three tires take the 12 seconds of four.* The page times one or two, and
    all four.
82. *The die may cut a refuel under its 6-second minimum.* The minimum is
    the task's time before the crew's roll.
83. *"Unlimited tires" means they are always in stock, not free.* A pit tire
    costs the design's own tire price, and pit fuel $40 a gallon.
84. *The work is done as the stop begins, and the vehicle is held for the
    stop's seconds.* It cannot leave early.
85. *The stop's clock counts turns from the one it begins in.*
86. *A hired crew member has the Mechanic bonus paid for and nothing else.*
    The crew's own characters are not recorded.
87. *Third place earns the prestige and points of "still running".*
88. *"The Driver skill" is Driving*, for a cycle's rider too.

**Limits.**
- Race starts are the GM's to run: a rolling start is set with each
  vehicle's speed. Laps and the finishing order were added later; see "Race
  laps over a start/finish line". The page's faster ways to play a long race (a second, ten seconds
  or a lap at a time) are not built.
- Repairs in the pit are not built; the page leaves their time to the
  referee. An electric vehicle takes tires only.
- The pit itself is not marked on the scene: any stopped vehicle with a crew
  may stop. Whether weapons may be used in the pit is a ground rule for the
  GM.
- Season points are in the rules module (`seasonPoints`) with no record of
  their own yet.
- No live Foundry check was possible; the sheet controls are listed on #186.

Rules: `module/rules/racing.mjs`. Service: `module/services/racing.mjs`,
the `raceAward` action in `module/services/characters.mjs`. Tests:
`tests/racing.test.mjs`.

## Steep roads that change speed, December 25, 2026 (Issue #28)

Source: Dueltrack (1986) p. 35, in the description of one hill-climb course.
The page was read from the library's text extract; the library has no page
image for it. A steep stretch of road takes 5 mph a turn from a vehicle
climbing it, so the driver must accelerate by 5 mph to hold speed. Run the
other way, it adds 5 mph a turn.

A new terrain Region kind, `slope`, carries the map direction that runs
downhill (clockwise degrees, 0 up the map, as a banked turn's direction is)
and the mph a turn, 5 unless the GM enters another multiple of 5 up to 30.
The GM terrain form offers it as "Steep road (changes speed)". At the end
of each turn, after every other end-of-turn speed change and in the same
update, a moving vehicle whose counter centre is in the Region loses or
gains that speed. The report names the Region and the new speed. The change
is not braking or acceleration: it makes no hazard and spends none of the
vehicle's acceleration.

Saving a slope tag needs Dueltrack allowed in the world. A tag already saved
in a world that later hides Dueltrack stays but changes no speed, and the
turn report says so. Scenes without the tag are unchanged; no migration.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
89. *The rule for one course is offered for any steep road.* The page gives
    it for a single track's climb.
90. *Travel within 45 degrees of downhill descends, within 45 degrees of
    uphill climbs, and anything else crosses the slope with no change.* This
    matches the banked-turn reading. A reversing vehicle travels opposite
    its facing.
91. *The slope is the one under the counter's centre at the end of the
    turn*, however much of the turn was spent on it.
92. *A stopped vehicle stays stopped*, and a climb slows a vehicle to a stop
    and no further. Its brakes hold it.
93. *A descent may carry a vehicle past its top speed.* The page sets no
    limit.
94. *A vehicle in flight is unaffected.*
95. *The GM may mark another speed change*, for a steeper grade. The page
    gives only 5 mph.
96. *Slope Regions that disagree under one counter change nothing*; the
    report asks the GM to settle it.

**Limits.**
- The Atlas rules for crossing a very steep slope sideways and for rolling
  downhill (docs/guide-atlas-audit.md) are not built.
- A parked vehicle does not roll away, and a slope does not change handling,
  line of sight or jump landings.
- No live Foundry check was possible; the form controls are listed on #186.

Rules: `module/rules/slope.mjs`, the `slope` tag in
`module/rules/terrain-scene.mjs`. Service: `slopeEndTurn` in
`module/services/gameplay.mjs`, `vehicleSlope` in
`module/services/terrain-regions.mjs`. Tests: `tests/slope.test.mjs`.

## Sacha's answers for the large vehicles, December 25, 2026 (Issue #28)

Sacha answered the four open questions on #28 with "all recommended":

1. **Armor places.** Large vehicles add four armor places to the existing vehicle record, as new optional fields
   that stay empty on every other vehicle. Nothing is migrated.
2. **Long counters and collisions.** Anything that changes collision geometry for long counters waits for
   [#22](https://github.com/sachamm/ballistic-asphalt/issues/22). The design rules can go ahead.
3. **Races.** Race starts, laps and the finishing order stay with the GM.
4. **Salvaged engines.** They follow the quarter-price ruling of December 23, 2026, not Dueltrack's 50% and 80%.
   (Since Q166 on December 25, 2026, the inventory sale is Classic p. 52's half of salvage value; engines follow it.)

Not settled: target sizes ([#293](https://github.com/sachamm/ballistic-asphalt/issues/293)), and readings 1 to 96
above, which stay in use but unconfirmed. (Later: readings 1 to 137 were confirmed; see "Sacha's rulings on readings
1 to 137" below.)

## Ten armor places for long vehicles, December 25, 2026 (Issue #28)

Source: Compendium (1990) pp. 59 and 63–64, read from the page images. The arcs come from the diagram on p. 64.

- A long vehicle is armored in ten places: front, back, and the left side, right side, top and underbody each as a
  front half and a back half (p. 63). The page names the 30-foot and 40-foot buses, the big trailers and car trailers
  of 20 feet or more.
- Whoever attacks a side, the top or the underbody names the half (p. 59).
- The counter has dots on its long edges. Each half of a side has its own arc, and the two overlap beyond the
  middle, so an attacker there may choose either half (pp. 59, 64).
- A half the attacker can see from outside its arc is aimed at with -2 (p. 59).

**In the system.** `module/rules/armor-locations.mjs` holds the places and the arcs. The record's armor gains four
fields, `leftBack`, `rightBack`, `topBack` and `underbodyBack`. On a long body the six older fields are the front,
the back and the four front halves. On every other body the new fields stay at zero and nothing reads them. Damage,
fire, the GM damage tool, repair, paid armor, armor removal, the armor type change, the armor record, the debris
tally, the designer's armor total and the record sheet read ten places when the body is long. The sheet names them
"front left", "back left" and so on. A shot at a long vehicle names its place in the sheet's target list, which
shows the four back halves when the world holds a long vehicle.

No long body is offered yet, so no vehicle in play uses any of this: the buses come with their own design rules in
the next step. Cars, cycles and trikes are unchanged. Tests: `tests/armor-locations.test.mjs`, which uses a stand-in
body.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
97. *The dots are at the middle of each long edge and at the middle of each half.* The diagram shows them; the text
    only says the counter has dots.
98. *A half's arc is bounded by the straight lines from the dot at the middle of the opposite half through the two
    ends of the near half.* The front and back arcs are bounded by the same lines through the corners, so the arcs
    leave no gap. This is our reading of the diagram's dotted lines.
99. *The -2 is used for the front and the back too*, when they are seen from outside their arc. The page states it
    for a section of the vehicle in general. Other vehicles already have this rule.
100. *A place is in view from anywhere beyond the line of its own edge.*
101. *Damage that crosses the vehicle leaves by the same half on the other side*: back left to back right, back top
     to back underbody.
102. *Inside, both halves reach the same parts.* The page says a long vehicle takes damage as a large car trailer
     does and gives no separate list for each half. Weapons count for the half they are mounted on.
103. *Engulfing fire and a burning vehicle wear all ten places*, as they wear all six on a car.
104. *A shot with no place named strikes the first place whose arc holds the firer*, front and back first, then the
     front half of a side.

**Limits.**
- Collisions with a long counter were built later under #22: see "Collisions with a long counter, and running small
  vehicles over".
- Hand weapons and tripod weapons still aim at front, back, left and right only, by bearing from the centre. On a
  long vehicle that reaches the front halves alone. This belongs with the buses.
- The top and underbody halves are reached only through the GM damage tool, as the top and underbody are on a car.
- Target sizes for long vehicles are #293's.
- Live Foundry checks are listed on [#186](https://github.com/sachamm/ballistic-asphalt/issues/186).

## Design rules for ten-wheel trucks and buses, December 25, 2026 (Issue #28)

Source: Compendium (1990) pp. 60–62 and 64. Every number was read from the page images.

`module/rules/oversized.mjs` holds the tables and the sums, as pure functions: the five truck tires, the five
electric truck plants, the four truck engines, the two cabs, the five 15-foot load beds and the three buses. It works
out a design's price, weight, spaces, top speed and problems. Our own names are used: the cabs are `cabOverEngine`
and `cabLongHood`, and the beds are `open`, `box`, `chilled`, `tank` and `tipper`.

- Ten truck tires of one type. Steel belts and fireproofing at the usual prices, not on the plastic-core tire. No
  radial or off-road truck tire (p. 60).
- The body price includes the one suspension. Handling class 1 (pp. 60, 62, 64).
- A heavy chassis adds half the body price and a tenth to the load; an extra-heavy one adds the whole price and a
  fifth (pp. 60, 62).
- A plant is rated by the heaviest vehicle it moves. Top speed is 200 × that load ÷ (that load + weight).
  Acceleration is 2.5 mph a turn below 25 mph and 5 mph a turn from there (p. 61).
- A bed has no load limit of its own: the cab's chassis carries everything. Its armor costs $30 and 14 lb a point
  whatever the bed. An open bed is armored underneath only, a tipping bed has no top, and a tank bed needs 20 points
  in each place (p. 61).
- An open bed may shed its load on a maneuver or hazard of difficulty 3 or more: one chance in six for every 5
  full spaces over 20, so 21 to 24 spaces are still safe (p. 61).
- A bus passenger takes two spaces and 200 lb (p. 64).

**Nothing in play uses these yet.** None of these bodies is in the body table, so the designer does not offer them
and no record can name one. They become available when movement, combat, damage and crew work for them. Tests:
`tests/oversized-design.test.mjs`.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
105. *Top speed is rounded down to a 2.5 mph step*, as every top speed in the system is. The page gives the bare
     formula.
106. *A vehicle heavier than its plant's rated load is refused.* The page calls the figure the most the plant can
     pull, and gives no speed penalty for going over.
107. *The 5 mph acceleration starts at 25 mph exactly.* The page says 2.5 "until they reach 25".
108. *Crew take two spaces and 150 lb each in a bus and in a ten-wheeler's cab*, as the page says for a tractor's
     cab and as cars do. The page gives no figure for these two.
109. *The stronger chassis raises the cab's load, and the bed's weight and cargo count against it.*
110. *Fireproof and reflective armor on a bed use the usual factors on the bed's own price.* The page says bed
     armor "can be modified normally".
111. *Weight is taken to the next whole pound before it is compared with a limit.* Reflective armor weighs a tenth
     more, which gives fractions of a pound.

**Not built.**
- Putting these bodies in the record and the designer, with their tires, plants and beds as parts.
- Truck combustion engines, their modifications and the truck turbocharger: a design with one is refused.
- Metal armor on a ten-wheel truck. A bus takes it through the designer's sums (next section).
- The armored box on an open bed, doors in the back of a cab, the tipping mechanism's turns, and shedding a load in
  play.
- Weapon places and turret limits on cabs, beds and buses (pp. 61–62, 64).
- Movement, crash tables 2 and 3, hazards for oversized vehicles, and running over small vehicles (pp. 9, 18–19).
- Target sizes are #293's, and collisions with long counters are #22's.

## Buses in the designer's sums, December 25, 2026 (Issue #28)

Source: Compendium (1990) pp. 29, 60–61 and 64. Every number was read from the page images.

The designer's own sums (`construction` in `module/rules/construction.mjs`) now work for the three bus bodies:
ten truck tires, a truck plant, a standard, heavy or extra-heavy chassis, the one suspension at handling class 1,
passengers at two spaces and 200 lb, armor in six places on a minibus and ten on a longer bus, the top speed from
the plant's rated load, and 2.5 mph a turn from a stand. Metal armor is priced and weighed as on any body.

- Ten tires: the front axle has two, and each rear side has four in two pairs (p. 64). The eight back tires stand at
  the two back corners, as a six-wheeler's second pair does.
- A 30-foot bus has a counter 30 feet long and a 40-foot bus one 40 feet long.
- A minibus is +1 to hit from the side and a longer bus +2 (p. 29). These sit on #293's rule, in
  `BUS_TARGET_SIZES` beside its table.
- The wheel count a record may hold goes up from 6 to 10. Saved worlds are unchanged.

**No bus is offered yet.** The body table does not list them, so the designer cannot name one and no record can
hold one. The tests put them in the table for the test process only. Tests: `tests/bus-construction.test.mjs`.

**Refused on a bus, by name, because their bus rules are not written:** wheelguards, armored hubs,
wheelguard actuators, weapon pods, a car-top carrier, overdrive, a heavy-duty transmission, streamlining, sloped
armor and a lightweight frame. Refused because the page rules them out: radial, off-road, racing and snow tires,
fireproofing or steel belts on a plastic-core tire, plant options, a sidecar, a light chassis, a car plant.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
112. *Truck tires are the five types cars have*, so they use the same names in a record. The page says "the
     standard five types".
113. *The minibus keeps a car's 15-foot counter.* The page gives no length for it. It has six armor places, so it
     is not one of the "very long" bodies.
114. *A truck plant holds 50 power units a space*, as a car plant does. The page gives no figure.
115. *A bus adds nothing to the roll from the front or rear.* The page lists buses from the side only, and they are
     not cars.
116. *In the designer a bus's exact weight is compared with its limits*, as for every other body, and the weight
     shown is rounded. Reading 111 stays for the ten-wheel truck sums, which the designer does not use yet.

**Not built, before a bus can be offered.**
- Movement: the 5 mph acceleration from 25 mph, crash tables 2 and 3, hazards for oversized vehicles, and running
  over small vehicles (pp. 9, 18–19).
- Weapons on the front and back halves, two turrets with one higher, no dropped weapons on the front half, and
  the turret sizes a bus takes (pp. 64, 82).
- Wheelguards, up to three a side, and hubs (p. 64).
- A check of every other accessory against a bus.
- Tire damage with eight tires at two corners, and the record sheet and designer controls.
- Collisions with a long counter (#22).

## Buses on the move, December 25, 2026 (Issue #28)

Source: Compendium (1990) pp. 8, 9, 18 and 61. Every number was read from the page images.

- A bus gains 2.5 mph a turn until it reaches 25 mph and 5 mph a turn from there, forward or in reverse (p. 61).
- Fire that does 13 to 21 points to a bus is a D2 hazard, and 22 or more a D3 (p. 9).
- A bus cannot use a bootlegger reversal (p. 8).
- Solid and plastic-core truck tires take nothing from spikes (p. 61).
- A bus that loses control uses the crash tables cars use (p. 18), so nothing changes there.

No bus is offered yet; see the section above. Tests: `tests/bus-movement.test.mjs`.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
117. *Fire that does 12 points or fewer to a bus is no hazard.* The list for oversized vehicles starts at 13.
118. *A bus cannot use a bootlegger.* Page 8 rules it out for oversized vehicles; page 18 names only the
     tractor with a trailer. We follow page 8.
119. *A bus may use the sideways stop.* No page rules it out.
120. *Explosive spikes do nothing to a solid or plastic-core truck tire either*, and are still used up.
121. *The 5 mph acceleration applies in reverse too*, by the speed without its direction.

**Not built, before a bus can be offered** (added to the list above).
- Hitting an obstacle is a D1 hazard for a bus, and solid and plastic-core truck tires take nothing from debris
  (pp. 9, 61).
- Off-road, a bus loses two handling classes, not three (p. 15).
- Maneuvers drawn from the front inch of a long counter (p. 18).
- Running over cycles and small cars (p. 19): it belongs with collisions for long counters (#22).
- A record that holds 7, 8 or 9 wheels is only refused by the designer's sums, and a bus given a car plant
  stops the sums instead of listing a problem. Both are for the designer controls.

## Weapons on a bus, December 25, 2026 (Issue #28)

Source: Compendium (1990) pp. 59, 64 and 82. Every number was read from the page images.

- A 30-foot or 40-foot bus mounts weapons at the front, at the rear, and on either the forward or rear half of each long side
  (pp. 59, 64). A weapon's mount names its place: `left` is the front half and `leftBack` the back half.
- A weapon on a long bus fires through the arc of its own place, the same arcs a shot at that place uses (p. 64).
- The front half of a bus cannot hold a dropped weapon (p. 64).
- A bus takes a turret of up to four spaces and a rocket platform of up to three (p. 82).
- A hit that gets through a back half reaches the weapons mounted on that half.

No bus is offered yet. Tests: `tests/bus-weapons.test.mjs`.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
122. *Each of the ten places takes up to a third of the body's spaces in weapons*, as each of a car's six does.
123. *The top and the underbody have front and back halves for weapons too*, as they have for armor.
124. *On a minibus a dropped weapon cannot go at the front*; its sides are not halved.
125. *A weapon on a long bus is ranged from the middle of the counter*, as on any vehicle.

**Not built, before a bus can be offered** (added to the lists above).
- A second turret, with one set higher than the other (p. 64). A bus takes one turret for now. (The second mount
  is built since; see "A bus's second turret" below.)
- Hand weapons and tripod weapons aimed at a back half.
- The sheet's choice of a back half as a weapon's mount.

## Buses and the ground, and a bus record in play, December 25, 2026 (Issue #28)

Source: Compendium (1990) pp. 9, 15 and 61. Every number was read from the page images.

- Hitting an obstacle is a D1 hazard for a bus or a truck (p. 9). Its tires are damaged as any vehicle's are.
- Debris does not damage solid or plastic-core truck tires; an obstacle does (p. 61). The D1 hazard for debris
  stays.
- Off-road, a bus or a truck loses two handling classes, not a car's three (p. 15).
- A bus record builds in play as any vehicle does: ten tires at the two front corners and the two back corners, the
  truck plant's damage points, handling class 1, and the plant's power units.
- A hit through a back half reaches the weapons mounted on that half. This is now tested.

This covers the first two items of the movement list above. No bus is offered yet. Tests:
`tests/bus-ground.test.mjs`.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
126. *A curb is still a D3 hazard to a bus.* The oversized list names obstacle counters only, and Sacha's ruling of
     2026-12-24 made every curb D3.
127. *Hitting a pedestrian is still a D3 hazard to a bus.* The oversized list does not mention it.
128. *The eight back tires share the two back corners*, so the rules for losing one tire of several at a corner
     apply to them as they do to a six-wheeler's back pairs (p. 9).

**Still not built, before a bus can be offered.**
- Collisions with a long counter, and running over small vehicles (#22).
- Maneuvers drawn from the front inch of a long counter (p. 18).
- Wheelguards and hubs, a second turret, and a check of every other accessory against a bus.
- Hand weapons and tripod weapons aimed at a back half.
- The designer and sheet controls: offering the bodies, truck tires and truck plants, a back half as a mount, and
  problems listed instead of the sums stopping when a bus is given a car plant.
- The minibus's counter length (reading 113).

## Changing an electric vehicle to a combustion engine, December 25, 2026 (Issue #28)

No page gives a procedure. The parts and prices are the Compendium's (1990, pp. 52–53); the retrofit charge and
the jobs are those of any bought part (Classic pp. 41 and 52).

- A fuel tank may now be bought for an electric vehicle and fitted beside its plant. It does nothing until an
  engine is fitted.
- With a tank fitted and the electric plant salvaged, a combustion engine may be bought. Fitting it changes the
  design's power unit, as buying a plant of another type already did.
- A beam battery and a boost bottle are still sold only to a vehicle that has its engine.
- The sheet offers the tank to an electric vehicle with a line that says what to do, and lists the engines once the
  tank is in and the plant is out.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
129. *The tank goes in first.* The design must have a tank before an engine passes the designer's sums, so the
     order is tank, then plant out, then engine.
130. *Both the tank and the engine pay the retrofit charge*, as parts the original design did not have.
131. *The electric plant's power units go with it.* An engine fitted in place of an electric plant leaves the
     vehicle with none until a beam battery is bought.

Saved worlds are unchanged: no field is added. Tests: `tests/engine-purchase.test.mjs`,
`tests/refit-followups.test.mjs`. No live Foundry check was possible; the sheet controls are listed on #186.

## Changing one engine modification, December 25, 2026 (Issue #28)

Source: Compendium (1990) pp. 52–53. The prices and the two carburetor jobs were read from the page.

One modification of the installed combustion engine is fitted or taken off as a paid job
(`module/rules/engine-mod-change.mjs`; `changeEngineMod` in `module/services/purchases.mjs`). The dice are rolled
first, the vehicle is read again, and the design, the engine, the log and the payment are one update. The sheet
lists each change the engine can take with its price and job.

- Fitting either carburetor is a Medium job. Going from the single carburetor to the multi-barrel one is an Easy
  job (p. 52). Fitting one carburetor takes the other out.
- The page's limits hold: one carburetor system, one turbocharger system, a supercharger only on 150 cubic inches
  or more.
- A modification from another book is fitted only while that book is allowed.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
132. *The price is what the changed engine costs over the engine as it is now.* The page prices each modification
     against the engine, at design time only.
133. *A change that makes the engine cheaper pays nothing back.* That covers fitting a carburetor and taking off
     any other part. The part taken off is not kept.
134. *Taking a carburetor off costs the saving it gave*, since the engine returns to its dearer fuel injection.
135. *Any change but a carburetor's is a Hard job*, as fitting the engine is. The page gives jobs for the
     carburetors only.
136. *The retrofit charge of a tenth applies unless the change returns the engine to the way the vehicle was
     built*, following reading 51.
137. *A failed job charges nothing and changes nothing*; the time is still spent.

Saved worlds are unchanged: no field is added. Tests: `tests/engine-mod-change.test.mjs`,
`tests/refit-followups.test.mjs`. No live Foundry check was possible; the sheet control is listed on #186.

## Bus controls, wheelguards and accessories, December 25, 2026 (Issue #28)

Source: Compendium (1990) pp. 50–51, 54, 60–61, 63–64 and 85–91. The numbers were read from the page images.

**The designer and the sheet.**
- One switch, `BUSES_OFFERED` in `module/rules/oversized.mjs`, puts the three bus bodies in the body table. It was
  kept off until live Foundry checks passed, and is now on (December 26, 2026; Q175, see "Offering buses" below).
  With it on, the designer lists the buses where the GM allows the Compendium.
- For a bus the designer lists a standard, heavy or extra-heavy chassis, the one suspension its price includes, the
  five truck plants, the truck tire types, and ten wheels. Of the tire options it shows steel belts and
  fireproofing only.
- A record that names a plant of the wrong kind is no longer refused outright. A bus with a car plant or engine is
  summed without a plant, and a truck plant in another body gives no power; each is a listed problem, and so is a
  light chassis on a bus. A choice the
  record already holds stays in its list, marked as not for a bus, so the sheet shows what is saved.
- A weapon bought for a 30-foot or 40-foot bus may be mounted on the back half of its left or right side.
- The paid services price a bus's replacement tires and plant from the truck tables.

**Wheelguards and hubs.**
- A bus takes up to three wheelguards a side (p. 64), and they never change its handling (p. 60). A wheelguard
  item has one new optional field, `guardSlot`, for its pair of wheels. It is 0 on every guard in a saved world,
  which is what those guards already cover; nothing is migrated.
- A hub on a back wheel stops a shot aimed at the back half of its side as well as the front half.

**Every other accessory, checked against a bus.**
- Allowed, as on any body: streamlining, sloped armor and a lightweight frame (pp. 50–51 say any vehicle body);
  heavy-duty brakes, heavy-duty shock absorbers and tire chains, bought for all ten wheels; spoilers and air dams;
  a roll cage, priced for ten places on a long bus as the page's own example says (p. 86); retractable wheelguards.
- Refused by the page: a car-top carrier (cars only, p. 88), active suspension (cars, cycles and trikes, p. 87), the
  braking computer (not for oversized vehicles, p. 87), racing slicks, radial and off-road tires, plant options.
- Refused by our reading: overdrive, a heavy-duty transmission and weapon pods (readings 141 to 143).

Tests: `tests/bus-designer.test.mjs`, `tests/bus-construction.test.mjs`, `tests/bus-ground.test.mjs`.

**Our readings, confirmed by Sacha December 25, 2026** (numbered on).
138. *A wheelguard on a bus is a car's wheelguard*: $10 and 4 lb a point, 40 lb at most, struck on a 1 to 4. The
     page gives no figures for a truck's.
139. *The three a side are one at the front wheel and one for each pair at the back.* A sample truck in the same
     book carries six. Each guard records its pair of wheels and keeps it when another is destroyed or taken off; a
     new guard takes the first pair at its corner that has none.
140. *A bus takes four hubs for now*: one at each front wheel and one at each back corner, on the outside wheel of
     the pair nearer the front. Page 85 allows a hub on every outside wheel, which would be six.
141. *Overdrive is refused on a bus.* It is worked out from power factors, which a truck plant does not have.
142. *A heavy-duty transmission is refused on a bus.* It gives a car the acceleration a bus already has.
143. *Weapon pods are refused on a bus.* The pod table has no row for one.
144. *The two guards of a retractable pair on a bus cover the same pair of wheels*, left and right.
145. *Heavy-duty shock absorbers and tire chains fit a bus*, at their price for each of ten wheels. Their pages do
     not mention oversized vehicles.
146. *A roll cage on a minibus counts six places.* The page's "ten for a bus" is for the long buses.

**Still not built, before a bus can be offered.**
- Collisions with a long counter, and running over small vehicles (#22).
- Maneuvers drawn from the front inch of a long counter (p. 18).
- Hand weapons and tripod weapons aimed at a back half.

**Not built, and not needed before a bus is offered.**
- A second turret, with one set higher than the other (p. 64). A bus takes one turret. (The second mount is built
  since; see "A bus's second turret" below.)
- A hub on the outside wheel of the second back pair (reading 140).
- Dropped weapons mounted on a corner, up to four spaces on an oversized vehicle (p. 54), the assault ramp and the
  side door (pp. 63, 91). No vehicle has these yet.
- Live Foundry checks are listed on [#186](https://github.com/sachamm/ballistic-asphalt/issues/186).

## Long counters: maneuvers by the front inch, and fire from people on foot, December 25, 2026 (Issue #28)

Source: Compendium (1990) pp. 18, 59 and 64.

**Maneuvers.** Page 18 has ten-wheelers, buses and tractors maneuver as cars do, with the maneuver pictures taken to
show the front inch of the long vehicle. `byFrontInch` in `module/rules/geometry.mjs` does that: a one-inch counter
is laid over the front inch, moved as a car is, and the long counter is put back with its front inch there. Bends,
drifts, swerves, pivots, controlled skids, the bootlegger and the T-stop all go through it. Until now a long counter
turned about the back corner of the whole counter, which swung its nose far wider than the page shows. A counter of
one inch or less moves exactly as before.

**People on foot and tripod weapons.** A hand weapon or a tripod weapon fired at a long vehicle now uses the same six
places and arcs as fire from a vehicle (pp. 59, 64): the firer may name the back half of a side, a place they cannot
see is refused, and a place seen from outside its arc takes -2. With no place named, the shot strikes the first place
whose arc holds the firer. The sheet's personal facing list adds the two back halves when the world holds a long
vehicle.

**Our readings, confirmed by Sacha December 25, 2026.**

147. *A long counter backing up also turns by its front inch.* The page speaks of maneuvers in general. The other
     reading turns a reversing bus by its back inch.
148. *Fishtails and crash-table results are unchanged for a long counter.* A fishtail already turns about a front
     corner, which is a corner of the front inch too. Spins and rolls keep the counter's centre.
149. *The back of a long counter follows its front inch rigidly.* A bus does not bend; articulated rigs wait for the
     trailer work.
150. *A person on foot is treated as a vehicle is when naming a half of a bus's side*: the same arcs, the same -2
     outside the arc, and the same default place.

## Sacha's rulings on readings 1 to 137, December 25, 2026 (Issue #28)

Sacha answered through the coordinating thread on December 25, 2026 (Vancouver).

- **Readings 1 to 137 are confirmed as built.** Every #28 reading with a number from 1 to 137 in the sections above
  is now a ruling, whatever its section's heading says. No code changed.
- Named in the answer: 106 (a vehicle heavier than its truck plant's rated load is refused), 113 (the minibus keeps
  a car's 15-foot counter), 117 (fire of 12 points or fewer is no hazard to a bus), 118 (a bus cannot bootleg), and
  129 to 137 (the order and charges for changing an electric vehicle to combustion; the prices, no refunds, Hard
  jobs and the failed-job rule for a single engine change).
- **Readings from 138 on are not covered** and stay in use but unconfirmed. (Later the same day: readings 138 to
  154 were confirmed; see below.)
- **Race starts and laps.** The earlier answer left them to the GM. Sacha now asks for a simple way to automate
  them; see "Race laps over a start/finish line" below.

## Sacha's rulings on readings 138 to 154, December 25, 2026 (Issue #28)

Sacha answered through the coordinating thread on December 25, 2026 (Vancouver).

- **Readings 138 to 154 are confirmed as built** ("yes"): the bus controls, wheelguards and accessories (138 to
  146), long counters turning by their front inch and fire from people on foot (147 to 150), and race laps (151 to
  154). Each is now a ruling, whatever its section's heading says. No code changed.
- **A second turret on a bus** is to be built, with a restricted firing arc for each turret.
- **Race laps:** the GM gets a control to correct a lap count by hand; see "Correcting a count" below.
- Readings from 155 on are not covered here; each one's own section says where it stands.

A second set of answers came the same day ("all open questions ... use your recommendations"), so these stand as
Sacha's rulings of December 25, 2026:

- **Offering buses (Q175):** all three buses are offered together; the minibus is not offered ahead of the larger
  two. Enabled on December 26, 2026 (`BUSES_OFFERED = true` in `module/rules/oversized.mjs`) after live Foundry
  v14 checks passed for buses, long counters and the `#543` run-over follow-through fix (PR `#647`, `e6d6db60`,
  verified in [#186](https://github.com/sachamm/ballistic-asphalt/issues/186) comment 8087688347). The three buses
  joined `BODIES`, `TARGET_SIZES`, `BUNK_BODIES` and the original stock designs (`module/data/stock-designs.mjs`).
  Weapon pods on a bus remain refused until `#28` builds them, and ten-wheel trucks stay off (`TRUCKS_OFFERED =
  false`).
- **The lower turret's blind area:** the lower of a bus's two turrets cannot fire into the bus's own end arc that
  lies beyond the higher turret (the front arc when the higher turret is the front one, the back arc otherwise).
- **Which turret is higher:** the builder picks; the front one unless they say otherwise.
- **A minibus may carry two turrets**, like the larger buses.
- **Weapon pods on a bus:** pp. 82-83 are to be read again before pods are built for a bus (see reading 143).

## A bus's second turret, December 25, 2026 (Compendium, second edition, 1990, pp. 64 and 82; issue #28)

**Source.** Page 64 lets a bus carry two turrets with one set higher than the other; page 82 gives the turret
sizes a bus takes. Sacha asked on December 25, 2026 for the second turret and a restricted arc for each. This
section covers the second mount; the arcs are under "The two turrets' firing arcs" below.

**Built.**
- Every bus, the minibus included, takes up to two turrets: one toward the front of its top and one toward the
  back. Each is checked on its own against the body's turret size and holds its own weapons.
- A weapon is mounted in the front turret or the back turret, and fires only while its own turret works and, for a
  concealed turret, is raised. A lowered concealed turret hides only its own weapons.
- An aimed shot at a turret names the front or the back one. The sheet's aim lists offer "Back turret (bus)".
- Fire through the top of a bus reaches turret weapons as below.

**Our readings.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

163. Front and back. The page says only that there are two and one is higher. We place one toward the front of the
     top and one toward the back, since two turrets on one spot could not both turn.
164. On a 30-foot or 40-foot bus the front turret sits on the front half of the top and the back turret on the back
     half. Fire through one half of the top reaches the weapons of the turret on that half only, and a shot aimed
     at the back turret must pass the back half's armor. With one turret, either half reaches it, as before.
165. A minibus has one top. Fire through it reaches the weapons of both turrets as one group, picked from like the
     weapons on any struck side.
166. A shot aimed at "a turret" with neither named goes to the front one if it can be seen, else the back one.
167. Only one of the two can be a turret that carries its gunner. The record keeps one such seat; page 82 does not
     speak to two.
168. A second turret costs, weighs and takes space exactly as a first one does; the page gives no surcharge.

**Saved worlds.** Nothing is migrated. A turret item is the back one only when its mount field reads
`turretBack`; every turret saved before this reads otherwise and stays the front turret, and weapons mounted on
`turret` stay in it. A vehicle that is not a bus is refused a back turret at its next build check.

**How to set it up.** On the turret's item, the "Weapon facing / turret" field takes `turretBack`. Weapons bought
for the bus can be bought for "Back turret".

**Not built here.** Buses are still not offered in the designer.

## The two turrets' firing arcs on a bus, December 25, 2026 (Compendium, second edition, 1990, p. 64; issue #28)

**Source.** Page 64 sets one of a bus's two turrets higher than the other and gives no arcs. Sacha's ruling of
December 25, 2026 supplies them: the lower turret cannot fire into the bus's own end arc that lies beyond the
higher turret, and the builder picks the higher one, the front unless they say otherwise.

**Built.**
- The design has a "Higher turret (of two)" choice on a bus: front (the default) or back.
- With the front turret higher, a weapon in the back turret cannot fire at anything in the bus's front arc. With
  the back turret higher, a weapon in the front turret cannot fire at anything in the bus's back arc. The arc is
  the same one a front or back weapon fires through.
- The higher turret fires all round. So does a turret that is the only one on the bus.
- The limit holds for aimed fire, area sweeps, fire at a chosen direction and fire by an automatic targeting unit.

**Readings** (decided; see "Standing instruction" below).
169. The higher turret is in the way while it is installed, working or destroyed. A concealed turret that is
     lowered is not in the way; raised, it is.
170. A point exactly on the line between the end arc and a side arc lies in both and counts as in the end arc.
     As for any weapon (Classic p. 25), a target can still be fired on when some other part of it is outside the
     blocked arc and in view.
171. Which turret is higher is a fact of the design that can be changed after the bus is built, since a second
     turret can be added later. It costs nothing.
172. The lower turret's own weapons are no easier or harder to hit for being lower, and height figures do not
     change. Heights are issue #37's.

**Saved worlds.** Nothing is migrated. A design with no choice recorded reads as front higher. A vehicle with one
turret is unchanged.

## Standing instruction on open details, December 25, 2026 (issue #28)

Sacha, through the coordinating thread on December 25, 2026: where a page leaves a detail open, the recommended
reading is built and recorded, and only major matters are raised. Under that instruction readings 155 to 173 are
decided as written: the truck engines (155 to 162 and 173), a bus's second turret (163 to 168) and the two turrets'
arcs (169 to 172), whatever their sections' headings say. That includes one gunner's seat between the two turrets,
the higher turret standing in the way even when destroyed while a lowered concealed one does not, and the higher
turret being changeable later at no cost.

Sacha also asked the same day that outcomes be resolved in the game with a GM correction afterwards, and left to
the GM only where automation is not yet feasible, with the reason stated.

## Race laps over a start/finish line, December 25, 2026 (Issue #28)

**Source.** Sacha's ruling of December 25, 2026: find a simple way to automate race starts and laps. Dueltrack
(1986) pp. 28-30 describes the rolling and standing starts and leaves the counting to the referee, so the
bookkeeping here is our own. The controls show where the world's GM allows Dueltrack.

**What the GM does.** Draws a Region across the track. In an encounter, on a sheet, picks that Region, the number
of laps and the racing direction over the line (degrees: 0 up the scene, 90 right), and presses Start race. End race
clears it and reports the order. Every vehicle counter on the scene is entered where it stands when the race
starts, and a second race cannot be started over one that is running.

**What the system does.** The line is the straight line through the middle of the Region, square to the racing
direction. At each phase end the straight path from where a vehicle counter stood to where it stands is tested: if
it meets that line inside the Region, the vehicle has crossed. A crossing in the racing direction adds one and a
crossing against it takes one off. A vehicle's first crossing starts its first lap, each later one completes a lap,
and the one that completes the last lap records its place. The phase report says so, and every sheet shows the
order.

**How it is saved.** One record in the encounter, `race`: the scene, the Region, the direction, the lap total,
the Region's outline as read at the start, and a list of entries keyed by vehicle UUID (last position, crossings,
place, and the turn and phase it finished). Nothing is saved on vehicles. The count changes only the encounter, in
the same save as the phase, so a phase end that is run again counts nothing twice. A new encounter starts without a
race. Saved worlds need no migration.

**What stays with the GM.** Grid places, a rolling start's speeds, who may enter (every vehicle counter on the
scene is counted), flags, penalties and disqualification, and paying the result with the race award. Vehicles that
finish in the same phase are reported as level for the GM to separate.

**Our readings, confirmed by Sacha December 25, 2026.**

151. *A vehicle's first crossing starts its first lap.* It fits the rolling start, where the pack comes up to the
     line. For cars staggered around the track, the GM allows for where each began.
152. *Crossings are looked for once a phase, along the straight path between a counter's two positions.* The
     Region need only be as wide as the track: however far a counter moves in a phase, its path meets the line. A
     counter that curves around the end of the Region within one phase is not seen.
153. *The line's outline is read when the race starts.* Changing the Region afterwards changes nothing until the
     race is started again.
154. *Vehicles finishing in the same phase share a place, and the next finisher takes the place after them* (two
     level in 1st, then 3rd).

**Correcting a count** (Sacha, December 25, 2026: yes to a GM control). On a sheet, while a race runs, the GM picks
an entered vehicle and sets it to not yet over the line, to a number of laps completed, or to finished. A vehicle
finished by hand takes the place after the finishers so far. A vehicle taken out of the finishers gives its place
back: those placed after it move up one, and a vehicle level with it keeps the place. Counting carries on from the
corrected figure at the next phase end. Only the encounter's race record changes.

**Limits.** The page's faster ways to play a long race (a second, ten seconds or a lap at a time) are not built.
No live Foundry check was possible; steps are on #186.

Rules: `module/rules/race-laps.mjs`. Service: `module/services/race-laps.mjs`. Tests:
`tests/race-laps.test.mjs`.

## Truck combustion engines and the truck turbocharger, December 25, 2026 (Issue #28)

Source: Compendium (1990) pp. 61, 62 and 64. Every number was read from the page image.

- Four truck engines, small to super, each with a price, weight, spaces, damage points, the heaviest vehicle it
  moves and a base mileage (p. 61). They sit in `module/rules/gasoline.mjs` beside the car engines, under our own
  names. A bus picks its power unit as a tractor does, from the truck plants or these engines (pp. 62, 64).
- Top speed uses the same formula as a truck's electric plant, from the rated load (p. 61).
- A truck engine burns fuel from a tank, and its range is worked out as a car's is (p. 61). So tanks, mileage,
  refuelling, engine faults, fire and the beam battery all work for it as they do for a car engine.
- It takes a carburetor, the tuned exhaust and the hand-balanced build (p. 61).
- The truck turbocharger: $2,000, 50 lb, one space, for truck engines only. With it a vehicle gains 2.5 mph a turn
  below 10 mph, 5 mph a turn from 10 mph and 10 mph a turn from 40 mph (p. 61).

**In the system.** The designer's sums take a truck engine in a bus, with its modifications and its tank. The bus's
power unit list shows the four engines after the five plants. A replacement engine is priced from the table, and one
modification is fitted or taken off as a paid job like any other. In play the turbocharger changes the acceleration
steps while the engine works. A car engine in a bus, or a truck engine in anything else, is summed without an engine
and listed as a problem. No bus is offered yet (`BUSES_OFFERED`), and ten-wheel trucks come next.

Saved worlds are unchanged: no field is added. Tests: `tests/truck-engines.test.mjs`. No live Foundry check was
possible; the sheet lists are on #186.

**Our readings** (numbered on). *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases, except where a point says it is open.*
155. *A modification that changes a car engine's power factors changes a truck engine's rated load by the same
     share*: 15% less for the single carburetor, 10% less for the multi-barrel one, 5% more for the tuned exhaust,
     10% more for the hand-balanced build. The page names the modifications and nothing else; a truck engine has no
     power factors. Price and mileage change as on a car engine.
     **Decided (2026-12-25, PM under Sacha's authorization; flagged in final
     summary to Sacha):** keep as built (Q170), since the page allows the parts
     but prints no figure for them.
156. *Either carburetor may be fitted.* The page says "carburetors".
157. *A truck engine takes no other turbocharger and no supercharger.* The page names three modifications and calls
     the truck turbocharger the one part that improves a truck engine's performance.
158. *A boost bottle is refused with a truck engine*, for the same reason.
159. *The truck turbocharger has no lag.* Its steps depend on speed only.
160. *It counts as a turbocharger for the oil fault*, which seizes an engine on a 5 or 6 when one is fitted.
161. *Fitting it or taking it off is a Hard job*, as reading 135 has for every change but a carburetor's.
162. *A bus may have any of the four engines and any of the five plants.* Page 62 keeps the two smallest plants from
     a tractor because they cannot pull a big rig; a bus pulls nothing.
173. *A transmission fault on a bus.* The fault table (p. 53) takes 5 mph of acceleration a turn and is written
     for cars. On a bus the loss comes off the step the bus has reached at its speed, so a turbocharged bus on its
     10 mph step keeps 5 after one turn of the fault, and every smaller step is gone. (Numbered 173 because 163 to
     172 are the second turret's.)

## Ten-wheel trucks in the designer's sums, December 25, 2026 (Issue #28)

Source: Compendium (1990) pp. 29, 59–62, 64, 82 and 103. Every number was read from the page images.

A ten-wheel truck is a cab with a load bed fixed behind it. The record's body is the cab (`cabOverEngine` or
`cabLongHood`) and a new design field, `bed`, names the bed (`open`, `box`, `chilled`, `tank`, `tipper`, or
blank for a bare cab). The designer's own sums (`construction`) now work for one.

- **Twelve armor places.** The cab and the bed are armored apart, six places each (pp. 60, 62). The truck record
  sheet (p. 103) lists ten: the front, the back, and a front and a back section for each side, the top and the
  underbody. Those are the ten fields a long bus already uses, read here as the cab's front, sides, top and
  underbody, the bed's sides, top and underbody, and the bed's back. Two more are new: the cab's back (`cabBack`)
  and the bed's front (`bedFront`).
- **The bed.** It has its own price and weight and no load of its own. Its armor is $30 and 14 lb a point whatever
  the bed. An open bed is armored underneath only, a tipping bed has no top, and a tank bed needs 20 points in each
  place (p. 61). Its spaces are the truck's cargo area.
- **The counter** is 22.5 feet long and 7.5 wide. The front third is the cab.
- **Arcs.** The cab's four arcs meet at the cab's middle and the bed's four at the bed's middle, each running
  through its own section's corners (p. 61's diagram). A weapon fires through the arc of its own place.
- **Weapons.** A cab mounts them on its front and sides. Its back takes one only with an open bed or none, since
  any other bed stands taller than the cab. A bed mounts them on its sides and back, never its front (pp. 61–62).
  A tipping bed gives at most 5 of its spaces to weapons.
- **Turrets.** The cab takes one and so does the bed, each of up to four spaces, or a rocket platform of up to three
  (p. 82). An open bed and a tipping bed carry none (pp. 61–62). The cab's turret cannot fire into the cab's back
  arc while a bed other than an open one stands behind it; the bed's turret fires all round (pp. 61–62).
- **To hit** (p. 29): +1 at the cab or the bed from the side, and -2 at the bed from the front.
- **What can be seen.** The bed's front shows over the cab to a firer ahead of the truck. The cab's back shows to
  a firer behind it only with an open bed or none.
- **Height** (#37): both cabs are already 11.25 ft in `module/rules/vehicle-heights.mjs`.

**No truck is offered.** `TRUCKS_OFFERED` in `module/rules/oversized.mjs` is off, the body table does not list
the cabs, and the tests put them in for the test process only. Saved worlds are unchanged: the two armor places and
the `bed` field are new optional fields that stay empty on every other vehicle, and nothing is migrated.

Rules: `module/rules/oversized.mjs`, `module/rules/armor-locations.mjs`, `module/rules/construction.mjs`.
Tests: `tests/truck-construction.test.mjs`.

**Our readings** (numbered on). *Decided December 25, 2026, under Sacha's standing instruction to follow our
recommendation on edge cases.*
174. *The cab is 7.5 feet of a 22.5-foot counter.* The page gives every bed as 15 feet and no length for a cab; its
     diagram draws the cab at about a third of the whole. A bare cab keeps the same counter: the frame and the back
     wheels are still there.
175. *Each section's arcs follow its own diagonals*, as a car's do. The diagram's lines are drawn loosely and do
     not all pass through the corners.
176. *The cab's back and the bed's front are armor places of their own.* The pages name six places for each
     section; the record sheet has no line for these two.
177. *A tall bed is every bed but the open one*, the tipping bed included. It hides the cab's back, blocks the
     cab's turret to the back and can be hit from ahead.
178. *Nothing is added or taken at the cab's front, the cab's back or the bed's back.* The page lists the side and
     the bed's front only.
179. *A bed's armor is of the cab's armor type*, and metal on a bed weighs five times its 14 lb and is priced by
     the metal's own factor. This carries reading 110 on.
180. *Streamlining, sloped armor and a lightweight frame are the cab's.* They change the cab's price and spaces and
     the price of the cab's armor, not the bed.
181. *A weapon on the bed takes the bed's spaces*, with its extra magazines and its own armor, and so does the
     turret on the bed. A weapon in the bed's turret rides in the turret, and its extra magazines are in the bed.
     What is fixed to the bed must fit in the bed. A place on the bed takes up to a third of the bed's spaces, as a
     place on the cab takes a third of the cab's (reading 122).
182. *A cab and a bed may each mount weapons on their top and underbody too*, as any body may and as reading 123
     has for a bus. The page names a cab's front and sides and a bed's sides and back, and rules out only a
     cab's back and a bed's front. A weapon on a top or an underbody has no arc on the counter, as on any vehicle.
183. *The cab turret's blind area is the cab's own back arc*: the quarter behind the cab's middle.
184. *A turret is four spaces at most.* Page 62 puts no limit on the size of a bed's one turret; page 82's table
     has four spaces as the largest turret made, for cabs and beds alike.
185. *A tank bed may carry a turret.* The remark that tankers do not normally have one is about tank trailers
     (p. 64) and is not a rule.
186. *Everyone in the cab takes two spaces and 150 lb, and nobody rides in the bed.* This carries reading 108 on.
187. *Cargo that a closed bed cannot hold goes in the cab*, as in any vehicle. An open bed has no limit but the
     truck's weight; what is stacked past its 20 safe spaces is reported as `bedOverload` for the spill rule.
188. *A roll cage on a truck counts the cab's six places.*
189. *A bare cab is a legal truck.* Page 61 allows for a cab that carries no bed. It has no bed places to hit: a
     shot from behind strikes the cab's back.
190. *A truck is refused what a bus is*: a car-top carrier, active suspension, the braking computer, overdrive and
     a heavy-duty transmission. Weapon pods are refused as not built yet: page 82 gives a cab and a bed a pod of
     up to three spaces.
191. *A dropped weapon may go on any place of a truck that takes a weapon.* The page keeps them off the front
     half of a bus or a trailer only.

**Not built, before a truck can be offered.**
- Live Foundry v14 verification on `#186` (before flipping `TRUCKS_OFFERED` to `true`).

## Ten-wheel trucks under fire and in a crash, December 25, 2026 (Issue #28)

Compendium 1990 pp. 18 and 60-62. Trucks stay unoffered (`TRUCKS_OFFERED`). The readings below were decided under
Sacha's standing instruction of 2026-12-25 on edge cases.

192. *A truck's cab and bed are crossed apart.* A hit on a place of the cab reaches only what the cab holds and
     leaves by the cab's far place; the same holds for the bed. From the cab's front the far place is the cab's
     back, and from the bed's back it is the bed's front. A side, top or underbody leaves by its own section's
     opposite, as on a bus.
193. *What each section holds.* The cab holds its weapons, the power plant, the crew and passengers and the fuel
     tank. The bed holds its weapons and the cargo. Nobody rides in the bed and no part of the plant is there, so a
     hit through the bed reaches weapons and cargo only. A hit through a top reaches the turret of that section.
194. *A contact on a truck's side is on the cab or the bed by where the cab ends.* The cab is the front third of
     the counter (reading 176); a contact exactly at the join counts as the cab. Collisions with vehicles, walls
     and pedestrians use this, and reports name the place as the cab's or the bed's.
195. *A bare cab has no bed to strike.* Behind the cab there is only its frame: a contact on that length of a side
     counts on the cab's side, and one from behind counts on the cab's back. A bed place cannot be named for a
     bare cab, in a collision or as the place damage is applied to; the cab's back is judged and drawn as the
     counter's rear face.
196. *A weapon fires from the middle of its own section's side.* A cab side weapon's firing point is the middle of
     the cab's side and a bed side weapon's the middle of the bed's side; the cab's back and the bed's front fire
     from the join.
197. *The cab's turret cannot fire back past a tall bed* (reading 184), and the message names the bed. The bed's
     turret fires all round.
198. *Braking.* A truck that loses control through braking goes to the second crash table where other vehicles go
     to the first (p. 18). Only a control loss that comes from braking is moved; every other check keeps its own
     table.
199. *Terrain and repair.* Where a rule asks for the front or back armor of a vehicle as a whole, the bed's front
     counts with the front and the cab's back with the back. Repair lists the twelve places by their truck names.

## A truck's open bed shedding its load, and cab back doors, December 26, 2026 (Issue #28)

Compendium 1990 p. 61. Trucks stay unoffered (`TRUCKS_OFFERED`). The readings below were decided under Sacha's
standing instruction of 2026-12-25 on edge cases.

200. *When the die is thrown.* An open bed carrying five or more spaces past its safe load is checked at every
     maneuver and every hazard of D3 or more, by the difficulty the control check is made at: a D2 bend that rain
     makes D3 throws the die, and a D3 hazard that heavy shock absorbers ease to D2 does not. Braking is a speed
     change, not a maneuver, and throws no die; nor does a hazard met in the air. The die is thrown whether or
     not control is kept, including at a jump or Catalog fall landing (Classic `jumping.mjs` and Catalog
     `catalog-jumps.mjs`, carrying dropped cargo in the landing's vehicle write and replaying the saved dice or
     queued landing on a retry).
201. *The chance.* One in six for each full five spaces over the safe load, so thirty or more over always falls.
202. *What falls.* Two dice give the spaces that may stay. Loose cargo is taken in the order it is listed: an item,
     counted with any magazines packed with it, stays whole while it still fits in what may stay, and falls whole when it does not, so less than the dice may
     remain. People riding on the bed are not thrown off by this. What falls is marked as dropped in the same write
     as the control check and leaves the truck's sums. Putting it on the road as an obstacle, and what the fall
     does to it, is left to the GM for now: counters for dropped cargo are not built (issue #593).
203. *Doors in the back of a cab* are a price on a truck with a bed, with no weight and no space. They are
     allowed with a tank bed, which the page only advises against. No rule in play reads them.

## A truck's tipping bed in play, December 26, 2026 (Issue #28)

Compendium 1990 p. 61. Trucks stay unoffered (`TRUCKS_OFFERED`). The readings below were decided under Sacha's
standing instruction of 2026-12-25 on edge cases.

Rules: `module/rules/tipping-bed.mjs`. Service: `module/services/tipping-bed.mjs`. Tests: `tests/truck-tipper.test.mjs`.

204. *Controls and firing action.* Raising, lowering or stopping a tipping bed (`tipBed`) takes the operator's
     firing action for the turn. Duplicate controls in the cab can be used by an able cab crew member (not a barred
     passenger) while moving or stopped; controls on either side of the bed can be used by any conscious, standing,
     non-stunned character on foot standing in an adjacent square beside the left or right side of the bed (the rear
     two-thirds of the truck's counter) while the truck is stationary on the ground.
205. *Seven turns up, five turns down.* The bed's height is tracked in integer ticks out of 35 (`lcm(7, 5)`): each
     turn raising adds 5 ticks (7 turns from flat to full height) and each turn lowering removes 7 ticks (5 turns
     from full height to flat), so reversing partway stays strictly proportional with no rounding drift.
206. *Two seconds to spill, ten seconds to empty.* Once the bed reaches the height of two turns of raising (10/35)
     at the end of turn 2, loose cargo in the bed (excluding cab overflow cargo past the bed's 30 spaces minus fixed
     bed weapons, pinned when spilling begins) starts spilling; over the next eight turns spent at or above that
     angle (turns 3 through 10), whole loose bed items (`insideCargo`, leaving fixed weapons and cab cargo untouched)
     are marked `dropped` in proportion to elapsed spill turns until every remaining loose bed item is gone at 10
     seconds, and cargo-dependent acceleration and top speed are refreshed once confirmed dropped. Lowering below
     10/35 pauses spilling; lowering to flat clears the bed state.
207. *Dumped cargo counter.* After the phase-5 update confirms the dumped cargo is marked dropped, one obstacle
     Region is placed behind the truck for that turn's dump via `droppedObstacle` / `placeDroppedObstacle` (#593),
     with a GM fallback notice if placement fails or the truck is airborne.

## Armored weapon box on an open bed, December 26, 2026 (Issue #28)

Compendium 1990 p. 62. Trucks stay unoffered (`TRUCKS_OFFERED`). The readings below were decided under Sacha's
standing instruction of 2026-12-25 on edge cases.

Rules: `module/rules/oversized.mjs` (`openBedBoxSums`, `OPEN_BED_BOX_SPACES`, `OPEN_BED_BOX_ARMOR`),
`module/rules/construction.mjs`, `module/rules/combat.mjs`, `module/rules/record-locks.mjs`, `module/rules/terrain.mjs`.
Service: `module/services/gameplay.mjs`, `module/services/debris-production.mjs`.
Tests: `tests/truck-construction.test.mjs`, `tests/truck-hits.test.mjs`.

208. *Six places at $11 and 5 lb a point.* An open bed with `design.bedBox` holds a separate six-facing armor block
     (`system.bedBoxArmor`: front, rear, left, right, top, underbody), distinct from the open bed's own underbody
     armor (`underbodyBack`, $30 and 14 lb/pt). The box itself carries no separate base price or weight. Its armor
     uses the cab's armor type and metal finish (metal at 5× weight = 25 lb/pt and `metalCost`, without the cab's
     sloped-armor cost factor, carrying readings 179 and 180 on).
209. *Up to six spaces of defensive weaponry.* Weapons on an open bed require `bedBox: true` and are capped at six
     spaces total (counting extra magazines and component armor/insulation, as on any bed). They take space from the
     open bed's 20 safe spaces alongside loose cargo (only loose cargo spills in `openBedSpill`). Mounting on
     `bedFront` and mounting a turret remain refused.
210. *Separate target and damage path.* An ordinary hit on an open bed reaches exposed loose cargo (through
     `underbodyBack` from below, or unarmored from sides/rear/top) and never bypasses the armored box to strike its
     weapons. Attacks with `targetType: "bedBox"` (location modifier 0, no truck side size bonus, no cab slope
     modifier, off-facing -2 outside the box face's arc) or GM `damage` with `bedBox: true` strike `bedBoxArmor` on
     the hit face, cross only the box's weapons, and exit through the opposite box face. Vehicle fire burns 1 point
     from each box face at phase 5, `bedBoxArmor` is locked after build in `installedArmor`, and lost box armor
     counts in phase debris baselines.

## Weapon pods on buses and ten-wheel trucks, and truck accessory audit, December 26, 2026 (Issue #28)

Compendium 1990 pp. 82–83 and 90. Trucks stay unoffered (`TRUCKS_OFFERED`); buses are offered (`BUSES_OFFERED`) and
now support weapon pods. The readings below were decided under Sacha's standing instruction of 2026-12-25 on edge
cases.

Rules: `module/rules/weapon-pods.mjs`, `module/rules/oversized.mjs`, `module/rules/construction.mjs`.
Service: `module/services/gameplay.mjs`.
Tests: `tests/bus-construction.test.mjs`, `tests/truck-construction.test.mjs`, `tests/weapon-pods.test.mjs`,
`tests/compendium-bunks-field-radio.test.mjs`.

211. *Correction to reading 143: weapon pod sizes on buses and trucks (p. 82 table).* The EWP row of page 82's
     table lists **Minibus** under "Up To 3 Spaces", **Buses** (30-foot and 40-foot buses) under "4 Spaces", and
     **Tractors & 10-wheel Cabs** and **10-wheel Carriers** under "Up To 3 Spaces". `weaponPod` is removed from
     `BUS_REFUSED_KINDS` and `TRUCK_REFUSED_KINDS`, and `bodyPodCapacity` returns 3 for `minibus`, `cabOverEngine`
     and `cabLongHood`, and 4 for `bus30` and `bus40`.
212. *Side pods on long bodies.* On a 30-foot or 40-foot bus or a ten-wheel truck, side hits on either half of a
     side (`left`/`leftBack`, `right`/`rightBack`) check the pod mounted on that side (`facingSurface(side)`) and
     pass overflow damage on to the struck half; aiming at a side pod (`targetType: "pod"`) accepts either half of
     that side. A top pod replaces turrets on top (as on any vehicle) and is checked on aimed/collision top hits.
213. *Truck accessory check.* Ten-wheel trucks (`cabOverEngine`, `cabLongHood`) are added to `BUNK_BODIES` (p. 90:
     a van or larger vehicle). Dischargers already scale by the 22.5-foot counter (1 front/rear, 3 per side/top/
     underbody), wheelguards allow pairs on each rear side, brakes/shocks/tire chains scale to 10 wheels, ramplates
     mount on the cab front, roll cages count the cab's six faces, and car-top carriers, cargo racks, active
     suspension, braking computer, overdrive, heavy-duty transmission, cycle blades and truck-engine boost bottles
     remain refused.

## Paid campaign services and acceleration for ten-wheel trucks, December 26, 2026 (Issue #28)

Compendium 1990 pp. 60-62; Classic p. 52. Trucks stay unoffered (`TRUCKS_OFFERED`). The readings below were decided
under Sacha's standing instruction of 2026-12-25 on edge cases.

Rules: `module/rules/oversized.mjs` (`truckArmorRate`), `module/rules/purchases.mjs` (`bedBoxArmorPlan`,
`bedBoxArmorPurchaseQuote`, `partPurchaseQuote`, `bodyTurretCapacity`), `module/rules/armor-repair.mjs`,
`module/rules/armor-type-change.mjs`, `module/rules/armor-removal.mjs`, `module/rules/armor-replacement.mjs`,
`module/rules/tire-fit.mjs`, `module/rules/construction.mjs` (`TRUCK_BED_LOCKED`), `module/rules/record-locks.mjs`.
Services: `module/services/purchases.mjs`, `module/services/armor-removal.mjs`, `module/services/engine-boost.mjs`,
`module/services/gameplay.mjs`.
Tests: `tests/truck-services.test.mjs`.

214. *Truck tires, truck plants, truck engines and four-space turrets in paid services.* Ten-wheel trucks use the
     oversized truck tire, truck plant and truck engine tables in `partPurchaseQuote` and `tireUnitProfile` just as
     buses do. All oversized bodies (buses and ten-wheel trucks) share the `"truck"` tire size in `tireSize` so
     salvaged truck tires fit across oversized vehicles and not across cars, vans, cycles or trikes. Oversized
     vehicles also carry `bodyTurretCapacity` of 4 for paid turret purchases, and `ownLimits` in
     `module/services/engine-boost.mjs` applies `oversizedAcceleration` (including truck turbocharger steps and
     transmission fault deductions) to ten-wheel trucks as well as buses.
215. *Cab armor vs bed armor rates in paid services.* On a ten-wheel truck, bed facings (`bedFront`, `leftBack`,
     `rightBack`, `topBack`, `underbodyBack`, `rear`) are priced and weighed at the bed armor rate ($30 and 14 lb/pt,
     without the cab's sloped-armor surcharge) across paid armor purchases, armor removal/storage, whole-armor shop
     replacement, and plastic/metal armor type changes, while cab facings keep the cab's own rate ($30/14 lb on
     cab-over, $32/15 lb on long-hood, with sloped surcharge if the cab is sloped).
216. *Open-bed armored box armor in paid services.* An open bed's armored weapon box (`section: "bedBox"`) supports
     paid armor purchase/installation (`bedBoxArmorPurchaseQuote`, $11 and 5 lb/pt in the cab's armor type/metal
     finish, with `originalBedBoxArmor` tracking the original retrofit waiver), repair (`bedBox:<facing>` and
     `bedBox:<facing>:metal`), removal/reinstallation, whole-armor replacement, and automatic inclusion alongside
     cab/bed armor when changing the vehicle's body armor type or metal finish.
217. *Truck structure locked after first build.* Once built, `originalConstruction` locks `design.bed`,
     `design.cabDoors`, and `design.bedBox` (`TRUCK_BED_LOCKED`), and `vehicleUpdateRefusal` locks `bedBoxArmor` and
     `originalBedBoxArmor` against direct non-GM edits.

## Truck designer and sheet controls, December 26, 2026 (Issue #28)

Compendium 1990 pp. 60-62. Trucks stay unoffered (`TRUCKS_OFFERED`) until `#186` live Foundry v14 checks pass.

Rules: `module/rules/oversized.mjs` (`truckDesignerChoices`, `TRUCK_DESIGN_FLAGS`).
Sheet & template: `module/sheets/record-sheet.mjs`, `module/sheets/design-totals.mjs`, `templates/record-sheet.hbs`,
`lang/en.json` (`BA.ArmorTruck`, `BA.ArmorBedBox`), `scripts/rendered-sheet/fixtures.mjs`.
Tests: `tests/truck-designer.test.mjs`, `tests/bus-designer.test.mjs`.

218. *Truck designer and sheet controls.* `truckDesignerChoices` provides the oversized chassis, suspension, truck
     plant/engine, load bed (`""` bare cab plus all five beds in `TRUCK_BEDS`), 10-wheel limit, and truck flags
     (`cabDoors`, `bedBox`). On a truck sheet, `vehicleGroups` renders all twelve cab/bed armor places
     (`BA.ArmorTruck.*`) plus the six `bedBoxArmor` places (`BA.ArmorBedBox.*`) when an open-bed armored box is
     fitted; `facings`, `targetFacings`, `personalBackHalves`, `collisionFacings`, and `serviceTargets` use
     `placeLabel` and expose `cabBack`, `bedFront`, `bedBox` target options, and `armorSections` (including `bedBox`,
     with `armorFacingChoices` switching the paid-armor facing selector to the six base facings when `bedBox` is
     selected). In active encounters, tipping-bed trucks expose cab `tipBed` controls (`raise`/`lower`/`stop`) and
     on-foot characters in a world with a tipping truck expose bed-side `tipBed` controls. `plantPurchaseOffer` uses
     `isOversizedBody` so trucks list truck plants and engines for replacement.

## Training paint rounds, December 25, 2026 (Issue #27, step 3)

Source: Compendium, second edition (1990), p. 90. Hidden in a world until its GM allows the publication. Name ours.

| Weapons | A round | Weight | Effect of a hit |
|---|---|---|---|
| Standard gun, rotary gun, automatic cannon, recoilless launcher, anti-armor gun, scatter gun, four-die heavy cannon, both rocket launchers | $1 | the plain round's | None |
| The four single rockets and the six-rocket pod | half the plain price | the same | None |

**The rule.** A weapon marked `training` hits as any weapon does, and its hit does nothing: no damage is rolled,
nothing bursts and nothing is queued (`trainingRound` in `module/rules/combat.mjs`). The round is still spent and
the firing action is still used. It holds for aimed fire, a missed shot that carries on, an area sweep, unaimed
automatic fire and these weapons on a tripod.

**Decisions.**
- The page excludes four kinds of weapon by name; two of them are not in the catalogue, and beams and flame
  projectors are left out as it says. It offers the round to every other weapon that takes ordinary ammunition. We
  enter it for the aimed weapons of Classic and the Compendium. Dropped weapons, the spike projector and the grenade
  launcher are left out: what they lay or launch is not a round that could mark a target. This is our reading.
  *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
- The six-rocket pod is priced as a single rocket is, as for its other warheads: half its price.
- The page says the round also has none of the paint dispenser's effect, so a hit leaves no coating.
- A person on foot takes nothing. The usual least of 1 point from any hit does not apply.
- The entry shows a damage of 0 and has no burst. Rockets stay volatile, as with every other load.
- The field is new and off for every saved weapon. It is not on the item sheet.

**Limits.**
- The page lets a training rocket be laser guided. Laser guidance is step 6.
- Hand weapons are not given the round; the page sits among vehicle accessories and does not name them.
- The 2039 catalogue prices training rockets at a quarter (p. 29). The Compendium's half is what is entered.

**Explosive spikes: follow-up.** Spikes that went off are held spent by a mark on their counter. If the mark and
the counter's removal both fail, only the encounter's record holds them spent; that record is now saved at once,
where before it waited for the movement command's own save.

Tests: `tests/training-rounds.test.mjs`.

## The 1992 catalogue's rounds for its own weapons, December 25, 2026 (Issue #27, step 3)

Source: Catalog from Hell (1992). Each weapon's entry names the rounds it takes (pp. 19, 22, 23), and the book
prints each round's rule again (pp. 27, 29, 30), so these entries carry that book's page and need only that book
allowed. The weapon table (pp. 201-202) gives the loaded rows as a second reading. Names ours.

| Weapon | Round | Damage | A round | Page |
|---|---|---|---|---|
| Light machine gun | Antipersonnel | 1 die - 1, double to a person on foot | $100, 2.5 lb | 27 |
| Light machine gun | High-density | 1 die | $40, 5 lb | 29 |
| Light machine gun | Tracer | 1 die - 2 | $20, 2.5 lb | 30 |
| Heavy machine gun | Antipersonnel | 2 dice - 2, double to a person on foot | $250, 5 lb | 27 |
| Heavy machine gun | High-density | 2 dice | $100, 10 lb | 29 |
| Heavy machine gun | Tracer | 2 dice - 4 | $50, 5 lb | 30 |
| Heavy recoilless rifle | Shaped-charge | 7 dice + 7, no burst | $225, 15 lb | 29 |
| Super rocket | Armor-piercing | 9 dice + 9, no burst | the rocket costs $22,500 | 30 |
| All four | Training paint | none | $1; the rocket costs $7,500 | 30 |

**The rule.** None is new. Each round is the one already built for the Compendium's weapons, with the same factors;
the two books agree on these six rounds. `HELL_ROUNDS` in `module/data/equipment.mjs` adds the weapons to each
round's list and labels the entries with this book.

**Not entered, because this book's rule differs from the one built.**
- Incendiary rounds for the two guns, and squash-head shells for the launcher, were left out at first. They are
  entered now with the Compendium's rule; see "Catalog from Hell: incendiary rounds and squash-head shells" below.
- Incendiary warhead for the nine-die rocket: left out at first because its fire numbers were not read. Entered
  now; see "Catalog from Hell: incendiary rounds and squash-head shells" below.
- Explosive rounds for the two guns (p. 28) were left out at first. Sacha ruled on 2026-12-25 that every explosive
  round takes metal armor off on a 5 or 6, and they are entered now: see "Explosive rounds" below.

Tests: `tests/catalogue-rounds.test.mjs`.

## Smoke and tear gas rockets, December 25, 2026 (Issue #27, step 3)

Source: Compendium, second edition (1990), p. 81. Where the line lies is from Catalog from Hell (1992), p. 33, which
repeats the entry and adds that sentence. Hidden in a world until its GM allows the Compendium. Names ours.

| Weapon | Counters in the line | Smoke | Tear gas |
|---|---|---|---|
| Single compact rocket | 2 | $50 | $100 |
| Single light rocket | 2 | $75 | $150 |
| Single medium rocket | 4 | $140 | $280 |
| Single heavy rocket | 6 | $200 | $400 |
| Six-rocket pod | 2 | $450 | $900 |
| One-die rocket launcher | 2 | $20 a round | $40 a round |
| Twin-die rocket launcher | 4 | $35 a round | $70 a round |

Weights are the plain rocket's or round's.

**The rule.** A rocket marked `smokeLine` does no damage and rolls nothing. Fired at a ground point, it lays that
many ordinary smoke counters (1 inch by 1/2 inch) end to end. The first counter touches the firing vehicle's counter
without overlapping it, and the line runs toward the chosen point; the point gives only the direction, and it must
lie in the weapon's arc. Each counter is an ordinary smoke or tear gas field and lasts as one does. Rules:
`module/rules/smoke-rockets.mjs`.

**Decisions.**
- *Where the line lies.* The Compendium does not say. The later book starts the line from the firing vehicle's
  side, aimed as the firer chooses inside the weapon's arc, and that is what is built. The answer is
  used in a world that allows only the Compendium, since it settles the same entry.
  *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
- *Two counters a die.* The compact rocket rolls one die less one, so it counts one die and lays two counters.
- *The pod.* The page gives it six overlapped two-inch lines. They lie on the same two inches, so two counters are
  laid, and the pod is used up as usual.
- *No to-hit roll.* Nothing is aimed at. The shot still uses the weapon, the round and the firing action, and it
  is refused when aimed fire is refused (after a crash, or during a maneuver that bars it).
- *Choosing the direction.* The sheet's existing ground-square target gives the point. A target on the map is
  refused for these rockets.
- *Fired unaimed along its fixed line*, the rocket lays its line straight out from its mount.
- Tear gas costs twice the plain price: twice the rocket for a single rocket or the pod, twice the round for a
  launcher.
- Rockets stay volatile, as with every other load.

**Limits.**
- Not on a tripod: a tripod has no vehicle side to lay the line from, so these entries are not offered for one.
- The 1992 book also loads these rockets with a hotter smoke; that smoke is not built.
- Walls and water do not change the line; each counter then follows the rules every smoke counter follows.
- The fields are new on the item only: `smokeLine` starts at 0, so saved weapons are unchanged.

Tests: `tests/smoke-rockets.test.mjs`.

## Flare rounds, December 25, 2026 (Issue #27, step 3)

Source: Compendium, second edition (1990), p. 81. Hidden in a world until its GM allows the publication. Name ours.

| Entry | A round | Fired at a target | Fired for light |
|---|---|---|---|
| Twin-die rocket launcher, flare rounds | $20, 5 lb | To hit 10, 1 die - 2, fire modifier 2, burn duration 0 | Lights 20 inches around a point within 15 inches of the firer, for five turns |

**The rule.** A weapon marked `flare` fires in two ways. At a target on the map it is an ordinary shot with the
entry's numbers. At a ground point it rolls nothing: it puts a marker circle on the scene that carries the flare's
record (`module/rules/flares.mjs`). While the flare burns, a target whose counter's center is in the circle is
fired at with a night entry of -1 where it would be worse (`searchlightVisibility` in
`module/rules/searchlights.mjs`). This is read for vehicle weapons, hand weapons, tripods, hand-to-hand attacks,
area sweeps, and grenades aimed at a lit point.

**Decisions.**
- *Five seconds* is five turns of five phases: the flare burns for 25 phases from the phase it is fired in. Its
  marker is removed when it goes out.
- *To -1.* The entry is held at -1. A firer whose night optics already give -1 gains nothing more. Glow paint on a
  target keeps its own, milder entry, and a searchlight on a target still removes the whole entry.
- *No arc and no to-hit roll for the light.* The page lets the center be anywhere within 15 inches of the firer, so
  the launcher's arc is not checked and the center is measured from the vehicle's counter's center.
- *No burst.* The page gives the direct shot a to-hit number, damage and fire numbers and no burst.
- *Mixing.* The page lets flares be mixed with plain rounds. A weapon holds one kind of round here.
- A flare has no effect in daylight; firing one for light is still allowed and spends the round.
- The light is recorded on the marker. If the marker cannot be placed, the report says the flare lights nothing.
- Saved weapons are unchanged: the mark is new and off.

**Limits.**
- Line of sight to the lit target is not affected: a flare changes the night entry only.
- The light reaches every level of a scene the marker is on.
- The hand flare launcher (2038, p. 33) was added later: see "Hand flare launcher" below.

Tests: `tests/flare-rounds.test.mjs`.

**Encounters.** A flare burns only in the encounter it was fired in. When the encounter ends, the markers of its
flares and illumination shells are taken off its scene (`clearLightMarkers` in `module/services/gameplay.mjs`;
found live on #186, where a shell's marker stayed). A marker that could not be removed then is reported to the GM,
lights nothing in the next encounter and is removed at that encounter's first phase end.

## Ice dispensers and ice patches, December 25, 2026 (Issue #27, step 4)

Source: Compendium, second edition (1990), p. 79 (the two dispensers and what their ice does), p. 9 (the ice road
condition) and p. 54 (racing slicks on ice). Each number was read from the page image.

| Entry | DP | Price | Weight | Spaces | Shots | A shot | Counter |
|---|---|---|---|---|---|---|---|
| Ice patch dispenser | 3 | $750 | 50 lb | 2 | 25 | $20, 2 lb | 1 by ½ inch |
| Heavy-duty ice patch dispenser | 4 | $1,000 | 100 lb | 3 | 10 | $100, 10 lb | 2 by 1 inch |

Loaded, they come to $1,250 and 100 lb, and $2,000 and 200 lb, as the page lists. Both are sold only in a world that
allows the Compendium and are declared with the dropped liquids, where the page lists them.

**The rule.**
- A dispenser lays an ice patch (road field kind `ice`) as an oil dispenser lays its slick. The patch does not expire.
- A vehicle that drives onto a patch takes a D2 hazard, once for each time it comes onto the patch
  (`zoneEffect` in `module/rules/hazards.mjs`). On racing slicks it is D3 (p. 54).
- A maneuver made while any part of the path is on ice is D4 harder (`module/rules/move-plan.mjs`). On racing slicks
  it is no harder again, since slicks already count ice as D4.
- Burning oil that overlaps a patch on the same scene level melts it: the patch is removed when the phase ends
  (`meltedIce` in `module/rules/ice.mjs`). The water left has no effect of its own.

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)").*

- Page 79 names only maneuvers for the D4. Page 9 states that ice raises every maneuver or hazard by D4. We apply both: another
  hazard met while the vehicle is on a patch is also D4 harder. The D2 for driving onto the patch is not raised by
  the patch itself, as burning oil's own hazard is not raised by its oil.
- Ice and oil under the same vehicle both add (D4 and D2), as rain and oil already do.
- Ice does not give the -1 that oil gives to weapons fired from a vehicle on it; neither page says it does.
- People on foot are not affected by ice; the pages give no rule for them.

**Not built.**
- The page also melts a patch hit by a flamethrower. A flamethrower cannot be aimed at a field yet, so the GM
  removes the patch by hand in that case. A napalm mine going off melts the ice near it; see "Napalm mines".
- An ice patch dropped in water is laid as on a road. The pages give a land vehicle no rule for ice laid in water.
- (Ice rounds for the oil gun, p. 81, are entered with the oil bag launcher; see its section.)

Saved worlds are unchanged: `ice` is a new field kind and nothing existing uses it.

Tests: `tests/ice-droppers.test.mjs`.

## Cloud streamers, December 25, 2026 (Issue #27, step 4)

Source: Compendium, second edition (1990), p. 79. Each number was read from the page image. Names are ours.

The weapon: 1 DP, $100, 50 lb, 1 space, 2 shots. It is sold with one of three loads; both shots are the same load.

| Entry | A shot | Loaded | Its line is |
|---|---|---|---|
| Cloud streamer, smoke | $50, 25 lb | $200, 100 lb | Smoke |
| Cloud streamer, tear gas | $100, 25 lb | $300, 100 lb | Tear gas |
| Cloud streamer, paint | $50, 10 lb | $200, 70 lb | Paint |

**The rule.** A shot lays a straight cloud 5 inches long and ½ inch wide, starting at the weapon's own side of the
vehicle. It is built from five ordinary 1 by ½ inch cloud counters laid end to end, using the smoke rocket's line
(`module/rules/smoke-rockets.mjs`, weapon fields `smokeLine` and the new `lineKind`). The firer picks a ground point
to give the direction, which must lie in the mount's firing arc; there is no to-hit roll. Each counter then works
and clears exactly as a dropped smoke, tear gas or paint cloud does. The weapon is declared with the dropped
gases, where the page lists it.

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)").*

- "Aimed like regular weapons" is read as: any direction inside the mount's arc, with the line still starting at
  the vehicle's side. A turret mount may lay it in any direction.
- The page prices no glow paint load for the streamer, so none is sold.

**Not built.**
- Automatic fire. The page has a streamer on automatic fire at once and then once a turn in that same phase, which
  is not how automatic fire is timed here. The command refuses it for a streamer and says so.
- Corner mounts (p. 55 allows them for streamers) wait for corner mounts in general.
- The flame cloud streamer waits for flame clouds (step 7).

Saved worlds are unchanged: `lineKind` is a new weapon field and is blank on every existing weapon.

Tests: `tests/cloud-streamers.test.mjs`.

## One-shot dischargers, December 25, 2026 (Issue #27, step 4)

Source: Compendium, second edition (1990), p. 85. Each number was read from the page image. Names are ours.

A discharger is a single charge fixed to the outside of one facing: 5 lb, no space, one shot, not reloaded.

| Entry | Price | It lays |
|---|---|---|
| Oil discharger | $50 | An oil slick |
| Igniting oil discharger | $100 | A burning oil slick |
| Ice patch discharger | $75 | An ice patch |
| Paint discharger | $40 | A paint cloud |
| Glow paint discharger | $160 | A glow paint cloud |
| Smoke discharger | $50 | A smoke cloud |
| Tear gas discharger | $75 | A tear gas cloud |

**The rule.**
- Fired, a discharger lays the ordinary 1 by ½ inch counter of its dispenser, placed as a dropped weapon on that
  mount is placed. It is then spent; a new one is bought to replace it.
- A facing holds one discharger for each 7.5 feet of its length: one on the front and one on the rear, two on each
  side, the top and the underbody (`dischargerCapacity` in `module/rules/dischargers.mjs`). A design with more is
  refused by construction. A cycle has front and rear mounts only, so it holds one on each.
- Only a discharger that still holds its charge can be lost; a fired one is left out of the check.
- When a weapon hit strikes a facing that carries working dischargers, one die is rolled; on a 1 one of them is
  destroyed. A collision or a roll that damages the facing destroys every discharger on it. For a queued hit the
  die and the loss are one recorded step, applied once.
- A discharger is outside the armor: a hit that gets through the armor never picks it as the component it reaches.

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)").*

- The page gives a discharger no DP. It is recorded with 1 so the existing rules can mark it working or destroyed;
  nothing else damages it.
- On a 1, the first working discharger recorded on that facing is the one lost. The page does not say which.
- The check is made for every weapon hit on the facing, including a mine under the vehicle for underbody ones and
  a hit the armor stops.
- The igniting oil discharger is not treated as one of the weapons that make a burning vehicle explode
  (Classic p. 30 names the flaming oil jet; a discharger sits outside the vehicle).
- A discharger laid from the front, top or underbody of a moving vehicle lands under it, so it can affect its own
  vehicle, as the page warns.

**Not built.**
- The flame cloud discharger waits for flame clouds (step 7).
- The flechette charge and the point-defense charge are grenades with their own burst rules and were not entered
  here; both came later (the dart-burst and close-defense dischargers below).
- Dischargers on a sidecar are refused. Corner mounts wait for corner mounts in general.
- Larger vehicles than the system has now would hold more on their longer facings by the same rule.

Saved worlds are unchanged: `discharger` is a new weapon flag and is off on every existing weapon. The part
settings a player cannot edit after the first build now also include `training`, `smokeLine`, `lineKind`,
`flare` and `discharger`, so a cheap round cannot be turned into a real one by hand.

Tests: `tests/dischargers.test.mjs`.

## Component armor, December 25, 2026 (Issue #27, step 5)

Source: Compendium, second edition (1990), p. 85. Each number was read from the page image.

**The rule.**
- Armor can be fitted around one part of a vehicle: $5 and 2 lb for each point, for each space the part takes. A
  part of less than one space is priced as one space. A part carries at most 20 lb of armor a space, so 10 points.
  The armor itself takes one space.
- A weapon is armored with its extra magazines, and the power plant with what is fixed to it (a laser battery and
  other parts that need the plant): their spaces are added to the part's when the armor is priced.
- The armor protects from every direction and need not match the vehicle's armor. It works as more DP for the
  part: damage that reaches the part wears the armor down first (`module/rules/component-armor.mjs`). This holds
  for weapon hits, collisions, a blast inside the vehicle and the point a vehicle fire does each turn.
- A design may armor the plant and one weapon on each mount (front, rear, left, right, top, underbody, turret).
- It is fitted between encounters with the vehicle sheet's "Component armor" panel, shown when the world allows
  the Compendium. Construction counts its price and weight, and its space: in the turret for a turret weapon,
  otherwise in the body. Owners may order changes after the first build (#592).

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)"), except where a point says it is open.*

- "Any one vehicular component" is built for installed weapons and the power plant, the parts a hit can reach
  here. Fuel tanks, cargo and other gear cannot be armored yet.
- The plant's armor protects the plant. The parts fixed to it add to the price but are not hit separately in this
  system, so they have no armor of their own.
- A destroyed part's armor protects nothing more.
- Reducing armor caps its remaining points at the new maximum. A paid increase adds only the new
  points. Existing damage remains until repaired through Campaign service (#592).

**Not built.**
- Armor shared by a linked set of identical weapons was added later: see "Component armor for a linked set" below.
- Component armor on cycles (half a space there) and on a sidecar's parts: refused with a clear message.

Saved worlds are unchanged: `componentArmor` is a new field, zero on every existing part, and a hit on a part
without armor is worked out and recorded exactly as before.

Tests: `tests/component-armor.test.mjs`.

## Fire insulation, December 25, 2026 (Issue #27, step 5)

Source: Compendium, second edition (1990), p. 86. Each number was read from the page image.

- A fire-resistant jacket around one internal part: $150 and 25 lb for each space of the part, and one space of
  its own (`module/rules/fire-insulation.mjs`). It adds no DP.
- It cannot go around the crew or a combustion engine. A fuel tank can have it.
- An insulated part takes no damage from a vehicle fire, and half from flame weapons.
- An insulated weapon cannot set the vehicle on fire or make it explode: damage to an insulated flame or
  igniting-oil weapon gives no fire check, and an insulated weapon with volatile ammunition does not count when
  a burning vehicle is checked for an explosion.
- A part has insulation or component armor, never both.
- It is fitted between encounters with the vehicle sheet's "Fire insulation" panel, shown when the world allows
  the Compendium. Owners may order changes after the first build (#592).

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)"), except where a point says it is open.*

- Built for installed weapons, an electric power plant and fuel tanks, the parts fire rules already treat one
  by one. Other internal parts are not offered.
- The price follows the part's space exactly: half a space is $75 and 12.5 lb, and a part that takes no space
  (a tank of 5 gallons or less) pays nothing but the one space. The page gives no minimum, unlike component armor.
- A weapon's extra magazines are insulated with it and add to its space, as for component armor. A fuel tank
  is priced by the space it would take alone. The plant is priced by its own space.
- Half damage is rounded up, as the page does for a roll cage: 3 points of flame damage do 2. The hit must work
  through twice the part's DP before it passes on to the next part.
- "Flame weapons" are flame projectors and burning oil on the road. Lasers, incendiary rounds and thermite
  grenades do full damage.
- An explosion of the vehicle destroys insulated parts with the rest: the page protects them from the fire's
  damage, not from the vehicle blowing up.
- An insulated power plant can still start a fire when damaged; the page names weapons only.
- The first build includes the jacket in the design price. Subsequent changes use paid refits (#592).

**Not built.**
- Insulation on cycles and sidecars, and around parts other than weapons, the plant and fuel tanks.

Tests: `tests/fire-insulation.test.mjs`.

Saved worlds are unchanged: `fireInsulated` is a new field, off on every existing part.

## Armored hubs, December 25, 2026 (Issue #27, step 5)

Source: Compendium, second edition (1990), p. 85. Each number was read from the page image.

- Armor on the outside of one wheel: $10 and 4 lb a point, at most 40 lb a hub, in the vehicle's armor type
  with that type's price and weight factors, as for a wheel shroud (`module/rules/armored-hubs.mjs`).
- It goes on a wheel that faces the outside; of a pair of wheels only the outer one.
- When the tire is hit, one die is rolled: on 1 to 4 the hub takes the damage first and only the rest reaches
  the tire; on 5 or 6 the tire is hit directly.
- A hub stops damage only from the vehicle's side. With a wheel shroud on the same wheel the shroud is tried
  first, and what passes it meets the hub, each with its own die.
- A hub does not change handling.
- It is fitted between encounters with the vehicle sheet's "Armored hubs" panel, shown when the world allows
  the Compendium. The owner can order changes after the first build (#592).

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)"), except where a point says it is open.*

- "From the side" is read as a shot that strikes the left or right side of the vehicle, at a wheel on that
  side. A tire shot from the front or rear, and tire damage from the road (mines, spikes, debris, obstacles),
  is never rolled for.
- At a paired wheel position the first tire listed there is taken as the outer one; the other has no hub.
- A depleted hub stays on the record until repaired, replaced or removed.
- Vehicle fire does not burn hub armor: the page gives no rule for it.
- Remove hubs before changing the vehicle's armor type. Their price counts toward the first build.
  Later changes use paid refits (#592).

**Cycles, added December 25, 2026.** The page lets a cycle use hubs if it buys a pair, covering both sides.
- Each of a cycle's two wheels has a hub position on its left and one on its right. Each hub is priced and
  weighed as any hub and has its own armor.
- A side shot that reaches a wheel is rolled against the hub on that side only. A wheel hit from the front or
  rear meets no hub.
- *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
  "Two" is read as two for each wheel fitted, so a cycle with hubs on both
  wheels carries four; the other reading is two for the whole cycle. A wheel with a hub on one side only is a
  build error. The two hubs of a wheel may carry different points. A cloud that surrounds the wheel meets the
  first hub that still has armor.

**Not built.**
- Hubs on a trike's single wheel and on sidecars.
- Metal hub armor.
- Dummy hubs and dummy wheel shrouds (p. 86) were added later: see "Decoy wheel shrouds and hubs" below.

Saved worlds are unchanged: a hub is a new item kind, and a tire hit on a vehicle without one is worked out and
recorded exactly as before.

Tests: `tests/armored-hubs.test.mjs`.

## Laser guidance, December 25, 2026 (Issue #27, step 6)

Source: Compendium, second edition (1990), pp. 78 and 83. Each number was read from the page images.

- The targeting beam (p. 78): to hit 6, no damage, 1 DP, $1,000, 50 lb, no space, and it draws no power. Its hit
  is reported and does nothing else.
- Guidance (p. 83): a laser is tuned to guide for $500, with no weight or space. A rocket is built to be guided
  for $200; a launcher pays that on every round (`module/rules/laser-guidance.mjs`).
- The laser and the rockets are joined by an ordinary $50 weapon link. Only the laser is aimed.
- Fired at one target: the laser rolls to hit first. If it hits, each guided rocket rolls two dice with no
  modifiers and hits on 4 or more. If the laser misses or is not fired with them, the rockets cannot hit.
- One laser guides any number of rockets from the same vehicle that bear on the same target.

**How it is used.** The vehicle sheet's "Laser guidance" panel tunes a laser or makes a rocket weapon guided,
between encounters, when the world allows the Compendium. Put the laser and the rockets in one weapon link and
fire the link with the laser as the weapon aimed. The guided rockets then go to the laser's target and not
along their fixed lines. After the vehicle's first build only the GM fits or removes guidance.

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)").*

- The price is written on the item: on its cost for a laser, a single rocket or a pod (a pod pays for each
  rocket it holds), and on its price for each round for a launcher, so loading, reloading and extra magazines
  all charge it. What was added is recorded and comes off exactly when guidance is removed.
- A guided rocket fired on its own, with an untuned laser, or in a link whose aimed weapon is not the tuned
  laser, is spent and misses: the page gives it no chance to hit.
- A guided rocket must still bear on the target and be in range; one that is not misses.
- A guided rocket that misses is lost; it does not go on to hit something else.
- Any vehicle laser in the catalogue can be tuned. The page bars pulse lasers, which are not in the catalogue.
- The targeting beam needs a working power unit like any laser, though it uses no power.
- Smoke between the laser and the target gives the laser its usual penalty to hit and nothing more.

**Not built.**
- The rocket types the page excludes (surface-to-air, radar-guided and wire-guided) are not in the catalogue.
- The reactive web's reply before guided rockets land (p. 86).

Saved worlds are unchanged: the new fields are off on every existing item, and a volley without a tuned laser
and guided rockets is worked out exactly as before.

Tests: `tests/laser-guidance.test.mjs`.

## Flame clouds, December 25, 2026 (Issue #27, step 7)

Source: Compendium, second edition (1990), p. 79 (the weapons and the cloud), p. 31 (fire table) and p. 85 (the
discharger). Each number was read from the page images.

- Dispenser: 2 DP, $500, 50 lb, 2 spaces, 10 shots at $60 and 5 lb; a half-inch by one-inch cloud.
  Heavy-duty dispenser: 2 DP, $1,000, 100 lb, 3 spaces, 10 shots at $240 and 20 lb; a one-inch by two-inch cloud.
  Streamer: 1 DP, $200, 100 lb, 2 spaces, 2 shots at $300 and 25 lb; a straight line five inches long, aimed
  like the other streamers. Discharger: $150, on the dischargers' own rules.
- The cloud looks like a paint cloud and blocks fire as one does, but does not coat a vehicle. It lights one
  phase after it is laid, burns for two turns and then is an ordinary smoke cloud
  (`module/rules/flame-clouds.mjs`, `module/rules/hazards.mjs`).
- A burning cloud does 1d6-1 to every armor facing and every exposed part of a vehicle in it. A wheel's shroud
  takes the damage before its hub, and the hub before the tire, with no die to decide it. A part behind armor
  that is gone takes one 1d6-1 as a weapon hit would deliver it.
- Driving into a burning cloud is a D2 hazard.
- Fire table: fire modifier 3, burn duration 1, for all three flame cloud weapons.

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)").*

- The page does not say how often a vehicle in the cloud is burned. It is burned when it enters or is first
  found in the burning cloud, and again once a turn while it stays, as burning oil already works here.
- One roll for each of the six armor facings and one for each tire. Each facing's roll is applied as a weapon
  hit on that facing, so damage past the armor goes inside in the usual order; the damage itself causes no
  further control roll, as with burning oil.
- The fire modifier is applied once for each burning, on the damaged facing with the least armor left. The 2038
  catalogue (p. 13) says once however many parts are damaged; the Compendium's table does not say.
- Dischargers on a burned facing are checked for loss like on any weapon hit there. A fire suit protects the
  crew as it does from a flamethrower, and fire insulation halves the damage to an insulated part.
- The D2 hazard applies when a vehicle first drives into a burning cloud. A vehicle already inside when the
  cloud lights takes the damage and no hazard. "From open air" is not checked against other clouds.
- People on foot: first built as unharmed, since the page names vehicle parts and armor only. Changed by Sacha's
  ruling of 2026-12-25; see "Flame clouds and people on foot" below.
- A cycle's open sides: each side's roll is applied as one weapon hit on that side, not to every exposed part.
- The smoke left behind lasts a minute, like other smoke, and covers the same counter.
- A flame cloud does not melt ice: the page lists flamethrowers, burning oil and napalm mines.

**Not built.**
- Mines set off by a burning cloud or burning oil. (The cloud bomb has its own section below.)
- The parts the page lists for large vehicles (fifth wheels, trailer hitches).

Saved worlds are unchanged: the new field kinds appear only when a flame cloud weapon is fired.

Tests: `tests/flame-clouds.test.mjs`.

## Rocket platforms, December 25, 2026 (Issue #27, step 8)

Source: Compendium, second edition (1990), p. 84 (the platform and the universal option) and p. 82 (the table of
sizes by body). Each number was read from the page images.

- Three sizes: one space, $75 and 50 lb; two spaces, $100 and 100 lb; three spaces, $150 and 200 lb. A platform
  takes no space in the vehicle, sits on top and turns as a turret does. It holds rockets that are fired once,
  up to its number of spaces (`module/data/equipment.mjs`, `module/rules/turrets.mjs`).
- Largest platform by body: none on a cycle; one space on a subcompact or a light trike; three on a van or a
  camper; two on the other car bodies, the pickup, the station wagon and the medium, heavy and extra-heavy trikes.
- The universal option costs $1,000 more, with no weight or space, and lets the platform fire straight up.
- The design check and the purchase check use the platform's own row of the table, not the turret row, so a
  subcompact that takes no turret takes a one-space platform (`module/rules/construction.mjs`,
  `module/rules/purchases.mjs`).

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)").*

- A platform is recorded as a kind of turret. A design has one top mount, so a vehicle has a turret or a
  platform, not both. The page does not say either way.
- "Single-shot rockets" is read as the four single rockets and their other loads. The six-rocket pod and the
  reloading launchers are refused, because they are not fired once.
- The racing bodies are not in the table and take no platform.
- The page gives the platform no damage points. It is recorded with 1, as the turrets here are, and
  rockets on it are hit as turret weapons are.
- A platform cannot be a concealed mount: the page offers no such version.

**Not built.** Rocket magazines, weapon pods, rocket pods and manned turrets (pp. 82-84). The
table gives a sidecar no platform; a cycle takes none here, so its sidecar has none either.

## Rocket magazines, December 25, 2026 (Issue #27, step 8)

Source: Compendium, second edition (1990), p. 84. Each number was read from the page image.

- A magazine comes in one, two or three spaces and holds that many spaces of one kind of single rocket, chosen
  when it is fitted. It costs $50 and weighs 15 lb for each space, plus its rockets.
- It lets rockets earn the sustained fire bonus, can feed a turret and cannot feed a rocket platform.
- It has no damage points of its own and is lost when one rocket in it is destroyed.
- Entered as twelve weapons: three sizes for each of the heavy, medium, light and compact single rockets. The
  rockets are its ammunition, at the single rocket's price and weight; its to-hit number, damage and burst
  radius are the rocket's (`module/data/equipment.mjs`).

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)").*

- A magazine is one weapon: it fires one rocket a turn. That is how it earns sustained fire, which separate
  single rockets never do.
- The magazine takes its capacity in spaces; the rockets inside add none. The page gives no other figure.
- Its damage points are those of one of its rockets, which is the same as losing it when one rocket is.
- It takes no extra magazine and no magazine selector or free-choice hardware.
- It is reloaded between encounters at the single rocket's price for each missing rocket.
- A rocket's guidance, bought for a magazine, is charged on each rocket as it is for the reloading launchers.

**Not built.**
- An empty magazine is lost as soon as the armor in front of it is breached. Here an empty magazine keeps the
  damage points of one rocket.
- Magazines of the 1992 catalogue's rocket, and of rockets with other loads (armor-piercing, incendiary,
  smoke, tear gas, training).

## Weapon pods, December 25, 2026 (Issue #27, step 8)

Source: Compendium, second edition (1990), p. 83 (the pod), p. 84 (the rocket pod) and p. 82 (the table of sizes
by body). Each number was read from the page images.

- A pod holds one to four spaces of weapons: $500 and 150 lb, $1,000 and 250 lb, $2,000 and 400 lb, $3,000 and
  600 lb. On the sides pods come as a matched pair of one size. Their weapons fire to the front or to the rear,
  all the same way, with the arc of a front or rear weapon (`module/rules/weapon-pods.mjs`).
- Pod armor is $10 and 4 lb a point, up to 40 lb, so ten points; it need not match the vehicle's armor.
- A rocket pod is half the price and weight, carries no armor and holds only rockets that are fired once.
- Largest pod by body: one space on a subcompact, a compact and the light, medium and heavy trikes; two on the
  mid-sized car, sedan, luxury car, pickup, station wagon and extra-heavy trike; three on a van or camper.
- Enemy fire on a side that carries a pod rolls one die. On the pod's number of spaces or less the pod is struck:
  its armor takes the damage first, then its weapons, then the side armor as usual. On a higher roll the pod is
  missed and the side takes the hit (`module/services/gameplay.mjs`).
- A vehicle with any pod loses a tenth of its top speed. With only one pod of a pair its handling class is three
  lower.
- A collision on a side that carries a pod always strikes the pod: no die is rolled, and the pod's armor, then
  its weapons, take the damage before the side.
- In a roll, the pod on the side that lands is torn off with the weapons in it. It stays on the vehicle's record,
  marked as torn off, and no longer counts: no pod die on that side, and the pod left on the other side is a
  lone pod.
- A side pod can be aimed at from its own side at -2 ("Weapon pod (from its side)" in the target list). A hit
  strikes the pod with no die. A miss by one or two strikes that side instead; a miss by more strikes nothing.
- One pod can sit on top in place of a turret, alone or with a pair on the sides. It is fitted and removed on
  its own, and a vehicle with a turret or a rocket platform takes none. It is aimed at as a turret is ("Turret"
  in the target list, at -2): a hit strikes the pod's armor, then its weapons, then the top armor.
- An ejection system is $250 a pod, with no weight. In an encounter a crew member ejects the pods as a firing
  action (`module/services/pod-ejection.mjs`): the side pods go together, a pod on top goes on its own, each
  with the weapons in it. The pods stay on the record, marked as off the vehicle.

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)"), except where a point says it is open.*
The points on pods in rolls, collisions, aimed shots, on top and ejected came later. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases, except where a point says it is open.*

- The page lets the owner say which pod weapon is outermost. Here the weapons are struck in the order they are
  listed on the vehicle.
- Pod weapons are outside the armor: damage that breaks through the side never reaches them from inside, and a
  hit on the front or rear never does either.
- Pod armor is entered as plain armor points only. The page allows other armor types within the weight limit.
- The reduced top speed is kept to the 2.5 mph steps other top speeds use, rounded down.
- The die is rolled for every hit by enemy fire on that side, a burning cloud included, and not for a collision.
- An empty pod can still be struck; its armor takes the damage and the rest goes on to the side.
- The pair is fitted, changed and removed together. After the first build, the owner can order the work
  from the vehicle sheet. Campaign service repairs armor on a pod still attached to the vehicle (#592).
- Racing bodies are not in the table and take no pods.
- A shot aimed at a pod that misses by one or two is then an ordinary hit on that side, so it rolls the pod die
  like any other. The other reading sends it straight to the side armor.
- A near miss counts only for a shot that could have hit: a natural 2, or a target out of arc or range, strikes
  nothing. A guided rocket aimed at a pod hits the pod or misses; it has no near miss.
- A pod torn off in a roll takes its weapons with it whatever their state, and its armor is not counted against
  the roll's damage. The page does not say how a torn-off pod is replaced.
- A torn-off pod still costs the tenth of top speed while the other pod is on the vehicle.

- A top pod uses the same table of sizes by body as the side pods, so a subcompact, which takes no turret, takes a
  one-space pod on top. The page says only "in place of a turret".
- A top pod's weapons all fire one way, front or rear; the side pods' weapons may fire the other way.
- The die for a pod is the side rule only. Fire on the top that is not aimed at the pod goes to the top armor; a
  collision on the top goes through the pod first, and a roll onto the top tears it off.
- A lone top pod costs no handling: the page takes three off for a side pod without its match.
- The page gives ejection no cost in actions. Here it is a firing action, as triggering any other device is.
- Both pods of a side pair carry the ejection system, or neither. A rocket pod's ejection system is $250 too;
  only the pod itself is half price.
- Each ejected or torn-off pod leaves one obstacle Region (#593). A side pod lands against the middle of
  its side and a top pod against the rear. A roll uses the counter after its movement and turn. As for other
  road obstacles, each half-inch square uses the vehicle's level and elevation and triggers tire checks and a
  D3 hazard on entry. The encounter, vehicle and part identify the drop. If the scene write fails after the
  loss, the report names the side to check. The firing action or crash is never repeated to place a counter.
- Ejecting the last pod gives back the tenth of top speed. Ejecting one side pod's survivor after a roll ends the
  lone-pod handling loss.
- A pod that is off the vehicle takes no weapon and cannot be put back during an encounter. Saving the pods again
  between encounters buys a new pod with fresh armor. Lost weapons stay destroyed. A surviving pod
  keeps its wear and costs nothing unless upgraded (#592).
- A shot aimed at a pod that strikes the side has not missed, so it does not carry on to another target.

**Not built.**
- The four-space pod's bodies (none of the bodies here take one).
- Pods on a cycle (the table gives a cycle a one-space pod).
- Aiming a hand weapon or a tripod weapon at a pod: only vehicle weapons can pick it.

## The gunner's turret, December 25, 2026 (Issue #27, step 8)

Source: Compendium, second edition (1990), p. 82 (the item and the table of turret sizes by body). Each number was
read from the page image. "Gunner's turret" is our name for the page's turret that carries its gunner.

- A three-space gunner's turret is $3,500, 400 lb and 2 spaces of the body; the concealed one is $4,500, 600 lb
  and 5 spaces. It holds its gunner and one space of weapons (`module/data/equipment.mjs`,
  `module/rules/turrets.mjs`).
- The gunner inside aims the turret's weapons at +1, and fires no other weapon unless it is smart-linked to one of
  them.
- When the top armor is broken through, the gunner takes the damage before the turret's weapons do
  (`module/services/gameplay.mjs`).
- The concealed one is raised and lowered like any concealed turret.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The gunner takes two of the turret's three spaces, as a crew member does anywhere, and so takes no room in the
  body: a vehicle with a gunner and this turret is given those two spaces back. With no gunner in the crew
  nothing is given back.
- Only a body that takes a three-space turret takes it: here, the van.
- The gunner is one of the vehicle's gunners, seated in the turret from the vehicle sheet between encounters.
  Changing seats during an encounter is not offered.
- Other crew can still fire the turret's weapons, without the +1.
- The smart link that frees the gunner to fire another weapon must hold that weapon and one of the turret's
  directly.
- "Before the weapon" applies to enemy fire that breaks through the top armor and to a shot aimed at the turret.
  In a roll or a collision the gunner is treated as the rest of the crew is.
- Hits from the sides, front, rear and underneath treat the gunner as one of the crew inside.
- It cannot be built as a universal turret; the page prices none.
- The seat is kept on the turret's record. Someone who is no longer one of the vehicle's gunners is not in the
  turret, whatever that record says.
- The limit and the +1 apply to every way a vehicle weapon is fired: an aimed shot, an area sweep and the grenade
  launcher. Hand weapons and thrown grenades, and devices that are not weapons (overdrive, a searchlight, setting
  off mines), are not limited. The page speaks only of the turret's weapon.

**Not built.**
- The four-space gunner's turret ($5,500, 500 lb, 2 spaces; concealed $6,500, 750 lb, 6 spaces): no body here takes
  a four-space turret. It waits for the large vehicles (#28).
- Whether it is entered from inside or from outside the vehicle: nothing here tracks where a crew member climbs.

## Streamlining and sloped armor, December 25, 2026 (Issue #27, step 9)

Source: Compendium, second edition (1990), p. 51 (both options) and p. 50 (rounding). Each number was read from
the page images.

- Streamlining costs half the body's price and weighs nothing. It takes a tenth of the interior space, adds a
  tenth to the top speed and makes fuel go a tenth farther. It leaves the chassis and suspension prices alone
  (`module/rules/body-options.mjs`, `module/rules/construction.mjs`).
- Sloped armor covers the whole vehicle. It adds no weight and a tenth to the price of all armor, a reinforced ram
  face included, but not to parts such as wheel shrouds and airfoils. It takes a tenth of the interior space.
- Space lost is rounded up, and the cargo area's is worked out separately. A vehicle with both loses fifteen
  hundredths, rounded up.
- Firing at a vehicle fitted with sloped armor takes a -1 penalty. The penalty does not apply to a facing whose armor is gone, or
  to a shot at a tire. A turret is protected.

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)").*

- Both are chosen on the design and fixed at the first build, as the body is. The page prices them as part of a
  new vehicle and gives no refit price. A vehicle built before this change has neither.
- "Half the body's price" is the body's listed price.
- The faster top speed is kept to the 2.5 mph steps other top speeds use, rounded down. With weapon pods the
  tenth gained is applied first, then the tenth lost.
- Armor bought later for a sloped vehicle costs the extra tenth too, and so does a ram face bought later.
- Any body but a racing body can be streamlined, cycles and trikes included ("any vehicle body").
- A sidecar's armor is priced as before; the page speaks of the vehicle.
- A shot at a searchlight is not at -1 (an exposed part).

**Not built.**
- Electric vehicles do not track range here, so streamlining changes only a combustion engine's mileage.
- Repair prices for sloped armor are unchanged.

## Platinum catalysts and superconductors, December 25, 2026 (Issue #27, step 9)

Source: Compendium, second edition (1990), p. 51. Each number was read from the page image.

- Platinum catalysts add 5% to the plant's power factors for 20% of the plant's price. Superconductors add 10%
  for 50%. Fitted together they add 15% for 70% (`module/rules/plant-boosters.mjs`).
- They add no weight or space, and leave the plant's damage points and power units as they were.

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)").*

- They work on electric plants only: the page lists them for the electric plants, and combustion engines have
  their own list. A design with a combustion engine is neither charged for them nor helped by them, and the
  sheet does not offer them for one.
- Both are chosen on the design and fixed at the first build. The page gives no price or task for fitting them
  later. A vehicle built before this change has neither.
- A replacement plant bought for a vehicle built with them is priced with the same additions, at the new
  plant's price.
- The raised power factors are worked to the hundredth and not rounded further before acceleration and top
  speed are worked out.

Extra power cells and the capacitor on the same page have their own section below.

## Lightweight frame, December 25, 2026 (Issue #27, step 9)

Source: Compendium, second edition (1990), p. 50. Each number was read from the page image.

- The body costs four times as much and weighs half. The maximum load does not change.
- The frame is taken first: the chassis and suspension prices are worked out from the dearer body.
- The vehicle takes double damage in every ram, roll and collision
  (`module/rules/body-options.mjs`, `module/services/gameplay.mjs`).

**Decisions.** *Confirmed by Sacha, December 25, 2026: part 3's listed readings stand (see "Rulings by Sacha, 2026-12-25 (issue #27)").*

- Chosen on the design and fixed at the first build, as the chassis is.
- Doubled: the damage a collision with a vehicle or a fixed object gives this vehicle, a roll's damage to the side
  that lands, and a landing after a vault. The control hazard a collision already works out is not changed.
- Not doubled: tire damage in a roll or a landing, and what the vehicle does to others.
- Streamlining stays at half the body's listed price, not the dearer one, and so does a reversed trike's
  extra half.
- A cycle's suspension kit bought later is priced from the dearer body too.
- Racing bodies cannot take it.
- The sheet's collision preview shows the ordinary damage factors; the doubling appears in the result.

**Not built.** Collisions with people on foot and with debris do not damage the vehicle through these paths and
are unchanged.

## Plastic-core tires, December 25, 2026 (Issue #27, step 9)

Source: Compendium, second edition (1990), p. 54 (the tire), p. 9 (jump landings) and p. 33 (spikes). Each number
was read from the page image.

- A fifth tire type: $1,000, 150 lb, 25 DP (`module/rules/construction.mjs`). It cannot be steelbelted, radial or
  off-road.
- Once a tire has taken 4 points of damage its rubber is gone. While any tire on the vehicle is in that state the
  handling class is 1 lower (`module/rules/tires.mjs`). Two stripped tires cost the same single class.
- Spikes do it half damage, and a jump landing does not damage it, as for solid tires.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases, except where a point says it is open.*

- "Permanently" is read as: the class does not come back in play. It comes back when every stripped tire has been
  replaced with a fresh one. A stripped tire that is later destroyed, or whose wheel is shot off, still counts,
  and the bare corner's own loss is added. The other reading, a loss the vehicle keeps for good even on new
  tires, was not taken.
  **Decided (2026-12-25, PM under Sacha's authorization; flagged in final
  summary to Sacha):** keep as built (Q171), since the loss comes from the
  stripped tire.
- The handling class drops when the fourth point lands. The handling status is not reset and there is no hazard.
- Fireproofing is allowed at double the price, as for any tire. The page forbids only the three other options. It
  may also be a racing slick, which the page does not forbid.
- The solid-tire treatment is given only where a page names this tire: spikes and jump landings. Explosive spikes
  do it their full 1d6+1, because that page (p. 80) names solid tires only. A wheels-down fall and open-country
  wear treat it as an ordinary tire for the same reason.
- A cycle's or trike's tire weighs half, as the other types do here.
- The world's Compendium setting decides whether it is offered. A vehicle already on it keeps it and can always
  change away from it.

**Not built.** The spiked plate dropped on the road (p. 80), which does this tire less damage. Oversized tires wait for #28.

## Heavy-duty brakes, December 25, 2026 (Issue #27, step 9)

Source: Compendium, second edition (1990), p. 89 (the brakes) and p. 5 (the ordinary braking table). Each number
was read from the page image.

- One set for the whole vehicle at $100 a wheel, with no weight or space (`module/rules/heavy-brakes.mjs`,
  `module/rules/construction.mjs`).
- The deceleration that is safe is 5 mph greater, and so is every harder step of the braking table
  (`module/rules/movement.mjs`). The hardest stop in one turn is 50 mph.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases, except where a point says it is open.*

- The page gives the rule (each step 5 mph later) and then a list of steps that does not follow it. The list
  agrees with the rule at 20 mph (D1) and 50 mph (D11, a die plus 3 to each tire). Between them it repeats the
  ordinary table: 25 mph D3, 30 mph D5, 35 mph D7 and 2 to each tire, 40 mph D9 and a die. It has no 45 mph row.
  The rule was taken, because it is stated as the rule and gives every row: 15 mph safe, 20 D1, 25 D2, 30 D3,
  35 D5, 40 D7 and 2 to each tire, 45 D9 and a die, 50 D11 and a die plus 3. Taking the list instead would make
  the brakes help only at 15, 20 and 50 mph.
  **Decided (2026-12-25, PM under Sacha's authorization; flagged in final
  summary to Sacha):** keep the rule as built (Q172).
- The 2036 catalogue's earlier version (p. 27: 20 mph free, 40 mph or more straight to the crash table) is not
  used; the Compendium's replaces it.
- The price counts the wheels the vehicle was built with. A sidecar's wheel is not counted, because this system
  does not record one.
- Bought after the first build, the set takes the ordinary 10% retrofit charge and the ordinary installation roll
  for an accessory; the page gives neither.
- The set has 1 DP as a record only, like the anti-lock controller: nothing targets it, and a vehicle fire does
  not destroy it.
- Anti-lock brakes still work with it: they ease the control roll and spare the tires as before.

**Not built.** Oversized vehicles' brakes wait for #28.

## Overdrive and the heavy-duty transmission, December 25, 2026 (Issue #27, step 9)

Source: Compendium, second edition (1990), p. 90 (overdrive) and p. 89 (the transmission). Each number was read
from the page images.

- Overdrive is one set for the whole vehicle at $100 a wheel, with no weight or space. Fitting it later is a Hard
  job (`module/rules/overdrive.mjs`, `module/rules/construction.mjs`).
- Turning it on or off takes a firing action. While it is on, the top speed is 20 mph higher and the acceleration
  5 mph lower, but never under 2.5 mph (`module/services/overdrive.mjs`).
- Switched off above the vehicle's own top speed, the vehicle loses 15 mph a turn until it is at or under that
  speed.
- The heavy-duty transmission costs what the body does with its chassis's addition, weighs 300 lb and takes 2
  spaces. It fits a car with a heavy or extra-heavy chassis, and not the largest car plant.
- With it the plant counts double for the load it can move. The vehicle gains 2.5 mph a turn below 25 mph and
  5 mph a turn from there. The top speed is still worked out from the plant's own power factors.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- Overdrive is switched after the vehicle's movement for the phase, like other firing actions, by anyone at the
  vehicle's controls who has not fired this turn.
- The slowing after it is switched off is applied at the end of each turn, a full 15 mph, with no control roll.
  The page names no hazard for it. A driver who brakes during the turn rolls for that as usual, and the 15 mph
  still comes off at the end.
- A vehicle that cannot accelerate at all gains only the top speed from overdrive.
- Overdrive that stops working while engaged is treated as switched off.
- Each encounter starts with overdrive off.
- "Twice the load" is read through the rule that a plant cannot move a vehicle weighing more than three times
  its power factors: with the transmission the limit is six times. The chassis's own weight limit is unchanged.
- The fixed acceleration replaces the plant's own, however strong the plant. A supercharger's extra 5 mph is
  not added to it. A turbocharger's or boost bottle's gain in play still is.
- "Cars only" includes racing bodies. Cycles and trikes cannot take it.
- A lightweight frame's dearer body makes the transmission dearer too, as it does the chassis.
- Bought after the first build, both take the ordinary 10% retrofit charge. The transmission's installation roll
  is the ordinary one for an accessory; the page gives none.
- Both have 1 DP as a record only: nothing targets them, and a vehicle fire does not destroy them.

**Not built.**
- Overdrive's saving on a trip's power or fuel (worked as if 20 mph slower): trips are recorded at or under the
  vehicle's own top speed.
- Towing: what the transmission lets a car pull waits for trailers (#28).

## Extra power cells and the surge capacitor, December 25, 2026 (Issue #27, step 9)

Source: Compendium, second edition (1990), p. 51, and p. 52 for the slowing after a surge. Each number was read
from the page images. "Surge capacitor" is our name for the page's one-space acceleration capacitor.

- Extra power cells add 25% to an electric plant's price and weight and 10% to its damage points and spaces,
  each rounded up. The plant holds half as many power units again. Its power factors, load and top speed do not
  change (`module/rules/plant-boosters.mjs`, `module/rules/construction.mjs`).
- A surge capacitor is $500, 75 lb and one space, and adds 1 damage point to the plant. No more than three are
  fitted (`module/rules/capacitor.mjs`).
- Triggering is a firing action. For three turns each capacitor triggered adds 5 mph of acceleration and 20 mph
  of top speed. The plant takes a third of its damage points, rounded down, for each one: no fire, no hazard, and
  component armor does not take it (`module/services/capacitor.mjs`).
- When the surge ends above the top speed, the vehicle loses 10 mph a turn until it is at or under it.
- A used capacitor is recharged for $10 in two minutes. The damage capacitors did to the plant costs half as
  much to repair.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The cells are one option, fitted once: the page prices one set. They are chosen on the design and fixed at the
  first build, as the catalysts are.
- The cells' 25% and the boosters' share are both taken of the plant's own price and added; the total is rounded
  up.
- "50% more power units" is taken of the plant's own units and rounded down to the whole unit (a cycle plant
  with 75 units holds 112).
- A trip's use per mile is worked from the plant's own units, so the cells give half as much range again. The
  page's formula read with the larger figure would give no more range at all.
- The page gives the set of cells the same recharge time and price as the plant it is added to. So a full
  recharge with the cells costs twice the plant's own and takes 20 minutes, not 10. A part recharge is charged at the same rate for each
  unit, a third more than the ordinary one.
- The capacitor works only with an electric plant; a design with a combustion engine and a fitted capacitor is
  refused. One carried as cargo counts for nothing.
- Capacitors on one vehicle are linked: one firing action triggers as many charged ones as the player chooses,
  and their gains and damage add up. A second surge cannot be started while one is running.
- The three turns are the turn of the trigger and the two after it. Triggering follows the vehicle's movement
  for the phase, as the other firing actions here do; the page puts it in the acceleration phase.
- "The damage points the plant originally had" is read as the plant's full figure as fitted, with the cells' and
  the capacitors' own additions.
- A vehicle that cannot accelerate at all gains only the top speed.
- The slowing afterwards is applied at the end of each turn with no control roll. Overdrive still engaged keeps
  its 20 mph.
- The plant's added damage point comes and goes with the capacitor: a working plant gains one when a capacitor is
  fitted and loses one when it is taken out, so the damage it carries is unchanged. A destroyed plant gains
  nothing, and a surge does nothing for a plant that has stopped working.
- The capacitor itself has 1 damage point; the page gives none. A destroyed one cannot be triggered, and still
  counts for the plant's damage points until it is taken out.
- The plant keeps count of the damage its capacitors did. Those points are repaired first, each at half the
  ordinary price for that point, to the cent.
- Several capacitors are recharged one after another: two minutes each.

**Not built.**
- Fitting the cells to a plant after the first build (a Very Hard job on the page): the design cannot be changed
  after it, so a vehicle either starts with them or does not have them.
- A vehicle's power units are not used up turn by turn in an encounter, so the cells matter for trips and beam
  weapons only.

## The infrared sight, radar and infrared goggles, December 25, 2026 (Issue #27, step 10)

Source: Compendium, second edition (1990), p. 89 (the infrared sight), p. 90 (radar and long-range radar), p. 46
(infrared goggles) and p. 83 (the battery a combustion engine needs to run them). Each number was read from the
page images.

- The infrared sight is $4,000, 100 lb and 1 space. With it the vehicle's weapons take no night modifier. It
  draws 20 power units in an hour of use (`module/rules/vehicle-sensors.mjs`).
- A radar set is $2,500 with no weight or space and reaches 3 miles; the long-range set is $10,000, 100 lb and
  1 space and reaches 15. Either takes one off a penalty to hit for bad sight. They draw 10 and 15 power units an
  hour.
- Each works while the power unit works. In a vehicle with a combustion engine it needs a working beam battery
  as well.
- Infrared goggles are $750 and 1 grenade-equivalent. The wearer takes no night modifier.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- "The vehicle's weapons" means every way a vehicle weapon is fired from it: an aimed shot, an automatic weapon, an
  area sweep and the grenade launcher. Hand weapons and thrown grenades used from the vehicle do not use its sight
  or radar.
- The infrared sight removes the firer's night entry only. Heavy rain or fog still counts, and so does a
  searchlight that blinds the crew.
- Radar takes one off the single entry for bad sight, which here is the worse of night and the weather (rain
  included, as the page names it). It does nothing for smoke or paint clouds, paint on a visor or a blinded crew,
  and it never turns the entry into a bonus.
- With both, the sight removes night and radar takes one off what the weather leaves.
- Radar and the sight are taken to be on whenever the vehicle fights. An encounter is too short to cost a power
  unit, so nothing is drawn in play. On a trip between encounters the owner ticks the ones left on, and their use
  for the trip's hours is rounded up to a unit and added to the trip's.
- In a vehicle with a combustion engine the sensors work off the beam battery, but its charge is not drawn down.
- Spotting other vehicles within 3 or 15 miles, and the blips that are not identified, are left to the GM: they
  happen off the map.
- A sensor is not a part that a hit picks, so it stops only with the power unit, as the page says of the sight.
- Infrared goggles go over the eyes like night-enhancement goggles: one pair at a time. Paint over them stops
  them working. Their 200 hours of battery are not counted. A flash grenade treats the wearer as someone without
  night-enhancement goggles.

**Not built.**
- The radar detector and the radar jammer (p. 90): both act on radar-guided weapons and automatic targeting,
  which come next.
- The sight's "not revealing its position": nothing here tracks whether a vehicle's lights are on.

## The computer gunner, December 25, 2026 (Issue #27, step 10)

Source: Compendium, second edition (1990), p. 88. Each number was read from the page image.

- A computer gunner is $6,000 and 10 lb and takes no space. It is lost with the power unit. Joining it to one
  weapon, or to the linked set that holds that weapon, costs $50 (`module/rules/computer-gunner.mjs`).
- It fires as a gunner of skill 0 and uses no targeting computer.
- It never chooses a target. Someone in the vehicle gives it one by word of mouth, which is not a firing action.
  It fires when told, and then as each later turn starts, until it is told to stop.
- Its weapon fires once a turn, whoever fires it: after the computer's shot a crew member cannot fire it that turn,
  and the other way round.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases, except where a point says it is open.*

- "As each turn starts" is phase 1 of the turn. The owner presses "Computer gunner fires" then; it is not fired by
  the system on its own. In the turn of the order it may fire in any phase.
- The order is kept until someone cancels it, the encounter ends, or its target leaves the weapon's arc, the
  gunner's line of sight or the map, as the page says. *Decided by Sacha (Q173, December 25, 2026): follow the page;
  [#597](https://github.com/sachamm/ballistic-asphalt/issues/597).* The game strikes the order out and says so in the
  report; the gunner needs a new order to fire again, even if the target comes back.
  - The order is checked at the end of every phase, after that phase's movement, with the phase's other automatic
    fire, and again when the owner presses "Computer gunner fires". A target that leaves and comes back within one
    phase has not left. When the button finds the order ended, nothing is fired.
  - "The map" is the encounter's scene. The target has left it when its counter is gone, is on another scene, or
    has its middle off the scene's edge.
  - "Its arc of fire" is the arc of any working weapon the gunner fires: in a linked set, the order holds while one
    weapon can still bear on any part of the target's counter, as for a shot.
  - "Line of sight" is checked against walls, as for the wire-guided missile above: the order holds while a line
    from a weapon that bears on the target reaches some part of the target's counter past every wall. Smoke and
    other clouds do not end it; they change the roll as usual. Someone on foot who gets into a vehicle is out of sight.
  - A target that is already out of arc, sight or the map when the order is given is refused: such an order would
    end at once.
  - When the gunner has no working weapon, or its own vehicle has no counter on the scene, nothing is checked: the
    shot itself is refused then. An order whose end cannot be saved stays; the GM is told, and the phase end goes on.
  - Give the order from the vehicle counter that will fire. The order records that counter so the phase check
    and the shot use the same arc and sight. If the counter disappears, give a new order from its replacement.
    For older orders without a recorded counter, the phase check requires exactly one on the encounter scene.
- A target can also be given by firing the gunner's weapon at it. Only the spoken order is built.
- Its shot is worked as an automatic weapon's is: skill 0, no sustained-fire bonus, and a searchlight that
  blinds the crew does not blind it. The page says only "a gunner with skill 0".
- With a linked set, each weapon is planned, rolled and saved in turn. A weapon of the set that cannot fire at
  the target (it is empty, or the target is out of its arc) is left out and the others fire. If none can, the
  shot is refused. One linked set is fired by one computer gunner only: a second cannot be joined to it, and if a
  link made later puts two gunners on one set, neither takes an order or fires until one is freed.
- When its weapon is removed or stowed, the join is dead. The owner can then strike it and its $50 off, after the
  first build as well.
- The $50 goes on the gunner's own price while it is joined to a weapon and comes off when it is freed.
- Anyone in the crew who can act can give the order, passengers included: it is speech, not a control.

**Not built.**
- The roll of two dice for a confused or mistaken order (8 or more, it asks again and that is the turn's firing
  action; 7, it does the wrong thing). The GM rules on unclear orders.
- Ordering a part of the target ("the turret"): the gunner fires at the target's body.
- The gunner and autopilot software package: see "The computer gunner's software" below.
- Automatic targeting (p. 87) and the friend-or-foe identifier (p. 89).

## Guided missiles, the radar jammer and the radar detector, December 25, 2026 (Issue #27, step 10)

Source: Compendium, second edition (1990), pp. 77 and 90. Each number was read from the page image.

- Radar-guided missile: $3,000, 100 lb, 1 space, 1 DP, to hit 7, 3 dice, single shot, burst. Wire-guided missile:
  $2,000, 100 lb, 1 space, 2 DP, to hit 6, 3 dice, single shot, burst (`module/rules/guided-missiles.mjs`).
- Neither has the point-blank bonus or the ordinary range penalty. The roll loses 1 for each full 4 inches the
  target is nearer than 24 inches.
- A missile is not rolled for when fired. It flies 4 inches a phase, with fuel for 5 seconds, and is rolled for when
  it reaches its target. It needs its sight of the target when fired and all the way. A miss, or a lost sight,
  brings it down to burst on the ground.
- Radar-guided: no penalty for bad sight; no gunner skill and no targeting computer.
- Wire-guided: skill, computer and sight count as usual. It is lost if its firer moves or cannot see the missile.
- Radar jammer: 0 lb, 0 spaces, $3,000, lost with the power unit. A 1d6 result of 1 to 4 blocks a
  radar-guided missile aimed at the vehicle. Switching it is a firing action. While it is on, the vehicle's own
  radar and radar-guided weapons do not work.
- Radar detector: $300, no weight or space, stops with the power unit. It tells its vehicle when a missile's radar
  finds it, and how far away.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The missile moves at the end of each phase, starting with the phase it was fired in. A target within 4 inches
  at a phase end is reached then. Fuel is 25 phases of flight.
- "Nearer than 24 inches" is measured when the missile is fired, not when it arrives.
- The missile is not a counter on the scene. Its position is kept in the encounter and shown on its vehicle's
  sheet and in each phase report. The GM may place a marker.
- Its roll on arrival is worked as a shot from where the missile was at the phase's start: the facing struck, the
  target's speed and size, walls and counters in the way are all read from there. Its firer's own speed, maneuvers
  and surface do not count.
- A wire-guided missile carries the skill, computer and gunner's-turret bonus its firer had when it left.
- "If the firer moves": the firing vehicle's counter is anywhere but where it was, or turned. So only a stopped
  vehicle can guide one all the way.
- "The firer loses sight of the missile" is checked against walls only.
- A missile is fired at a vehicle as a whole: not at a tire or turret, a pedestrian or the ground.
- A missile is fired by a crew member, never on automatic or by a computer gunner, and a computer gunner cannot
  be joined to one.
- For a wire-guided missile's sight modifier on arrival, the vehicle's own sensors count; what its firer wears
  (infrared goggles) does not.
- The weapon list on p. 34 gives both missiles a 2-inch burst radius. It prints a loaded cost of $4,000 for the
  radar-guided missile, against $3,000 in both its own cost column and the text on p. 77. $3,000 is used.
- When the jammer's die blocks the missile, it stays on its launcher, and the firing action and the weapon's shot
  for the turn are used. The page says only that the missile cannot target the vehicle.
- The jammer's die is rolled once, when the missile is fired. A jammer switched on while a missile is already in
  flight does nothing to it.
- A missile that comes down bursts as its weapon's burst does: exposed pedestrians in reach are rolled for. It does
  no damage to vehicles near that point.
- The jammer draws 1 power unit a minute. An encounter turn is one second, so nothing is drawn in an encounter, and
  the trip tool does not count it.
- With its own jammer on, a vehicle's radar gives no help to its aim (p. 90: it cannot use radar devices).

**Not built.**
- The jammer's die against being found on radar at a distance, and the detector's warning of ordinary tracking
  radar: spotting at long range is the GM's (see the radar section above).
- Joining the detector to a chaff dispenser or other weapon so that it fires by itself. Chaff (pp. 79 to 80) is
  entered in its own section below.
- Armor-piercing missiles, and missiles on rocket platforms, in rocket weapon pods and in rocket magazines.
- The radar-proof coating (p. 87), automatic targeting (p. 87) and the surface-to-air missile (p. 77).

## Automatic targeting and the friend-or-foe identifier, December 25, 2026 (Issue #27, step 10)

Source: Compendium, second edition (1990), pp. 87 and 89. Each number was read from the page image.

- The logic unit is $4,000, and every connected weapon, or linked set, needs a $1,000 sensor. No
  weight or space (`module/rules/automatic-targeting.mjs`).
- Each connected weapon has a critical range of 0 to 10 inches, set before combat or as a firing action.
- When a solid object bigger than a basketball comes inside that range and into the weapon's arc, the weapon fires
  at it at once, as automatic fire, though the weapon is aimed at the object and not straight out.
- A crew member can still fire a connected weapon. A weapon fires once a turn, whoever or whatever fires it.
- Laser sensors do not work through smoke or paint. Radar sensors do not find a target hidden from radar: a radar
  jammer hides its vehicle on a 1d6 result of 1 to 4 (p. 90).
- The friend-or-foe identifier is $200, no weight or space. Joined to automatic targeting or a computer gunner,
  it checks a target first: one with an identifier and the right password is not fired on.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases, except where a point says it is open.*

- The sensor looks at the end of each phase, after that phase's movement, with the phase's other automatic fire.
  "At once" is that phase end, not the moment in the move.
- "Comes inside" compares what is inside now with what was inside when the sensor last looked. It first looks as
  the encounter starts, before anyone moves. What is already inside then, or when its range is changed, has not
  come in and is not fired on. A counter that leaves and returns has come in again.
- When more than one has come in, the weapon fires at the nearest it is allowed to fire on.
- **Solid objects ([#594](https://github.com/sachamm/ballistic-asphalt/issues/594), December 26, 2026).**
  Under Sacha's standing instruction to settle edge cases, the same sensor watches vehicles, people on foot and
  solid counters. Either the watcher or the object can move. A newly placed counter can also draw fire.
  - Count debris, movable obstacles (including fallen cargo and pods), rubble, fixed obstacles, crash barriers
    and bunkers on the vehicle's level. A Region marked as an immovable road hazard represents a hole. Arena
    walls bound the line of fire. Neither is treated as a separate target.
  - Count each mine or spike field as one solid counter, including plates, dummies and beacons. Skip spent or
    expired fields. Smoke, liquids, ice on the road and chaff are surface or visibility effects. Ignore grenade
    markers regardless of how large the marker looks. Neither sensor detects hidden Regions or Drawings.
    Submerged mines and spikes still work on contact without being revealed by a targeting report.
  - For the size comparison use ten actual inches as the approximate diameter of a basketball. A counter must
    exceed it along at least one dimension. Measure the map bounds of a Region, or the sides of a field, with
    15 feet to the tabletop inch. Only tagged counters with readable shapes are considered.
  - Aim at the center of a rectangular counter. For another outline, use the interior point used for carrying
    obstacles. A direct shot treats the object as stationary with no special size or location modifier. A miss
    does not scatter. A flare round aimed at an object makes a direct attack, so a laser sensor must see
    the object and no light marker is placed. Weapons that lay a field still use their own placement rules. Guided missiles cannot
    be connected. A laser-guided rocket fired automatically has no guiding beam and misses as usual.
  - Hits burst as usual. Direct damage reduces a fixed obstacle's DP after the shot is spent. At zero it loses
    its terrain tag. Damage to beacon mines counts toward their usual dispersal. The other counters have no DP
    to deduct and stay in place. Shooting an ordinary mine field does not set it off.
  - The new object checks run on the opening and phase-end snapshots. In a continuing encounter saved before
    this change, a solid counter missing from the old snapshot will count as new on the first check.
  - The command tests are in `tests/automatic-targeting.test.mjs`. The live check is tracked in #186.
- Range is measured between the centers of the two counters, as for any shot.
- The shot is automatic fire: skill 0, no targeting computer, no sustained-fire bonus.
- Each connected weapon fires by itself. Connected weapons in one link share a $1,000 sensor but are not fired
  together by the unit.
- The $1,000 for each sensor is worked out with the vehicle's price from the weapons connected and the links
  between them as they are, so it follows a link made or broken later. The owner may order a
  connection or removal through paid refits (#592). Changing only the range remains free between encounters.
- A computer gunner cannot use automatic targeting (p. 88). A weapon a computer gunner fires cannot be connected,
  a connected weapon cannot be joined to a computer gunner, and if a link made later puts a connected weapon in a
  gunner's set, the unit leaves that weapon to the gunner.
- A vehicle uses one working unit, laser or radar, and pays for its sensors once. A radar unit does nothing while
  its own vehicle's jammer is on, and looks afresh when the jammer is switched off.
- The identifier needs no separate joining price: the page gives none. A fitted, working one covers the vehicle's
  automatic targeting and computer gunners.
- The password is text on the identifier's record. Foundry sends every record to every player's computer, so it is
  hidden from other players' sheets but is not secret.
- A jammer's die against a radar unit is rolled each time the unit would fire on its vehicle.

**Not built.**
- Sonar sensors, which work only between a unit and a target both in water (boats, #28).
- The radar-proof coating (p. 87) that also hides a vehicle from radar sensors.
- The personal identifier for someone on foot, and the sonar identifier for torpedoes.
- A cloud between the sensor and something already inside does not make it "come in" again when the cloud clears.

## The computer gunner's software, December 25, 2026 (Issue #27, step 10)

Source: Compendium, second edition (1990), p. 88. Each number was read from the page image.

- A software package is $2,500, with no weight or space. It gives +1 to hit (or, for an autopilot, +1 to handling).
- When the power plant is hit, there is 1 chance in 6 that the package is scrambled. Its +1 then becomes -2.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- One package serves one computer gunner. A vehicle's fitted computer gunners take its fitted packages in the
  order they appear on the sheet, so a gunner whose own package is destroyed does not take another's. A spare
  package is rolled for with the rest.
- The 1 chance in 6 is a roll of 1 on one die.
- The roll is made at the end of a turn in which damage reached the power plant, once a turn for each working
  package, however many hits there were. Classic's fire check for a damaged plant is timed the same way.
- A scrambled package stays scrambled. The page gives no repair; the GM restores it between encounters with a
  button on the sheet.
- The +1 or -2 is shown in the roll's "other" modifier.

**Not built.**
- (The surge protector that prevents the roll is on p. 92 and has its own section below. An earlier note here said
  the book did not price one; that was wrong.)
- The autopilot (p. 87) and so the package's handling bonus.
- The personalities a package may be bought with: they have no effect in play.

## Chaff dispensers, December 25, 2026 (Issue #27, step 10)

Source: Compendium, second edition (1990), pp. 79 to 80. Each number was read from the page image.

- Chaff dispenser (p. 79): $300, 25 lb, 1 space, 2 DP, 10 shots at $10 and 2 lb each. Its cloud is 1" by 1/2".
- Heavy-duty chaff dispenser (p. 80): $600, 50 lb, 2 spaces, 2 DP, 10 shots at $40 and 8 lb each. Its cloud is
  twice as long and twice as wide, as the other heavy-duty dispensers' are.
- Radar-directed fire through chaff is at -1 for each 1/2" of chaff on its line.
- The cloud lasts one second. Driving through it is a D1 hazard.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- Radar-directed fire is a radar-guided missile, and a weapon fired by automatic targeting through a radar sensor.
  A shot a person aims is not, even when the vehicle's radar lifts a darkness penalty for it.
- The distance is measured in the cloud itself, in three dimensions as smoke is. Each full 1/2" counts; less than
  1/2" in all counts nothing. The chaff in several clouds on one line is added before it is counted.
- A radar-guided missile counts the chaff on each stretch it flies, and on the last stretch to its target. Chaff
  that has gone before the missile reaches it counts nothing.
- One second is five phases from the phase the cloud was laid.
- The cloud is laid behind the vehicle, where the other dropped clouds go. The page puts it
  next to the vehicle, and directly behind is next to it.
- Chaff does not block sight, and does nothing to a wire-guided missile or to laser sensors.
- A radar jammer and chaff both apply: the jammer's die first, then the chaff on the roll.

**Not built.**
- Joining the radar detector to a chaff dispenser so that it fires by itself (p. 90).
- Chaff as a darkness or sight penalty for a vehicle's own radar.

## Heavy-duty shock absorbers, December 25, 2026 (Issue #27)

Source: Compendium, second edition (1990), p. 86. Each number was read from the page image.

- $400 and 5 lb for each tire, with no space. They work only when every tire has them.
- Every road hazard is one difficulty easier. A hazard brought down to D0 calls for no control roll.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The shock absorbers are one set for the whole vehicle, priced by its tires as heavy-duty brakes are. A set
  cannot be bought for some tires only, since it would do nothing.
- A hazard is every control check made on the hazard crash table: obstacles, debris, dropped fields, curbs and
  edges, weapon damage, collisions, a lost tire, and a hazard the GM enters. The page lists obstacles, debris and
  weapons fire "and so forth". Maneuvers and braking are not hazards.
- The one difficulty comes off before oil, ice or weather add to the hazard. A hazard brought to D0 lowers no
  handling and has no roll, whatever the road adds.
- A check where control is already lost, or where a lost tire forces a crash result, is not skipped.
- A sidecar's wheel is not counted: the price follows the vehicle's own wheels, as the brake set's does.
- The set is one part with 1 DP, as the brake set is. Destroyed, it does nothing.

## Surge protector, December 25, 2026 (Issue #27)

Source: Compendium, second edition (1990), p. 92, and p. 88 for software. Each number was read from the page image.

- $250, with no weight or space.
- When the power plant is destroyed, the fire extinguisher, computers and other fragile hardware are cut off and
  saved. They do not work without power, and need no replacing.
- With a protector, a hit on the power plant makes no roll to scramble computer gunner software (p. 88).

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The hardware saved is exactly what is otherwise lost with the power plant: the extinguisher, a beam battery,
  and every part marked as needing the plant.
- A saved part shows 0 DP while it has no power, so nothing treats it as working. The DP it had are kept on its
  record. It gets them back when a fitted power plant works again; that is looked at when an encounter starts and
  at the end of each turn. The sheet lists saved parts.
- A saved part cannot be repaired or replaced through the repair list; there is nothing wrong with it.
- The protector is a part with 1 DP. Destroyed or packed as cargo, it saves nothing. It is not itself lost with the
  power plant.
- While it has no power, a saved part takes no damage: a hit passes it by as it would a destroyed part.
- A part lost because its armor facing is gone (a ram face, a brush blade, bumper spikes) is destroyed even when
  the power plant goes in the same moment. A part the protector saved earlier is lost for good when its armor
  facing goes later.
- For software, the protector counts if it is working when the power plant is hit. When one hit damages both, the
  protector counts unless the hit destroyed it before reaching the power plant.
- A saved part packed as cargo is no longer wired in: it loses its mark and stays at 0 DP.

## Oil and paint bag launchers, December 25, 2026 (Issue #27)

Source: Compendium, second edition (1990), p. 77 for the two weapons, p. 80 for flaming oil ammo and p. 81 for ice
ammo. Each number was read from the page images. Our names: "Oil bag launcher" (`oilGun`), "Paint bag launcher"
(`paintGun`), and the oil launcher sold with "igniting oil bags" (`oilGunFlaming`) or "ice bags" (`oilGunIce`).

- Both weapons: $1,000, 250 lb, 3 spaces, 3 DP, to hit 5, no damage, 10 shots at $25 and 5 lb each ($1,250 and
  300 lb loaded). Igniting oil bags are $90 and ice bags $40, 5 lb each.
- Aimed at a ground square: a hit lays a 1 by 1 inch field centred on the point; a miss lays nothing.
- Aimed at a vehicle: 2 less to hit. A hit coats the vehicle with the same effect as paint and leaves a slick of
  the usual size (1 by 1/2 inch) under it.
- A paint bag that strikes a car's front gives the paint-cloud penalty doubled, and it takes ten seconds to clear.
- An igniting oil slick lights one phase after it is laid and is then a burning slick like the igniting oil
  dispenser's. Fired at a car it acts as a plain oil bag.
- An ice bag lays a 1 by 1 inch ice patch; on a vehicle it leaves a 1/2 by 1 inch patch under it and does nothing else.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The coat is the lasting paint penalty the game already has: 2 off the fire of those inside through the third
  turn after the hit. A paint bag on the front makes it 4 off through the tenth turn after. A paint bag on any
  other facing coats as oil does.
- The paint launcher leaves a paint field where the oil launcher leaves oil: 1 by 1 inch on the ground, the usual
  counter under a vehicle. The page calls it "essentially identical".
- The field under a vehicle is centred on its counter and lies along it.
- Only a vehicle's body or a ground square can be aimed at. A person on foot, a tire, a turret or a pod cannot.
- A miss goes no further: the bag has burst.
- The page's weapon list puts both under large-bore projectile weapons, and they are declared so.
- When a vehicle that is coated for longer drives through paint, it keeps the longer coat. Before this change the
  paint cloud's three turns replaced whatever was there.
- Not entered: glow paint for the paint launcher (p. 80 allows it in any paint weapon), mixed loads in one magazine
  (built later: see "Mixed loads and the choice of round"), and the oil launcher on a tripod (it has three spaces).

## Bursting smoke bomb, December 25, 2026 (Issue #27)

Source: Compendium, second edition (1990), p. 79. Each number was read from the page image. "Bursting smoke bomb" is
our name for the page's cloud bomb (key `cloudBomb`).

- To hit 6, 1 DP, $1,000, 100 lb, 1 space, one shot. Point-blank bonuses do not apply.
- It lays a heavy-duty smoke cloud (1 by 2 inches).
- After two phases the cloud goes off: two dice to everything in or touching it, as a flame cloud harms what is in
  it, and one die in a 2-inch burst radius, which does not harm vehicle parts.
- If the roll is missed the cloud is ordinary smoke.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The page lists it with the dropped gases and gives no target, so it is dropped as the heavy-duty smoke dispenser
  drops its cloud, and the roll is two dice with nothing added: 6 or more and the charge mixes. The other reading
  is an aimed shot with the firer's bonuses.
- "After two phases": laid in phase 1, it bursts at the end of phase 3.
- "Like a flame cloud": two dice are rolled once for each armor facing and once for each tire of every vehicle whose
  counter is in or touching the cloud, with wheel shrouds and hubs taking tire damage first, exactly as a flame
  cloud's damage is applied. The vehicle that dropped it was first not spared while still touching the cloud; it now
  is, until it has been clear of the cloud once (see "A vehicle and the field it has just laid").
- People on foot in or touching the cloud take two dice each, whatever stands between them and its centre.
- The 2-inch burst is measured from the cloud's centre. It gives one die to each person on foot within it who is not
  already in the cloud, with cover worked out as for any burst. Vehicles take nothing from it.
- The burst starts no fire: the page gives no fire values for it.
- The smoke stays for its usual minute after the burst.
- A cloud left from an earlier encounter does not burst.
- One shot with no reload price: the page gives none, so it cannot be reloaded from the price list.

## Dart-stream gun, December 25, 2026 (Issue #27)

Source: Compendium, second edition (1990), p. 76. Each number was read from the page image. "Dart-stream gun" is our
name for the page's flechette gun (key `dartGun`).

- To hit 6, 1d6+1 damage, 2 DP, $700, 100 lb, 1 space. 20 shots at $10 and 2.5 lb each: $900 and 150 lb loaded.
- Area effect.
- It harms people on foot and tires as any shot does. It does nothing to vehicle armor or to any other part.
- Fired at a cycle, it does its full damage when the location roll gives the rider or a tire.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- "Even those in body armor" is read as: body armor does not make a person immune, and it absorbs the damage as it
  does any shot's. The other reading is that the darts ignore body armor.
- A shot aimed at a car's body, a turret, a weapon pod, a searchlight or a sidecar does nothing, whatever armor is
  left on that facing. The people inside a car are not hit through a breached facing: the page names people on foot
  and a cycle's rider only. The round is spent and the hit is reported as doing nothing.
- A trike is treated as a car: a body shot does nothing, including one that would have found its exposed wheel. Its
  tires can be aimed at as any tire can. The page names motorcycles only.
- On a cycle, a front or rear shot that the location roll sends to the armor is stopped while that facing has any
  armor, and the armor is not harmed. With no armor left there it goes on to the side table as any shot does. On the
  side table, the power plant and weapons are not harmed. Nothing passes on to a sidecar.
- A wheelguard or armored hub that meets a tire shot stops all of it and takes no damage.
- Damage hazards follow the damage done: a shot that does nothing gives no hazard.
- On a tripod it keeps the same rule.
- No special rounds are sold for it. The page lists none.

## High-output cells for cycles and trikes, December 25, 2026 (Issue #27)

Source: 2036 Catalog Update (1986), p. 22. Each number was read from the page image. Offered in worlds that allow
that publication.

- For the electric power plant of a cycle or a trike only.
- Twice the plant's price, 25 lb and 1 DP more. Spaces and power factors do not change.
- The top speed is 50 mph higher.
- A recharge takes twice as long. Its price does not change.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- "Twice the cost of the plant" is read as the price of the cells: a plant with them costs three times the plant
  alone. The other reading is that the plant's price doubles.
- The price is twice the plant's own list price, before platinum catalysts, superconductors or extra power cells.
- The 50 mph is added to the top speed the plant gives at the vehicle's weight, before streamlining or weapon pods
  change it. The cells' 25 lb count in that weight.
- With extra power cells too, the recharge time is doubled twice.
- They are chosen at the first build and cannot be added or removed afterward, as the other plant options are.
  A replacement plant for a vehicle built with them is priced and weighed with them.
- A first build with a combustion engine is refused. A cycle built with them and later given a combustion engine
  keeps working: the cells then do nothing, as the other plant options do.

## Napalm mines, December 25, 2026 (Issue #27)

Source: Compendium, second edition (1990), p. 81; ice, p. 79. Hidden in a world until its GM allows the
publication. Each is its own catalogue entry: the mine layer, sold holding that load.

| Entry | A mine | Tires | Underbody | Fire |
|---|---|---|---|---|
| Mine dropper, napalm mines | $60, 5 lb | 1d | 1d | Modifier 4 for 3 turns |
| Improved mine dropper, napalm mines | $150, 10 lb | 1d | 2d | Modifier 4 for 3 turns |

**The rule.** The load is `napalm` on the weapon and on the field it lays, as for the other mine loads.
`zoneEffect` in `module/rules/hazards.mjs` gives the damage and marks the underbody hit `napalm`. `fireTakes` in
`module/rules/combat.mjs` decides whether a hit's fire modifier takes hold, for every hit. The helpers for the
fire that sets the mines off and for melted ice are in `module/rules/napalm-mines.mjs`.

- The mines go off as plain mines do: the same trigger die, the same blast on tires within an inch, the same burst.
- The vehicle whose underbody is hit takes the fire modifier, unless it has fireproof armor and fireproof tires.
- A layer holding napalm mines is volatile while it has mines left, as a flame weapon is. A burning gasoline
  vehicle carrying one explodes on a 1 or 2.
- Napalm mines that lie under burning oil or a burning flame cloud when a phase ends go off where they lie. The
  tires within the blast, the underbody of a vehicle over the counter and the burst are rolled as for mines set off
  by remote control. No firing action is used.
- A napalm mine going off melts the ice patches within an inch of its counter's centre, on a level it reaches.

**Decisions.**
- With fireproof armor and fireproof tires the vehicle takes no fire modifier, even when the hit gets through the
  armor. With fireproof armor alone it takes the modifier even when the armor holds. This is the page's sentence
  read literally. Other fire hits keep their rule: fireproof armor stops the fire until the hit gets through.
- "Fireproof tires" is the vehicle's tire option. Tires changed one by one are not tracked apart from it.
- Only the vehicle that takes the underbody hit takes the fire. A vehicle that loses only tires to the blast does not.
- "Underneath" a fire means the two counters overlap. Sharing an edge is not enough. Oil that has not lit yet,
  and a flame cloud that has not lit yet, do not set the mines off. Oil dropped partly in water burns only on its
  dry cells.
- The page says an ice patch hit by exploding napalm mines melts. We take the mine burst's 1 inch radius, measured
  from the counter's centre to the nearest part of the patch.
- Remote-control napalm mines also go off under a fire. Their owner has no say in it.
- The damage of mines set off by fire resolves at that phase end with the other queued hits.
- The burst is kept, as for the other mine loads; the page does not take it away.

**Not built.**
- The mine layer's own explosion when it is destroyed: no weapon here has that rule.
- Only the plain and the reinforced layer are sold with the load. The remote-control layers can hold it when a GM
  sets it, as with the other loads, and are then volatile too.

Tests: `tests/napalm-mines.test.mjs`, `tests/dropped-loads.test.mjs`.

## Dart-burst discharger, December 25, 2026 (Issue #27)

Source: Compendium, second edition (1990), p. 85. Hidden in a world until its GM allows the publication. Name ours.

| Entry | Price | Weight | Space | Effect |
|---|---|---|---|---|
| Dart-burst discharger | $50 | 5 lb | none | 1d to people on foot and exposed cycle riders within 2 inches; nothing to tires or vehicle parts |

**The rule.** It is a discharger like the others: one shot, fixed to one facing, counted against that facing's
limit, knocked off when the facing is hit. Fired, it lays no field. Its charge is recorded with the encounter's
grenades as a needle charge lying at its burst point and due at the end of that phase (`burstCharge` on the weapon;
helpers in `module/rules/dischargers.mjs`). The blast is the one the needle grenade already has (as built in
`module/services/grenades.mjs`): one die, each person on foot within 2 inches, each exposed cycle rider
within 2 inches, nothing else. The same cover applies: a vehicle or wall between the burst and a person shields them.

**Decisions.**
- The page does not say where the burst is centred. A charge on the front, rear or a side bursts 1/8 inch outside
  the middle of that facing, so its own vehicle shields people on its far side. A charge on the top or underbody
  bursts at the vehicle's centre and its own vehicle shields no one.
- The burst resolves at the end of the phase it is fired in, with the other queued damage, at the point where the
  vehicle was when it fired.
- The firing vehicle is not spared: a cycle that fires one has its own exposed rider inside the burst. The page
  spares no one, and its point-defense charge says outright that the firing vehicle is in the burst.
- A burst point outside the scene is left to the GM, as for a grenade.
- It is declared with the dropped solids, since it lays no cloud or slick.
- Its record keeps the kind of the smoke discharger with `burstCharge` set; nothing reads that kind when it fires.

**Not built.**
- The point-defense charge (p. 85) was left for Sacha's reading. It came later as the close-defense discharger;
  see its section below.

Tests: `tests/dart-discharger.test.mjs`.

## Glow paint bags for the paint bag launcher, December 25, 2026 (Issue #27)

Source: Compendium, second edition (1990), p. 80; the launcher, p. 77. Hidden in a world until its GM allows the
publication. Entered as the paint bag launcher sold with glow paint bags (`paintGunGlow`): $100 a bag, four times
the plain bag's $25, and the same 5 lb.

- A bag that hits a vehicle coats it as a paint bag does and also marks it as glowing for the rest of the
  encounter, as glow paint from the dispenser does.
- The field it leaves, on the ground or under a vehicle, is glow paint: a vehicle that drives through it is coated
  and marked.
- A missed bag marks nothing.

Tests: `tests/field-guns.test.mjs`.

## Beacon mines, December 25, 2026 (Issue #27)

Source: Compendium, second edition (1990), p. 80. Hidden in a world until its GM allows the publication. Entered
as the mine dropper sold holding them: $200 and 5 lb a mine. The same layer with remote control is sold
holding them too, at the same price (`remoteMineBeaconMines`): Classic p. 32 prices remote-only mines as plain ones.

**The rule.** The load is `beacon` on the weapon and on the field it lays. The field harms nothing that crosses it
and is never used up by a crossing. Helpers are in `module/rules/beacon-mines.mjs`.

- A radar-guided missile rolls one die for each live beacon field its flight passes within 3 inches of, once for
  each field. On a 1 or 2 it hits those mines: its damage is rolled against them, it is gone, and its burst is
  at the field.
- A laser-guided rocket whose beam is on its target rolls the same die for each live beacon field within 3 inches
  of its straight flight from the firer to the target, nearest the firer first. On a 1 or 2 it hits those mines
  and not its target. A rocket with a burst then bursts at the field: one die on each exposed person on foot
  within its burst radius of the counter, queued for the end of the phase with the volley's other damage.
- Beacon mines from the layer with remote control only are laid switched off and draw nothing. The vehicle that
  laid them switches them on by radio with the command that sets off remote mines. It is a firing action, rolls
  nothing, and leaves the counter where it is. Once on, they stay on.
- The damage each field takes is kept in the encounter. A field that has taken 5 points or more is dispersed: it is
  recorded as gone and its counter is removed once that is saved.

**Decisions.**
- The 3 inches are measured to the nearest part of the counter.
- "Radar-guided" is the radar-guided missile and "laser-guided" is a guided rocket flying on its beam. A
  wire-guided missile is not drawn off. A guided rocket with no beam on its target is not guided and is not rolled
  for.
- The page gives 2 chances in 6: a 1 or 2 on one die.
- One die for each weapon and each field. A missile is not rolled for again against a field it has passed.
- "Any hit (or multiple hits)" is read as hits adding up across the encounter.
- Rockets of one volley fly together: each is rolled against every field that was live when the volley was aimed,
  even one an earlier rocket of the same volley disperses.
- Only the plain mine layer, with or without remote control, is sold with them, as the page's price is for its
  5 lb mine.

**Ruled by Sacha, 2026-12-25.** Asked about switching beacon mines on by radio and about the burst of a rocket
drawn off to the field: yes to both. Both are built as described above. The other decisions listed here were
confirmed the same day.

**Our readings of the ruling.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
The page says only that the mines are switched on when dropped
or by radio.
- Which it is goes by the layer: the plain layer and the dual-trigger layer lay them working; the layer with remote
  control only lays them switched off. There is no choice at the moment of laying.
- Turning them on takes the activating crew member's firing action, matching remote-mine detonation (Classic p. 32).
- Radio switches them on, never off again.
- Only the vehicle that laid them can switch them on, and only in the encounter in which they were laid, as for
  remote mines.
- A working beacon field given to the remote command is refused and left alone.
- The drawn-off rocket's burst reaches people on foot as any burst does. It adds nothing to the mines' damage
  beyond the rocket's own hit.

**Saved worlds.** A beacon field already on a scene carries no switched-off mark and is read as working, as
before, whichever layer laid it; nothing is rewritten. Only beacon mines laid by a remote-only layer from now on
start switched off (`beaconOff` on the field). Before this, no catalogue entry sold a remote layer with beacon
mines.

**Not built.**
- Shooting at a beacon field with other weapons: fields cannot be aimed at.
- Mixed loads and the mine thrower, as for the other mine loads.

Tests: `tests/beacon-mines.test.mjs`.

## Proximity fuses for mines, December 25, 2026 (Issue #27)

Source: Compendium, second edition (1990), p. 81. Hidden in a world until its GM allows the publication. Entered as
the mine dropper and the improved mine dropper sold with fused mines: $100 more a mine ($150 and $200), with
no weight or space added.

**The rule.** The layer carries `proximityFuse`; the field it lays carries the phase its fuse arms (`fuse.armsAt`).
Helpers are in `module/rules/proximity-fuses.mjs`; `zoneEffect` takes `fused`.

- A fused field is inert until it arms, two phases after it is laid unless the layer's time has been changed.
- Between fights a mechanic can change a layer's arming time: an Easy job (`setFuseArming`, in
  `module/services/fuse-arming.mjs`). It costs only the job's time. A success records the new time on the layer
  (`fuseArming`), and every fused mine the layer lays from then on arms that many phases after it is laid. A failure
  spends the time and changes nothing.
- Armed, it answers a vehicle's whole counter, where other mines answer only its tires. A counter that touches the
  field sets it off with no die. A counter that passes within a quarter inch sets it off on 1 to 4 on one die.
- A person on foot who steps onto an armed field sets it off. The mines go off where they lie: the tires within
  the blast, the underbody of a vehicle over the counter, and the burst, which reaches that person.
- What the mines do is unchanged: their load's damage, blast and burst.

**Decisions.**
- "Anything" that touches the counter is read as a vehicle's counter or a person on foot. Debris, obstacles and
  other counters do not set it off.
- The page's quarter inch is measured from the vehicle's counter to the mine counter.
- The arming time is the page's usual two phases until a mechanic changes it.
- The fuse is on the layer for all its mines. (Mixed loads, built later, let a magazine list fused and unfused
  mines; the arming time is still the layer's, for whichever of its mines are fused.)
- The page says the fuse cannot be detected. Foundry sends the field's data to every player, so that is kept at
  the table, not in the data.
- A stationary vehicle beside a field that arms is not rolled for: fields are checked when something moves.
- The vehicle that laid fused mines is not exempt from them once they arm; the arming time is its protection.
- Wide-trigger mines keep their half inch; a fuse does not shorten it.
- Mines set off by remote control or by fire are not held back by an unarmed fuse.
- The mine thrower takes no fused mines: none is sold for it (see its section below).

**Ruled by Sacha, 2026-12-25.** In Sacha's words: "implement changing time between fights". Built as described
above, within what the page allows: between fights only, and as an Easy job for a mechanic. Different times for the
mines of one layer were not asked for and are not built. The other decisions listed here were confirmed the same day.

**Our readings of the ruling.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
The page says only that the time "can be adjusted between combats"
and that this is an Easy job.
- The page gives no shortest or longest time. Ours is a whole number of phases, at least 1, so that mines never arm
  in the phase they are laid; the form stops at 99.
- The job has no price: the page names none. It takes the time any service job takes.
- One job sets one layer, and applies to all its fused mines, those in spare magazines included.
- Fields already on the map keep the time they were laid with.

**Saved worlds.** `fuseArming` is a new field on the layer, empty on every layer saved before this, and an empty
one reads as the usual two phases. Fused fields already laid carry their own arming phase and are not touched. No
migration.

**Not built.**
- Fuses on the remote-control layers and on layers holding another load: only the two plain layers are sold fused.
- Different arming times for the mines of one layer.

Tests: `tests/proximity-fuses.test.mjs`.

## Decoy wheel shrouds and hubs, December 25, 2026 (Issue #27)

Source: Compendium, second edition (1990), p. 86. Hidden in a world until its GM allows the publication. Entered as
the catalogue part "Decoy wheel shroud" and as a "Decoy hub" choice in the vehicle sheet's armored hubs panel:
$2 and 1 lb each, no space.

**The rule.** A decoy is a wheel shroud or hub item that carries `guardFake`, with one marker point in place of
armor. Helpers are in `module/rules/wheelguards.mjs` (`DECOY_GUARD`, `isDecoyGuard`).

- A shot at the tire rolls to meet the decoy exactly as it would the real part: 1 to 4 for a shroud or hub, 1 to 5
  for a cycle's shroud, and for a hub only from its own side.
- The first shot that meets it destroys it. All of the shot's damage goes on to the next cover or the tire.
- It need not be of the vehicle's armor type, and it does not hold up a change of that type.
- A decoy shroud on a front wheel does not lower the handling class.
- A flame cloud around the wheel destroys a decoy and loses nothing to it.

**Decisions.**
- A shot that misses the roll to meet the decoy leaves it standing, as for a real shroud or hub.
- A weapon that harms only people and tires also destroys a decoy it meets, and keeps its damage.
- A vehicle fire that wears real shrouds by a point destroys a decoy shroud.
- A decoy takes the place of a real shroud or hub at its wheel: one of each kind for a wheel position.
- A destroyed decoy cannot be repaired. It is taken off and a new one fitted.
- A decoy's loss is not counted as armor lost when debris is worked out.

**Not built.**
- Telling a decoy from the real part by looking. Like other hidden records it is only kept off the sheet by
  ownership; nothing reveals or hides it by range.
- Decoy weapons and decoy turrets (pp. 83, 86).

Saved worlds are unchanged: the flag is new and off on every existing shroud and hub.

## Tire chains, December 25, 2026 (Issue #27)

Source: Catalog from Hell (1992), p. 89. Hidden in a world until its GM allows the publication. Entered as the
catalogue part "Tire chain set": $25 and 5 lb for each tire, no space.

**The rule.** Helpers are in `module/rules/tire-chains.mjs`; the weather's part of a difficulty is in
`module/rules/conditions.mjs`.

- With a working set fitted, light snow, heavy snow and ice add D3 less to a maneuver or hazard than they
  otherwise would, and never less than nothing: D0, D0 and D1 in place of D2, D3 and D4.
- The top speed is 10 mph lower.
- The handling class is one lower.
- Radial tires and racing slicks give no handling bonus while the set is fitted.

**Decisions.**
- Deluxe (1985, p. 32) has an earlier form: $20 a tire, no weight, ice at D1 and no snow penalty, with no cost in
  speed or handling. The later book's form is the one entered; Deluxe is not a publication a world can allow.
- "Ice and snow" is read as the weather set for the road. A patch laid by an ice dropper keeps its own D4: the
  same book's snow tires name that patch separately, and the chains' entry does not.
- Rain is not eased.
- The set is fitted or taken off between encounters like any other part. While it is fitted its costs apply on
  every road, dry ones too.
- In open country the bonus of radials and slicks is already taken back; chains do not take it a second time.
- A racing slick's extra D4 on a slippery road is worked out from the eased weather.

**Not built.**
- Chains on a sidecar's tire, and a set carried as cargo to be fitted during a session.

Saved worlds are unchanged: a set is a new item kind, and a vehicle without one is worked out as before.

## Snow tires, December 25, 2026 (Issue #27)

Source: Catalog from Hell (1992), p. 85. Hidden in a world until its GM allows the publication. Entered as a tire
option, `snowTire`, beside steelbelted, radial, off-road, fireproof and racing slick.

**The rule.** Helpers are in `module/rules/snow-tires.mjs`; the weather's part of a difficulty is in
`module/rules/conditions.mjs`.

- Each tire costs $100 more, or $50 more when it is also an off-road tire. Weight, DP and handling are unchanged.
- A racing slick cannot be a snow tire.
- Light snow, heavy snow and ice add D2 less to a maneuver or hazard: D0, D1 and D2 in place of D2, D3 and D4.
- Driving onto a patch laid by an ice dropper is a D1 hazard in place of D2.

**Decisions.**
- The added price is a flat sum after every other tire option, so a fireproof tire's doubling does not double it.
- As with other options, choose it per axle on cars. The handling benefit requires a full set.
- A maneuver made while on a dropped ice patch keeps the patch's D4: the page changes only the hazard of
  hitting the patch.
- With tire chains as well, both count: D5 less in all.
- Rain is not eased.

**Not built.**
- A vehicle with snow tires on only some wheels. The system records one tire specification for a vehicle.

Saved worlds are unchanged: the option is new and off on every existing vehicle and stored tire, and tire keys and
specifications recorded without it read as before.

## Catalogue check, December 25, 2026 (Issue #38)

Every catalogue entry was compared with its page image; [catalogue-check.md](catalogue-check.md) lists the pages and
results. No number was wrong. These compatibility rules were, and are corrected.

- **Passengers and cargo areas (Classic p. 51).** A passenger takes one space. Passengers fill whole free spaces of
  the cargo area first and the body after that. Someone hit in a cargo area is still found with the rest of the crew;
  the page gives no other rule.
- **A cycle's passenger (p. 51).** The first takes no space and adds 150 lb. Assigning a second is refused. A saved
  cycle that already has two keeps both, and the second still takes a space.
- **A sidecar's rider (p. 51).** One space, or two when a weapon is mounted on the sidecar: here the rider can fire
  those weapons, and weapon controls take the second space.
- **A reversed trike (pp. 52, 54).** The sheet shows the space it has after the reversal. A facing may hold a third
  of that.
- **The compact television (Catalog from Hell p. 67)** is lost with the power plant.

**Saved worlds.** The first three only allow more than before, so no saved vehicle becomes invalid. A reversed heavy
trike already built with four spaces of weapons on one side keeps them and can still be serviced, but it cannot mount
more there, and a weapon over the limit that is taken off cannot go back on that side. A weapon the GM adds straight to a
built vehicle counts as already mounted. A compact
television already on a vehicle keeps its saved values and is not lost with the engine; one added from now on is.

**Ruled by Sacha, December 25, 2026.** All three confirm what the game already does.
- A reversed heavy trike that was already over the limit keeps its weapons. It cannot add more on that side, or refit
  one it takes off.
- A sidecar's rider takes two spaces when a weapon is mounted on the sidecar.
- The portable shop case, armored searchlight, sound system and tow bar can be salvaged and refitted, not repaired. The
  repair list (Classic p. 41) names no job for them.

## Cargo rack for a pickup, December 25, 2026 (Issue #27)

Source: Catalog from Hell (1992), p. 79. Hidden in a world until its GM allows the publication. Entered as the
component `cargoRack`: $150, 25 lb, no space, 3 DP.

**The rule.** Helpers are in `module/rules/cargo-racks.mjs`; the hit and the loading are in
`module/services/cargo-racks.mjs`.

- The rack fits a pickup only, one to a vehicle, and gives it 8 more cargo spaces.
- Cargo counts against those 8 spaces only when it is hung on the rack (`onRack` on an item packed as cargo). It is
  moved on or off the rack between encounters, from the sheet's Cargo rack panel.
- The rack is a target of its own at -4, for vehicle weapons and hand weapons. Its 3 DP take the damage.
- The hit that destroys it drops everything on it behind the vehicle, in the same write. Dropped cargo stays on
  the record marked `dropped`: it has no weight, takes no space and cannot be damaged, and its owner loads it
  back inside, or onto a working rack, between encounters if it is picked up. The cargo leaves a road obstacle.
- A packed spare weapon takes one more space for each extra magazine packed with it, on the rack as in the bed.
- A move is refused only for a fault it would add to the design. Cargo left on a rack that has been taken off can
  always be brought inside.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases, except where a point says it is open.*

- Damage beyond the rack's 3 DP goes nowhere, as with a searchlight. The page routes it nowhere.
- The rack can be aimed at from any side: the page names no facing.
- Like any other part but a tire, it takes damage only from weapons that affect vehicles. A hit on it is enemy
  fire for the vehicle's control check, as a hit on a searchlight is.
- Cargo on the rack is outside the body, so a hit that breaks through the armor does not reach it. Nothing but
  the loss of the rack harms it.
- The weight on the rack still counts toward the vehicle's load.
- The rack itself cannot be put on a sidecar. Packed as cargo it is only a spare part.
- The whole load makes one half-inch square obstacle behind the targeted pickup (#593). An empty rack
  leaves none. The queued hit saves the placement with its damage plan, so a retry can finish a missed
  placement or recognize the saved Region even if the pickup has moved. If the target counter is gone or
  an old hit has no unique counter, the report asks the GM to check the road.

**Not built.**
- Repairing a damaged rack. No repair chart row covers it, so it is taken off and replaced.
- The car-top carrier (Compendium p. 88) has its own section below.

Saved worlds are unchanged: the two item flags are new and off on every existing item, and cargo not on a rack
is counted and hit as before. Tests: `tests/cargo-racks.test.mjs`.

## Flak jacket, December 25, 2026 (Issue #27)

Source: 2038 Catalog Update (1988), p. 31. This is the first entry from that book, so it adds a publication switch
(`catalog-2038-1988`), off in every world until its GM allows it. Entered as the personal item `flakJacket`:
$150, 3 GE, 3 DP.

**The rule.** Helpers are in `module/rules/personal-vests.mjs`; the injury is in `module/services/medical.mjs`
and the wear action in `module/services/personal-armor.mjs`.

- A weapon hit on the wearer rolls one die for the jacket. On 1 to 4 the jacket's DP take the damage first, up to
  what it has left.
- It is worn over ordinary body armor, or over none. It cannot be worn over improved body armor.
- It can be worn with an armored vest. Each layer rolls its own die.
- It is put on and taken off between encounters, from the character sheet's gear row.
- For a crew member inside a vehicle the die is rolled with the hit and kept in the hit's record, like the
  vest's. A queued hit's injury, with the jacket's loss, is one update of the person.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- Order of the layers: a back unit (medical kit, field radio, pack battery) first, then the jacket, then the
  armored vest, then body armor. The page says only that the jacket is worn outside the body armor and may be
  worn with a vest.
- "Improved" also covers the blended improved armor. Impact armor is not barred, since the page names only the
  improved kind. Classic's armored vest stays barred over impact armor as before.
- The jacket weighs 3 GE worn or carried: the page gives one figure.
- Like the armored vest, it stops weapon hits only. Collisions, falls and fire pass it by.
- A jacket with no DP left protects nothing and rolls no die.
- It cannot be put on or taken off during an encounter. The page gives no time for it.
- One jacket is worn at a time.

**Not built.**
- Repairing or patching a damaged jacket.

Saved worlds are unchanged. A hit record written before this change names no jacket and reads as before: the
jacket's DP and die are recorded only for a person wearing one. Tests: `tests/flak-jacket.test.mjs`.

## Car-top carrier (#27)

Source: Compendium, second edition (1990), p. 88. Hidden in a world until its GM allows the publication. It is
not a catalogue row: the owner fits it from the vehicle sheet's Car-top carrier panel, choosing the size and the
armor on each side, as weapon pods are fitted.

| Size | Price | Weight | Armor, each point |
| --- | --- | --- | --- |
| 2 spaces | $100 | 50 lb | $5, 2 lb |
| 4 spaces | $200 | 100 lb | $7, 3 lb |
| 6 spaces | $400 | 150 lb | $11, 6 lb |

**The rule.** Helpers are in `module/rules/car-top-carrier.mjs`; fitting and the hit are in
`module/services/car-top-carrier.mjs`; loading shares the cargo rack's action in `module/services/cargo-racks.mjs`.

- Cars only, one to a vehicle. The carrier holds no more than a third of the body's spaces.
- It takes a tenth off the top speed. It cannot go on a streamlined body or on a vehicle with a turret.
- It is armored on the front, rear, left, right and top, each side bought by the point.
- It holds cargo only. Cargo counts against the carrier's spaces only when it is packed there (`inCarrier` on an
  item packed as cargo), moved between encounters from the sheet.
- It is a target of its own, for vehicle weapons and hand weapons. A hit takes the armor on the side struck, then
  the cargo packed in it, in the order it is listed.
- Refitting keeps the wear on each side: points added are whole, and a side never holds more than it was built with.
  Removing the carrier brings its cargo inside, and is refused when the body has no room for it.
  Owners order paid refits between encounters and can repair the armor on each face in Campaign service (#592).

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The page gives no to-hit modifier for the carrier, so there is none. The usual -2 for a side seen at an angle
  applies, as for the body.
- The side struck is the side of the vehicle in view. The top cannot be aimed at; the GM's adjudicated damage,
  with the top facing selected, reaches it.
- The carrier has no damage points of its own: only its armor and its cargo are hit. Damage left after the cargo
  goes nowhere, and never into the car's roof.
- "A third of the vehicle's spaces" is read from the body's own spaces, before any option that adds or removes
  them. A subcompact and a compact take the 2-space size; a mid-sized car, sedan, station wagon, pickup and camper
  the 4-space; a luxury car and a van the 6-space.
- "Cars" is read as the nine car bodies. Cycles, trikes and racing bodies are left out.
- A weapon pod on top also bars the carrier: both need the roof. The page names only turrets.
- A vehicle with pods and a carrier loses speed for each.
- The weight in the carrier still counts toward the vehicle's load. Cargo in it is outside the body, so a hit that
  breaks through the car's armor, or a blast inside, does not reach it.
- Like any other part but a tire, it takes damage only from weapons that affect vehicles.

**Not built.**
- The dummy carrier that hides a turret, and its explosive bolts. It waits for the decoy turrets and weapons
  (pp. 83, 86), which need one rule for what an observer is told.
- A carrier knocked loose in a roll or crash. The page says nothing of it.

Saved worlds are unchanged: the item flag and the armor record are new and empty on every existing item. Tests:
`tests/car-top-carrier.test.mjs`.

## Component armor for a linked set (#27)

Source: Compendium, second edition (1990), p. 85. The page allows a linked set of identical weapons to be armored
in place of the one weapon a facing may protect, priced by the set's total space.

**The rule.** `componentArmorSet` in `module/rules/component-armor.mjs` finds the set; the fitting is in
`configureComponentArmor` (`module/services/equipment.mjs`).

- A set is two or more identical weapons installed on one mount that one saved link joins directly. Identical
  means the same weapon in every number, with the same count of extra magazines.
- Every weapon of the set carries the same points. The set is priced once, by its total space: three rockets of a
  third of a space each are one space of armor.
- The set's armor takes one space, in the turret for a turret set.
- The Component armor panel shows a second button on a weapon that has such partners, which armors the whole set
  in one write. A later change to one armored weapon of a set is made to the others too.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The armor is read as the same points around each weapon of the set, not one pool the set shares: the page says
  the armor adds to the DP of the part. Each weapon's
  armor wears down with that weapon. The other reading, one pool that any weapon of the set draws on, would
  need the hit records to change.
- One space for the whole set, since it is one armor in place of one weapon's.
- The link must join the weapons directly; a link of links does not make a set, and neither do two links that
  share a weapon. One weapon of a linked pair can still be armored alone.
- The 10-point limit holds for each weapon, as 20 lb a space does for the set.

Saved worlds are unchanged: no field is new, and a design with one armored weapon on a mount is priced as before.
Tests: `tests/component-armor.test.mjs`.

## Dueltrack hand-to-hand weapons (#27)

Source: Dueltrack (1986), p. 16, the weapon table of its low-tech campaign. Hidden in a world until its GM allows
the publication. Each number was read from the page image.

| Weapon | Price | Bulk | To hit | Damage |
| --- | --- | --- | --- | --- |
| Bat (`bat`) | $20 | 2 | 9 | one die less 2 |
| Heavy chain (`heavyChain`) | $50 | 1 | 9 | one die less 2 |
| Cycle chain (`cycleChain`) | $30 | 1 | 9 | one die less 4 |

They are used with the adjacent hand-to-hand action, as the knife and the Catalog from Hell weapons are
(`module/rules/personal-blades.mjs`): at least 1 point to a person, the bare result to a tire, nothing to armor.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The table prints the bat and the heavy chain as "1-2". It is read as one die less 2, because the same table
  prints the knife that way and Classic gives the knife one die less 2. The other reading is 1 or 2 points.
- The cycle chain is printed as "1" with a note of one die less 4; the note is taken.
- None of the three damages vehicle armor: the page says nothing of it, and Classic lets hand-to-hand weapons harm
  people and tires.
- The table is part of the low-tech campaign. The weapons are sold in any world that allows Dueltrack; the
  campaign's own limits on what can be bought are not built.

**Not built, from the same table.**
- Bow and crossbow: they need a count of turns to reload after each shot, and arrows carried by the ten.
- Thrown bricks: the page gives no range for the throw.
- The pike (reach of two squares, set against a charge, used from a moving cycle) and the tripod crossbow (ranges
  read one step closer, reloaded by one person or two).
- The heavy chain strung across a road as a barrier: a GM matter.
- Fists: one die less 5 on the table, against the unarmed rules already built from Classic. Kept as built.

Saved worlds are unchanged. Tests: `tests/dueltrack-hand-weapons.test.mjs`.

## Satellite station (#27)

Source: Compendium, second edition (1990), p. 90. Hidden in a world until its GM allows the publication. Entered
as the component `earthStation`: $700, 150 lb, 2 spaces, 1 DP. Each number was read from the page image.

**The rule.** Helpers are in `module/rules/earth-station.mjs`; the set-up and the hit are in
`module/services/earth-station.mjs`.

- Stowed, the station is inside the vehicle behind the top armor, hit like any other part.
- A crew member sets it up during an encounter from the sheet's Satellite station panel. It is ready two turns
  (ten phases) after the phase the set-up was started.
- Set up, it is a target of its own at -2, for vehicle weapons and hand weapons. Its 1 DP takes the damage.
- It cannot be installed with a turret, a rocket platform or a car-top carrier.
- The communications it gives have no game effect of their own.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- Stowing it is done at once. The page times only the set-up.
- Setting up or stowing is not a firing action: the page does not say it is. Any crew member who may work the
  vehicle's controls can do it, a passenger barred from them cannot.
- While it is still being set up it cannot be aimed at: the page says "while deployed".
- A weapon pod on top also bars it, as one of the page's "other such" things on a roof.
- Damage beyond its 1 DP goes nowhere, and it can be aimed at from any side, as a cargo rack is.
- Like any other part but a tire, it takes damage only from weapons that affect vehicles.
- Between encounters it is stowed. A set-up left from one encounter counts for nothing in the next.
- Set up, it is still among the parts a hit that breaks through the armor can reach. The page says only that the
  top armor no longer covers it.

**Not built.**
- A vehicle that rolls or is struck from above with the station set up: no automatic hit on the station.
- Sunroofs and convertible tops (pp. 89, 92), which would also be on the roof, are not in the system.

Saved worlds are unchanged: the set-up record is a new field, empty on every existing item. Tests:
`tests/earth-station.test.mjs`.

## Solar panel (#27)

Source: Compendium, second edition (1990), p. 91. Hidden in a world until its GM allows the publication. Entered
as the component `solarPanel`: $1,000, 100 lb, 2 spaces, 1 DP. Each number was read from the page image.

**The rule.** Helpers are in `module/rules/solar-panel.mjs`; the controls and the charge step are in
`module/services/solar-panel.mjs`. A hit on a panel is applied by the satellite station's code
(`module/services/earth-station.mjs`).

- It goes on any vehicle that can carry a turret. A design on a body that cannot is refused.
- Stowed, a panel is inside the vehicle behind the top armor, hit like any other part.
- A crew member puts the panels out, or takes them in, during an encounter from the sheet's Solar panels panel.
  Either takes one turn (five phases).
- Out, a panel is a target of its own at -2, for vehicle weapons and hand weapons. Its 1 DP takes the damage.
- By day it charges the vehicle: 20 power units a panel an hour under a clear sky, half that under a partly cloudy
  one. This is recorded between encounters under Campaign service: the hours of daylight and the sky are entered,
  and the charge is added at no cost.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- A vehicle may carry several panels; the page counts the charge "per panel". Unlike the satellite station, a panel
  may share the roof with a turret: the page asks only that the vehicle could carry one.
- One action moves every working panel together. It is not a firing action: the page does not say it is. Any crew
  member who may work the vehicle's controls can do it.
- A panel coming out is still behind the armor until the turn is up; a panel going in is still outside it until
  the turn is up. Panels that are moving cannot be given a new order until they are out or in.
- A shot at "the solar panel" strikes the first working panel that is out. The firer does not choose among them.
- Damage beyond its 1 DP goes nowhere, and it can be aimed at from any side, as the satellite station is. Like any
  other part but a tire, it takes damage only from weapons that affect vehicles.
- A panel destroyed while out is stowed again once repaired.
- Between encounters the panels are stowed. A record left from one encounter counts for nothing in the next.
- No charge is added during an encounter. One panel gives one unit in three minutes, which is 180 turns; the
  between-encounters step covers the time instead.
- The charge is worked in whole units, rounded down, and stops at a full charge. One entry records up to 24 hours.
  An entry that would give less than one unit is refused.
- The player states the hours of daylight and the sky. Night and a sky heavier than partly cloudy give nothing: the
  page gives a rate only for clear and partly cloudy daytime skies.
- The time spent is written in the service record's line but not added to the mechanic's minutes, as for a trip.
- On a combustion-engined vehicle the panels charge its laser batteries, which are what hold its power units. On
  an electric vehicle the plant has to be working, as for a paid recharge.
- Extra power cells are filled like the rest of the charge.

**Not built.**
- An encounter that starts with the panels already out: the crew puts them out in the first turn.
- A vehicle that rolls or is struck from above with the panels out: no automatic hit on a panel.
- The sheet does not stop a trip and solar hours being recorded for the same stretch of time; the GM keeps the clock.

Saved worlds are unchanged: `panelDeploy` is a new field, empty on every existing item. Tests:
`tests/solar-panel.test.mjs`.

## Magnetic needle gun (#27)

Source: Compendium, second edition (1990), p. 76. Hidden in a world until its GM allows the publication. Entered
as the weapon `needleGun`: to hit 6, 3 dice, 3 DP, $10,000, 300 lb, 2 spaces, 10 rounds at $50 and 10 lb each,
area effect. Each number was read from the page image. It is declared as a small-bore projectile weapon. The
book's own name for it is a search term only.

**The rule.** Every shot spends a round and also draws half a power unit from the vehicle's power plant or laser
battery. Helpers are in `module/rules/shot-draw.mjs`; the weapon field is `shotDraw`.

- It fires only while the vehicle's power supply works, by the same test as a laser: a working power plant, and
  on a gasoline-engined vehicle a working laser battery as well.
- It fires only while the vehicle has at least half a unit left. Refused, it spends neither round nor power.
- The draw is taken for an aimed shot, an automatic shot, a linked volley and an area sweep alike. A linked
  volley needs enough power for all its lasers and needle guns together.
- Stored power stays in whole units. When a half unit is needed and none is in hand, a whole unit leaves the
  store and the other half is kept on the vehicle for the next draw. One unit is therefore two shots, and a half
  unit in hand is one more shot even with an empty store.
- A recharge between encounters fills the store and leaves no half unit in hand.

**Decided** under Sacha's standing instruction of December 25, 2026 (build the recommendation for edge cases):

- The half unit is kept beside the store, not by storing power in halves. Every other power rule (trips,
  recharge prices, laser shots) keeps working in whole units, and the store never shows more than the vehicle has.
- A laser cannot use the half unit in hand: it needs its whole units from the store. A volley of lasers and needle
  guns together uses the half in hand for the needle guns first.
- A player cannot edit the half unit in hand on a built vehicle, as with stored power.
- The weapon takes only its own round: the book lists no other ammunition for it.
- The power draw applies whatever fires the weapon, including a computer gunner or an automatic setting.

Saved worlds are unchanged: `shotDraw` on weapons and `powerCredit` on vehicles are new fields that start at
nothing. Tests: `tests/needle-gun.test.mjs` and the needle gun cases in `tests/link-readiness.test.mjs`.

## Bulk ammunition box (#27)

Source: Compendium, second edition (1990), p. 88. Hidden in a world until its GM allows the publication. Entered
as the component `ammoBox`: $50, 10 lb, 1 space, 5 DP, fireproof. Each number was read from the page image. The
price and weight are the empty box's; what it holds is paid for and weighed on top.

**The rule.** Helpers are in `module/rules/ammo-box.mjs`; the two jobs are in `module/services/ammo-box.mjs`.

- A box carries up to two full loads of rounds for one weapon. Kinds of round that could share that weapon's
  magazine can share the box; kinds that could not share a magazine cannot share a box.
- Between encounters, rounds are bought into a box from the sheet's Campaign service section, paid from the
  vehicle's service funds at the catalogue price. The box's price and weight go up by the rounds' own, so they
  count against the vehicle's load at once. A purchase that would overload the vehicle is refused.
- Between encounters, a mechanic reloads a weapon from a box as a Trivial job with no charge. It fills the
  weapon's selected magazine with the round named, as far as the box and the magazine allow, or by a stated number.
  A failed job moves nothing. The time is recorded like any other job.
- The box is one of the fireproof boxes: a vehicle fire does not burn it or what it holds. It is damaged like any
  other carried part when a hit gets inside.
- Rounds in a whole box never count as a volatile load in a fire. Once the box is destroyed its rounds lie loose:
  they can no longer be loaded, and volatile ones count toward a burning vehicle's explosion check like a loaded
  volatile weapon.

- A box can also be set to hold extra hand-weapon magazines instead of vehicle weapon rounds, up to 12
  grenade-equivalents (`AMMO_BOX_MAGAZINE_GE`). Standard and extended clips for any clip-fed hand weapon
  (including ammunition variants allowed in the world) may share a hand-weapon magazine box.
- Between encounters, hand-weapon magazines are bought into a box from Campaign service (`fillAmmoBoxMagazines`),
  paid from vehicle service funds at the clip's catalogue price (`personalClip`). Each magazine adds its price
  and its Compendium p. 49 clip weight (20% of the weapon's weight for a standard clip, 30% for an extended clip)
  to the box, so overloaded vehicles are refused.
- Anyone aboard the vehicle takes a hand-weapon magazine out of an intact interior box from their own sheet
  (`takeMagazineFromBox`), subject to their personal carrying limit: immediately between encounters, or as a
  one-turn (five-phase) firing action during an encounter, matching a cargo box of grenades. Taking a magazine
  out reduces the box's price and weight and refreshes vehicle performance.

**Decided** under Sacha's standing instruction of December 25, 2026 (build the recommendation for edge cases):

- The book fixes the weapon when the box is bought. Here it is fixed the first time rounds or hand-weapon
  magazines are bought into the box, which is the same moment in play and needs no separate catalogue entry for
  each weapon. A box set to a vehicle weapon refuses hand-weapon magazines, a box set to hand-weapon magazines
  refuses vehicle weapon rounds, and an emptied box keeps its setting.
- "Two full loads" is counted from the weapon's own magazine as the catalogue sells it; extra magazines do not
  enlarge a box.
- Hand-weapon magazines in a box are weighed using Compendium p. 49's weapon weights (20% standard, 30% extended)
  so cargo mass counts against the vehicle's maximum load; hand grenade launchers (whose grenades belong in the
  12-grenade box) and single bazooka shells are refused.
- A hand-weapon magazine box on a pickup cargo rack or in a car-top carrier cannot be reached by someone aboard
  (`takeMagazineFromBox` requires an interior box).
- The box's five points of armor are its 5 DP. Like the armored refrigerators and safes, it has no repair job.
- A weapon sold with another round (an incendiary machine gun, say) is the same weapon to a box as the plain one.
- Packing a box needs no mechanic and takes no recorded time; only loading a vehicle weapon from it is a job.
- The box serves vehicle weapons that are reloaded round by round. Lasers, single-shot rockets and dischargers,
  rocket magazines and the grenade launcher are refused, since they are reloaded in other ways here.
- A box taken off the vehicle into the parts inventory keeps what it holds.
- One record is one box. A grouped record (a quantity above one) is refused until it is split, since it could not
  say which box holds what.
- A box that fell from a cargo rack is no longer aboard: it cannot be filled or drawn from, and its rounds do not
  count in the vehicle's fire.

**Not built.** Reloading a vehicle weapon from a box during an encounter is not offered: the book makes it a
mechanic's job, and those run between fights here.

Saved worlds are unchanged: `ammoStore` is a new field on parts (`mode: "hand"` and `magazines` are added when
hand-weapon magazines are stored). Tests: `tests/ammo-box.test.mjs`.

## Tinted goggles (#27)

Source: Compendium, second edition (1990), p. 47. Hidden in a world until its GM allows the publication. Entered
as the personal item `tintedGoggles`: $20, no grenade-equivalents. Each number was read from the page image. The
page says they protect the wearer against searchlights as tinted windows do (p. 92; see "Light-reactive tinted
windows"), and that they cannot be worn with light-intensifier goggles.

**The rule.** `wearsTintedGoggles` in `module/rules/personal-vision.mjs`, `gogglesPolarized` in
`module/rules/searchlights.mjs`, and `tintedGogglesDark` in `module/services/searchlights.mjs`.

- The goggles use the runs of light that tinted windows use. For a wearer in a vehicle the light that counts is
  the light on that vehicle; for a wearer on foot it is a light on the wearer.
- In the turn the light first falls it has its full effect. From the next turn the wearer ignores the blinding:
  the wearer's own fire, thrown grenades and searchlight work take no -10, and a wearer who is driving is not a
  blinded driver. Everyone else in the vehicle is blinded as before.
- The goggles stay dark until five turns after the last light. While they are dark, the wearer's own night
  penalty is 1 worse, where there is one.
- The searchlight's report names the wearers whose goggles darken or are dark.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- They go over the eyes, so they cannot be worn with infrared goggles either, nor with the mask that has
  light-intensifier goggles built in. A plain gas mask can be worn with them.
- They give no night sight of their own.
- Goggles put on while a run of light is already counting are dark at once if the light began in an earlier turn.
  The system does not record when a pair was put on.
- Dark windows and dark goggles together cost 1 at night, not 2.
- A searchlight cannot blind a person on foot in this system, so on foot the goggles only darken: a tracking
  light on the wearer makes the wearer's night penalty 1 worse from the next turn. The page says "exactly like" the
  windows, and the windows darken under any light.
- Automatic fire is not the wearer's, so the goggles change nothing for it.
- Paint on the goggles is handled as paint on any face equipment; it does not stop them darkening.

Saved worlds are unchanged: `tinted` is a new value of an existing field. Tests: `tests/tinted-goggles.test.mjs`.

## Hand flare launcher (#27)

Source: 2038 Catalog Update (1988), p. 33. Hidden in a world until its GM allows the publication. Entered as the
hand weapon `flareLauncher`: $300 empty, 1 GE, five flares at $10 each ($350 loaded). Each number was read from
the page image.

**The rule.**
- Fired at a target it is an ordinary hand weapon: to hit 10, one die less 2, full damage to vehicles, fire
  modifier 2, burn duration 0. A hand weapon's hit now carries its fire modifier to the vehicle's fire check
  (`module/services/personal-combat.mjs`).
- Fired for light it rolls nothing. It lights 20 inches around a point within 15 inches of the firer for five
  turns, exactly as the rocket launcher's flare round does (`module/rules/flares.mjs`): at night a target in the
  circle is fired at with a night entry no worse than -1. The action is `personalFlare`
  (`module/services/personal-flare.mjs`), with its point and button on the launcher's row of the character sheet.
- Either use spends one flare and the person's firing action for the turn. Firing on foot stops movement, as any
  hand weapon does.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- A person in a vehicle measures the 15 inches from the vehicle's counter.
- The light lasts the five turns the Compendium gives the launcher's flare round (p. 81); the catalogue page gives
  no time and sends the reader to that rule.
- Spare flares are bought as a standard clip of five by Classic's clip rule. The page prices only the flares.

**Not built.**
- A check on what the firer can see: a flare can be centered behind a wall. The rocket launcher's is the same.

Saved worlds are unchanged. Tests: `tests/hand-flare-launcher.test.mjs`.

## Mine thrower (Compendium, second edition, 1990, p. 77; issue #27)

Entered as two weapons, `mineThrower` and `mineThrowerImproved`: to hit 5, 3 DP, $2,250, 275 lb, 3 spaces, 5 shots.
Each number was read from the page image. The page gives the damage and the mines' cost and weight "as per mine
type", so those come from Classic's two mines: $50 and 5 lb for an ordinary mine, $100 and 10 lb for a reinforced one.

**The rule.** Helpers are in `module/rules/mine-thrower.mjs`; the shot goes through the ordinary attack.

- The weapon is aimed at a ground square up to 2 inches away. A farther square is refused before anything is rolled
  or spent.
- Point-blank range gives no bonus.
- A hit lays a half-inch mine counter centred on the square. It then acts as any dropped mine counter does.
- A miss lays nothing: the mines land too far apart to matter. The shot is still spent.

**Decisions.** Sacha confirmed the first on December 25, 2026: mines thrown onto a square do not scatter on a hit.
The others are decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.
- A hit puts the counter on the chosen square with no scatter roll. The page points to the grenade scatter rule
  "to determine where the mines land" and also says a miss does nothing, so scatter has nothing left to place. If
  Sacha reads it the other way, a miss would lay the counter on a scattered square.
- The counter is centred on the square. The page lets the firer put any part of it there; the difference is at most
  a quarter inch.
- The firer's own vehicle is not exempt from the counter it throws, unlike a mine layer's own drop: the counter lands
  ahead of it, not behind.
- Other ground-shot modifiers apply as they do to the spike launcher's ground shot.
- Only ordinary mines are sold for it. The page bars proximity fuses and two mine types. One of the two is not in
  the system. The other is the improved mine layer's mine, which the first entry of this weapon offered by
  mistake; see "Corrected" below. The weapon list on p. 34 allows it "regular or napalm loads", so it is also sold
  with napalm mines (p. 81), at the napalm mine's own price and weight: `mineThrowerNapalmMines`. Like the napalm
  mine layers, it is volatile.
  Beacon, dummy and the other mine loads are not sold for it: neither page offers them.
- It is declared with the large-bore projectile weapons, as the bag launchers on the same page are.

**Not built.**
- Mines thrown at a vehicle (to hit 9, detonating on a 1d6 result of 1 or 2). The page does not say which part
  of the vehicle they damage. The attack refuses a vehicle target and says so.
- A magazine that mixes ordinary and napalm mines.

Saved worlds are unchanged: `thrownField` is a new field, empty on every existing item. Tests:
`tests/mine-thrower.test.mjs`.

**Corrected, December 25, 2026.** The page says plainly that the thrower cannot use the mines made for the improved
mine layer. The system had sold it loaded with them, plain and napalm (`mineThrowerImproved`,
`mineThrowerImprovedNapalmMines`). Both entries are now withdrawn: they are in no buy list, and a purchase or
install of either is refused with the reason. `withdrawalOf` in `module/rules/publications.mjs` reads the mark.
Decided under Sacha's standing instruction of December 25, 2026:
- A thrower already on a vehicle with improved mines keeps them and works as before. Nothing saved is changed, and
  the two entries stay in the catalogue data so that it does. The GM can swap such a weapon for the ordinary one.
- The improved mine layer itself and its mines are untouched.

## Illumination launcher (Compendium, second edition, 1990, p. 77; issue #27)

Entered as the weapon `illuminationLauncher`: 2 DP, $500, 100 lb, 1 space, 5 shells at $50 and 5 lb each. Each
number was read from the page image. The page's loaded cost and weight ($750, 125 lb) are the sum of these.

**The rule.** Helpers are in `module/rules/flares.mjs`; the shot goes through the ordinary attack.

- Firing it is a firing action that needs no target and rolls nothing. One shell is spent.
- While a shell's light lasts, the night entry is removed for every shot, thrown grenade and hand-to-hand attack on
  that scene.
- A marker over the firing vehicle carries the record.
- It is mounted on top, in a turret or not. Any other mount is a design fault. It does not use up the turret's place.

**Decisions.** Sacha confirmed the first on December 25, 2026: the shell's light lasts the encounter. The others
are decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.
- The light lasts for the rest of the encounter. The page gives no duration. Catalog from Hell (1992, p. 20) gives
  90 seconds, which is longer than most encounters, and a 20 inch radius on a larger map; this entry follows the
  Compendium, so neither limit is applied.
- The page gives no to-hit number or damage. The stored to-hit number is the unused default the dropped weapons
  carry; nothing reads it.
- Only the night entry is removed. Weather, smoke and a searchlight's glare still apply.
- It is declared with the large-bore projectile weapons, as its neighbours on the page are.
- It cannot be set to automatic fire. Nor can the mine thrower, which needs a chosen square; that refusal is added
  here.
- A shell fired in daylight is spent and changes nothing.

**Not built.**
- The extra magazine the page prices ($300, 40 lb loaded).
- The launcher as a hand weapon or on a tripod.

Saved worlds are unchanged: `areaLight` is a new field, empty on every existing item. Tests:
`tests/illumination-launcher.test.mjs`.

## Paint-proof windshield (Compendium, second edition, 1990, p. 90; issue #27)

Entered as the component `paintWindshield`: $1,000, no weight, no space. The same treatment on a mask or helmet
costs $100; it is entered as three items for people, each $100 dearer than the plain one:
`gasMaskPaintProof`, `nightMaskPaintProof` and `improvedArmorPaintProof`. Each number was read from the page image.

**The rule.** Helpers are in `module/rules/paint-proofing.mjs`.

- A vehicle with the windshield that touches a paint cloud is not coated, and glow paint does not mark it.
- Paint-proof face equipment is not coated when its wearer is in a paint cloud.
- The paint a paint grenade leaves is a paint cloud like any other, so both are proof against it too.

**Ruled by Sacha, 2026-12-25.** Asked whether the windshield stops clouds only, in Sacha's words: "paint-proof
includes paint grenades otherwise yes". So:
- The paint-proofing keeps off a paint grenade's paint as well as a paint cloud's, on the windshield and on treated
  face equipment alike. This needed no change to the rule: a paint grenade, thrown or launched, lays a paint cloud
  where it lands, and that cloud was already stopped. A test now holds it in place.
- Otherwise only clouds are stopped. A paint bag from the paint launcher that hits the vehicle still coats it, as
  do oil and foam.

**Decisions.**
- The paint field a paint launcher lays on a ground square counts as a paint cloud, as it does everywhere else in the
  system.
- A paint cloud still hides a target behind it. The windshield keeps paint off; it does not let anyone see through
  the cloud.
- "Helmets" is read as the six-point armor's helmet, the one helmet in the system that covers the face. Night
  goggles and infrared goggles are neither masks nor helmets, so they are not sold treated.
- The treatment is sold as part of a new item. Treating a mask the character already owns is not built; the old
  one can be sold and the treated one bought.
- The page gives the windshield no damage points. It carries the 1 DP that other parts without weight or space
  carry, and it stops working if that is lost.

Saved worlds are unchanged: `paintProof` is a new field, empty on every existing item. Tests:
`tests/paint-proofing.test.mjs`.

## Plant-shorting rocket (Compendium, second edition, 1990, pp. 34 and 77; issue #27)

Entered as the weapon `plantShortRocket`: to hit 9, 1d6-1 damage, 1 DP, $500, 40 lb, 1 space, one shot, with a
1 inch burst (p. 34). Each number was read from the page images.

**The rule.** Helpers are in `module/rules/plant-short.mjs`; the effect is applied with the hit's damage, in the
same write.

- A hit that takes even one damage point off an electric power plant sets the vehicle's power units to 0.
- A vehicle that runs on a combustion engine is not affected.
- The same holds for a cycle, whose hits take their own route, and for the rocket fired from a tripod.
- The plant is not otherwise harmed beyond the damage it took, and is recharged as usual.

**Decisions.** Sacha confirmed the first on December 25, 2026: the short empties all the plant's power units. The
others are decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.
- "Loses all power" is read as the plant's stored power units, including those that extra power cells add. The page
  says batteries are not drained; the system has no battery apart from the plant's own store.
- Only damage from the rocket's own hit counts, not its burst on people nearby.
- It is treated as a single-shot rocket like the others: it can go on a rocket platform.

**Not built.**
- Its place in a rocket magazine, and the armor-piercing and other warheads the page lists for "all normal rockets".
- The laser battery the page names as unaffected: it is not in the system.

Saved worlds are unchanged: `plantShort` is a new field, empty on every existing item. Tests:
`tests/plant-shorting-rocket.test.mjs`.

## Target size (Issue #293)

**Source.** Classic (2014) p. 27, the list of vehicle targets and the worked example, with p. 26 for the trike's top;
read from the page image. The racing bodies are cars (Compendium, second edition, 1990, p. 75).

**The rule.** One table, `TARGET_SIZES` in `module/rules/target-size.mjs`, says what each body adds to a roll to hit
it, by the facing picked as the target:

| Target | Front | Side | Rear |
| --- | --- | --- | --- |
| Compact, subcompact | −2 | −1 | −2 |
| Every other car, with pickups, campers, vans and the racing bodies | −1 | 0 | −1 |
| Cycle, sidecar | −3 | −2 | −3 |
| Light trike | −3 | −2 | −3 |
| Medium trike | −2 | −1 | −2 |
| Heavy trike | −1 | −1 | −1 |
| Extra-heavy trike | −1 | 0 | −1 |

A trike's top armor is −2 more. The size is its own entry, `size`, in the roll's modifiers. The attack's modifier field
is added on top, as before; a modifier typed in to make up for the missing size is no longer needed.

**Sacha's rulings, December 26, 2026** ("yes" to all three as proposed):
1. The compact line and the front-or-rear line add up, so a compact from the front is −2.
2. Pickups, campers and vans count as cars.
3. Size also counts when a turret or searchlight is aimed at, as the page's example does for a tire.

**Where it applies.** Vehicle weapons (with linked, automatic and carried-on shots, and guided missiles when they
arrive), hand weapons, tripods and searchlights. A guided rocket still rolls with no modifiers at all. An area sweep is
aimed at people only, so it has none.

**Sacha's answers to our readings, December 25, 2026.** The facing picked as the target decides front, side or rear,
not the arc the firer is in, as we had read it. So a shot from a car's front arc at its left side has the side's size.
The −2 for a facing seen at an angle is separate, as before. The other two readings are confirmed:
- *The parts later books add are treated as the searchlight is.* A weapon pod (−2), a cargo rack (−4), a satellite
  station (−2) and a car-top carrier (no modifier of its own) take the vehicle's size as well. Their pages word the
  penalty as the searchlight's page does, and none includes the vehicle's size.
- *A blade that rolls to hit a vehicle counts its size too.* That roll already used the page's −3 for a tire. An
  improvised strike has no roll, so nothing changes there.

**Confirmed by Sacha on December 25, 2026:** where no facing is picked, the arc the firer is in decides, as before.
So a turret, a searchlight, a cargo rack or a satellite station goes by the firer's arc, and a tire by the facing picked.
- *A turret, searchlight, cargo rack or satellite station* is aimed at as a part, and the attack ignores the chosen
  facing for it. A weapon pod on top is aimed at as a turret is.
- *A blade and a searchlight's own beam* have no facing to choose.
- *A trike's top* is not a front, side or rear, so the firer's arc still gives the size that the −2 is added to.
- *A tire, sidecar, side pod or car-top carrier* goes by the picked facing. That facing must already be in view, and it
  already brings the −2 for an angle, so the whole shot is judged from one facing.
- Fixed automatic fire, a carried-on miss and a guided missile name no facing; each uses the facing it strikes.

**For a new body.** Add one row to the table: front, rear, side, and the extra for its top. A test fails when a body
that can be built has no row. Large vehicles and the dragster are not in the table; they come with #28.

Saved worlds are unchanged: nothing about size is stored. Tests: `tests/target-size.test.mjs`.

## Flamethrower smoke (Classic 2014 pp. 32 and 56; issue #9)

Page 56: firing any flamethrower leaves a standard 1 by 1/2 inch smoke cloud running along its line of
fire. Page 32 repeats the alignment. Neither page says where on the line it lies.

**Sacha's ruling, December 25, 2026** (#9, question 1, "all recommended"): the cloud starts at the firing car's
edge and runs 1 inch toward the target.

- `flameSmoke` in `module/rules/flame-smoke.mjs` places it, using the smoke rocket's edge rule: it touches the
  firing counter and never overlaps it.
- Hit or miss, a shot that is spent leaves its cloud. A refused shot leaves none.
- The cloud is an ordinary smoke field: one minute, on the firer's level, and it counts for fire as any smoke does.
  It is laid once the shot is resolved, so it does not hamper that shot, or others fired in the same volley.
- An automatic flamethrower with nothing on its fixed line still fires, so it smokes along that line.
- It covers every weapon of the `flame` kind, the Compendium's heavy and light flamethrowers included. A flame
  cloud streamer is not one.

**Readings Sacha confirmed on December 25, 2026.**
- A flamethrower fired from a tripod smokes from the edge of the counter that fires it: the person's on foot, or the
  vehicle's when fired from inside one.
- An area sweep is one shot, so it leaves one cloud, toward the middle of the group it sweeps.

Tests: `tests/flame-smoke.test.mjs`.

## Vehicles hitting pedestrians (Classic 2014 pp. 15, 18-21, 45, 53 and 57; issue #15)

Page 45 sends a vehicle that hits a pedestrian to the collision rules, with a damage modifier of 1/5 for the person.
Page 15 makes hitting one a D3 hazard. The page gives no dodge roll.

**What happens.** When a move, a bootlegger or sideways stop, or crash movement takes a vehicle's counter over the
square of a participating person on foot, on the same level:
- The ram dice are rolled for the collision speed. The person takes the roll times the vehicle's modifier; the
  vehicle's struck face takes the roll times 1/5. Each is rounded down.
- Body armor doesn't help, and impact armor halves the damage, as in any collision (p. 46).
- The vehicle then makes a D3 hazard check where it hit. If it loses control, anyone further along is reported and
  left to the GM.
- The accessories add: blades 2, on any face (pp. 53, 57); a brushcutter 2, at the front (p. 57); bumper spikes at
  the face that hit, one die that is doubled for the person after the vehicle's modifier.
- Someone the vehicle hit can't also be given a passing blade strike while that contact is recorded.
- Staying in contact is not a new collision (p. 20). A phase end that finds the counters apart clears it.

**Sacha's ruling, December 25, 2026:** the spikes' double damage covers only the spike die, doubled after the
vehicle's damage modifier.

**Our readings, all seven confirmed by Sacha on December 25, 2026.**
1. *Type.* A person has no front or side. A vehicle face within 45 degrees of the direction of travel rams them: a
   T-bone, at the vehicle's own speed. Any other face brushes them: a sideswipe, at a quarter of it. The person's own
   pace is not counted.
2. *Speed.* The vehicle's speed doesn't change, because the Temporary Speed Table has no 1/5 entry. So there is no
   concussion roll, and the D3 hazard stands in for the one a speed change would give.
3. *Ramplate.* It doubles what the person takes and halves the vehicle's damage, as against a vehicle or an object.
4. *Flat points.* The 2 for blades and the 2 for a brushcutter are added last. No modifier or ramplate changes them,
   and they apply even when the ram itself does nothing.
5. *Rolling vehicles* hurt people they roll over, with no hazard check: they are already out of control.
6. *Bootlegger.* Page 18 rates a car in one at 15 mph with its leading side as its front, so it hits at 15 mph.
7. *A sideways stop* hits at the speed it has left where it struck. A skid hits at the speed it began with.

**Sacha's ruling, December 25, 2026 (#37):** a falling or jumping vehicle hits people on the way down if its fall or
jump meets them. A falling or vaulting vehicle hits those whose height it is at, and any vehicle hits those it lands
on. People a jump's path crosses are named for the GM until the height of a jump is ruled. See "Hitting things while
falling or jumping".

**Someone up a climb** is hit only if their lowest point is below the vehicle's top; see "A climber's height".

**Left to the GM, with a message.** A person in cover; a person already under the counter when the move begins; a
person a jump's path crosses; anyone past the point where control was lost. The GM's vehicle
collision control now takes a person on foot as its target and resolves the same hit. The GM also moves the person's
counter clear, since the page doesn't say where they end up. A dead person is not hit.

**How it is saved.** All dice are rolled first. One save then records the contact and queues both hits, which apply at
once as recorded steps. An interrupted hit finishes at phase end and never applies twice. Saved worlds are unchanged.

Pure rules: `module/rules/pedestrian-collision.mjs`. Service: `module/services/pedestrian-collision.mjs`. Tests:
`tests/pedestrian-collision.test.mjs`.

## Fallen cycles (Classic 2014 pp. 18 and 45; issue #15)

Page 45 puts the job of righting and restarting a cycle, whatever its size, at some 30 seconds. It doesn't say when one has
fallen. Page 18 says a cycle can't be driven after a roll.

**Sacha's ruling, December 25, 2026:** a fallen cycle can be picked up "when it has not rolled, basically when it isn't
damaged such that it can't be ridden, which a roll will do".

**What happens.**
- A cycle that falls stays down with its engine stopped. Nobody can get on it, start it, take its driver's seat or
  change its speed.
- A conscious person standing in a square beside it can pick it up. It takes 30 turns, and they can do nothing else
  meanwhile. They don't need a place in its crew. They can stop early, but the time is lost.
- It is then upright and running, or only upright if it has no fuel. Getting on is the usual one turn beside it.
- It can't be picked up if it rolled, landed upside down, was destroyed, lost a wheel (a lost tire is not enough), or
  has no working power plant. If one of these happens during the work, the work ends.

**Our readings, all confirmed by Sacha on December 25, 2026.** The game had no way for a cycle to be down without rolling.
1. *When it falls.* At the end of the phase in which it stands still with nobody able to hold it up: its last rider
   jumped off while it moved, or everyone still on it is unconscious or dead. This includes a rider knocked out while
   it is already stopped.
2. *When it doesn't.* One left by riders who got off normally stays up, as does one with a sidecar. So does one that
   skids or spins to a stop with a conscious rider, even a stunned one.
3. *Falling does no damage*, as the page gives none.
4. *A helpless rider* lies with the cycle and is moved off beside it as it comes up, even if they have come round by
   then. The work can't start while someone conscious is still on it.
5. *Stunned or knocked prone*, the helper loses the time spent so far.

**Left to the GM.** Anything else that would knock a cycle over, and what a fallen cycle's weapons can bear on. The GM
can stand a cycle up at once with **Clear edge landing, roll or fall**.

**The GM marks a cycle as fallen.** *Sacha's ruling, December 25, 2026 (question 72):* the GM can mark any cycle as
fallen, or clear the mark. The GM's **Mark cycle as fallen** control saves exactly what a fall saves, so the refusals,
the 30-turn pick-up and the clear control treat it the same.

*The coordinator's readings, not Sacha's words.* *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- Cycles only. "Any cycle" includes one with a sidecar and one with a conscious rider aboard.
- It is refused, with the reason, for a cycle that is moving, is already fallen, or has rolled or landed upside down.
- Marking does no damage and stops the engine, as falling does. A conscious rider stays aboard and gets off in the
  usual way; the pick-up can't start until they have.

*Our choices.*
- A destroyed cycle and one off the ground (in a jump or fall) are refused too, and so is one whose crash is still
  being resolved, since a roll would leave it unrideable.
- The control works outside an encounter, like the clear control.
- A cycle the GM stood up can be marked again.
- The sheet shows the control to the GM for any cycle the mark could apply to once it is stopped and on the ground.

**How it is saved.** One write records the fall under its own id, and one stands the cycle up and restarts it. A repeated
phase end finds either already done. The fall is kept across a new encounter's start. Saved worlds need no change.

Pure rules: `module/rules/fallen-cycle.mjs`. Services: `module/services/boarding.mjs` and `settleCycleBalance` in
`module/services/gameplay.mjs`. Tests: `tests/fallen-cycle.test.mjs`.

## Two people on foot colliding (Classic 2014 p. 45; issue #15)

Page 45 allows a collision between two people on foot to be worked out with the vehicle rules, and rates a person's
damage modifier at 1/5. It leaves out how one starts, its type and its speed.

**Sacha's rulings, December 25, 2026.**
1. *When.* Automatically, whenever a runner's step would enter someone's square. Only running and sprinting steps count;
   any other step into an occupied square stays refused. Sacha accepts that doorways will cause checks.
2. *Type and speed.* As for vehicles: head-on adds the two speeds, from behind subtracts them, and anything else,
   including someone standing still, uses the runner's speed alone.
3. *Damage.* One roll for that speed; each person takes a fifth of it, rounded down. Body armor doesn't help and impact
   armor halves it, as in any collision.
4. *Afterwards.* The runner stops where they are and moves no more that turn. Nobody falls over.

**Example.** Two people running at each other at 12.5 mph meet at 25 mph, so one die is rolled: a 5 or 6 costs each of
them 1 point. At 17.5 mph each it is 35 mph and two dice.

**Our readings, all confirmed by Sacha on December 25, 2026.**
- *Direction.* A person has no facing, so the way they are going is that of their last step, if it was within the last
  five phases and they haven't stopped, fired or finished moving since. Someone who can't move now (unconscious,
  resting, getting up, boarding or busy with a task) counts as standing still. Within 45 degrees of the runner's own way is
  from behind; within 45 degrees of the opposite way is head-on.
- *Not catching up.* If the person ahead goes the same way at least as fast, there is no collision and the step is
  refused.
- *Staying in contact.* As on p. 20, two people still beside each other after a collision don't collide again. That ends
  at the end of a phase in which they have parted.
- *Who.* Anyone alive on foot in the encounter, lying down or unconscious included. The step stays refused into a dead
  person, someone in complete cover or peeking, and someone outside the encounter. Someone up a climb is hit only if
  their lowest point is below the runner's 5 ft ("A climber's height").
- *Not running.* Someone carrying an obstacle, and a step through rubble.
- *Deep water* halves the speeds counted, as it does the movement.
- If a step reaches several people, the first one reached is hit.

**How it is saved.** The dice are rolled first and everything is read again. The runner's stop is saved, then one save
records the contact and queues both injuries, which apply like any queued hit. An interrupted one resolves at the phase
end without applying twice; one that could not be saved hurts nobody. Saved worlds need no change: a step taken before
the update gives no direction, so that person counts as standing.

Pure rules: `module/rules/foot-collision.mjs`. Service: `module/services/foot-collision.mjs`. Tests:
`tests/foot-collision.test.mjs`.

## Walking a cycle (house rule; issue #15)

The book only has a rider pushing their own cycle back (Classic 2014 p. 14), which stays as it is. **Sacha's ruling,
December 25, 2026:** someone on foot beside a cycle that nobody is on can also walk it forward or push it back, at
2.5 mph.

**Who.** One conscious, standing person in a square beside the cycle, on either side, and on the same scene level. They
don't need a place in its crew, but must control both counters. The cycle must be stopped, on its wheels and able to
roll, with nobody on it, dead or alive. No engine or fuel is needed.

**What happens.** The cycle moves one quarter-inch square along the way it faces, forward or back, and the walker moves
with it. The movement chart's 2.5 mph row puts that square in phase 1, after anyone faster.

**Meanwhile.** It is the walker's whole move and their firing action for the turn, so they can't shoot, fight or move
again. They can't be sprinting, crawling, resting, carrying an obstacle or busy with other gear. Nothing is held
between turns, so letting go needs no action.

**Getting on.** From the next turn, in the usual way: a turn beside it, then the usual start if its engine is off.

**Our readings.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases, except where a point says it is open.*

- A cycle is walked once a turn, whoever does it.
- It isn't turned while it is walked: the page's push has no turn either.
- One that has fallen has to be picked up first. One that rolled, landed upside down or lost a wheel can't be walked.
  A lost tire or a dead power plant doesn't matter.
- Mines, spikes, oil and the like on the way affect the cycle and the walker as in any other move.
- **Terrain when walking a cycle (#598).** *Decided December 25, 2026, under Sacha's standing instruction to automate over leaving outcomes to the GM.* Both counters follow what they can cross rather than refusing every non-ground Region:
  - **The cycle** crosses surfaces (`paved`, `shoulder`, `gravel`, `offroad`), passive markers (`slope`, `banked`, `ramp`, `climb`), `debris`, loose `obstacle`s, `curb`s, ditches under 2 ft wide, and water up to 3 ft deep (a cycle already in water over 3 ft deep may still be walked, as in the on-foot water rule). Its road-zone pass resolves debris/obstacle tire damage, curb/ditch/water hazards, and engine drowning past its depth limit; `settleSurfaceRegion` updates its surface at the end. It is refused only where a cycle clearly cannot go: `rubble` (Classic p. 37, though one placed in rubble can walk clear of it), `fixedObstacle`s (including low and heavy arena walls), `crashBarrier`s, pedestrian `bunker`s, ditches 2 ft wide or more, and entering water over 3 ft deep.
  - **The walker** follows the on-foot movement rules: low arena walls, debris, loose obstacles, curbs, rubble (recording `rubbleTurn`), water up to 3 ft deep (or out of deeper water; walking a cycle is already 1 square a turn in phase 1, like rubble, so 1½–3 ft water does not slow it further), and ditches (leaving one 2 ft wide or more still requires having climbed out first). Entering a heavy arena wall, other fixed obstacle, crash barrier, pedestrian bunker, or water over 3 ft deep is refused.
  - Another counter or the scene border stops the walk. A cycle cannot be pushed up a ledge.
    Going down (#621), use the same wheel or end checks as for a moving cycle, at the walk's
    2.5 mph. The cycle falls independently of its helper, whose square centre determines
    whether the helper falls too. A falling cycle leaves the road effects below it alone.

**How it is saved.** One write records the walker's turn, and one moves both counters together. Each is read back: if the
counters did not move, nothing is spent. Saved worlds need no change.

Pure rules: `module/rules/walk-cycle.mjs`. Service: `module/services/walk-cycle.mjs`. Tests: `tests/walk-cycle.test.mjs`.

## Rulings by Sacha, 2026-12-25 (issue #27)

Sacha answered the questions passed on from this issue's first four parts with "all recommended". These readings
are therefore ruled, not open.

**To build.**
- Explosive rounds: the half-die burst rounds up. Built; see "Explosive rounds" below. The answer given then on
  metal armor ("leave the loss unchanged") was replaced later the same day: see that section.
- Flame clouds: people on foot burn, if the page's wording allows it. If it does not, they stay unharmed and the
  notes say so.
- Incendiary and squash-head rounds, where Catalog from Hell and the Compendium differ: the Compendium governs.
- Mixed loads and the choice of round come last, after the other ammunition variants, as one step with one
  migration. Sacha accepts that this changes how existing worlds store ammunition. The migration must be safe to
  run twice, keep every saved round, be tested on data saved before the change, and never delete what it cannot
  convert. Built, and without a migration: see "Mixed loads and the choice of round" below.

**Kept as built.**
- Publications: other books are off by default; a hidden book also stops the GM installing or buying from it; a
  hidden skill can be used but not improved.
- Ammunition: antipersonnel rounds do normal damage in a sweep, and only the plain rifle takes them; tracers make
  the third turn +3; X-ray lasers have no fire modifier; portable launchers have no blast and no spares.
- Gear: 1 DP where none is printed; one back unit at a time; the knife hits on 5; Science is one skill.
- Counters: heavy-duty counters lie 2 inches along the path; a hot slick lasts two turns and its fire effect on a
  vehicle one; glow paint lasts the encounter.
- Design options with no refit price stay limited to new vehicles, and part 3's other listed readings stand.

**Still open: no recommendation was given.** How the point-defense charge rounds and treats other armor; what
happens to a rocket drawn to beacon mines, and whether they switch on by radio; adjustable proximity fuses; target
sizes (#293).

## Explosive rounds (Compendium, second edition, 1990, pp. 34 and 80; Catalog from Hell, 1992, p. 28; issue #27)

Entered as `gunExplosiveRounds` and `rotaryExplosiveRounds`: the two machine guns loaded with explosive rounds at
twice the plain shot's price and weight ($50 and 5 lb; $70 and 10 lb). The 1992 catalogue's light and heavy machine guns are
entered the same way, with that book's page: `lightGunExplosiveRounds` ($40 and 5 lb a shot) and
`heavyGunExplosiveRounds` ($100 and 10 lb). Each number was read from the page images.

**The rule.** Helpers are in `module/rules/explosive-rounds.mjs`.

- The gun's own hit is unchanged: the same to-hit number and the same damage.
- Each hit also bursts on every exposed person within half an inch of the point struck. One die is rolled for each
  and halved.
- A person hit directly takes the shot and the burst, as with any burst weapon.
- Each damage die of the hit that shows 5 or 6 takes a point of metal armor.
- The rounds work the same from a tripod.

**Ruled by Sacha, 2026-12-25.**
- The half die rounds up: 1 or 2 is 1 point, 3 or 4 is 2, 5 or 6 is 3.
- Metal armor, in Sacha's words: "all explosive ammo ablates metal armor on a 5 or 6". This holds for every
  explosive round and every gun, the Compendium's and the 1992 catalogue's alike. It replaces the answer given
  earlier that day, that the rounds leave the loss of metal armor unchanged. The Compendium's entry says nothing of
  metal armor; the catalogue's (p. 28) adds one sentence saying the round harms metal armor on a 5 or 6.
- The catalogue's guns get the rounds on that rule.
- The burst reaches half an inch, as the text on p. 80 says (confirmed). The list on p. 34 prints a quarter inch.

**Our reading of the ruling.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
The catalogue's sentence does not say which die, or how much is
lost. We took the plainest reading, the one the metal armor rule already uses for burst weapons: every damage die of
the hit that shows 5 or 6 takes one point of metal armor, where a plain round needs a 6. The half-die burst is
rolled only against people on foot and takes no metal armor.

**Decisions.**
- Apart from metal armor, the hit is still not a burst weapon's hit: it is split through an open door as a plain
  round is.
- A weapon loaded with them is no more likely to explode when hit than the plain gun.
- A threshold a GM has typed into a weapon's own record ("Die that costs metal armor a point") still governs.

**Saved worlds.** Nothing saved is rewritten and there is no migration. The rule is read from the round's mark
(`halfBurst`) when the gun fires, so a gun bought before the ruling, a tripod gun and an explosive round in a mixed
magazine all follow it from the next shot. A hit already waiting for the end of its phase keeps what it was rolled
with.

**Not built.**
- The single burst over the whole area of a sweep. A sweep with these rounds does its ordinary damage, and its
  report says the burst is left to the GM.
- Mixing them with other rounds in one magazine: see the ruling on mixed loads above.

Tests: `tests/explosive-rounds.test.mjs`; the catalogue's entries in `tests/catalogue-rounds.test.mjs`.

## Catalog from Hell: incendiary rounds and squash-head shells (1992, pp. 29 and 30; issue #27)

The catalogue sells both for its own weapons at the Compendium's factors (half again the price, the same weight),
but words each rule differently. Sacha ruled on 2026-12-25 that the Compendium's version governs. Each number was
read from the page images.

| Weapon | Round | Damage | A shot | Page |
|---|---|---|---|---|
| Light machine gun | Incendiary | 1 die - 1 | $30, 2.5 lb | 30 |
| Heavy machine gun | Incendiary | 2 dice - 2 | $75, 5 lb | 30 |
| Heavy recoilless rifle | Squash-head | 7 dice, keeps its burst | $225, 15 lb | 29 |

- Incendiary: fire modifier 2 for one turn, and 1 point less against fireproof armor. The catalogue's extra point
  less against metal armor is not applied.
- Squash-head: metal armor loses a point on each die of 4 or more. The catalogue's rule that the removed metal
  points go on as damage to what lies behind is not applied.
- The entries carry this catalogue's pages and need only this catalogue allowed, like its other rounds
  (`HELL_ROUNDS` in `module/data/equipment.mjs`).

**The nine-die rocket's incendiary warhead (p. 32). Sacha's ruling, December 25, 2026: as printed.** Read from a
close-up of the page image: fire modifier 6 and burn duration 4 for this rocket. Entered as
`superRocketIncendiaryWarhead`: nine dice and nine, $30,000 (twice the rocket) and 225 lb (half again). The rule
is the Compendium's incendiary warhead (p. 81), which the catalogue's matches: a point a die that fireproof armor
does not take. The rocket keeps its burst. An incendiary rocket is not also armor-piercing: each is a separate
entry, so the two cannot be combined.

**Not entered.** The catalogue's other
weapons for these rounds that are not in our catalogue. The catalogue also says the two rounds can be mixed with
plain ones; that waits for mixed loads.

Saved worlds are unchanged: three new catalogue entries, and a fourth with the warhead; nothing altered. Tests:
`tests/catalogue-rounds.test.mjs`.

## Mixed loads and the choice of round (Compendium, second edition, 1990, pp. 80-81 and 84; issue #27)

Each number was read from the page images. "Round selector" is our name for the page's rotary magazine.

- A magazine may hold rounds of several kinds. They are fired from the top down, so the order is kept.
- A round selector costs $500 and weighs 10 lb, with no space, for one weapon or one magazine. It lets the firer
  choose any round in that magazine, and choosing is not a firing action.
- The magazine switch (already built) chooses between magazines; inside the chosen one the order still holds.

**How it is stored.** A weapon and each of its extra magazines may carry `rounds`: catalogue keys from the top
down, each the key of that weapon sold with that round ("gun", "gunIncendiary"). The list describes the top of
the magazine; whatever lies under it is the weapon's own kind, so plain rounds at the bottom are not listed. A
magazine with no list holds only the weapon's own kind. Each feed may also carry `roundSelector`.

**No migration was needed.** Sacha accepted one, but this storage adds to the old record without changing it.
Every weapon saved before has no list, which means what it meant before: all its rounds are its own kind. A weapon
bought with another round (a gun sold with incendiary rounds, say) stays exactly as saved and fires as before.
Nothing is converted, so nothing can be lost, and there is nothing to run twice. A test reads records in the old
shape and checks that they are read, fired, priced and weighed exactly as before.

**The rule in code.** `module/rules/mixed-loads.mjs` works out which rounds a weapon takes, reads a magazine's
list, and gives the weapon "as it fires this round": the round's own numbers (damage, to hit, price and weight of
a shot, burst, fire values and the round's marks) laid over the weapon's live record. Aimed fire, automatic fire,
area sweeps and dropped weapons all fire the round on top and remove it from the list in the same write that
spends the shot. `loadRounds` (`module/services/mixed-loads.mjs`) loads a magazine.

**Decisions, confirmed by Sacha on December 25, 2026.**
- A weapon takes the rounds the catalogue sells for that weapon, and only those. A custom weapon, or one altered so
  that the catalogue no longer recognises it (laser-guided rounds, for one), holds one kind.
- Rounds the pages bar from mixing with ordinary rounds stay alone in their magazine: sabot shells, glow paint,
  high-temperature fuel and the twin-die launcher's incendiary rounds. The pages speak only of mixing with
  ordinary rounds; here such a round shares a magazine with no other kind at all.
- Rounds the pages do not mention either way may be mixed. Page 84 speaks of mixed loads without limit, and the
  bans are stated round by round.
- Tracer rounds stay a kind of round, as built. The page calls them a mix-in for whatever is in the gun.
- A linked or automatic shot, and a sweep, fire the top round. A choice of round is for one weapon fired on its own.
- A new vehicle sets the top of a full magazine as part of its design: the listed rounds on top, plain rounds under
  them. A built vehicle buys rounds into a magazine's empty places, paid from its service funds; they go under
  what the magazine holds. The ordinary reload still fills a magazine with the weapon's own kind, at the bottom.
- A design is priced and weighed round by round, and extra magazines are priced full, as before.
- A built vehicle's list and selector are GM-only fields, like its count of rounds.
- Loading a mixed load and fitting a round selector need the Compendium allowed in the world, and each round needs
  its own book allowed. A load already aboard still fires in a world that later hides the book.
- The ordinary reload refuses to put plain rounds into a magazine that still holds rounds that must stay alone;
  matching rounds are bought and loaded by name. An empty magazine reloads as usual.
- A round selector is refused on a weapon with no choice of rounds (the grenade launcher among them).

**Not built.**
- Buying a round selector for a built vehicle (the price is printed; the purchase and installation are not built).
  It is fitted while the vehicle is designed. A GM can set the field on a built vehicle's weapon.
- Taking rounds out of a built vehicle's magazine, or reordering them.
- Mixed loads for hand weapons, tripod weapons, rocket magazines (the page gives them one rocket type) and the
  grenade launcher (which has its own ordered load).
- Proximity fuses with different arming times in one dropper.
- A choice of round for one weapon inside a link.

Earlier sections that say a weapon holds one kind of round describe the system before this step.

Saved worlds are unchanged: `rounds` and `roundSelector` are new fields, empty on every existing weapon.
Tests: `tests/mixed-loads.test.mjs`.

## Flame clouds and people on foot (Compendium, second edition, 1990, p. 79; issue #27)

Sacha ruled on 2026-12-25 that people on foot burn in a flame cloud if the page's wording allows it. It does:
the flame cloud's own entry speaks of vehicle parts and armor, but the bursting smoke bomb on the same page says
its burst harms everything in or touching the cloud "like a flame cloud". So a burning flame cloud harms a person
on foot in it.

- A person on foot whose square touches a burning flame cloud takes 1d6-1, rolled once for each cloud
  (`burnOnFoot` in `module/services/gameplay.mjs`, `footBurnDue` in `module/rules/flame-clouds.mjs`).
- A cloud not yet alight, and the smoke left afterwards, do no harm.

**Decisions, confirmed by Sacha on December 25, 2026.**
- When: on walking into the burning cloud, or on being found in it when it lights, and again once a turn (five
  phases) while they stay. This is how vehicles are burned here; the page gives no timing.
- Walking out and back in is burned again.
- Body armor takes the damage first, as from any injury. A fire suit halves it, as it does a flamethrower's and
  as it already does for crew burned by a cloud.
- No fire is started on the person: the fire table's modifier is for vehicles.
- A person in cover is burned like anyone else; the cloud is around them.

- The dead are not burned again. A casualty at 0 DP who is still alive is burned like anyone else.
- If the injury cannot be saved, the burn is taken back off the cloud's record and the phase change fails, so the
  retry applies it once.

Saved worlds are unchanged: a burning cloud gains its own list of the people on foot it has burned (`footBurns`),
empty on every existing cloud. Tests: `tests/flame-cloud-foot.test.mjs`.

### Fault fixed here: a parked vehicle was burned every phase

Found by the live check on #186 (Foundry 14.371): a vehicle standing on burning oil was burned in every phase
instead of once a turn. Burning oil and burning flame clouds kept "who was burned, and when" in an object keyed by
the vehicle's uuid. Foundry starts a nested object at each dot in an object key, and a uuid has dots, so the saved
entry was never found again; nor was it removed when the vehicle left.

- The record (`contacts` on the field's `hazard` flag) is now a list of `{uuid, kind, stamp}`
  (`fieldContacts`, `fieldContact`, `withFieldContact` in `module/rules/hazards.mjs`).
- **Saved worlds.** A field saved before this holds the split object. It is read as it stands: each nested entry is
  turned back into its uuid, so nothing is lost, and the next time that field is written the list replaces the
  object. No migration runs and nothing is deleted. An old entry for a vehicle that left (it could not be removed
  before) is carried into the list and only matters if that vehicle comes back within the same turn.
- **Other records checked.** The only other records keyed by a uuid (the encounter's exploded, pending-explosion and
  damage-baseline records) live in the encounter state, which is saved whole as one world setting and is not split.
  Hit-progress markers and stop details are keyed by random tokens and the encounter id, which have no dots. The
  people-on-foot list above was already a list. No other record keyed by a uuid or a dotted key is written through
  a document update.
- The test fixture's road drawing now saves as Foundry does (dots in keys nest, objects merge, lists replace), so a
  record of this shape fails in tests. Tests: `tests/gameplay.test.mjs`, `tests/hazards.test.mjs`.
- Limit: the fixture's other documents (actors, items, tokens) still save by plain path; the check above for those
  was by reading the code.

## Pulse lasers (Compendium, second edition, 1990, p. 78; issue #27)

The pulse option, read from the page image: the laser's basic price times 1.5, weight unchanged, one more point of
damage for each die, no area effect, and it cannot guide rockets.

- Six catalogue entries, one for each laser that does damage: the one-, two-, three- and four-die lasers and the two
  X-ray lasers (`PULSE_LASERS` and the `pulse…` entries in `module/data/equipment.mjs`). Spaces, DP, power use,
  to-hit and fire values are the plain laser's.
- A pulse laser is refused laser guidance (`canGuide`, `guidingLaser` in `module/rules/laser-guidance.mjs`).
- They need the Compendium allowed, like its other entries.

**Decisions.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- No pulse version of the targeting beam: it does no damage and exists to guide, which a pulse laser cannot do.
- **Pulse and infrared together: Sacha's ruling, December 25, 2026.** The page prices each option from the laser's
  "basic cost" and does not say whether the two multiply or add. Sacha ruled that they add: two and a half times the
  basic price. Five entries (`PULSE_INFRARED_LASERS`, the `pulseInfrared…` entries), for the five lasers that have
  an infrared version: the four plain lasers and the twin laser ($25,000). Each is its pulse laser with the infrared option: no area effect, no guiding, and through a
  cloud it loses a point a die for each half inch.
- The twin laser's pulse version (the page's 2d+8 example) came with the twin laser; see the next section.

Saved worlds are unchanged: these are new catalogue entries and one new optional flag. Tests:
`tests/pulse-lasers.test.mjs`.

## Twin laser (Compendium, second edition, 1990, p. 78; issue #27)

Read from the page images: the weapon's row on p. 78 and its line in the fire table on p. 31.

- `twinLaser`, our "Twin beam": to hit 6, two dice and six, 3 DP, $10,000, 750 lb, 2 spaces, area effect, 3 power
  units a shot, fire modifier 1 with no burn duration.
- **One tube lost.** At its last point of durability it does one die and two (`damageFormula` in
  `module/rules/twin-laser.mjs`). At 2 DP it is still whole: the page names only the last point.
- **Infrared** (`infraredTwinLaser`, twice the price): through a cloud it loses a point a die like any infrared
  laser, and one point more for each half inch from the fixed part of its damage (`cloudBonusLoss`, the
  `bonusLoss` input of `beamThroughCloud`). The page's example, two dice less three through an inch and a half, is
  a test.
- **Pulse** (`pulseTwinLaser`, half as much again): two dice and eight, the page's own example, with no area effect
  and no guiding.

**Sacha's rulings, December 25, 2026.** Sacha answered each of these readings.
- **Changed: one tube draws 2 power units.** The page changes only the damage, and the weapon was first built to
  draw 3 either way. Sacha ruled that with one tube left a shot draws 2 (`shotPower`, `ONE_TUBE_POWER` in
  `module/rules/twin-laser.mjs`). It applies to the plain, infrared, pulse and pulse infrared versions alike: the
  page gives none of them a power figure of its own. Every place that checks or spends a shot's power reads it: the
  readiness checks for a vehicle's weapons, links and crew weapons, aimed and automatic fire, sweeps
  and tripod weapons. Our reading
  (decided December 25, 2026, under Sacha's standing instruction on edge cases): a weapon altered to draw less than 2 keeps its own lower figure.
- Confirmed: a pulse twin laser on its last point does one die and three: the single tube's one die and two, plus
  the pulse option's point a die. The page gives no number for it.
- Confirmed: the infrared loss on a single tube is a point for its die and one more for each half inch, as for the
  whole weapon.
- Confirmed: a twin laser can be tuned to guide rockets like any other laser (not its pulse version).
- The pulse infrared twin laser (`pulseInfraredTwinLaser`, $25,000) follows Sacha's ruling of December 25, 2026
  that the two options add. It does two dice and eight, and through a cloud loses what the infrared twin laser does.

Saved worlds are unchanged: new catalogue entries (three, and a fourth with the pulse infrared ruling) and one new
optional flag (`twin`). The power ruling needs no migration either: the weapon's stored 3 power units stay as
saved, and the lower draw is worked out from its remaining durability when it fires. Tests:
`tests/twin-laser.test.mjs`.

## Armored coolers and small safes (Compendium, second edition, 1990, pp. 85-86; issue #27)

Read from the page images. Four cargo boxes with damage points of their own, entered as carried gear:

| Key | Our name | Price | Weight | Spaces | DP | Page |
| --- | --- | --- | --- | --- | --- | --- |
| `armoredCooler` | Armored drinks cooler | $250 | 50 lb | 2 | 20 | 85 |
| `armoredSmallCooler` | Armored small cooler | $100 | 30 lb | 1 | 10 | 85 |
| `smallSafe` | Small strongbox | $150 | 20 lb | 1 | 30 | 86 |
| `largeSafe` | Large strongbox | $700 | 150 lb | 4 | 30 | 86 |

- **Fireproof.** The page calls all four fireproof. A vehicle fire, which takes a point from every other part each
  turn, does not burn them (`fireproofCase` in `module/rules/fire-insulation.mjs`). An explosion still destroys
  them, as it does an insulated part.
- **What is inside** is for the players and the GM to track: the system has no record of what a vehicle's cargo box
  holds. The page's sizes, for reference: the small safe holds half a space (or 3 grenade-equivalents) of small
  things, the large one 2 spaces.

**Sacha's ruling, December 25, 2026.** The safes' "30 points of armor" are entered as 30 DP of the box, like the
coolers' printed DP: confirmed.

**Sacha's ruling, December 25, 2026: the boxes take flame weapons as fireproof armor does.** Page 50 gives
fireproof armor no reduction against flame weapons: it takes full damage from every weapon, flamethrowers named
among them, and only stops the fire roll until it is breached. The one lower number is on p. 81: an incendiary round
does a point less to fireproof armor, and an incendiary warhead loses its extra point a die. So:
- A flamethrower, a laser and every other weapon do full damage to a cooler or safe, as before.
- An incendiary round or warhead loses those same points on reaching a cooler or safe (`fireproofLess` in
  `damageLayers`, `module/rules/combat.mjs`; `boxLess` in `module/services/gameplay.mjs`). The lost points are not
  passed on to what lies behind the box.
- The points are lost once for a hit, however many boxes it reaches; a box with no damage points left takes none
  off. If fireproof armor on the struck side already took them, the box takes the
  rest in full. Our reading. *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
- A box is struck by a shot when it is carried as cargo, as other carried gear is. Cargo on a cycle is not reached
  by shots in this system, so this does not arise there.
- The vehicle's own fire still does not burn the boxes.

**Not entered.** The cargo safe (p. 85) weighs 12,000 lb and takes 15 spaces, so it fits only the large vehicles of
#28; its refrigeration, air supply and self-destruct options wait with it. A cooler as a float for people in the
water is not modelled.

Saved worlds are unchanged: four new catalogue entries and one new optional flag; the ruling on incendiary
rounds reads that same flag. Tests: `tests/compendium-carried-gear.test.mjs`, `tests/fireproof-boxes.test.mjs`.

## Three movement rulings: braking crashes, 7.5 mph and equal speeds (Classic 2014 pp. 7-9 and 17; issue #34)

Read from the page images. All three, and the points marked as confirmed or ruled under them, are **Sacha's rulings,
December 25, 2026.** The next section has a fourth.

**1. A crash caused by hard braking takes effect in the braking phase.** Page 8 has the results of a speed change
handled in the phase it is made. Page 17 starts a crash in the next phase the vehicle moves. Sacha chose page 8 for
speed changes. A crash from anything else keeps page 17's timing.
- The driver brakes, rolls, and then resolves the skid, spin or roll as that phase's movement, at the new speed. The
  straight move it used to make first is refused.
- The new speed, the control check and the crash are saved in one write (`applyControl`'s `also`), after the dice and a
  second check of the speed change.
- *Confirmed by Sacha.* Tires lost to the braking itself are part of the speed change, so a crash they cause has the
  same timing. If the slower vehicle has no movement left in that phase, the crash waits for the next phase it moves:
  page 8 lets nothing move in a phase the chart doesn't give it.
- *Our reading.* *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
  A worse crash already waiting is kept, with its own timing. One at least as bad from another cause, before the vehicle moves, replaces the braking crash and follows page 17.
- *Fights under way.* Each crash carries the phase it starts in (`notBefore`), and the game still goes by the saved
  one. A braking crash saved under the old timing finishes under it: a straight move in the braking phase, then the
  crash once. Nothing is migrated.

**2. A speed ending in 7.5 mph moves three quarters of an inch for the odd part.** Page 8 gives a speed between two
chart lines a quarter inch in the half-move phase, using the line below it. It doesn't say what to do when that line
has no half move, as at 7.5 mph. Confirmed as built (`movementSchedule`): 7.5 mph moves 3/4 inch in phase 1. No code
change.

**3. At equal speeds the driver with the faster reflexes chooses when to move, and the game enforces it.** It used to
let either go first.
- *Who rolls what.* Each driver's reflex roll at the start of the fight (p. 9): one die plus driving skill, with the
  body armor penalty. The whole result is compared, not just the handling bonus, so an 8 beats a 6.
- *What the choice is.* That driver moves when they like. Until they move, or use **Let others go first** in the "This
  phase" panel, vehicles at the same speed with slower reflexes wait. Letting them go lasts for the phase, or until the
  vehicle's speed changes for any reason; the vehicle still owes its movement and can take any inch of it between the others' inches. With three or more at one speed,
  each waits only for those with better reflexes who haven't let them go.
- Nothing is asked when speeds differ, and nobody is prompted: moving is the choice. The rule also covers crash
  movement and the later stages of special maneuvers. Resolving a crash now waits for faster vehicles too, as every
  other move did.
- *Ties.* The page gives no tie-break. **Sacha's ruling: roll again until one wins.** The game does it as the fight
  starts, for every tie, so nobody stops to roll later. Each tied driver makes the whole reflex roll again, skill
  included; those still level roll once more. That skill counts again is ours: *decided December 25, 2026, under Sacha's standing instruction
  to follow our recommendation on edge cases.* The start report shows the rolls. The handling bonus stays that of the
  first roll.
- *Confirmed by Sacha.* A vehicle has no choice when nobody able is at the controls, or when whoever drives did not
  make this fight's roll (a substitute or a new driver). It waits for one whose driver has the choice, and never holds
  anyone up.
- *Our reading.* *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
  A vehicle with no readable roll for this fight, such as one begun by a much older version, is left
  out: either goes first, as before.
- *Fights under way.* The roll was already saved with each vehicle, so the order applies from the next move. A tie in
  such a fight was never rolled again, so either goes first until the next fight.

Pure rules: `module/rules/movement-order.mjs`. Tests: `tests/movement-order.test.mjs`,
`tests/braking-workflow.test.mjs` and `tests/phase-obligations.test.mjs`.

## Turning into the skid out of a forced sideways stop (Classic 2014 p. 18; issue #34)

Page 18 sends a driver who ends a spinout sideways straight into a T-stop, and lets them break it off by turning into
the skid and driving on. It gives no difficulty. **Sacha's ruling, December 25, 2026:** the difficulty of a bend of the
angle corrected, D1 for each 15 degrees, so D6 for a full 90.

- In a later phase it moves, the driver uses **Turn into the skid** instead of sliding another inch. The vehicle moves
  one inch along the skid, turns its nose to face that way and keeps its speed. It loses no 20 mph for that inch. The
  sideways stop is over, and with it the stop's ban on aimed fire; the spinout's own ban lasts its turn (p. 17).
- It is made and priced as a bend is: the phase's one maneuver, in place of a full inch, never in a half move. Road,
  weather, bank, oil, ice, spoilers, a blinded or a substitute driver all count. A driver who can't act can't do it.
  Nor can it be done in water when it is over D3 (p. 24).
- A failed control roll is a failed bend: Crash Table 1 at that difficulty, along the skid, from the next phase the
  vehicle moves. The T-stop's crash modifier is not added, because the stop is over.
- *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases:* a vehicle more
  than 90 degrees off pays D1 for each 15 degrees beyond too, though a chosen bend stops at 90.
- *Our readings.* *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*
  The whole angle is corrected at once. Only a T-stop forced by a spinout can be broken off, as the page says it
  there; one the driver chose runs its course.
- *Fights under way.* A forced T-stop now carries a mark (`fromSpin`). One saved before that has none and finishes as it
  would have. Nothing is migrated.

Pure rules: `module/rules/special-movement.mjs` (`turnIntoSkid`), planned by `module/rules/move-plan.mjs`. Tests:
`tests/crash-endings.test.mjs`.

## Close-defense discharger (Compendium, second edition, 1990, p. 85; issue #27)

Read from the page image. Hidden in a world until its GM allows the publication. Name ours; the page calls it a
point-defense charge.

| Key | Our name | Price | Weight | Space | Page |
| --- | --- | --- | --- | --- | --- |
| `closeDefenseDischarger` | Close-defense discharger | $100 | 5 lb | none | 85 |

**Sacha's rulings, December 25, 2026.** Where the charge halves a number, the half rounds up. Armor takes the
whole die; only tires and vehicle parts take half.

**The rule.** It is a discharger like the others: one shot, fixed to one facing, counted against that facing's
limit, knocked off when the facing is hit. Fired, it lays no field. Its charge bursts where the dart-burst
discharger's does and at the same time, the end of the phase it is fired in (`burstCharge: "closeDefense"`;
`BURST_CHARGES` in `module/rules/dischargers.mjs`). One die is rolled for the burst
(`closeDefense` in `module/rules/grenade-payloads.mjs`; `blast` in `module/services/grenades.mjs`):

- Each person on foot within 1 inch takes the die.
- Each vehicle within 1 inch takes the die on the armor of the side facing the burst. Half of what gets past
  that armor goes on to the parts inside (`partScale` on the hit; `vehicleHitPlan` in
  `module/services/gameplay.mjs`).
- Each tire within 1 inch takes half the die.
- The vehicle that fired it takes the die on the armor of the facing the charge was on. Its own tires are left
  out, unless the charge was on the underbody; then each of its tires within 1 inch takes half.
- A vehicle or wall between the burst and a target shields it, as for a grenade.

**How it is stored.** The charge is a blast payload of its own that no hand grenade or launcher round can carry
(`chargeOnly`; `HAND_GRENADE_BLASTS`). Nothing saved changes: vehicles, grenades and charges already in a world
are read as before.

**Readings.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

1. What gets past the armor is halved once, before anything inside is struck, so a crew member reached through
   the armor takes from the halved amount too. What is left after the parts goes on to the far armor as it is.
2. A cycle within 1 inch is struck as a vehicle. Its exposed rider is not also struck as a person on foot; the
   page names riders only for the dart charge.
3. A charge on the top strikes the top armor and no tire.
4. A fixed obstacle with DP or a building wall within 1 inch takes the die, as from a fragmentation grenade.
5. Metal armor loses a point on a die of 5 or 6, as from any other burst.
6. The burst point and the timing are the dart-burst discharger's (see its decisions above).

Tests: `tests/close-defense-discharger.test.mjs`.

## Spike plates (Compendium, second edition, 1990, p. 80; issue #27)

Read from the page image. A plate of spikes carried under a vehicle and dropped once.

| Key | Our name | Price | Weight | Spaces | DP | Page |
| --- | --- | --- | --- | --- | --- | --- |
| `spikePlate` | Underbody spike plate | $200 | 50 lb | 1 | 4 | 80 |
| `fakeSpikePlate` | Fake underbody spike plate | $50 | 10 lb | 1 | 1 | 80 |

- **Dropping it** is a firing action. The plate is a half-inch square counter centred under the vehicle that drops
  it (`aimDrop` in `module/services/gameplay.mjs`). That vehicle is not harmed by it as it drives off.
- **Touching it.** If any part of another vehicle's counter touches the plate, every tire takes two dice, or one
  die if the tires are solid or plastic-core. No die is rolled to see whether the spikes strike, and only a touch
  counts, not a near pass (`zoneEffect`, `zoneProximity`, `spikePlate` in `module/rules/hazards.mjs`).
- **It stays.** Being driven over does not use it up or damage it.
- **The dummy** looks the same on the map and does nothing to tires.
- **Where it fits.** On the underbody only, and not under a cycle, a light trike, a reversed trike or a subcompact
  (`construction` in `module/rules/construction.mjs`).
- Both need the Compendium allowed in the world.

**How it is stored.** A plate is a spike field with its own load (`plate` or `fakePlate`), so it is declared with
the dropped weapons, cannot go on a tripod and lies hidden when it lands wholly in water, as tire spikes do. Each
is a one-use item, replaced rather than reloaded, like a single rocket.

**Readings.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

- The dropping vehicle is spared by the same record that spares a spike layer from its own drop. The page's one
  exception, being rammed onto its own plate, is not modelled apart from that: a vehicle that leaves its plate and
  later comes back onto it, by its own driving or by being pushed, is struck like any other.
- Racing slicks take double damage from a plate, as they do from tire spikes. The page does not say.
- Solid and plastic-core truck tires take nothing from a plate, as p. 61 says of spikes.
- A person on foot is not harmed by a plate: the page speaks only of tires. (Tire spikes can injure a walker.)
- A plate cannot be shot away or cleared. The page gives no way to remove one.
- The contact report names a "spike plate" for both, so a dummy is known for what it is once someone drives over
  it and nothing happens. Its load is kept on the map's record, which every client receives; it is hidden from
  view, not secret.

**Not entered.** The large plate and its dummy (6 DP, $350, 100 lb; dummy $75): the page allows them only on buses
and on semitrailers longer than 20 feet, and its 1 by 1/2 inch counter waits for those vehicles (#28).

Saved worlds are unchanged: two new catalogue entries and two new values of a field's existing `load`. Tests:
`tests/spike-plate.test.mjs`.

## The driver's seat side (Classic 2014 pp. 25 and 50-51; issue #34)

Read from the page images. Page 51: each vehicle has one driver, who sits on the right or the left, and the player
says which when the car is built. **Sacha's ruling, December 25, 2026:** add the left or right choice to the design.

- The vehicle designer has a "Driver's seat" choice, left or right. The first build records it, and it is then fixed:
  a rebuild, an encounter start and a campaign purchase refuse a changed side, as they do a changed chassis.
- **The side has no effect in play.** Page 51 gives it none, and no other rule in Classic reads it. Page 25 gives a
  hand weapon fired from a car, truck or sidecar the left or right arc by the side it is fired from; it does not tie
  that side to the seat. So the side is still chosen at each shot.
- Cost, weight, space and handling do not depend on it.

**Sacha's answers to our readings, December 25, 2026.**
- A vehicle that has no side recorded is left-seated. The page gives no default.
- A vehicle built before this choice is left-seated, and that is fixed like any other. It cannot name another side, as
  we had first let it do.
- A cycle has no seat side. The designer offers none, and a build leaves its side blank.

**Confirmed by Sacha, December 25, 2026.** A trike has the choice: page 54 armors it like a car, on six sides, so its
driver sits inside a body rather than astride. A sidecar has no driver, so it has no seat side.

Saved worlds load as before: one new design field, blank (which means left) by default, and two new fields in the build
record. Nothing is migrated. Tests: `tests/driver-side.test.mjs` and `tests/refit-followups.test.mjs`.

## Small targets and hazards in a shot (Classic 2014 pp. 15, 26-28; issue #34)

Read from the page images. **Sacha's rulings, December 25, 2026,** on questions the rules check raised in its firing group.

**Head up behind cover (p. 27): -6.** Someone wholly behind solid cover with their head up to fire is shot at at -6 in
all: the pedestrian's -3 and 3 more for the GM's "peeking" mark, which was 2. Lying down or standing makes no
difference. A melee strike is not a shot and keeps its -2.

**A hazard costs the shot its difficulty (pp. 27-28).** A hazard the vehicle meets comes off every shot fired from it
later in the same phase, as a maneuver's difficulty already did. This covers vehicle, hand and tripod weapons, area
sweeps, grenades thrown or launched from aboard, and searchlights. The report shows it as `hazard`.
- The difficulty is the one the control roll used: road conditions add to it and heavy-duty shock absorbers take from it.
- Debris, obstacles, curbs, collisions, tire losses, jump landings and a hazard the GM enters all count.
- Damage from the phase's own fire doesn't: page 25 applies all of a phase's fire together at its end, after the shots.
- *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases:* two hazards in one phase add up, and a hazard adds to a maneuver, since page 26 makes
  all the modifiers cumulative. As for maneuvers, it counts for everyone firing from the vehicle, not only the driver.

**A cycle's rider as a target (p. 27): -3, from the side only.** The attack forms for vehicle, hand and tripod weapons
have a "Cycle rider" target part. It needs the cycle's left or right facing with the firer in that side's arc. The cycle's size (-2 from the side)
counts too, as in the page's own example of a cycle's tire.
- A hit strikes the rider with no roll on the side table (p. 26). What is left over can still reach a sidecar on the
  far side, and the hit is a hazard for the cycle by its damage, as when the table picks the driver.
- A shot at the rider isn't split with a sidecar on the near side, as one at a tire isn't.
- *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases:* a rider is a person, so a hand weapon does its full damage even if it can't hurt a
  vehicle, and the automatic hit on a parked vehicle at point-blank range doesn't apply. Antipersonnel rounds don't
  double, since that is for people on foot. A trike has no rider to aim at: its driver sits inside.
- A lamppost (-6) and a building (+10) wait for the buildings work.

Saved worlds load as before. A vehicle's turn state gains a `hazard` note with its phase, and it means nothing in any
other phase. Rules: `module/rules/handling.mjs`, `module/rules/pedestrians.mjs` and `module/rules/combat.mjs`.
Tests: `tests/shot-rulings.test.mjs`.

## Where a line of fire starts and ends (Classic 2014 p. 25; issue #34)

Read from the page image. **Sacha's ruling, December 25, 2026:** follow the book. Until then every line ran from the
middle of the firing counter to the middle of the target's.

**Start.** A turret weapon fires from the middle of its counter. Any other vehicle weapon fires from the middle of the
side it is mounted on. On a long vehicle each half of a side has its own middle (Compendium 1990 pp. 59, 64). A hand or
tripod weapon fired from aboard starts at the side it is fired through. A cycle's driver and a person on foot fire from
their own middle.

**End.** Any part of the target's counter that is in the weapon's arc and that nothing hides. The system tries the
target's middle first, then points a quarter inch apart or less over the whole counter, corners included, the nearest to the middle
first. The first free line is the shot. A line that costs something (firing over a lower vehicle at -2, or beyond the
weapon's range) is used only when no other is free. A target is refused only when every part is.

- The range, the clouds crossed, walls, a miss that carries on, a burst's place and a flamethrower's smoke all follow
  this line. A front weapon's range is therefore half an inch shorter on a car than before.
- The arc is still drawn from the middle of the firing counter, as the page's picture has it. Which side of the target
  is struck, and the -2 for a side out of its arc, still go by the two middles.
- An unaimed shot runs straight out from the middle of the weapon's side and strikes what it meets there. Automatic
  projected spikes land at their set distance from that side.
- A guided missile starts from the weapon's side. In flight it keeps one line, to the target's middle.
- Launched grenades start at the launcher's side too. Thrown grenades and searchlights are not weapons on a side and
  keep the counter's middle, and so does automatic targeting's watch distance (Compendium 1990 p. 87). *Decided December 25, 2026, under Sacha's standing instruction
  to follow our recommendation on edge cases.*
- *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases:* the range ends at the point aimed at, so usually the target's middle. The page does
  not say which part of the target to measure to.

Nothing saved changes. Rules: `module/rules/line-of-fire.mjs` and `module/rules/shot-conditions.mjs`.
Tests: `tests/line-of-fire.test.mjs`.

## A missed shot at the ground (Classic 2014 pp. 27, 34-35; issue #34)

Read from the page images. **Sacha's ruling, December 25, 2026:** it strays as a grenade does. Until then it landed
nowhere.

Projected spikes that miss their square, aimed or automatic, roll on the grenade direction and distance tables, with a
separate distance roll for each way they are off. The spike counter goes where they land. How far depends on how much
the roll missed by. The grenade limits hold: never behind the weapon, and two squares at most for a square under an
inch away.

- A natural 2 always misses. It strays by the table's row for a miss by one when its total would have been enough.
- The oil and paint bag launchers and the mine thrower keep their own printed rule for a miss (Compendium 1990 p. 77):
  nothing is laid.
- *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases:* the page speaks of ground near an enemy; the system strays every missed ground shot.
  Spikes that would come down off the scene, or with a wall, a vehicle or a person in the way, leave no counter.
- Burst weapons aimed at the ground: see the next section.

Rules: `module/rules/grenades.mjs`. Tests: `tests/ground-scatter.test.mjs`.

## A burst weapon aimed at the ground (Classic 2014 pp. 27-28, 34-35; issue #574)

Read from the page images. Page 27 lets a firer aim a burst weapon at the ground, to reach people near a point with
its burst, and gives that shot the ground's bonus. A miss lands by the grenade scatter rules. Page 28 gives the burst
itself: one die to each person on foot in the burst radius who is not behind an intact wall or vehicle, and nothing
to walls or vehicles.

- A weapon with a burst radius (rockets, recoilless rifles, cannon and the like) may be aimed at a ground square on
  the scene. It takes the same modifiers as any ground shot: +4 for the ground, +1 because the point does not move,
  and the firer's own.
- A hit bursts on the square. Who it reaches, and who is under cover, is worked out with the shot, by the same rules
  as a burst on a vehicle it hits.
- A miss strays by the grenade direction and distance tables, as projected spikes do (previous section), and bursts
  where it comes down. A shot past the weapon's range reaches nothing.
- Each rocket of a pod that is aimed at the ground is rolled for, and bursts, by itself.

**Decisions.** *Decided December 26, 2026, under Sacha's standing instruction to follow our recommendation on edge cases and to prefer automatic resolution.*

- A shot that strays into a wall, a vehicle or a person on foot on its line from the weapon goes off against the first
  of them, a hair short of it on the firer's side, and bursts there. What it ran into takes no damage of its own: the
  roll missed, and the burst does nothing to walls or vehicles. A person it runs into is in reach of the burst.
- A shot that strays off the scene still bursts where it lands. It reaches anyone on the scene within its radius;
  nobody is kept off the scene to reach. (A grenade that lands off the scene is left to the GM; this is a shot whose
  burst the system can work out.)
- A gun firing explosive rounds is not a burst weapon (Compendium 1990 p. 80: the round bursts, the gun does not),
  so it is not aimed at the ground. Neither is a custom burst weapon with no burst radius set.
- A guided missile is fired at a vehicle only, as decided in its own section. A laser-guided rocket is not aimed at
  the ground either: it needs its guiding beam on a target, and a bare square cannot be lit.
- Incendiary warheads burst on the ground as any other warhead: their fire modifier counts only on a vehicle they
  hit. Nothing is left burning on the square.
- Who the burst reaches is judged at the firer's own level and ground height, as for any ground shot. A square on
  another level, such as the road under a bridge, is not told apart.
- The page also lets a burst be aimed in front of a vehicle with both vehicles' speed modifiers. The target vehicle's
  speed is not counted for a ground square: the free modifier can carry it, as the rules check (#34) noted.

Code: `aimShot`, `strike`, `strayStop` and `resolveShot` in `module/services/gameplay.mjs`. Tests:
`tests/ground-burst.test.mjs`.

## A sidecar's top armor (Classic 2014 p. 52; issue #34)

Page 52 likens a sidecar to a small car without a top, and its next sentence gives it armor in all six of the normal
places. **Sacha's ruling, December 25, 2026:** six places, top included, as built. No code change.

## Light-reactive tinted windows (Compendium, second edition, 1990, p. 92; issue #27)

Read from the page image. Hidden in a world until its GM allows the publication. Name ours.

| Key | Our name | Price | Weight | Space | Page |
| --- | --- | --- | --- | --- | --- |
| `tintedWindows` | Light-reactive tinted windows | $500 | none | none | 92 |

**The rule.** A searchlight has its full effect on the vehicle in the first turn its light falls there. From the
next turn the windows are dark and the occupants ignore the light: they are not blinded, so their fire does not
take the blinded penalty and the driver's maneuvers are not harder. The windows stay dark until five turns after
the last light. While they are dark, the occupants' own penalty for firing at night is 1 worse
(`windowsPolarized`, `searchlightVisibility` in `module/rules/searchlights.mjs`; `tintPolarized`,
`searchlightConditions`, `crewBlinded` in `module/services/searchlights.mjs`).

**How it is stored.** Nothing new is written to the vehicle with the windows. A light already saves one record
each turn it is used. That record now also lists the runs of light that still count, one for each target: the turn
the run began and the last turn a light reached the target (`runs`; `runsToRecord`). A light that misses, or turns
to another target, carries the earlier runs on in its new record, so none is lost. The windows' state is read from
the lights' last records (`lightRuns`, `lightExposure`). The list joins the record's digest only when present, so
records saved before it stay valid; such a record tells of its own target only.

**Readings.** *Decided December 25, 2026, under Sacha's standing instruction to follow our recommendation on edge cases.*

1. Any light that reaches the vehicle darkens the windows, a tracking light as much as a blinding one. The page
   says "exposure" without naming the blinding use.
2. A vehicle lit by a searchlight is still lit for those shooting at it: the windows help only the occupants.
3. The extra 1 at night applies only where the occupants' shot has a night penalty left. A target that is itself
   lit by a searchlight or an illumination shell draws none, so there is nothing to make worse. Automatic fire is
   not the crew's and is exempt, as it is from blinding.
4. The five turns are counted from the last turn a light reached the vehicle, so the windows are dark through the
   fifth turn after it and clear in the sixth. Light within those turns continues the run and never blinds.
5. Any vehicle may have them, cycles included; the page names no body. They have 1 DP, as other gear with none
   printed, and do nothing packed as cargo or fitted to a sidecar.
6. They protect the occupants from searchlights only. Flash grenades and other blinding are unchanged.

Tests: `tests/tinted-windows.test.mjs`.

## Awards after a fight: kills, skill points and prestige (Classic 2014 pp. 38-39, 41-43; issue #590)

Read from the page images. `module/rules/fight-awards.mjs` works out the awards from the facts of a finished fight.
The encounter keeps those facts as it goes, and the GM checks and records the result in one step (both below).

**When a vehicle is beaten.** It can neither move nor fire, it gives up, or its crew abandons it. One that can still do
either is not beaten, and neither is one that gets away. The people in it need not be hurt. Putting down someone on
foot is not a kill.

**Skill points.** Driving in combat and living through it: 1 toward that vehicle's skill, and 1 more for each vehicle
beaten. Being in control of a weapon: 1 toward Gunnery, and 1 for each kill with it, so a driver who fires gets both. On
foot: 1 general point for going into combat, 1 in the skill used for each pedestrian downed, 5 for a vehicle. Hand
weapons fired from a vehicle earn none.

**General points.** Arena event: 3 for its winner, 1 for surviving it. Road fight won: 1, or 2 against more opponents
than your own side had. A vehicle knocked out so that it can be salvaged: 1. Bravery, a rescue, an unusual tactic,
escaping an ambush and a finished mission are the table's to judge, so the GM adds them.

**Prestige.** An arena fight always counts. A road fight counts on 2 chances in 6, which the GM may change for the
place; otherwise nobody in it gains or loses any.

| What happened | Prestige |
| --- | --- |
| Entered combat | +1 |
| Won | +2 |
| Each vehicle beaten | +2 |
| It carried someone with prestige 15 to 20, or over 20 | +1, or +2 |
| Attacked with hand weapons outside a vehicle | +1 |
| Own vehicle beaten: unhurt, or injured | -1, or -2 |
| Left a vehicle that could still move and fire | -1 |
| Left the arena in one that could do both | -1 |
| Died: heroic, ordinary, mundane, cowardly | -1, -2, -3, -5 |
| Fifth confirmed kill, tenth confirmed kill | +5, +10 |
| The table's vote | up to +3 |

**Decided under Sacha's standing instruction of 2026-12-25** (take the recommendation on edge cases):
1. A kill goes to the last foe whose attack struck the vehicle before it was beaten. A crash or a surrender with no
   such attack is a loss for its crew and a kill for nobody.
2. A foe is anyone on another side. A fighter with no side is a side of its own. Attacks on your own side are neither
   combat nor kills.
3. Combat takes an attack, whether it hits or not. Attacking a foe or being attacked by one is enough.
4. A side wins when it is the only one that still has someone in the fight. Its living members who did not leave all
   win, a member whose own vehicle was beaten included.
5. The arena's 3 for winning takes the place of its 1 for surviving. They are not added together. The same holds for
   the road fight's 2 and 1.
6. Everyone in a vehicle shares its prestige, gains and losses alike, and its kills count toward each one's ace. The
   crew is the one aboard when the credited attack was made.
7. Beating a vehicle on foot earns the same prestige as beating it from a vehicle.
8. The bonus for a famous foe goes by the highest prestige aboard when the credited attack struck, once for each vehicle.
9. Someone who dies earns no skill points. Their prestige still counts, with the loss for the death; the loss for the
   vehicle is not added to it. A death is an ordinary one unless the GM says otherwise.
   Someone who was in two vehicles that were beaten bears the loss of each.
10. Getting out of a vehicle and fighting on is not going into combat on foot. The +1 for hand weapons still applies.
    Someone who got out is still in the fight; someone who got back in stands or falls with the vehicle. With no side of
    their own, people keep the side of the vehicle they came in, also when another one picks them up.

Tests: `tests/fight-awards.test.mjs`.

**How the facts are kept during a fight** (`module/rules/fight-record.mjs`, `module/services/fight-record.mjs`). The
encounter carries a record, `fight`, that is worked out again inside each save of the encounter; no command edits it.
Its `now` part lists the vehicles and people, who has attacked whom, who made each queued hit, the last foe to strike
each one, and who was put out and by whom. When the encounter ends, the facts of a fight with at least one attack
between foes go into `fight.reports`, and the next encounter keeps them. The encounter is a world setting without a
schema, so nothing is migrated; one already running when this version loads is recorded from then on. A dropped field
carries `by`, who laid it.

11. Sides are the counters' dispositions, once both friendly and hostile counters take part. When they are all alike,
    everyone is on their own, as in an arena. Sides count from when a counter of the other side joins.
12. A vehicle can move with a working, supplied power unit, wheels to stand on, and someone aboard awake. It can fire
    with a loaded, working weapon and someone awake to use it, or a weapon that fires itself. For one that cannot
    move, weapons that only drop things behind it do not count.
13. Mines, oil and other fields strike for whoever laid them. A collision is a strike by each on the other. Fire and
    crashes go to the last foe that struck. A hit on someone aboard is also a strike on their vehicle, since a vehicle
    whose crew is out can neither move nor fire. A hit the GM drops from the queue strikes nobody.
14. Someone who gets back into the vehicle has not left it, and one that is working again is no longer beaten.

Tests: `tests/fight-record.test.mjs`.

**Recording the awards** (`module/rules/fight-proposal.mjs`, `module/services/fight-awards.mjs`,
`module/sheets/fight-awards-window.mjs`). Ending an encounter with a fight in it opens the GM's window. It shows each
award with its reason. The GM can change the kind of fight, whether it was seen, the sides, how each vehicle or person
came out and who gets the credit, and the awards follow. Single awards can be left out, and the ones only the table can
judge added. One button writes every world character in one batch, each with a campaign entry that names the fight; then
the report is removed. A repeat after a failed save skips whoever has that entry. Confirmed kills are counted from the
campaign entries, so characters need no new field.

15. A scene with arena walls is an arena; any other fight is a road fight unless the GM says otherwise.
16. The TV crew roll is made once, as the encounter ends, and kept. The GM may change the chance or the answer, not the
    roll.
17. A vehicle the GM marks as having surrendered goes to the last foe that struck it, unless the GM names another.
18. Kills from before the game kept count are entered by the GM. They count toward an ace but bring no prestige.
19. A confirmed kill needs a fight that counts for prestige.
20. The last ten unrecorded fights are kept.

Tests: `tests/fight-proposal.test.mjs`.

## A vehicle and the field it has just laid (Compendium, second edition, 1990, pp. 79 and 85; issue #27)

Found live on #186: a parked car that laid a flame cloud flush behind itself lost 3 on every facing and tire when
the cloud lit, and one that laid burning oil lost 2 from its underbody.

**What the pages say.** Read from the page images. The flame cloud and burning oil entries (p. 79) say what the
field does to vehicles in it or passing through it and name no exception for the vehicle that laid it. The
discharger entry (p. 85) says a dropped-weapon discharger may affect the vehicle that fires it unless it is mounted
on a side or the back. So a drop from the rear or a side is meant to lie clear of its own vehicle, and one from the
front, top or underbody is not.

**Sacha's ruling, December 25, 2026.** The vehicle that lays a field is not touched by it at the moment it is laid,
but is if it later moves into it.

**The rule.** A field laid from the rear, the left or the right names the vehicle that laid it (`laidBy` on the
field's record; `laidClearRecord`, `layerSpared` in `module/rules/hazards.mjs`). While it is named, the field does
nothing to that vehicle: no hazard, no fire, no damage, and no share in a bursting smoke cloud's burst. A field so
laid lies flush against the vehicle's counter. The name is removed the first time the counter is clear of the field
or has moved into it, in either case by more than a fiftieth of an inch (`LAID_FLUSH_INSET`; `processZones` in
`module/services/gameplay.mjs`). A move into the field is a contact like any other and takes the field's effect at
once; so is a contact made after getting clear earlier in the same move. From then on the field treats the vehicle
as any other.

**Readings, decided under Sacha's standing instruction of December 25, 2026.**
1. "Moves into it" is read as the counter coming to overlap the field, or touching it again after having been clear
   of it. A vehicle that stays flush against its own field, such as one parked where it laid it, stays untouched.
   Reversing into the field, or across it, is moving into it.
2. A weapon on the front that is fired while reversing drops behind the direction of travel and counts as a rear
   drop, as it already does for where the field lands.
3. A drop from the front, the top or the underbody is not protected: p. 85 says it may affect its own vehicle.
4. Mines and spikes are unchanged. They already record the vehicle that laid them and never go off under it.
5. Counters thrown or fired to a point (the mine thrower, cloud streamers, grenades) are unchanged: they are aimed,
   not laid beside the vehicle.
6. People on foot are unchanged; only the vehicle that laid the field is protected.
7. If the removal of the name cannot be saved, the GM is told. What that move met still happens; afterwards the
   field spares the vehicle again while it lies flush against it.
8. What a terrain stop keeps the vehicle from reaching in a move does not count.
9. Oil or ice the vehicle lies flush against is not under it: it adds nothing to a maneuver or hazard made from
   there (`oilAt`, `iceAt`; the `flush` mark on a planned move, `module/rules/move-plan.mjs`). It counts once the counter
   is in the field.
10. Where the removal of the name could not be saved and the vehicle stays in its field, a burn already recorded is
   repeated at the usual interval, not at every check.

**Saved worlds.** Fields already on a scene carry no name and behave as before.

Tests: `tests/own-field.test.mjs`.

## Optional road-atlas terrain Regions (issue #311)

None of the rules below is in Classic (2014). They sit behind a single optional publication setting,
`Road Atlases (1987–1989)` (`publication-road-atlases`, off by default). While it is off, the terrain form refuses
saving new road-atlas tags and any already-saved tags have no gameplay effect. Every figure below was rechecked
against the scanned source pages in the external library on 2026-12-26.

- **Dense wet woods (`woods`, Road Atlas 3, p. 46).** Vehicles are held to 20 mph (entering at over 20 mph is refused
  in movement planning, and powered top speed inside woods is capped at 20 mph). Pedestrians stepping into woods move
  at half speed (except through rubble, which already keeps its own 1-square/turn pace). Direct-fire lines of fire
  (vehicular, tripod, and personal) inside woods use -1 per full inch instead of -1 per 4 inches (point-blank +4
  applies only if wholly inside at under 1 inch with no perimeter crossing); firing across a tree-line perimeter applies
  an immediate -1 per crossing and restarts range measurement from the line (-1 per 4 inches outside, -1 per inch
  inside). Area sweeps, grenades, and flares do not use vegetation range splits.
- **Light brush (`brush`, Road Atlas 6, p. 46).** No effect on movement. Every full inch of brush along a direct-fire
  line of fire gives -1 to hit, ignored when the firer has working radar, infrared sight, or worn infrared goggles.
  Lasers (vehicular, tripod, or personal) cannot fire through light brush.
- **Road hole (`hole`, Road Atlas 1, p. 25).** Checked chronologically in path order after every full inch of grounded
  vehicle movement (or at the end of a shorter move) over a hole Region. The counter's quarter-inch squares overlapping
  the hole's interior are counted (`holeOverlapSquares`), and 1d6 is rolled: a roll strictly lower than the count drops
  the vehicle in (over 6 squares covered falls in automatically). Falling halts movement at that pose so later hazards
  beyond it do not trigger, and the GM resolves the drop.
- **Pool or pit edge (`pit`, Road Atlas 4, p. 50).** Exact counter-to-polygon area overlap is sampled continuously along
  grounded vehicle movement (`pitOverlapFraction`, Sutherland-Hodgman clipping against the counter rectangle) and
  resolved in path order. An immediate D1 Control Roll fires at the first sample after the start with positive overlap
  at or below 50% (plunging in and halting on failure), and an automatic fall fires at the first sample exceeding 50%
  overlap (if the vehicle started overlapping and remains overlapping on the move, it is checked again until clear).
  When Road Atlases is allowed, both `hole` and `pit` are refused when walking a cycle.
- **Shootable ceiling (`ceiling`, Road Atlas 3, p. 48).** Overhead Regions are passive to ground movement. The
  `shootCeiling` command lets a direct-fire vehicle weapon shoot a 1-inch square inside a ceiling Region at +5 to hit,
  enforcing walls, smoke/paint/gas clouds, vegetation (brush laser block and woods/brush penalties), and night/vision
  modifiers (overhead shots clear ground counters below). A single attack dealing at least the Region's DP threshold
  (default 5 DP) collapses debris for 1d6 damage queued onto every non-destroyed vehicle's top armor and every non-safe
  exposed pedestrian overlapping that 1-inch square; the Region itself stays until the GM edits or removes it.
- **Steep slope sideways check (`slope.steepSideways`, Road Atlas 4, p. 48).** An optional checkbox (off by default)
  on the existing `slope` Region. When enabled and both Dueltrack and Road Atlases are allowed, a grounded vehicle that
  reaches its end pose on that slope (without halting earlier) while turned more than 15 degrees away from straight up
  or down makes an immediate Crash Table 1 roll.
- **Declined from the road-atlas terrain list (`docs/guide-atlas-audit.md`).** Atlas 4 p. 48's arena-specific downhill
  rolling damage table is declined because it replaces Classic roll damage for a single arena.

Pure rules: `module/rules/atlas-terrain.mjs`, `module/rules/slope.mjs`. Service: `module/services/atlas-terrain.mjs`.
Tests: `tests/atlas-terrain.test.mjs`.

## Optional road-atlas scenario tools (issue #311)

All four GM scenario tools below sit behind the same optional `Road Atlases (1987–1989)` publication setting
(`publication-road-atlases`, off by default), are GM-only, and are completely inactive during encounters unless
started explicitly by the GM. Every numeric table was verified against the scanned source pages in the external
library on 2026-12-26; all names, civilian vehicle presets, and SVG road tiles are original to this project.

- **Endless road and oncoming traffic generator (`atlasRoadSection`, Road Atlas 2, p. 27).** Rolls 2d6 for the next
  road section (`2–3` sharp right, `4–5` right, `6–8` straight, `9–10` left, `11–12` sharp left), referencing five
  original geometric SVG road-section tiles (`assets/road-straight.svg`, `assets/road-right.svg`,
  `assets/road-sharp-right.svg`, `assets/road-left.svg`, `assets/road-sharp-left.svg`, recorded in `assets/SOURCES.md`).
  Unless `withTraffic: false`, also rolls 2d6 for oncoming traffic (`2–9` none, `10` = 1 vehicle, `11` = 2 vehicles,
  `12` = 3 vehicles) and 1d6 per oncoming vehicle (`1` compact, `2` midsize, `3` luxury, `4` van, `5` pickup,
  `6` tractor-trailer rig) using original unarmed civilian presets (`CIVILIAN_TRAFFIC_PRESETS`).
- **Reinforcement clock (`reinforcementClock`, Road Atlas 6, p. 46).** Defaults to the printed cadence: starting 30
  turns (30 seconds) after the alarm, rolls 2d6 every 10 turns, adding `+1` per 10 turns elapsed since the alarm, and
  arrives on `15+` (e.g., 30s -> `+3`, 40s -> `+4`, 120s -> `+12`). Configurable `delayTurns`, `intervalTurns`,
  `bonusStepTurns`, and `target` parameters also cover the faster Atlas 6 p. 47 variant (every turn, `+1` per 5 turns,
  arrives on `10+`). When active, checks run automatically and idempotently at due turn starts during `advancePhase`,
  with manual `check`, `status`, and `stop` commands for the GM.
- **Uncontrolled / bystander drivers (`bystanderDriver`, Road Atlas 4, p. 53).** *Edge-case reading (decided
  2026-12-26 under Sacha's standing instruction):* the printed text misprints "one die" for a 2–12 table, so 2d6 is
  rolled: `2–4` accelerate `+2.5 mph` (same direction, capped by the vehicle's top speed), `5–6` swerve right (same
  speed), `7` brake `-10 mph` (same direction, floored at 0 mph), `8–9` swerve left (same speed), `10–11` continue
  unchanged, `12` crew abandons vehicle (`turnState.bystanderAbandoned = true`, vehicle coasts uncontrolled).
- **Optional event scoreboard (`eventScoreboard`, Road Atlas 1, p. 21; Road Atlas 3, p. 46).** Supports `joust`,
  `tag`, and `custom` modes (absent/off by default).
  - **Jousting (`mode: "joust"`, Atlas 1, p. 21):** `+50` kill, `+30` accepted surrender, `-2` leaving map/lane
    boundaries, `-10` divider breach.
  - **Tag (`mode: "tag"`, Atlas 3, p. 46):** Tracks the `"it"` participant. Damaging `"it"` with a weapon or hazard hit
    from another participant transfers the `"it"` mark automatically when the hit resolves in `resolveQueueHead` (self-
    damage and 0-damage armor-absorbed pedestrian hits do not transfer the mark). Calling `operation: "exit"` for the
    participant currently marked `"it"` records them as the winner and ends the scoreboard.
- **Declined from the road-atlas scenario list (`docs/guide-atlas-audit.md`).** Atlas 4 pp. 49–50's two-team batting
  match is explicitly declined as too specialized.

Pure rules: `module/rules/atlas-scenarios.mjs`. Service: `module/services/atlas-scenarios.mjs`.
Tests: `tests/atlas-scenarios.test.mjs`.

## Hollow-point ammunition and folding stock (Compendium, second edition, 1990, p. 46; issue #27)

Hidden in a world until its GM allows the Compendium (`compendium-2e-1990`). Numbers read from the scanned page image
(`047.png`).

- **Hollow-point ammunition (`hollowPoint`).** Available for the five hand weapons listed on p. 46: light pistol,
  heavy pistol, submachine gun, rifle and assault rifle (`lightPistolHollowPoint`, `heavyPistolHollowPoint`,
  `smgHollowPoint`, `rifleHollowPoint`, `assaultRifleHollowPoint`). Each costs twice the regular shot price ($2, $2,
  $24, $2 and $30 per round) and adds +1 damage against pedestrians and tires (`personalDamage` in
  `module/rules/personal-equipment.mjs`). Clips, refills, holsters, bayonets, folding stocks and bulk ammunition box
  weights follow `baseProfile` (`module/rules/personal-rounds.mjs`).
  - *Decided* under Sacha's standing instruction: like antipersonnel rounds, the pedestrian +1 bonus does not apply to
    an exposed cycle rider (tires and on-foot pedestrians get +1; vehicle body armor is unchanged).
- **Folding stock (`foldingStock`, `stockFolded`).** Costs $10, fitted between encounters (`setupFoldingStock`,
  `buyFoldingStock`) on pistols (`lightPistol`, `heavyPistol`, `machinePistol`, `gaussPistol`) and long arms
  (`rifle`, `antiVehicleRifle`, `heavyAntiVehicleRifle`, `assaultRifle`, `laserRifle`, `gaussRifle`, `shotgun`,
  `doubleShotgun`, `smg`, plus their ammunition variants via `baseProfile`). Refused for other hand weapons (such as
  derringers, grenade launchers, single-shot launchers and melee blades).
  - *Decided* under Sacha's standing instruction:
    - Pistols start unfolded when fitted (+1 GE, +1 to hit when unfolded; folding drops back to base GE and 0 to hit).
      A pistol with an unfolded stock cannot be holstered in a battle vest until folded.
    - Long arms start folded when fitted (-1 GE, -1 to hit when folded; unfolding returns to base GE and 0 to hit).
    - Folding or unfolding (`toggleFoldingStock`) is free between encounters and spends the character's firing action
      during an encounter (and is gated by `WEAPON_ACTIONS` so carrying an obstacle or taking cover in a bunker blocks
      it). Unfolding is refused if the +1 GE would exceed the character's carrying limit.

Pure rules: `module/rules/personal-rounds.mjs`, `module/rules/folding-stock.mjs`. Service:
`module/services/folding-stock.mjs`. Tests: `tests/hollow-point-folding-stock.test.mjs`.
