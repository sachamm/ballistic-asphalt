// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 85-86 (with pp. 26-27 & p. 73):
// Escape gear — ejection seat, parachute option, and hang glider.
import {test, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {PUBLICATIONS, publicationSettingKey} from "../module/rules/publications.mjs";
import {construction} from "../module/rules/construction.mjs";
import {equipmentGateFor, isSpecialActionAllowed, auditEquipmentPresets} from "../module/rules/equipment-gating.mjs";
import {
  EJECTION_CLIMB_PHASES,
  EJECTION_CLIMB_TO_HIT_MOD,
  EJECTION_DELAY_PHASES,
  EJECTION_FALL_DAMAGE_FORMULA,
  EJECTION_REPLACEMENT_COST,
  HANG_GLIDER_BASE_SPEED,
  HANG_GLIDER_HC,
  HANG_GLIDER_MIN_LAUNCH_FEET,
  HANG_GLIDER_STALL_SPEED,
  HANG_GLIDER_TURBULENCE_HAZARD,
  MEMORY_SCAN_EXTRA_DAMAGE_LIMIT,
  PARACHUTE_DESCENT_PER_TURN,
  PARACHUTE_TO_HIT_MOD,
  advanceEscapeFlight,
  applyGliderHazard,
  ejectionReplacementCost,
  ejectionSeatBodyRefusal,
  ejectionSeatErrors,
  ejectionSeatTriggerPlan,
  escapeTargetModifier,
  hangGliderLaunch,
  helicopterTurbulenceHazard,
  memoryScanUnreadable,
  parachuteLandingDamage,
  planEjectionSeatAssignment,
  planHangGliderMove,
  startEscapeClimb,
  topArmorLostToEjection
} from "../module/rules/escape-gear.mjs";
import {reopened} from "./support/data-model.mjs";
import {execute, encounter, phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay, driver, vehicle, token, scene, command, saved} from "./support/gameplay-fixture.mjs";

const BOOK = "compendium-2e-1990";
function allowCompendium() {
  const get = game.settings.get;
  game.settings.get = (scope, key) => Object.keys(PUBLICATIONS).some(id => key === publicationSettingKey(id)) || get(scope, key);
}

function fixedRolls(byFormula) {
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() {
      const val = typeof byFormula === "function" ? byFormula(this.formula) : (byFormula[this.formula] ?? byFormula.default ?? 4);
      this.total = val;
      this.dice = [{results: [{result: Math.min(6, Math.max(1, val)), active: true}]}];
      return this;
    }
  };
}

beforeEach(() => {
  resetGameplay();
  allowCompendium();
});

test("escape gear presets, costs, weights, spaces, and gating match Compendium pp. 85-86 while keeping Classic ejectionSeat gated", () => {
  assert.deepEqual(
    [PRESETS.ejectionSeat.system.cost, PRESETS.ejectionSeat.system.weight, PRESETS.ejectionSeat.system.spaces, PRESETS.ejectionSeat.system.escapeMode],
    [500, 100, 0, "glider"]
  );
  assert.deepEqual(
    [PRESETS.ejectionSeatNoGlider.system.cost, PRESETS.ejectionSeatNoGlider.system.weight, PRESETS.ejectionSeatNoGlider.system.spaces, PRESETS.ejectionSeatNoGlider.system.escapeMode],
    [400, 100, 0, "none"]
  );
  assert.deepEqual(
    [PRESETS.ejectionSeatParachute.system.cost, PRESETS.ejectionSeatParachute.system.weight, PRESETS.ejectionSeatParachute.system.spaces, PRESETS.ejectionSeatParachute.system.escapeMode],
    [500, 100, 0, "parachute"]
  );
  assert.deepEqual(
    [PRESETS.hangGlider.system.cost, PRESETS.hangGlider.system.weight, PRESETS.hangGlider.system.spaces],
    [500, 60, 1]
  );
  assert.deepEqual(
    [PERSONAL_PRESETS.hangGlider.system.cost, PERSONAL_PRESETS.hangGlider.system.ge, PERSONAL_PRESETS.hangGlider.system.weight, PERSONAL_PRESETS.hangGlider.system.spaces],
    [500, 1, 60, 1]
  );

  // Classic ejectionSeat action stays gated for Classic presets, while Compendium seats expose configure/fire actions.
  assert.equal(isSpecialActionAllowed("gun", "ejectionSeat").allowed, false);
  assert.equal(isSpecialActionAllowed("gun", "ejectionSeat").blocker, null);
  for (const key of ["ejectionSeat", "ejectionSeatNoGlider", "ejectionSeatParachute"]) {
    assert.deepEqual([...equipmentGateFor(key).readyActions], ["configureEjectionSeat", "fireEjectionSeat"]);
  }
  assert.deepEqual([...equipmentGateFor("hangGlider").readyActions], ["carried"]);
  assert.equal(auditEquipmentPresets().ok, true);
});

test("ejection seat construction and assignment rules enforce body eligibility and one seat per occupant", () => {
  assert.match(ejectionSeatBodyRefusal("cycleMedium"), /Cycles/);
  assert.match(ejectionSeatBodyRefusal("midsize", true), /Sidecars/);
  assert.match(ejectionSeatBodyRefusal("heliSmall"), /Helicopters/);
  assert.equal(ejectionSeatBodyRefusal("midsize"), "");

  const cycleBuild = construction({body: "cycleHeavy", plant: "cycle4", wheels: 2, items: [PRESETS.ejectionSeat]});
  assert.ok(cycleBuild.errors.some(e => /Cycles/.test(e)));

  const seatA = {id: "s1", type: "component", system: {...PRESETS.ejectionSeat.system, location: "equipment", assignedCrew: "p1"}};
  const seatB = {id: "s2", type: "component", system: {...PRESETS.ejectionSeat.system, location: "equipment", assignedCrew: "p1"}};
  assert.ok(ejectionSeatErrors([seatA, seatB], "midsize").some(e => /at most one ejection seat/.test(e)));

  const crew = [{actorId: "p1", role: "driver"}, {actorId: "p2", role: "gunner"}];
  assert.throws(() => planEjectionSeatAssignment([seatA, seatB], crew, {body: "midsize"}, {itemId: "s2", person: "p1"}), /already has an assigned ejection seat/);
  const assigned = planEjectionSeatAssignment([seatA, seatB], crew, {body: "midsize"}, {itemId: "s2", person: "p2"});
  assert.deepEqual(assigned.update, {"system.assignedCrew": "p2"});
});

test("pure rules: climb, transitions, parachute landing math, cloning scan limit, hang glider stall/maneuvers/updrafts, and helicopter turbulence", () => {
  assert.equal(EJECTION_DELAY_PHASES, 3);
  assert.equal(EJECTION_CLIMB_PHASES, 10);
  assert.equal(EJECTION_CLIMB_TO_HIT_MOD, -6);
  assert.equal(PARACHUTE_TO_HIT_MOD, -2);
  assert.equal(PARACHUTE_DESCENT_PER_TURN, 1);
  assert.equal(EJECTION_REPLACEMENT_COST, 300);
  assert.equal(EJECTION_FALL_DAMAGE_FORMULA, "3d6+3");
  assert.equal(MEMORY_SCAN_EXTRA_DAMAGE_LIMIT, 10);

  // Climbing -> glider transition after 10 phases at 1"/phase.
  let flight = startEscapeClimb({encounter: "enc", now: 10, escapeMode: "glider", heading: 90, baseAltitude: 0});
  assert.equal(escapeTargetModifier({escapeFlight: flight}), -6);
  for (let p = 11; p <= 19; p++) {
    const step = advanceEscapeFlight(flight, {now: p});
    flight = step.flight;
    assert.equal(step.event, null);
  }
  assert.equal(flight.altitude, 9);
  assert.equal(flight.climbPhasesLeft, 1);
  const done = advanceEscapeFlight(flight, {now: 20});
  assert.equal(done.event, "transitionGlider");
  assert.equal(done.flight.mode, "glider");
  assert.equal(done.flight.altitude, 10);
  assert.equal(done.flight.speed, HANG_GLIDER_BASE_SPEED);
  assert.equal(done.flight.handling, HANG_GLIDER_HC);
  assert.equal(done.flight.heading, 90);
  assert.equal(escapeTargetModifier({escapeFlight: done.flight}), 0);

  // Parachute descent & landing damage: 1d6 - 4 - priorLandings (min 0).
  assert.equal(parachuteLandingDamage({die: 6, priorLandings: 0}), 2);
  assert.equal(parachuteLandingDamage({die: 6, priorLandings: 1}), 1);
  assert.equal(parachuteLandingDamage({die: 6, priorLandings: 2}), 0);
  assert.equal(parachuteLandingDamage({die: 4, priorLandings: 0}), 0);
  assert.equal(memoryScanUnreadable(-10), false);
  assert.equal(memoryScanUnreadable(-11), true);

  // Hang glider launch requires >= 50 ft.
  assert.throws(() => hangGliderLaunch({altitudeFeet: 45, heading: 0, encounter: "enc", now: 5}), /at least 50 feet/);
  const glider = hangGliderLaunch({altitudeFeet: 60, heading: 180, encounter: "enc", now: 5});
  assert.equal(glider.altitude, 4);
  assert.equal(glider.speed, 20);
  assert.equal(glider.handling, 2);

  // Maneuver rules: Veer and Drift allowed; Rotate refused; climb needs updraft; stall at 15 mph forces dive.
  assert.throws(() => planHangGliderMove(glider, {maneuver: "rotate", difficulty: 2}), /Rotate/);
  assert.throws(() => planHangGliderMove(glider, {maneuver: "straight", altitudeChange: 0.25, updraft: 0}), /updraft/);
  const climbed = planHangGliderMove(glider, {maneuver: "straight", altitudeChange: 0.25, updraft: 0.5});
  assert.equal(climbed.flight.altitude, 4.25);
  assert.equal(climbed.sacrificedForward, 0.5);

  const veered = planHangGliderMove(glider, {maneuver: "veer", difficulty: 2, headingChange: 30});
  assert.equal(veered.flight.handling, 0);
  assert.equal(veered.flight.heading, 210);

  const drifted = planHangGliderMove(glider, {maneuver: "drift", difficulty: 1});
  assert.equal(drifted.flight.handling, 1);

  const stalledGlider = {...glider, speed: HANG_GLIDER_STALL_SPEED, stalled: true};
  assert.throws(() => planHangGliderMove(stalledGlider, {maneuver: "straight", altitudeChange: 0}), /stalled.*must immediately dive/i);
  const dived = planHangGliderMove(stalledGlider, {maneuver: "dive", altitudeChange: -1, forwardDistance: 1});
  assert.equal(dived.flight.speed, 25);
  assert.equal(dived.flight.stalled, false);
  assert.equal(dived.maneuverDifficulty, 0);
  const fastDive = planHangGliderMove({...glider, speed: 50}, {maneuver: "dive", altitudeChange: -1, forwardDistance: 2, phase: 1});
  assert.equal(fastDive.flight.speed, 60);
  assert.equal(fastDive.maneuverDifficulty, 1);

  // Overhead helicopter rotor wash turbulence hazard (Compendium p. 86 & p. 73).
  assert.equal(helicopterTurbulenceHazard({helicopterBody: "heliOneMan", heliPos: {x: 0, y: 0}, heliAltitude: 5, gliderPos: {x: 0, y: 0}, gliderAltitude: 4}).triggered, false);
  const smallHit = helicopterTurbulenceHazard({helicopterBody: "heliSmall", heliPos: {x: 0.5, y: 0}, heliAltitude: 6, gliderPos: {x: 0, y: 0}, gliderAltitude: 4});
  assert.equal(smallHit.triggered, true);
  assert.equal(smallHit.difficulty, HANG_GLIDER_TURBULENCE_HAZARD);
  assert.equal(helicopterTurbulenceHazard({helicopterBody: "heliSmall", heliPos: {x: 0, y: 0}, heliAltitude: 7, gliderPos: {x: 0, y: 0}, gliderAltitude: 4}).triggered, false);
  const stdHit = helicopterTurbulenceHazard({helicopterBody: "heliStandard", heliPos: {x: 1, y: 0}, heliAltitude: 8, gliderPos: {x: 0, y: 0}, gliderAltitude: 4});
  assert.equal(stdHit.triggered, true);
  assert.equal(stdHit.difficulty, 6);
  const hazarded = applyGliderHazard(glider, {difficulty: 6});
  assert.equal(hazarded.flight.handling, -4);
  assert.equal(hazarded.control.rollRequired, false, "at 20 mph, handling -4 is still safe on the Control Table");
  const hazardedFast = applyGliderHazard({...glider, speed: 40}, {difficulty: 6});
  assert.equal(hazardedFast.flight.handling, -4);
  assert.equal(hazardedFast.control.rollRequired, true, "at 40 mph, handling -4 requires a control roll");
  assert.equal(hazardedFast.control.target, 2);
});

test("end-to-end ejection seat: 3-phase unabortable delay even if unconscious, top armor lost except turret, 10-phase climb, glider transition, and $300 replacement", async () => {
  const pilot = driver("Pilot");
  const car = vehicle("Coupe", pilot);
  car.system.armor.top = {value: 15, max: 15, metal: 0, metalMax: 0};
  car.system.service = {fundsBase: 1000, ledger: {}, ledgerVersion: 1, minutes: 0, log: [], salvaged: []};
  game.actors.push(pilot, car);
  await command("preset", car, {preset: "turret1"});
  await command("preset", car, {preset: "gun"});
  const gun = car.items.find(item => item.type === "weapon");
  await gun.update({"system.mount": "turret"});
  await command("preset", car, {preset: "ejectionSeat"});
  const seat = car.items.find(item => item.system.kind === "ejectionSeat");
  await command("configureEjectionSeat", car, {itemId: seat.id, person: pilot.id});
  await command("build", car);

  token(car, 300, 300, 90);
  canvas.scene = scene;
  await command("start");

  // Pilot triggers ejection seat in Turn 1 Phase 1 (phase stamp 0) -> due at phase stamp 3 (Turn 1 Phase 4).
  const triggerMsg = await command("fireEjectionSeat", car, {itemId: seat.id, person: pilot.id});
  assert.match(triggerMsg, /unabortable ejection in 3 phases/);
  assert.equal(seat.system.ejectionState.pending.due, 3);
  assert.throws(() => ejectionSeatTriggerPlan(seat, {encounter: seat.system.ejectionState.pending.encounter, now: 1, personId: pilot.id}), /cannot be aborted/);

  // Knock the pilot unconscious during the 3-phase delay — ejection MUST still happen!
  await pilot.update({"system.personalEffects.unconscious": 50});

  // Advance 2 phases -> not due yet (phase stamp 2).
  await command("next", car);
  await command("next", car);
  assert.equal(seat.system.ejectionState.spent, false);
  assert.equal(pilot.system.escapeFlight?.active ?? false, false);

  // Advance 3rd phase -> phase stamp 3 -> EJECTION FIRES!
  const ejectReport = await command("next", car);
  assert.match(ejectReport, /ejected Pilot.*top armor lost except turret/i);
  assert.equal(seat.system.ejectionState.spent, true);
  assert.equal(topArmorLostToEjection(car.items.contents), true);
  assert.equal(pilot.system.onFoot, true);
  assert.equal(pilot.system.seatedVehicle, "");
  assert.equal(pilot.system.escapeFlight.active, true);
  assert.equal(pilot.system.escapeFlight.mode, "climb");
  assert.equal(pilot.system.escapeFlight.climbPhasesLeft, 10);

  // Verify top armor is bypassed on attack from above (non-turret), while turret STILL keeps top armor!
  const topBefore = car.system.armor.top.value;
  await command("damage", car, {side: "top", amount: 5});
  assert.equal(car.system.armor.top.value, topBefore, "top armor bypassed (not reduced) after roof panel blown out");
  // Turret attack STILL hits top armor first!
  await command("damage", car, {side: "top", amount: 4, turret: true});
  assert.equal(car.system.armor.top.value, topBefore - 4, "turret remains protected by top armor");

  // Advance 10 phases of 1"/phase climb -> transitions to hang glider at altitude 10", 20 mph, heading 90°!
  let transitionMsg = "";
  for (let i = 0; i < 10; i++) transitionMsg = await command("next", car);
  assert.match(transitionMsg, /transitioned to hang glider at 20 mph/i);
  assert.equal(pilot.system.escapeFlight.mode, "glider");
  assert.equal(pilot.system.escapeFlight.altitude, 10);
  assert.equal(pilot.system.escapeFlight.speed, 20);
  assert.equal(pilot.system.escapeFlight.heading, 90);

  // End encounter & replace rocket + breakaway roof panel for $300 -> top armor protection restored!
  // Also verify replacement is refused during an active encounter and salvaging a spent seat is refused before replacement.
  await assert.rejects(command("service", car, {operation: "replaceEjectionSeat", target: seat.id}), /between encounters/i);
  await command("end", car);
  assert.equal(pilot.system.escapeFlight.active, false, "ending encounter clears active escape flight");
  assert.equal(pilot.system.escapeFlight.mode, "ended");
  await pilot.update({"system.personalEffects.unconscious": 0});
  await assert.rejects(command("service", car, {operation: "salvage", target: seat.id, person: pilot.id, tools: "garage"}), /\$300/);
  const replaceMsg = await command("service", car, {operation: "replaceEjectionSeat", target: seat.id});
  assert.match(replaceMsg, /\$300.*top armor protection restored/i);
  assert.equal(seat.system.ejectionState.spent, false);
  assert.equal(topArmorLostToEjection(car.items.contents), false);

  // Schema round-trip survival.
  const reopenedDriver = await reopened("driver", pilot.system);
  const reopenedSeat = await reopened("component", seat.system);
  assert.equal(reopenedDriver.escapeFlight.mode, "ended");
  assert.equal(reopenedSeat.escapeMode, "glider");
});

test("ejection seat Option 1 (no glider) inflicts 3d6+3 fall damage (impact armor only) and notes cloning scan unreadability", async () => {
  const victim = driver("NoChute");
  victim.system.bodyArmorType = "standard";
  victim.system.bodyArmor = {value: 3, max: 3};
  const car = vehicle("Jalopy", victim);
  game.actors.push(victim, car);
  await command("preset", car, {preset: "ejectionSeatNoGlider"});
  const seat = car.items.find(item => item.system.kind === "ejectionSeat");
  await command("configureEjectionSeat", car, {itemId: seat.id, person: victim.id});
  await command("build", car);
  token(car, 300, 300, 0);
  canvas.scene = scene;
  await command("start");

  await command("fireEjectionSeat", car, {itemId: seat.id, person: victim.id});
  fixedRolls({"3d6+3": 15, default: 6}); // 3d6+3 = 15 damage -> 3 - 15 = -12 health (< -10 -> cloning scan unreadable!)
  let msg = "";
  for (let i = 0; i < 13; i++) msg = await command("next", car);
  assert.match(msg, /3d6\+3 = 15.*impact armor only/i);
  assert.match(msg, /cannot be scanned for cloning/i);
  assert.equal(victim.system.bodyArmor.value, 3, "standard body armor does not protect against falls");
  assert.equal(victim.system.health.value, -12);
  assert.equal(victim.system.escapeFlight.active, false);
});

test("ejection seat Option 2 (parachute) descends 1\"/turn at -2 to hit, tracks prior landings, and anti-aircraft missile targets escapeFlight as aerial", async () => {
  const jumper = driver("Chutist");
  const shooter = driver("Gunner");
  shooter.system.onFoot = true;
  const car = vehicle("Car", jumper);
  game.actors.push(jumper, shooter, car);
  await command("preset", car, {preset: "ejectionSeatParachute"});
  const seat = car.items.find(item => item.system.kind === "ejectionSeat");
  await command("configureEjectionSeat", car, {itemId: seat.id, person: jumper.id});
  await command("build", car);
  await command("setupPersonal", shooter, {preset: "antiAircraftMissile"});
  const sam = shooter.items.find(item => item.system.personalProfile === "antiAircraftMissile");

  token(car, 300, 300, 0);
  token(shooter, 500, 300, 0);
  canvas.scene = scene;
  await command("start");
  await command("pedestrianPace", shooter, {pace: "stationary"});

  await command("fireEjectionSeat", car, {itemId: seat.id, person: jumper.id});
  // 3 delay + 10 climb phases -> parachute deploys at 10".
  let msg = "";
  for (let i = 0; i < 13; i++) msg = await command("next", car);
  assert.match(msg, /parachute deployed.*-2 to hit/i);
  assert.equal(jumper.system.escapeFlight.mode, "parachute");
  assert.equal(jumper.system.escapeFlight.altitude, 10);

  // Place jumper's airborne counter on the scene and fire anti-aircraft missile:
  // uses aerial to-hit 7 AND applies -2 escapeFlight modifier!
  const jumperTok = token(jumper, 320, 300, 0);
  fixedRolls({"2d6": 12, "4d6": 10, default: 6});
  const shotReport = await command("personalAttack", shooter, {itemId: sam.id, targetUuid: jumperTok.uuid, targetType: "body"});
  assert.match(shotReport, /vs 7:/);
  assert.match(shotReport, /"escapeFlight":-2/);

  // Advance 1 phase so the queued SAM hit resolves, then restore jumper for the parachute landing test.
  await command("next", car);
  await jumper.update({"system.health.value": 3, "system.medical": {dead: false, stable: true, attempted: false, responsive: false, carriedDays: 0, log: []}});
  fixedRolls({"1d6": 6, "2d6": 6, default: 6}); // 1d6 = 6 -> 6 - 4 - 0 = 2 damage on first landing (survives with 1 DP, parachuteLandings -> 1).
  for (let i = 0; i < 49; i++) msg = await command("next", car);
  assert.match(msg, /parachute landed.*= 2 damage/i);
  assert.equal(jumper.system.health.value, 1);
  assert.equal(jumper.system.parachuteLandings, 1);
  assert.equal(jumper.system.escapeFlight.active, false);
});

test("personal hang glider launch, maneuvers, stall recovery, and overhead helicopter turbulence D6 hazard via commands", async () => {
  const flyer = driver("GliderPilot");
  flyer.system.onFoot = true;
  game.actors.push(flyer);
  await command("setupPersonal", flyer, {preset: "hangGlider"});

  const flyerTok = token(flyer, 200, 200, 0);
  flyerTok.elevation = 60;
  canvas.scene = scene;
  await command("start");

  // Launch from 60 ft cliff.
  const launchMsg = await command("launchHangGlider", flyer, {altitudeFeet: 60, heading: 45});
  assert.match(launchMsg, /launched hang glider from 60 ft.*20 mph/i);
  assert.equal(flyer.system.escapeFlight.altitude, 4);

  // Veer D1 works; Rotate is refused.
  await assert.rejects(command("maneuverHangGlider", flyer, {maneuver: "rotate", difficulty: 2}), /Rotate/);
  const veerMsg = await command("maneuverHangGlider", flyer, {maneuver: "veer", difficulty: 1, headingChange: 15});
  assert.match(veerMsg, /heading 60°.*handling 1/);

  // Overhead small helicopter within 2" below triggers D6 turbulence hazard!
  fixedRolls({"1d6": 6, default: 6});
  const turbMsg = await command("gliderTurbulence", flyer, {helicopterBody: "heliSmall", heliAltitude: 5.5});
  assert.match(turbMsg, /D6 hazard.*handling -5/i);
});

test("pre-review regressions: per-phase & per-turn glider caps, -6 climb modifier in vehicle fire, roll bypass, reversing travel heading, and encounter-end cleanup", async () => {
  // 1. Per-phase and per-turn hang glider maneuver limits.
  const flyer = driver("GliderCap");
  flyer.system.onFoot = true;
  game.actors.push(flyer);
  await command("setupPersonal", flyer, {preset: "hangGlider"});
  const flyerTok = token(flyer, 200, 200, 0);
  flyerTok.elevation = 60;
  canvas.scene = scene;
  await command("start");
  await command("launchHangGlider", flyer, {altitudeFeet: 60, heading: 0});
  await command("maneuverHangGlider", flyer, {maneuver: "straight", altitudeChange: 0.25, updraft: 0.5});
  // Second maneuver in the SAME phase is refused!
  await assert.rejects(command("maneuverHangGlider", flyer, {maneuver: "straight", altitudeChange: 0.25, updraft: 0.5}), /already maneuvered in this phase/i);
  // Next phase of same turn: second 0.25" climb reaches the 0.5"/turn cap; a third climb in the same turn is refused!
  await command("next");
  await command("maneuverHangGlider", flyer, {maneuver: "straight", altitudeChange: 0.25, updraft: 0.5});
  await command("next");
  await assert.rejects(command("maneuverHangGlider", flyer, {maneuver: "straight", altitudeChange: 0.25, updraft: 0.5}), /climb at most 0 more inches this turn/i);
  // Ending encounter mid-flight clears active escapeFlight so the character moves normally in the next encounter!
  await command("end");
  assert.equal(flyer.system.escapeFlight.active, false);
  await command("start");
  await command("pedestrianPace", flyer, {pace: "run", speed: 10});
  await command("end");

  // 2. Reversing vehicle ejection inherits travel heading (rotation + 180), vehicle roll bypasses top armor,
  // and vehicle weapon attack against climbing ejectee applies -6 escapeFlight modifier!
  resetGameplay();
  allowCompendium();
  const pilot = driver("ReversePilot");
  const shooterDriver = driver("AttackerDriver");
  const targetCar = vehicle("ReverseCar", pilot);
  const attackerCar = vehicle("AttackerCar", shooterDriver);
  targetCar.system.speed = -20; // reversing!
  targetCar.system.armor.top = {value: 12, max: 12, metal: 0, metalMax: 0};
  game.actors.push(pilot, shooterDriver, targetCar, attackerCar);
  await command("preset", targetCar, {preset: "ejectionSeat"});
  const seat = targetCar.items.find(item => item.system.kind === "ejectionSeat");
  await command("configureEjectionSeat", targetCar, {itemId: seat.id, person: pilot.id});
  await command("build", targetCar);
  await command("preset", attackerCar, {preset: "gun"});
  const gun = attackerCar.items.find(item => item.type === "weapon");
  await command("build", attackerCar);

  token(targetCar, 400, 300, 0); // facing north (0°), reversing -> travel heading 180°!
  token(attackerCar, 400, 100, 180); // facing south toward targetCar, 2" away
  canvas.scene = scene;
  await command("start");
  await targetCar.update({"system.speed": -20});
  await command("fireEjectionSeat", targetCar, {itemId: seat.id, person: pilot.id});
  // Advance 3 phases -> ejection fires! Heading must be 180° (reversing travel heading), NOT raw 0°!
  for (let i = 0; i < 3; i++) {
    await command("skipMovement", targetCar);
    await command("next");
  }
  assert.equal(pilot.system.escapeFlight.active, true);
  assert.equal(pilot.system.escapeFlight.mode, "climb");
  assert.equal(pilot.system.escapeFlight.heading, 180, "reversing car ejects along travel heading (180°), not raw facing (0°)");

  // Vehicle roll onto top bypasses top armor!
  const topBeforeRoll = targetCar.system.armor.top.value;
  await command("damage", targetCar, {side: "top", amount: 5, collision: true, cause: "roll"});
  assert.equal(targetCar.system.armor.top.value, topBeforeRoll, "roll onto top bypasses top armor after ejection");

  // Vehicle weapon firing at climbing ejectee applies -6 escapeFlight modifier!
  // Ejectee's token was automatically placed on the scene at ejection; move it clear of ReverseCar's line of fire.
  const pilotTok = scene.tokens.find(t => t.actorId === pilot.id || t.actor === pilot);
  assert.ok(pilotTok, "ejection places the ejectee's token on the scene automatically");
  pilotTok.x = 400; pilotTok.y = 220;
  // After ejection, ReverseCar no longer treats pilot as aboard (driving/speed refused because crew member is on foot).
  await assert.rejects(command("speed", targetCar, {speed: -15}), /on foot/i);
  await command("skipMovement", targetCar);
  fixedRolls({"2d6": 12, "1d6": 4, default: 6});
  const vehShot = await command("attack", attackerCar, {itemId: gun.id, single: true, targetUuid: pilotTok.uuid, targetType: "body", person: shooterDriver.id});
  assert.match(vehShot, /"escapeFlight":-6/, "vehicle weapon attack applies -6 to hit climbing ejectee");
});

test("round-2 pre-review regressions: horizontal glider token motion, non-GM elevation guard, gentle descent cap, and insufficient replacement funds", async () => {
  // Non-GM player on flat ground (0 ft) cannot bypass the 50 ft launch minimum via payload override.
  const player = {id: "p-user", isGM: false};
  const asPlayer = (action, actor, payload = {}) => execute({action, actorUuid: actor.uuid, payload: {phase: phaseKey(encounter()), ...payload}}, player);
  const flyer = driver("CliffFlyer");
  flyer.system.onFoot = true;
  flyer.testUserPermission = () => true;
  game.actors.push(flyer);
  await command("setupPersonal", flyer, {preset: "hangGlider"});
  const tok = token(flyer, 200, 200, 0);
  tok.elevation = 0;
  canvas.scene = scene;
  await command("start");
  await assert.rejects(asPlayer("launchHangGlider", flyer, {altitudeFeet: 50, heading: 90}), /Only the GM can override launch elevation/i);
  await assert.rejects(asPlayer("launchHangGlider", flyer, {heading: 90}), /at least 50 feet/i);

  // Move to a 60 ft cliff -> non-GM launches using token elevation, then maneuvers move the token horizontally (east = +x)!
  tok.elevation = 60;
  await asPlayer("launchHangGlider", flyer, {heading: 90});
  const startX = tok.x;
  await asPlayer("maneuverHangGlider", flyer, {maneuver: "straight", forwardDistance: 1, altitudeChange: -0.5});
  assert.ok(tok.x > startX, `expected glider token x (${tok.x}) to advance east from ${startX}`);
  assert.equal(tok.elevation, Math.round(3.5 * 15), "token elevation reflects 3.5 inches");

  // Second gentle descent in the same turn exceeds 0.5"/turn cap (and Phase 2 has 0" forward allowance at 20 mph)!
  await command("next");
  await assert.rejects(asPlayer("maneuverHangGlider", flyer, {maneuver: "straight", forwardDistance: 0, altitudeChange: -0.25}), /Gentle descent is limited to 0\.5 inches per turn/i);
  await command("end");

  // Unknown helicopter body returns no turbulence; insufficient service funds refuses $300 replacement; pending ejection cleared on end.
  assert.equal(helicopterTurbulenceHazard({helicopterBody: "unknown", heliPos: {x: 0, y: 0}, heliAltitude: 5, gliderPos: {x: 0, y: 0}, gliderAltitude: 4}).triggered, false);

  resetGameplay();
  allowCompendium();
  const pilot = driver("BrokePilot");
  const car = vehicle("BrokeCar", pilot);
  car.system.service = {fundsBase: 100, ledger: {}, ledgerVersion: 1, minutes: 0, log: [], salvaged: []};
  game.actors.push(pilot, car);
  await command("preset", car, {preset: "ejectionSeat"});
  const seat = car.items.find(item => item.system.kind === "ejectionSeat");
  await command("configureEjectionSeat", car, {itemId: seat.id, person: pilot.id});
  await command("build", car);
  token(car, 300, 300, 0);
  canvas.scene = scene;
  await command("start");
  await command("fireEjectionSeat", car, {itemId: seat.id, person: pilot.id});
  assert.ok(seat.system.ejectionState.pending, "pending ejection set");
  await command("end");
  assert.equal(seat.system.ejectionState.pending, null, "ending encounter clears unfinished pending ejection");
  await seat.update({"system.ejectionState": {pending: null, spent: true}});
  await assert.rejects(command("service", car, {operation: "replaceEjectionSeat", target: seat.id}), /\$300/);
});

test("codex review regressions: movement bounds, heading validation, GM updraft guard, recoverable ejection, synthetic token lookup, and climbed launch height", async () => {
  const player = {id: "p-user", isGM: false};
  const asPlayer = (action, actor, payload = {}) => execute({action, actorUuid: actor.uuid, payload: {phase: phaseKey(encounter()), ...payload}}, player);

  // 1-3 & 6: Climbed launch height, movement allowance bounds, heading validation, and GM updraft guard.
  const flyer = driver("ClimberFlyer");
  flyer.system.onFoot = true;
  flyer.testUserPermission = () => true;
  game.actors.push(flyer);
  await command("setupPersonal", flyer, {preset: "hangGlider"});
  const tok = token(flyer, 200, 200, 0);
  tok.elevation = 0;
  canvas.scene = scene;
  await command("start");
  const encId = encounter().id;
  // Place climber atop a 60 ft building via system.pedestrian.climb (token elevation remains 0).
  await flyer.update({"system.pedestrian": {climb: {encounter: encId, region: "r1", name: "Tower", height: 60, top: 60, roof: true}}});
  const climbLaunch = await asPlayer("launchHangGlider", flyer, {heading: 90});
  assert.match(climbLaunch, /launched hang glider from 60 ft/i);
  assert.equal(flyer.system.escapeFlight.altitude, 4);
  assert.equal(flyer.system.pedestrian.climb, null, "climb height transferred to flight and cleared so it is not counted twice");
  assert.equal(tok.elevation, 60, "token elevation synced to launched height");

  // Unbounded forward distance (1000" or 2" at 20 mph in Phase 1 where allowance is 1") is refused.
  await assert.rejects(asPlayer("maneuverHangGlider", flyer, {maneuver: "straight", forwardDistance: 1000}), /exceeds the glider's Phase 1 movement allowance/i);
  await assert.rejects(asPlayer("maneuverHangGlider", flyer, {maneuver: "straight", forwardDistance: 2}), /exceeds the glider's Phase 1 movement allowance/i);
  // Straight, dive, and drift reject non-zero headingChange; Veer rejects 0 or > difficulty*15.
  await assert.rejects(asPlayer("maneuverHangGlider", flyer, {maneuver: "straight", headingChange: 180}), /Straight flight cannot change heading/i);
  await assert.rejects(asPlayer("maneuverHangGlider", flyer, {maneuver: "dive", altitudeChange: -0.5, headingChange: 15}), /dive cannot change heading/i);
  await assert.rejects(asPlayer("maneuverHangGlider", flyer, {maneuver: "drift", difficulty: 1, headingChange: 15}), /Drift maneuver shifts sideways without changing heading/i);
  await assert.rejects(asPlayer("maneuverHangGlider", flyer, {maneuver: "veer", difficulty: 1, headingChange: 30}), /D1 Veer changes heading by at most 15/i);
  await assert.rejects(asPlayer("maneuverHangGlider", flyer, {maneuver: "veer", difficulty: 1, headingChange: 0}), /non-zero heading change/i);
  // Non-GM cannot declare an updraft!
  await assert.rejects(asPlayer("maneuverHangGlider", flyer, {maneuver: "straight", altitudeChange: 0.5, updraft: 0.5}), /Only the GM can declare a hang glider updraft/i);
  // Valid Veer D1 with -15° and 1" forward succeeds in Phase 1; Phase 2 has 0" allowance at 20 mph.
  await asPlayer("maneuverHangGlider", flyer, {maneuver: "veer", difficulty: 1, headingChange: -15, forwardDistance: 1});
  assert.equal(flyer.system.escapeFlight.heading, 75);
  await command("next");
  await assert.rejects(asPlayer("maneuverHangGlider", flyer, {maneuver: "straight", forwardDistance: 1}), /Phase 2 movement allowance \(0"/i);
  await command("end");

  // 4. Recoverable launch: if occupant save fails once on due phase, seat stays pending and retry launches occupant!
  resetGameplay();
  allowCompendium();
  const pilot = driver("RetryPilot");
  const car = vehicle("RetryCar", pilot);
  game.actors.push(pilot, car);
  await command("preset", car, {preset: "ejectionSeat"});
  const seat = car.items.find(item => item.system.kind === "ejectionSeat");
  await command("configureEjectionSeat", car, {itemId: seat.id, person: pilot.id});
  await command("build", car);
  token(car, 300, 300, 90);
  canvas.scene = scene;
  await command("start");
  await command("fireEjectionSeat", car, {itemId: seat.id, person: pilot.id});
  await command("next", car);
  await command("next", car);
  const origUpdate = pilot.update.bind(pilot);
  let failOnce = true;
  pilot.update = async patch => {
    if (failOnce && patch["system.escapeFlight"]) {
      failOnce = false;
      throw new Error("Simulated occupant write failure");
    }
    return origUpdate(patch);
  };
  const {finishEjectionSeats} = await import("../module/services/escape-gear.mjs");
  const stateNow = encounter();
  stateNow.phase = 4; // due phase stamp 3
  await assert.rejects(finishEjectionSeats(car, stateNow, {scene}), /Simulated occupant write failure/);
  assert.equal(seat.system.ejectionState.spent, false, "seat stays unspent when occupant launch update fails");
  assert.ok(seat.system.ejectionState.pending, "pending countdown preserved for retry");
  const retryReports = await finishEjectionSeats(car, stateNow, {scene});
  assert.equal(retryReports.length, 1);
  assert.match(retryReports[0], /ejected RetryPilot/i);
  assert.equal(seat.system.ejectionState.spent, true);
  assert.equal(pilot.system.escapeFlight.active, true);

  // 5. Multiple vehicle tokens sharing a base actorId: synthetic copy uses its OWN token x/y/rotation, not another copy's!
  resetGameplay();
  allowCompendium();
  const synthPilot = driver("SynthPilot");
  const baseCar = vehicle("SharedCar", synthPilot);
  const copyCar = vehicle("SharedCarCopy", synthPilot);
  copyCar.id = baseCar.id; // same base actor ID!
  copyCar.isToken = true;
  game.actors.push(synthPilot, baseCar, copyCar);
  await command("preset", copyCar, {preset: "ejectionSeat"});
  const copySeat = copyCar.items.find(item => item.system.kind === "ejectionSeat");
  await command("configureEjectionSeat", copyCar, {itemId: copySeat.id, person: synthPilot.id});
  await command("build", copyCar);
  const otherTok = token(baseCar, 1000, 1000, 270);
  otherTok.actorId = baseCar.id;
  otherTok.actorLink = false;
  const ownTok = token(copyCar, 300, 300, 45);
  ownTok.actorId = baseCar.id;
  ownTok.actorLink = false;
  copyCar.token = ownTok;
  canvas.scene = scene;
  await command("start");
  await command("fireEjectionSeat", copyCar, {itemId: copySeat.id, person: synthPilot.id});
  const st = encounter();
  st.phase = 4;
  await finishEjectionSeats(copyCar, st, {scene});
  assert.equal(synthPilot.system.escapeFlight.heading, 45, "uses synthetic actor's own token heading (45°), not other copy's (270°)");
  const placedPilotTok = scene.tokens.find(t => t.actor === synthPilot);
  assert.equal(placedPilotTok.x, 300, "places ejectee at synthetic vehicle's x=300, not other copy's x=1000");
});

test("record-sheet template exposes ejection seat and escape flight UI controls", async () => {
  const {readFileSync} = await import("node:fs");
  const hbs = readFileSync(new URL("../templates/record-sheet.hbs", import.meta.url), "utf8");
  assert.match(hbs, /data-ejection-seats/);
  assert.match(hbs, /data-action="fireEjectionSeat"/);
  assert.match(hbs, /data-action="configureEjectionSeat"/);
  assert.match(hbs, /data-action="replaceEjectionSeat"/);
  assert.match(hbs, /data-escape-flight/);
  assert.match(hbs, /\{\{#if gm\}\}<label>Updraft \(inches, GM\)/);
  assert.match(hbs, /data-action="launchHangGlider"/);
  assert.match(hbs, /data-action="maneuverHangGlider"/);
  assert.match(hbs, /data-action="gliderTurbulence"/);
});
