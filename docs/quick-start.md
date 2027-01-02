# Quick start

In a new Foundry v14 world, Ballistic Asphalt defaults to **Original (Deluxe 1985)**
with ten phases per turn. Choose **Classic (2014)** for five phases per turn.
Depending on the ruleset and enabled publications, you can use
cars, cycles, trikes, racing vehicles, ten-wheel trucks, buses,
tractor-trailers, car trailers, boats, personal watercraft, hovercraft and helicopters.
Keep your rules reference handy for GM rulings.

For a first game, follow the practice steps below. For your own encounter, the
**Sample Library** has 25 drivers per ruleset, 49 Deluxe and 56 Classic vehicles
(50 drivers and 105 vehicles in total), and 70 shared battlemaps. Look for
**Sample Characters** and **Sample Cars** in Actors and **Sample Maps** in Scenes.

In the **Tactical Workbench**, open the Driver Hub for your character and the
Vehicle Blueprint and Equipment Catalogue to outfit a vehicle. Select a counter
to use the Tactical Bar. Check the canvas gizmos before committing a move and
use the side-elevation view to see changes in height.

## Before moving

Ordinary vehicle movement now checks Foundry's native wall/bounds constraints
before spending allowance. This path requires the Token's scene to be viewed and
uses the standard native `walk` action. Annotation Regions are allowed when they
have no behaviors, attachments or restrictions. Other Region configurations,
movement history/pending movement, started core combat involving this Token and
unsupported Token configuration stop the action for GM review. System Drawing
hazards remain supported. Shorten a constrained move or review the Token/scene
setup before trying again.

For ordinary collisions, a GM can use **Ordinary collision mass → Record new
departure mass** between encounters to save a confirmed mass in whole pounds.
It carries across encounters until explicitly replaced. The legacy estimate
assumes full magazines; see [the departure-mass contract](trip-mass.md) for load,
saved-data and vault boundaries.

## Start a practice encounter

1. Create a disposable Foundry world using Ballistic Asphalt.
2. Open Game Settings → Configure Settings → Ballistic Asphalt → Create practice
   scene. The menu adds two original cars, two drivers and an empty arena.
3. Open the **Tactical Bar** and select **Start scene encounter**. Open the bar
   with its car button in the scene controls, with Alt+T, or with **Open the
   Tactical Bar** on a vehicle sheet. It opens for everyone when an encounter
   starts, unless a player turned that off. The rest of the encounter is played
   from the bar: it follows the counter you select. An active GM resolves shared gameplay
   commands. All participating vehicles need a driver.
   The encounter runs on the scene the GM was viewing when it started: until it
   ends, commands act only through counters on that scene. While the GM views
   another scene, commands wait (they are refused with that reason) because
   walls, counters and movement are checked on the GM's view; phase ends still
   resolve on the encounter's scene.
4. At the start of a phase, use **Speed** to set a new speed if desired. A
   vehicle can change speed once per turn. Resolve faster vehicles' movement first. At equal speeds the
   driver with the better reflex roll moves first, or uses **Let others go
   first** in the bar's **Move** tray. If hard braking causes a crash, use
   **Resolve forced state** as that phase's movement.
   **Firing arc** beside a weapon in the **Fire** tray shows where that weapon may
   fire, on your map only, and describes it in words. Only the vehicle's owner and
   the GM can see it. It is a preview: the attack itself checks arc and range. It
   goes away when you close the tray or change weapon, counter, scene or phase step.
5. Select an owned token and open **Move**. Choose a maneuver and distance, then
   use **Preview on map** and commit the move. Rotation zero faces the top of the map;
   positive turn/drift values go right. Fractional movement remains straight,
   except for a pivot at 5 mph.
   While **Move** is open, handles around your counter do the same on the map:
   drag **Straight** or a **Bend**, or press **Skid** to step through its lengths.
   They only set the bar's fields and preview; you still commit in the bar. Escape
   gives up a drag. Zoomed out, or beside another counter, they shrink to one chevron
   and then to a label.
   To do without them, turn off **Movement handles on the map** in the system's settings.
   Near a ramp, slope, ditch, water, climb, ceiling or drop, and while the counter
   is off the ground, the bar shows a small **Side view** with the same facts in
   words. A player is shown a drop only once their vehicle is over it. **Hide side
   view** puts it away until something else calls for it.
   Controlled skids add a quarter-inch-step distance to a bend or swerve; use
   **Resolve forced state** to perform the skid on the next movement phase.
6. After movement, target the opposing token using Foundry's target tool. Open
   **Fire**, choose the firer, exposed facing and target part, then fire.
7. The GM uses **Resolve damage & next phase** in the bar after movement is complete. Attacks
   declared in that phase resolve together; a target may return fire before its
   pending damage is applied. Use **Waive movement** in the **Move** tray for adjudicated
   exceptions rather than bypassing the phase budget.
8. Repeat through the last phase of the turn. Automatic fire and fire effects are processed at
   the turn boundary, then handling recovers as the next turn begins. End the
   encounter from the bar's **GM Queue** after pending attacks have resolved.

Hazards, falls, ramps, boarding, melee, equipment switches, fixed-obstacle, ditch and
rubble collisions, and the GM damage tool are still on the vehicle and character
sheets.

## Design a vehicle

Create a vehicle Actor and a driver Actor. In the vehicle sheet, choose body,
chassis, suspension, plant, tires and armor type. Set **Maximum** plastic armor
and **Metal installed** on each facing. Assign the driver, any gunners and
passengers. Choose which side the driver sits on; it is fixed at the first build and
has no effect in play. Add preset equipment or drag your own weapon/component Items onto
the vehicle. Open each installed Item to set its mount and resource values.

The designer counts fully loaded ammunition, crew, armor, equipment, mounting
limits, cargo, power, space, weight and budget. Its totals and problems follow the
fields as you edit them, and each problem has a button that goes to the field that can
fix it. **Initialize / update design**
initializes a new vehicle or recalculates an existing design while preserving
damage, ammunition, power and fire state. Updates are available between
encounters. Keep one power unit component; its construction cost and weight are
already counted by the selected plant.

Use the equipment search and type filter to narrow installation choices. The
personal equipment, tripod weapon and character skill lists have a search box
too. Typing a rulebook term or design abbreviation (such as "RR") also finds the
entry in the search box, and equipment lists show the book and page after each
name.
The GM's **Campaign service** panel resolves repairs, one-time jury rigs and
component salvage between encounters. Choose a mechanic, tools and installed
target. Successful armor work restores up to three points; component work restores
one. Failed attempts still consume the recorded service interval. Salvaged
components retain their saved state in the vehicle's service inventory. Destroyed
components require replacement or a permitted jury rig; tires and computers cannot
be repaired. Mechanic level -1 represents an untrained character.

Each reload uses the selected magazine and pays for its missing rounds from
**Campaign service funds**. The GM adds those funds on the vehicle with the
Campaign service funds adjustment (amount and reason) before servicing it.
Use each weapon row to add empty magazines or a selector. Magazine selection
does not consume a firing action; a selector is required to leave a nonempty
feed. Program the next feed before combat to choose the automatic continuation
order. Empty feeds continue into another loaded magazine. Magazine space is
always charged inside the vehicle, including turret installations.

For a spent disposable launcher, choose **Replace spent launcher**. The first
successful attempt removes it and pays for a replacement. The next attempt
installs the paid unit; failures retain that unit in the pending-installation
record. Each stage uses its own service interval. This operation does not
replenish the vehicle's other weapons or repair unrelated damage.

Tires also require removal before replacement. Select a tire position and
**Salvage tire**, then fit a paid matching new tire or select a compatible saved
tire with **Install selected salvaged part** and its destination tire number.
Removed tires stay removed when updating the design. Saved weapons and other
supported components retain their condition and ammunition when installed;
failed attempts leave them in inventory. Use **Transfer selected salvage** to
move a saved part to another owned vehicle's service inventory before installing it.

Fixed weapon mounts are `front`, `rear`, `left`, or `right`. Use `turret` only
with an installed rotating mount of sufficient capacity. Equipment normally uses
location `equipment`; cargo uses `cargo`; a power unit may use `frontPlant` or
`rearPlant`. Custom weapons accept a number or `Nd6` formula with an optional
integer modifier, such as `2d6+1`. All descriptive notes are user-authored.

Give identical weapons on the same mount the same nonempty **Linked fire group**
to fire them with one crew action. A link adds $50 to construction. Each gun rolls
and spends ammunition separately. Automatic fire is toggled from the equipment
row during an encounter and costs a crew action. Fixed guns fire at turn end;
automatic dispensers place a marker during movement phases.

Install an aiming processor or neural interface, then use **Assign aiming aid**
on its equipment row between encounters. Choose the crew member and, for a
type-limited processor or neural interface, the weapon. Station processors follow
that crew position; type-limited aids also require the chosen person, weapon type
and mount. Neural interfaces aid the particular selected weapon. Other weapons
fired with it through a link do not get that bonus. Bonuses do not
stack and automatic fire receives none. Plant loss destroys dependent processors
and suppressants; repairing the plant does not replace them.

Use **Weapon link** or **Smart link** for explicit groups.
Select weapons or other links on its equipment row and **Save link members**.
A smart link supports weapons at different locations; each must still
aim at the target. During an encounter, **Fire link** fires the selected group;
**Fire weapon** fires a single member. Older named groups keep **Fire linked group**.
Dropped effects may mix with other members. For unlike direct-fire weapons,
choose **Aimed weapon type**: matching members aim at your selected target; the
others fire immediately along their fixed lines, without aiming-aid bonuses.
They expend ammunition/power even if no vehicle crossed their line. An unaimed
turret or projected-spike effect is not supported; choose another aimed
type or reconfigure that group.

An ordinary **Weapon link** can also group installed retractable wheel
guards and pop-up turrets. Configure its members between encounters, then
use **Raise all linked mechanisms** or **Lower all linked mechanisms** with the
visible firing-crew selection. The row lists current positions and unavailable
directions. One crew firing action starts all members; positions change after
five phases and each mechanism completes independently. Individual controls remain.
Every member moves in the one chosen direction. Ordinary and smart links both
work. A link that also holds weapons moves its mechanisms only when it is
fired, with **Fire link and raise** or **Fire link and lower**. A smart link's
weapons may sit in different locations, but each needs an arc to the target.

## Adjudication and persistence

Character sheets include a campaign ledger and skill checks. The GM records
general points, points restricted to a selected skill, money, prestige and available
downtime, with a reason for each adjustment. Training spends eligible points and,
for a new skill, its money and downtime requirements. Mechanic improvement uses
its full-time training schedule and net earnings instead of skill points.
Arena prizes, personal new-vehicle purchases/repair bills and weekly upkeep have
separate transaction types; prestige discounts do not apply to ammunition.

For a fresh character, the GM can expand **Starting character skills**, select
levels and choose **Initialize starting skills**. Allocate exactly thirty points;
each purchased level costs ten, with the three indicated baseline skills free.
This records the initial allocation once and charges no money or downtime.
Characters with campaign advancement or recorded combat use cannot be reset this
way. Later changes use training or the GM's ordinary record controls.


The GM damage tool applies a known amount to the chosen facing. Collision tools
calculate impact damage, speed changes and control consequences; the GM positions
the counters at contact. A pending crash is
resolved with **Resolve forced state** in the Tactical Bar before normal maneuver selection resumes.
For each impact facing, choose the vehicle's physical body face touching the
other vehicle. A collision labeled head-on can still involve another body face.
A ramplate helps only when its installed front face participates; a packed spare
does not help.

**From counter contact** is the default for the type and both facings. It reads
them from the saved token positions. Resolve the collision in the Tactical Bar's
**Collision** tray, with the ramming vehicle selected and the struck vehicle targeted. Choose a type or facing to
override the geometry, for example when the defender picks a border case. The
chat report lists every field where your choice and the geometry differ.
**Sideswipe direction** works the same way. If the counters show the targeted
vehicle as the rammer of a T-Bone or Rear-End, select that vehicle and
resolve the collision from there, or tick **This vehicle rammed (border case)** to rule otherwise. That
box clears after each submission. At exactly 45 or 135 degrees ask the defender
to choose a type. In a pile-up, resolve the first pair the preview identifies,
then the next. For simultaneous contact the GM chooses which pair goes first.

Account for distance already covered when positioning counters manually.
Read the move result in chat. If movement remains, use a straight move to
push or slide. A T-boned counter pivots as the rammer advances. Sliding along
the same face does no further damage. Turning or moving farther into the
other counter can start another impact. If an impact was interrupted, check
what was saved and adjudicate the rest with the damage tool.

In the same tray, the bar shows the GM a preview of the collision for the
targeted counter before anything is rolled. It shows the refusal the command would give
now (counters apart, continued contact, the other vehicle as rammer), or the plan: type
and facings, impact speed and ram dice, what each vehicle takes of the roll (the other's
DM, ramplates and bumper-spike dice), speeds after, control hazards and any choice that
differs from the counter contact. It updates as you change the selection, the target or
the counters, and it never writes anything. While the tray is open,
the same plan is drawn on the canvas for you alone. Your vehicle's impact face is a wide
orange line and the other vehicle's a narrow blue line over it, each just inside its
counter, so both show even where overlapping counters put them together. A red dot
marks the contact point, labelled
with the type, impact speed, ram dice, speeds after and hazards. It disappears when
the plan is refused or the tray closes.

A vehicle that drives, slides or rolls over a person on foot hits them, and the damage and
control roll are applied at once. The movement preview names anyone on the path. Passing in the
next square is safe, apart from blades. People in cover, or under a vehicle as it lands, are left to you: position the
counters, target the person and use the same **Collision** tray. Move the person's
counter clear afterwards.

**Fixed obstacle collision**, in the GM panel of the vehicle sheet, resolves a vehicle hitting a
Region tagged `fixedObstacle` (see Terrain Regions). Position the counter
touching the Region and choose the obstacle, then **Head-on** or **Sideswipe**:
- A head-on uses the leading face by default (the rear for a reversing vehicle).
  It uses the obstacle's own DM, which is 1 unless you set another on the
  Region's terrain form, and which only matters if the obstacle breaks.
  A working front ramplate in a front head-on doubles the damage to the
  obstacle and halves the vehicle's.
- A sideswipe needs the side that scrapes.

The vehicle rolls ram damage at its speed (a quarter of it for a sideswipe),
adds any bumper-spike die, and multiplies the total by its own DM. The obstacle takes that damage and gives
the same back, but never more than its remaining DP. The Region keeps the DP
that is left; a destroyed obstacle loses its tag. A head-on into an obstacle
that survives stops the vehicle, and one that breaks it leaves the vehicle at
its Temporary Speed. A sideswipe never changes speed. Control rolls follow the
vehicle collision rules. Staying in contact is not a new collision until a
phase end finds the counter clear. A front ramplate impact, building walls that
need two breaches, and concussion are left to the GM.

A fragmentation, thermal or smoke/fire grenade that bursts within half an inch
of a fixed obstacle also damages it, unless a wall or vehicle is in between. The
blast report gives its new DP, or says it was destroyed and lost its tag.
Needle grenades leave obstacles alone.

When a person falls, the GM opens **Injury & treatment** on their sheet, enters
the **Height fallen (feet)** and chooses **Fall from a height**. The damage is
rolled and applied, and in an encounter they land prone. A person who steps over
a scene edge on foot falls the same way without the GM. A cycle walked over an
edge can fall even when its helper stays on solid ground.

To make an edge climbable, set **Climb from below** on its Wall. Stand beside
it on the low side, climb to the top and step across to reach the higher ground.
**Jump down** from a climb to land standing and take fall damage. When a vehicle
is directly below a jump or a step off a ledge, the game rolls to land on it.
Success leaves you prone on the vehicle as it moves. Stand up before jumping
off. Jumping off a moving vehicle uses its speed for injury. Jumping off a
stopped one uses roof height. A miss leaves you prone on the road behind it.

With the optional rule **Looking for cover in open ground** switched on in the
game settings, a character on foot can choose **Look for cover** once a turn. One
die decides how much harder they are to hit until they leave that square. A
careful look has better odds but limits their movement for the turn.

To apply an amount you have already decided, choose **Fall / collision** and
enter **Incoming damage before protection** before choosing **Apply personal
damage**. Enter the full incoming amount before armor or other protection. Blank or
incomplete damage blocks this action; enter `0` explicitly for zero damage.

Road markers are native Foundry drawings. Mines and spikes test contact, oil
increases maneuver difficulty, smoke/paint affect firing lines, and paint contact
temporarily hinders aiming. The GM can inspect or remove a marker with Foundry's
drawing tools.

The GM sets each vehicle's **Road conditions** as it enters or leaves terrain.
These settings apply weather, gravel, banked-turn and off-road handling/crash
modifiers. Set a bank's inside direction relative to that vehicle's facing.
Conditions persist between encounters; change them when the vehicle returns to
clear pavement. Ordinary car wear is checked at turn beginnings.

### Arena walls and bunkers

To mark an arena wall, tag a Region as a **Fixed obstacle** and set **Arena
wall** to **Low wall** or **Heavy wall**. It gets 80 DP unless you enter
another value. A heavy wall blocks lines of fire, blasts and grenades, and
pedestrians can't climb it. A low wall blocks nothing, but tires can't be
targeted across it, and someone lying down behind it can neither be hit nor
fire unless you set their cover to peeking. Vehicles crash into either wall as
into a fixed obstacle. The wall's DP is never lowered: a hit of its DP or
more is reported to you as a breach, for you to mark.

To mark a pedestrian bunker, tag a Region over its notch as **Pedestrian
bunker (the notch)**. A pedestrian who steps in is safe but out of the event
until you change their cover.

### Terrain Regions

To let people climb something, set its **Climb grade** in the Region's terrain
form, on a fixed obstacle or on a Region of kind **Something to climb**. A
Climbing check by someone in or beside it then uses that grade. Where there is
none, only the GM can make the roll.

Set the **Height to climb** beside the grade to use climbing in an encounter.
Someone on foot beside it then has **Climb up** and **Climb down** on their
sheet, one check a turn, 3.75 ft for each success. A bad miss is a fall. The GM
can put a climber on the ground at any time. A vehicle or runner passes under a
climber whose feet are above it, and hits a lower one.

The GM can mark debris, obstacles, water, ditches, rubble and fixed obstacles
with Foundry Regions. Draw a Region of any Foundry shape, or several shapes, as
long as together they make one area with no holes (and no behaviors). A Region
restricted by walls must be one plain rectangle or polygon. Then open the Region's configuration
sheet and choose **Ballistic Asphalt terrain** from its header menu (GMs only).
Drawing or moving a Region on the map may need a mouse or another pointer: that
is Foundry's own tool, and this system adds no keyboard way to place one. The
helper below can tag a Region that is already there without using the map.
Pick the kind, fill in the values it asks for and select **Save terrain**;
**Remove terrain tag** clears it. The form explains, as you type, why a tag
would be refused, using the same checks movement applies, and it warns when a
saved tag is one movement ignores (for example after a second, separate shape
was added). An obstacle can be picked up and carried only when it is drawn as
one plain rectangle or polygon. If the Region changes while the form is open, the save is refused
so that you can review it first. Foundry cannot make a save conditional on the
Region being unchanged, so if another GM's change lands while your save is
being written, the form says so and asks you to check the result. Every save
from this form or the helper below is written on the active GM's client, one
at a time with the system's own terrain changes, so it needs a GM connected
as the active GM. Editing the Region in Foundry's own Region sheet bypasses
that queue.

A GM macro or the console can do the same:

```js
const region = canvas.scene.regions.getName("Creek");
await game.ballisticAsphalt.configureTerrainRegion(region, {kind: "water", depthFeet: 1});
```

An optional third argument takes `snapshot` (from an earlier
`game.ballisticAsphalt.terrainTagRecord(region)`) so the save is refused if the Region changed
since. Other options are refused. If the active GM's client doesn't answer in
time, check the Region before trying again: the save may still apply.

Kinds and their extra values: `debris`, `obstacle` (optional `immovable`),
`rubble`, `water` (`depthFeet`), `ditch` (`widthFeet`, optional `hasRamp`) and
`fixedObstacle` (`dp`, and an optional `dm`: a printed damage modifier, 1 when left out), plus `ramp` (`angle`, 0–90 degrees; see jumps below). Pass `null` instead of the data to remove the tag.
Mark a pothole or anything else that can't be lifted with `immovable: true`.

A pedestrian standing in or beside an `obstacle` Region can pick it up from the
**Movable obstacles** controls on the character sheet. During an encounter,
picking it up and putting it down each take one turn. The Region leaves the
scene while it is carried and comes back on the carrier's square, at the same
tabletop size. A carrier moves one square per turn and can't sprint, crawl,
fire (vehicle weapons included), throw grenades or strike in melee. If a carrier
can no longer act or lies prone, the GM can set the obstacle down from the same
controls.

After each vehicle move, the system checks the swept counter against tagged
Regions in the order they are touched:

- Entering debris rolls 1d6 − 3 for every tire and applies a D1 hazard, at most
  once per vehicle each phase. Debris the vehicle started on is not hit;
  leaving and re-entering it during the same move is reported for the GM.
- Entering an obstacle rolls the same tire damage and applies a D3 hazard. Each
  obstacle entered counts. Re-entering one during the same move is reported for
  the GM to decide.
- Entering water deeper than 6 inches applies a D2 hazard, and the result lists
  the depth limit. While any part of a maneuver's path is in water, a maneuver
  whose base difficulty is over D3 is refused. So is braking harder than D3
  while the counter is in water. The Tactical Bar explains the refusal while the
  counter is in water. At the end of each turn, a vehicle whose counter is in
  water loses 5 mph per whole half foot of the deepest water it is in (with
  off-road suspension, only water over 1.5 ft counts), so 1.2 ft costs 10 mph.
  In water past its limit the vehicle drowns out: its power unit gives
  no power until it dries out, 1d6 hours of world time after it leaves the
  water (between encounters, from when its counter is moved out). The GM can
  clear it from the record sheet at any time.
- Aiming at a tire standing in water deeper than 6 inches takes -2, and a tire
  in over a foot of water cannot be targeted. Each tire is judged by the water
  at its own wheel position on the counter.
- A dropped weapon is affected by water only where its field lands in it.
  Oil (and burning oil) works only on its dry part: wholly in water it is not
  placed, and partly in water it affects only what meets it on dry ground (the
  field records its dry part). Mines and spikes wholly
  in water are placed hidden from players. A field that touches water rolls a
  die for the open port; on 1 or 2 the weapon takes 1d-3 damage. Smoke and
  paint can't be dropped from water deeper than the vehicle can drive in.
- A vehicle rolling while its road surface is off-road takes 1d-2, not 1d, on
  each side that hits the ground and on its tires.
- Entering a ditch applies its crossing hazard at the current speed. Falling in,
  ramps, wide ditches and speeds the rules don't cover are reported for the GM.
- Touching a fixed obstacle is reported. Use **Fixed obstacle collision** for
  fixed-obstacle impacts.
- Vehicles cannot enter rubble. A move you choose that would enter it is
  refused. A crash or the rest of a T-stop or bootlegger that reaches rubble
  stops at its edge; the GM then uses **Rubble collision** (Head-on or
  Sideswipe; the rubble never breaks, so the vehicle takes all the damage it
  gives). Staying against the same rubble is not a new collision.
- A pedestrian standing in a rubble Region (or given rubble cover) is at -4 to
  be fired on, -5 if prone, and is braced (+1) when firing from it. Peeking or
  complete cover set by the GM keeps its own effect.

At the end of each phase, a vehicle that took 10 or more points of damage in
that phase (armor, components and tires) gets a debris Region touching the side
that lost the most; top and underbody damage puts it behind. Twenty or more
points, a lost wheel or any lost metal armor give an obstacle Region instead.
When the side is unclear the counter goes behind and the report says so; move
it if it belongs elsewhere. An exploding vehicle's report reminds you to drop
five debris counters over the site and mark them as debris Regions.

If the debris record saved for a phase end is damaged or unreadable, the
phase will not advance. Check the vehicles and their debris Regions, press
**Discard and re-run** in the GM encounter controls, and advance again; the
phase end's debris is then worked out again from the phase start. If an
attempt at the end of the last phase stopped after the end-of-turn effects began,
check the vehicles and press **Confirm phase end applied** (if they were
applied) or **Discard and re-run** (undoing by hand any that were applied).
Until the phase advances, other commands are refused.

Terrain Regions and system road fields (mines, spikes, oil, smoke, paint)
resolve in the order the vehicle reaches them along its move. At the same
point, terrain comes first. Automation stops at the first of these:
- rubble or a fixed obstacle
- a drowned-out vehicle
- any ditch result other than a plain crossing
- a second entry into the same water or ditch Region
- any loss of control

Everything the vehicle touches after that point is listed but not applied, and
mines there are not set off. The GM applies those only if the vehicle got that
far.
Tagging a Region with an unsupported shape is refused. A Region whose
elevation range or scene levels exclude the vehicle's token is skipped.

Surface Regions (`paved`, `gravel`, `offroad`) set a vehicle's Road
conditions surface. After a move, a crash movement or a bootlegger or T-stop
step, the vehicle takes the surface of the Region under the centre of its
counter, with the same handling-class change as choosing that surface by hand.
The maneuver made during that move still uses the surface it started on. The
surface is left unchanged, with a note in the result, when:
- automation stopped earlier in the move
- the saved counter is not where the move ended
- the centre lies in surface Regions of different kinds
- the vehicle left a surface Region for ground that no surface Region covers

Scenes without surface Regions keep the surface the GM sets by hand. A tagged
Region that cannot be read is named in the move result and ignored. Other
terrain still needs adjudication.

### Scene edges

To mark a drop-off, draw a Wall along it and open its configuration. Enter the
**Drop height** in inches (more than 0, up to 100; a height between the fall
table's rows uses the next row up, and taller drops continue the table). Give the Wall a one-way
direction whose arrow points down the drop. Set its movement, sight, light and
sound restrictions to none. Use the Wall's levels to say which level the edge is
on. The save is refused otherwise.

After each move, special-maneuver stage or crash slide, every wheel position
(four for cars, three for trikes, two for cycles) is checked against the edges
on the vehicle's level:
- **One corner over** (a trike's single wheel included): HC -2, handling to -6
  and one D6 hazard. Handling stays at -6 or below while the corner is over.
  Both clear when the corner crosses back. The sheet shows the record, and the
  GM can clear a stale one with **Clear edge corner**.
- **Two or more corners over, or a cycle wheel:** the vehicle goes over a
  side, an end or (every wheel at once) the whole edge. The fall is recorded
  from the edge's height. A side drop makes its control roll at D3 as it goes
  over. The GM places the counter where it went over. When the impact is due,
  **Resolve fall impact** lands it on whichever facing is down after tumbling,
  one facing or side per movement phase. The landing applies:
  - the damage to that facing (the tire split when it is the underbody);
  - the tip onto the wheels or roof;
  - the roof or tire slide, slowing 30 mph a turn;
  - after a failed side drop, handling -6, the landing control check and the
    fire roll.

  The sheet shows an upside-down or sliding vehicle. The GM can clear it with
  **Clear edge landing, roll or fall**.

A cycle that stops with nobody able to hold it up falls over: its last rider
jumped off, or everyone still on it is unconscious or dead. Someone standing
beside it targets it and selects **Pick up fallen cycle** in **Vehicle doors,
seats & ignition**. After 30 seconds it is upright and running, and anyone
helpless on it is moved off. The helper can do nothing else meanwhile, but can
select **Stop picking up the cycle**. A cycle that rolled can't be picked up.
The GM can also put any stopped cycle down with **Mark cycle as fallen** on its
sheet, and stand one up with **Clear edge landing, roll or fall**.

To move a stopped cycle that nobody is on, stand beside it, target it and select
**Walk cycle forward** or **Push cycle back** in phase 1. It moves one square and
you move with it. That is your whole move and your firing action for the turn.

When a vehicle reaches a ramp's edge, the GM selects **Record jump takeoff**
on the vehicle sheet. With the angle left blank, the takeoff uses the `ramp`
Region under the counter's centre and names it in the result. An entered angle
is used as given. With no ramp Region there, or ramps of different angles, the
GM enters the angle. Driving over a ramp Region has no other effect. The sheet then shows the
flight. Until the landing, the vehicle moves only straight, at most the jump
distance, and cannot change speed or jump again. Its weapon fire takes −2, and
so do personal weapons and grenades thrown by anyone aboard (tripod weapons
excepted). A dropped weapon fired in flight uses its shot and action but places
nothing.
Once the full distance has been moved, the GM picks the landing slope and
selects **Resolve jump landing**. It uses the recorded ramp angle and takeoff
speed, checks each non-solid tire and then applies the landing hazard.

Without a recorded takeoff, the GM can still move the counter to the landing
point and resolve the landing directly from the current speed. Drops over a
scene edge are covered under Scene edges.

For a vehicle that falls wheels down (not from a jump in progress), the GM enters
the fall height (more than 0, up to 100 inches) and selects **Record
fall** when it leaves support. The sheet shows the landing and impact phases.
Until the impact is resolved the vehicle only moves straight, keeps its speed,
and fires at -2.
From the impact phase, **Resolve fall impact** rolls the fall table's damage. It
splits the damage evenly among the remaining tires, gives remainders to random
tires, and sends any excess (or everything, with no tires left) to the
underbody. It queues the damage for phase end. Solid tires take no damage.

A vehicle in the air hits what its path and height meet:
- **Falling or vaulting.** It hits people on foot it comes down to, and anyone
  under it when it lands. A vehicle at its height refuses the move, and a wall
  or obstacle at its height is reported; the GM puts the counter at contact and
  resolves either with the collision controls. A vehicle is as high as its body (3.75 ft
  for a cycle, trike, subcompact or compact; 5.6 ft for a mid-size car, sedan,
  luxury car or station wagon; 7.5 ft for a pickup, camper or van) and a
  person is 5 ft. A wall or obstacle is as high as its Region's elevation
  range, so give those Regions both a bottom and a top elevation; one without
  either is reported for the GM to decide. What the vehicle clears is not hit.
- **Jumping.** A jump rises at its ramp's angle and comes down at its end, and
  hits the same things at its height. After a hit in the air has changed how
  far it goes, each thing its path crosses is named for the GM to decide.
  Whoever is under it when it lands is hit.
- **The ground** (mines, spikes, oil, debris, water, the road surface) does
  nothing to a vehicle in the air. It counts when the landing is resolved.
- **After a hit in the air**, a falling vehicle goes on at its new speed and
  lands in the same phase. A jumping vehicle's remaining distance changes in
  proportion to its new speed; one that was stopped lands where it is.
- A vehicle that lands with part of it still over the edge it fell from stays
  there. That edge is ignored until it has driven clear.
- **Resolve fall impact** also lowers the counter's elevation by the fall's
  height, to the ground it fell to, and reads what is under it there. It
  stops at the lowest floor of the scene, so a scene with no elevations
  saved is unchanged. If the fall would end below that floor the report says
  how far. Set the elevation yourself if the ground is lower. Falls and
  jumps move the counter to the highest scene floor at or below its new
  elevation. The report names the level when it changes.

Gameplay state is stored in Actor/Item documents and a world encounter setting.
Commands appear in chat with pending, completed or failed status. Ownership is
checked against the authenticated requesting user. Keep one active GM resolver
session open. If it disconnects mid-command, inspect the saved records and chat
before retrying; cross-document updates are not an atomic database transaction.

Original project material uses GPL-3.0-only; see LICENSE. This is a development build; live browser
and multiplayer verification are recorded separately in development.md.

## Vehicle doors and impact seats

During an encounter, target an owned, stopped vehicle with the person's reserved
crew position. Open its door separately before entering or leaving where needed.
The impact-seat harness checkbox affects entry; exit uses the seat's saved harness
state. A usable assigned seat with an engaged harness halves the occupant's
collision/roll injury share, with five-second entry and three-second exit. Without
the harness, each takes one second and the seat supplies no reduction. Ordinary
seats take one second. The sheet explains phase counts and separate door timing.

## Portable medical kits

Portable medical kits show their current position and bulk beside **Wear medical
kit** or **Carry medical kit by hand**. During an encounter, changing position
takes two seconds (ten phases) and other character actions wait. Position and
bulk update only if the change succeeds; protection still depends on position
and condition. Between encounters, the change is recorded without advancing phases.

## Temporary personal effects

Driver sheets show remaining unconsciousness, controls-disabled stun, blindness
and irritant exposure under injury and treatment. The GM can record an adjudicated
exposure with actual dice and selected cover. Encounter phases advance the saved
clocks automatically; between encounters use the elapsed-seconds control. Expiry
does not heal injury DP. These controls affect movement, crew controls and human
attacks; automatic concussion/flash/gas grenade payloads remain on the TODO list.
