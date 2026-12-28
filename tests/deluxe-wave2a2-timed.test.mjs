// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";

import {CLASSIC_RULESET, DELUXE_RULESET} from "../module/rules/ruleset.mjs";
import {
  RADAR_GUIDED,
  WIRE_GUIDED,
  closePenalty,
  jammerMinute,
  jammerTick,
  missileMaxPhases,
  missileModifiers,
  missileSpec,
  missileSpeed,
  missileSpent,
  missileStep,
  missileTargetModifier,
  wgmArmed,
  wgmLaunchAllowed
} from "../module/rules/guided-missiles.mjs";
import {
  evaluateGrenadeRetrieval,
  grenadeFuseConfig,
  grenadePhaseStatus,
  grenadeSchedule,
  grenadeTimerSetting
} from "../module/rules/grenades.mjs";
import {
  concussionEffects,
  controlsAvailable,
  flashEffects,
  irritantEffects,
  personalImpairment,
  sightPenalty
} from "../module/rules/personal-effects.mjs";
import {
  fuseArmed,
  fuseArmingPhases,
  fuseArmingRefusal,
  fuseRecord
} from "../module/rules/proximity-fuses.mjs";
import {
  advanceEscapeFlight,
  ejectionDue,
  ejectionSeatTriggerPlan,
  planHangGliderMove,
  startEscapeClimb
} from "../module/rules/escape-gear.mjs";
import {concussionPhases} from "../module/rules/ram-concussion.mjs";
import {makesFlameSmoke} from "../module/rules/flame-smoke.mjs";
import {gasInside, tearGasRoll} from "../module/rules/tear-gas.mjs";
import {exposedRiderGrenadeEffect} from "../module/rules/grenade-interactions.mjs";
import {planLinkedDeployment} from "../module/rules/linked-deployments.mjs";
import {
  panelMovePhases,
  panelMoveRecord,
  panelPhasesLeft,
  panelStatus
} from "../module/rules/solar-panel.mjs";
import {
  stationPhasesLeft,
  stationSetUpRecord,
  stationSetupPhases,
  stationStatus
} from "../module/rules/earth-station.mjs";
import {windShellOperation} from "../module/rules/wind-shell.mjs";
import {flightLanding, jumpTakeoff, readAirborne} from "../module/rules/airborne.mjs";
import {hullChange} from "../module/rules/amphibious.mjs";
import {jacketInterval, rupture, tankPhases, waterTime} from "../module/rules/aquatic-gear.mjs";
import {CATALOG_FLIGHT, CLASSIC_FLIGHT, flightRuleSet, rampSpeedChange} from "../module/rules/catalog-flight.mjs";
import {catalogFall, catalogTakeoff} from "../module/rules/catalog-airborne.mjs";
import {jetFlight} from "../module/rules/jet-flight.mjs";
import {chaffPhases} from "../module/rules/chaff.mjs";
import {cloudBombDue, cloudBombFuse, cloudBombRecord} from "../module/rules/cloud-bombs.mjs";
import {convertibleStatus} from "../module/rules/convertible-top.mjs";
import {shellPhases} from "../module/rules/drag-racing.mjs";
import {fireBombBurnPhases, singleShotReloadSpec} from "../module/rules/dueltrack-weapons.mjs";
import {flameCloudTiming, footBurnDue} from "../module/rules/flame-clouds.mjs";
import {flareBurning, flarePhases, flareRecord} from "../module/rules/flares.mjs";
import {rooftopMoveCheck, rooftopPacePhases, rooftopStandPhases} from "../module/rules/moving-boarding.mjs";
import {navalStep} from "../module/rules/naval-ordnance.mjs";
import {pedestrianDischargerSetupPhases} from "../module/rules/pedestrian-dischargers.mjs";
import {explosivePhaseStatus} from "../module/rules/personal-explosives.mjs";
import {portableKitChange, portableKitChangePhases} from "../module/rules/personal-gear.mjs";
import {guidanceTick} from "../module/rules/radio-control.mjs";
import {remoteIgnitionPlan, remoteOperator} from "../module/rules/remote-ignition.mjs";
import {sunroofStatus} from "../module/rules/sunroof.mjs";
import {swimFinsChange} from "../module/rules/swim-fins.mjs";
import {decoyStep} from "../module/rules/torpedo-decoy.mjs";
import {programTimer, timerDue, timerText} from "../module/rules/weapon-timer.mjs";
import {planGyroReload} from "../module/rules/gyrosluggers.mjs";
import {
  advanceNeedleDrug,
  planRifleGrenadeAttach,
  planRifleGrenadeRemove,
  planRifleGrenadeShot,
  stunGunEffects
} from "../module/rules/cfh-personal-weapons.mjs";
import {anchorStep} from "../module/rules/boats.mjs";
import {breathHoldStatus, swimStatus} from "../module/rules/compendium-skills.mjs";

const deluxeState = (turn, phase, id = "enc-d") => ({
  id,
  active: true,
  turn,
  phase,
  rules: {ruleset: DELUXE_RULESET}
});

const classicState = (turn, phase, id = "enc-c") => ({
  id,
  active: true,
  turn,
  phase
});

test("guided-missiles: Deluxe 2-shot RGM/WGM mechanics and 10-phase jammer clock vs Classic", () => {
  assert.equal(missileSpeed(), 4);
  assert.equal(missileSpeed({ruleset: DELUXE_RULESET}), 2);
  assert.equal(missileMaxPhases(), 25);
  assert.equal(missileMaxPhases({ruleset: DELUXE_RULESET}), 36);

  const rgm = missileSpec(RADAR_GUIDED, {ruleset: DELUXE_RULESET});
  const wgm = missileSpec(WIRE_GUIDED, {ruleset: DELUXE_RULESET});
  assert.equal(rgm.shots, 2);
  assert.equal(rgm.maxRange, 72);
  assert.equal(rgm.maxPhases, 36);
  assert.equal(wgm.shots, 2);
  assert.equal(wgm.armingDistance, 12);
  assert.equal(wgm.launchSpeedMph, 0);

  assert.equal(wgmLaunchAllowed({firerSpeed: 0, ruleset: DELUXE_RULESET}), true);
  assert.equal(wgmLaunchAllowed({firerSpeed: 10, ruleset: DELUXE_RULESET}), false);
  assert.equal(wgmLaunchAllowed({firerSpeed: 20, ruleset: CLASSIC_RULESET}), true);

  assert.equal(wgmArmed(11.5, {ruleset: DELUXE_RULESET}), false);
  assert.equal(wgmArmed(12, {ruleset: DELUXE_RULESET}), true);
  assert.equal(wgmArmed(4, {ruleset: CLASSIC_RULESET}), true);

  assert.equal(closePenalty(8), -4);
  for (const [distance, penalty] of [[0, -6], [8, -4], [16, -2], [16.01, -1], [20, -1], [20.01, 0], [24, 0], [28, 0]]) {
    assert.equal(closePenalty(distance, {ruleset: DELUXE_RULESET, kind: RADAR_GUIDED}), penalty);
    assert.equal(closePenalty(distance, {ruleset: DELUXE_RULESET, kind: WIRE_GUIDED}), 0);
  }

  const wgmMods = missileModifiers({range: -3, visibility: -2, speed: -1}, {
    kind: WIRE_GUIDED,
    penalty: -2,
    bonus: 2,
    ruleset: DELUXE_RULESET
  });
  assert.equal(wgmMods.range, 0);
  assert.equal(wgmMods.closeRange, 0);
  assert.equal(wgmMods.visibility, -2);
  assert.equal(wgmMods.guidance, 2);

  assert.equal(missileTargetModifier({isTarget: true, ruleset: DELUXE_RULESET}), -6);
  assert.equal(missileTargetModifier({isTarget: false, ruleset: DELUXE_RULESET}), -10);

  // Guided step (2"/ph) and uncontrolled straight flight on lost guidance/LOF.
  const guided = missileStep({x: 0, y: 0}, {x: 0, y: -10}, undefined, {
    ruleset: DELUXE_RULESET,
    controlled: true,
    phasesFlown: 0,
    distanceFlown: 0
  });
  assert.equal(guided.arrived, false);
  assert.equal(guided.distance, 10);
  assert.equal(guided.x, 0);
  assert.equal(guided.y, -2);
  assert.equal(guided.distanceFlown, 2);

  const guidedOverride = missileStep({x: 0, y: 0}, {x: 0, y: -10}, 3, {
    ruleset: DELUXE_RULESET,
    controlled: true,
    phasesFlown: 0,
    distanceFlown: 0
  });
  assert.equal(guidedOverride.arrived, false);
  assert.equal(guidedOverride.y, -3);
  assert.equal(guidedOverride.distanceFlown, 3);

  // Arrival preserves `from` coordinates for final-stretch LOF/cover and provides `impact` and `distance`.
  const arrived = missileStep({x: 0, y: -8.5}, {x: 0, y: -10}, undefined, {
    ruleset: DELUXE_RULESET,
    controlled: true,
    phasesFlown: 4,
    distanceFlown: 8.5
  });
  assert.equal(arrived.arrived, true);
  assert.equal(arrived.distance, 1.5);
  assert.equal(arrived.x, 0);
  assert.equal(arrived.y, -8.5);
  assert.deepEqual(arrived.impact, {x: 0, y: -10});

  const straight = missileStep({x: 0, y: 0}, {x: 10, y: 10}, undefined, {
    ruleset: DELUXE_RULESET,
    heading: 90,
    controlled: false,
    phasesFlown: 35,
    distanceFlown: 70
  });
  assert.equal(straight.controlled, false);
  assert.equal(straight.distance, 2);
  assert.ok(Math.abs(straight.x - 2) < 1e-6);
  assert.ok(Math.abs(straight.y) < 1e-6);
  assert.equal(straight.spent, true);

  assert.equal(missileSpent(25), true);
  assert.equal(missileSpent(25, {ruleset: DELUXE_RULESET}), false);
  assert.equal(missileSpent(36, {ruleset: DELUXE_RULESET}), true);

  assert.equal(jammerMinute(), 300);
  assert.equal(jammerMinute({ruleset: DELUXE_RULESET}), 600);
  const dTick = jammerTick({encounter: "enc-d", through: 598, phases: 599}, deluxeState(60, 10), {ruleset: DELUXE_RULESET});
  assert.equal(dTick.cost, 1);
  assert.equal(dTick.meter.phases, 0);
});

test("grenades: Deluxe delay 0..5s, 10-phase flight/timer, and preserved Classic 1..5s", () => {
  assert.throws(() => grenadeFuseConfig({delay: 0}), /from 1 to 5/);
  assert.equal(grenadeFuseConfig({delay: 0, ruleset: DELUXE_RULESET}).delay, 0);

  const dTimer = grenadeTimerSetting(deluxeState(1, 7), {delay: 0, currentDelay: 1, ruleset: DELUXE_RULESET});
  assert.equal(dTimer.startedAt, 6);
  assert.equal(dTimer.completesAt, 16);

  // Deluxe delay 0 at turn 1 phase 4 (stamp 3) -> stopsAt 3 -> detonatesAt end of turn 1 (stamp 9).
  const dZero = grenadeSchedule(deluxeState(1, 4), {delay: 0, ruleset: DELUXE_RULESET});
  assert.deepEqual(dZero, {activatedAt: 3, landsAt: 13, detonatesAt: 9});
  const dZeroFlying = grenadePhaseStatus({status: "flying", fuse: "timer", landsAt: 13, detonatesAt: 9}, deluxeState(1, 10), {endPhase: true, ruleset: DELUXE_RULESET});
  assert.equal(dZeroFlying.shouldLand, true);
  assert.equal(dZeroFlying.shouldDetonate, true);

  // Deluxe delay 2 at turn 1 phase 3 (stamp 2) -> landsAt 12, stopsAt 22 -> detonatesAt 29.
  const dTwo = grenadeSchedule(deluxeState(1, 3), {delay: 2, ruleset: DELUXE_RULESET});
  assert.deepEqual(dTwo, {activatedAt: 2, landsAt: 12, detonatesAt: 29});

  // Classic delay 2 at turn 1 phase 3 (stamp 2) -> landsAt 7, stopsAt 12 -> detonatesAt 14.
  const cTwo = grenadeSchedule(classicState(1, 3), {delay: 2});
  assert.deepEqual(cTwo, {activatedAt: 2, landsAt: 7, detonatesAt: 14});

  const status = grenadePhaseStatus({status: "landed", fuse: "timer", landsAt: 12, detonatesAt: 29}, deluxeState(3, 10), {endPhase: true, ruleset: DELUXE_RULESET});
  assert.equal(status.now, 29);
  assert.equal(status.shouldDetonate, true);

  const retrieval = evaluateGrenadeRetrieval(
    {x: 0, y: 0},
    {status: "landed", fuse: "timer", position: {x: 0.25, y: 0}, detonatesAt: 19},
    deluxeState(2, 6),
    {ruleset: DELUXE_RULESET}
  );
  assert.equal(retrieval.fuseCheck.detonatesThisTurn, true);
  assert.equal(retrieval.safe, false);
});

test("personal-effects: Deluxe stunned controlsAvailable/penalty and P-scaled durations", () => {
  const stunnedPerson = {health: {value: 3}, personalEffects: {stunned: 10}};
  assert.equal(controlsAvailable(stunnedPerson), false);
  assert.equal(controlsAvailable(stunnedPerson, {ruleset: DELUXE_RULESET}), true);
  assert.equal(personalImpairment(stunnedPerson).penalty, 0);
  assert.equal(personalImpairment(stunnedPerson, {ruleset: DELUXE_RULESET}).penalty, -3);
  assert.equal(sightPenalty(stunnedPerson, -2, {ruleset: DELUXE_RULESET}), -5);

  const unconsciousPerson = {health: {value: 3}, personalEffects: {unconscious: 10, stunned: 10}};
  assert.equal(controlsAvailable(unconsciousPerson, {ruleset: DELUXE_RULESET}), false);

  // Concussion: intact vehicle is immune in Classic, +3 in Deluxe (roll 1 + 3 = 4 -> 10s unc, 130s stun).
  assert.deepEqual(concussionEffects(1, "intactVehicle"), {unconscious: 0, stunned: 0, blind: 0, gasSevere: 0, gasMild: 0});
  const dConc = concussionEffects(1, "intactVehicle", {ruleset: DELUXE_RULESET});
  assert.equal(dConc.unconscious, 100);
  assert.equal(dConc.stunned, 1300);

  // Flash: 1s / 2s -> 5/10 in Classic, 10/20 in Deluxe.
  assert.equal(flashEffects({night: true, goggles: false}).blind, 5);
  assert.equal(flashEffects({night: true, goggles: false, ruleset: DELUXE_RULESET}).blind, 10);
  assert.equal(flashEffects({night: true, goggles: true, ruleset: DELUXE_RULESET}).blind, 20);

  // Irritant: 5 min / 1 min / 4 turns counting this one.
  assert.equal(irritantEffects(1, {phase: 1, ruleset: DELUXE_RULESET}).unconscious, 3000);
  assert.equal(irritantEffects(3, {phase: 1, ruleset: DELUXE_RULESET}).gasSevere, 600);
  assert.equal(irritantEffects(6, {phase: 8, ruleset: DELUXE_RULESET}).gasMild, 33);
  assert.equal(irritantEffects(6, {phase: 3}).gasMild, 18);
});

test("proximity-fuses, escape-gear, ram-concussion, and flame-smoke", () => {
  const layer = {kind: "mine", proximityFuse: true, location: "rear", durability: {value: 2}};
  assert.equal(fuseArmingPhases(layer), 2);
  assert.equal(fuseArmingPhases(layer, {ruleset: DELUXE_RULESET}), 4);
  assert.equal(fuseArmingPhases({...layer, fuseArming: 7}, {ruleset: DELUXE_RULESET}), 7);
  assert.ok(fuseArmingRefusal(layer, 4, () => false, {ruleset: DELUXE_RULESET}));

  const rec = fuseRecord(layer, deluxeState(1, 6), {ruleset: DELUXE_RULESET});
  assert.equal(rec.fuse.armsAt, 9);
  assert.equal(fuseArmed({kind: "mine", ...rec}, deluxeState(1, 9), {ruleset: DELUXE_RULESET}), false);
  assert.equal(fuseArmed({kind: "mine", ...rec}, deluxeState(1, 10), {ruleset: DELUXE_RULESET}), true);

  // Escape gear: delay 3->6, climb 10->20 at 0.5"/ph (still 10" total), parachute 0.1"/ph.
  const seat = {system: {kind: "ejectionSeat", location: "interior", durability: {value: 1}, assignedCrew: "p1"}};
  const plan = ejectionSeatTriggerPlan(seat, {encounter: "enc-d", now: 10, personId: "p1", ruleset: DELUXE_RULESET});
  assert.equal(plan.pending.due, 16);
  assert.equal(ejectionDue({system: {kind: "ejectionSeat", location: "interior", ejectionState: plan}}, deluxeState(2, 7), {ruleset: DELUXE_RULESET}), true);

  const climb = startEscapeClimb({encounter: "enc-d", now: 16, escapeMode: "parachute", ruleset: DELUXE_RULESET});
  assert.equal(climb.climbPhasesLeft, 20);
  const mid = advanceEscapeFlight(climb, {now: 26, ruleset: DELUXE_RULESET});
  assert.equal(mid.flight.altitude, 5);
  assert.equal(mid.flight.climbPhasesLeft, 10);
  const doneClimb = advanceEscapeFlight(mid.flight, {now: 36, ruleset: DELUXE_RULESET});
  assert.equal(doneClimb.event, "transitionParachute");
  assert.equal(doneClimb.flight.altitude, 10);
  const chute = advanceEscapeFlight(doneClimb.flight, {now: 46, ruleset: DELUXE_RULESET});
  assert.equal(chute.flight.altitude, 9);

  const glider = {active: true, mode: "glider", altitude: 5, heading: 0, speed: 20, handling: 2, diveRate: 0};
  // At 20 mph in Deluxe, active phases are 4 and 7 (1" each).
  const gMove = planHangGliderMove(glider, {forwardDistance: 1, phase: 7, ruleset: DELUXE_RULESET});
  assert.equal(gMove.flight.altitude, 5);
  assert.throws(() => planHangGliderMove(glider, {forwardDistance: 1, phase: 8, ruleset: DELUXE_RULESET}), /Phase 8/);

  // Ram concussion: (P + 1) - phase.
  assert.equal(concussionPhases({target: 6, total: 5, phase: 3}), 3);
  assert.equal(concussionPhases({target: 6, total: 5, phase: 3, ruleset: DELUXE_RULESET}), 8);
  assert.equal(concussionPhases({target: 6, total: 5, phase: 10, ruleset: DELUXE_RULESET}), 1);

  // Flame smoke: PFT produces flame smoke.
  assert.equal(makesFlameSmoke({kind: "flame"}), true);
  assert.equal(makesFlameSmoke({kind: "personalWeapon", personalProfile: "portableFlamethrower"}), true);
  assert.equal(makesFlameSmoke({kind: "personalWeapon", personalProfile: "rifle"}), false);
});

test("tear-gas, grenade-interactions, linked-deployments, solar-panel, earth-station, wind-shell", () => {
  const inside = gasInside([], "veh-1", deluxeState(1, 5), {ruleset: DELUXE_RULESET});
  assert.equal(inside[0].expiresPhase, 604);
  const roll = tearGasRoll({}, 6, {phase: 8, ruleset: DELUXE_RULESET});
  assert.equal(roll.added.gasMild, 32);

  // Grenade interactions: Deluxe intact vehicle concussion applies +3 instead of immunity.
  const dRider = exposedRiderGrenadeEffect({
    payload: "concussion",
    riderKind: "enclosedIntact",
    distance: 1,
    roll: 1,
    ruleset: DELUXE_RULESET
  });
  assert.equal(dRider.effects.unconscious, 100);
  assert.equal(dRider.effects.stunned, 1300);

  const cRider = exposedRiderGrenadeEffect({
    payload: "concussion",
    riderKind: "enclosedIntact",
    distance: 1,
    roll: 1
  });
  assert.equal(cRider.effects.unconscious, 0);

  // Linked deployments: 1 turn (10 phases in Deluxe, 5 in Classic).
  const linkItems = [
    {id: "l1", type: "component", system: {kind: "weaponLink", location: "interior", quantity: 1, durability: {value: 1}, linkMembers: ["t1", "t2"]}},
    {id: "t1", type: "component", system: {kind: "turret", location: "top", quantity: 1, durability: {value: 2}, popUp: true, turretRaised: false}},
    {id: "t2", type: "component", system: {kind: "turret", location: "top", quantity: 1, durability: {value: 2}, popUp: true, turretRaised: false}}
  ];
  const dDeploy = planLinkedDeployment(linkItems, "l1", {design: {body: "midsize"}, encounterId: "enc-d", stamp: 7, raised: true, ruleset: DELUXE_RULESET});
  assert.equal(dDeploy.updates[0]["system.turretOperation"].at, 17);

  // Solar panel (1 turn) & earth station (2 turns).
  assert.equal(panelMovePhases({ruleset: DELUXE_RULESET}), 10);
  const pRec = panelMoveRecord(deluxeState(1, 4), true, {ruleset: DELUXE_RULESET});
  assert.equal(pRec.at, 13);
  const panelItem = {id: "sp1", system: {kind: "solarPanel", location: "top", durability: {value: 1}, panelDeploy: pRec}};
  assert.equal(panelStatus(panelItem, deluxeState(2, 3), {ruleset: DELUXE_RULESET}), "deploying");
  assert.equal(panelPhasesLeft(panelItem, deluxeState(2, 3), {ruleset: DELUXE_RULESET}), 1);
  assert.equal(panelStatus(panelItem, deluxeState(2, 4), {ruleset: DELUXE_RULESET}), "deployed");

  assert.equal(stationSetupPhases({ruleset: DELUXE_RULESET}), 20);
  const sRec = stationSetUpRecord(deluxeState(1, 2), {ruleset: DELUXE_RULESET});
  assert.equal(sRec.at, 21);
  const stationItem = {id: "es1", system: {kind: "earthStation", location: "top", durability: {value: 1}, stationSetUp: sRec}};
  assert.equal(stationStatus(stationItem, deluxeState(3, 1), {ruleset: DELUXE_RULESET}), "settingUp");
  assert.equal(stationPhasesLeft(stationItem, deluxeState(3, 1), {ruleset: DELUXE_RULESET}), 1);
  assert.equal(stationStatus(stationItem, deluxeState(3, 2), {ruleset: DELUXE_RULESET}), "setUp");

  // Wind shell: 1s/2s/3s -> 10/20/30 phases in Deluxe.
  const cycleDesign = {body: "cycleHeavy", windShell: true};
  assert.equal(windShellOperation(cycleDesign, "jettisonWindShell", false, {ruleset: DELUXE_RULESET}).phases, 10);
  assert.equal(windShellOperation(cycleDesign, "moveWindShell", true, {ruleset: DELUXE_RULESET}).phases, 20);
  assert.equal(windShellOperation({...cycleDesign, windShellState: {open: true}}, "moveWindShell", false, {ruleset: DELUXE_RULESET}).phases, 30);
});

test("remaining timed modules preserve exact real-time seconds under P = 10", () => {
  // Airborne & catalog-flight
  assert.equal(flightRuleSet({enabled: true, allowed: new Set([CATALOG_FLIGHT]), ruleset: CLASSIC_RULESET}), CATALOG_FLIGHT);
  assert.equal(flightRuleSet({enabled: true, allowed: new Set([CATALOG_FLIGHT]), ruleset: DELUXE_RULESET}), CLASSIC_FLIGHT);
  assert.throws(() => catalogTakeoff({speed: 60, angle: 15, at: deluxeState(1, 1), ruleset: DELUXE_RULESET}), /Deluxe 1985/);
  assert.throws(() => catalogFall({speed: 30, at: deluxeState(1, 1), height: 2, ruleset: DELUXE_RULESET}), /Deluxe 1985/);
  assert.throws(() => jetFlight(null, {at: deluxeState(1, 1), speed: 30, change: 2, ruleset: DELUXE_RULESET}), /Deluxe 1985/);
  assert.equal(rampSpeedChange({angle: 15, phase: 11, ruleset: DELUXE_RULESET}), -5);
  const dTakeoff = jumpTakeoff({speed: 60, angle: 15, at: deluxeState(1, 1), ruleset: DELUXE_RULESET});
  assert.ok(readAirborne(dTakeoff, {ruleset: DELUXE_RULESET}));
  assert.deepEqual(flightLanding({speed: 60, at: deluxeState(1, 1), remainingInches: 6, ruleset: DELUXE_RULESET}), {turn: 1, phase: 10});

  // Amphibious, aquatic gear, chaff, cloud bombs, convertible/sunroof
  assert.equal(hullChange({design: {body: "midsize"}}, {id: "enc-d", stamp: 7, working: true, ruleset: DELUXE_RULESET}).due, 17);
  assert.equal(tankPhases({ruleset: DELUXE_RULESET}), 144000);
  assert.equal(rupture({airPhases: 144000}, 2, 1, {ruleset: DELUXE_RULESET}).airPhases, 100);
  assert.equal(jacketInterval(false, "clear", {ruleset: DELUXE_RULESET}), 36000);
  assert.equal(waterTime({onFoot: true, waterExposure: {mode: "diving"}}, [], 10, {trained: true, weather: "clear", ruleset: DELUXE_RULESET}).out, true);
  assert.equal(chaffPhases({ruleset: DELUXE_RULESET}), 10);
  assert.equal(cloudBombFuse({ruleset: DELUXE_RULESET}), 4);
  const cbRec = cloudBombRecord(deluxeState(1, 8), {ruleset: DELUXE_RULESET});
  assert.equal(cbRec.cloudBomb.bursts, 11);
  assert.equal(cloudBombDue(cbRec, deluxeState(2, 2), {ruleset: DELUXE_RULESET}), true);
  assert.equal(convertibleStatus([{system: {kind: "convertibleTop", location: "top", topMove: {encounter: "enc-d", due: 12, down: true}}}], deluxeState(1, 9), {ruleset: DELUXE_RULESET}).remaining, 4);
  assert.equal(sunroofStatus([{system: {kind: "sunroof", location: "top", sunroofMove: {encounter: "enc-d", due: 12, open: true}}}], deluxeState(2, 3), {ruleset: DELUXE_RULESET}).open, true);

  // Drag racing, dueltrack weapons, flame clouds, flares, moving-boarding
  assert.equal(shellPhases({ruleset: DELUXE_RULESET}), 50);
  assert.equal(fireBombBurnPhases({ruleset: DELUXE_RULESET}), 50);
  assert.equal(singleShotReloadSpec("avCrossbow", {helper: false, ruleset: DELUXE_RULESET}).phases, 40);
  assert.deepEqual(flameCloudTiming({ruleset: DELUXE_RULESET}), {fuse: 2, burn: 20});
  assert.equal(footBurnDue({stamp: 5}, 14, {ruleset: DELUXE_RULESET}), false);
  assert.equal(footBurnDue({stamp: 5}, 15, {ruleset: DELUXE_RULESET}), true);
  assert.equal(flarePhases({ruleset: DELUXE_RULESET}), 50);
  const fRec = flareRecord({x: 0, y: 0}, deluxeState(1, 10), {ruleset: DELUXE_RULESET});
  assert.equal(fRec.expiresPhase, 59);
  assert.equal(flareBurning(fRec, deluxeState(6, 9), {ruleset: DELUXE_RULESET}), true);
  assert.equal(flareBurning(fRec, deluxeState(6, 10), {ruleset: DELUXE_RULESET}), false);
  assert.equal(rooftopStandPhases({ruleset: DELUXE_RULESET}), 10);
  assert.deepEqual(rooftopPacePhases(3, {ruleset: DELUXE_RULESET}), [3, 6, 9]);
  assert.equal(rooftopMoveCheck({squaresPerTurn: 1, phase: 10, ruleset: DELUXE_RULESET}).success, true);
  assert.equal(rooftopMoveCheck({squaresPerTurn: 1, ruleset: DELUXE_RULESET}).success, true);
  assert.equal(rooftopMoveCheck({squaresPerTurn: 2, dice: 6, ruleset: DELUXE_RULESET}).success, true);
  assert.equal(rooftopMoveCheck({squaresPerTurn: 3, dice: 7, ruleset: DELUXE_RULESET}).success, true);

  // Naval ordnance, pedestrian dischargers, personal explosives, personal gear, radio control
  const torp = navalStep({kind: "torpedo", x: 0, y: 0, bearing: 0, speed: 50, depth: 0.5}, {ruleset: DELUXE_RULESET});
  assert.ok(Math.abs(torp.y - (-0.5)) < 1e-6);
  const homingDeluxe = navalStep({kind: "torpedo", x: 0, y: 0, bearing: 0, speed: 50, depth: 0.5}, {beam: {x: 10, y: 0}, ruleset: DELUXE_RULESET});
  assert.equal(homingDeluxe.bearing, 7.5);
  const homingClassic = navalStep({kind: "torpedo", x: 0, y: 0, bearing: 0, speed: 50, depth: 0.5}, {beam: {x: 10, y: 0}, ruleset: CLASSIC_RULESET});
  assert.equal(homingClassic.bearing, 15);
  const dc = navalStep({kind: "depthCharge", x: 0, y: 0, depth: 0, limit: 1}, {ruleset: DELUXE_RULESET});
  assert.equal(dc.depth, 0.125);
  assert.equal(pedestrianDischargerSetupPhases({ruleset: DELUXE_RULESET}), 20);
  assert.equal(explosivePhaseStatus({trigger: "timer", detonatesAt: 19}, deluxeState(2, 10), {endPhase: true, ruleset: DELUXE_RULESET}).shouldDetonate, true);
  assert.equal(portableKitChangePhases({ruleset: DELUXE_RULESET}), 20);
  const kitItems = [{id: "k1", type: "component", system: {personal: true, kind: "personalPortableMedikit", wearMode: "carried", durability: {value: 1}, quantity: 1}}];
  assert.equal(portableKitChange(kitItems, "k1", "worn", {ruleset: DELUXE_RULESET}).phases, 20);
  assert.deepEqual(guidanceTick(35999, 1, {ruleset: DELUXE_RULESET}), {units: 1, remainder: 0});

  // Remote ignition, swim fins, torpedo decoy, weapon timer, gyrosluggers, CfH weapons, boats, swimming
  assert.doesNotThrow(() => remoteOperator({health: {value: 3}, personalEffects: {stunned: 10}}, deluxeState(1, 7), {ruleset: DELUXE_RULESET}));
  const tx = {type: "component", system: {kind: "ignitionTransmitter", personal: true, durability: {value: 1}, quantity: 1, ignitionReceiver: "rx-uuid"}};
  const rx = {uuid: "rx-uuid", type: "component", system: {kind: "ignitionReceiver", location: "interior", durability: {value: 1}, quantity: 1}};
  const plant = {type: "component", system: {kind: "plant", location: "interior", durability: {value: 5}, quantity: 1}};
  const rem = remoteIgnitionPlan({design: {body: "midsize"}, speed: 0, ignition: {running: false}, power: {value: 100}}, [rx, plant], tx, "start", deluxeState(1, 5), {ruleset: DELUXE_RULESET});
  assert.equal(rem.operation.at, 34);

  const finsItems = [{id: "f1", type: "component", system: {personal: true, kind: "personalSwimFins", wearMode: "carried", durability: {value: 1}, quantity: 1}}];
  assert.equal(swimFinsChange(finsItems, "f1", "worn", {ruleset: DELUXE_RULESET}).phases, 20);
  assert.equal(decoyStep({homing: true, decoyId: "d1", pose: {x: 0, y: 0}}, {id: "d1", dp: 0, pose: {x: 1, y: 0}}, 12, undefined, {ruleset: DELUXE_RULESET}).straightUntil, 22);

  const timerItems = [{id: "wt1", type: "component", system: {kind: "weaponTimer", location: "interior", durability: {value: 1}, quantity: 1}}];
  const prog = programTimer(timerItems, deluxeState(1, 6), {mode: "absolute", turn: 2, phase: 9, shots: 3}, {ruleset: DELUXE_RULESET});
  assert.equal(prog.at, 18);
  assert.equal(timerDue(prog, timerItems, deluxeState(2, 9), {ruleset: DELUXE_RULESET}), true);
  assert.equal(timerText(prog, {ruleset: DELUXE_RULESET}), "From turn 2, phase 9, 3 shots left");

  const gyro = {id: "g1", type: "weapon", system: {personal: true, kind: "personalGyroslugger", durability: {value: 1}, quantity: 1, ammunition: {value: 0, max: 2}, rounds: []}};
  const shell = {id: "s1", type: "component", system: {personal: true, kind: "personalGyroShell", clipType: "standard", durability: {value: 1}, quantity: 1, ammunition: {value: 1, max: 1}}};
  assert.equal(planGyroReload(gyro, [shell], {ruleset: DELUXE_RULESET}).phases, 10);

  const rifle = {id: "r1", type: "weapon", system: {personal: true, kind: "personalWeapon", personalProfile: "rifle", rifleGrenadeAdapter: true, toHit: 7, durability: {value: 1}, quantity: 1}};
  const gren = {id: "gr1", name: "Frag", system: {personal: true, kind: "personalGrenade", grenadeType: "fragmentation", grenadeFuse: "timer", grenadeDelay: 1, charges: {value: 1}, durability: {value: 1}, quantity: 1}};
  assert.equal(planRifleGrenadeAttach(rifle, gren, {ruleset: DELUXE_RULESET}).phases, 30);
  const loadedRifle = {...rifle, system: {...rifle.system, rifleGrenade: {type: "fragmentation", fuse: "timer", delay: 0}}};
  assert.equal(planRifleGrenadeRemove(loadedRifle, {ruleset: DELUXE_RULESET}).phases, 10);
  assert.equal(planRifleGrenadeShot(loadedRifle, {origin: {x: 0, y: 0}, target: {x: 5, y: 0}, delay: 0, ruleset: DELUXE_RULESET}).delay, 0);
  assert.equal(advanceNeedleDrug({active: true, drug: "soporific", remaining: 1}, {health: 3, sleepDie: 1, ruleset: DELUXE_RULESET}).effects.unconscious, 6000);
  assert.equal(stunGunEffects({die: 2, armorDP: 0, ruleset: DELUXE_RULESET}).effects.stunned, 600);

  assert.equal(anchorStep({depth: 1, descended: 0, ruleset: DELUXE_RULESET}).descended, 0.125);
  assert.equal(swimStatus({level: 0, ruleset: DELUXE_RULESET}).breathMaxPhases, 300);
  assert.equal(breathHoldStatus({level: 0, elapsedPhases: 150, ruleset: DELUXE_RULESET}).remainingSeconds, 15);
});
