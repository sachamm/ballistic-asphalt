// SPDX-License-Identifier: GPL-3.0-only
// Behavioral tests for Wave 2A-3 Original (Deluxe 1985) combat, fire, targeting,
// weapons, and campaign dispatchers, plus preserved Classic (2014) defaults.
import test from "node:test";
import assert from "node:assert/strict";
import { DELUXE_RULESET, CLASSIC_RULESET } from "../module/rules/ruleset.mjs";
import {
  attackModifiers,
  counterTargetSpeed,
  effectiveTargetSpeed,
  fireEndTurn,
  fireTakes,
  isExplosiveWeapon,
  penetrateArmor
} from "../module/rules/combat.mjs";
import { cloudLineCount, cloudLinePenalty, cloudVolumes } from "../module/rules/cloud-lines.mjs";
import { firingSurfaceModifier, firingWeather, sightInWeather } from "../module/rules/shot-conditions.mjs";
import { targetSizeModifier } from "../module/rules/target-size.mjs";
import {
  bombEffects,
  bombGroundModifier,
  bombImpact,
  bombScatter,
  bombScatterBand
} from "../module/rules/aerial-ordnance.mjs";
import { armorStruck, criticalEffect, structuralCriticalDamage } from "../module/rules/critical-hits.mjs";
import { componentFireChance, componentFireMark, turnFireChance } from "../module/rules/component-fire.mjs";
import { concussionExposure, concussionOutcome } from "../module/rules/concussion-grenade.mjs";
import { grenadeRoundFlight } from "../module/rules/grenade-launcher.mjs";
import {
  activeTripodShield,
  eligibleTripodPresets,
  tripodCarryBulk,
  tripodCoverDP,
  tripodMagazine,
  tripodMountSpec,
  tripodReloadPhases,
  tripodShieldInterception,
  tripodWeapon
} from "../module/rules/personal-tripods.mjs";
import { personalDamage, personalGunnery } from "../module/rules/personal-equipment.mjs";
import {
  pftMaxSquaresPerTurn,
  pftMovementSpeed,
  pftRules,
  pftVehicleEffect
} from "../module/rules/anti-aircraft-pft.mjs";
import {
  advancementPlan,
  characterSkill,
  offeredSkills,
  requireUsableSkill,
  skillSource,
  startingSkills
} from "../module/rules/characters.mjs";
import { fightAwards } from "../module/rules/fight-awards.mjs";
import { firstAid, firstAidEligibility, recovery } from "../module/rules/medical.mjs";
import { armorRepairMultiplier, repairPartsCost } from "../module/rules/maintenance.mjs";
import { CLONE_DELUXE_SOURCE, CLONE_SOURCES, cloneAllowed } from "../module/rules/clones.mjs";
import {
  SUNDAY_DRIVERS_DELUXE_SOURCE,
  SUNDAY_DRIVERS_SOURCES,
  sundayDriversAllowed
} from "../module/rules/sunday-drivers.mjs";
import { drivingAbility } from "../module/rules/vehicles.mjs";

const D = { ruleset: DELUXE_RULESET };
const C = { ruleset: CLASSIC_RULESET };

test("combat.mjs: full target speed, zero firer maneuver/hazard, no ground +4, missile/hitch targets", () => {
  // Classic halves/subtracts relative speed; Deluxe always uses full target speed.
  assert.equal(effectiveTargetSpeed({ firerSpeed: 40, targetSpeed: 60, firerInTargetArc: "front", targetInFirerArc: "rear" }), 10);
  assert.equal(effectiveTargetSpeed({ firerSpeed: 40, targetSpeed: 60, firerInTargetArc: "front", targetInFirerArc: "rear", ...D }), 60);

  const firer = { pose: { x: 0, y: 0, rotation: 0 }, length: 1, width: 0.5 };
  const target = { pose: { x: 0, y: -4, rotation: 0 }, length: 1, width: 0.5 };
  assert.equal(counterTargetSpeed(firer, target, 40, 60), 10);
  assert.equal(counterTargetSpeed(firer, target, 40, 60, D), 60);

  // Classic applies maneuver/hazard penalties and +4 ground; Deluxe sets maneuver/hazard to 0 and ground to 0.
  const classicGround = attackModifiers({ range: 4, firerSpeed: 30, targetSpeed: 60, effectiveSpeed: 20, maneuver: 3, hazard: 2, target: "ground" });
  assert.equal(classicGround.speed, 0);
  assert.equal(classicGround.maneuver, -3);
  assert.equal(classicGround.hazard, -2);
  assert.equal(classicGround.location, 4);

  const deluxeGround = attackModifiers({ range: 4, firerSpeed: 30, targetSpeed: 60, effectiveSpeed: 20, maneuver: 3, hazard: 2, target: "ground", ...D });
  assert.equal(deluxeGround.speed, -4);
  assert.equal(deluxeGround.maneuver, 0);
  assert.equal(deluxeGround.hazard, 0);
  assert.equal(deluxeGround.location, 0);

  // Missile-in-flight (-6/-10) and trailer hitch (-5/-7) targets in Deluxe.
  assert.equal(attackModifiers({ range: 4, target: "missileTarget", ...D }).location, -6);
  assert.equal(attackModifiers({ range: 4, target: "missileOther", ...D }).location, -10);
  assert.equal(attackModifiers({ range: 4, target: "hitchUnattached", ...D }).location, -5);
  assert.equal(attackModifiers({ range: 4, target: "hitchAttached", ...D }).location, -7);
});

test("combat.mjs: reflective armor floor halving, fireTakes, Deluxe flat/cumulative fire, and Tank Gun explosive", () => {
  // Reflective armor halves laser damage rounding down (5 -> 2), including empty armorType with reflective: true.
  const hit = penetrateArmor({ amount: 5, plastic: 4, laser: true, armorType: "reflective", ...D });
  assert.equal(hit.plasticLoss, 2);
  assert.equal(hit.plastic, 2);
  assert.equal(hit.remaining, 0);
  assert.equal(hit.absorbedByReflective, true);
  const emptyTypeHit = penetrateArmor({ amount: 5, plastic: 4, laser: true, reflective: true, armorType: "", ...D });
  assert.equal(emptyTypeHit.plasticLoss, 2);
  assert.equal(emptyTypeHit.absorbedByReflective, true);
  // Non-canonical case armorType normalizes consistently with fireTakes; reflective: true is never discarded on plastic/fireproof.
  const upperTypeHit = penetrateArmor({ amount: 5, plastic: 4, laser: true, armorType: "REFLECTIVE", ...D });
  assert.equal(upperTypeHit.plasticLoss, 2);
  assert.equal(upperTypeHit.absorbedByReflective, true);
  const plasticReflectiveHit = penetrateArmor({ amount: 5, plastic: 4, laser: true, reflective: true, armorType: "plastic", ...D });
  assert.equal(plasticReflectiveHit.plasticLoss, 2);
  assert.equal(plasticReflectiveHit.absorbedByReflective, true);
  const fireproofReflectiveHit = penetrateArmor({ amount: 5, plastic: 4, laser: true, reflective: true, armorType: "fireproof", ...D });
  assert.equal(fireproofReflectiveHit.plasticLoss, 2);
  assert.equal(fireproofReflectiveHit.absorbedByReflective, true);
  assert.equal(fireproofReflectiveHit.absorbedByFireproof, true);

  // fireTakes returns false for laser hits absorbed by intact reflective armor in Deluxe.
  assert.equal(fireTakes({ laser: true, fireModifier: 1 }, { armorType: "reflective", breached: false, plasticBefore: 4, ...D }), false);
  assert.equal(fireTakes({ laser: true, fireModifier: 1 }, { armorType: "reflective", breached: true, plasticBefore: 1, ...D }), true);
  assert.equal(fireTakes({ laser: true, fireModifier: 1 }, { armorType: "reflective", breached: false }), true);

  // Deluxe default flat 1d6 fire check vs optional deluxeFireTable 2d6 check.
  const flatNo = fireEndTurn({ burning: false, thermalDamage: 12, flatFireRoll: 3, ...D });
  assert.equal(flatNo.fireChance, 2);
  assert.equal(flatNo.burning, false);

  const flatYes = fireEndTurn({ burning: false, thermalDamage: 25, flatFireRoll: 3, ...D });
  assert.equal(flatYes.fireChance, 3);
  assert.equal(flatYes.burning, true);
  // Omitted/null ignitionRoll defaults safely, explicit 12 is rejected when a 1d6 check is active,
  // and unused 2d6 ignitionRoll is accepted when no thermal/component fire check is active.
  assert.equal(fireEndTurn({ burning: false, thermalDamage: 12, ...D }).burning, false);
  assert.equal(fireEndTurn({ burning: false, thermalDamage: 12, ignitionRoll: null, ...D }).burning, false);
  assert.throws(() => fireEndTurn({ burning: false, thermalDamage: 12, ignitionRoll: 12, ...D }));
  assert.equal(fireEndTurn({ burning: false, thermalDamage: 0, ignitionRoll: 9, ...D }).burning, false);

  const tableYes = fireEndTurn({
    burning: false,
    deluxeFireTable: true,
    deluxeHits: [{ code: "FT", armorType: "plastic", breached: false, plasticBefore: 5 }],
    ignitionRoll: 4,
    ...D
  });
  assert.equal(tableYes.totalModifier, 4);
  assert.equal(tableYes.burning, true);

  // Breached fireproof armor in deluxeHits still ignites when fireproof: true; unbreached does not.
  const breachedFireproof = fireEndTurn({
    burning: false,
    fireproof: true,
    deluxeFireTable: true,
    deluxeHits: [{ code: "FT", armorType: "fireproof", breached: true, plasticBefore: 2 }],
    ignitionRoll: 4,
    ...D
  });
  assert.equal(breachedFireproof.totalModifier, 4);
  assert.equal(breachedFireproof.burning, true);

  const intactFireproof = fireEndTurn({
    burning: false,
    fireproof: true,
    deluxeFireTable: true,
    deluxeHits: [{ code: "FT", armorType: "fireproof", breached: false, plasticBefore: 5 }],
    ignitionRoll: 2,
    ...D
  });
  assert.equal(intactFireproof.totalModifier, 0);
  assert.equal(intactFireproof.burning, false);

  // Classic fireEndTurn default preserved.
  const classicFire = fireEndTurn({ burning: false, ignition: 4, ignitionRoll: 4 });
  assert.equal(classicFire.burning, true);

  // Explosive weapon list adds Tank Gun ("TG") in Deluxe only.
  assert.equal(isExplosiveWeapon("TG"), false);
  assert.equal(isExplosiveWeapon("TG", C), false);
  assert.equal(isExplosiveWeapon("TG", D), true);
  assert.equal(isExplosiveWeapon("FT", D), true);
});

test("cloud-lines.mjs: cloudLineCount and Deluxe -2 per counter vs Classic half-inch steps", () => {
  const square = (x0, x1) => [
    { x: x0, y: -1 },
    { x: x1, y: -1 },
    { x: x1, y: 1 },
    { x: x0, y: 1 }
  ];
  const volumes = cloudVolumes([
    { id: "c1", polygon: square(1, 3), levels: [] },
    { id: "c2", polygon: square(4, 6), levels: [] }
  ]);
  const start = { x: 0, y: 0, z: 5 };
  const end = { x: 7, y: 0, z: 5 };

  assert.equal(cloudLineCount(start, end, volumes), 2);
  assert.equal(cloudLinePenalty(start, end, volumes, D), -4);
  // Classic: 4 inches inside clouds => 8 half-inch steps => -8; no cloud => +0 (not -0).
  assert.equal(cloudLinePenalty(start, end, volumes), -8);
  assert.ok(Object.is(cloudLinePenalty(start, end, []), 0));

  // Multi-floor zone without explicit id is counted once, not twice; multiple id: null zones stay distinct.
  const floors = new Map([["L1", 0], ["L2", 10]]);
  const multiFloor = cloudVolumes([{ polygon: square(1, 5), levels: ["L1", "L2"] }], floors);
  assert.equal(cloudLineCount({ x: 0, y: 0, z: 2 }, { x: 6, y: 0, z: 15 }, multiFloor), 1);
  const nullIds = cloudVolumes([
    { id: null, polygon: square(1, 2), levels: [] },
    { id: null, polygon: square(3, 4), levels: [] }
  ]);
  assert.equal(cloudLineCount(start, end, nullIds), 2);

  // Purely vertical 3D shots count clouds they pass through; outside, tangent, or zero-length return 0.
  const centered = cloudVolumes([{ id: "v1", polygon: square(-1, 1), levels: [] }]);
  assert.equal(cloudLineCount({ x: 0, y: 0, z: 5 }, { x: 0, y: 0, z: 20 }, centered), 1);
  assert.equal(cloudLinePenalty({ x: 0, y: 0, z: 5 }, { x: 0, y: 0, z: 20 }, centered, D), -2);
  assert.equal(cloudLineCount({ x: 5, y: 0, z: 5 }, { x: 5, y: 0, z: 20 }, centered), 0);
  assert.equal(cloudLineCount({ x: 0, y: 0, z: 10 }, { x: 0, y: 0, z: 20 }, centered), 0);
  assert.equal(cloudLineCount({ x: 0, y: 0, z: 5 }, { x: 0, y: 0, z: 5 }, centered), 0);
});

test("shot-conditions.mjs: badRoad/offRoad -1 and Night + Weather stacking in Deluxe", () => {
  // Classic: worse of night and weather; badRoad/offRoad ignored.
  assert.equal(sightInWeather(-3, "rain"), -3);
  assert.equal(firingSurfaceModifier({ badRoad: true }), 0);
  assert.equal(firingSurfaceModifier({ offRoad: true }), 0);

  // Deluxe: night + weather stack; badRoad and offRoad give -1 when grounded.
  assert.equal(sightInWeather(-3, "rain", D), -5);
  assert.equal(sightInWeather(-3, "fog", D), -6);
  assert.equal(sightInWeather(-3, undefined, D), -3);
  assert.equal(firingWeather("fog", D), "fog");
  assert.equal(firingSurfaceModifier({ badRoad: true, ...D }), -1);
  assert.equal(firingSurfaceModifier({ offRoad: true, ...D }), -1);
  assert.equal(firingSurfaceModifier({ badRoad: true, airborne: true, ...D }), 0);
});

test("target-size.mjs: flat -2 for sidecar in Deluxe vs cycle-row Classic", () => {
  assert.equal(targetSizeModifier({ targetType: "sidecar", side: "front" }), -3);
  assert.equal(targetSizeModifier({ targetType: "sidecar", side: "rear" }), -3);
  assert.equal(targetSizeModifier({ targetType: "sidecar", side: "left" }), -2);

  assert.equal(targetSizeModifier({ targetType: "sidecar", side: "front", ...D }), -2);
  assert.equal(targetSizeModifier({ targetType: "sidecar", side: "rear", ...D }), -2);
  assert.equal(targetSizeModifier({ targetType: "sidecar", side: "left", ...D }), -2);
});

test("aerial-ordnance.mjs: Deluxe altitude scatter, 2d6 2-inch bomb burst, and no ground +4", () => {
  assert.equal(bombGroundModifier(), 4);
  assert.equal(bombGroundModifier(D), 0);

  assert.equal(bombScatterBand(10, D).formula, "1d6");
  assert.equal(bombScatterBand(15, D).formula, "1d6+3");
  assert.equal(bombScatterBand(20, D).formula, "2d6+3");
  assert.equal(bombScatterBand(25, D).formula, "4d6");
  assert.equal(bombScatterBand(10), null);

  // Scatter distance capped at altitude; direction 2 = R (+across).
  const scatter = bombScatter({ altitude: 5, diceRoll: 6, directionDie: 2, ...D });
  assert.equal(scatter.distance, 5);
  assert.equal(scatter.capped, true);
  assert.deepEqual(scatter.offset, { across: 5, along: 0 });

  const impact = bombImpact({ x: 10, y: 10, rotation: 0 }, 5, scatter, D);
  assert.equal(Math.round(impact.x * 1e6) / 1e6, 15);
  assert.equal(Math.round(impact.y * 1e6) / 1e6, 10);

  // Deluxe bomb hits targets within 2" burst with 2d6; Classic bomb only hits direct.
  const targets = [
    { id: "t1", actor: "a1", body: "midsize", pose: { x: 0, y: 0, rotation: 0 }, width: 0.5, length: 1 },
    { id: "t2", actor: "a2", body: "midsize", pose: { x: 1.5, y: 0, rotation: 0 }, width: 0.5, length: 1 },
    { id: "t3", actor: "a3", body: "midsize", pose: { x: 4, y: 0, rotation: 0 }, width: 0.5, length: 1 }
  ];
  const classicHits = bombEffects("bomb", { x: 0, y: 0 }, targets, "t1");
  assert.equal(classicHits.length, 1);

  const deluxeHits = bombEffects("bomb", { x: 0, y: 0 }, targets, "t1", D);
  assert.equal(deluxeHits.length, 2);
  assert.equal(deluxeHits[0].formula, "2d6");
  assert.equal(deluxeHits[0].direct, true);
  assert.equal(deluxeHits[1].id, "t2");
  assert.equal(deluxeHits[1].formula, "2d6");
});

test("critical-hits.mjs: double structural damage on buildings and lampposts in Deluxe", () => {
  assert.equal(criticalEffect(10, { kind: "building", ...D }), "double");
  assert.equal(criticalEffect(10, { kind: "lamppost", ...D }), "double");
  assert.equal(criticalEffect(10), "ignore");
  assert.equal(structuralCriticalDamage(7, { kind: "building", critical: true, ...D }), 14);
  assert.equal(structuralCriticalDamage(5, { kind: "lamppost", critical: true, ...D }), 10);
  assert.equal(structuralCriticalDamage(7, { kind: "building", critical: true }), 7);
  assert.equal(armorStruck({ design: { body: "midsize" } }, [], { kind: "building" }, () => false, D), 0);
});

test("component-fire.mjs: Deluxe component and thermal fire chance combination", () => {
  const damaged = [{ type: "component", system: { kind: "plant", location: "body" } }];
  assert.equal(componentFireChance({ weapon: true, laser: true }, damaged, D), 4);
  assert.equal(componentFireChance({ weapon: true }, damaged, D), 2);
  const mark = componentFireMark({ weapon: true }, damaged, { turn: 2, ...D });
  // Thermal 25+ gives 3/6, which exceeds ordinary plant hit 2/6 -> max is 3.
  assert.equal(turnFireChance({ thermalDamage: 25, mark, turn: 2, ...D }), 3);
  // Classic ignores thermalDamage and returns the component mark (2).
  assert.equal(turnFireChance({ thermalDamage: 25, mark, turn: 2 }), 2);
});

test("concussion-grenade.mjs: +3 intact armor protection in Deluxe vs immunity in Classic", () => {
  assert.deepEqual(concussionExposure({ kind: "occupant", distance: 1, armor: "intact" }), { status: "clear", reason: "intact armor" });
  const deluxeExp = concussionExposure({ kind: "occupant", distance: 1, armor: "intact", ...D });
  assert.deepEqual(deluxeExp, { status: "exposed", injury: 0, bonus: 3 });

  // Roll 1 + 3 = 4 -> 10s unconscious (100 ph), 130s stunned (1300 ph) in 10-phase Deluxe.
  const outcome = concussionOutcome(deluxeExp, 1, D);
  assert.equal(outcome.unconscious, 100);
  assert.equal(outcome.stunned, 1300);

  // Classic 5-phase timing preserved.
  const classicExp = concussionExposure({ kind: "occupant", distance: 1, armor: "breached" });
  const classicOut = concussionOutcome(classicExp, 1);
  assert.equal(classicOut.unconscious, 50);
  assert.equal(classicOut.stunned, 650);
});

test("grenade-launcher.mjs: 10-phase flight in Deluxe vs 5-phase in Classic", () => {
  assert.equal(grenadeRoundFlight("gl", 10).flightPhases, 5);
  assert.equal(grenadeRoundFlight("gl", 10, D).flightPhases, 10);
});

test("personal-tripods.mjs: TRR/TMG only, 2 DP, 50% cover, 20-ph reload, $155/$550 clips", () => {
  assert.deepEqual(eligibleTripodPresets(D), ["recoilless", "gun"]);
  assert.ok(eligibleTripodPresets().includes("laser"));

  assert.equal(tripodReloadPhases(D), 20);
  assert.equal(tripodReloadPhases(), 10);

  const trrSpec = tripodMountSpec("recoilless", D);
  assert.equal(trrSpec.deluxeCode, "TRR");
  assert.equal(trrSpec.dp, 2);
  assert.equal(trrSpec.coverChance, 3);
  assert.equal(trrSpec.reloadPhases, 20);
  assert.equal(trrSpec.clipCost, 155);

  const trr = tripodWeapon("recoilless", D);
  assert.equal(trr.system.durability.max, 2);
  assert.equal(trr.system.reloadPhases, 20);

  assert.equal(tripodMagazine("recoilless", D).system.cost, 155);
  assert.equal(tripodMagazine("gun", D).system.cost, 550);
  assert.throws(() => tripodMountSpec("laser", D));
  assert.throws(() => tripodMountSpec(["gun", "gun"], D));

  // Built-in 50% cover (1..3) in Deluxe vs 1..4 in Classic.
  assert.equal(tripodShieldInterception({ amount: 3, shieldDP: 2, die: 3, ...D }).intercepted, true);
  assert.equal(tripodShieldInterception({ amount: 3, shieldDP: 2, die: 4, ...D }).intercepted, false);
  assert.equal(tripodShieldInterception({ amount: 3, shieldDP: 2, die: 4 }).intercepted, true);

  // Generated Deluxe tripod keeps 5 GE carry bulk (no gunshield surcharge) while serving as active 2 DP built-in cover.
  const carriedTmg = tripodWeapon("gun", D);
  assert.equal(tripodCarryBulk(carriedTmg), 5);
  assert.equal(tripodCoverDP(carriedTmg, D), 2);
  assert.equal(tripodCoverDP(carriedTmg), 0);

  const deployedTmg = tripodWeapon("gun", { wearMode: "laidDown", ...D });
  deployedTmg.system.storagePose = { scene: "s1", x: 2, y: 2 };
  const operator = { system: { onFoot: true, pedestrian: {} }, items: [deployedTmg] };
  const shield = activeTripodShield(operator, { scene: "s1", x: 2, y: 2 }, null, D);
  assert.equal(shield, deployedTmg);
  assert.equal(activeTripodShield(operator, { scene: "s1", x: 2, y: 2 }, null), null);

  const hitCover = tripodShieldInterception({ amount: 3, item: shield, die: 1, ...D });
  assert.equal(hitCover.intercepted, true);
  assert.equal(hitCover.shieldDamage, 2);
  assert.equal(hitCover.remainingShieldDP, 0);
  assert.equal(hitCover.overflow, 1);
  assert.equal(tripodShieldInterception({ amount: 3, item: shield, die: 4, ...D }).intercepted, false);
});

test("personal-equipment.mjs & anti-aircraft-pft.mjs: PFT full vehicle damage and 5 sq/turn cap in Deluxe", () => {
  assert.equal(pftVehicleEffect(), "none");
  assert.equal(pftVehicleEffect(D), "full");
  assert.equal(pftMaxSquaresPerTurn(), null);
  assert.equal(pftMaxSquaresPerTurn(D), 5);
  assert.equal(pftMovementSpeed(20), 10);
  assert.equal(pftMovementSpeed(20, D), 12.5);
  assert.equal(pftMovementSpeed(10, D), 10);
  assert.equal(pftRules(D).layFlameSmoke, true);

  assert.equal(personalDamage(5, { target: "vehicle", vehicleEffect: "none", profile: "portableFlamethrower" }), 0);
  assert.equal(personalDamage(5, { target: "vehicle", vehicleEffect: "none", profile: "portableFlamethrower", ...D }), 5);
  assert.equal(personalGunnery({ health: { value: 3 }, campaign: { skills: [{ key: "handgunner", level: 1 }] } }, D), 1);
});

test("characters.mjs: 10 core skills, running free, flat 10-pt advancement in Deluxe", () => {
  const deluxeCore = offeredSkills(undefined, D);
  assert.equal(deluxeCore.length, 10);
  assert.ok(deluxeCore.includes("trucker"));
  assert.ok(deluxeCore.includes("helicopterPilot"));
  assert.ok(!deluxeCore.includes("climbing"));
  assert.equal(skillSource("trucker", D), null);
  assert.equal(skillSource("helicopterPilot", D), null);

  // Classic default keeps trucker/helicopterPilot as optional Compendium skills.
  assert.ok(!offeredSkills().includes("trucker"));
  assert.ok(offeredSkills().includes("climbing"));

  // Only running is free in Deluxe; climbing defaults to -1.
  const emptyPerson = { driving: 0, gunnery: 0, mechanic: -1, campaign: { skills: [] } };
  assert.equal(characterSkill(emptyPerson, "running", D), 0);
  assert.equal(characterSkill(emptyPerson, "climbing", D), -1);
  assert.equal(characterSkill(emptyPerson, "climbing"), 0);

  const start = startingSkills({ driving: 1, trucker: 0 }, D);
  assert.equal(start.levels.running, 0);
  assert.equal(start.levels.trucker, 0);
  assert.equal(start.spent, 30);

  assert.throws(() => requireUsableSkill(emptyPerson, "climbing", undefined, D));

  // Flat 10 points at level +3 in Deluxe vs 20 points in Classic.
  assert.equal(advancementPlan({ skill: "driving", level: 3, general: 10, ...D }).pointsSpent, 10);
  assert.throws(() => advancementPlan({ skill: "driving", level: 3, general: 10 }));
  assert.equal(advancementPlan({ skill: "driving", level: 3, general: 20 }).pointsSpent, 20);
});

test("fight-awards.mjs: no +2 win bonus and famous foe strictly > 15 / > 20 in Deluxe", () => {
  const fight = {
    kind: "arena",
    counts: true,
    vehicles: [
      { id: "v1", name: "Winner", side: "A", crew: ["p1"], driver: { person: "p1", skill: "driving" }, gunners: ["p1"], out: null, left: false, working: true },
      { id: "v2", name: "Loser", side: "B", crew: ["p2"], driver: { person: "p2", skill: "driving" }, gunners: ["p2"], out: { reason: "destroyed", by: { vehicle: "v1", person: "p1", skill: "gunnery", driver: { person: "p1", skill: "driving" }, crew: ["p1"] } }, left: false, working: false }
    ],
    people: [
      { id: "p1", name: "Alice", side: "A", prestige: 5, kills: 0 },
      { id: "p2", name: "Bob", side: "B", prestige: 15, kills: 0 }
    ],
    attacks: [{ from: "v1", to: "v2" }]
  };

  const classic = fightAwards(fight);
  const classicAlice = classic.people.find(p => p.id === "p1").lines;
  assert.ok(classicAlice.some(l => l.key === "win" && l.amount === 2));
  assert.ok(classicAlice.some(l => l.key === "famousFoe" && l.amount === 1));

  const deluxe = fightAwards({ ...fight, ...D });
  const deluxeAlice = deluxe.people.find(p => p.id === "p1").lines;
  assert.ok(!deluxeAlice.some(l => l.key === "win"));
  // Prestige 15 is NOT > 15 in Deluxe.
  assert.ok(!deluxeAlice.some(l => l.key === "famousFoe"));

  // Prestige 16 (> 15) gives +1, prestige 21 (> 20) gives +2 in Deluxe.
  const fight16 = structuredClone(fight);
  fight16.people[1].prestige = 16;
  assert.ok(fightAwards({ ...fight16, ...D }).people.find(p => p.id === "p1").lines.some(l => l.key === "famousFoe" && l.amount === 1));
  fight16.people[1].prestige = 21;
  assert.ok(fightAwards({ ...fight16, ...D }).people.find(p => p.id === "p1").lines.some(l => l.key === "famousFoe" && l.amount === 2));
});

test("medical.mjs: 1 DP/week healing and 200-phase first-aid deadline in Deluxe", () => {
  // 150 phases elapsed: expired in Classic (>100), valid in Deluxe (<=200).
  const casualty = { health: 0, medical: { injury: { encounter: "e1", at: 10 } }, encounter: "e1", at: 160 };
  assert.throws(() => firstAidEligibility(casualty));
  assert.doesNotThrow(() => firstAidEligibility({ ...casualty, ...D }));
  assert.throws(() => firstAidEligibility({ ...casualty, at: 211, ...D }));

  const aid = firstAid({ ...casualty, dice: 8, level: 0, ...D });
  assert.equal(aid.stable, true);

  // Recovery: 7 days = +1 DP in Deluxe vs 14 days in Classic.
  assert.deepEqual(recovery({ health: 1, days: 7 }), { health: 1, carriedDays: 7 });
  assert.deepEqual(recovery({ health: 1, days: 7, ...D }), { health: 2, carriedDays: 0 });
  assert.deepEqual(recovery({ health: 1, days: 10, ...D }), { health: 2, carriedDays: 3 });
});

test("maintenance.mjs: 3x fireproof armor repair in Deluxe vs 2x in Classic", () => {
  assert.equal(armorRepairMultiplier("fireproof"), 2);
  assert.equal(armorRepairMultiplier("fireproof", D), 3);
  assert.equal(armorRepairMultiplier("reflective", D), 2);
  assert.equal(armorRepairMultiplier("reflectiveFireproof", D), 4);

  // 1 missing point of fireproof armor at shop: $50 * 3 = $150 in Deluxe vs $100 in Classic.
  assert.equal(repairPartsCost({ value: 9, max: 10, armor: true, armorType: "fireproof", shop: true }).cost, 100);
  assert.equal(repairPartsCost({ value: 9, max: 10, armor: true, armorType: "fireproof", shop: true, ...D }).cost, 150);
});

test("clones.mjs & sunday-drivers.mjs: admit deluxe-1985 as valid source", () => {
  assert.equal(CLONE_DELUXE_SOURCE.publication, DELUXE_RULESET);
  assert.ok(CLONE_SOURCES.some(s => s.publication === DELUXE_RULESET));
  assert.equal(cloneAllowed(new Set([DELUXE_RULESET])), true);
  assert.equal(cloneAllowed(new Set(), D), true);
  assert.equal(cloneAllowed(new Set(["classic-2014"])), false);

  assert.equal(SUNDAY_DRIVERS_DELUXE_SOURCE.publication, DELUXE_RULESET);
  assert.ok(SUNDAY_DRIVERS_SOURCES.some(s => s.publication === DELUXE_RULESET));
  assert.equal(sundayDriversAllowed(new Set([DELUXE_RULESET])), true);
  assert.equal(sundayDriversAllowed(new Set(), D), true);
  assert.equal(sundayDriversAllowed(new Set(["classic-2014"])), false);
});

test("vehicles.mjs: untrained Trucker -2 with Driver / -4 without either in Deluxe", () => {
  const tractor = { body: "tractorCabover" };
  const withDriving = { driving: 1, gunnery: 0, mechanic: -1, health: { value: 3 }, campaign: { skills: [] } };
  const withoutEither = { driving: -1, gunnery: 0, mechanic: -1, health: { value: 3 }, campaign: { skills: [] } };
  const trainedTrucker = { driving: 0, gunnery: 0, mechanic: -1, health: { value: 3 }, campaign: { skills: [{ key: "trucker", level: 2 }] } };

  assert.deepEqual(drivingAbility(tractor, withDriving, D), { key: "trucker", skill: 0, penalty: 2 });
  assert.deepEqual(drivingAbility(tractor, withoutEither, D), { key: "trucker", skill: 0, penalty: 4 });
  assert.deepEqual(drivingAbility(tractor, trainedTrucker, D), { key: "trucker", skill: 2, penalty: 0 });
  // Classic default preserved.
  assert.deepEqual(drivingAbility(tractor, withDriving), { key: "trucker", skill: 0, penalty: 2 });
});
