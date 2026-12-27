// SPDX-License-Identifier: GPL-3.0-only
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DELUXE_NIGHT_MODIFIER,
  DELUXE_WEATHER_MODIFIERS,
  DELUXE_CLOUD_COUNTER_PENALTY,
  DELUXE_FIRING_SURFACE_MODIFIER,
  DELUXE_BRACED_BONUS,
  DELUXE_TARGET_MODIFIERS,
  DELUXE_PHASES_PER_TURN,
  DELUXE_SMOKE_DURATION_PHASES,
  DELUXE_FLAMING_OIL_IGNITE_DELAY,
  DELUXE_FLAMING_OIL_TURNS,
  DELUXE_GUIDED_MISSILE_SPEED,
  DELUXE_GUIDED_MISSILE_MAX_RANGE,
  DELUXE_GUIDED_MISSILE_MAX_PHASES,
  DELUXE_RGM_SPEC,
  DELUXE_WGM_SPEC,
  DELUXE_TANK_GUN_SPEC,
  DELUXE_LAW_SPEC,
  DELUXE_VLAW_SPEC,
  DELUXE_PFT_SPEC,
  DELUXE_TRIPOD_SPECS,
  DELUXE_STUNNED_PENALTIES,
  DELUXE_GRENADE_FLIGHT_PHASES,
  DELUXE_GRENADE_DELAY_MIN,
  DELUXE_GRENADE_DELAY_MAX,
  DELUXE_CORE_SKILLS,
  DELUXE_FREE_SKILLS,
  DELUXE_ADVANCEMENT_POINTS,
  DELUXE_HEALING_DAYS_PER_DP,
  DELUXE_FIRST_AID_DEADLINE_PHASES,
  DELUXE_WIN_PRESTIGE_BONUS,
  deluxeEffectiveTargetSpeed,
  deluxeTargetSpeedPenalty,
  deluxeFiringSurfaceModifier,
  deluxeCloudCounterModifier,
  deluxeSightInWeather,
  deluxeVisibilityModifier,
  deluxeMissileTargetModifier,
  deluxeHitchTargetModifier,
  deluxeAttackModifiers,
  deluxePhaseStamp,
  deluxeSpikeDamage,
  deluxeHazardTiming,
  deluxeHazardState,
  deluxeZoneEffect,
  deluxeWgmLaunchAllowed,
  deluxeWgmArmed,
  deluxeWgmModifiers,
  deluxeGuidedMissileStep,
  deluxeBladeDamage,
  deluxeBladeOutcome,
  deluxeVlawBurstDamage,
  deluxeTripodCover,
  deluxeConcussionExposure,
  deluxeConcussionEffects,
  deluxeGrenadeSchedule,
  deluxeAdvancementPlan,
  deluxeFirstAidWithinDeadline,
  deluxeRecovery,
  deluxeFamousFoePrestige,
  deluxeUntrainedTruckerModifier
} from "../module/rules/deluxe/combat.mjs";
import {
  DELUXE_COMBAT_ORACLE,
  TARGET_SPEED_CASES,
  VISIBILITY_CASES,
  TARGET_LOCATION_CASES,
  BLADE_SPEED_CASES,
  VLAW_BURST_CASES,
  CONCUSSION_EFFECT_CASES,
  GRENADE_SCHEDULE_CASES,
  FAMOUS_FOE_CASES,
  UNTRAINED_TRUCKER_CASES
} from "./fixtures/deluxe-1985-combat.mjs";

test("Deluxe 1985 targeting: full target speed penalty, zero maneuver/hazard, ground 0, sidecar/missile/hitch, braced +1", () => {
  assert.equal(DELUXE_COMBAT_ORACLE.profile, "deluxe-1985");
  for (const [speed, expected] of TARGET_SPEED_CASES) {
    assert.equal(deluxeEffectiveTargetSpeed(speed), speed);
    assert.equal(deluxeTargetSpeedPenalty(speed), expected, `speed ${speed}`);
  }
  assert.throws(() => deluxeTargetSpeedPenalty(-5), RangeError);

  for (const [target, expected] of TARGET_LOCATION_CASES) {
    assert.equal(DELUXE_TARGET_MODIFIERS[target], expected, `target ${target}`);
    const mods = deluxeAttackModifiers({ range: 4, target });
    assert.equal(mods.location, expected, `attackModifiers target ${target}`);
  }

  assert.equal(deluxeMissileTargetModifier({ isTarget: true }), -6);
  assert.equal(deluxeMissileTargetModifier({ isTarget: false }), -10);
  assert.equal(deluxeHitchTargetModifier({ attached: false }), -5);
  assert.equal(deluxeHitchTargetModifier({ attached: true }), -7);

  // Full attack modifier bundle: maneuver/hazard always 0, surface -1, night + weather stack, braced +1 stationary only.
  const stationary = deluxeAttackModifiers({
    range: 8,
    firerSpeed: 0,
    targetSpeed: 60,
    skill: 2,
    computer: 1,
    sustained: 1,
    target: "sidecar",
    night: true,
    weather: "rain",
    cloudCounters: 1,
    oil: true,
    braced: true
  });
  assert.deepEqual(stationary, {
    range: -2,
    stationaryFirer: 1,
    stationaryTarget: 0,
    speed: -4,
    skill: 2,
    computer: 1,
    maneuver: 0,
    hazard: 0,
    surface: -1,
    sustained: 1,
    location: -2,
    size: 0,
    braced: 1,
    visibility: -7,
    other: 0
  });

  // Moving vehicle cannot brace; airborne vehicle ignores ground surface penalty.
  const movingAir = deluxeAttackModifiers({
    range: 0.5,
    firerSpeed: 40,
    targetSpeed: 0,
    target: "ground",
    oil: true,
    gravel: true,
    badRoad: true,
    airborne: true,
    braced: true
  });
  assert.equal(movingAir.range, 4);
  assert.equal(movingAir.stationaryFirer, 0);
  assert.equal(movingAir.stationaryTarget, 1);
  assert.equal(movingAir.location, 0);
  assert.equal(movingAir.surface, 0);
  assert.equal(movingAir.braced, 0);
});

test("Deluxe 1985 visibility: night + weather stack and smoke/paint counters are -2 each", () => {
  assert.equal(DELUXE_NIGHT_MODIFIER, -3);
  assert.deepEqual(DELUXE_WEATHER_MODIFIERS, { clear: 0, rain: -2, heavyRain: -3, fog: -3 });
  assert.equal(DELUXE_CLOUD_COUNTER_PENALTY, -2);
  assert.equal(DELUXE_FIRING_SURFACE_MODIFIER, -1);
  assert.equal(DELUXE_BRACED_BONUS, 1);

  for (const [input, expected] of VISIBILITY_CASES) {
    assert.deepEqual(deluxeVisibilityModifier(input), expected);
  }
  assert.equal(deluxeSightInWeather(true, "rain"), -5);
  assert.equal(deluxeSightInWeather(-3, "heavyRain"), -6);
  assert.equal(deluxeSightInWeather(-3, "fog"), -6);
  assert.equal(deluxeSightInWeather(0, "clear"), 0);

  assert.equal(deluxeFiringSurfaceModifier({ oil: true }), -1);
  assert.equal(deluxeFiringSurfaceModifier({ gravel: true }), -1);
  assert.equal(deluxeFiringSurfaceModifier({ badRoad: true }), -1);
  assert.equal(deluxeFiringSurfaceModifier({ badRoad: true, airborne: true }), 0);
  assert.equal(deluxeCloudCounterModifier(0), 0);
  assert.equal(deluxeCloudCounterModifier(3), -6);
  assert.throws(() => deluxeCloudCounterModifier(-1), RangeError);
});

test("Deluxe 1985 dropped weapons: solid tires 0 spike dmg, flaming oil timing/no lingering smoke, smoke 600 ph, paint timing", () => {
  assert.equal(DELUXE_PHASES_PER_TURN, 10);
  assert.equal(DELUXE_SMOKE_DURATION_PHASES, 600);
  assert.equal(DELUXE_FLAMING_OIL_IGNITE_DELAY, 2);
  assert.equal(DELUXE_FLAMING_OIL_TURNS, 5);

  // ALL solid tires take 0 spike damage even on die 1.
  assert.deepEqual(deluxeSpikeDamage({ solid: true, roll: 1, adjacent: false }), {
    triggered: false,
    tireDamage: "0",
    tireHalf: false
  });
  assert.deepEqual(deluxeSpikeDamage({ solid: false, roll: 4, adjacent: false }), {
    triggered: true,
    tireDamage: "1d6",
    tireHalf: false
  });
  assert.deepEqual(deluxeSpikeDamage({ solid: false, roll: 5, adjacent: false }), {
    triggered: false,
    tireDamage: "0",
    tireHalf: false
  });
  assert.deepEqual(deluxeSpikeDamage({ solid: false, roll: 2, adjacent: true }), {
    triggered: true,
    tireDamage: "1d6",
    tireHalf: false
  });
  assert.deepEqual(deluxeSpikeDamage({ solid: false, roll: 3, adjacent: true }), {
    triggered: false,
    tireDamage: "0",
    tireHalf: false
  });

  // Flaming oil dropped Turn 2, Phase 4 (stamp 13): ignites at 15, disappears at (2 + 5) * 10 = 70, no lingering smoke.
  const dropState = { turn: 2, phase: 4 };
  assert.equal(deluxePhaseStamp(dropState), 13);
  const oilTiming = deluxeHazardTiming("burningOil", dropState);
  assert.deepEqual(oilTiming, {
    sourceKind: "burningOil",
    ignites: 15,
    expiresPhase: 70,
    lingeringSmoke: false
  });
  assert.equal(deluxeHazardState(oilTiming, { turn: 2, phase: 5 }).kind, "oil");
  assert.equal(deluxeHazardState(oilTiming, { turn: 2, phase: 6 }).kind, "burningOil");
  assert.equal(deluxeHazardState(oilTiming, { turn: 7, phase: 10 }).kind, "burningOil");
  assert.equal(deluxeHazardState(oilTiming, { turn: 8, phase: 1 }), null);

  // Flaming oil effect is +D3 via road: 3, hazard: 0.
  const oilEffect = deluxeZoneEffect("burningOil", { roll: 6 });
  assert.equal(oilEffect.road, 3);
  assert.equal(oilEffect.hazard, 0);
  assert.equal(oilEffect.tireDamage, "1d6-2");
  assert.equal(oilEffect.underbodyDamage, "1d6-2");

  // Solid tires via zoneEffect("spikes") take 0.
  const solidSpikes = deluxeZoneEffect("spikes", { roll: 1, solid: true });
  assert.equal(solidSpikes.tireDamage, "0");
  assert.equal(solidSpikes.tireHalf, false);

  // Smoke lasts 600 phases; paint expires at (turn + 1) * 10.
  assert.deepEqual(deluxeHazardTiming("smoke", { turn: 1, phase: 1 }), { expiresPhase: 600 });
  assert.deepEqual(deluxeHazardTiming("irritant", { turn: 1, phase: 5 }), { expiresPhase: 604 });
  assert.deepEqual(deluxeHazardTiming("paint", { turn: 3, phase: 7 }), { expiresPhase: 40 });
});

test("Deluxe 1985 guided missiles (RGM/WGM) and Tank Gun specifications", () => {
  assert.equal(DELUXE_GUIDED_MISSILE_SPEED, 2);
  assert.equal(DELUXE_GUIDED_MISSILE_MAX_RANGE, 72);
  assert.equal(DELUXE_GUIDED_MISSILE_MAX_PHASES, 36);

  assert.deepEqual(DELUXE_RGM_SPEC, {
    code: "RGM",
    guidance: "radar",
    shots: 2,
    reloadable: true,
    cost: 5000,
    weight: 200,
    spaces: 2,
    dp: 1,
    ammoCost: 1000,
    ammoWeight: 100,
    speedPerPhase: 2,
    maxRange: 72,
    maxPhases: 36,
    uncontrolledFlight: "straight"
  });

  assert.deepEqual(DELUXE_WGM_SPEC, {
    code: "WGM",
    guidance: "wire",
    shots: 2,
    reloadable: true,
    cost: 2500,
    weight: 200,
    spaces: 2,
    dp: 2,
    ammoCost: 400,
    ammoWeight: 15,
    speedPerPhase: 2,
    maxRange: 72,
    maxPhases: 36,
    launchSpeedMph: 0,
    flightSpeedMph: 0,
    armingDistance: 12,
    rangePenalty: 0,
    uncontrolledFlight: "straight"
  });

  assert.equal(deluxeWgmLaunchAllowed({ firerSpeed: 0 }), true);
  assert.equal(deluxeWgmLaunchAllowed({ firerSpeed: 5 }), false);
  assert.equal(deluxeWgmArmed(11.9), false);
  assert.equal(deluxeWgmArmed(12), true);
  assert.equal(deluxeWgmModifiers({ range: -6, skill: 2 }).range, 0);
  assert.equal(deluxeWgmModifiers({ range: -6, skill: 2 }).skill, 2);

  // Controlled step moves 2"/ph toward target; uncontrolled step flies straight along heading.
  const guided = deluxeGuidedMissileStep({ from: { x: 0, y: 0 }, to: { x: 0, y: -10 }, controlled: true, phasesFlown: 0, distanceFlown: 0 });
  assert.equal(guided.arrived, false);
  assert.equal(guided.x, 0);
  assert.equal(guided.y, -2);
  assert.equal(guided.phasesFlown, 1);
  assert.equal(guided.distanceFlown, 2);
  assert.equal(guided.spent, false);

  const uncontrolled = deluxeGuidedMissileStep({ from: { x: 4, y: 4 }, heading: 90, controlled: false, phasesFlown: 35, distanceFlown: 70 });
  assert.equal(uncontrolled.arrived, false);
  assert.equal(uncontrolled.controlled, false);
  assert.ok(Math.abs(uncontrolled.x - 6) < 1e-9);
  assert.ok(Math.abs(uncontrolled.y - 4) < 1e-9);
  assert.equal(uncontrolled.phasesFlown, 36);
  assert.equal(uncontrolled.distanceFlown, 72);
  assert.equal(uncontrolled.spent, true);

  // Multi-step diagonal flight: floating-point accumulation must not prevent arrival or arming.
  let pos = { x: 0, y: 0 };
  let stepResult;
  for (let i = 0; i < 10; i++) {
    stepResult = deluxeGuidedMissileStep({
      from: pos,
      to: { x: 12, y: 16 },
      controlled: true,
      phasesFlown: i,
      distanceFlown: i * 2
    });
    pos = { x: stepResult.x, y: stepResult.y };
  }
  assert.equal(stepResult.arrived, true, "20-inch diagonal target arrives on phase 10");
  assert.equal(stepResult.phasesFlown, 10);

  // Diagonal target at exact 72-inch maximum range arrives on phase 36.
  pos = { x: 0, y: 0 };
  for (let i = 0; i < 36; i++) {
    stepResult = deluxeGuidedMissileStep({
      from: pos,
      to: { x: 43.2, y: 57.6 },
      controlled: true,
      phasesFlown: i,
      distanceFlown: i * 2
    });
    pos = { x: stepResult.x, y: stepResult.y };
  }
  assert.equal(stepResult.arrived, true, "72-inch diagonal target arrives on phase 36");
  assert.equal(stepResult.spent, true);

  // Diagonal 12-inch arming distance with floating-point rounding (11.999999999999998) arms cleanly.
  const armingDist = Math.hypot(8.2 - 1, 21.6 - 12);
  assert.equal(deluxeWgmArmed(armingDist), true);

  assert.deepEqual(DELUXE_TANK_GUN_SPEC, {
    code: "TG",
    damage: "6d6",
    recoilHazard: 2,
    explosive: true
  });
});

test("Deluxe 1985 blades, LAW/VLAW, PFT, tripods, concussion, and grenade delay", () => {
  for (const [speed, expected] of BLADE_SPEED_CASES) {
    assert.equal(deluxeBladeDamage(speed), expected, `blade speed ${speed}`);
  }
  assert.deepEqual(deluxeBladeOutcome({ speed: 35, roll: 3 }), { hit: true, damage: 3, hazard: 2 });
  assert.deepEqual(deluxeBladeOutcome({ speed: 35, roll: 4 }), { hit: false, damage: 0, hazard: 0 });
  assert.deepEqual(deluxeBladeOutcome({ speed: 35, ram: true }), { hit: true, bonusDamage: 2, hazard: 0 });

  assert.deepEqual(DELUXE_LAW_SPEC, { damage: "1d6", burstRadius: 2 });
  assert.deepEqual(DELUXE_VLAW_SPEC, { damage: "ceil(1d6/2)", burstRadius: 2 });
  for (const [roll, expected] of VLAW_BURST_CASES) {
    assert.equal(deluxeVlawBurstDamage(roll), expected, `VLAW roll ${roll}`);
  }

  assert.deepEqual(DELUXE_PFT_SPEC, {
    vehicleDamage: "full",
    maxSquaresPerTurn: 5,
    maxSpeedMph: 12.5,
    fireModifier: 3,
    burnDuration: 2,
    layFlameSmoke: true
  });

  assert.deepEqual(DELUXE_TRIPOD_SPECS.TRR, { code: "TRR", dp: 2, coverChance: 3, reloadPhases: 20, clipCost: 155 });
  assert.deepEqual(DELUXE_TRIPOD_SPECS.TMG, { code: "TMG", dp: 2, coverChance: 3, reloadPhases: 20, clipCost: 550 });
  assert.equal(deluxeTripodCover(1), true);
  assert.equal(deluxeTripodCover(3), true);
  assert.equal(deluxeTripodCover(4), false);

  // Concussion: intact armor gives +3 (not immunity); breached armor gives no armor bonus; stunned penalties are -3 hit / -2 sq / 0 reflex.
  assert.deepEqual(deluxeConcussionExposure({ kind: "occupant", distance: 1.5, armor: "intact" }), {
    status: "exposed",
    injury: 0,
    bonus: 3
  });
  assert.deepEqual(deluxeConcussionExposure({ kind: "occupant", distance: 1.5, armor: "breached", bonus: 0 }), {
    status: "exposed",
    injury: 0,
    bonus: 0
  });
  assert.deepEqual(deluxeConcussionExposure({ kind: "occupant", distance: 1.5, armor: "breached", bonus: 5 }), {
    status: "exposed",
    injury: 0,
    bonus: 5
  });
  assert.deepEqual(deluxeConcussionExposure({ kind: "occupant", distance: 2.5, armor: "intact" }), {
    status: "clear",
    reason: "out of reach"
  });
  assert.deepEqual(DELUXE_STUNNED_PENALTIES, {
    toHit: -3,
    movementSquares: -2,
    movementMph: -5,
    reflex: 0,
    controlsAvailable: true
  });
  for (const [input, expected] of CONCUSSION_EFFECT_CASES) {
    assert.deepEqual(deluxeConcussionEffects(input.roll, input.bonus), expected);
  }

  // Grenade delay 0..5s and 10-phase flight.
  assert.equal(DELUXE_GRENADE_FLIGHT_PHASES, 10);
  assert.equal(DELUXE_GRENADE_DELAY_MIN, 0);
  assert.equal(DELUXE_GRENADE_DELAY_MAX, 5);
  for (const [input, expected] of GRENADE_SCHEDULE_CASES) {
    assert.deepEqual(deluxeGrenadeSchedule(input.state, input.options), expected);
  }
  assert.throws(() => deluxeGrenadeSchedule({ turn: 1, phase: 1 }, { delay: -1 }), RangeError);
  assert.throws(() => deluxeGrenadeSchedule({ turn: 1, phase: 1 }, { delay: 6 }), RangeError);
});

test("Deluxe 1985 campaign: 10 core skills, flat 10-pt advancement, 1 DP/wk healing, 200-ph first aid, prestige, untrained trucker", () => {
  assert.deepEqual(DELUXE_CORE_SKILLS, [
    "driving",
    "cyclist",
    "trucker",
    "helicopterPilot",
    "gunnery",
    "handgunner",
    "running",
    "martialArts",
    "paramedic",
    "mechanic"
  ]);
  assert.deepEqual(DELUXE_FREE_SKILLS, ["running"]);
  assert.equal(DELUXE_ADVANCEMENT_POINTS, 10);
  assert.equal(DELUXE_HEALING_DAYS_PER_DP, 7);
  assert.equal(DELUXE_FIRST_AID_DEADLINE_PHASES, 200);
  assert.equal(DELUXE_WIN_PRESTIGE_BONUS, 0);

  // Flat 10 points even at high levels (+3 -> +4, +6 -> +7).
  const highLevel = deluxeAdvancementPlan({ skill: "gunnery", level: 6, general: 10, specific: 0 });
  assert.equal(highLevel.level, 7);
  assert.equal(highLevel.pointsSpent, 10);
  assert.equal(highLevel.general, 0);

  const learned = deluxeAdvancementPlan({ skill: "trucker", level: -1, general: 10, funds: 1500, months: 3 });
  assert.equal(learned.level, 0);
  assert.equal(learned.cost, 1000);
  assert.equal(learned.funds, 500);
  assert.equal(learned.monthsUsed, 3);

  // Mechanic full-time training: 1/2/3/5 years up to +3, paying income and enforcing cap/downtime.
  const mechBase = deluxeAdvancementPlan({ skill: "mechanic", level: -1, funds: 1000, months: 12 });
  assert.equal(mechBase.level, 0);
  assert.equal(mechBase.funds, 7000);
  assert.equal(mechBase.monthsUsed, 12);
  assert.equal(mechBase.months, 0);
  const mechMax = deluxeAdvancementPlan({ skill: "mechanic", level: 2, funds: 0, months: 60 });
  assert.equal(mechMax.level, 3);
  assert.equal(mechMax.funds, 75000);
  assert.equal(mechMax.monthsUsed, 60);
  assert.throws(() => deluxeAdvancementPlan({ skill: "mechanic", level: 0, months: 12 }), /24 available downtime months/);
  assert.throws(() => deluxeAdvancementPlan({ skill: "mechanic", level: 3, months: 60 }), /ends at level \+3/);

  // 200-phase first-aid deadline.
  assert.equal(deluxeFirstAidWithinDeadline({ injuryAt: 10, at: 210 }), true);
  assert.equal(deluxeFirstAidWithinDeadline({ injuryAt: 10, at: 211 }), false);

  // 1 DP per 7 days (week) recovery.
  assert.deepEqual(deluxeRecovery({ health: 1, max: 3, days: 7 }), { health: 2, carriedDays: 0 });
  assert.deepEqual(deluxeRecovery({ health: 1, max: 3, days: 10 }), { health: 2, carriedDays: 3 });
  assert.deepEqual(deluxeRecovery({ health: 2, max: 3, days: 4, carriedDays: 3 }), { health: 3, carriedDays: 0 });

  for (const [prestige, expected] of FAMOUS_FOE_CASES) {
    assert.equal(deluxeFamousFoePrestige(prestige), expected, `famous foe prestige ${prestige}`);
  }
  for (const [input, expected] of UNTRAINED_TRUCKER_CASES) {
    assert.equal(deluxeUntrainedTruckerModifier(input), expected);
  }
});
