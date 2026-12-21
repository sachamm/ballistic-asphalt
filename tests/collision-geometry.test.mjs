// SPDX-License-Identifier: GPL-3.0-only
import { test } from "node:test";
import assert from "node:assert/strict";
import {travelHeadingOf,
  obbContact,
  detectSweptContact,
  classifyImpactFace,
  classifyCollision,
  separateCounters,
  conformCollisionPoses,
  resolveCollisionGeometry
} from "../module/rules/collision-geometry.mjs";
import { collisionResult } from "../module/rules/collision.mjs";

const approx = (actual, expected, tol = 1e-4, message = "") => {
  assert.ok(Math.abs(actual - expected) <= tol, `${message} expected ${expected} ± ${tol}, got ${actual}`);
};

test("obbContact distinguishes separated, flush touching and overlapping counters including rotated and cycle sizes", () => {
  const carA = { pose: { x: 0, y: 0, rotation: 0 }, length: 1, width: 0.5 };

  // Clearly separated
  const farB = { pose: { x: 0, y: -1.5, rotation: 0 }, length: 1, width: 0.5 };
  const sep = obbContact(carA, farB);
  assert.equal(sep.contact, false);
  assert.equal(sep.overlapping, false);
  assert.equal(sep.penetration, 0);
  assert.equal(sep.normal, null);

  // Flush front-to-rear touching at (0, -0.5)
  const flushB = { pose: { x: 0, y: -1, rotation: 0 }, length: 1, width: 0.5 };
  const touch = obbContact(carA, flushB);
  assert.equal(touch.contact, true);
  assert.equal(touch.touching, true);
  assert.equal(touch.overlapping, false);
  approx(touch.penetration, 0, 1e-8);
  approx(touch.normal.x, 0, 1e-8);
  approx(touch.normal.y, -1, 1e-8);
  approx(touch.contactPoint.x, 0, 1e-6);
  approx(touch.contactPoint.y, -0.5, 1e-6);

  // Overlapping by 0.2 inches along north-south axis
  const overlapB = { pose: { x: 0, y: -0.8, rotation: 180 }, length: 1, width: 0.5 };
  const hit = obbContact(carA, overlapB);
  assert.equal(hit.contact, true);
  assert.equal(hit.overlapping, true);
  approx(hit.penetration, 0.2, 1e-6);
  approx(hit.mtv.y, -0.2, 1e-6);

  // Narrow cycle counter (width 0.25) parallel to car (width 0.5): touch at x = 0.25 + 0.125 = 0.375
  const cycleClear = { pose: { x: 0.4, y: 0, rotation: 0 }, length: 1, width: 0.25 };
  assert.equal(obbContact(carA, cycleClear).contact, false);
  const cycleTouch = { pose: { x: 0.375, y: 0, rotation: 0 }, length: 1, width: 0.25 };
  const cycleHit = obbContact(carA, cycleTouch);
  assert.equal(cycleHit.contact, true);
  assert.equal(cycleHit.touching, true);
  approx(cycleHit.contactPoint.x, 0.25, 1e-6);

  // Invalid inputs reject
  assert.throws(() => obbContact({ x: NaN, y: 0, rotation: 0 }, carA), RangeError);
  assert.throws(() => obbContact({ x: 0, y: 0, rotation: 0, length: 0, width: 0.5 }, carA), RangeError);
  assert.throws(() => obbContact(carA, flushB, { epsilon: -1 }), RangeError);
});

test("detectSweptContact finds earliest contact time for stationary, moving and rotating counters", () => {
  // Car A moves north from y=2 to y=0 into stationary Car B at y=0 (centers 1 inch apart at y=1 -> t=0.5)
  const straight = detectSweptContact({
    startA: { x: 0, y: 2, rotation: 0 },
    endA: { x: 0, y: 0, rotation: 0 },
    startB: { x: 0, y: 0, rotation: 0 }
  });
  assert.equal(straight.hit, true);
  assert.equal(straight.initialOverlap, false);
  approx(straight.t, 0.5, 1e-4);
  approx(straight.poseA.y, 1, 1e-4);
  assert.ok(straight.contact.penetration <= 1e-3);

  // Head-on closing: A moves north y=2->0, B moves south y=-2->0; centers 1 inch apart at t=0.75
  const closing = detectSweptContact({
    startA: { x: 0, y: 2, rotation: 0 },
    endA: { x: 0, y: 0, rotation: 0 },
    startB: { x: 0, y: -2, rotation: 180 },
    endB: { x: 0, y: 0, rotation: 180 }
  });
  assert.equal(closing.hit, true);
  approx(closing.t, 0.75, 1e-4);
  approx(closing.poseA.y, 0.5, 1e-4);
  approx(closing.poseB.y, -0.5, 1e-4);

  // Rotating swing into adjacent stationary car
  const swing = detectSweptContact({
    startA: { x: 0, y: 0, rotation: 0 },
    endA: { x: 0, y: 0, rotation: 90 },
    startB: { x: 0.6, y: 0, rotation: 0 }
  });
  assert.equal(swing.hit, true);
  assert.ok(swing.t > 0 && swing.t < 1);

  // Parallel pass with clearance does not hit
  const miss = detectSweptContact({
    startA: { x: 0, y: 2, rotation: 0 },
    endA: { x: 0, y: -2, rotation: 0 },
    startB: { x: 0.75, y: 0, rotation: 0 }
  });
  assert.equal(miss.hit, false);
  assert.equal(miss.t, null);
  assert.equal(miss.contact, null);

  // Initial overlap returns t=0
  const initial = detectSweptContact({
    startA: { x: 0, y: 0.2, rotation: 0 },
    endA: { x: 0, y: -1, rotation: 0 },
    startB: { x: 0, y: 0, rotation: 0 }
  });
  assert.equal(initial.hit, true);
  assert.equal(initial.t, 0);
  assert.equal(initial.initialOverlap, true);

  // Invalid sweep parameters reject
  assert.throws(() => detectSweptContact({
    startA: { x: 0, y: 2, rotation: 0 },
    endA: { x: 0, y: 0, rotation: 0 },
    startB: { x: 0, y: 0, rotation: 0 },
    step: 0
  }), RangeError);
});

test("classifyCollision identifies head-on, rear-end, t-bone, sideswipe and physical reversing facings", () => {
  // Head-on (north vs south)
  const headOn = classifyCollision(
    { x: 0, y: 0, rotation: 0 },
    { x: 0, y: -1, rotation: 180 },
    { speedA: 40, speedB: 30 }
  );
  assert.equal(headOn.type, "head-on");
  assert.equal(headOn.faceA, "front");
  assert.equal(headOn.faceB, "front");
  assert.equal(headOn.opposite, true);
  approx(headOn.relativeHeading, 180, 1e-6);

  // Rear-end (north overtaking north)
  const rearEnd = classifyCollision(
    { x: 0, y: 0, rotation: 0 },
    { x: 0, y: -1, rotation: 0 },
    { speedA: 50, speedB: 20 }
  );
  assert.equal(rearEnd.type, "rear-end");
  assert.equal(rearEnd.faceA, "front");
  assert.equal(rearEnd.faceB, "rear");
  assert.equal(rearEnd.rammer, "A");
  assert.equal(rearEnd.opposite, false);
  approx(rearEnd.relativeHeading, 0, 1e-6);

  // Reversing into a stationary car's front: physical faceA is "rear", travel heading is 180 (opposing B's front)
  const reverseHit = classifyCollision(
    { x: 0, y: -1, rotation: 0 },
    { x: 0, y: 0, rotation: 0 },
    { speedA: -10, speedB: 0 }
  );
  assert.equal(reverseHit.faceA, "rear");
  assert.equal(reverseHit.faceB, "front");
  assert.equal(reverseHit.type, "head-on");

  // T-bone: A heading north hits B heading east on B's right side
  const tBone = classifyCollision(
    { x: 0, y: 0, rotation: 0 },
    { x: 0, y: -0.75, rotation: 90 },
    { speedA: 40, speedB: 20 }
  );
  assert.equal(tBone.type, "t-bone");
  assert.equal(tBone.faceA, "front");
  assert.equal(tBone.faceB, "right");
  assert.equal(tBone.rammer, "A");
  approx(tBone.relativeHeading, 90, 1e-6);

  // T-bone with B as rammer: B heading west hits A heading north on A's right side
  const tBoneB = classifyCollision(
    { x: 0, y: 0, rotation: 0 },
    { x: 0.75, y: 0, rotation: 270 },
    { speedA: 20, speedB: 40 }
  );
  assert.equal(tBoneB.type, "t-bone");
  assert.equal(tBoneB.faceA, "right");
  assert.equal(tBoneB.faceB, "front");
  assert.equal(tBoneB.rammer, "B");

  // Sideswipe same direction
  const swipeSame = classifyCollision(
    { x: 0, y: 0, rotation: 0 },
    { x: 0.5, y: 0, rotation: 0 },
    { speedA: 50, speedB: 40 }
  );
  assert.equal(swipeSame.type, "sideswipe");
  assert.equal(swipeSame.faceA, "right");
  assert.equal(swipeSame.faceB, "left");
  assert.equal(swipeSame.opposite, false);

  // Sideswipe opposite direction
  const swipeOpp = classifyCollision(
    { x: 0, y: 0, rotation: 0 },
    { x: 0.5, y: 0, rotation: 180 },
    { speedA: 50, speedB: 40 }
  );
  assert.equal(swipeOpp.type, "sideswipe");
  assert.equal(swipeOpp.faceA, "right");
  assert.equal(swipeOpp.faceB, "right");
  assert.equal(swipeOpp.opposite, true);

  // Explicit classifyImpactFace corner tie-breaking via outward normal
  assert.equal(classifyImpactFace({ x: 0, y: 0, rotation: 0 }, { x: 0.25, y: -0.5 }, { x: 0, y: -1 }), "front");
  assert.equal(classifyImpactFace({ x: 0, y: 0, rotation: 0 }, { x: 0.25, y: -0.5 }, { x: 1, y: 0 }), "right");

  // Rejects separated counters
  assert.throws(() => classifyCollision({ x: 0, y: 0, rotation: 0 }, { x: 0, y: -3, rotation: 180 }), RangeError);
});

test("separateCounters respects share weighting and optional clearance", () => {
  const a = { x: 0, y: 0, rotation: 0 };
  const b = { x: 0, y: -0.8, rotation: 180 };

  const sym = separateCounters(a, b, { shareA: 0.5 });
  approx(sym.distance, 0.2, 1e-6);
  approx(sym.poseA.y, 0.1, 1e-6);
  approx(sym.poseB.y, -0.9, 1e-6);
  assert.equal(obbContact(sym.poseA, sym.poseB).overlapping, false);

  const moverOnly = separateCounters(a, b, { shareA: 1, clearance: 0.05 });
  approx(moverOnly.poseA.y, 0.25, 1e-6);
  approx(moverOnly.poseB.y, -0.8, 1e-6);
  assert.equal(obbContact(moverOnly.poseA, moverOnly.poseB).contact, false);
});

test("conformCollisionPoses produces non-overlapping separation and deflection for every collision type", () => {
  // Head-on where A has higher post-collision speed: pushes B north along A's travel heading
  const headOn = conformCollisionPoses(
    { x: 0, y: 0, rotation: 0 },
    { x: 0, y: -0.9, rotation: 180 },
    { speedA: 50, speedB: 20, finalSpeedA: 25, finalSpeedB: 0, pushDistance: 0.5, followThrough: true }
  );
  assert.equal(headOn.type, "head-on");
  assert.equal(headOn.deflection.pushed, "B");
  assert.equal(headOn.contact.overlapping, false);
  approx(headOn.poseB.y, -1.45, 1e-5);
  approx(headOn.poseA.y, -0.45, 1e-5);

  // Rear-end pushes struck vehicle B forward
  const rearEnd = conformCollisionPoses(
    { x: 0, y: 0, rotation: 0 },
    { x: 0, y: -0.9, rotation: 0 },
    { speedA: 60, speedB: 20, pushDistance: 0.5 }
  );
  assert.equal(rearEnd.type, "rear-end");
  assert.equal(rearEnd.deflection.pushed, "B");
  assert.equal(rearEnd.contact.overlapping, false);
  assert.ok(rearEnd.poseB.y < -1.3);

  // T-bone off-center hits report opposite leverArm and yawDirection signs, and deflection rotation stays non-overlapping
  const tBoneForward = conformCollisionPoses(
    { x: 0.3, y: 0, rotation: 0 },
    { x: 0, y: -0.75, rotation: 90 },
    { speedA: 40, speedB: 20, pushDistance: 0.25, deflectionAngle: -30 }
  );
  assert.equal(tBoneForward.type, "t-bone");
  assert.equal(tBoneForward.deflection.pushed, "B");
  assert.ok(tBoneForward.deflection.leverArm > 0, "hitting east-facing car at x=+0.3 hits forward of center");
  assert.equal(tBoneForward.deflection.yawDirection, -1, "northward push forward of center on east-facing car yaws counter-clockwise");
  assert.equal(tBoneForward.contact.overlapping, false);

  const tBoneAft = conformCollisionPoses(
    { x: -0.3, y: 0, rotation: 0 },
    { x: 0, y: -0.75, rotation: 90 },
    { speedA: 40, speedB: 20, pushDistance: 0.25, deflectionAngle: 30 }
  );
  assert.ok(tBoneAft.deflection.leverArm < 0, "hitting east-facing car at x=-0.3 hits aft of center");
  assert.equal(tBoneAft.deflection.yawDirection, 1, "northward push aft of center on east-facing car yaws clockwise");
  assert.equal(tBoneAft.contact.overlapping, false);

  // Centered T-bone has zero lever arm and yaw direction
  const tBoneCenter = conformCollisionPoses(
    { x: 0, y: 0, rotation: 0 },
    { x: 0, y: -0.75, rotation: 90 },
    { speedA: 40, speedB: 20 }
  );
  approx(tBoneCenter.deflection.leverArm, 0, 1e-6);
  assert.equal(tBoneCenter.deflection.yawDirection, 0);
  assert.equal(tBoneCenter.contact.overlapping, false);

  // Sideswipe pushes both vehicles laterally apart without overlapping
  const sideswipe = conformCollisionPoses(
    { x: 0, y: 0, rotation: 0 },
    { x: 0.45, y: 0, rotation: 0 },
    { speedA: 40, speedB: 30, pushDistance: 0.2 }
  );
  assert.equal(sideswipe.type, "sideswipe");
  assert.equal(sideswipe.deflection.pushed, "both");
  assert.equal(sideswipe.contact.contact, false);
  assert.ok(sideswipe.poseB.x - sideswipe.poseA.x >= 0.7 - 1e-6);
});

test("resolveCollisionGeometry composes swept contact, classification, collisionResult compatibility and conforming poses", () => {
  // Car A drives north from y=2 to y=-1 into eastbound Car B crossing at y=0
  const resolved = resolveCollisionGeometry({
    startA: { x: 0, y: 2, rotation: 0 },
    endA: { x: 0, y: -1, rotation: 0 },
    startB: { x: -1, y: 0, rotation: 90 },
    endB: { x: 1, y: 0, rotation: 90 },
    speedA: 40,
    speedB: 20,
    pushDistance: 0.25,
    clearance: 0.02
  });

  assert.equal(resolved.hit, true);
  assert.ok(resolved.t > 0 && resolved.t < 1);
  assert.equal(resolved.classification.type, "t-bone");
  assert.equal(resolved.classification.faceA, "front");
  assert.equal(resolved.classification.faceB, "right");
  assert.equal(resolved.classification.rammer, "A");
  assert.equal(resolved.conforming.contact.contact, false);

  // Verify classification feeds cleanly into collisionResult without error
  const outcome = collisionResult({
    type: resolved.classification.type,
    speedA: 40,
    speedB: 20,
    weightA: 4000,
    weightB: 4000,
    opposite: resolved.classification.opposite,
    damageRoll: 5
  });
  assert.equal(outcome.speed, 40);
  assert.ok(outcome.damageB > 0);

  // Non-colliding paths return hit: false and end poses
  const miss = resolveCollisionGeometry({
    startA: { x: 0, y: 2, rotation: 0 },
    endA: { x: 0, y: 1, rotation: 0 },
    startB: { x: 2, y: 0, rotation: 90 },
    endB: { x: 3, y: 0, rotation: 90 }
  });
  assert.equal(miss.hit, false);
  assert.equal(miss.classification, null);
  assert.deepEqual(miss.poseA, { x: 0, y: 1, rotation: 0 });
  assert.deepEqual(miss.poseB, { x: 3, y: 0, rotation: 90 });
});

test("oblique 45-degree contact and stationary-target default separation stay deterministic and non-overlapping", () => {
  // Oblique T-bone: A moving north (rot=0) strikes the right side of B angled 45 degrees northeast
  const oblique = resolveCollisionGeometry({
    startA: { x: 0, y: 1.5, rotation: 0 },
    endA: { x: 0, y: -0.5, rotation: 0 },
    startB: { x: -0.2, y: 0, rotation: 45 },
    speedA: 40,
    speedB: 0,
    pushDistance: 0.25
  });
  assert.equal(oblique.hit, true);
  assert.equal(oblique.classification.type, "t-bone");
  assert.equal(oblique.classification.faceA, "front");
  assert.equal(oblique.classification.faceB, "right");
  approx(oblique.classification.relativeHeading, 45, 1e-6);
  assert.equal(oblique.conforming.contact.overlapping, false);

  // Stationary target B (speedB=0) keeps its pre-push contact position during overlap separation (shareA defaults to 1)
  const stationary = conformCollisionPoses(
    { x: 0, y: 0, rotation: 0 },
    { x: 0, y: -0.8, rotation: 0 },
    { speedA: 30, speedB: 0, pushDistance: 0 }
  );
  approx(stationary.separation.dxB, 0, 1e-8);
  approx(stationary.separation.dyB, 0, 1e-8);
  approx(stationary.poseA.y, 0.2, 1e-6);
  approx(stationary.poseB.y, -0.8, 1e-6);
  assert.equal(stationary.contact.overlapping, false);
});

test("detectSweptContact catches brief grazing contacts between coarse samples for non-rotating and rotating paths", () => {
  // Non-rotating grazing contact: overlaps only for 0.4 < t < 0.45, entirely between 1/3 and 2/3 samples
  const grazing = detectSweptContact({
    startA: { x: 0.455, y: -1.04, rotation: 0 },
    endA: { x: 0.555, y: -0.94, rotation: 0 },
    startB: { x: 0, y: 0, rotation: 0 }
  });
  assert.equal(grazing.hit, true);
  assert.equal(grazing.initialOverlap, false);
  approx(grazing.t, 0.4, 1e-4);
  assert.equal(grazing.contact.contact, true);

  const resolved = resolveCollisionGeometry({
    startA: { x: 0.455, y: -1.04, rotation: 0 },
    endA: { x: 0.555, y: -0.94, rotation: 0 },
    startB: { x: 0, y: 0, rotation: 0 },
    speedA: 20,
    speedB: 0
  });
  assert.equal(resolved.hit, true);
  assert.ok(resolved.classification !== null);
  assert.equal(resolved.conforming.contact.overlapping, false);

  // Rotating grazing contact: corner sweeps briefly across B's corner during a fast 90-degree turn
  const rotatingGraze = detectSweptContact({
    startA: { x: 0.805, y: 0, rotation: 0 },
    endA: { x: 0.805, y: 0, rotation: 90 },
    startB: { x: 0, y: 0, rotation: 0 }
  });
  // Max reach of A's rear-left corner toward x=0 is at rotation ~63.435 deg (radius = sqrt(0.5^2 + 0.25^2) ≈ 0.5590),
  // so 0.805 - 0.5590 = 0.246 < 0.25 (B's right edge) -> brief corner clip near t ≈ 0.65..0.75, clear at t=0 and t=1.
  assert.equal(obbContact({ x: 0.805, y: 0, rotation: 0 }, { x: 0, y: 0, rotation: 0 }).contact, false);
  assert.equal(obbContact({ x: 0.805, y: 0, rotation: 90 }, { x: 0, y: 0, rotation: 0 }).contact, false);
  assert.equal(rotatingGraze.hit, true);
  assert.ok(rotatingGraze.t > 0.5 && rotatingGraze.t < 0.85);
  assert.equal(rotatingGraze.contact.contact, true);
});

test("explicit travelHeading overrides leading/trailing face classification and conforming push direction", () => {
  const carA = { x: 0, y: -1, rotation: 0 };
  const carB = { x: 0, y: 0, rotation: 0 };

  const positiveSpeedOverride = classifyCollision(carA, carB, {
    speedA: 10,
    travelHeadingA: 180,
    speedB: 0
  });
  const negativeSpeedEquivalent = classifyCollision(carA, carB, {
    speedA: -10,
    travelHeadingA: 180,
    speedB: 0
  });

  assert.equal(positiveSpeedOverride.type, "head-on");
  assert.equal(positiveSpeedOverride.faceA, "rear");
  assert.equal(positiveSpeedOverride.faceB, "front");
  assert.equal(positiveSpeedOverride.rammer, null);
  assert.equal(positiveSpeedOverride.type, negativeSpeedEquivalent.type);
  assert.equal(positiveSpeedOverride.rammer, negativeSpeedEquivalent.rammer);

  const conformed = conformCollisionPoses(carA, carB, {
    speedA: 10,
    travelHeadingA: 180,
    speedB: 0,
    pushDistance: 0.5
  });
  assert.equal(conformed.type, "head-on");
  assert.equal(conformed.deflection.pushed, "B");
  approx(conformed.poseB.y, 0.5, 1e-6);
  approx(conformed.poseA.y, -1, 1e-6);
  assert.equal(conformed.contact.overlapping, false);
});

test("detectSweptContact resolves nearly-parallel and shared-translation rotating paths without exhausting advancement", () => {
  // Codex finding 1: nearly parallel sliding path with tiny rotation and overlapping endpoint
  const sliding = detectSweptContact({
    startA: { x: 0.5001, y: 0.5, rotation: 0 },
    endA: { x: 0.4999, y: -0.5, rotation: 0.001 },
    startB: { x: 0, y: 0, rotation: 0 }
  });
  assert.equal(sliding.hit, true);
  assert.ok(sliding.t > 0 && sliding.t <= 1);
  assert.equal(sliding.contact.contact, true);

  // smm-auto-review finding: shared translation with tiny rotation overlapping by t = 0.5
  const sharedTranslation = detectSweptContact({
    startA: { x: 0.5001, y: 0, rotation: 0 },
    endA: { x: 1.5001, y: 0, rotation: 0.1 },
    startB: { x: 0, y: 0, rotation: 0 },
    endB: { x: 1, y: 0, rotation: 0 }
  });
  assert.equal(sharedTranslation.hit, true);
  assert.ok(sharedTranslation.t > 0 && sharedTranslation.t <= 0.5 + 1e-4);
  assert.equal(sharedTranslation.contact.contact, true);
});

test("contact point estimation and collision classification are invariant to counter argument order", () => {
  const carA = { x: -1, y: -0.29903875, rotation: 330 };
  const carB = { x: 0, y: 0, rotation: 300 };

  const contactAB = obbContact(carA, carB);
  const contactBA = obbContact(carB, carA);
  assert.equal(contactAB.contact, true);
  assert.equal(contactBA.contact, true);
  approx(contactAB.contactPoint.x, contactBA.contactPoint.x, 1e-12);
  approx(contactAB.contactPoint.y, contactBA.contactPoint.y, 1e-12);

  const forward = classifyCollision(carA, carB, { speedA: 20, speedB: 0 });
  const swapped = classifyCollision(carB, carA, { speedA: 0, speedB: 20 });
  assert.equal(forward.type, swapped.type);
  assert.equal(forward.faceA, swapped.faceB);
  assert.equal(forward.faceB, swapped.faceA);
  assert.equal(
    forward.rammer,
    swapped.rammer === "A" ? "B" : swapped.rammer === "B" ? "A" : null
  );
});

test("conformCollisionPoses computes T-bone leverArm and yawDirection from original impact geometry independent of clearance", () => {
  const carA = { x: 0.243, y: 0.86, rotation: 0 };
  const carB = { x: 0, y: 0, rotation: 45 };

  const flush = conformCollisionPoses(carA, carB, { speedA: 40, speedB: 20, clearance: 0 });
  const cleared = conformCollisionPoses(carA, carB, { speedA: 40, speedB: 20, clearance: 0.05 });
  const shiftedShare = conformCollisionPoses(carA, carB, { speedA: 40, speedB: 20, shareA: 0, clearance: 0.1 });

  assert.equal(flush.type, "t-bone");
  assert.equal(cleared.deflection.yawDirection, flush.deflection.yawDirection);
  assert.equal(shiftedShare.deflection.yawDirection, flush.deflection.yawDirection);
  approx(cleared.deflection.leverArm, flush.deflection.leverArm, 1e-12);
  approx(shiftedShare.deflection.leverArm, flush.deflection.leverArm, 1e-12);
  assert.equal(cleared.contact.contact, false);
  assert.equal(shiftedShare.contact.contact, false);
});

test("exact corner contact resolves equal SAT axes and conforming push independently of argument order", () => {
  const carA = { x: 0, y: 0, rotation: 0 };
  const carB = { x: 0.75, y: -0.75, rotation: 90 };

  const contactAB = obbContact(carA, carB);
  const contactBA = obbContact(carB, carA);
  assert.equal(contactAB.contact, true);
  assert.equal(contactBA.contact, true);
  approx(contactAB.normal.x, -contactBA.normal.x, 1e-12);
  approx(contactAB.normal.y, -contactBA.normal.y, 1e-12);

  const classAB = classifyCollision(carA, carB, { speedA: 40, speedB: 20 });
  const classBA = classifyCollision(carB, carA, { speedA: 20, speedB: 40 });
  assert.equal(classAB.type, classBA.type);
  assert.equal(classAB.faceA, classBA.faceB);
  assert.equal(classAB.faceB, classBA.faceA);
  assert.equal(classAB.rammer, "A");
  assert.equal(classBA.rammer, "B");

  const conformAB = conformCollisionPoses(carA, carB, { speedA: 40, speedB: 20, pushDistance: 0.5 });
  const conformBA = conformCollisionPoses(carB, carA, { speedA: 20, speedB: 40, pushDistance: 0.5 });
  assert.equal(conformAB.deflection.pushed, "B");
  assert.equal(conformBA.deflection.pushed, "A");
  approx(conformAB.deflection.axis.x, conformBA.deflection.axis.x, 1e-12);
  approx(conformAB.deflection.axis.y, conformBA.deflection.axis.y, 1e-12);
  approx(conformAB.poseA.x, conformBA.poseB.x, 1e-12);
  approx(conformAB.poseA.y, conformBA.poseB.y, 1e-12);
  approx(conformAB.poseB.x, conformBA.poseA.x, 1e-12);
  approx(conformAB.poseB.y, conformBA.poseA.y, 1e-12);
});

test("oblique T-bone near front of a longer counter preserves northward pushAxis and CCW yawDirection across clearance/share", () => {
  const carA = { pose: { x: 1.16, y: -0.035, rotation: 0 }, length: 1, width: 0.5 };
  const busB = { pose: { x: 0, y: 0, rotation: 46 }, length: 2.1, width: 0.5 };

  const base = conformCollisionPoses(carA, busB, { speedA: 40, speedB: 20, pushDistance: 0.5 });
  const cleared = conformCollisionPoses(carA, busB, { speedA: 40, speedB: 20, pushDistance: 0.5, clearance: 0.05 });
  const shiftedShare = conformCollisionPoses(carA, busB, { speedA: 40, speedB: 20, pushDistance: 0.5, shareA: 0, clearance: 0.1 });

  assert.equal(base.type, "t-bone");
  assert.equal(base.faceA, "front");
  assert.equal(base.faceB, "right");
  assert.equal(base.rammer, "A");
  assert.equal(base.deflection.pushed, "B");
  approx(base.deflection.axis.x, 0, 1e-12);
  approx(base.deflection.axis.y, -1, 1e-12);
  assert.ok(base.poseB.y < -0.4, "struck longer counter must be pushed north, not south");
  assert.equal(base.deflection.yawDirection, -1);
  assert.equal(cleared.deflection.yawDirection, -1);
  assert.equal(shiftedShare.deflection.yawDirection, -1);
  approx(cleared.deflection.axis.y, -1, 1e-12);
  approx(shiftedShare.deflection.axis.y, -1, 1e-12);
  assert.equal(base.contact.overlapping, false);
  assert.equal(cleared.contact.contact, false);
  assert.equal(shiftedShare.contact.contact, false);

  // P3 hardening: separateCounters normalizes -0 to +0, and classifyImpactFace validates outwardNormal
  const zeroShare = separateCounters(
    { x: 0, y: 0, rotation: 0 },
    { x: 0, y: -0.8, rotation: 180 },
    { shareA: 0 }
  );
  assert.ok(Object.is(zeroShare.dxA, 0));
  assert.ok(Object.is(zeroShare.dyA, 0));
  assert.throws(() => classifyImpactFace({ x: 0, y: 0, rotation: 0 }, { x: 0.25, y: -0.5 }, { x: NaN, y: 0 }), RangeError);
});

test("trailing-to-trailing rear-end fallback and symmetric impactAngle are invariant to argument order", () => {
  const carA = { x: 0, y: 0, rotation: 0 };
  const carB = { x: 0.7, y: 0.7, rotation: 90 };

  const forward = classifyCollision(carA, carB, { speedA: 40, speedB: 0 });
  const swapped = classifyCollision(carB, carA, { speedA: 0, speedB: 40 });
  assert.equal(forward.type, "rear-end");
  assert.equal(swapped.type, "rear-end");
  assert.equal(forward.faceA, "rear");
  assert.equal(forward.faceB, "rear");
  assert.equal(forward.rammer, "A");
  assert.equal(swapped.rammer, "B");

  const tied = classifyCollision(carA, carB, { speedA: 30, speedB: 30 });
  assert.equal(tied.rammer, null);

  // Oblique head-on (rammer === null) produces identical impactAngle regardless of argument order
  const obliqueA = { x: 0, y: 0, rotation: 0 };
  const obliqueB = { x: 0.1, y: -0.95, rotation: 150 };
  const headAB = classifyCollision(obliqueA, obliqueB, { speedA: 40, speedB: 30 });
  const headBA = classifyCollision(obliqueB, obliqueA, { speedA: 30, speedB: 40 });
  assert.equal(headAB.type, "head-on");
  assert.equal(headAB.rammer, null);
  assert.equal(headBA.rammer, null);
  approx(headAB.impactAngle, headBA.impactAngle, 1e-12);
});

test("a counter travels along its facing, or opposite it when reversing, with angles wrapped",()=>{
  for(const [rotation,speed,heading] of [[90,20,90],[90,-20,270],[300,-5,120],[180,-40,0],[45,0,45]])
    assert.equal(travelHeadingOf({x:0,y:0,rotation},speed),heading,`${rotation}° at ${speed} mph`);
});
