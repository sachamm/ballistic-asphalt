// SPDX-License-Identifier: GPL-3.0-only
// Behavioral tests for Deluxe 1985 Wave 2B-1c (#881): craft, helicopter, rig,
// trailer, cycle, sidecar, pedestrian, and walk-cycle services.
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {DELUXE_RULESET, CLASSIC_RULESET} from "../module/rules/ruleset.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {projectParticipantMovement, projectPhaseObligations} from "../module/rules/movement-obligations.mjs";
import {
  helicopterAction,
  heliRecomputeClimbForSpeed,
  heliForcedCrash,
  heliResolveHazard
} from "../module/services/helicopters.mjs";
import {
  toggleWindjammer,
  finishWindjammerOperations,
  toggleAssaultRamp,
  finishRampOperations
} from "../module/services/rigs.mjs";
import {rollBigTrailerCT2} from "../module/services/rig-tow.mjs";
import {detachTrailerInPlay, followCoupledTrailer} from "../module/services/trailers.mjs";
import {cycleBladePassAction, damageSidecar} from "../module/services/cycles-trikes.mjs";
import {advanceSidecars} from "../module/services/loose-sidecar.mjs";
import {
  footAllowance,
  footSpeed,
  startPedestrian,
  advancePedestrian,
  pedestrianAction
} from "../module/services/pedestrians.mjs";
import {walkCycle} from "../module/services/walk-cycle.mjs";
import {hoverAction} from "../module/services/hovercraft.mjs";
import {tipBed} from "../module/services/tipping-bed.mjs";
import {
  resetGameplay,
  scene,
  driver,
  vehicle,
  token,
  owner,
  gm
} from "./support/gameplay-fixture.mjs";

const deluxeState = (overrides = {}) => ({
  active: true,
  id: "enc-dx",
  turn: 1,
  phase: 1,
  movementStarted: false,
  participants: [],
  pending: [],
  pendingSweeps: [],
  collisionContacts: [],
  cycleBladePasses: [],
  detachedSidecars: [],
  scene: scene.id,
  rules: {ruleset: DELUXE_RULESET},
  ...overrides
});

beforeEach(() => {
  resetGameplay({ruleset: DELUXE_RULESET});
});

test("phaseStamp supports { ruleset } option object alongside string and number", () => {
  const bare = {turn: 2, phase: 7};
  assert.equal(phaseStamp(bare, {ruleset: DELUXE_RULESET}), 16);
  assert.equal(phaseStamp(bare, DELUXE_RULESET), 16);
  assert.equal(phaseStamp(bare, 10), 16);

  const classicState = {turn: 2, phase: 3, rules: {ruleset: CLASSIC_RULESET}};
  assert.equal(phaseStamp(classicState, {ruleset: CLASSIC_RULESET}), 7);
  // Explicit { ruleset } overrides state.rules.ruleset
  assert.equal(phaseStamp(classicState, {ruleset: DELUXE_RULESET}), 12);
});

test("movement-obligations applies 10-phase helicopter climbDeductions in Deluxe", () => {
  const state = deluxeState({turn: 1, phase: 6});
  const heli = {
    uuid: "Actor.heli1",
    name: "Kestrel",
    type: "vehicle",
    system: {
      destroyed: false,
      speed: 100,
      turnState: {
        phase: "enc-dx:1:6",
        spent: 0,
        heli: {
          airborne: true,
          climbTurn: "enc-dx:1",
          climbInches: 0.5,
          climbDeductions: [0, 0, 0, 0, 0, 0.5, 0.5, 0, 0, 0]
        }
      }
    }
  };
  const proj = projectParticipantMovement(heli, state, {ruleset: DELUXE_RULESET});
  assert.equal(proj.climbDeduction, 0.5);
  assert.equal(proj.allowance, 0.5);
  assert.equal(proj.remaining, 0.5);

  const obs = projectPhaseObligations({state, participants: [heli], viewerIsGM: true, ruleset: DELUXE_RULESET});
  assert.equal(obs.movers.length, 1);
  assert.equal(obs.movers[0].allowance, 0.5);
});

test("helicopters service uses 10-phase climb arrays and 1d6 Crash Table 4 in Deluxe", async () => {
  const pilot = driver("Sky Pilot");
  pilot.system.campaign = {skills: [{key: "helicopterPilot", level: 1}]};
  const craft = vehicle("RotorOne", pilot);
  craft.system.design = {...craft.system.design, body: "heliSmall", plant: "heliSmall", wheels: 0};
  craft.system.speed = 60;
  craft.system.handling = 2;
  craft.system.turnState = {
    heli: {
      airborne: true,
      altitude: 2,
      diveSpeed: 0,
      flightPhase: "airborne",
      warmedUp: true,
      mainRotorDP: 5,
      mainRotorMaxDP: 5,
      tailRotorDP: 3,
      tailRotorMaxDP: 3
    }
  };
  game.actors.push(pilot, craft);

  const state = deluxeState({turn: 1, phase: 4, participants: [craft.uuid]});
  const rolledFormulas = [];
  const roll = async formula => {
    rolledFormulas.push(formula);
    return {total: 4};
  };
  const deps = {
    owned: () => {},
    requireGM: () => {},
    requireEncounter: () => {},
    turnKey: s => `${s.id}:${s.turn}`,
    crewActor: () => pilot,
    roll,
    spent: () => 0
  };

  // Standard climb in Deluxe phase 3 (0 movement on phase 3 at 60 mph) schedules deduction on phase 4
  const climbMsg = await helicopterAction(craft, "heliAltitude", {mode: "climb", amount: 0.5}, {...state, phase: 3}, owner, deps);
  assert.match(climbMsg, /climbs 0\.5"/);
  assert.equal(craft.system.turnState.heli.climbDeductions.length, 10);

  // Recomputing climb after speed change at phase 4 (before deduction paid) keeps a 10-element deduction array
  const recomputed = heliRecomputeClimbForSpeed(craft, 80, {...state, phase: 4}, {turnKey: deps.turnKey, spent: 0});
  assert.ok(Array.isArray(recomputed));
  assert.equal(recomputed.length, 10);

  // GM forwardInches override also creates a 10-element deduction array
  delete craft.system.turnState.heli.altitudeChangedTurn;
  await helicopterAction(craft, "heliAltitude", {mode: "climb", amount: 0.5, forwardInches: 4}, {...state, phase: 7}, gm, deps);
  assert.equal(craft.system.turnState.heli.climbDeductions.length, 10);

  // Deluxe heliCrash rolls 1d6 (not 2d6)
  rolledFormulas.length = 0;
  const crashMsg = await helicopterAction(craft, "heliCrash", {difficulty: 3}, state, gm, deps);
  assert.deepEqual(rolledFormulas, ["1d6"]);
  assert.match(crashMsg, /Crash Table 4 \(1d6=4/);

  // Deluxe heliForcedCrash rolls 1d6
  rolledFormulas.length = 0;
  const forcedMsg = await heliForcedCrash(craft, {speed: 60, roll, state});
  assert.deepEqual(rolledFormulas, ["1d6"]);
  assert.match(forcedMsg, /Crash Table 4 \(1d6=4/);

  // Deluxe heliResolveHazard uses Deluxe control & 1d6 Crash Table 4 on failure
  craft.system.handling = -5;
  rolledFormulas.length = 0;
  const hazMsg = await heliResolveHazard(craft, 2, state, {driver: pilot, roll, phase: "enc-dx:1:4"});
  assert.equal(rolledFormulas[0], "1d6");
  assert.match(hazMsg, /Crash Table 4 \(1d6=4/);
});

test("rigs and rig-tow services honor 10-phase timers and 1d6 CT2 in Deluxe", async () => {
  const trucker = driver("Rig Driver");
  const rig = vehicle("Hauler", trucker);
  rig.system.design = {
    ...rig.system.design,
    body: "tractorCabover",
    windjammer: true,
    windjammerRetract: true,
    windjammerState: {lowered: false},
    assaultRamp: true
  };
  rig.system.tow = {assaultRampOpen: true};
  game.actors.push(trucker, rig);

  const state = deluxeState({turn: 1, phase: 2, participants: [rig.uuid]});
  const deps = {
    owned: () => {},
    requireEncounter: () => {},
    crewActor: () => trucker,
    barredPassenger: () => false,
    turnKey: s => `${s.id}:${s.turn}`
  };

  const wjMsg = await toggleWindjammer(rig, {lowered: true}, state, owner, deps);
  assert.match(wjMsg, /completes in 10 phases/);
  assert.equal(rig.system.turnState.windjammerMove.at, 11);

  // At turn 1 phase 7 (stamp 6), still not finished
  assert.deepEqual(await finishWindjammerOperations(rig, {...state, turn: 1, phase: 7}), []);
  // At turn 2 phase 2 (stamp 11), finishes
  const wjDone = await finishWindjammerOperations(rig, {...state, turn: 2, phase: 2});
  assert.match(wjDone[0], /cab air deflector lowered/);

  // Assault ramp closing also takes 10 phases in Deluxe
  trucker.system.lastFired = "";
  const rampMsg = await toggleAssaultRamp(rig, {open: false}, state, owner, deps);
  assert.match(rampMsg, /completes in 10 phases/);
  assert.equal(rig.system.turnState.assaultRampMove.at, 11);
  assert.deepEqual(await finishRampOperations(rig, {...state, turn: 1, phase: 10}), []);
  const rampDone = await finishRampOperations(rig, {...state, turn: 2, phase: 2});
  assert.match(rampDone[0], /assault ramp closed/);

  // rollBigTrailerCT2 rolls 1d6 in Deluxe and uses 10-phase stamp for notBefore
  const semi = vehicle("Semi40", trucker);
  semi.system.design = {...semi.system.design, body: "semiVan"};
  const formulas = [];
  const roll = async f => {
    formulas.push(f);
    return {total: 3};
  };
  await rollBigTrailerCT2(semi, 40, deluxeState({turn: 2, phase: 6}), 0, roll, "loose semi");
  assert.equal(formulas[0], "1d6");
  assert.equal(semi.system.turnState.crash.notBefore, 16);
});

test("trailers service uses 1d6 CT2, Deluxe jackknife, and 10-phase stamps", async () => {
  const trucker = driver("Tow Pilot");
  const car = vehicle("Tower", trucker);
  car.system.design = {...car.system.design, body: "pickup", hitch: "heavy"};
  car.system.speed = 60;
  const tr = vehicle("Flatbed10", trucker);
  tr.system.design = {...tr.system.design, body: "trailer10Flatbed", chassis: "heavy"};
  car.system.tow = {trailerUuid: tr.uuid, hitch: "heavy", hitchDP: 4, hitchMax: 4, jackknifePhases: 0, jackknifeLastPhase: ""};
  tr.system.tow = {towedBy: car.uuid, tongueDP: 4, tongueMax: 4, loose: false};
  game.actors.push(trucker, car, tr);

  // followCoupledTrailer on phase 8 in Deluxe (> 90 deg jackknife triggers immediate roll)
  const carTok = token(car, 400, 400, 0);
  const trTok = token(tr, 400, 500, 120);
  const state = deluxeState({turn: 1, phase: 8, participants: [car.uuid, tr.uuid]});
  const formulas = [];
  const roll = async f => {
    formulas.push(f);
    return {total: 5}; // 5 > 3 holds jackknife
  };
  const followDeps = {
    encounterCounter: a => (a.uuid === tr.uuid ? trTok : carTok),
    tokenPose: t => ({pose: {x: t.x / 100, y: t.y / 100, rotation: t.rotation}, length: 1, width: 0.5, scale: 100}),
    updatePose: async () => {},
    roll,
    refreshPerformance: async () => {}
  };
  const followNotes = await followCoupledTrailer(car, carTok, {distance: 0, cause: "maneuver"}, state, followDeps);
  assert.ok(followNotes.some(n => /break check 1d6 5: coupling holds/.test(n)));
  assert.equal(formulas.length, 1);

  // Repeating a sub-inch maneuver in the same Deluxe phase does not double-roll the jackknife break check
  const repeatNotes = await followCoupledTrailer(car, carTok, {distance: 0, cause: "maneuver"}, state, followDeps);
  assert.equal(formulas.length, 1);
  assert.ok(!repeatNotes.some(n => /break check/.test(n)));

  // detachTrailerInPlay rolls 1d6 for CT2 when loose trailer fails control at 70 mph (Deluxe HC -1 target 2)
  car.system.speed = 70;
  formulas.length = 0;
  const failRoll = async f => {
    formulas.push(f);
    return {total: 1}; // fails control (1 < target), rolls 1d6=1 on CT2
  };
  await detachTrailerInPlay(car, tr, state, {
    reason: "test",
    travelHeading: 0,
    roll: failRoll,
    damageVehicle: async () => "ok"
  });
  // First roll: 6d6 impact, second: 1d6 control, third: 1d6 CT2, fourth: 1d6 direction
  assert.equal(formulas[2], "1d6");
  assert.equal(tr.system.turnState.crash.notBefore, 8);
});

test("cycles-trikes and loose-sidecar services honor Deluxe blade damage, reflective armor, and phase 10 turn end", async () => {
  const rider = driver("Biker");
  const ped = driver("Walker");
  const cycle = vehicle("CycleOne", rider);
  cycle.system.design = {...cycle.system.design, body: "cycleHeavy", sidecar: "lightSidecar", sidecarArmorType: "reflective"};
  cycle.system.sidecar = {attached: true, frame: "lightSidecar", side: "right", spaces: 2, tire: 6};
  cycle.system.sidecarArmor = {front: {value: 10, max: 10, metal: 0, metalMax: 0}};
  cycle.system.speed = 30;
  cycle.system.turnState = {phase: "enc-dx:1:3", spent: 1};
  await cycle.createEmbeddedDocuments("Item", [{name: "Cycle blades", type: "component", system: {kind: "cycleBlades", durability: {value: 2, max: 2}}}]);
  game.actors.push(rider, ped, cycle);

  const cycleTok = token(cycle, 400, 400, 0);
  const pedTok = token(ped, 450, 400, 0);
  const state = deluxeState({turn: 1, phase: 3, participants: [cycle.uuid, ped.uuid]});

  // Deluxe cycle blades at 30 mph deal ceil(30/10) - 1 = 2 damage (Classic is floor(30/20) = 1)
  await cycleBladePassAction(cycle, {phase: "enc-dx:1:3", tokenUuid: cycleTok.uuid, targetUuid: pedTok.uuid}, state, owner, {
    tokenFor: async () => cycleTok,
    tokenPose: t => ({pose: {x: t.x / 100, y: t.y / 100, rotation: t.rotation}, length: 1, width: 0.5, scale: 100}),
    localState: a => a.system.turnState,
    assertMovementComplete: async () => {},
    roll: async () => ({total: 1}),
    applyControl: async () => "",
    saveEncounter: async () => {}
  });
  assert.equal(state.pending.at(-1).amount, 2);

  // Deluxe reflective sidecar armor halves laser damage rounding down (5 -> 2)
  await damageSidecar(cycle, {amount: 5, side: "front", laser: true}, state, {
    roll: async () => ({total: 1}),
    randomIndex: () => 0,
    occupants: () => [],
    hasController: () => false,
    injurePerson: async () => "",
    damageHazard: () => 0,
    applyControl: async () => ""
  });
  assert.equal(cycle.system.sidecarArmor.front.value, 8);

  // loose-sidecar advanceSidecars does NOT trigger turn-end crash on phase 5 in Deluxe, only on phase 10
  canvas.scene = scene;
  cycle.system.sidecar.attached = false;
  const [drawing] = await scene.createEmbeddedDocuments("Drawing", [{
    x: 450, y: 400, rotation: 0, shape: {type: "r", width: 50, height: 50},
    flags: {"ballistic-asphalt": {sidecar: "sc-1"}}
  }]);
  const scState = deluxeState({
    turn: 1,
    phase: 5,
    detachedSidecars: [{
      id: "sc-1",
      cycleUuid: cycle.uuid,
      scene: scene.id,
      marker: drawing.id,
      pose: {x: 4.5, y: 4, rotation: 0},
      heading: 0,
      speed: 20,
      tire: 6,
      turn: 1,
      released: "1:1"
    }]
  });
  let crashRolls = 0;
  const scDeps = {
    roll: async () => { crashRolls++; return {total: 4}; },
    saveEncounter: async () => {},
    injure: async () => "",
    damage: async () => ""
  };
  await advanceSidecars(scState, scDeps);
  assert.equal(crashRolls, 0);

  scState.phase = 10;
  await advanceSidecars(scState, scDeps);
  assert.ok(crashRolls >= 1);
});

test("pedestrians and walk-cycle services honor 10-phase clocks and schedules in Deluxe", async () => {
  const ped = driver("Runner");
  ped.system.onFoot = true;
  ped.system.campaign = {skills: [{key: "running", level: 1}]};
  ped.system.pedestrian = {pace: "run", speed: 15, prone: false};
  game.actors.push(ped);
  token(ped, 400, 400, 0);

  const state = deluxeState({turn: 1, phase: 1, participants: [ped.uuid]});
  await startPedestrian(ped, state);

  // 15 mph in Deluxe = 60 mph vehicle chart: active on phases [1, 2, 4, 6, 8, 10], 0 on phase 3
  assert.equal(footAllowance(ped, {...state, phase: 1}), 0.25);
  assert.equal(footAllowance(ped, {...state, phase: 3}), 0);
  assert.equal(footAllowance(ped, {...state, phase: 10}), 0.25);

  // Standing up takes 10 phases in Deluxe
  ped.system.pedestrian.prone = true;
  ped.system.pedestrian.pace = "stationary";
  const standMsg = await pedestrianAction(ped, "standUp", {phase: "enc-dx:1:2"}, {...state, phase: 2}, owner);
  assert.match(standMsg, /completes in ten phases/);
  assert.equal(ped.system.pedestrian.standingUntil, 11);

  // At turn 1 phase 7 (stamp 6), still standing up; at turn 2 phase 2 (stamp 11), completes
  assert.equal(await advancePedestrian(ped, {...state, turn: 1, phase: 7}), false);
  assert.equal(ped.system.pedestrian.prone, true);
  assert.equal(await advancePedestrian(ped, {...state, turn: 2, phase: 2}), true);
  assert.equal(ped.system.pedestrian.prone, false);

  // walkCycle in Deluxe accepts phase 1 with 10-phase phaseStamp and Deluxe obligation check
  const cycle = vehicle("ParkedBike", ped);
  cycle.system.design = {...cycle.system.design, body: "cycleLight", wheels: 2};
  cycle.system.tires = ["front", "rear"].map(corner => ({label: corner, corner, value: 9, max: 9}));
  cycle.system.crew = [];
  cycle.system.speed = 0;
  game.actors.push(cycle);
  const cycleTok = token(cycle, 400, 400, 0);
  cycleTok.width = cycleTok.height = 0.5;
  const pedTok = scene.tokens.find(t => t.actor?.uuid === ped.uuid);
  pedTok.x = 375;
  pedTok.y = 400;
  pedTok.width = pedTok.height = 0.25;
  canvas.scene = scene;
  const walkState = deluxeState({turn: 3, phase: 1, participants: [ped.uuid, cycle.uuid]});
  ped.system.pedestrian = {encounter: walkState.id, phase: "enc-dx:3:1", stamp: 20, spent: 0, pace: "run", speed: 12.5, prone: false};
  const walkMsg = await walkCycle(ped, {phase: "enc-dx:3:1", targetUuid: cycleTok.uuid, direction: "forward"}, walkState, owner, {
    tokenFor: async () => cycleTok,
    tokenPose: t => ({pose: {x: t.x / 100, y: t.y / 100, rotation: t.rotation}, length: t.actor?.type === "driver" ? 0.25 : 0.5, width: t.actor?.type === "driver" ? 0.25 : 0.5, scale: 100}),
    occupants: () => [],
    offGround: () => false,
    phaseKey: s => `${s.id}:${s.turn}:${s.phase}`,
    localState: () => ({}),
    saveEncounter: async () => {},
    afterMove: async () => [],
    processZones: async () => [],
    refresh: async () => {},
    fallDeps: {encounter: () => walkState, roll: async () => ({total: 1})}
  });
  assert.match(walkMsg, /walked ParkedBike one square forward/);
});

test("footSpeed preserves pace in Deluxe when given encounter state", () => {
  const ped = driver("PaceRunner");
  ped.system.onFoot = true;
  ped.system.campaign = {skills: [{key: "running", level: 1}]};
  const state = deluxeState({turn: 1, phase: 4, participants: [ped.uuid]});

  ped.system.pedestrian = {pace: "stationary", prone: false};
  assert.equal(footSpeed(ped, state), 0);

  ped.system.pedestrian = {pace: "crawl", prone: true};
  assert.equal(footSpeed(ped, state), 5);

  ped.system.pedestrian = {pace: "run", speed: 12.5, prone: false};
  assert.equal(footSpeed(ped, state), 12.5);

  ped.system.pedestrian = {pace: "sprint", prone: false};
  assert.equal(footSpeed(ped, state), 20);
});

test("hovercraft and tipping-bed services honor Deluxe ruleset and 10-phase stamps", async () => {
  const pilot = driver("Hover Pilot");
  const craft = vehicle("Skimmer", pilot);
  craft.system.design = {...craft.system.design, body: "hoverSmall", thrustFans: 3};
  craft.system.speed = 60;
  // At 60 mph, a D2 hoverRotate drops handling from 1 to -1: safe in Deluxe (first non-safe HC is -2),
  // whereas Classic requires a 1d6 control roll at HC -1.
  craft.system.handling = 1;
  game.actors.push(pilot, craft);

  const hoverState = deluxeState({turn: 1, phase: 7, participants: [craft.uuid]});
  let hoverRolls = 0;
  const hoverMsg = await hoverAction(craft, "hoverRotate", {angle: 45}, hoverState, owner, {
    owned: () => {},
    requireGM: () => {},
    requireEncounter: () => {},
    crewActor: () => pilot,
    roll: async () => { hoverRolls++; return {total: 1}; }
  });
  assert.equal(hoverRolls, 0);
  assert.match(hoverMsg, /handling -1\)\./);

  // Tipping-bed outside operator check uses 10-phase phaseStamp(state, ruleset) on phase 8
  const trucker = driver("Truck Driver");
  const helper = driver("Yard Hand");
  helper.system.onFoot = true;
  helper.system.pedestrian = {encounter: "enc-dx", prone: false, pace: "stationary", standingUntil: 10};
  const truck = vehicle("Dumper", trucker);
  truck.system.design = {...truck.system.design, body: "cabLongHood", bed: "tipper"};
  truck.system.speed = 0;
  game.actors.push(trucker, helper, truck);
  const truckTok = token(truck, 400, 400, 0);
  const helperTok = token(helper, 340, 400, 0);

  const tipState = deluxeState({turn: 1, phase: 8, participants: [truck.uuid, helper.uuid]});
  await assert.rejects(
    tipBed(truck, {phase: "enc-dx:1:8", control: "left", person: helper.id, mode: "raise"}, tipState, owner, {
      owned: () => {},
      requireEncounter: () => {},
      phaseKey: s => `${s.id}:${s.turn}:${s.phase}`,
      assertMovementComplete: async () => {},
      tokenFor: async () => truckTok,
      tokenPose: t => ({pose: {x: t.x / 100, y: t.y / 100, rotation: t.rotation}, length: 1.5, width: 0.5, scale: 100}),
      linkedFoot: () => helperTok
    }),
    /Finish resting or standing before operating the tipping bed/
  );
});
