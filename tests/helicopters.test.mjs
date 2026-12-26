// SPDX-License-Identifier: GPL-3.0-only
// Behavioral tests for Compendium helicopters and grasshoppers pure rules, construction, schema, skills, 3D combat and limits (#28 Track C).
import test, {after} from "node:test";
import assert from "node:assert/strict";
import {
  HELICOPTERS_OFFERED, HELICOPTER_BODIES, HELICOPTER_PLANTS, HELICOPTER_LOCKED, HELICOPTER_PRESETS,
  GRASSHOPPER_SPEC, AIRCRAFT_WEAPONS, isHelicopterBody, isHelicopterPlant, isGrasshopperEligibleBody,
  helicopterBodyRow, helicopterPilotRefusal, helicopterAcceleration, helicopterTopSpeed,
  helicopterPerformance, helicopterPowerConsumption, winchReelSpeed, rotorHitDamage,
  helicopterWeaponMountError, helicopterDesign, grasshopperSpec, helicopterManeuverLimit,
  helicopterClimb, helicopterDiveStep, helicopterDivePullout, helicopterDecelerateCheck,
  helicopterFreeFallSpeed, helicopterRangeModifier, helicopterVerticalArcAllowed,
  helicopterCrashResult, rotorFailureCheck, helicopterDesignerChoices
} from "../module/rules/helicopters.mjs";
import {BODIES, construction, originalConstruction, builtBody, isPlantKey, plantPrice} from "../module/rules/construction.mjs";
import {BOAT_HULLS, boatBodyRow} from "../module/rules/boats.mjs";
import {HOVER_BODIES, hoverBodyRow} from "../module/rules/hovercraft.mjs";
import {turretCapacity, bodyPlatformCapacity, turretFace} from "../module/rules/turrets.mjs";
import {bodyPodCapacity} from "../module/rules/weapon-pods.mjs";
import {vehicleFamily, counterSize, vehicleSkill, wheelPositions} from "../module/rules/vehicles.mjs";
import {TARGET_SIZES, targetSizeModifier} from "../module/rules/target-size.mjs";
import {bodyHeightFeet, bodyHasHeight} from "../module/rules/vehicle-heights.mjs";
import {SKILLS, VEHICLE_SKILLS, skillSource, characterSkill} from "../module/rules/characters.mjs";
import {tireCondition} from "../module/rules/tires.mjs";
import {vehicleUpdateRefusal, LAND_WHEELS_MIN} from "../module/rules/record-locks.mjs";
import {reopened} from "./support/data-model.mjs";

const initialBodies = Object.keys(BODIES);
const gatedGrasshopper = construction({body: "midsize", plant: "heliMini", grasshopper: true});
for (const body of Object.keys(HELICOPTER_BODIES)) BODIES[body] = helicopterBodyRow(body);
const addedBoats = [];
for (const body of ["dinghy", "speedboat"]) {
  if (!Object.hasOwn(BODIES, body)) { BODIES[body] = boatBodyRow(body); addedBoats.push(body); }
}
const addedHovers = [];
for (const body of ["hoverSmall", "hoverStandard"]) {
  if (!Object.hasOwn(BODIES, body)) { BODIES[body] = hoverBodyRow(body); addedHovers.push(body); }
}
after(() => {
  for (const body of Object.keys(HELICOPTER_BODIES)) delete BODIES[body];
  for (const body of addedBoats) delete BODIES[body];
  for (const body of addedHovers) delete BODIES[body];
});

test("helicopters stay gated behind HELICOPTERS_OFFERED while pure tables remain accessible", () => {
  assert.equal(HELICOPTERS_OFFERED, false);
  // Grasshopper conversions on live land cars fail closed while HELICOPTERS_OFFERED is false.
  assert.equal(gatedGrasshopper.valid, false);
  assert(gatedGrasshopper.errors.some(e => /not enabled yet/i.test(e)));
  for (const body of Object.keys(HELICOPTER_BODIES)) {
    assert.equal(initialBodies.includes(body), false);
    assert.equal(Object.hasOwn(TARGET_SIZES, body), false);
    assert.equal(isHelicopterBody(body), true);
  }
  assert.equal(isHelicopterBody("midsize"), false);
  assert.equal(isHelicopterPlant("heliSmall"), true);
  assert.equal(isPlantKey("heliSuper"), true);
  assert.equal(plantPrice("heliSuper"), 25000);
  assert.equal(AIRCRAFT_WEAPONS.bomb.aircraftOnly, true);
  assert.equal(AIRCRAFT_WEAPONS.sam.toHitAir, 6);
  assert.equal(AIRCRAFT_WEAPONS.sam.toHitGround, 11);
});

test("helicopter performance, power burn, winch speeds, rotor hits and pilot skill gate match Compendium pp. 27, 38, 41, 72-73", () => {
  // Underpowered (< 1x) -> 0; 1x..1.5x -> 5 mph; >= 1.5x -> 10 mph.
  assert.deepEqual(helicopterPerformance(4999, 5000), {acceleration: 0, topSpeed: 0});
  assert.equal(helicopterAcceleration(5000, 5000), 5);
  assert.equal(helicopterAcceleration(7499, 5000), 5);
  assert.equal(helicopterAcceleration(7500, 5000), 10);

  // Top speed: floor((300 * PF / (PF + W)) / 2.5) * 2.5; retracted landing gear +10 mph; CACR caps at 250.
  assert.equal(helicopterTopSpeed(8000, 4000), 200);
  assert.equal(helicopterTopSpeed(8000, 4000, {gearRetracted: true}), 210);
  assert.equal(helicopterTopSpeed(20000, 4000), 250);
  assert.equal(helicopterTopSpeed(20000, 4000, {gearRetracted: true, cacr: true}), 250);

  // Power consumption formula (p. 72): (PU * currentSpeed) / (20000 * (maxSpeed / 100)).
  assert.equal(helicopterPowerConsumption({powerUnits: 200, currentSpeed: 100, maxSpeed: 100}), 1);

  // Winch reel-in speeds (p. 73).
  assert.equal(winchReelSpeed(500), 1);
  assert.equal(winchReelSpeed(1500), 0.5);
  assert.equal(winchReelSpeed(3500), 0.25);
  assert.equal(winchReelSpeed(4500), 0);

  // Rotor hit damage: 1-5 -> 1, 6 -> 2.
  for (let r = 1; r <= 5; r++) assert.equal(rotorHitDamage(r), 1);
  assert.equal(rotorHitDamage(6), 2);

  // Untrained characters cannot even start a helicopter (pp. 27, 41).
  assert.match(helicopterPilotRefusal(-1), /Helicopter Pilot skill/i);
  assert.equal(helicopterPilotRefusal(0), "");
  assert.equal(helicopterPilotRefusal(2), "");
});

test("helicopterDesign prices and validates bodies, CACR, extra blades, foils, rotor armor, cargo back weapons and refusals", () => {
  // Hand-computed heliSmall ($20,000, 800 lb, 19 sp, HC 2, 5/3 rotor DP, $20/10 lb armor) + heliSmall plant ($15,000, 3,000 lb, 10 sp, 8,000 PF)
  // + 2 extra main blades ($2,000, 400 lb) + 2 extra tail blades ($500, 100 lb) -> 4+4 blades -> +1 HC (HC 3), 7/5 rotor DP
  // + improved tail (+20% body: $4,000, 160 lb) + 2 sets maneuver foils (2 * 25*20 = $1,000, 2 * 10*10 = 200 lb)
  // + 2 pts main rotor armor (2 * 2*20 = $80, 2 * 0.5*10 = 10 lb) + 2 pts tail rotor armor (2 * 1.5*20 = $60, 2 * 0.5*10 = 10 lb)
  // + 20 plastic front armor ($400, 200 lb) + 1 crew (150 lb, 2 sp).
  const res = helicopterDesign({
    body: "heliSmall",
    plant: "heliSmall",
    extraMainBlades: 2,
    extraTailBlades: 2,
    improvedTail: true,
    maneuverFoils: 2,
    mainRotorArmor: 2,
    tailRotorArmor: 2,
    armor: {front: 20}
  });
  assert.equal(res.valid, true, res.errors.join("; "));
  assert.equal(res.cost, 43040); // 20000+15000+2000+500+4000+1000+80+60+400
  assert.equal(res.weight, 5030); // 800+3000+400+100+160+200+10+10+200+150
  assert.equal(res.handlingClass, 3); // base 2 + 1 for 4+ main & tail blades
  assert.equal(res.foilHandlingClass, 4);
  assert.equal(res.foilManeuverReduction, 1);
  assert.equal(res.mainRotorDP, 9); // 5 + 2 blades + 2 armor
  assert.equal(res.tailRotorDP, 7); // 3 + 2 blades + 2 armor
  assert.equal(res.usedSpaces, 12); // 10 plant + 2 crew
  assert.equal(res.acceleration, 10); // 8000 >= 1.5 * 5030 (7545)

  // CACR: +20% body cost, 400 lb, 2 sp, +1 HC (max 3), both rotors get mainRotorDP; extra blades doubled & NO extra HC bonus.
  const cacrHeli = helicopterDesign({
    body: "heliStandard",
    plant: "heliStandard",
    cacr: true,
    extraMainBlades: 2
  });
  assert.equal(cacrHeli.valid, true, cacrHeli.errors.join("; "));
  assert.equal(cacrHeli.handlingClass, 3); // base 2 + 1 CACR (no second +1 from blades)
  assert.equal(cacrHeli.mainRotorDP, 8); // 6 + 2
  assert.equal(cacrHeli.tailRotorDP, 8); // both blades match main rotor

  // Back weapons on heliStandard (6 cargo spaces) draw from cargo space (pp. 72-73).
  const backCargo = helicopterDesign({body: "heliStandard", plant: "heliStandard", backWeaponSpaces: 4});
  assert.equal(backCargo.valid, true, backCargo.errors.join("; "));
  assert.equal(backCargo.cargoUsed, 4);
  assert.equal(backCargo.usedSpaces, 15); // 13 plant + 2 crew (not 19)

  // Non-stretcher passengers take 1 space and 150 lb each (Classic p. 51, Compendium pp. 72-73), filling cargo first.
  const noPass = helicopterDesign({body: "heliSmall", plant: "heliSmall"});
  const onePass = helicopterDesign({body: "heliSmall", plant: "heliSmall", passengers: 1});
  assert.equal(onePass.valid, true, onePass.errors.join("; "));
  assert.equal(onePass.usedSpaces - noPass.usedSpaces, 1);
  assert.equal(onePass.weight - noPass.weight, 150);

  // Stowaway heliOneMan exposes its 13-space cargo breakdown footprint (p. 72).
  const stow = helicopterDesign({body: "heliOneMan", plant: "heliMini", stowaway: true});
  assert.equal(stow.valid, true, stow.errors.join("; "));
  assert.equal(stow.stowawayCargoSpaces, 13);

  // Plastic rotor armor type (fireproof) prices correctly even when the hull carries metal armor (p. 73).
  const metalHullFireproofRotor = helicopterDesign({
    body: "heliSmall",
    plant: "heliSmall",
    armorType: "fireproof",
    metal: {front: 10},
    mainRotorArmor: 4
  });
  assert.equal(metalHullFireproofRotor.valid, true, metalHullFireproofRotor.errors.join("; "));
  // 4 pts * 2 (main) * $20 * 2 (fireproof) = $320; weight = 4 * 0.5 * 10 * 1 = 20 lb.
  const metalHullOnly = helicopterDesign({body: "heliSmall", plant: "heliSmall", armorType: "fireproof", metal: {front: 10}});
  assert.equal(metalHullFireproofRotor.cost - metalHullOnly.cost, 320);
  assert.equal(metalHullFireproofRotor.weight - metalHullOnly.weight, 20);

  // Refusals: mixing plastic & metal, stowaway on non-one-man, pontoons + retractable gear, non-heli plant, weight > PF, refused accessories.
  const bad = helicopterDesign({
    body: "heliSmall",
    plant: "car3",
    stowaway: true,
    pontoons: true,
    retractableLandingGear: true,
    armor: {front: 5},
    metal: {rear: 2},
    mainRotorArmor: 11,
    equipmentKinds: ["wheelguard", "overdrive", "bilgePump"]
  });
  assert.equal(bad.valid, false);
  assert(bad.errors.some(e => /requires a helicopter power plant/i.test(e)));
  assert(bad.errors.some(e => /stowaway/i.test(e)));
  assert(bad.errors.some(e => /Pontoons and retractable landing gear/i.test(e)));
  assert(bad.errors.some(e => /cannot mix plastic and metal/i.test(e)));
  assert(bad.errors.some(e => /Main rotor armor cannot exceed 10/i.test(e)));
  assert(bad.errors.some(e => /Wheel guards cannot be fitted/i.test(e)));
});

test("flight maneuvers, climb, dive/pull-out, free-fall, 3D range/arcs, Crash Table 4 and Rotor Failure match Compendium pp. 11-12, 26-27, 38", () => {
  // Maneuver limits: D3 max, rotate <= 20 mph, backward <= 20 mph (+D1/+D2), 2 sets foils -D1 at > 60 mph.
  assert.equal(helicopterManeuverLimit("veer", 4).allowed, false);
  assert.equal(helicopterManeuverLimit("rotate", 2, {speed: 25}).allowed, false);
  assert.equal(helicopterManeuverLimit("rotate", 2, {speed: 20}).difficulty, 2);
  assert.equal(helicopterManeuverLimit("veer", 2, {speed: 15, reverse: true}).difficulty, 4);
  assert.equal(helicopterManeuverLimit("veer", 2, {speed: 65, maneuverFoils: 2}).difficulty, 1);
  assert.equal(helicopterManeuverLimit("veer", 2, {speed: 60, maneuverFoils: 2}).difficulty, 2); // strictly > 60 mph per p. 73

  // Climb: 1/2" forward per 1/4" climb, max 1/2"/turn.
  assert.deepEqual(helicopterClimb({altitude: 1, forwardInches: 2, climbInches: 0.5}), {newAltitude: 1.5, remainingForward: 1});
  assert.throws(() => helicopterClimb({altitude: 1, forwardInches: 2, climbInches: 0.75}), /cannot climb more than 1\/2"/i);

  // Dive & pull-out (p. 26 worked example: 35 mph dive -> 30 -> 25 -> 20 -> ... -> 0 at turn 7).
  const dive1 = helicopterDiveStep({altitude: 5, currentSpeed: 40, diveSpeed: 0, altitudeDrop: 1});
  assert.deepEqual(dive1, {newAltitude: 4, newSpeed: 50, newDiveSpeed: 10, hitGround: false});
  assert.throws(() => helicopterDiveStep({altitude: 5, currentSpeed: 40, diveSpeed: 0, altitudeDrop: 2}), /maximum dive acceleration/i);
  const pull1 = helicopterDivePullout({altitude: 10, currentSpeed: 80, diveSpeed: 35, pulloutClimb: 0.5});
  assert.equal(pull1.newDiveSpeed, 30);
  assert.equal(pull1.newSpeed, 75);
  assert.equal(pull1.levelFlight, false);

  // Deceleration check: 5/10 safe, 15 crash roll, >15 disallowed.
  assert.deepEqual(helicopterDecelerateCheck(10), {allowed: true, crashRollRequired: false});
  assert.deepEqual(helicopterDecelerateCheck(15), {allowed: true, crashRollRequired: true});
  assert.equal(helicopterDecelerateCheck(20).allowed, false);

  // Free-Fall Damage Table (p. 27 worked example: 14" altitude + 30 mph downward speed -> 65 + 30 = 95 mph!).
  assert.equal(helicopterFreeFallSpeed(14, 30), 95);
  assert.equal(helicopterFreeFallSpeed(2.25), 20);
  assert.equal(helicopterFreeFallSpeed(117.5), 215);

  // 3D Range Modifier (ALL p. 38 worked examples!).
  assert.equal(helicopterRangeModifier(7, 6), -2);
  assert.equal(helicopterRangeModifier(10, 6), -3);
  assert.equal(helicopterRangeModifier(4, 0.5), -1); // 4" is -1, 0.5" point blank ignored
  assert.equal(helicopterRangeModifier(3.5, 0.5), 0); // neither >= 4", not both < 1"
  assert.equal(helicopterRangeModifier(0.75, 0.25), 4); // both < 1" -> point-blank +4

  // 3D Vertical Arcs (p. 38 worked examples).
  assert.equal(helicopterVerticalArcAllowed({horizontalInches: 5, verticalDeltaInches: 4, mount: "front"}), true);
  assert.equal(helicopterVerticalArcAllowed({horizontalInches: 4, verticalDeltaInches: 5, mount: "front"}), false);
  assert.equal(helicopterVerticalArcAllowed({horizontalInches: 4, verticalDeltaInches: 5, mount: "top"}), true);
  assert.equal(helicopterVerticalArcAllowed({horizontalInches: 4, verticalDeltaInches: 5, mount: "front", universalTurret: true}), true);
  assert.equal(helicopterVerticalArcAllowed({horizontalInches: 2, verticalDeltaInches: -7, mount: "front"}), false);
  assert.equal(helicopterVerticalArcAllowed({horizontalInches: 2, verticalDeltaInches: -7, mount: "turret"}), true);

  // Crash Table 4 brackets (speed 40 -> mod 0, difficulty 3 -> 0).
  assert.equal(helicopterCrashResult({dice: 2, speed: 40}).kind, "involuntaryDrift");
  assert.equal(helicopterCrashResult({dice: 5, speed: 40}).kind, "involuntaryVeer");
  assert.equal(helicopterCrashResult({dice: 8, speed: 40}).kind, "severeVeer");
  assert.equal(helicopterCrashResult({dice: 11, speed: 40}).kind, "divingVeer");
  assert.equal(helicopterCrashResult({dice: 12, speed: 40}).kind, "spinout");
  assert.equal(helicopterCrashResult({dice: 12, speed: 40, modifier: 7}).kind, "rotorsFail");

  // Rotor Failure Table (p. 12).
  assert.equal(rotorFailureCheck({dice: 7, speed: 60}).status, "ok");
  assert.equal(rotorFailureCheck({dice: 7, speed: 100}).status, "damaged"); // 7 + 1 = 8
  assert.equal(rotorFailureCheck({dice: 7, speed: 100, previouslyDamaged: true}).status, "failed");
  assert.equal(rotorFailureCheck({dice: 7, speed: 60, rotorDamaged: true}).status, "failed"); // 7 + 4 = 11
});

test("skills, vehicles, turrets, pods, target sizes, heights, tires and record-locks integrate helicopters", () => {
  assert.equal(SKILLS.helicopterPilot, "Helicopter pilot");
  assert.deepEqual(skillSource("helicopterPilot"), {publication: "compendium-2e-1990", page: 41});
  assert.equal(VEHICLE_SKILLS.includes("helicopterPilot"), true);
  assert.equal(vehicleSkill({body: "heliSmall"}), "helicopterPilot");
  const untrained = {health: {value: 3}, campaign: {skills: []}};
  assert.equal(characterSkill(untrained, "helicopterPilot"), -1);

  assert.equal(vehicleFamily("heliStandard"), "helicopter");
  assert.deepEqual(counterSize("heliOneMan"), {width: 0.5, height: 1});
  assert.deepEqual(counterSize("heliTransport"), {width: 1, height: 2});
  assert.deepEqual(wheelPositions({body: "heliSmall"}, 0), []);
  assert.deepEqual(wheelPositions({body: "heliSmall", retractableLandingGear: true}, 3), ["front", "rear-left", "rear-right"]);
  assert.deepEqual(tireCondition([], {family: "helicopter"}), {penalty: 0, bare: [], lostWheels: [], stripped: false, immobilized: false});

  // Turrets mount on underbody only; turretFace returns "underbody".
  assert.equal(turretFace("heliStandard", "turret"), "underbody");
  assert.equal(turretCapacity("heliTransport"), 4);
  assert.equal(bodyPlatformCapacity("heliSmall"), 2);
  assert.equal(bodyPodCapacity("heliTransport"), 4);

  // Target sizes (p. 29): explicit top & underbody modifiers (+1 small, +2 standard/transport).
  assert.equal(targetSizeModifier({body: "heliOneMan", firerArc: "front", side: "front"}), -1);
  assert.equal(targetSizeModifier({body: "heliOneMan", firerArc: "front", side: "top"}), 1);
  assert.equal(targetSizeModifier({body: "heliOneMan", firerArc: "front", side: "underbody"}), 1);
  assert.equal(targetSizeModifier({body: "heliTransport", firerArc: "front", side: "front"}), 0);
  assert.equal(targetSizeModifier({body: "heliTransport", firerArc: "front", side: "side"}), 2);
  assert.equal(targetSizeModifier({body: "heliTransport", firerArc: "front", side: "underbody"}), 2);

  assert.equal(bodyHasHeight("heliTransport"), true);
  assert.equal(bodyHeightFeet("heliSmall"), 7.5);
  assert.equal(bodyHeightFeet("heliStandard"), 11.25);

  // Record locks: helicopters allow wheels: 0 while land vehicles still refuse wheels < 2.
  assert.equal(vehicleUpdateRefusal({type: "vehicle", system: {design: {body: "heliSmall", wheels: 0}}}, {"system.design.wheels": 0}, {isGM: false}), null);
  assert.equal(vehicleUpdateRefusal({type: "vehicle", system: {design: {body: "midsize", wheels: 4}}}, {"system.design.wheels": 0}, {isGM: false}), LAND_WHEELS_MIN);
});

test("construction() handles all 4 helicopter bodies, turrets, bombs, grasshoppers, build locks and VehicleData round-trip", async () => {
  // All 4 helicopter bodies build cleanly with their default plants.
  for (const body of Object.keys(HELICOPTER_BODIES)) {
    const res = construction({body});
    assert.equal(res.valid, true, `${body}: ${res.errors.join("; ")}`);
    assert.equal(res.wheels, 0);
    assert(res.acceleration > 0 && res.topSpeed > 0, body);
  }

  // Helicopter with bomb, bomb bay, retractable landing gear and underbody turret (no skid stretchers without skids).
  const turret = {type: "component", system: {kind: "turret", mount: "turret", capacity: 2, spaces: 2, weight: 100, cost: 500}};
  const gun = {type: "weapon", system: {kind: "mg", mount: "turret", spaces: 1, weight: 150, cost: 1000, ammunition: {max: 0}, ammoCost: 0, ammoWeight: 0}};
  const armed = construction({
    body: "heliSmall",
    plant: "heliSmall",
    retractableLandingGear: true,
    passengers: 1,
    items: [turret, gun, HELICOPTER_PRESETS.bomb, HELICOPTER_PRESETS.bombBay]
  });
  assert.equal(armed.valid, true, armed.errors.join("; "));
  assert.equal(armed.wheels, 3);
  assert.equal(armed.topSpeedRetracted, armed.topSpeed + 10);

  // Skid stretchers work on a skidded helicopter (saving 1 cabin space), but are refused with retractable landing gear (p. 73).
  const skiddedRescue = construction({
    body: "heliSmall",
    plant: "heliSmall",
    passengers: 1,
    items: [HELICOPTER_PRESETS.skidStretcher]
  });
  assert.equal(skiddedRescue.valid, true, skiddedRescue.errors.join("; "));
  assert.equal(skiddedRescue.usedSpaces, 12); // 10 plant + 2 crew; passenger rides on stretcher
  const badStretcher = construction({
    body: "heliSmall",
    plant: "heliSmall",
    retractableLandingGear: true,
    passengers: 1,
    items: [HELICOPTER_PRESETS.skidStretcher]
  });
  assert.equal(badStretcher.valid, false);
  assert(badStretcher.errors.some(e => /Skid stretchers require skids/i.test(e)));

  // Top-mounted weapons, back turrets, and exceeding 1/3 space on a facing are refused on helicopters.
  const badTop = construction({
    body: "heliSmall",
    items: [{type: "weapon", system: {kind: "mg", mount: "top", spaces: 1, weight: 100, cost: 500, ammunition: {max: 0}, ammoCost: 0, ammoWeight: 0}}]
  });
  assert.equal(badTop.valid, false);
  assert(badTop.errors.some(e => /cannot mount weapons or turrets on top/i.test(e)));

  const badBackTurret = construction({
    body: "heliStandard",
    items: [{type: "component", system: {kind: "turret", mount: "turretBack", capacity: 2, spaces: 2, weight: 100, cost: 500}}]
  });
  assert.equal(badBackTurret.valid, false);
  assert(badBackTurret.errors.some(e => /cannot mount a back turret/i.test(e)));

  // heliOneMan has 13 spaces -> 1/3 limit = 4.333 spaces; 5 spaces on front fails.
  const badFacingThird = construction({
    body: "heliOneMan",
    plant: "heliMini",
    items: [{type: "weapon", system: {kind: "heavyGun", mount: "front", spaces: 5, weight: 100, cost: 500, ammunition: {max: 0}, ammoCost: 0, ammoWeight: 0}}]
  });
  assert.equal(badFacingThird.valid, false);
  assert(badFacingThird.errors.some(e => /exceeds one third of helicopter space/i.test(e)));

  // Non-aircraft land car refuses heliMini plant and aerial bombs.
  const badCar = construction({body: "midsize", plant: "heliMini", items: [HELICOPTER_PRESETS.bomb]});
  assert.equal(badCar.valid, false);
  assert(badCar.errors.some(e => /helicopter power plant fits only/i.test(e)));
  assert(badCar.errors.some(e => /only be carried by aircraft/i.test(e)));

  // Grasshopper conversion on eligible car, hovercraft, boat, and trike bodies (p. 74).
  assert.equal(isGrasshopperEligibleBody("midsize"), true);
  assert.equal(isGrasshopperEligibleBody("van"), false);
  const hopper = construction({body: "midsize", plant: "heliMini", grasshopper: true});
  assert.equal(hopper.valid, true, hopper.errors.join("; "));
  assert.equal(hopper.grasshopper.airHC, 2);
  assert.equal(hopper.grasshopper.mainRotorDP, 5);
  assert.equal(hopper.grasshopper.tailRotorDP, 3);
  assert.equal(hopper.powerCapacity, 200);
  assert(hopper.grasshopper.airAcceleration > 0);

  // Hovercraft grasshopper (hoverSmall + heliMini) applies +$15,000, +1 space, helicopter plant & grasshopper summary.
  const hoverHopper = construction({body: "hoverSmall", plant: "heliMini", grasshopper: true});
  assert.equal(hoverHopper.valid, true, hoverHopper.errors.join("; "));
  assert.equal(hoverHopper.grasshopper.airHC, 2);
  assert(hoverHopper.grasshopper.airAcceleration > 0);
  assert.equal(hoverHopper.usedSpaces, 11); // 8 plant + 1 rotor equipment + 2 crew
  const badHoverHopper = construction({body: "hoverSmall", plant: "heliMini", grasshopper: true, cacr: true, items: [turret]});
  assert.equal(badHoverHopper.valid, false);
  assert(badHoverHopper.errors.some(e => /underbody pop-up turret/i.test(e)));
  assert(badHoverHopper.errors.some(e => /coaxial counter-rotating/i.test(e)));

  // Boat grasshopper (speedboat + heliSmall) applies +$15,000, +1 space, helicopter plant & grasshopper summary.
  const boatHopper = construction({body: "speedboat", plant: "heliSmall", grasshopper: true});
  assert.equal(boatHopper.valid, true, boatHopper.errors.join("; "));
  assert.equal(boatHopper.grasshopper.airHC, 2);
  assert(boatHopper.grasshopper.airAcceleration > 0);
  const badBoatHopper = construction({body: "speedboat", plant: "heliSmall", grasshopper: true, boatTop: "full", retractableLandingGear: true, items: [turret]});
  assert.equal(badBoatHopper.valid, false);
  assert(badBoatHopper.errors.some(e => /underbody pop-up turret/i.test(e)));
  assert(badBoatHopper.errors.some(e => /retractable landing gear/i.test(e)));

  // Trike grasshopper recognizes the helicopter plant (no false "power plant does not match the vehicle family" error).
  const trikeHopper = construction({body: "trikeMedium", plant: "heliMini", grasshopper: true});
  assert.equal(trikeHopper.errors.some(e => /does not match the vehicle family/i.test(e)), false);

  // Grasshopper refuses non-pop-up turrets and CACR/extra blades/retractable gear.
  const badHopper = construction({
    body: "midsize",
    plant: "heliMini",
    grasshopper: true,
    cacr: true,
    items: [turret]
  });
  assert.equal(badHopper.valid, false);
  assert(badHopper.errors.some(e => /underbody pop-up turret/i.test(e)));
  assert(badHopper.errors.some(e => /coaxial counter-rotating/i.test(e)));

  // Build locks: originalConstruction locks helicopter options AND refuses converting an already-built car to a grasshopper.
  const builtCar = originalConstruction({body: "midsize", chassis: "standard", suspension: "heavy"});
  assert.equal(builtCar.heliRecorded, undefined);
  assert.throws(() => originalConstruction({body: "midsize", chassis: "standard", suspension: "heavy", grasshopper: true}, builtCar), new RegExp(HELICOPTER_LOCKED.slice(0, 30)));

  const design = {body: "heliSmall", chassis: "standard", suspension: "heavy", cacr: true, improvedTail: true, maneuverFoils: 2, pontoons: false, retractableLandingGear: true};
  assert.equal(builtBody(design).wheels, 3);
  const locked = originalConstruction(design);
  assert.equal(locked.heliRecorded, true);
  assert.equal(locked.cacr, true);
  assert.throws(() => originalConstruction({...design, cacr: false}, locked), new RegExp(HELICOPTER_LOCKED.slice(0, 30)));

  // Designer choices helper.
  const choices = helicopterDesignerChoices({body: "heliSmall", plant: "heliSmall", retractableLandingGear: true});
  assert.equal(choices.wheels, 3);
  assert.equal(choices.plant.includes("heliSuper"), true);

  // VehicleData schema round-trip.
  const saved = await reopened("vehicle", {
    design: {
      body: "heliStandard",
      plant: "heliStandard",
      wheels: 0,
      stowaway: false,
      cacr: true,
      extraMainBlades: 2,
      extraTailBlades: 0,
      improvedTail: true,
      maneuverFoils: 2,
      pontoons: true,
      retractableLandingGear: false,
      mainRotorArmor: 5,
      tailRotorArmor: 0,
      grasshopper: false
    },
    originalConstruction: {
      chassis: "standard",
      suspension: "heavy",
      heliRecorded: true,
      cacr: true,
      extraMainBlades: 2,
      improvedTail: true,
      maneuverFoils: 2,
      pontoons: true
    }
  });
  assert.equal(saved.design.wheels, 0);
  assert.equal(saved.design.cacr, true);
  assert.equal(saved.design.extraMainBlades, 2);
  assert.equal(saved.design.improvedTail, true);
  assert.equal(saved.design.maneuverFoils, 2);
  assert.equal(saved.design.pontoons, true);
  assert.equal(saved.design.mainRotorArmor, 5);
  assert.equal(saved.originalConstruction.heliRecorded, true);
});
