# Live verification

The [December 7 weapon-family matrix](weapon-family-browser-verification.md)
adds exact-archive Foundry 14.371 owner/GM evidence for all current vehicle and
personal weapon profiles. Results below retain their original inputs and limits.

Task: `foundry-verification`, using Foundry 14.370, port 30142, and a separate
UserData directory under this task's development runtime. The user explicitly
authorized reuse of the installed server's license on December 2, 2026. License
data stays in runtime/Config, outside Git and both archives. No campaign data
was copied. No new EULA acceptance was required.

## Initial archive: 0.1.0, source commit 8c97828

- Installed the actual root-manifest ZIP into the isolated system directory.
- License verification succeeded and the disposable world launched.
- Foundry hides systems without verified-build metadata from new-world creation.
  An original empty world fixture allowed testing before claiming verification.
- The system settings menu created two original cars, drivers, equipment and an arena.
- Vehicle sheets render; explicit command submission persists notes and resources.
- Changing speed to 5 mph produced a half-inch phase allowance. Preview and
  committed movement succeeded; the sheet persisted the spent allowance.
- A live shot consumed one ammunition unit through the GM command processor.

## Issues found and fixes

- A focused notes edit followed immediately by closing could be lost. Record
  sheets now await final submission before closing; lifecycle regression tests
  cover owner and observer behavior.
- Practice setup viewed the new arena only for the GM. It now activates the
  scene so joining players see the same tabletop.

- Foundry reordered bulk-created drivers, pairing the practice cars with the wrong
  named pilots. Assignment now matches pilot identity; a reordered-results test
  and a fresh live practice setup confirm the correction.
- Player resource inputs now use disabled controls during encounters, omitting
  GM-managed values from form submissions. Weapon flags use the same restriction.
  Encounter changes refresh open actor and equipment sheets. Live testing confirms
  these controls lock and unlock without reopening the equipment window.
- Light-theme error text now uses a darker red for contrast.

## 0.1.1 live results on Foundry 14.370

- The 0.1.0 to 0.1.1 server restart preserved notes, ammunition, speed and phase.
  The schemas remain additive; no destructive migration ran.
- Independent GM and player clients connected simultaneously through separate
  localhost hostnames. The player owned Amber and observed Slate. Observer inputs
  were disabled; owner notes saved immediately on closing and appeared for the GM.
- Driver and embedded weapon notes survived immediate close/reopen. Vehicle notes
  and ammunition survived a full browser reload and reconnect.
- Practice activation brought both users into the same arena. Fresh practice
  records paired Amber and Slate with their corresponding pilots.
- A player speed command at 5 mph produced a half-inch phase allowance. Committing
  half an inch updated movement on both clients through the active GM.
- Both clients declared attacks before phase end. Both armor values stayed at 20
  until the GM advanced the phase; queued damage then applied together and cleared.
- The duel continued through six turns until Slate's gun reached zero durability.
  Both guns had 14 shots left; Amber's gun retained 3 DP. An explicit +20 manual
  attack modifier accelerated hit coverage; attack and damage dice were real rolls.
  This tests the combat workflow, not unmodified hit probabilities.
- An over-budget designer submission failed with `Budget exceeded.` Returning to
  an unlimited budget allowed repair/refill and restored armor, tires and ammunition.
- An oil dispenser placed a visible road drawing and reduced ammunition to 24.
  A severe hazard at 100 mph produced a pending vault. The crash movement resolved,
  injured the driver, and a later start correctly rejected that incapacitated crew.
- After restoring disposable records, counters were placed in contact. A 30 mph
  head-on collision applied 2/2 damage and resulting speeds 15/0 mph. Front armor
  became 18. Counter positioning and conforming movement remain GM responsibilities.
- Dark and light sheets were visually inspected at 1280×900. Fields and section
  labels remain readable; tab focus reaches the next action; scrolling reaches notes
  and equipment. This is a focused review, not a full screen-reader audit.
- Client logs contained only the expected validation errors from deliberate invalid
  actions, with no unexpected system errors during this test sequence.

Thirty automated tests, source/import checks, installed-core model/template checks
and the external-reference prose scan pass. These live results support declaring
`compatibility.verified` as `14.370`; other builds are not claimed as tested.

Final candidate ZIP installation and ordinary world creation are recorded with
the archive's commit and checksums in the isolated runtime verification evidence.
No public release is published by this work. Advanced maneuvers, edition variants
and exhaustive combinations of weapons/hazards remain outside this focused test.

## December 3 TODO work: GM browser checks

The disposable `ba-todo-test` world used Foundry 14.370 on localhost port 30145
and a separate task runtime. Source through commit `2f0660e` was staged directly;
this was not a release archive or a multiplayer test.

- Equipment search combined text and type filters, showed zero matches and
  disabled installation for an empty result.
- An added magazine and selector persisted. Reloading the selected empty
  magazine consumed $500 and an hour of service while preserving the base feed.
- Dropdown selections and expanded service sections survived service actions.
  The checks exposed an autosave reset and a history-label collision; both were
  corrected and covered by regression tests in the referenced commit.
- Gunnery advancement consumed ten general points and survived closing the sheet.
  Prestige 17 raised a $1,000 prize to $1,170; two weeks of upkeep deducted $300.
- Removing a tire reduced handling class from 3 to 1 and saved the removed tire.
  Recalculation preserved its missing state. Fitting the saved tire consumed that
  inventory entry and restored handling class to 3.
- Editing base ammunition to seven preserved a twenty-round extra magazine.
  The combined 27 rounds survived design recalculation and closing/reopening.
- Item source references rendered. No unexpected browser errors occurred during
  this sequence. Player ownership, reconnects, upgrades and later equipment
  additions still require their separate checks.

## December 3 multiplayer and equipment-schema restart

Source commit `844c429` was staged into the same isolated runtime and the server
restarted on Foundry 14.370. A stopped-world backup was retained outside Git.
No campaign world or campaign credentials were used. The current task's saved
magazines, 27 remaining rounds, selected extra feed, tire state, Gunnery +1,
Prestige 17 and $870 balance survived the restart with the new equipment fields.

The GM connected through `127.0.0.1` and a disposable Player through `localhost`.
The Player owned Amber's vehicle/driver and observed Slate's vehicle.

- An owner note saved on immediate close and appeared on the GM client.
- The observer's fields, installation controls and magazine actions were disabled.
- The owner installed the infrared light beam; its doubled $6,000 price,
  infrared flag, source reference and owner-written Item note appeared for the GM.
  The note, configuration and magazine state survived a full Player reload.
- Starting an encounter disabled the Player's Item resource fields and all weapon
  flags, including infrared. Notes remained editable.
- The Player installed a burning-oil dispenser between encounters and recalculated
  the design. Its firing command resolved through the active GM, reduced 25 rounds
  to 24 on both clients, and placed a visible oil rectangle behind the vehicle.
  Advancing to phase 2 changed it to the orange burning marker on both clients.
- The encounter ended normally. Both clients' logs contained only the initial
  minimum-viewport warning, corrected by using 1280 by 900; no system errors arose.

These checks cover current-branch saved records and the listed interactions.
They do not establish exhaustive legacy-world migration, every new weapon's
browser firing workflow, or a release archive's installation behavior.

## December 3 installed TODO archive

Installed the actual development ZIP from `7ede2ce` into an empty system directory
in the disposable `complete-todo` runtime, with the world backed up while stopped.
Archive SHA-256: `722580de37f5ce7743a163cd45390baa9b3a823b829be0fe789cfc9176360232`.
The matching source, commit identity and all 38 installed runtime files passed
the archive audit. This is a development artifact, not a published candidate.

- A newly built medium cycle used the original cycle artwork. Foundry's token
  configuration showed a linked, square 0.5 by 0.5 counter.
- Losing its front wheel forced a pending crash, reduced handling class by three
  and rejected commanded speed changes. GM movement waivers isolated the coasting
  check: 30 mph became zero at the next turn. Crash geometry was not tested here.
- Between encounters, recording the wheel replacement kept the tire missing.
  Fitting a paid matching tire consumed $200 and 60 minutes, restored 9 DP and
  restored the cycle's handling class to two.
- With an explicitly GM-assigned Mechanic +3 test fixture and garage tools,
  repairing front armor from zero to three consumed $100 and 30 minutes.
- An overloaded front mount was rejected. Moving the kinetic gun to a side mount
  allowed a valid rebuild with a projected-spike launcher and rocket pod.
- Aimed projected spikes consumed one round and placed a ground field after a
  successful rolled attack at the entered coordinates. Pod firing remains pending.

The sequence exposed an old crash surviving encounter initialization: Foundry
merges ObjectField updates. Transient-state and crash replacements now use the
v14 ForcedReplacement operator. Regression tests model recursive document merges;
installed-core checks verify the operator on real VehicleData. Browser confirmation
is recorded below. Actor export did not yield a verified download
and is not counted as a successful check.

## December 3 creation and reset regression

Staged `7bda843` into the same disposable runtime after stopping its identified
process and making a cold world backup. This source staging superseded the
development archive for these checks; these results do not describe an unchanged ZIP.

- A new character's starting form rejected its default twenty-point selection.
  Adding Personal weapons at base level completed thirty points, saved the three
  purchased skills and free baseline skills, hid initialization and wrote history.
  General points, funds and downtime remained zero.
- On Slate, explicitly GM-set 100 mph and handling −6 forced a roll through a D6
  hazard. Ending that fixture, setting speed zero and starting another encounter
  removed the pending crash and allowed aimed fire. This tests initialization,
  not the correctness of roll movement geometry.
- A six-rocket pod fired with a disclosed +10 manual attack bonus for workflow
  coverage. Six independent hit rolls queued six hits, emptied the launcher and
  dealt 4+2+4+1+3+1=15 front damage at phase end. The target's armor absorbed it.
  The encounter then ended normally. Replacement remains a separate check.
- Browser errors were limited to the corrected initial minimum viewport and the
  deliberately incomplete starting allocation. No unexpected system errors arose.

Inspection of an isolated copy of the cold backup resolved the participant-count
question: the cycle was healthy and included. Amber had already burned and exploded
during the earlier end-turn fixture, so that wreck was excluded from new encounters.
The old cycle crash was the ObjectField reset bug described above. Consequently,
the pod volley above demonstrates firing/queue/damage on a wreck, not a healthy
dueling opponent; a fresh-world opponent check remains necessary. No live database
was opened for this diagnosis.

## December 3 fresh-world weapon and terrain regression

Source `4961d62` was staged into the reserved runtime on Foundry 14.370. Created
an empty `ba-todo-regression` world and generated fresh practice records through
the system menu. The earlier world and cold backups remain separate. No campaign
records were copied. These are source-stage checks, not a release ZIP approval.

- Applying Open country / Heavy rain changed the car's handling class from three
  to zero. Reapplying did not stack it; recalculation preserved zero. Dry pavement
  restored three. The saved condition summary matched all changes.
- A pod fired at the initially healthy Slate with a disclosed +10 attack modifier.
  Six independent hits queued 24 damage. Phase end absorbed twenty in front armor,
  destroyed the three-point front gun and removed one plant point. The encounter
  ended normally; the opponent remained operational.
- With an explicitly GM-assigned Mechanic +3 and $450 vehicle-fund test fixture,
  pod removal succeeded in thirty minutes, charged $450 and saved the spent pod.
  Installation succeeded in another thirty minutes with no second charge. The
  pending entry disappeared; ammunition returned to one and the Item showed six
  live rockets. Funds remained zero.
- Moved Amber's kinetic gun to the left mount, added a normal light beam and
  recalculated the valid design. Slate's rear smoke dispenser fired between the
  cars after its counter was explicitly oriented north in native Token Configuration.
  Its ammunition fell from ten to nine.
- Smoke blocked Amber's ordinary beam. Power stayed at 250 and the crew action
  remained available. The infrared light beam then hit through that cloud with
  visibility −2, spent one power unit (249 remaining) and queued two reduced damage.
  Phase end removed two rear armor points. The disclosed manual attack bonus was
  +10; actual hit and damage dice were rolled normally.
- Browser errors were limited to the initial minimum-viewport warning and the
  expected cloud-blocked ordinary beam. No unexpected system errors occurred.

This covers representative infrared/pod workflows and saved terrain changes.
Improved-mine browser contact, other new presets and exhaustive gameplay upgrades
remain on the active verification checklist.

## December 3 aiming and nested links

Staged `db79a4a` into the same disposable fresh world on Foundry 14.370, after
a cold backup. These are source-stage checks, not release archive approval.

- Installed a precision station processor and assigned the driver. The saved
  assignment survived design recalculation and encounter initialization.
- Added a one-space rotating mount and a second ordinary light beam, assigning
  it to the turret. The valid design used 4654 lb and all thirteen spaces.
  A coordinated link saved both front and turret beams as members.
- The existing smoke field rejected the complete volley. Power remained 249
  and the crew action remained available. After removing only this disposable
  drawing through native scene controls, both beams fired with computer +2.
  Independent rolls queued five and one damage and power fell to 247. Another
  weapon was rejected because that crew member had already fired. Phase end
  removed six rear armor points.
- A new ordinary parent link saved the infrared beam and coordinated child link.
  Its selected aimed type remained the ordinary beam across encounter start.
  Firing spent three power units (244 remaining): the two ordinary beams each
  received computer +2 and the disclosed manual +10; the infrared automatic
  shot received neither modifier and missed. Independent ordinary hits queued
  four damage each, resolved at phase end. The encounter ended normally.

This verifies saved assignment, nesting, aimed-type selection and one mixed
volley through the sheets. Automated tests separately cover crossing traces,
no-target expenditure, invalid graphs and preflight resource failures.

## December 3 protection and handling equipment upgrade

Staged `fa53aa6` after another cold backup of the disposable regression world.
Foundry 14.370 opened its existing records with the additive equipment fields.
This source-stage check does not establish every historical schema upgrade.

- Earlier aiming/link assignments, the selected aimed type, ammunition and power
  remained saved. A new impact seat saved Amber pilot with its harness engaged.
  During an encounter the assignment controls disappeared; the saved summary
  remained visible. Reconnecting preserved the occupant and harness state.
- Installed anti-lock and adaptive suspension controllers. Recalculation gave
  HC four. Open country reduced it to zero; returning to pavement restored four.
- With an explicitly GM-edited heavy-chassis fixture, metal rear stabilizer and ordinary front stabilizer,
  construction showed 5259/5280 lb, $32408 and thirteen of thirteen spaces.
  The independent metal checkbox remained checked after reconnecting.
- HC was five at 65 mph and four at exactly 60. A commanded change from 60 to
  65 updated HC to five during the encounter without rebuilding.
- For the braking fixture, speed was explicitly GM-set to 35 between encounters
  and handling to nine after start. Commanded braking to zero left all four tires
  at nine DP, with handling two after the base D7 dry-road braking check. This
  isolates anti-lock wear protection, not an uncontrolled braking scenario.
- Encounters ended normally. Browser logs contained only the initial corrected
  viewport warning. Numeric impact-seat reduction and roll-frame damage remain
  covered by behavioral tests rather than this sheet check.

The material sheet exposed zero-valued base cost/weight inputs even though the
vehicle correctly charged body-dependent amounts. The follow-up display change
shows the installed design contribution and omits those misleading editable zeros
for aerodynamic aids, integral frames and reinforced ram faces.

## December 3 fixed and retractable wheelguards

Staged `f552f8c` after a cold backup of the same disposable regression world.
Both vehicles were stationary for deployment checks. Existing records retained
their equipment and damage. These are source-stage checks, not release approval.

- Installed two five-point front guards and one actuator pair on Slate. Saving
  their wheel positions and pair produced 3919 lb, $7908, ten spaces and HC two:
  the pair added $350, 90 lb and one space to the earlier design.
- An installed guard's Item sheet displayed its calculated $50/20 lb contribution
  and omitted the former zero base price/weight fields.
- Retraction remained pending with HC two after four phase advances. Reconnecting
  retained the operation. The fifth advance completed it and restored HC three.
  Raising took another five phases and returned HC to two.
- Two ordinary light-beam attacks used a disclosed +10 manual modifier, computer
  +2 and the normal tire penalty. A rolled guard bypass (five) let one damage
  reach tire one. A second attack rolled interception (two): its three damage
  reduced that guard from five to two and left the tire at eight.
- With an explicitly GM-assigned $100 service-fund fixture, the existing Mechanic
  +3 test character repaired the selected front-left plastic guard layer in a
  garage. The receipt records success, $100 and thirty minutes; the guard returned
  to five points. An attempted second repair correctly rejected the undamaged
  layer. An extra GM test-fund edit was removed, leaving zero funds and one receipt.

Logs showed the initial corrected viewport warning and the expected undamaged
repair rejection. No unexpected system errors occurred. The comparison above
also exposed an unconfigured actuator labeled Raised and doubled punctuation
in phase damage chat; their follow-up display fixes are separate from the tested
rules behavior.

## December 3 improved-mine contact

The same staged `f552f8c` world tested a rear improved-mine dispenser on Slate.
Recalculation showed 4119 lb, $9158 and twelve spaces. Amber's 40 mph approach
was explicitly GM-set between encounters; its speed was reset to zero afterward.

- The ordinary phase movement requirement rejected firing before Amber moved.
  After its first one-inch move, Slate laid the field and ammunition fell five
  to four. The next stationary phase check left Slate's underbody at twelve and
  the visible field intact.
- Amber made two more one-inch straight moves. Wheel contact detonated the field
  and removed its drawing. Amber's underbody fell twelve to three and its tires
  became 8/8/7/8. Slate's underbody stayed twelve; its rear tires fell nine to
  eight. Its raised guards stayed at five points and did not intercept road mines.
- The encounter ended normally and the temporary approach speed was cleared.

This exposed missing hazard feedback: the damage was saved correctly, but the
movement chat omitted trigger/damage rolls and field removal. The follow-up
reports those outcomes for ordinary/crash movement and timed stationary exposure.
These live observations precede that reporting fix; its report contents are
covered by behavioral tests until another staged browser check.

## December 3 campaign purchase and hazard-report checks

Staged `8cc8ce0` after a cold world backup. Rebuilding the existing Slate recorded
its current chassis/suspension as a labeled legacy snapshot and disabled both
selectors. Existing damage, ammunition and guard records remained saved.

- With an explicitly GM-set $2000 service-fund fixture, selected a left-mounted
  kinetic gun. The displayed quote was $1000 weapon, $500 ammunition and $100
  retrofit, totaling $1600. The existing Mechanic +3 fixture in a garage installed
  it successfully in thirty minutes. Purchase and installation receipts remained
  separate, stock was empty, and funds were $400. Reconnecting preserved the gun
  with twenty rounds, those funds and the locked construction choices.
- Restaged Amber's counter behind Slate and explicitly reset underbody armor to
  twelve and speed to forty for a second mine fixture. No campaign repair is
  implied by that GM reset. After required movement, Slate laid another field,
  reducing ammunition four to three.
- Contact reported a trigger die of one, each nearby tire's `1d6-3` roll and
  applied damage, underbody dice five/two plus three for ten damage, handling one
  with no required control roll, and field removal. Amber's underbody became two;
  its tires became 7/7/4/7. Slate's tire two lost two points. The encounter ended
  and the temporary approach speed returned to zero.

The purchase exposed stale saved performance: Slate's design showed 4319 lb and
a 112.5 mph limit, while its saved field retained 117.5. The follow-up refreshes
performance after campaign installation/removal and at encounter initialization,
preserving all resources. That correction is covered by regression tests pending
the next staged confirmation. Browser logs contained only the corrected initial
viewport warning during these checks.

## December 3 concealed turrets and special maneuvers

Staged `036f915` after a cold backup of the disposable regression world. Encounter
initialization corrected Slate's saved speed limit to 112.5 mph; its $400 funds,
damaged armor/plant/tires and existing ammunition remained intact. This confirms
the saved-performance correction described above.

Created a separate vehicle through the GM interface, assigned Slate pilot, added
a concealed one-space mount and turret-mounted kinetic gun, then initialized it.
It had a healthy plant, four nine-point tires and no body armor. The fixture used
a clear lane apart from the two existing vehicles. Test speeds and handling ten
were explicit GM fixtures for successful placement, not earned driving outcomes.

- Hidden turret fire rejected with twenty rounds retained. Raising used the
  selected crew action, remained concealed through phase five and a reconnect,
  then completed at turn two, phase one. Firing at Amber's rear spent one round
  and queued the actual five-point hit, subsequently absorbed by rear armor.
- A thirty-mph reversal saved its sideways stage and damaged each tire once.
  Aimed fire rejected without spending another round. Reconnecting retained the
  pending continuation. Phase two had no movement; phase three completed the
  reversal at zero mph with the counter facing 180 degrees from its start.
- A thirty-five-mph T-stop reduced speed to fifteen on its first stage, then five
  after the phase-three half-inch slide. The next turn's quarter-inch slide
  stopped it exactly. Tires stayed at seven after the initial one-point stop
  wear, following their preceding one-point reversal wear. The encounter ended
  normally with the fixture stationary and no remaining special operation.

Browser logs showed the initial viewport warning and the two deliberately tested
rejections, with no additional errors. Unit tests separately cover failed control,
tire loss, invalid starting speed and unavailable mechanisms. This is source
staging evidence; it does not validate a newly packaged release archive.

## December 3 pedestrian and medical checks

Staged `8d42dbc` after another cold backup. Existing vehicles/equipment and the
stationary maneuver fixture loaded successfully. Created two disposable Driver
Actors through the GM interface, retaining the original pedestrian art and linked
quarter-inch tokens. The helper spent its thirty starting points on Paramedic +2;
Driving/Gunnery were explicitly left untrained, rather than granting extra skills.

- The scene encounter enrolled three vehicles and the on-foot helper. A northeast
  step spent one quarter-inch allowance; another step rejected without movement.
  After dropping prone, crawl pace allowed the next phase-two step.
- Standing retained prone position through four phase advances. A reconnect kept
  the pending stand; the fifth advance completed it with stationary pace.
- A second on-foot fixture took three personal damage through the GM action,
  recording zero DP and a fatal injury. After the GM confirmed helper contact,
  the actual first-aid roll was seven plus skill two for nine: success. It stayed
  at zero DP, and a repeated stabilization attempt rejected. Reconnect retained
  the stabilized status and the helper's two restricted Paramedic points.
- Between encounters, thirteen recorded recovery days retained zero DP; one more
  day restored one DP. A subsequent two-point injury saved negative one DP and
  displayed Dead. Natural recovery rejected without changing that result.

No campaign data was used. Logs contained the initial viewport warning and the
three intended rejection messages, with no additional errors. Unit tests cover
road effects, failed treatment, deadline expiry, fatigue and movement ordering;
those broader cases are not claimed as browser-tested here. Minor report cleanup
after this check removes a doubled period and preserves uppercase DP in chat.

## December 3 doors, seats and ignition checks

Staged `dd96613` after a cold backup. Added an impact seat to the existing
disposable maneuver vehicle and assigned its existing Slate pilot with harness
engaged. That character had no on-foot token or earlier boarding state.

- Opening the left door took five phases. The harnessed exit then remained seated
  through fourteen phases and a reconnect; the fifteenth created a quarter-inch
  pedestrian token in a free adjacent square. Its existing avatar was retained.
- Re-entry with the harness selected remained on foot through twenty-four phases.
  Reconnecting retained the one-phase remainder. Completion recorded the seated
  state on phase twenty-five and applied the counter's GM-hidden state.
- Switched off and restarted the vehicle through the driver's sheet. The vehicle
  sheet displayed Starting, and an acceleration request rejected without moving
  it. The open door closed after five phases during startup. Starting remained
  displayed through phase fourteen; phase fifteen reported the running unit.
  Acceleration to five mph then succeeded. The encounter ended normally and its
  speed was returned to zero as a GM fixture cleanup, not a braking action.

The earlier shared-pilot fixture had assignments to two vehicles. Boarding now
identifies the occupied vehicle explicitly; that character cannot operate the
other reserved position remotely. No campaign world was modified. Logs showed
only the initial viewport warning and the intended acceleration rejection.
Open-door damage and cancellation cases are covered by behavioral tests rather
than claimed as live firing checks. A following sheet cleanup hides on-foot
movement controls while a participating character is seated.
## Personal firearm and reload regression — December 3, 2026

Staged committed source `ccaba22` in the isolated task world after cold backup
`regression-world-before-personal-ccaba22`. All participants are disposable
fixtures. Footwork test received a setup service pistol and an extended spare;
the Item sheet displayed personal bulk, damage, vehicle effect and its p. 47
reference without vehicle mount or fabricated DP controls.

Actual pistol attack roll 7 with an explicitly entered +20 test modifier hit
Slate runner's selected tire for two queued damage. The pistol changed 8→7;
the wheelguard absorbed the phase-end hit, changing five→three plastic armor.
A same-turn reload correctly rejected the already-used firing action. On the
next turn, the five-phase reload retained 7/8 and 16/16 ammunition through the
first four phases. Reconnecting preserved one remaining phase and both counts.
Firing during that last phase rejected. The fifth phase completed the swap:
pistol 16/16 at 1.5 GE, removed clip 7/8 at 0.5 GE, total carried bulk unchanged.

The vehicle-to-pedestrian workflow from `0ce055e` was also exercised: the raised
turret gun on Maneuver test vehicle fired at Footwork test using Slate pilot's
saved occupied seat. Actual attack roll 7, explicit +20 modifier, personal target
penalty −3 and damage two were reported. Footwork's GM test armor changed 20→18
only after phase resolution; health remained three. Both encounters ended.
Logs contained the initial viewport warning and the two intended action
rejections, with no additional script/model errors. Automated tests separately
cover burst cover, automatic pedestrian traces, assisted launcher reloads and
interrupted operations; those are not claimed as live checks in this record.
## Personal protection, energy, melee and automatic ground fire — December 3

Staged `325ced2` after cold backup `regression-world-before-protection-325ced2`.
Created a new disposable Protection test character through Foundry's UI, with
its actual thirty starting points allocated to Martial Arts +2. Setup inventory
contained a personal beam rifle, carried power pack, impact body armor and fire
suit: five/five GE while wearing the armor, two internal beam shots and full pack.

- GM five-point fall damage consumed two impact-armor points, preserving three
  health. Removing/re-wearing retained 4/6 armor. Thirty explicitly elapsed
  GM environmental-fire exposures consumed no armor. Removing/re-wearing the
  suit retained those thirty; exposures 31–39 still did no damage, and 40 consumed
  one armor point. A three-point direct flame hit consumed one further armor
  point. Reconnecting retained 2/6 armor and forty suit exposure turns.
- Placed its new occupied-square counter immediately north of Footwork test.
  Actual beam attack rolls four and eight, with explicit +20 test modifiers,
  each rolled four damage. The first consumed an internal shot, 2→1. The second
  used the selected pack, 100→95%, retaining the internal shot. Phase-end armor
  on Footwork changed eighteen→ten; health remained three.
- On the next turn, adjacent unarmed attacks rolled three and ten to hit.
  Martial Arts supplied +1 accuracy and permitted two strikes. Damage dice three
  and two both yielded zero injury after the fist/skill adjustments; reports
  retained those results. The third strike rejected the exhausted allowance.
- Added a setup projected-spike weapon to Maneuver test vehicle. Enabled its
  fixed one-inch automatic ground distance using the seated Slate pilot. No
  shot occurred during phases one–four. The turn-end attack rolled eight,
  total fourteen versus seven, with zero skill/computer/sustained bonuses and
  the +4 ground modifier. It placed a half-inch field and spent one round,
  10→9. Reconnecting retained the one-inch configuration, enabled mode and nine
  rounds. Switched automatic mode off and ended the encounter normally.

Only the initial viewport warning and intended third-melee rejection appeared
in client logs. All changes concern disposable test records. A following display
cleanup rounds reported ground coordinates to three decimal places without
altering their stored geometry.

## Medical gear, backpack access and bayonets — December 3, 2026

Staged `fb5f0b6` after the cold disposable-world backup
`regression-world-before-gear-fb5f0b6`, then staged the storage correction
`6240c5f` and reloaded the client. Created Equipment test through the UI.
The full medical kit occupied six GE and supplied +2 on an actual Paramedic
roll of nine, producing seven after the untrained penalty. Replacing it with
the worn portable kit occupied three GE and supplied +1 on an actual roll of
four, producing one. These checks do not claim additional first-aid healing.

Changing the portable kit from worn to carried retained three GE and 2/2 DP
for nine phases. Reconnecting preserved one phase remaining. The final phase
changed its bulk to five GE, retaining 2/2 DP. An extinguisher's uses were then
explicitly set to nineteen as a GM fixture; a named $20 test-fund entry followed
by the refill action restored twenty uses and left zero funds. Actual spray
rolls and nearby-vehicle reach remain behavioral-test coverage in this batch.

A worn backpack, sporting rifle, attached bayonet and spiked body armor showed
two total GE. Combat storage of the rifle initially exposed a non-enumerable
Foundry document-ID bug; the command rejected before mutation. After the focused
fix and a document-getter regression test, its actual access die of one scheduled
five phases. Reconnecting with one phase left retained the old position; the
last phase stored the rifle and reduced carried bulk to zero. Firing it while
packed rejected without spending ammunition. The retrieval die of four took
twenty phases and retained the attached bayonet and all twenty rifle rounds.
Putting the pack on again used the firing action and the encounter ended.

The GM positioned Equipment test beside Footwork test through Token Configuration
for an isolated adjacent attack. The bayonet rolled eight, total twenty-five
versus eight with an explicit +20 test modifier and untrained Handgunner −2.
Damage die five produced four after the blade adjustment and worn-armor spikes.
Footwork's armor remained ten until phase end, then changed to six; health stayed
three. The encounter ended. No ammunition was used by the blade.

Logs include viewport warnings, movement/action/target validation and the fixed
bayonet-storage rejection. No additional script/model error appeared. Following
sheet cleanup labels blades as melee-only, uses readable pack positions and
limits the loaded-price suffix to equipment that contains ammunition.

## Vest and night-optics regression — December 3, 2026

Staged `ec9ad24` into the same isolated disposable world. Equipment test added
an armored vest initially worn: its existing two-GE rifle/bayonet load became
five GE, with 3/3 vest DP. Combined optics added the remaining one GE. Wearing
them and enabling encounter night displayed −1; GM-recorded paint changed that
to night −3 plus coating −2. Removing the optics ended the coating penalty while
retaining paint on the Item. Named between-encounter cleaning restored the
unpainted worn benefit. The rifle/bayonet was placed in its backpack, reducing
carried bulk to four GE.

An older responding GM browser client duplicated one pistol setup addition.
Closed that client, removed the extra disposable pistol and repeated subsequent
checks with one responding GM session. Older stale verification tabs could not
be closed through their browser controls. This is why the documented single-GM
resolver requirement matters; these observations do not establish multi-GM
command serialization. No production world was involved.

Stored the remaining pistol in the worn vest; bulk returned to four GE without
an access timer. Two one-point adjudicated weapon injuries each actually rolled
six for vest interception, so vest DP stayed three and ordinary body armor
changed three→one. This batch verifies failed interception with actual dice;
successful rolls and combined kit/vest/suit overflow have behavioral tests.

Started an encounter, retrieved the pistol from the vest without consuming its
firing action, then fired at adjacent Footwork test. Actual roll four, explicit
+20 test modifier and visibility −1 produced total twenty-four versus seven.
Two damage resolved at phase end. On the next turn, GM paint exposure removed
night enhancement; actual attack roll five with visibility −5 and sustained +1
produced twenty-two, again for two damage. Pistol ammunition changed eight→six;
Footwork armor changed six→four→two, with health unchanged.

Reconnecting retained enabled night, coated optics, 3/3 vest DP, the stored rifle's
twenty rounds and pistol six/eight. Reset encounter night and recorded named
optics cleaning between encounters, then closed the completed GM client. The
final client log contained only the viewport warning, with no script/model error.

## Same-browser GM command gate — December 3, 2026

Staged `6273431`. The fresh browser startup exposed an init-hook lifecycle error:
the gate tried to read the user before Foundry hydrated it. The client displayed
the default sheet instead of the system sheet. Corrected this in `09e307e`, added
an early-init regression and staged/reopened fresh clients. No shared gameplay
command ran from the failed startup client.

Created disposable Command gate test and opened its sheet in two responding GM
tabs of the same IAB browser. One named $1,000 test-fund command appeared as exactly
$1,000 in both sheets. A loaded $108 service-pistol purchase from the first tab
created one Item and left $892 in both. A purchase from the second created the
second Item and left $784 in both. Closed the first tab; a third purchase from
the remaining client created the third Item and left $676. Reconnecting retained
exactly three pistols and $676. No initialization, command or model errors
appeared after the correction; logs contained the viewport warning only. Closed
both completed clients.

This checks same-origin tabs sharing a browser's locks/storage. Different browser
profiles/devices and unsupported origins retain the single responding active-GM
client requirement. Behavioral checks separately cover stale independent message
snapshots, asynchronous serialization, interrupted claims and storage failures.

## Saved grenade clocks and field payloads — December 3, 2026

Staged `afe5754` and opened one fresh responding GM client. Equipment test added
a one-GE smoke capsule, filling six/six GE. Its timer was first set to two seconds
between encounters. In combat a one-second setting operation retained that old
delay for four phases. Reconnecting preserved one phase remaining and the two-
second Item value; completion changed it to one without activating the device.

Threw toward (11.125, 6.125) on turn two, phase three. Inventory became expended
at zero GE and the sheet recorded landing turn three, phase three, timer ending
turn three, phase five. Ending the encounter rejected. Reconnecting one phase
before arrival retained the flight. Only on arrival did it roll seven versus
nine, direction two, then d6+1 with die three for four squares to the left. The
saved landing was (10.125, 6.125). No cloud appeared until the scheduled turn end;
advancing to turn four, phase one reported field placement. The canvas visibly
showed the resulting one-inch square at that location.

A named $70 test-fund entry then bought a $20 pigment capsule with its $50 impact
fuse, leaving zero funds. Placement in the actor's own square at (11.125, 8.125)
used no landing roll and immediately produced its one-inch field. The following
phase recorded paint on the worn combined optics and displayed face-paint −2
with night disabled. Ended the encounter and closed the client. The final log
contained only the intended active-grenade encounter-end rejection.

Native form validation exposed a coordinate-field step mismatch for valid
quarter-square centers ending in .125. The following template correction permits
decimal target coordinates. Blast/fire, wall bounce and other payload interactions
remain behavioral/core coverage in this batch; they are not claimed as live hits.

## Temporary personal effects: automated and core checks only

The later [December 7 native effect-clock record](personal-effect-clock-verification.md)
tests the exposed adjudicated controls, timers, restrictions and reload boundaries.
The statements below describe this earlier batch. Automatic payload exposure,
built later under #19, is outside both records; its live checks are listed in
#186 and have not been run.

Saved exposure workflows cover actual concussion rolls, later control stun,
night-optic flash duration, gas protection and severe-gas movement, seated weapon/
speed/ignition restrictions, and interrupted reloads with unchanged ammunition.
Installed-core checks verify additive defaults and effect/history round trips.
These controls have not received a live browser check in this batch; automatic
status-grenade payload exposure remains unimplemented.

## Identified internal package: complete-plan

On December 3, 2026, commit `355b14f37271c185b56e59afa8ac52fbe0017a3e`
was packaged as the internal test archive `internal-355b14f.zip` with SHA-256
`fa6f9d1b46e4678b0d4a3cf8c7fdc712e1b80bd94eec4b5fcdc2de1cc352e5d5`.
The archive audit verified all 87 runtime/notice files against corresponding
source, both checksums and the source-commit marker. The exact ZIP was installed
in the task's isolated port-30146 runtime and every installed byte compared to it.

On Foundry 14.370 with Chromium 159.0.8154.6, a new driver, embedded component,
focused name save and close, health 2, component condition 0 and legacy metadata
survived client reload. The second non-GM client reconnected and retained the
5,241-character observer note fixture. Raw results remain in the disposable task
runtime as `internal-355b14f-smoke.json`. GitHub's push checks for that commit
completed successfully (Source and rules checks, run 8).

This is an identified internal package smoke check, not a public release or full
P8 acceptance. The later conditional-control-dice correction is a separate source
increment; this archive's identity must not be relabeled as that later code.
