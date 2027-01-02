# Active TODO list

<!-- github-backlog-index -->
GitHub issues now track ownership and execution status. The [linked issue index](../.github/BACKLOG_ISSUES.md) maps these original entries to their issues, including any work owned by a related repository. Original scope, completion evidence and generated inventories are preserved below; use the linked issue before creating another task.
<!-- /github-backlog-index -->

Updated December 3, 2026. The [roadmap](roadmap.md) records delivered milestones;
this checklist tracks remaining work. Complete items after implementing and
checking their behavior. The installed 0.1.1 candidate is separate from this branch.

## Classic data coverage

- [x] Add seven direct-fire presets: anti-armor gun, three single-rocket sizes,
  light rocket launcher and medium/heavy beams. Check construction totals,
  fractional spaces, ammunition/power, fire ratings and phase-end damage.
- [x] Add enhanced fire suppressant and three-space rotating mount; verify
  suppression thresholds and the van-only capacity restriction.
- [x] Reject acceleration and beam fire after plant loss, preserve braking,
  skip unpowered automatic beams and preflight mixed volleys without spending.
- [x] Persist publication/page references in new preset Item flags and display
  references on Item sheets. Existing Items keep their current data.
- [x] Add all four infrared beam sizes with doubled purchase cost, cloud
  attenuation, saved configuration and power/phase-end damage checks.
- [x] Add disposable six-rocket pods, separate hit/damage rolls, permanent
  destruction of live rockets and one combined damage hazard.
- [x] Add improved mines and timed burning oil, including wheel-triggered mine
  blasts, nearby tire damage, repeated oil exposure and the remaining smoke cloud.
- [x] Check solid road hazards on movement rather than stationary phase ticks;
  let a dropper leave a new field and check its own field normally on reentry.
- [x] Report actual road-hazard trigger/damage rolls, nearby tire outcomes,
  underbody damage and field removal during movement and timed exposure.
- [x] Add aimed projected spikes with ground coordinates, persistent spike fields
  and the distinct direct-tire accuracy penalty and phase-end damage.
- [x] Add saved fixed-distance automatic projected-spike ground fire, ordinary
  ground accuracy and field placement, with safe legacy and obstructed-shot handling.
- [x] Add projected-spike pedestrian targets with the distinct direct-fire penalty
  and phase-end personal armor/injury; direct hits do not create a road field.
- [x] Audit remaining Classic equipment against pp. 45-59. Implement special
  actions before exposing grenade ammunition and other accessories.
  The [equipment audit](classic-equipment-audit.md) lists each entry's state,
  the special actions are implemented, and the remaining live Foundry 14.371
  checks passed on `origin/main` `8d4cebba`
  ([#9 live checks, part 6](https://github.com/sachamm/ballistic-asphalt/issues/9#issuecomment-8087170066),
  #186). Independent rules verification continues under #34.
  The [selected component values](vehicle-component-values-contract.md) have an
  independent source-approved numeric oracle; broader catalogue and source
  verification continues under #34.
- [x] Add remote-only and dual-trigger mine layers (p. 32), with remote detonation
  as a firing action by the laying vehicle's crew; dual mines cost double.
- [x] Implement extra magazines, feed selection, paid reloads and staged disposable
  launcher replacement; keep service actions separate from design recalculation.
- [x] Track mixed grenade ammunition in exact load order and resolve each round's
  effect as part of the remaining equipment work (twelve supported payloads on the
  vehicle grenade launcher, the four status grenades included since #19; sheet UI
  and live verification remain separate).
- [x] Complete linked equipment, aiming aids and their crew/weapon assignments,
  dependency destruction, wheel protection, roll cages, seats and aerodynamic aids.
  All slices are implemented and the remaining live Foundry 14.371 checks passed
  on `origin/main` `8d4cebba`
  ([#11 live checks, part 6](https://github.com/sachamm/ballistic-asphalt/issues/11#issuecomment-8087182845),
  #186); independent rules verification continues under #34.
- [x] Add station/type-limited/neural aiming aids with crew and weapon assignment,
  non-stacking bonuses, automatic-fire exclusion and plant-dependent destruction.
- [x] Destroy installed suppressants with their power plant and ram faces with
  their front armor; preserve cargo spares and do not revive dependent gear on plant repair.
- [x] Configure explicit ordinary/smart links, nested groups, single-weapon fire,
  mixed dropped effects and complete-volley preflight before ammunition is spent.
- [x] Add linked unlike direct-fire weapons with an explicitly chosen aimed type
  and immediate unaimed shots from the others, including no-target expenditure.
- [x] Fire ordinary links that mix weapons with concealed turrets or guard
  actuators (p. 57), starting the mechanisms in the same firing action; smart
  links take mechanisms under the same rules (p. 58; Sacha, 2026-12-23, #219).
- [x] Add night searchlights (plain and armored): per-turn tracking that removes
  the darkness penalty, blinding at −10 to fire, and −3 shots at the light
  (vehicle and hand weapons; hand weapons damage the light only through their
  vehicle-damage profile or a point-blank hit on a stationary vehicle).
- [x] Apply searchlight tracking and blinding to area sweeps, tripods and melee,
  and +D3 to a blinded driver's maneuvers.
- [x] Apply searchlight tracking and blinding to grenades: no night penalty at a
  point on a tracked counter, and −10 for a thrower or launcher in a blinded vehicle.
- [x] Add portable shop cases ($1,000, 75 lb, one space, 2 DP; at most four) and
  require a working case for the +1 field tool, with a per-attempt part search.
- [x] Add the $100 front brush blade, excluded with bumper spikes, destroyed with
  the front armor and clearing D2/D3 small trees without a hazard roll.
- [x] Add car/trike body blades priced as three plastic armor points, with the
  adjacent-pass strike, roll destruction and $20 imitation blades.
- [x] Add front/rear bumper spikes priced as five armor points, with a separate
  collision die at the contact facing and facing-armor destruction.
- [x] Add decoy ram faces priced as five front armor points, with no collision
  effect, front-armor destruction and the cycle/ordinary-trike exclusion.
- [x] Add original-construction roll frames with family-specific cost/weight,
  roll immunity for internals and rounded-up half internal ram damage.
- [x] Assign impact seats to pre-seated crew, persist harness state and halve
  only the protected occupant's collision/roll share; exclude cycles.
- [x] Add anti-lock braking with rapid-deceleration tire protection and a D1
  reduction to adverse road/oil modifiers during braking.
- [x] Add adaptive suspension with reversible on-road HC, a two-point wheel-loss
  penalty and ordinary D6 checks in place of forced handling/crash loss.
- [x] Add front/rear aerodynamic stabilizers, independent material pricing,
  speed-dependent HC/maneuvers and end-armor/cumulative-damage destruction.
- [x] Add fixed wheelguards with family/location profiles, material/weight
  limits, interception, penetration and HC restoration after destruction.
- [x] Add retractable wheelguard pairs and timed firing-action deployment,
  retaining protection/HC until completion and clearing invalid saved operations.
- [x] Extend paid armor service to wheelguard plastic/metal layers, preserving
  failed-attempt damage/funds and restoring interception/HC only after repair.
- [x] Add timed impact-seat entry/exit to the pedestrian boarding workflow
  (five/three turns harnessed, one turn unharnessed).
- [x] Resolve automatic fire against the crossed movement pose and preserve all
  participants' traces until every automatic weapon has checked them.
- [x] Include turret weapons between top armor and the interior for vertical
  penetration; preserve the distinct called-turret side-shot overflow rule.
- [x] Add concealed turret construction and timed crew deployment, prevent hidden
  turret fire/targeting, reject unavailable mounts and stop legacy automatic mounts.
- [x] Add universal turret variants (+$1,000, no weight or space) and the street-level
  elevated-target check they bypass, applied to attacks from the counters' saved
  elevations together with the −1 per ten feet to a higher target (p. 37).
- [x] Add searchable equipment selection with combined text/kind queries, weapon
  and component filters, match counts and an empty-result installation guard.

## Remaining Classic workflows

- [x] Complete advanced maneuvers, jumping/falling, terrain and obstacles with
  sourced rules, deterministic checks and scene controls (#12). Later slices:
  fall heights between and beyond the printed rows (#282), arena walls and
  pedestrian bunkers (#290), curbs, crash barriers and banked turns (#292),
  the arena wall follow-ups and transferring counters between scene levels
  when they land (#623). Live Foundry verification is separate, listed
  under #186.
- [x] Add two-stage bootlegger reversals and T-stops with saved turn-start speed,
  diagram-based geometry, tire wear, control/crash modifiers and persistent continuation.
- [x] Add D0 evening-out onto the quarter-inch grid after a maneuver (Classic p. 14).
- [x] Correct controlled-skid firing and next-phase deceleration timing; retain
  unfinished skid distance across fractional moves and defer wear until completion.
- [x] Start crash firing penalties immediately, schedule crash movement for the
  next phase, preserve worse subsequent crashes and check grounded slide contact.
- [x] Send every crash along its direction of travel (Crash Table 1, p. 17), so a
  reversing vehicle crashes backwards from hazards, maneuvers, jumps and hits too.
- [x] Persist GM-set per-vehicle road conditions, apply weather/gravel/banked-turn
  difficulty, off-road family/suspension/tire handling and off-road crash modifiers.
- [x] Check ordinary car off-road wear at turn beginnings, honor equipment
  exemptions, stop wear at depleted underbody armor and retain shared tire-loss effects.
- [x] Add terrain-region detection and the remaining water,
  ditch, debris and obstacle workflows; road-condition selection does not cover these.
  (Region detection, debris, obstacles, water and ditch hazards, and surface
  Regions that set road conditions, water deceleration and the water maneuver
  cap, ditch falls, vehicles and rubble, pedestrian rubble movement and fire, the GM Region terrain form, tire
  targeting and dropped weapons in water, off-road roll damage, and debris and
  obstacles produced by damage, drowning out, once-per-phase repeat entries, water
  on a running bootlegger or T-stop, and pedestrians in water and ditches (#278)
  are done; see docs/rules-sources.md. Live Foundry v14 verification remains
  separate, listed under #186.)
- [x] Finish cycle/trike handling, damage, sidecars and firing arcs; construction
  support alone does not establish complete gameplay support (deterministic rules,
  saved service workflows, sidecars, jettison, cycle blades, targeting modifiers,
  hit-location tables and automated tests added; sheet UI and live Foundry
  verification remain separate).
- [x] Select Cyclist/Driver by vehicle configuration, persist untrained handling
  penalties, use trike side/front firing arcs and links, and place reversed-trike wheels correctly.
- [x] Use square cycle counters and scale vehicle footprints to the scene grid;
  recalculate around token centers and preserve custom artwork.
- [ ] Implement pedestrians, personal equipment, grenades and associated skills.
- [x] Add ordinary personal firearm loadouts with GE limits, setup/paid purchases,
  personal skill, vehicle damage profiles, side arcs, ammunition and shared firing actions.
- [x] Add timed personal clip swaps and anti-armor shell reloads, paid ammunition,
  extended-clip bulk, actual spare inventory and adjacent-helper timing.
- [x] Add personal beam/magnetic weapons, separate internal/pack power and
  ammunition, shared pack capacity, paid clips and recorded GM recharge rulings.
- [x] Add worn standard/heavy/impact/concealed body armor, preserved condition,
  carrying/running/reflex penalties, impact protection and actual heavy-armor fire rolls.
- [x] Add worn fireproof suits, cumulative environmental exposure, timed damage,
  direct-flame reduction and single-application crew penetration/overflow.
- [x] Complete carried/medical gear, blades and grenade flight/fuses;
  ordinary firearms and body armor do not cover these (#16; its live Foundry
  checks passed on December 25, 2026).
- [x] Add the p. 47 hand-held grenade launcher: ordered five-round loads, paid
  rounds, spare five- or ten-round clips with the one-turn reload (p. 45), on-foot
  firing through the shared grenade flight/landing/fuse lifecycle
  and firing from a vehicle at the p. 34 hand-weapon penalties.
- [x] Add the p. 47 walkie-talkie as carried gear with its price, bulk and range;
  Classic gives it no action or procedure to automate.
- [x] Add the p. 34 cargo box of 12 grenades: packing, one-turn retrieval by
  anyone aboard, and GM prompts when it is hit or the vehicle burns.
- [x] Verify deterministic grenade flight/timer clocks, natural-roll deviation,
  independent scatter distances, adjacent placement and reflected bounce helpers.
  Saved delivery, fuses, effect resolution and inventory controls remain below.
- [x] Add saved on-foot smoke/paint/burning-oil/inert grenades, timed fuse setting,
  initial impact-fuse purchases, actual landing/bounce dice, persistent cloud/slick
  effects and encounter-end guards for unresolved projectiles.
- [ ] Complete explosive/status grenade payloads, moving-vehicle throws,
  in-flight solid-object history, retrieval and launcher ammunition/load order.
  The status payloads are done (#19).
- [x] Add fragmentation, needle, thermal and smoke/fire grenade blast profiles,
  shared actual payload dice, physical cover, nearby tires, phase-end injury and fire.
- [x] Finish exposed riders and grenade interactions with buildings and other
  destructible scene objects (#18). Flechette blasts reach exposed riders.
  Structural blasts damage fixed obstacles and open walls on rectangular
  building Regions. Collapse leaves rubble, hits occupants and scatters debris.
  See rules-sources for the rider and obstacle readings. Concussion, flash,
  tear gas and foam are automatic (#19). Live building checks stay on #186.
- [x] Verify concussion cover/duration, flash/night-optic duration and irritant
  severity clocks, including later stun time and non-stacking gas penalties.
- [x] Persist temporary effect clocks, apply movement/crew/attack restrictions,
  provide GM-adjudicated exposure and elapsed time, and interrupt unavailable reloads.
- [x] Connect automatic payload exposure before exposing the remaining status grenades
  (#19): concussion, flash, tear gas and foam grenades apply their effects
  automatically and are sold as presets and launcher rounds. Tear gas going off
  inside a vehicle reaches everyone aboard without a gas mask (#17). Left with
  the GM or unbuilt: open-top crews as exposed riders, and fires the system does not
  record (burning tires, people and buildings), which foam cannot put out.
  [Native saved-effect controls and clocks](personal-effect-clock-verification.md)
  have bounded exposure/time/admission/reload evidence; live Foundry
  verification of the automatic payloads and clocks has not been run and is
  tracked in #186. The [internal on-foot proposal planner](status-exposure-plan-contract.md)
  is tested without production adoption or new inventory.
- [x] Add full-load medical kits and carried mechanic tool cases/compact tools,
  actual working-item bonuses and damage-dependent availability.
- [x] Add portable medical-kit wear/interception, actual +1 medical bonus,
  saved two-second equipment changes and correct personal/crew damage overflow.
- [x] Add portable fire extinguishers with finite uses, actual fuel-dependent
  rolls, shared firing actions, adjacent/occupied reach and flat-price refills.
- [x] Add backpacks and vests, remaining gas/vision gear and tripod workflows.
- [x] Add tripod weapons, external tripod magazines, gunshields (1–4 vehicular-component
  interception), Gunner-skill (-2 untrained) firing, battery requirement, two-space
  cargo accounting and three-space vehicle tripod gunners (sheet UI and live checks remain separate).
- [x] Add separate backpack contents, carried/worn/laid-down positions, saved
  scene reach, firing-action changes and timed access without free ammunition or attacks.
- [x] Add worn/carried vests, typed slots, separate contents, free worn access,
  compact-tool storage and seated access without bypassing firing or reload actions.
- [x] Add armored-vest interception, preserved DP, two-way body-armor compatibility
  and consistent portable-kit/suit/crew overflow using each actual die once.
- [x] Add masks, night optics and combined gear, persistent paint/cleaning,
  built-in heavy-armor gas protection and explicit encounter-night attack modifiers.
- [x] Add adjacent unarmed/improvised melee, repeating Martial Arts bonuses,
  turn-wide half-movement limits and firearm destruction when clubbing vehicle armor.
- [x] Add blade/bayonet attacks with an explicit combined Handgunner/Martial Arts
  profile, rifle attachments, no added mounted bulk and stored-weapon restrictions.
- [x] Add setup/paid armor spikes with preserved DP and worn, intact melee bonuses.
- [x] Enroll on-foot scene tokens in encounters; add scaled occupied squares,
  quarter-inch/diagonal movement, speed order, prone/crawling/standing and saved
  sprint/rest accounting. Stairs and attacks remain separate.
- [x] Add on-foot spike checks, consecutive oil-slip thresholds, timed standing
  checks on oil and turn-end burning-oil injuries; exclude pedestrian mine triggers.
- [x] Add stationary boarding through reserved crew positions, timed doors and
  open-door damage, explicit occupant state, safe exit placement and vehicle startup.
- [x] Add immediate jumps from moving on-road vehicles with ram injury at 10 mph
  less, impact-armor-only protection, adjacent landing and next-turn action. Off-road
  jump injury stays GM-adjudicated; live Foundry verification remains separate.
- [x] Add obstacle pick-up, carrying and put-down on terrain Regions: one-turn handling,
  one square per turn, no weapon use and immovable potholes. The GM release for
  incapacitated carriers and orphan recovery follow separately. Live Foundry
  verification remains separate.
- [x] Let a cycle's rider push it backward at 2.5 mph without the engine (Classic p. 14);
  other cycle reverse speeds stay refused. Someone on foot can walk a riderless
  cycle or push it back, by Sacha's house rule.
- [x] Add graded Climbing checks for trees, fences and GM-graded buildings to the
  ordinary skill check. In encounters, climbs and falls include graded scene edges, drops onto
  vehicles, walked cycles and retrying a rolled injury after a failed save (#621).
- [x] Add GM-called ordinary and quick contests of skills between two characters,
  each side rolling its own skill, wounds and modifiers.
- [x] Target pedestrians with vehicle weapons, using posture/GM-recorded cover,
  minimum injury, phase-end personal damage and automatic crossed-position checks.
- [x] Reconcile matching Compendium projectile burst radii with explicit field
  provenance; apply nearby personal burst injuries with wall/vehicle cover.
- [x] Complete grenade/mine burst interactions and multi-person area sweeps with
  defender casualty selection; direct projectile bursts do not complete these
  (mine 1-inch pedestrian bursts and area-effect sweeps with contiguous defender/contested
  casualty selection implemented; sheet UI and live verification remain separate).
- [x] Preserve negative character DP, distinguish fatal/rescued/dead casualties,
  record the twenty-turn first-aid window and one rescue chance, award Paramedic
  use points and track natural recovery without healing during first aid.
- [x] Add sourced component repair, one-time jury-rigging, armor repair and
  component salvage, with recorded service time and inventory; remove free repair/refill from design recalculation.
- [x] Debit sourced self-repair parts costs from vehicle funds, preserve failed
  attempt time, and price generated power units from their design specifications.
- [x] Add character skill checks and advancement, restricted/general points,
  training money/downtime, mechanic training earnings, prestige and campaign transactions.
- [x] Add a one-time, GM-initialized 30-point starting skill allocation with free
  baseline skills, no training charges and the distinct untrained gunnery penalty.
- [x] Add tire salvage/replacement and matching-tire installation; preserve
  removed-tire state and distinguish first/last tire loss in paired wheel positions.
- [x] Distinguish whole-wheel destruction, force the family-specific crash
  threshold, block steering/speed changes and apply 30 mph-per-turn coasting.
- [x] Install supported salvaged components without restoring their condition,
  preserve stock across failed attempts, and transfer salvage between owned vehicles.
- [ ] Extend collision geometry and conforming movement beyond GM positioning.
  - [x] Resolve collisions with DP-rated fixed-obstacle Regions (Classic p. 22).
  - [x] Preview a vehicle collision on the sheet before the roll: the command's own
    refusal or plan (type, facings, ram dice, damage factors, speeds after, hazards).
  - [x] Resolve exterior overflow, approach arcs, a new blow during contact,
    movement after a hit and ordered pairs in a pile-up (#580, #581, #582, Q73).
    Pushes turn the struck vehicle about a corner its driver may choose, on straight moves
    and ordinary maneuvers. See the limits in rules-sources.md.
  - [x] Draw the same plan on the canvas while the GM panel is open: both impact faces,
    the contact point and an outcome label, client-side only (live rendering check pending).
  - [ ] Fixed-obstacle limits: an outside edit that lands inside one of the
    collision's own writes is detected afterwards and interrupts the collision,
    but is not prevented (Foundry has no conditional update); for the obstacle,
    the report names the terrain the outside edit left so the GM can restore it. Its encounter
    writes go through the encounter store, so a stale save on the active GM
    cannot erase its contact record; writes from a second GM client remain the
    store's documented limit. Option tagging through embedded, flag and setting
    saves needs a live v14 check by a human.
- [x] Record original chassis/suspension, lock the sheet choices after first build
  and reject changed choices on rebuild or encounter start; identify legacy snapshots.
- [x] Buy supported campaign weapon presets with a separate quote, original-slot
  matching, retrofit surcharge and paid stock retained across failed installation.
- [x] Extend paid modifications to remaining accessories, armor and other part
  categories after verifying their installation procedures and original profiles.
  Built under #23. See "Paid modifications close-out audit" in
  [rules sources](rules-sources.md) for the PRs, rulings, house rule, limits and
  the live Foundry checks still to do.

## All classic sourcebooks

- [x] Start a [publication and collection checklist](sourcebooks.md) from publisher
  listings, including rulebooks, catalogues, guides, magazines and maps/scenarios.
- [x] Record Sacha's confirmed starting collection and prioritize it. Other titles
  remain unconfirmed; exact physical printings and additional expansion sets await audit.
- [x] Locate official digital editions and public previews for the starting
  collection: 25 PDF listings/previews, full Classic rules already available.
- [x] Record the [exact editions](third-party-references.md) the rules follow; keep
  text extraction status and checksums outside Git.
- [ ] Fill the [remaining reference gaps](third-party-references.md):
  Aeroduel, Boat Wars and a working Vehicle Guide 3 first, then Best of ADQ and atlases 5/7. Expansion Sets 7/8
  can wait. Original Pocket Box (1981), first-edition Compendium (1989) and Crash City (2nd ed.)
  were dropped from acquisition scope by Sacha on December 31, 2026 ([#24](https://github.com/sachamm/ballistic-asphalt/issues/24)).
- [x] Centralize external reference copies at
  `C:\Users\sacha\Projects\references\ballistic-asphalt`; a reference copy of
  Catalog from Hell is held outside Git (see [external references](reference-ingestion.md)).
- [x] Audit the references for completeness and printed/PDF page mappings;
  verify numeric data and filtering decisions against rendered pages before implementation.
  All 21 full PDFs and 25 previews were viewed; the [scan audit](scan-audit.md) has the results. The numeric check covers
  figures the system already uses. Check any new figure against its page before entering it. Vehicle Guide 3 is incomplete.
- [x] Reconcile the owned Compendium and 2035/2036/2038/2039 catalogues first, then
  audit the other owned supplements for additional mechanics and equipment. Keep
  differing editions in explicit profiles rather than replacing Classic (2014).
  Done: every owned rulebook, catalogue and supplement except the vehicle guides and
  atlases, which the [guide audit](guide-atlas-audit.md) covers. See the
  [reconciliation index](reconciliation/README.md) for the results and the work lists. Aeroduel and Boat Wars are
  not owned; reconcile them if copies arrive ([#24](https://github.com/sachamm/ballistic-asphalt/issues/24)).
- [ ] Add data from **all classic sourcebooks**, publication by publication:
  neutral AI-assisted names, independently written descriptions, verified fields,
  original examples/art, page references, errata decisions and focused tests.
  Assess catalogue compilations and expressive entries individually.
- [ ] Cover trucks/trailers, gasoline engines/racing, boats, hovercraft, aircraft,
  military vehicles and other sourcebook families after implementing their rules.
  Combustion engine trips now settle wear checks and save the results (#596).
- [ ] Audit guides, atlases, scenarios and magazines for unique mechanics. Record
  duplicate or expressive material explicitly; renaming a stock design, map,
  story or copied description does not make an original replacement.
  Vehicle Guides 1 and 2, Combat Showcase and Road Atlases 1–4 and 6 are done: see the
  [guide and road atlas audit](guide-atlas-audit.md). Vehicle Guide 3 has missing pages, Road Atlases 5
  and 7 and Expansion Sets 7 and 8 are only previews, and there is no copy of Best of ADQ.
- [x] Establish an [external publication/section/page ledger](coverage-ledger.md)
  with explicit review states, missing titles, source checksums and separate
  preview identities; continue filling it as each source is audited.

## Verification and release follow-up

- [x] Verify GM/player Item references, owner saves, observer restrictions,
  encounter resource locks and reconnects in the disposable task runtime.
- [x] Live-test burning-oil firing through the GM and next-phase ignition across
  independent clients; verify current saved magazine/service/campaign state after restart.
- [x] Finish [representative browser firing checks for current weapon families](weapon-family-browser-verification.md):
  all 29 vehicle presets, 16 ranged personal profiles and blade melee, plus scoped
  target/power variants. Full release, source and human/AT gates remain separate.
- [ ] Verify [supported saved-data upgrades](saved-data-upgrade-plan.md) using disposable worlds;
  [bounded internal-alpha archive/load/save/pending/restore evidence](saved-data-upgrade-verification.md)
  and [timed-state/injected-write-failure evidence](saved-data-upgrade-failure-verification.md)
  retain public-predecessor, crash/network interruption and broader recovery gaps.
- [x] Serialize and deduplicate GM commands across tabs in the same browser with
  Web Locks and bounded message-ID claims; other browser profiles/devices and
  unsupported origins still require one responding client for the active GM user.
- [x] Keep caught failure text out of public reports and chat cards. The reason
  goes to the GM's notice or the GM's error notice
  ([architecture](architecture.md), #190). A foreign error rethrown unchanged
  still shows its own message on the card.
- [x] Prepare hosting/update channels and release automation when requested,
  following [the release policy](releasing.md). Release `0.2.0-alpha.1` is
  published on GitHub Releases (`v0.2.0-alpha.1`) and offered on the testing
  update channel (`channels/testing/system.json`); the stable channel and later
  releases remain separate (#32).
- [x] Prepare [automated checks and identified candidate bundles](release-automation.md),
  separate channel metadata, matching-source archive audits and verification records.

Behavioral tests run alongside source, external Classic prose comparison
and installed Foundry model/template checks. Focused GM browser checks are recorded
in live-verification.md; broader gameplay and sourcebook completeness remain open.
