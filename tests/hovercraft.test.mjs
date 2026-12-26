// SPDX-License-Identifier: GPL-3.0-only
// Behavioral tests for Compendium hovercraft pure rules, construction, schema, arcs, turrets, skills and limits (#28 Track C).
import test, {after} from "node:test";
import assert from "node:assert/strict";
import {
  HOVERCRAFT_OFFERED, HOVER_BODIES, HOVER_SKIRTS, HOVER_TARGET_SIZES, HOVER_TURRET_CAPACITY,
  HOVER_LOCKED, HOVER_PRESETS, isHoverBody, isOversizedHover, hoverCounterSize, hoverBodyRow,
  hoverSkirtPositions, hoverAcceleration, hoverTopSpeed, hoverPerformance, hoverPowerUnitsPerTenMiles,
  hoverElectricRange, hoverFanDamage, hoverPlenumStatus, hoverTurretRearBlocked, hoverWeaponMountError,
  hoverCollisionWeights, hoverDesign, hoverManeuverLimit, hoverVectorAccelerate, hoverEmergencyBrake,
  hoverCrashResult, hoverDesignerChoices
} from "../module/rules/hovercraft.mjs";
import {BODIES, construction, originalConstruction, builtBody} from "../module/rules/construction.mjs";
import {gasEngine} from "../module/rules/gasoline.mjs";
import {BASE_FACINGS, LONG_FACINGS, bodyFacings, purchaseMounts, placeLabel} from "../module/rules/armor-locations.mjs";
import {turretCapacity, bodyPlatformCapacity, turretBlockedEnd, turretBlockedMessage, turretFace, vehiclePurchaseMounts} from "../module/rules/turrets.mjs";
import {vehicleFamily, counterSize, vehicleSkill, drivingAbility, salvoArcs, vehicleArc, wheelPositions} from "../module/rules/vehicles.mjs";
import {TARGET_SIZES, targetSizeModifier} from "../module/rules/target-size.mjs";
import {bodyHeightFeet, bodyHasHeight} from "../module/rules/vehicle-heights.mjs";
import {SKILLS, VEHICLE_SKILLS, skillSource, characterSkill} from "../module/rules/characters.mjs";
import {tireCondition} from "../module/rules/tires.mjs";
import {vehicleUpdateRefusal, LAND_WHEELS_MIN} from "../module/rules/record-locks.mjs";
import {reopened} from "./support/data-model.mjs";

const initialBodies = Object.keys(BODIES);
for (const body of Object.keys(HOVER_BODIES)) BODIES[body] = hoverBodyRow(body);
after(() => {
  for (const body of Object.keys(HOVER_BODIES)) delete BODIES[body];
});

test("hovercraft stay gated behind HOVERCRAFT_OFFERED while pure tables remain accessible", () => {
  assert.equal(HOVERCRAFT_OFFERED, false);
  for (const body of Object.keys(HOVER_BODIES)) {
    assert.equal(initialBodies.includes(body), false);
    assert.equal(Object.hasOwn(TARGET_SIZES, body), false);
    assert.equal(isHoverBody(body), true);
  }
  assert.equal(isHoverBody("midsize"), false);
  assert.equal(isOversizedHover("hoverLarge"), false);
  assert.equal(isOversizedHover("hoverSmallCargo"), true);
  assert.equal(isOversizedHover("hoverCargo"), true);
});

test("performance formulas match Compendium p. 70 worked electric example, turbofans, gas and electric range", () => {
  // Compendium p. 70 worked electric example: 7,600 lb standard hover + 8,000 PF Super boat plant -> 10 mph accel, 182.5 mph top.
  const ex = hoverPerformance(8000, 7600);
  assert.equal(ex.acceleration, 10);
  assert.equal(ex.topSpeed, 182.5);

  // Power brackets: < 1/3 no lift; 1/3..1/2 -> 2.5; 1/2..1 -> 5; 1..2 -> 10; >= 2 -> 15.
  assert.deepEqual(hoverPerformance(999, 3000), {acceleration: 0, topSpeed: 0});
  assert.equal(hoverAcceleration(1000, 3000), 2.5);
  assert.equal(hoverAcceleration(1500, 3000), 5);
  assert.equal(hoverAcceleration(3000, 3000), 10);
  assert.equal(hoverAcceleration(6000, 3000), 15);

  // Turbofans add +5 accel and +20 top speed (but cannot lift an underpowered hover).
  assert.deepEqual(hoverPerformance(999, 3000, {turbofans: true}), {acceleration: 0, topSpeed: 0});
  assert.deepEqual(hoverPerformance(8000, 7600, {turbofans: true}), {acceleration: 15, topSpeed: 202.5});
  assert.equal(hoverTopSpeed(8000, 7600, {turbofans: true, streamlined: true}), 222.5);

  // Car gas top-speed formula (240 * PF / (PF + W), rounded down to 2.5 mph).
  assert.deepEqual(hoverPerformance(9500, 7600, {gas: true}), {acceleration: 10, topSpeed: 132.5});

  // Electric range (p. 70): 200 miles at <=55 mph; +2 power units per 10 miles for each 10 mph over 55.
  assert.equal(hoverPowerUnitsPerTenMiles(40), 10);
  assert.equal(hoverPowerUnitsPerTenMiles(55), 10);
  assert.equal(hoverPowerUnitsPerTenMiles(65), 12);
  assert.equal(hoverPowerUnitsPerTenMiles(75), 14);
  assert.equal(hoverElectricRange(55), 200);
  assert.equal(hoverElectricRange(65), 166);
});

test("hoverDesign calculates hull, fan variants, skirts, guards, fan armor, stabilizer and refusals", () => {
  // Hand-computed hoverStandard with 4 thrust fans (+15% hull cost/weight, +1 HC), turbofans (+20% base cost),
  // standard fireproof skirts (4 x $400 x 2 = $3,200; 4 x 100 = 400 lb), boatLarge ($5,000, 2,000 lb, 8 sp, 5,000 PF),
  // 20 plastic front armor ($400, 200 lb), 2 pts plastic fan armor on 1 fan ($20, 8 lb), 5 pts plastic skirt guard ($50, 20 lb),
  // vertical stabilizer ($1,000, 150 lb), 1 crew (150 lb, 2 sp).
  const res = hoverDesign({
    body: "hoverStandard",
    plant: "boatLarge",
    thrustFans: 4,
    turbofans: true,
    skirtType: "standard",
    skirtFireproof: true,
    skirtGuards: [5],
    fanArmor: [2],
    verticalStabilizer: true,
    armor: {front: 20}
  });
  assert.equal(res.valid, true, res.errors.join("; "));
  // Hull: 3000 * 1.15 = 3450 cost, 2600 * 1.15 = 2990 wt; turbofan = +600 cost.
  // Cost: 3450 + 600 + 5000 + 3200 + 50 + 20 + 400 + 1000 = 13720.
  assert.equal(res.cost, 13720);
  // Weight: 2990 + 2000 + 400 + 20 + 8 + 200 + 150 + 150 = 5918.
  assert.equal(res.weight, 5918);
  assert.equal(res.handlingClass, 4); // base 3 + 1 for 4 fans
  assert.equal(res.usedSpaces, 10); // 8 plant + 2 crew
  assert.equal(res.fanDP, 4);
  assert.equal(res.rearTurretBlocked, true);
  assert.deepEqual(res.skirtDPs, {front: 20, left: 20, right: 20, rear: 20});

  // 2 thrust fans: -10% hull cost/weight, -1 HC, rear turret NOT blocked.
  const twoFan = hoverDesign({body: "hoverSmall", plant: "boatMedium", thrustFans: 2});
  assert.equal(twoFan.valid, true, twoFan.errors.join("; "));
  assert.equal(twoFan.handlingClass, 2); // base 3 - 1
  assert.equal(twoFan.rearTurretBlocked, false);
  // Hull: 2300*0.9=2070, 1400*0.9=1260; plant boatMedium: 2000, 1000; 4 std skirts: 4*300=1200, 4*80=320; crew: 150.
  assert.equal(twoFan.cost, 5270);
  assert.equal(twoFan.weight, 2730);

  // Oversized hovercraft accepts 10 armor facings and 6 mixable skirts.
  const cargo = hoverDesign({
    body: "hoverSmallCargo",
    plant: "boatSuper",
    skirts: {front: "extraHeavy", left: "heavy", leftBack: "heavy", right: "standard", rightBack: "standard", rear: "standard"},
    armor: {front: 10, leftBack: 10, topBack: 5, underbodyBack: 5},
    skirtGuards: [{metal: 2}]
  });
  assert.equal(cargo.valid, true, cargo.errors.join("; "));
  assert.equal(cargo.skirtDPs.front, 42);
  assert.equal(cargo.skirtDPs.leftBack, 35);
  assert.equal(cargo.skirtDPs.rear, 28);

  // Refusals: turbofan + turbocharger, back-half armor on small hover, non-hover plant, refused accessories, over-max guard/fan armor.
  const bad = hoverDesign({
    body: "hoverStandard",
    plant: "gas300",
    engineMods: ["turbo"],
    turbofans: true,
    armor: {leftBack: 5},
    skirtGuards: [11],
    fanArmor: [11],
    equipmentKinds: ["spoiler", "bilgePump", "overdrive"]
  });
  assert.equal(bad.valid, false);
  assert(bad.errors.some(e => /Turbofans cannot be combined/i.test(e)));
  assert(bad.errors.some(e => /cannot carry armor on leftBack/i.test(e)));
  assert(bad.errors.some(e => /Plastic skirt guard cannot exceed 10/i.test(e)));
  assert(bad.errors.some(e => /Fan armor cannot exceed 10/i.test(e)));
  assert(bad.errors.some(e => /Spoilers cannot be fitted/i.test(e)));
  assert(bad.errors.some(e => /Bilge pumps cannot be fitted/i.test(e)));
  assert(bad.errors.some(e => /Overdrive cannot be fitted/i.test(e)));
  assert.throws(() => hoverDesign({body: "hoverStandard", plant: "boatLarge", skirtGuards: [null]}), /skirt guard entry/i);

  // Gas engine modification bonuses (turboSupercharger: +5 accel, +20 top speed at loaded weight before streamlining).
  const boostedGas = hoverDesign({body: "hoverStandard", plant: "gas300", engineMods: ["turboSupercharger"]});
  assert.equal(boostedGas.valid, true, boostedGas.errors.join("; "));
  const unboostedAtSameWeight = hoverPerformance(gasEngine("gas300", ["turboSupercharger"]).power, boostedGas.weight, {gas: true});
  assert.equal(boostedGas.acceleration, unboostedAtSameWeight.acceleration + 5);
  assert.equal(boostedGas.topSpeed, unboostedAtSameWeight.topSpeed + 20);
  const streamlinedBoostedGas = hoverDesign({body: "hoverStandard", plant: "gas300", engineMods: ["turboSupercharger"], streamlined: true});
  assert.equal(streamlinedBoostedGas.topSpeed, Math.floor((boostedGas.topSpeed * 1.1) / 2.5) * 2.5);
});

test("fan damage, plenum collapse, collision weight split and ATG mount rules work accurately", () => {
  for (let r = 1; r <= 5; r++) assert.equal(hoverFanDamage(r), 1);
  assert.equal(hoverFanDamage(6), 2);

  // Small hover: losing 1 skirt -> -2 HC, no collapse; losing 2 skirts -> collapsed.
  assert.deepEqual(hoverPlenumStatus({body: "hoverStandard", intactSkirts: ["front", "left", "right"]}), {
    collapsed: false, missingSides: ["rear"], hcPenalty: 2
  });
  assert.deepEqual(hoverPlenumStatus({body: "hoverStandard", intactSkirts: ["front", "right"]}), {
    collapsed: true, missingSides: ["rear", "left"], hcPenalty: 4
  });
  // Lift fan lost -> immediate collapse even with all skirts intact.
  assert.equal(hoverPlenumStatus({body: "hoverStandard", liftFanAlive: false}).collapsed, true);

  // Oversized hover: losing only left (while leftBack intact) does NOT lose the left side!
  assert.deepEqual(hoverPlenumStatus({body: "hoverCargo", intactSkirts: ["front", "leftBack", "right", "rightBack", "rear"]}), {
    collapsed: false, missingSides: [], hcPenalty: 0
  });
  // Losing both left and leftBack plus rear collapses the plenum.
  assert.deepEqual(hoverPlenumStatus({body: "hoverCargo", intactSkirts: ["front", "right", "rightBack"]}), {
    collapsed: true, missingSides: ["rear", "left"], hcPenalty: 4
  });

  // Collision weights: full weight for damage, half weight for speed/conforming.
  assert.deepEqual(hoverCollisionWeights(6000), {damageWeight: 6000, movementWeight: 3000});

  // ATG side-mount allowed only on oversized hovers.
  assert.match(hoverWeaponMountError("hoverLarge", "atg", "left"), /oversized hovercraft/i);
  assert.equal(hoverWeaponMountError("hoverLarge", "atg", "front"), "");
  assert.equal(hoverWeaponMountError("hoverCargo", "atg", "leftBack"), "");
});

test("hoverVectorAccelerate handles all four thrust bands, coasting, stationary launch and gradual shifts", () => {
  // Coasting: -5 mph, keeps vector.
  assert.deepEqual(hoverVectorAccelerate({currentSpeed: 40, vectorHeading: 90, thrustHeading: 0, acceleration: 0}), {
    category: "coast", newSpeed: 35, newVectorHeading: 90, angleRotated: 0, hazard: 0, gradualAccumulated: 0, gradualOriginalSpeed: null
  });
  // From speed 0: moves in thrust direction at accel speed.
  assert.deepEqual(hoverVectorAccelerate({currentSpeed: 0, vectorHeading: 0, thrustHeading: 120, acceleration: 10}), {
    category: "forward", newSpeed: 10, newVectorHeading: 120, angleRotated: 0, hazard: 0, gradualAccumulated: 0, gradualOriginalSpeed: null
  });
  // Flush forward (0°).
  assert.equal(hoverVectorAccelerate({currentSpeed: 30, vectorHeading: 45, thrustHeading: 45, acceleration: 10}).newSpeed, 40);
  // Flush backward (180°): decelerates, and reverses vector when accel > speed.
  const brake = hoverVectorAccelerate({currentSpeed: 30, vectorHeading: 0, thrustHeading: 180, acceleration: 10});
  assert.equal(brake.newSpeed, 20);
  assert.equal(brake.newVectorHeading, 0);
  const rev = hoverVectorAccelerate({currentSpeed: 5, vectorHeading: 0, thrustHeading: 180, acceleration: 10});
  assert.equal(rev.newSpeed, 5);
  assert.equal(rev.newVectorHeading, 180);

  // Forward band (<= 45°): 15° snaps flush; 30° rotates half (15°).
  const f15 = hoverVectorAccelerate({currentSpeed: 30, vectorHeading: 0, thrustHeading: 15, acceleration: 10});
  assert.equal(f15.category, "forward");
  assert.equal(f15.newSpeed, 40);
  assert.equal(f15.newVectorHeading, 15);
  assert.equal(f15.hazard, 0);

  const f30 = hoverVectorAccelerate({currentSpeed: 30, vectorHeading: 0, thrustHeading: 30, acceleration: 10});
  assert.equal(f30.newVectorHeading, 15);
  assert.equal(f30.angleRotated, 15);

  // Gradual shift when speed > 5 * accel: 60 mph + 10 mph at 30° doesn't rotate on turn 1 (10 <= 12), accumulates, then rotates on turn 2 (20 > 12).
  const g1 = hoverVectorAccelerate({currentSpeed: 60, vectorHeading: 0, thrustHeading: 30, acceleration: 10});
  assert.equal(g1.angleRotated, 0);
  assert.equal(g1.gradualAccumulated, 10);
  assert.equal(g1.gradualOriginalSpeed, 60);
  const g2 = hoverVectorAccelerate({
    currentSpeed: g1.newSpeed, vectorHeading: g1.newVectorHeading, thrustHeading: 30, acceleration: 10,
    gradualAccumulated: g1.gradualAccumulated, gradualOriginalSpeed: g1.gradualOriginalSpeed
  });
  assert.equal(g2.angleRotated, 15);
  assert.equal(g2.gradualAccumulated, 0);

  // Side Forward (46°-90°): speed = roundUp2_5(max + min/2); 30 mph + 15 mph at 90° -> ratio 0.5 (1/3..2/3) -> 30° shift, D2 hazard, speed 37.5.
  const sf = hoverVectorAccelerate({currentSpeed: 30, vectorHeading: 0, thrustHeading: 90, acceleration: 15});
  assert.equal(sf.category, "sideForward");
  assert.equal(sf.newSpeed, 37.5);
  assert.equal(sf.newVectorHeading, 30);
  assert.equal(sf.hazard, 2);

  // Side Backward (91°-134°): speed = roundUp2_5(max - min/2); 30 mph + 10 mph at 120° -> ratio 1/3 -> 60° shift, D2 hazard, speed 25.
  const sb = hoverVectorAccelerate({currentSpeed: 30, vectorHeading: 0, thrustHeading: 120, acceleration: 10});
  assert.equal(sb.category, "sideBackward");
  assert.equal(sb.newSpeed, 25);
  assert.equal(sb.newVectorHeading, 60);
  assert.equal(sb.hazard, 2);

  // Backward (135°-179°): speed = |speed - accel|, no side-thrust hazard, 30° table steps.
  const bw = hoverVectorAccelerate({currentSpeed: 30, vectorHeading: 0, thrustHeading: 150, acceleration: 15});
  assert.equal(bw.category, "backward");
  assert.equal(bw.newSpeed, 15);
  assert.equal(bw.newVectorHeading, 60);
  assert.equal(bw.hazard, 0);
});

test("hoverManeuverLimit, hoverEmergencyBrake and Crash Table 6 follow Compendium pp. 12, 19-22", () => {
  // Forbidden maneuvers on hovercraft.
  assert.equal(hoverManeuverLimit("hoverStandard", "bootlegger", 7).allowed, false);
  assert.equal(hoverManeuverLimit("hoverStandard", "tStop", 3).allowed, false);
  assert.equal(hoverManeuverLimit("hoverStandard", "swerve", 2).allowed, false);

  // Size caps apply BEFORE vertical stabilizer reduction.
  assert.equal(hoverManeuverLimit("hoverCargo", "bend", 3, {verticalStabilizer: true, speed: 70}).allowed, false);
  assert.equal(hoverManeuverLimit("hoverCargo", "bend", 2).difficulty, 3);
  assert.equal(hoverManeuverLimit("hoverCargo", "bend", 2, {verticalStabilizer: true, speed: 60}).difficulty, 2);
  assert.equal(hoverManeuverLimit("hoverCargo", "bend", 2, {verticalStabilizer: true, speed: 55}).difficulty, 3);
  assert.equal(hoverManeuverLimit("hoverSmallCargo", "drift", 4).allowed, false);
  assert.equal(hoverManeuverLimit("hoverSmallCargo", "drift", 3).difficulty, 5);
  assert.equal(hoverManeuverLimit("hoverLarge", "bend", 3).difficulty, 4);
  assert.equal(hoverManeuverLimit("hoverLarge", "bend", 4).difficulty, 6);
  assert.equal(hoverManeuverLimit("hoverStandard", "bend", 6).difficulty, 7);
  assert.equal(hoverManeuverLimit("hoverStandard", "bend", 2, {flushBend: true}).difficulty, 3);
  assert.equal(hoverManeuverLimit("hoverStandard", "rotate", 2).difficulty, 2);
  assert.equal(hoverManeuverLimit("hoverStandard", "rotate", 2, {verticalStabilizer: true, speed: 0}).difficulty, 2);
  assert.equal(hoverManeuverLimit("hoverStandard", "rotate", 2, {verticalStabilizer: true, speed: 55}).difficulty, 2);
  assert.equal(hoverManeuverLimit("hoverStandard", "rotate", 2, {verticalStabilizer: true, speed: 60}).difficulty, 1);

  // Emergency braking / skirt dragging.
  assert.equal(hoverEmergencyBrake("trailing").extraDeceleration, 5);
  assert.equal(hoverEmergencyBrake("trailingAndAdjacent").hazard, 4);
  assert.equal(hoverEmergencyBrake("allSkirts").extraDeceleration, 15);
  assert.equal(hoverEmergencyBrake("powerOff").hazard, 5);
  assert.equal(hoverEmergencyBrake("powerOff", {spinout: true}).hazard, 7);
  assert.equal(hoverEmergencyBrake("powerOff").dropsToGround, true);

  // Crash Table 6 brackets (speed 40 -> crashModifier 0, difficulty 3 -> 0).
  assert.equal(hoverCrashResult({dice: 2, speed: 40}).kind, "minorFishtail");
  assert.equal(hoverCrashResult({dice: 3, speed: 40}).kind, "rotate45");
  assert.equal(hoverCrashResult({dice: 5, speed: 40}).kind, "majorFishtail");
  assert.equal(hoverCrashResult({dice: 7, speed: 40}).kind, "rotate90");
  assert.equal(hoverCrashResult({dice: 10, speed: 40}).kind, "spinout");
  assert.equal(hoverCrashResult({dice: 12, speed: 50}).kind, "plenumBlowoutRoll"); // 12 + 1 = 13
  assert.equal(hoverCrashResult({dice: 12, speed: 40, difficulty: 6}).kind, "plenumBlowoutVault"); // 12 + 0 + 3 = 15
});

test("armor, turrets, arcs, heights, skills, target sizes, tires and record-locks integrate hovercraft", () => {
  assert.deepEqual([...bodyFacings("hoverStandard")], [...BASE_FACINGS]);
  assert.deepEqual([...bodyFacings("hoverSmallCargo")], [...LONG_FACINGS]);
  assert.deepEqual([...bodyFacings("hoverCargo")], [...LONG_FACINGS]);
  assert.equal(purchaseMounts("hoverCargo").includes("leftBack"), true);
  assert.equal(placeLabel("leftBack", "hoverCargo"), "back left");
  assert.equal(placeLabel("left", "hoverStandard"), "left");

  assert.equal(turretCapacity("hoverOneMan"), 0);
  assert.equal(turretCapacity("hoverSmall"), 1);
  assert.equal(turretCapacity("hoverStandard"), 2);
  assert.equal(turretCapacity("hoverLarge"), 3);
  assert.equal(turretCapacity("hoverCargo"), 4);
  assert.equal(bodyPlatformCapacity("hoverOneMan"), 1);
  assert.equal(bodyPlatformCapacity("hoverStandard"), 2);
  assert.equal(bodyPlatformCapacity("hoverCargo"), 3);
  assert.equal(turretFace("hoverCargo", "turretBack"), "topBack");
  assert.equal(vehiclePurchaseMounts("hoverCargo").includes("turretBack"), true);

  // Turret rear arc blocked with 3 or 4 thrust fans, open with 2 thrust fans; oversized 2-turret combines higherTurret and fan blocks.
  assert.equal(turretBlockedEnd([], {body: "hoverStandard", thrustFans: 3}, "turret"), "rear");
  assert.equal(turretBlockedEnd([], {body: "hoverCargo", thrustFans: 4}, "turretBack"), "rear");
  assert.equal(turretBlockedEnd([], {body: "hoverStandard", thrustFans: 2}, "turret"), "");
  assert.match(turretBlockedMessage({body: "hoverStandard", thrustFans: 3}), /three or four thrust fans/i);
  const frontTurret = {system: {kind: "turret", mount: "turret", location: "equipment"}};
  const backTurret = {system: {kind: "turret", mount: "turretBack", location: "equipment"}};
  assert.equal(turretBlockedEnd([frontTurret, backTurret], {body: "hoverCargo", thrustFans: 2, higherTurret: "turret"}, "turretBack"), "front");
  assert.match(turretBlockedMessage({body: "hoverCargo", thrustFans: 2}), /hovercraft's higher turret/i);
  const bothBlocked = turretBlockedEnd([frontTurret, backTurret], {body: "hoverCargo", thrustFans: 3, higherTurret: "turret"}, "turretBack");
  assert.deepEqual([...bothBlocked], ["front", "rear"]);
  assert.equal(turretBlockedEnd([frontTurret, backTurret], {body: "hoverCargo", thrustFans: 3, higherTurret: "turretBack"}, "turret"), "rear");
  assert.equal(vehicleArc({x: 0, y: 0, rotation: 0}, {x: 0, y: -5}, "turretBack", "hoverCargo", {blockedEnd: bothBlocked}), false);
  assert.equal(vehicleArc({x: 0, y: 0, rotation: 0}, {x: 0, y: 5}, "turretBack", "hoverCargo", {blockedEnd: bothBlocked}), false);
  assert.equal(vehicleArc({x: 0, y: 0, rotation: 0}, {x: 5, y: 0}, "turretBack", "hoverCargo", {blockedEnd: bothBlocked}), true);
  assert.match(turretBlockedMessage({body: "hoverCargo", thrustFans: 3}), /rear arc.*higher turret/i);

  assert.equal(vehicleFamily("hoverStandard"), "hovercraft");
  assert.deepEqual(counterSize("hoverStandard"), {width: 0.5, height: 1});
  assert.deepEqual(counterSize("hoverSmallCargo"), {width: 0.75, height: 1.5});
  assert.deepEqual(counterSize("hoverCargo"), {width: 1, height: 2});
  assert.deepEqual(wheelPositions({body: "hoverStandard"}, 0), []);
  assert.deepEqual(tireCondition([], {family: "hovercraft"}), {penalty: 0, bare: [], lostWheels: [], stripped: false, immobilized: false});

  // Vehicle heights match p. 71 car/van/bus equivalences.
  assert.equal(bodyHasHeight("hoverCargo"), true);
  assert.equal(bodyHeightFeet("hoverOneMan"), 3.75);
  assert.equal(bodyHeightFeet("hoverStandard"), 5.625);
  assert.equal(bodyHeightFeet("hoverLarge"), 7.5);
  assert.equal(bodyHeightFeet("hoverCargo"), 11.25);

  // Target sizes work even while gated.
  assert.equal(targetSizeModifier({body: "hoverOneMan", firerArc: "front", side: "front"}), -2);
  assert.equal(targetSizeModifier({body: "hoverCargo", firerArc: "rightBack", side: "rightBack"}), 3);

  // Skills: hoverPilot p. 41, untrained -2.
  assert.equal(SKILLS.hoverPilot, "Hover pilot");
  assert.deepEqual(skillSource("hoverPilot"), {publication: "compendium-2e-1990", page: 41});
  assert.equal(VEHICLE_SKILLS.includes("hoverPilot"), true);
  assert.equal(vehicleSkill({body: "hoverStandard"}), "hoverPilot");
  const untrained = {health: {value: 3}, campaign: {skills: []}};
  assert.equal(characterSkill(untrained, "hoverPilot"), -1);
  assert.equal(drivingAbility({body: "hoverStandard"}, untrained).penalty, 2);

  // Arcs: oversized hovercraft splits side arcs.
  assert.deepEqual(salvoArcs("turret", "hoverSmallCargo"), ["front", "rear", "left", "leftBack", "right", "rightBack"]);
  assert.equal(vehicleArc({x: 0, y: 0, rotation: 0}, {x: 2, y: 0.8}, "rightBack", "hoverCargo"), true);

  // Record locks: hovercraft allows wheels: 0 while land vehicles still refuse wheels < 2.
  assert.equal(vehicleUpdateRefusal({type: "vehicle", system: {design: {body: "hoverStandard", wheels: 0}}}, {"system.design.wheels": 0}, {isGM: false}), null);
  assert.equal(vehicleUpdateRefusal({type: "vehicle", system: {design: {body: "midsize", wheels: 4}}}, {"system.design.wheels": 0}, {isGM: false}), LAND_WHEELS_MIN);
});

test("construction() handles all 6 hovercraft bodies, turrets, stabilizer, locks and VehicleData round-trip", async () => {
  // Every hovercraft body builds cleanly with its default plant.
  for (const body of Object.keys(HOVER_BODIES)) {
    const res = construction({body});
    assert.equal(res.valid, true, `${body}: ${res.errors.join("; ")}`);
    assert.equal(res.wheels, 0);
    assert(res.acceleration > 0 && res.topSpeed > 0, body);
  }

  // Non-oversized hovercraft with vertical stabilizer cannot mount a turret.
  const t1 = {type: "component", system: {kind: "turret", mount: "turret", capacity: 2, spaces: 2, weight: 100, cost: 500}};
  const t2 = {type: "component", system: {kind: "turret", mount: "turretBack", capacity: 2, spaces: 2, weight: 100, cost: 500}};
  const badSmallStab = construction({body: "hoverStandard", items: [t1, HOVER_PRESETS.verticalStabilizer]});
  assert.equal(badSmallStab.valid, false);
  assert(badSmallStab.errors.some(e => /vertical stabilizer cannot mount a turret/i.test(e)));

  // Oversized hovercraft with vertical stabilizer allows front turret, refuses back turret.
  const okOversizedStab = construction({body: "hoverCargo", verticalStabilizer: true, items: [t1]});
  assert.equal(okOversizedStab.valid, true, okOversizedStab.errors.join("; "));
  const badOversizedBack = construction({body: "hoverCargo", verticalStabilizer: true, items: [t2]});
  assert.equal(badOversizedBack.valid, false);
  assert(badOversizedBack.errors.some(e => /occupies the top back/i.test(e)));
  const twoTurrets = construction({body: "hoverCargo", items: [t1, t2]});
  assert.equal(twoTurrets.valid, true, twoTurrets.errors.join("; "));
  const dupTurrets = construction({body: "hoverCargo", items: [t1, {...t1}]});
  assert.equal(dupTurrets.valid, false);
  assert(dupTurrets.errors.some(e => /one at the front top and one at the back top/i.test(e)));
  const stackedQtyTurret = construction({body: "hoverStandard", items: [{...t1, system: {...t1.system, quantity: 2}}]});
  assert.equal(stackedQtyTurret.valid, false);
  assert(stackedQtyTurret.errors.some(e => /at most 1 top mount/i.test(e)));

  // Valid gas hovercraft with installed fuel tank reports mpg and tankGallons.
  const tank = {type: "component", system: {kind: "fuelTank", gas: {tank: "baffled", gallons: 15}, location: "equipment"}};
  const gasOk = construction({body: "hoverStandard", plant: "gas300", items: [tank]});
  assert.equal(gasOk.valid, true, gasOk.errors.join("; "));
  assert.equal(gasOk.engine.tankGallons, 15);
  assert(gasOk.engine.mpg > 0);

  // Turbofan + supercharger and refused accessories rejected through construction().
  const badMods = construction({
    body: "hoverStandard",
    plant: "gas300",
    engineMods: ["supercharger"],
    turbofans: true,
    items: [tank, {type: "component", system: {kind: "spoiler", cost: 0, weight: 0, spaces: 0}}]
  });
  assert.equal(badMods.valid, false);
  assert(badMods.errors.some(e => /Turbofans cannot be combined/i.test(e)));
  assert(badMods.errors.some(e => /Spoilers cannot be fitted/i.test(e)));

  // One-seat hovercraft cannot fit a turret (cap 0) but can fit a 1-space rocket platform (p. 71) with single-shot rockets only.
  const rp = {type: "component", system: {kind: "turret", mount: "turret", rocketPlatform: true, capacity: 1, spaces: 0, weight: 50, cost: 500}};
  const singleRocket = {type: "weapon", system: {kind: "rocket", repairClass: "rocket", disposable: true, mount: "turret", spaces: 1, weight: 50, cost: 200, ammunition: {max: 1}, ammoCost: 0, ammoWeight: 0, quantity: 1}};
  const turretGun = {type: "weapon", system: {kind: "mg", repairClass: "gun", mount: "turret", spaces: 1, weight: 150, cost: 1000, ammunition: {max: 20}, ammoCost: 25, ammoWeight: 2.5, quantity: 1}};
  assert.equal(construction({body: "hoverOneMan", items: [rp, singleRocket]}).valid, true);
  const badPlatformGun = construction({body: "hoverOneMan", items: [rp, turretGun]});
  assert.equal(badPlatformGun.valid, false);
  assert(badPlatformGun.errors.some(e => /only rockets that are fired once/i.test(e)));
  const badPopupPlatform = construction({body: "hoverOneMan", items: [{...rp, system: {...rp.system, popUp: true}}]});
  assert.equal(badPopupPlatform.valid, false);
  assert(badPopupPlatform.errors.some(e => /cannot be a pop-up turret/i.test(e)));

  // Turret-mounted weapon without an installed turret is refused.
  const orphanTurretGun = construction({body: "hoverStandard", items: [turretGun]});
  assert.equal(orphanTurretGun.valid, false);
  assert(orphanTurretGun.errors.some(e => /no suitable turret is installed/i.test(e)));

  // Stacked fuel tank (quantity > 1) and armored wheel hub (wheelHub) are refused.
  const stackedTank = {type: "component", system: {kind: "fuelTank", quantity: 2, gas: {tank: "baffled", gallons: 15}, location: "equipment"}};
  const badStackedTank = construction({body: "hoverStandard", plant: "gas300", items: [stackedTank]});
  assert.equal(badStackedTank.valid, false);
  assert(badStackedTank.errors.some(e => /Record each fuel tank as a separate item/i.test(e)));
  const badHub = construction({body: "hoverStandard", items: [{type: "component", system: {kind: "wheelHub", cost: 0, weight: 0, spaces: 0}}]});
  assert.equal(badHub.valid, false);
  assert(badHub.errors.some(e => /Armored wheel hubs cannot be fitted/i.test(e)));

  // Uninstalled podSide weapon is refused by podErrors.
  const orphanPodGun = construction({body: "hoverStandard", items: [{type: "weapon", system: {kind: "mg", mount: "front", podSide: "left", spaces: 10, weight: 100, cost: 500, ammunition: {max: 0}, ammoCost: 0, ammoWeight: 0}}]});
  assert.equal(orphanPodGun.valid, false);
  assert(orphanPodGun.errors.some(e => /pod the vehicle does not have/i.test(e)));

  // Manned turret gunner rides inside the turret and is not charged interior hull space twice.
  const mannedTurret = {type: "component", system: {kind: "turret", mount: "turret", manned: true, capacity: 3, spaces: 2, weight: 200, cost: 2000}};
  const mannedBuild = construction({body: "hoverLarge", plant: "boatLarge", crew: 2, gunners: 1, items: [mannedTurret]});
  assert.equal(mannedBuild.valid, true, mannedBuild.errors.join("; "));
  assert.equal(mannedBuild.usedSpaces, 12); // 8 plant + 2 pilot (gunner in turret) + 2 turret

  // Component armor is priced, weighed, spaced and validated on hovercraft.
  const bareGun = {id: "g1", type: "weapon", system: {kind: "mg", mount: "front", spaces: 1, weight: 150, cost: 1000, ammunition: {max: 0}, ammoCost: 0, ammoWeight: 0}};
  const armoredGun = {id: "g1", type: "weapon", system: {kind: "mg", mount: "front", spaces: 1, weight: 150, cost: 1000, ammunition: {max: 0}, ammoCost: 0, ammoWeight: 0, componentArmor: {value: 5, max: 5}}};
  const bareHover = construction({body: "hoverStandard", items: [bareGun]});
  const armoredHover = construction({body: "hoverStandard", items: [armoredGun]});
  assert.equal(armoredHover.valid, true, armoredHover.errors.join("; "));
  assert.equal(armoredHover.cost - bareHover.cost, 25);
  assert.equal(armoredHover.weight - bareHover.weight, 10);
  assert.equal(armoredHover.usedSpaces - bareHover.usedSpaces, 1);
  const overArmored = construction({body: "hoverStandard", items: [{...armoredGun, system: {...armoredGun.system, componentArmor: {value: 100, max: 100}}}]});
  assert.equal(overArmored.valid, false);
  assert(overArmored.errors.some(e => /component armor/i.test(e)));

  // Gas engine needs a fuel tank, and 1/3 facing space limit applies.
  const bigGun = {type: "weapon", system: {kind: "cannon", mount: "front", spaces: 4, weight: 200, cost: 1000, ammunition: {max: 0}, ammoCost: 0, ammoWeight: 0, quantity: 1}};
  const gasNoTank = construction({body: "hoverOneMan", plant: "gas150", items: [bigGun], budget: 1000});
  assert.equal(gasNoTank.valid, false);
  assert(gasNoTank.errors.some(e => /needs an installed fuel tank/i.test(e)));
  assert(gasNoTank.errors.some(e => /exceeds one third/i.test(e)));
  assert(gasNoTank.errors.some(e => /Budget exceeded/i.test(e)));

  // Build locks: originalConstruction locks hovercraft design choices including mixed skirts.
  const design = {body: "hoverStandard", chassis: "standard", suspension: "heavy", thrustFans: 4, turbofans: true, skirtType: "heavy", skirts: {front: "extraHeavy"}, skirtFireproof: true, verticalStabilizer: true};
  assert.equal(builtBody(design).wheels, 0);
  const locked = originalConstruction(design);
  assert.equal(locked.hoverRecorded, true);
  assert.equal(locked.thrustFans, 4);
  assert.equal(locked.turbofans, true);
  assert.deepEqual(locked.skirts, {front: "extraHeavy"});
  assert.throws(() => originalConstruction({...design, thrustFans: 2}, locked), new RegExp(HOVER_LOCKED.slice(0, 30)));
  assert.throws(() => originalConstruction({...design, skirts: {front: "standard"}}, locked), new RegExp(HOVER_LOCKED.slice(0, 30)));

  // Designer choices helper.
  const choices = hoverDesignerChoices({body: "hoverStandard", plant: "boatLarge"});
  assert.deepEqual(choices.thrustFans, [2, 3, 4]);
  assert.equal(choices.wheels, 0);

  // VehicleData schema round-trip.
  const saved = await reopened("vehicle", {
    design: {
      body: "hoverCargo",
      plant: "boatHeavyDuty",
      wheels: 0,
      thrustFans: 4,
      turbofans: true,
      skirtType: "extraHeavy",
      skirts: {front: "extraHeavy", rear: "heavy"},
      skirtFireproof: true,
      skirtGuards: [{plastic: 6}],
      fanArmor: [5, 5],
      fanArmorType: "fireproof",
      verticalStabilizer: true
    },
    originalConstruction: {
      chassis: "standard",
      suspension: "heavy",
      hoverRecorded: true,
      thrustFans: 4,
      turbofans: true,
      skirtType: "extraHeavy",
      skirts: {front: "extraHeavy", rear: "heavy"},
      skirtFireproof: true,
      verticalStabilizer: true
    }
  });
  assert.equal(saved.design.wheels, 0);
  assert.equal(saved.design.thrustFans, 4);
  assert.equal(saved.design.turbofans, true);
  assert.equal(saved.design.skirtType, "extraHeavy");
  assert.deepEqual(saved.design.skirts, {front: "extraHeavy", rear: "heavy"});
  assert.equal(saved.design.skirtFireproof, true);
  assert.deepEqual(saved.design.skirtGuards, [{plastic: 6}]);
  assert.deepEqual(saved.design.fanArmor, [5, 5]);
  assert.equal(saved.design.fanArmorType, "fireproof");
  assert.equal(saved.design.verticalStabilizer, true);
  assert.equal(saved.originalConstruction.hoverRecorded, true);
});
