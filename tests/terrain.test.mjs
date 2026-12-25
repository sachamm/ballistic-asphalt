// SPDX-License-Identifier: GPL-3.0-only
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  regionPolygon,
  pointInPolygon,
  polygonsIntersect,
  polygonsOverlapInterior,
  detectTerrainRegions,
  debrisTireDamage,
  debrisContactResult,
  obstacleContactResult,
  debrisOrObstacleGenerated,
  fixedObstacleImpact,
  ditchCrossingResult,
  waterTravelResult,
  waterManeuverAllowed,
  submergedTireTargeting,
  waterDroppedWeaponEffect,
  deepWaterDropRefusal,
  evaluateTerrainContacts
} from "../module/rules/terrain.mjs";

test("terrain-region geometry handles rectangles, oriented boxes, and concave polygons accurately", () => {
  const rect = regionPolygon({ x: 1, y: 2, width: 3, height: 2 });
  assert.equal(rect.length, 4);
  assert.equal(pointInPolygon({ x: 2, y: 3 }, rect), true);
  assert.equal(pointInPolygon({ x: 1, y: 2 }, rect), true);
  assert.equal(pointInPolygon({ x: 0.5, y: 3 }, rect), false);

  // L-shaped concave polygon: occupies [0..4, 0..1] and [0..1, 1..4], leaving [1..4, 1..4] empty.
  const lShape = regionPolygon({
    points: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 4 },
      { x: 0, y: 4 }
    ]
  });
  assert.equal(pointInPolygon({ x: 2.5, y: 2.5 }, lShape), false);
  assert.equal(pointInPolygon({ x: 0.5, y: 2.5 }, lShape), true);

  const openNotchBox = regionPolygon({ x: 1.5, y: 1.5, width: 1, height: 1 });
  const legOverlapBox = regionPolygon({ x: 0.5, y: 2, width: 1, height: 1 });
  assert.equal(polygonsIntersect(openNotchBox, lShape), false);
  assert.equal(polygonsIntersect(legOverlapBox, lShape), true);

  // Tangent/shared edge counts as closed-boundary intersection, not positive-area interior overlap.
  const leftSquare = regionPolygon({ x: 0, y: 0, width: 1, height: 1 });
  const rightSquare = regionPolygon({ x: 1, y: 0, width: 1, height: 1 });
  assert.equal(polygonsIntersect(leftSquare, rightSquare), true);
  assert.equal(polygonsOverlapInterior(leftSquare, rightSquare), false);
  assert.equal(polygonsOverlapInterior(leftSquare, leftSquare), true);
  assert.equal(polygonsOverlapInterior(legOverlapBox, lShape), true);

  const orientedBox = regionPolygon({ pose: { x: 0, y: 0, rotation: 45 }, length: 1, width: 0.5 });
  assert.equal(orientedBox.length, 4);
  assert.throws(() => regionPolygon({ points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }), /at least 3 points/);
  assert.throws(() => regionPolygon({ x: 0, y: 0, width: 0, height: 1 }), /Region width/);
});

test("detectTerrainRegions detects mid-trace crossings, orders contacts chronologically, and distinguishes start-inside vs entry", () => {
  const regions = [
    { id: "far-water", kind: "water", x: 3, y: -1, width: 2, height: 2, depthFeet: 1 },
    { id: "start-debris", kind: "debris", x: -0.5, y: -0.5, width: 1, height: 1 },
    { id: "mid-ditch", kind: "ditch", x: 1.5, y: -1, width: 0.5, height: 2, widthFeet: 3 },
    { id: "off-track", kind: "obstacle", x: 0, y: 5, width: 1, height: 1 }
  ];
  const path = [
    { x: 0, y: 0, rotation: 90 },
    { x: 4, y: 0, rotation: 90 }
  ];
  const contacts = detectTerrainRegions(path, { length: 1, width: 0.5 }, regions);
  assert.deepEqual(contacts.map(c => c.id), ["start-debris", "mid-ditch", "far-water"]);

  assert.equal(contacts[0].startedInside, true);
  assert.equal(contacts[0].entered, false);
  assert.equal(contacts[0].endedInside, false);

  assert.equal(contacts[1].startedInside, false);
  assert.equal(contacts[1].entered, true);
  assert.equal(contacts[1].endedInside, false);

  assert.equal(contacts[2].startedInside, false);
  assert.equal(contacts[2].entered, true);
  assert.equal(contacts[2].endedInside, true);

  assert.throws(() => detectTerrainRegions([], {}, regions), /at least one pose/);
  assert.throws(
    () => detectTerrainRegions(path, {}, [{ kind: "lava", x: 0, y: 0, width: 1, height: 1 }]),
    /terrain region kind/
  );
});

test("detectTerrainRegions catches brief corner clips between consecutive pose samples", () => {
  const rubbleTriangle = {
    id: "rubble-tip",
    kind: "rubble",
    points: [
      { x: 0.003, y: 0.53 },
      { x: 0.5, y: 1 },
      { x: -0.5, y: 1 }
    ]
  };
  const path = [
    { x: 0, y: 0, rotation: 45 },
    { x: 1, y: 0, rotation: 45 }
  ];
  const contacts = detectTerrainRegions(path, {}, [rubbleTriangle]);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].id, "rubble-tip");
  assert.equal(contacts[0].startedInside, false);
  assert.equal(contacts[0].endedInside, false);
  assert.equal(contacts[0].entered, true);
  assert.equal(contacts[0].entries, 1);
  assert.equal(evaluateTerrainContacts(contacts).rubbleBlocked, true);
});

test("detectTerrainRegions orders earliest contact within a coarse interval even when regions are supplied in reverse order", () => {
  const regions = [
    { id: "late-narrow", kind: "obstacle", x: 7.9, y: -1, width: 0.2, height: 2 },
    { id: "early-long", kind: "water", x: 1, y: -1, width: 11, height: 2, depthFeet: 1 }
  ];
  const path = [
    { x: 0, y: 0, rotation: 90 },
    { x: 10, y: 0, rotation: 90 }
  ];
  const contacts = detectTerrainRegions(path, { length: 1, width: 0.5, step: 10 }, regions);
  assert.deepEqual(contacts.map(c => c.id), ["early-long", "late-narrow"]);
  assert(contacts[0].firstContactIndex < contacts[1].firstContactIndex);
  assert.equal(contacts[0].endedInside, true);
  assert.equal(contacts[1].endedInside, false);
});

test("detectTerrainRegions catches rotating corner arc contact outside the endpoint convex hull", () => {
  // Single 5-degree rotation step around origin: front-right corner arcs through ~(0.27157, -0.48862)
  // at 2.5 deg, bulging outside the chord between 0 deg (0.25, -0.5) and 5 deg (~0.29263, -0.47631).
  const arcTip = {
    id: "arc-rubble",
    kind: "rubble",
    x: 0.27145,
    y: -0.58855,
    width: 0.1,
    height: 0.1
  };
  const path = [
    { x: 0, y: 0, rotation: 0 },
    { x: 0, y: 0, rotation: 5 }
  ];
  const contacts = detectTerrainRegions(path, { length: 1, width: 0.5 }, [arcTip]);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].id, "arc-rubble");
  assert.equal(contacts[0].startedInside, false);
  assert.equal(contacts[0].endedInside, false);
  assert.equal(contacts[0].entered, true);
  assert.equal(evaluateTerrainContacts(contacts).rubbleBlocked, true);
});

test("debris and obstacle contact rules apply 1d6-3 tire damage, D1 vs D3 hazards, and distinct repeat rules", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(debrisTireDamage), [0, 0, 0, 1, 2, 3]);
  assert.throws(() => debrisTireDamage(7), /Die/);

  assert.deepEqual(
    debrisContactResult({ tireRolls: [1, 3, 4, 6] }),
    { triggered: true, hazard: 1, tireDamage: [0, 0, 1, 3] }
  );
  assert.deepEqual(
    debrisContactResult({ tireRolls: [6, 6], startedOnDebris: true }),
    { triggered: false, hazard: 0, tireDamage: [] }
  );
  assert.deepEqual(
    debrisContactResult({ tireRolls: [6, 6], alreadyTriggeredThisPhase: true }),
    { triggered: false, hazard: 0, tireDamage: [] }
  );

  assert.deepEqual(
    obstacleContactResult({ tireRolls: [2, 5, 6, 4] }),
    { triggered: true, hazard: 3, tireDamage: [0, 2, 3, 1] }
  );
  assert.deepEqual(
    obstacleContactResult({ tireRolls: [6], startedOnObstacle: true }),
    { triggered: false, hazard: 0, tireDamage: [] }
  );
});

test("debris and obstacle generation honors damage thresholds, wheel/metal triggers, and placement rules", () => {
  assert.deepEqual(debrisOrObstacleGenerated({ phaseDamage: 9, hitLocation: "left" }), {
    kind: null,
    placement: null,
    triggers: []
  });
  assert.deepEqual(debrisOrObstacleGenerated({ phaseDamage: 10, hitLocation: "left" }), {
    kind: "debris",
    placement: "left",
    triggers: ["damage-10+"]
  });
  assert.deepEqual(debrisOrObstacleGenerated({ phaseDamage: 12, hitLocation: "top" }), {
    kind: "debris",
    placement: "rear",
    triggers: ["damage-10+"]
  });
  assert.deepEqual(debrisOrObstacleGenerated({ phaseDamage: 20, hitLocation: "underbody" }), {
    kind: "obstacle",
    placement: "rear",
    triggers: ["damage-20+"]
  });
  assert.deepEqual(debrisOrObstacleGenerated({ wholeWheelLost: true, hitLocation: "right" }), {
    kind: "obstacle",
    placement: "right",
    triggers: ["whole-wheel-lost"]
  });
  assert.deepEqual(debrisOrObstacleGenerated({ metalArmorLost: 1, hitLocation: "front" }), {
    kind: "obstacle",
    placement: "front",
    triggers: ["metal-armor-lost"]
  });
});

test("fixed obstacle impact caps reciprocal damage at object DP and distinguishes head-on vs sideswipe", () => {
  assert.deepEqual(
    fixedObstacleImpact({ collisionType: "head-on", incomingDamage: 12, objectDp: 20, postBreachSpeed: 30 }),
    {
      collisionType: "head-on",
      vehicleDamage: 12,
      objectDamage: 12,
      remainingDp: 8,
      destroyed: false,
      stopped: true,
      newSpeed: 0
    }
  );
  assert.deepEqual(
    fixedObstacleImpact({ collisionType: "head-on", incomingDamage: 30, objectDp: 20, postBreachSpeed: 25 }),
    {
      collisionType: "head-on",
      vehicleDamage: 20,
      objectDamage: 20,
      remainingDp: 0,
      destroyed: true,
      stopped: false,
      newSpeed: 25
    }
  );
  assert.deepEqual(
    fixedObstacleImpact({ collisionType: "head-on", incomingDamage: 30, objectDp: 20 }),
    {
      collisionType: "head-on",
      vehicleDamage: 20,
      objectDamage: 20,
      remainingDp: 0,
      destroyed: true,
      stopped: false,
      newSpeed: null
    }
  );
  assert.deepEqual(
    fixedObstacleImpact({ collisionType: "sideswipe", incomingDamage: 10, objectDp: 25, postBreachSpeed: 20 }),
    {
      collisionType: "sideswipe",
      vehicleDamage: 10,
      objectDamage: 10,
      remainingDp: 15,
      destroyed: false,
      stopped: false,
      newSpeed: null
    }
  );
});

test("ditch crossing applies width and speed thresholds and flags exact 20 mph on 2-4 ft ditches", () => {
  assert.deepEqual(ditchCrossingResult({ widthFeet: 1.5, speed: 20 }), {
    outcome: "cross",
    hazard: 3,
    impactSpeed: 0,
    stopped: false,
    requiresRamp: false
  });
  assert.deepEqual(ditchCrossingResult({ widthFeet: 1.5, speed: 25 }), {
    outcome: "cross",
    hazard: 1,
    impactSpeed: 0,
    stopped: false,
    requiresRamp: false
  });

  assert.equal(ditchCrossingResult({ widthFeet: 2, speed: 15 }).outcome, "fall-in");
  assert.equal(ditchCrossingResult({ widthFeet: 2, speed: 20 }).outcome, "adjudicate");
  assert.equal(ditchCrossingResult({ widthFeet: 2, speed: 25 }).hazard, 3);
  assert.equal(ditchCrossingResult({ widthFeet: 4, speed: 40 }).hazard, 3);
  assert.equal(ditchCrossingResult({ widthFeet: 4, speed: 45 }).hazard, 1);

  assert.deepEqual(ditchCrossingResult({ widthFeet: 3, speed: 15 }), {
    outcome: "fall-in",
    hazard: 0,
    impactSpeed: 15,
    stopped: true,
    requiresRamp: false
  });
  assert.equal(ditchCrossingResult({ widthFeet: 3, speed: 20 }).outcome, "adjudicate");
  assert.equal(ditchCrossingResult({ widthFeet: 3, speed: 22.5 }).outcome, "adjudicate");
  assert.equal(ditchCrossingResult({ widthFeet: 3, speed: 25 }).hazard, 3);
  assert.equal(ditchCrossingResult({ widthFeet: 3, speed: 40 }).hazard, 3);
  assert.equal(ditchCrossingResult({ widthFeet: 3, speed: 42.5 }).outcome, "adjudicate");
  assert.equal(ditchCrossingResult({ widthFeet: 3, speed: 45 }).hazard, 1);

  assert.deepEqual(ditchCrossingResult({ widthFeet: 6, speed: 50 }), {
    outcome: "requires-ramp-or-traverse",
    hazard: 0,
    impactSpeed: 0,
    stopped: false,
    requiresRamp: true
  });
  assert.equal(ditchCrossingResult({ widthFeet: 6, speed: 50, hasRamp: true }).outcome, "jump-required");
});

test("water travel enforces depth limits, off-road suspension offset, D2 hazard, maneuver cap, tire targeting, and dropped weapons", () => {
  const dry = waterTravelResult({ depthFeet: 0, suspension: "standard" });
  assert.equal(dry.stalled, false);
  assert.equal(dry.hazard, 0);
  assert.equal(dry.speedLossPerTurn, 0);
  assert.equal(dry.maxManeuverDifficulty, Infinity);

  const shallow = waterTravelResult({ depthFeet: 0.5, suspension: "standard" });
  assert.equal(shallow.stalled, false);
  assert.equal(shallow.hazard, 0);
  assert.equal(shallow.speedLossPerTurn, 5);
  assert.equal(shallow.maxManeuverDifficulty, 3);
  assert.equal(shallow.maneuverDifficultyModifier, 0);

  const deepStandard = waterTravelResult({ depthFeet: 1.5, suspension: "standard" });
  assert.equal(deepStandard.stalled, false);
  assert.equal(deepStandard.hazard, 2);
  assert.equal(deepStandard.speedLossPerTurn, 15);

  const stalledStandard = waterTravelResult({ depthFeet: 2, suspension: "standard" });
  assert.equal(stalledStandard.stalled, true);
  assert.equal(stalledStandard.plantDamaged, false);

  const quarterFoot = waterTravelResult({ depthFeet: 0.25, suspension: "standard" });
  // Only whole half feet count (Sacha's ruling, 2026-12-24).
  assert.equal(quarterFoot.speedLossPerTurn, 0);
  assert.equal(quarterFoot.hazard, 0);

  const threeQuarterFoot = waterTravelResult({ depthFeet: 0.75, suspension: "standard" });
  assert.equal(threeQuarterFoot.speedLossPerTurn, 5);
  assert.equal(threeQuarterFoot.hazard, 2);

  const offroadShallow = waterTravelResult({ depthFeet: 1.5, suspension: "offroad" });
  assert.equal(offroadShallow.stalled, false);
  assert.equal(offroadShallow.hazard, 2);
  assert.equal(offroadShallow.speedLossPerTurn, 0);

  const offroadFractional = waterTravelResult({ depthFeet: 1.75, suspension: "offroad" });
  assert.equal(offroadFractional.stalled, false);
  assert.equal(offroadFractional.speedLossPerTurn, 0);

  const offroadDeep = waterTravelResult({ depthFeet: 2.5, suspension: "offroad" });
  assert.equal(offroadDeep.stalled, false);
  assert.equal(offroadDeep.speedLossPerTurn, 10);

  // 2.2 ft is 0.7 ft over 1.5 ft: one whole half foot.
  assert.equal(waterTravelResult({ depthFeet: 2.2, suspension: "offroad" }).speedLossPerTurn, 5);
  assert.equal(waterTravelResult({ depthFeet: 2.99, suspension: "offroad" }).speedLossPerTurn, 10);
  assert.equal(waterTravelResult({ depthFeet: 3, suspension: "offroad" }).speedLossPerTurn, 15);
  // 1.2 ft is two whole half feet; floating-point sums at exact half feet keep their full count.
  assert.equal(waterTravelResult({ depthFeet: 1.2, suspension: "standard" }).speedLossPerTurn, 10);
  assert.equal(waterTravelResult({ depthFeet: 0.49, suspension: "standard" }).speedLossPerTurn, 0);
  // These sums fall just short of a whole half foot in floating point.
  assert.ok(0.3 + 0.3 + 0.3 + 0.1 < 1);
  assert.equal(waterTravelResult({ depthFeet: 0.3 + 0.3 + 0.3 + 0.1, suspension: "standard" }).speedLossPerTurn, 10);
  assert.ok(0.7 + 0.7 + 0.7 + 0.4 < 2.5);
  assert.equal(waterTravelResult({ depthFeet: 0.7 + 0.7 + 0.7 + 0.4, suspension: "offroad" }).speedLossPerTurn, 10);

  const offroadStalled = waterTravelResult({ depthFeet: 3.5, suspension: "offroad" });
  assert.equal(offroadStalled.stalled, true);
  assert.equal(offroadStalled.plantDamaged, false);

  assert.equal(waterManeuverAllowed(3, 1), true);
  assert.equal(waterManeuverAllowed(4, 1), false);
  assert.equal(waterManeuverAllowed(5, 0), true);

  assert.deepEqual(submergedTireTargeting(0.5), { targetable: true, toHitModifier: 0 });
  assert.deepEqual(submergedTireTargeting(0.75), { targetable: true, toHitModifier: -2 });
  assert.deepEqual(submergedTireTargeting(1), { targetable: true, toHitModifier: -2 });
  assert.deepEqual(submergedTireTargeting(1.25), { targetable: false, toHitModifier: null });

  // The field's own area decides (Sacha's ruling, 2026-12-24).
  const dryField = { touches: false, covered: false }, part = { touches: true, covered: false }, whole = { touches: true, covered: true };
  assert.deepEqual(waterDroppedWeaponEffect("oil", dryField), { inWater: false, partial: false, effective: true, hidden: false, dispersed: false });
  assert.deepEqual(waterDroppedWeaponEffect("oil", whole), { inWater: true, partial: false, effective: false, hidden: false, dispersed: false });
  assert.deepEqual(waterDroppedWeaponEffect("oil", part), { inWater: true, partial: true, effective: true, hidden: false, dispersed: false });
  assert.deepEqual(waterDroppedWeaponEffect("burningOil", whole), { inWater: true, partial: false, effective: false, hidden: false, dispersed: true });
  assert.deepEqual(waterDroppedWeaponEffect("burningOil", part), { inWater: true, partial: true, effective: true, hidden: false, dispersed: false });
  for (const kind of ["mine", "improvedMine", "spikes"]) {
    assert.deepEqual(waterDroppedWeaponEffect(kind, whole), { inWater: true, partial: false, effective: true, hidden: true, dispersed: false });
    assert.deepEqual(waterDroppedWeaponEffect(kind, part), { inWater: true, partial: true, effective: true, hidden: false, dispersed: false });
  }
  // Smoke and paint: refused only past the vehicle's own depth limit.
  assert.equal(deepWaterDropRefusal("smoke", 1.5), null);
  assert.match(deepWaterDropRefusal("smoke", 2), /Smoke works only in water the vehicle can drive in; this vehicle is in 2 ft of water \(its limit is 1.5 ft\)/);
  assert.equal(deepWaterDropRefusal("paint", 3, "offroad"), null);
  assert.match(deepWaterDropRefusal("paint", 3.5, "offroad"), /^Paint works only/);
  assert.equal(deepWaterDropRefusal("oil", 5), null);
  assert.equal(deepWaterDropRefusal("smoke", 0), null);
});

test("evaluateTerrainContacts caps debris once per phase while preserving separate checks for multiple obstacles", () => {
  const regions = [
    { id: "debris-1", kind: "debris", x: 1, y: -0.5, width: 0.5, height: 1 },
    { id: "debris-2", kind: "debris", x: 2, y: -0.5, width: 0.5, height: 1 },
    { id: "obs-1", kind: "obstacle", x: 3, y: -0.5, width: 0.5, height: 1 },
    { id: "obs-2", kind: "obstacle", x: 4, y: -0.5, width: 0.5, height: 1 },
    { id: "offroad-end", kind: "offroad", x: 4.5, y: -2, width: 2, height: 4 }
  ];
  const path = [
    { x: 0, y: 0, rotation: 90 },
    { x: 5.5, y: 0, rotation: 90 }
  ];
  const contacts = detectTerrainRegions(path, { length: 1, width: 0.5 }, regions);
  const summary = evaluateTerrainContacts(contacts, { speed: 30, suspension: "standard" });

  assert.equal(summary.debrisTriggered, true);
  assert.equal(summary.debrisHazard, 1);
  assert.deepEqual(summary.obstaclesEntered, [
    { id: "obs-1", hazard: 3, entries: 1 },
    { id: "obs-2", hazard: 3, entries: 1 }
  ]);
  assert.equal(summary.endingSurface, "offroad");
  assert.equal(summary.rubbleBlocked, false);

  const alreadyTriggered = evaluateTerrainContacts(contacts, {
    speed: 30,
    suspension: "standard",
    debrisTriggeredThisPhase: true
  });
  assert.equal(alreadyTriggered.debrisTriggered, false);
  assert.equal(alreadyTriggered.debrisHazard, 0);
  assert.equal(alreadyTriggered.obstaclesEntered.length, 2);
});

test("evaluateTerrainContacts triggers on a distinct debris patch even when starting on another, and aggregates water/ditch/fixed-obstacle contacts", () => {
  const path = [
    { x: 0, y: 0, rotation: 90 },
    { x: 5, y: 0, rotation: 90 }
  ];
  const regions = [
    { id: "start-debris", kind: "debris", x: -0.5, y: -0.5, width: 1, height: 1 },
    { id: "new-debris", kind: "debris", x: 1.5, y: -0.5, width: 0.5, height: 1 },
    { id: "ditch-1", kind: "ditch", x: 2.5, y: -1, width: 0.5, height: 2, widthFeet: 3 },
    { id: "water-1", kind: "water", x: 3.5, y: -1, width: 1, height: 2, depthFeet: 1 },
    { id: "wall-1", kind: "fixedObstacle", x: 4.75, y: -1, width: 0.5, height: 2, dp: 20 }
  ];
  const contacts = detectTerrainRegions(path, { length: 1, width: 0.5 }, regions);
  const summary = evaluateTerrainContacts(contacts, { speed: 30, suspension: "standard" });

  assert.equal(summary.debrisTriggered, true);
  assert.equal(summary.debrisHazard, 1);
  assert.equal(summary.ditchContacts.length, 1);
  assert.equal(summary.ditchContacts[0].id, "ditch-1");
  assert.equal(summary.ditchContacts[0].effect.hazard, 3);
  assert.equal(summary.waterContacts.length, 1);
  assert.equal(summary.waterContacts[0].id, "water-1");
  assert.equal(summary.waterContacts[0].effect.speedLossPerTurn, 10);
  assert.deepEqual(summary.fixedObstaclesContacted, [
    { id: "wall-1", dp: 20, entered: true, startedInside: false, endedInside: true }
  ]);

  // Starting on debris alone without entering a distinct patch does not trigger.
  const startOnly = detectTerrainRegions(path, { length: 1, width: 0.5 }, [regions[0]]);
  const startOnlySummary = evaluateTerrainContacts(startOnly, { speed: 30, suspension: "standard" });
  assert.equal(startOnlySummary.debrisTriggered, false);
  assert.equal(startOnlySummary.debrisHazard, 0);
});

test("evaluateTerrainContacts distinguishes driving through flush boundaries from backing away or sliding parallel", () => {
  const flushRegions = [
    { id: "flush-wall", kind: "fixedObstacle", x: 0.5, y: -1, width: 0.5, height: 2, dp: 20 },
    { id: "flush-rubble", kind: "rubble", x: 0.5, y: -1, width: 0.5, height: 2 },
    { id: "flush-water", kind: "water", x: 0.5, y: -1, width: 0.5, height: 2, depthFeet: 1 },
    { id: "flush-ditch", kind: "ditch", x: 0.5, y: -1, width: 0.5, height: 2, widthFeet: 3 },
    { id: "flush-obstacle", kind: "obstacle", x: 0.5, y: -1, width: 0.5, height: 2 },
    { id: "flush-debris", kind: "debris", x: 0.5, y: -1, width: 0.5, height: 2 }
  ];

  // Vehicle starts flush against x = 0.5 and backs away to x = -1: zero interior overlap, no triggers.
  const backAwayPath = [
    { x: 0, y: 0, rotation: 90 },
    { x: -1, y: 0, rotation: 90 }
  ];
  const backAwayContacts = detectTerrainRegions(backAwayPath, { length: 1, width: 0.5 }, flushRegions);
  assert.deepEqual(backAwayContacts, []);
  const backAwaySummary = evaluateTerrainContacts(backAwayContacts, { speed: 10 });
  assert.deepEqual(backAwaySummary.fixedObstaclesContacted, []);
  assert.equal(backAwaySummary.rubbleBlocked, false);
  assert.deepEqual(backAwaySummary.waterContacts, []);
  assert.deepEqual(backAwaySummary.ditchContacts, []);
  assert.deepEqual(backAwaySummary.obstaclesEntered, []);
  assert.equal(backAwaySummary.debrisTriggered, false);

  // Vehicle starts flush against x = 0.5 and drives forward through to x = 2: all region types register entry.
  const driveThroughPath = [
    { x: 0, y: 0, rotation: 90 },
    { x: 2, y: 0, rotation: 90 }
  ];
  for (const step of [0.05, 10]) {
    const throughContacts = detectTerrainRegions(driveThroughPath, { length: 1, width: 0.5, step }, flushRegions);
    assert.equal(throughContacts.length, flushRegions.length);
    for (const contact of throughContacts) {
      assert.equal(contact.startedInside, false);
      assert.equal(contact.entered, true);
      assert.equal(contact.entries, 1);
    }
    const throughSummary = evaluateTerrainContacts(throughContacts, { speed: 30 });
    assert.deepEqual(throughSummary.fixedObstaclesContacted, [
      { id: "flush-wall", dp: 20, entered: true, startedInside: false, endedInside: false }
    ]);
    assert.equal(throughSummary.rubbleBlocked, true);
    assert.equal(throughSummary.waterContacts.length, 1);
    assert.equal(throughSummary.waterContacts[0].id, "flush-water");
    assert.equal(throughSummary.ditchContacts.length, 1);
    assert.equal(throughSummary.ditchContacts[0].id, "flush-ditch");
    assert.deepEqual(throughSummary.obstaclesEntered, [{ id: "flush-obstacle", hazard: 3, entries: 1 }]);
    assert.equal(throughSummary.debrisTriggered, true);
    assert.equal(throughSummary.debrisHazard, 1);
  }

  // Driving parallel along a shared lane/region boundary (y in [-0.25, 0.25] adjacent to y >= 0.25) never enters.
  const parallelPath = [
    { x: 0, y: 0, rotation: 90 },
    { x: 4, y: 0, rotation: 90 }
  ];
  const adjacentLaneRegions = [
    { id: "side-water", kind: "water", x: 0, y: 0.25, width: 4, height: 1, depthFeet: 1 },
    { id: "side-wall", kind: "fixedObstacle", x: 0, y: -1.25, width: 4, height: 1, dp: 20 }
  ];
  assert.deepEqual(detectTerrainRegions(parallelPath, { length: 1, width: 0.5 }, adjacentLaneRegions), []);

  // Remaining stationary strictly inside rubble reports rubbleBlocked: true.
  const stationaryContacts = detectTerrainRegions([{ x: 0.75, y: 0, rotation: 90 }], { length: 1, width: 0.5 }, [flushRegions[1]]);
  assert.equal(evaluateTerrainContacts(stationaryContacts).rubbleBlocked, true);
});
