# Classic equipment audit, pp. 45–59 (Issue #9)

December 25, 2026. Every equipment entry on these pages of Classic (2014),
compared with `main`. "Done" means the listed values and the entry's effect are
in the game and tested; it is not a live Foundry check (those are listed in #186)
or a change to the [procedure inventory](classic-procedures.json), which #34 owns.
Details and rule readings are in [rules-sources.md](rules-sources.md).

## Vehicle weapons, pp. 55–56

| Entry | State | What is left |
| --- | --- | --- |
| Small-bore and large-bore projectile weapons | Done | |
| Grenade launcher | Done for the supported payloads | Remaining payloads: #19 |
| Spike gun | Done | |
| Rockets, launchers and the six-rocket pod | Done | Pod shots breaching buildings: #18 |
| Lasers and infrared lasers | Done | |
| Flamethrower | Attack, range and fire done | Its smoke cloud (question 1) |
| Paint spray and smokescreen, tear gas load included (p. 33) | Done | |
| Oil jet and flaming oil jet | Done | |
| Minedroppers, remote mines (p. 32), spikedropper | Done | |
| Declaring weapons by firing port (p. 55) | Done | Revealing a weapon once it fires (question 2) |

## Accessories, pp. 57–59

| Entry | State | What is left |
| --- | --- | --- |
| Body blades, cycle blades (p. 53), fake blades | Passing strike and loss in a roll done | +2 to a pedestrian hit by the vehicle: needs vehicle-pedestrian collisions, #15/#22 |
| Brushcutter | Small trees done | +2 to a pedestrian hit by the front: needs the same collisions |
| Bumper spikes | Vehicle collisions done | Double damage to pedestrians (question 3) |
| Ramplate and fake ramplate | Done | |
| Extra magazines and magazine switch | Done | |
| Cyberlink, targeting computers, links, smart links | #11 | |
| Turrets and pop-up turrets | Done | |
| Universal turret | Done, including steep shots | |
| Vehicular computer | +1 to hit done | Nothing: p. 58 leaves its other programs to the referee |
| Fire extinguishers | Done | |
| Retractable wheelguards, wheelguards, roll cage, safety seat, spoiler, airdam | #11 | |
| Active suspension, antilock brakes | Done | "Oversized vehicles" (p. 59) are not in Classic: #28 |
| Portable shop | Done | |
| Searchlights | Done | Turning away from the board (p. 59) is up to the players at the table |

## Other pages

- **Personal equipment, pp. 45–47:** #16.
- **Bodies, armor, chassis, suspension, plants and tires, pp. 48–54:** the
  construction tables in `module/rules/construction.mjs` and
  `module/rules/cycles-trikes.mjs` were compared with the page text again. No
  difference was found in body, plant, tire, armor, chassis, suspension or
  sidecar values.
- **Vehicle radio, ejection seat, radar:** Classic lists none to buy and
  gives no rule for using one, so none is offered. A radio is only mentioned: as
  something a mechanic can repair or salvage (p. 41) and beside the walkie-talkie
  (p. 47).

## Questions for Sacha

Nothing here is implemented on a guess. Questions 1–3 need a ruling before the
missing effect can be built. The rest are readings the game already follows.

1. **Flamethrower smoke (pp. 32, 56).** Each shot leaves a 1 by 1/2 inch smoke
   cloud along the line of fire. The book does not say where on that line.
   Options: (a) it starts at the edge of the firing car and runs 1 inch toward the
   target; (b) it sits where a dropped weapon on that mount would leave it, turned
   to the line of fire; (c) it ends at the target. *Recommended: (a).* Until then
   no cloud is placed.
2. **A weapon that has fired (p. 55).** The exact weapon is unknown until it
   fires. How long does it stay known? Options: (a) for the rest of the
   encounter; (b) for good; (c) keep it hidden on the sheet and let the table
   remember. *Recommended: (a).*
3. **Bumper spikes against a pedestrian (p. 57).** This needs collisions between
   vehicles and pedestrians first (p. 45), which #15 and #22 do not have yet. Is
   "double damage" (a) the spike die alone, doubled after the vehicle's damage
   modifier, or (b) all the collision damage, doubled? *Recommended: (a).*
4. **Steep shots (pp. 37, 58).** Confirm: a target exactly as far away as it is
   high is out of reach; height counts from the firer, not the street; a tripod
   weapon keeps the limit; a searchlight does not have it.
5. **Bumper spikes and brushcutter (p. 57).** Confirm: spikes cannot share a
   vehicle with a ramplate or brushcutter, even at the other end; both need armor
   on their side; a brushcutter may be combined with a ramplate.
6. **Blades (pp. 53, 57).** Confirm: cycles use cycle blades, not body blades;
   trikes may use body blades; fake blades survive a roll.
7. **Grenades and searchlights (p. 59).** Confirm: a grenade avoids the night
   penalty only when its aimed point is on the lit target's counter.
8. **Remote-controlled mines (p. 32).** Confirm: mines set off by remote control
   do their damage at the end of the phase, with weapon fire; mines that are run
   over still do it at once.
