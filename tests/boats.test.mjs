// SPDX-License-Identifier: GPL-3.0-only
// Behavioral tests for Compendium boats and personal watercraft pure rules (issue #28, Track C).
import {test} from "node:test";
import assert from "node:assert/strict";
import {
  BOATS_OFFERED, BOAT_HULLS, WATERCRAFT_FRAMES, BOAT_PLANTS, BOAT_DIMENSIONS_FT, BOAT_TARGET_SIZES,
  BOAT_MOUNT_EQUIVALENT, BOAT_TURRET_CAPACITY, BOAT_HAZARDS, SEA_STATE_ORDER, SEA_STATES,
  TORPEDO_TYPES, WATER_WEAPON_EFFECTS,
  isBoatHull, isWatercraftFrame, isWaterBody, isBoatPlant,
  boatCounterSize, boatDraft, boatArmorPlaces,
  propellerSpec, propellerArmorSpec, propellerLossOutcome,
  boatAcceleration, boatTopSpeed, boatPerformance, boatPowerUnitsPerTenMiles, boatElectricRange, oarsPerformance,
  boatDesign, watercraftDesign,
  boatManeuverLimit, boatBendPose, boatMaxDeceleration, anchorStep,
  boatGroundingCheck, boatUngroundRoll, boatSalvageCost,
  boatFloodingIntake, boatFloodingState, bilgePumpRoll, sinkingEscapeRoll, halfTopBypass,
  boatWakeLength, boatWakeHazard, seaStateCrashModifier, validSeaStateStep, boatCrashResult,
  torpedoSpec, blueGreenLaserCost, boatWeaponMountError, sonarDetectionRange, sonarDepthReading
} from "../module/rules/boats.mjs";

test("boats stay gated until live Foundry verification passes", () => {
  assert.equal(BOATS_OFFERED, false);
  assert.equal(isBoatHull("speedboat"), true);
  assert.equal(isWatercraftFrame("watercraftMedium"), true);
  assert.equal(isWaterBody("yacht"), true);
  assert.equal(isWaterBody("sedan"), false);
  assert.equal(isBoatPlant("boatMedium"), true);
  assert.equal(isBoatPlant("car3"), false);
});

test("boat hulls, plants, dimensions, draft, armor places and target sizes match Compendium tables", () => {
  assert.deepEqual(Object.keys(BOAT_HULLS), ["rowboat", "dinghy", "speedboat", "cruiser", "yacht"]);
  assert.deepEqual(Object.keys(WATERCRAFT_FRAMES), ["watercraftLight", "watercraftMedium", "watercraftHeavy"]);
  assert.deepEqual(Object.keys(BOAT_PLANTS), ["boatMini", "boatSmall", "boatMedium", "boatLarge", "boatSuper", "boatHeavyDuty"]);
  assert.deepEqual(boatCounterSize("rowboat"), {width: 0.5, height: 0.5});
  assert.deepEqual(boatCounterSize("cruiser"), {width: 0.5, height: 1.5});
  assert.deepEqual(boatCounterSize("yacht"), {width: 0.75, height: 2.5});
  assert.equal(BOAT_DIMENSIONS_FT.rowboat.turningLength, 15);
  assert.equal(BOAT_DIMENSIONS_FT.watercraftLight.turningLength, 15);

  // Draft with hydrofoils and weighted keel (pp. 24, 68).
  assert.equal(boatDraft("speedboat"), 0.25);
  assert.equal(boatDraft("speedboat", {hydrofoils: true}), 0.5);
  assert.equal(boatDraft("speedboat", {hydrofoils: true, foilsRaised: true}), 0);
  assert.equal(boatDraft("cruiser", {weightedKeel: true}), 1);
  assert.equal(boatDraft("yacht", {hydrofoils: true, weightedKeel: true}), 1.5);
  assert.equal(boatDraft("yacht", {hydrofoils: true, foilsRaised: true, weightedKeel: true}), 0);

  // Armor places (pp. 65, 67-68).
  assert.deepEqual(boatArmorPlaces("rowboat"), ["front", "left", "right", "rear", "underbody"]);
  assert.deepEqual(boatArmorPlaces("speedboat", {top: "full", deck: true}), ["front", "left", "right", "rear", "underbody", "top", "deck"]);
  assert.deepEqual(boatArmorPlaces("cruiser"), ["front", "left", "right", "rear", "underbody", "deck"]);
  assert.deepEqual(boatArmorPlaces("yacht", {top: "full"}), [
    "front", "left", "leftBack", "right", "rightBack", "rear", "underbody", "underbodyBack", "top", "topBack", "deck", "deckBack"
  ]);
  assert.deepEqual(boatArmorPlaces("yacht", {top: "half"}), [
    "front", "left", "leftBack", "right", "rightBack", "rear", "underbody", "underbodyBack", "top", "deck", "deckBack"
  ]);
  assert.deepEqual(boatArmorPlaces("watercraftHeavy"), ["front", "rear", "underbody"]);

  // Mount equivalents & target sizes (pp. 29, 67).
  assert.equal(BOAT_MOUNT_EQUIVALENT.yacht, "bus30");
  assert.equal(BOAT_TURRET_CAPACITY.cruiser, 3);
  assert.equal(BOAT_TURRET_CAPACITY.watercraftHeavy, 0);
  assert.equal(BOAT_TARGET_SIZES.rowboat.front, -4);
  assert.equal(BOAT_TARGET_SIZES.yacht.side, 3);
});

test("boat power factors, top speed, electric range and oars match Compendium p. 65 worked example", () => {
  // Worked example p. 65: 4,980 lb speedboat with Medium plant (2,500 PF) -> 10 mph accel, 80 mph top speed.
  assert.deepEqual(boatPerformance(2500, 4980), {acceleration: 10, topSpeed: 80});
  // Same boat with 150 cid gas engine (1,900 PF) -> 5 mph accel, 42.5 mph top speed.
  assert.deepEqual(boatPerformance(1900, 4980, {gas: true}), {acceleration: 5, topSpeed: 42.5});

  // All Boat Power Factors Table brackets (p. 65).
  assert.equal(boatAcceleration(2000, 1000), 20);
  assert.equal(boatAcceleration(1000, 1000), 15);
  assert.equal(boatAcceleration(500, 1000), 10);
  assert.equal(boatAcceleration(340, 1000), 5);
  assert.equal(boatAcceleration(100, 1000), 2.5);
  assert.equal(boatAcceleration(50, 1000), 2.5);
  assert.equal(boatAcceleration(49, 1000), 0);

  // Jet drive: +5 accel (can exceed 20), +20 top speed, requires PF >= 0.5 * weight.
  assert.deepEqual(boatPerformance(2000, 1000, {jetDrive: true}), {acceleration: 25, topSpeed: 180});
  assert.deepEqual(boatPerformance(490, 1000, {jetDrive: true}), {acceleration: 0, topSpeed: 0});

  // Electric range (p. 65): 10 units/10 mi at <=20 mph, 12 at 30 mph, 16 at 50 mph.
  assert.equal(boatPowerUnitsPerTenMiles(10), 10);
  assert.equal(boatPowerUnitsPerTenMiles(20), 10);
  assert.equal(boatPowerUnitsPerTenMiles(30), 12);
  assert.equal(boatPowerUnitsPerTenMiles(50), 16);
  assert.equal(boatElectricRange(20), 200);
  assert.equal(boatElectricRange(50), 125);

  // Oars (p. 68).
  assert.deepEqual(oarsPerformance(2, 0), {topSpeed: 5, acceleration: 2.5});
  assert.deepEqual(oarsPerformance(3, 12.5), {topSpeed: 15, acceleration: 2.5});
});

test("propellers, propeller armor and loss outcomes follow Compendium p. 66", () => {
  assert.deepEqual(propellerSpec("boatMini"), {tier: "mini", cost: 20, weight: 10, dp: 2, minCount: 1, maxCount: 1});
  assert.deepEqual(propellerSpec("gas30"), {tier: "mini", cost: 20, weight: 10, dp: 2, minCount: 1, maxCount: 1});
  assert.deepEqual(propellerSpec("boatHeavyDuty"), {tier: "heavyDuty", cost: 500, weight: 150, dp: 18, minCount: 2, maxCount: 2});
  assert.deepEqual(propellerSpec("gas700"), {tier: "heavyDuty", cost: 500, weight: 150, dp: 18, minCount: 2, maxCount: 2});

  assert.deepEqual(propellerArmorSpec(10), {points: 10, cost: 100, weight: 40});
  assert.throws(() => propellerArmorSpec(11), /Propeller armor points/);

  assert.deepEqual(propellerLossOutcome({totalPropellers: 2, remainingPropellers: 1}), {
    immobilized: false, decelerationPerTurn: 0, handlingStatus: -6, permanentHCLoss: 2
  });
  assert.deepEqual(propellerLossOutcome({totalPropellers: 1, remainingPropellers: 0}), {
    immobilized: true, decelerationPerTurn: 2.5, handlingStatus: null, permanentHCLoss: 0
  });
});

test("boatDesign validates hulls, decks, propulsion, hydrofoils, twin-hull, keel, and armor", () => {
  const validSpeedboat = boatDesign({
    body: "speedboat",
    plant: "boatMedium",
    propellers: 2,
    propellerArmor: [5, 5],
    top: "full",
    deck: true,
    belowDeckSpaces: 7,
    armor: {front: 20, left: 15, right: 15, rear: 15, underbody: 15, top: 10, deck: 5},
    bilgePumps: 1,
    sonar: true
  });
  assert.equal(validSpeedboat.valid, true, validSpeedboat.errors.join("; "));
  assert.equal(validSpeedboat.handlingClass, 3); // base 2 + 1 for two propellers
  assert.equal(validSpeedboat.propellers, 2);

  // Reject rowboat with deck, keel, or 2 props on mini plant.
  const badRowboat = boatDesign({
    body: "rowboat",
    plant: "boatMini",
    propellers: 2,
    deck: true,
    weightedKeel: true,
    armor: {top: 5}
  });
  assert.equal(badRowboat.valid, false);
  assert(badRowboat.errors.some(e => /rowboat cannot have a deck/i.test(e)));
  assert(badRowboat.errors.some(e => /weighted keel/i.test(e)));
  assert(badRowboat.errors.some(e => /between 1 and 1 propeller/i.test(e)));
  assert(badRowboat.errors.some(e => /cannot carry armor on top/i.test(e)));

  // Reject jet drive with turbocharger, twin-hull with hydrofoils, cruiser spoiler, and uneven deck split.
  const badCruiser = boatDesign({
    body: "cruiser",
    plant: "gas350",
    engineMods: ["turbo"],
    jetDrive: true,
    hydrofoils: true,
    twinHull: true,
    spoiler: true,
    belowDeckSpaces: 5
  });
  assert.equal(badCruiser.valid, false);
  assert(badCruiser.errors.some(e => /turbochargers/i.test(e)));
  assert(badCruiser.errors.some(e => /Twin-hull cannot be combined with hydrofoils/i.test(e)));
  assert(badCruiser.errors.some(e => /spoiler/i.test(e)));
  assert(badCruiser.errors.some(e => /one third of total spaces/i.test(e)));

  // Twin-hull reduces internal space by 10% rounded up (25 * 0.1 = 2.5 -> 3 spaces removed -> 22).
  const twinCruiser = boatDesign({body: "cruiser", plant: "boatLarge", propellers: 2, twinHull: true});
  assert.equal(twinCruiser.spaces, 22);
  assert.equal(twinCruiser.handlingClass, 3); // base 1 + 1 twin-hull + 1 two propellers

  // Oar-only unpowered rowboat (P2 fix): valid with 2.5 mph accel and 2.5 mph/rower top speed.
  const rowed = boatDesign({body: "rowboat", plant: null, oars: 2, crew: 2});
  assert.equal(rowed.valid, true, rowed.errors.join("; "));
  assert.equal(rowed.acceleration, 2.5);
  assert.equal(rowed.topSpeed, 5);
  assert.equal(rowed.cost, 2050); // 2000 hull + 2*25 oars
  assert.equal(rowed.weight, 420); // 100 hull + 2*10 oars + 2*150 crew

  // Hand-computed cost and weight fixture: jet-drive speedboat with metal propeller/hydrofoil options, full top, keel & accessories.
  const jetSpeedboat = boatDesign({
    body: "speedboat",
    plant: "boatLarge",
    jetDrive: true,
    top: "full",
    hydrofoils: true,
    hydrofoilArmor: 5,
    hydrofoilMetal: 1,
    weightedKeel: true,
    bilgePumps: 1,
    depthFinder: true,
    armor: {front: 10, underbody: 10},
    metal: {rear: 2},
    crew: 1
  });
  // Cost: 8000 hull + 5000 plant + 5000 jet + 800 top + 8000 foil + (5*10 + 1*10*2.5) foilArmor + 4000 keel
  //       + 500 bilge + 500 depth + (20*20 + 2*20*2.5) armor = 32,375
  // Weight: 2700 hull + 2000 plant + 200 jet + 270 top + 1350 foil + (5*4 + 1*4*5) foilArmor + 700 keel
  //         + 200 bilge + (20*10 + 2*10*5) armor + 150 crew = 7,910 -> exceeds 7,000 maxLoad
  assert.equal(jetSpeedboat.cost, 32375);
  assert.equal(jetSpeedboat.weight, 7910);
  assert.equal(jetSpeedboat.valid, false);
  assert(jetSpeedboat.errors.some(e => /Maximum boat load exceeded/i.test(e)));

  // Valid jet-drive speedboat and valid gas-engine cruiser with metal propeller armor.
  const lightJet = boatDesign({body: "speedboat", plant: "boatLarge", jetDrive: true, crew: 1});
  assert.equal(lightJet.valid, true, lightJet.errors.join("; "));
  assert.equal(lightJet.cost, 18000); // 8000 + 5000 + 5000
  assert.equal(lightJet.weight, 5050); // 2700 + 2000 + 200 + 150
  assert.equal(lightJet.handlingClass, 3); // base 2 + 1 jet drive

  const gasCruiser = boatDesign({
    body: "cruiser",
    plant: "gas350",
    propellers: 2,
    propellerArmor: [{plastic: 4, metal: 1}, {plastic: 5, metal: 0}],
    equipmentKinds: ["overdrive", "heavyTransmission"],
    belowDeckSpaces: 99
  });
  assert.equal(gasCruiser.valid, false);
  assert(gasCruiser.errors.some(e => /Overdrive/i.test(e)));
  assert(gasCruiser.errors.some(e => /heavy-duty transmission/i.test(e)));
  assert(gasCruiser.errors.some(e => /one third of total spaces/i.test(e)));
  // Propeller armor cost: (4*10 + 1*10*2.5) + (5*10) = 115; weight: (4*4 + 1*4*5) + (5*4) = 56
  assert.equal(gasCruiser.cost, 20000 + 9500 + 200 + 115);
  assert.equal(gasCruiser.weight, 5400 + 975 + 80 + 56 + 150);
});

test("watercraftDesign validates personal watercraft frames, facings and turret prohibition", () => {
  const ok = watercraftDesign({
    body: "watercraftMedium",
    plant: "boatMini",
    hydrofoils: true,
    armor: {front: 10, rear: 8, underbody: 6}
  });
  assert.equal(ok.valid, true, ok.errors.join("; "));
  assert.equal(ok.handlingClass, 2);
  assert.equal(ok.foilHandlingClass, 3);
  assert.equal(ok.topSpeedFoils, ok.topSpeed + 20);

  const bad = watercraftDesign({
    body: "watercraftLight",
    plant: "boatMini",
    hasTurret: true,
    armor: {left: 5, top: 3}
  });
  assert.equal(bad.valid, false);
  assert(bad.errors.some(e => /cannot mount turrets/i.test(e)));
  assert(bad.errors.some(e => /front, rear and underbody/i.test(e)));
});

test("boat movement restrictions, stern-pivot bend geometry, deceleration and anchor work per pp. 23-25", () => {
  assert.deepEqual(boatManeuverLimit("speedboat", "swerve", 3), {
    allowed: false, difficulty: null, reason: "Boats can only perform bends, drifts and pivots (not swerve)."
  });
  assert.deepEqual(boatManeuverLimit("yacht", "bend", 3), {allowed: true, difficulty: 5, reason: ""});
  assert.equal(boatManeuverLimit("yacht", "bend", 4).allowed, false);
  assert.equal(boatManeuverLimit("cruiser", "bend", 3).difficulty, 4);
  assert.equal(boatManeuverLimit("cruiser", "bend", 4).difficulty, 6);
  assert.equal(boatManeuverLimit("speedboat", "bend", 5).difficulty, 5);
  assert.equal(boatManeuverLimit("speedboat", "bend", 6).difficulty, 7);
  assert.equal(boatManeuverLimit("dinghy", "bend", 6).difficulty, 6);

  // Stern-pivot bend: facing north (0 deg) at (0, 0), length 1, 90 deg right bend.
  // Pivot at stern (0, 0.5); rotating center (0, 0) +90 deg CW around (0, 0.5) moves center to (0.5, 0.5) facing east (90 deg),
  // then moving forward 1" east gives (1.5, 0.5).
  const bent = boatBendPose({x: 0, y: 0, rotation: 0}, {angle: 90, distance: 1, length: 1, width: 0.5});
  assert(Math.abs(bent.x - 1.5) < 1e-9);
  assert(Math.abs(bent.y - 0.5) < 1e-9);
  assert.equal(bent.rotation, 90);

  // Reverse stern-pivot bend: pivots at stern (0, 0.5), then moves backward 1" west -> (-0.5, 0.5).
  const revBent = boatBendPose({x: 0, y: 0, rotation: 0}, {angle: 90, distance: 1, length: 1, width: 0.5, reverse: true});
  assert(Math.abs(revBent.x - (-0.5)) < 1e-9);
  assert(Math.abs(revBent.y - 0.5) < 1e-9);
  assert.equal(revBent.rotation, 90);

  // Deceleration: 5 natural + half accel (if not jet) + 15 bottomed anchor + 10 sea anchor.
  assert.equal(boatMaxDeceleration({acceleration: 10}), 10);
  assert.equal(boatMaxDeceleration({acceleration: 10, jetDrive: true}), 5);
  assert.equal(boatMaxDeceleration({acceleration: 10, anchorBottomed: true, seaAnchorDeployed: true}), 35);

  // Anchor descent & break roll.
  assert.deepEqual(anchorStep({depth: 12, descended: 0, speed: 20}), {bottomed: false, descended: 0.25, chainBroken: false, tooDeep: true});
  assert.deepEqual(anchorStep({depth: 0.5, descended: 0.25, speed: 20, breakRoll: 7}), {bottomed: true, descended: 0.5, chainBroken: false, tooDeep: false});
  assert.deepEqual(anchorStep({depth: 0.5, descended: 0.5, speed: 20, breakRoll: 12}), {bottomed: false, descended: 0.5, chainBroken: true, tooDeep: false});
  assert.equal(BOAT_HAZARDS.hardBottom, 4);
});

test("grounding, ungrounding, flooding, bilge pumps, sinking escape and half-top bypass work per pp. 24-25, 66-68", () => {
  // Grounding: cruiser (draft 0.5") in 0.25" soft bottom at 130 mph -> 115 mph, -1/die, prop check on 1-3.
  const ground = boatGroundingCheck({body: "cruiser", waterDepth: 0.25, speed: 130, bottom: "soft", propDamageDie: 3});
  assert.equal(ground.status, "aground");
  assert.equal(ground.speedAfter, 115);
  assert.equal(ground.subsequentDeceleration, 30);
  assert.equal(ground.damagePerDieModifier, -1);
  assert.equal(ground.propDamaged, true);

  // Scraping hard bottom at exact draft.
  const scrape = boatGroundingCheck({body: "speedboat", waterDepth: 0.25, speed: 40, bottom: "hard", hardScrapeDie: 1, propDamageDie: 2});
  assert.equal(scrape.status, "scraping");
  assert.equal(scrape.hazard, 4);
  assert.equal(scrape.takesSideswipe, true);
  assert.equal(scrape.propDamaged, true);

  // Unground roll & salvage cost.
  assert.equal(boatUngroundRoll({body: "cruiser", roll: 9, twoPropellers: true}).freed, true);
  assert.equal(boatUngroundRoll({body: "cruiser", roll: 2, twoPropellers: true}).permanentlyStuck, true);
  assert.deepEqual(boatSalvageCost(14990), {cost: 3000, hours: 1});

  // Flooding intake & thresholds.
  const intake = boatFloodingIntake({
    body: "speedboat",
    breached: {underbody: true, right: true, front: true},
    underbodyDie: 5,
    maneuversTowardRight: 2,
    forwardInches: 1.5
  });
  assert.equal(intake.spacesAdded, 5.5); // 2 underbody + 2 side + 1.5 front
  assert.equal(boatFloodingIntake({body: "speedboat", hydrofoilsRaised: true, breached: {front: true}, forwardInches: 2}).spacesAdded, 0);
  assert.equal(boatFloodingIntake({body: "watercraftLight", breached: {front: true}, forwardInches: 2}).spacesAdded, 0);

  assert.equal(boatFloodingState({waterSpaces: 4, totalSpaces: 20}).stage, "dry");
  assert.deepEqual(boatFloodingState({waterSpaces: 5, totalSpaces: 20}), {
    stage: "quarter", ratio: 0.25, addedWeight: 2500, maneuverPenalty: 2, maneuversBlocked: false, shortOutChance: 2, autoShortOut: false, sunk: false
  });
  assert.equal(boatFloodingState({waterSpaces: 10, totalSpaces: 20}).shortOutChance, 4);
  assert.equal(boatFloodingState({waterSpaces: 15, totalSpaces: 20}).maneuversBlocked, true);
  assert.equal(boatFloodingState({waterSpaces: 20, totalSpaces: 20}).sunk, true);

  assert.equal(bilgePumpRoll(4).pumpedSpaces, 1);
  assert.equal(bilgePumpRoll(5).pumpedSpaces, 0);
  assert.equal(sinkingEscapeRoll({belowDeck: true, roll: 2}).escaped, true);
  assert.equal(sinkingEscapeRoll({belowDeck: true, roll: 3}).escaped, false);
  assert.equal(sinkingEscapeRoll({belowDeck: false, roll: 2}).escaped, false);
  assert.equal(sinkingEscapeRoll({belowDeck: false, roll: 3}).escaped, true);

  assert.equal(halfTopBypass({arc: "rear"}).bypassed, true);
  assert.equal(halfTopBypass({arc: "left", roll: 7}).bypassed, true);
  assert.equal(halfTopBypass({arc: "front", roll: 10}).bypassed, false);
  assert.equal(halfTopBypass({arc: "front", roll: 11}).bypassed, true);
});

test("wakes, sea states, Crash Table 5, torpedoes, blue-green lasers and sonar match Compendium rules", () => {
  assert.equal(boatWakeLength(35), 4);
  assert.equal(boatWakeHazard({crossingWeight: 800, creatorWeight: 7000}), 6);
  assert.equal(boatWakeHazard({crossingWeight: 800, creatorWeight: 7000, lastHalf: true}), 5);
  assert.equal(boatWakeHazard({crossingWeight: 10000, creatorWeight: 2000}), 0);

  assert.deepEqual(SEA_STATE_ORDER, ["calm", "choppy", "rough", "stormy", "majorStorm"]);
  assert.equal(SEA_STATES.majorStorm.fireModifier, -4);
  assert.equal(seaStateCrashModifier("majorStorm", "rowboat"), 6);
  assert.equal(seaStateCrashModifier("majorStorm", "dinghy"), 5);
  assert.equal(seaStateCrashModifier("majorStorm", "speedboat"), 4);
  assert.equal(seaStateCrashModifier("majorStorm", "cruiser"), 2);
  assert.equal(validSeaStateStep("choppy", "rough"), true);
  assert.equal(validSeaStateStep("choppy", "majorStorm"), false);

  // Crash Table 5 (p. 12).
  assert.equal(boatCrashResult({dice: 2, speed: 30, difficulty: 3}).kind, "fishtail");
  assert.equal(boatCrashResult({dice: 5, speed: 40, difficulty: 3}).kind, "minorSwamping");
  assert.equal(boatCrashResult({dice: 7, speed: 40, difficulty: 3}).kind, "minorSwampingFishtail");
  assert.equal(boatCrashResult({dice: 9, speed: 40, difficulty: 3}).kind, "majorSwamping");
  assert.equal(boatCrashResult({dice: 11, speed: 40, difficulty: 3}).kind, "majorSwampingFishtail");
  const capsize = boatCrashResult({dice: 12, speed: 70, difficulty: 4, weightedKeel: true});
  assert.equal(capsize.kind, "capsized");
  assert.equal(capsize.selfRightsTurn, 6);
  assert.equal(capsize.operationalTurn, 7);
  // Spoiler reduces Crash Table roll by 1 at 40+ mph on speedboat or smaller.
  const withSpoiler = boatCrashResult({dice: 6, speed: 40, difficulty: 3, body: "speedboat", spoiler: true});
  assert.equal(withSpoiler.total, 5);
  assert.equal(withSpoiler.kind, "minorSwamping");
  assert.equal(boatCrashResult({dice: 12, speed: 120, difficulty: 4}).kind, "disaster");

  // Torpedoes & blue-green lasers (pp. 78, 80).
  assert.deepEqual(Object.keys(TORPEDO_TYPES), ["miniTorpedo", "standardTorpedo", "heavyTorpedo"]);
  const hvHoming = torpedoSpec("standardTorpedo", {highVelocity: true, homing: true});
  assert.equal(hvHoming.cost, 950); // 300 * 2 + 350
  assert.equal(hvHoming.weight, 120); // 100 * 1.2
  assert.equal(hvHoming.speed, 80);
  const apTorp = torpedoSpec("heavyTorpedo", {armorPiercing: true, wireGuided: true});
  assert.equal(apTorp.cost, 1100); // 600 * 1.5 + 200
  assert.equal(apTorp.damage, "6d6+6");
  assert.equal(apTorp.burst, false);
  assert.equal(apTorp.canDropFromAircraft, false);

  assert.equal(blueGreenLaserCost(8000), 10000);
  assert.throws(() => blueGreenLaserCost(8000, {infrared: true}), /Infrared and X-ray/);
  assert.throws(() => blueGreenLaserCost(15000, {xray: true}), /Infrared and X-ray/);

  // Naval weapon restrictions & sonar (pp. 67-68).
  assert.match(boatWeaponMountError("rowboat", "atg", "front"), /cannot be mounted on a rowboat/);
  assert.match(boatWeaponMountError("speedboat", "atg", "left"), /front or rear/);
  assert.equal(boatWeaponMountError("speedboat", "atg", "front"), "");
  assert.equal(WATER_WEAPON_EFFECTS.spikedropper.effectiveOnWater, false);
  assert.equal(sonarDetectionRange("yacht"), 1000);
  assert.equal(sonarDetectionRange("torpedo"), 20);
  assert.deepEqual(sonarDepthReading(2, 1), {reportedDepth: 1.5, error: -0.5, roll: 1});
  assert.deepEqual(sonarDepthReading(2, 4), {reportedDepth: 2, error: 0, roll: 4});
  assert.deepEqual(sonarDepthReading(2, 6), {reportedDepth: 2.5, error: 0.5, roll: 6});
});
