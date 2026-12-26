// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {
  FOAM_GRENADE,
  RIDER_KINDS,
  STRUCTURAL_BLAST_PAYLOADS,
  foamGrenadeEffect,
  riderExposureProfile,
  exposedRiderGrenadeEffect,
  buildingGrenadeInteraction,
  destructibleObjectGrenadeDamage
} from "../module/rules/grenade-interactions.mjs";

test("foam grenade area suppression extinguishes fire in a 1-inch square only on a 1 within half an inch", () => {
  assert.equal(FOAM_GRENADE.fireRadius, 0.5);
  assert.equal(FOAM_GRENADE.areaSize, 1);
  assert.equal(FOAM_GRENADE.extinguishThreshold, 1);

  assert.deepEqual(
    foamGrenadeEffect({mode: "area", distance: 0.5, firePresent: true, roll: null}),
    {status: "needs-roll", mode: "area", areaSize: 1, formula: "1d6"}
  );

  const extinguished = foamGrenadeEffect({mode: "area", distance: 0.5, firePresent: true, roll: 1});
  assert.equal(extinguished.status, "resolved");
  assert.equal(extinguished.extinguished, true);
  assert.equal(extinguished.scope, "area");
  assert.equal(extinguished.suppressesBurningOil, true);
  assert.equal(extinguished.areaSize, 1);
  assert.equal(extinguished.painted, false);
  assert.equal(extinguished.roll, 1);

  const rollTwoFails = foamGrenadeEffect({mode: "area", distance: 0.5, firePresent: true, roll: 2});
  assert.equal(rollTwoFails.status, "resolved");
  assert.equal(rollTwoFails.extinguished, false);
  assert.equal(rollTwoFails.scope, "none");
  assert.equal(rollTwoFails.suppressesBurningOil, false);
  assert.equal(rollTwoFails.roll, 2);
});

test("foam grenade interior suppression only affects that vehicle on a 1 and requires direct interior reach", () => {
  const success = foamGrenadeEffect({mode: "interior", distance: 0, firePresent: true, roll: 1});
  assert.equal(success.extinguished, true);
  assert.equal(success.scope, "vehicle-interior");
  assert.equal(success.areaSize, 0);
  assert.equal(success.suppressesBurningOil, false);

  const interiorRollTwoFails = foamGrenadeEffect({mode: "interior", distance: 0, firePresent: true, roll: 2});
  assert.equal(interiorRollTwoFails.extinguished, false);
  assert.equal(interiorRollTwoFails.scope, "none");
  assert.equal(interiorRollTwoFails.roll, 2);

  const outOfVehicle = foamGrenadeEffect({mode: "interior", distance: 0.25, firePresent: true, roll: 1});
  assert.equal(outOfVehicle.extinguished, false);
  assert.equal(outOfVehicle.scope, "none");
  assert.equal(outOfVehicle.roll, null);

  const outOfAreaReach = foamGrenadeEffect({mode: "area", distance: 0.6, firePresent: true, roll: null});
  assert.equal(outOfAreaReach.status, "resolved");
  assert.equal(outOfAreaReach.extinguished, false);
  assert.equal(outOfAreaReach.roll, null);
});

test("foam grenade offensive use blocks visibility like paint within reach", () => {
  const hit = foamGrenadeEffect({mode: "offensive", distance: 0.5});
  assert.equal(hit.status, "resolved");
  assert.equal(hit.painted, true);
  assert.equal(hit.visibilityPenalty, -2);
  assert.equal(hit.visibilityTurns, 3);
  assert.equal(hit.extinguished, false);

  const miss = foamGrenadeEffect({mode: "offensive", distance: 0.75});
  assert.equal(miss.painted, false);
  assert.equal(miss.visibilityPenalty, 0);
  assert.equal(miss.visibilityTurns, 0);
});

test("exposed cycle and open-top riders take blast and needle damage while enclosed occupants are shielded", () => {
  assert.deepEqual(RIDER_KINDS, ["cycle", "openTop", "enclosedBreached", "enclosedIntact"]);

  const cycleNeedlesPrompt = exposedRiderGrenadeEffect({payload: "needles", riderKind: "cycle", distance: 1.5});
  assert.deepEqual(cycleNeedlesPrompt, {status: "needs-roll", payload: "needles", riderKind: "cycle", formula: "1d6"});

  const cycleNeedles = exposedRiderGrenadeEffect({payload: "needles", riderKind: "cycle", distance: 1.5, roll: 5});
  assert.equal(cycleNeedles.status, "resolved");
  assert.equal(cycleNeedles.damage, 5);
  assert.equal(cycleNeedles.roll, 5);

  const openTopThermal = exposedRiderGrenadeEffect({payload: "thermal", riderKind: "openTop", distance: 0.5, roll: 4});
  assert.equal(openTopThermal.damage, 4);
  assert.equal(openTopThermal.fireModifier, 2);
  assert.equal(openTopThermal.burnDuration, 1);

  for(const payload of ["fragmentation","thermal","smokeFire"]){
    assert.equal(exposedRiderGrenadeEffect({payload,riderKind:"cycle",distance:0.25,roll:5}).damage,0);
  }
  const coveredCycle = exposedRiderGrenadeEffect({payload: "fragmentation", riderKind: "cycle", distance: 1, cover: "solid", roll: 6});
  assert.equal(coveredCycle.damage, 0);
  assert.equal(coveredCycle.roll, null);

  const intactOccupant = exposedRiderGrenadeEffect({payload: "fragmentation", riderKind: "enclosedIntact", distance: 0.25, roll: 6});
  assert.equal(intactOccupant.damage, 0);
  assert.equal(intactOccupant.roll, null);
});

test("exposed riders and breached occupants resolve concussion, flash, and irritant clouds deterministically", () => {
  const cycleConcussionNeedsRoll = exposedRiderGrenadeEffect({payload: "concussion", riderKind: "cycle", distance: 1});
  assert.deepEqual(cycleConcussionNeedsRoll, {
    status: "needs-roll",
    payload: "concussion",
    riderKind: "cycle",
    incomingDamage: 1,
    formula: "1d6"
  });

  const cycleConcussion = exposedRiderGrenadeEffect({payload: "concussion", riderKind: "cycle", distance: 1, roll: 4, phaseOffset: 1});
  assert.equal(cycleConcussion.damage, 1);
  assert.equal(cycleConcussion.effects.unconscious, 51);
  assert.equal(cycleConcussion.effects.stunned, 651);

  const breachedConcussion = exposedRiderGrenadeEffect({payload: "concussion", riderKind: "enclosedBreached", distance: 0.5, roll: 2});
  assert.equal(breachedConcussion.damage, 0);
  assert.equal(breachedConcussion.effects.unconscious, 0);
  assert.equal(breachedConcussion.effects.stunned, 150);

  const intactConcussion = exposedRiderGrenadeEffect({payload: "concussion", riderKind: "enclosedIntact", distance: 0.5});
  assert.equal(intactConcussion.status, "resolved");
  assert.equal(intactConcussion.damage, 0);
  assert.equal(intactConcussion.effects.stunned, 0);

  const openTopFlash = exposedRiderGrenadeEffect({payload: "flash", riderKind: "openTop", distance: 2, night: true, goggles: true});
  assert.equal(openTopFlash.effects.blind, 10);

  const obscuredFlash = exposedRiderGrenadeEffect({
    payload: "flash",
    riderKind: "openTop",
    distance: 1,
    night: true,
    goggles: true,
    smokeOrPaint: "blocked"
  });
  assert.equal(obscuredFlash.effects.blind, 0);

  const breachedGas = exposedRiderGrenadeEffect({
    payload: "irritant",
    riderKind: "enclosedBreached",
    distance: 0.5,
    roll: 3,
    phase: 2,
    currentEffects: {gasMild: 19}
  });
  // Sacha (2026-12-24, Q4): people inside cars are safe from tear gas, breached armor or not.
  assert.equal(breachedGas.effects.gasSevere, 0);
  assert.equal(breachedGas.effects.gasMild, 19);

  const maskedGas = exposedRiderGrenadeEffect({
    payload: "irritant",
    riderKind: "cycle",
    distance: 0.25,
    gasProtected: true
  });
  assert.equal(maskedGas.status, "resolved");
  assert.equal(maskedGas.effects.gasSevere, 0);
  assert.equal(maskedGas.roll, null);

  assert.equal(riderExposureProfile("enclosedIntact").concussionCover, "intactVehicle");
  assert.equal(riderExposureProfile("enclosedBreached").concussionCover, "opening");
});

test("building grenade interactions require a single hit meeting wall DP and collapse dice when collapsing", () => {
  assert.deepEqual(STRUCTURAL_BLAST_PAYLOADS, ["fragmentation","thermal","smokeFire","closeDefense"]);

  assert.deepEqual(
    buildingGrenadeInteraction({payload: "fragmentation", distance: 0.5, wallDp: 5}),
    {status: "needs-roll", payload: "fragmentation", formula: "1d6"}
  );

  // Sub-DP hit does not accumulate toward a breach.
  const insufficient = buildingGrenadeInteraction({payload: "fragmentation", distance: 0.5, wallDp: 5, breaches: 0, collapseAt: 2, roll: 4});
  assert.equal(insufficient.damage, 4);
  assert.equal(insufficient.breached, false);
  assert.equal(insufficient.breachesAfter, 0);
  assert.equal(insufficient.coverBefore, "solid");
  assert.equal(insufficient.coverAfter, "solid");
  assert.equal(insufficient.coverLost, false);
  assert.equal(insufficient.collapsed, false);
  assert.equal(insufficient.collapseFormula, null);

  // First breach meets wall DP, degrades solid cover to an opening, and flags a shared wall without collapsing adjacent buildings.
  const firstBreach = buildingGrenadeInteraction({
    payload: "thermal",
    distance: 0.25,
    wallDp: 5,
    breaches: 0,
    collapseAt: 2,
    sharedWall: true,
    roll: 5
  });
  assert.equal(firstBreach.damage, 5);
  assert.equal(firstBreach.breached, true);
  assert.equal(firstBreach.breachesAfter, 1);
  assert.equal(firstBreach.coverBefore, "solid");
  assert.equal(firstBreach.coverAfter, "opening");
  assert.equal(firstBreach.coverLost, true);
  assert.equal(firstBreach.vehiclePassable, false);
  assert.equal(firstBreach.collapsed, false);
  assert.equal(firstBreach.collapseFormula, null);
  assert.equal(firstBreach.sharedWallBreached, true);
  assert.equal(firstBreach.adjacentCollapsed, false);
  assert.equal(firstBreach.fireModifier, 2);
  assert.equal(firstBreach.burnDuration, 1);

  // Second breach reaches collapse threshold and requests wallDp d6 collapse dice instead of fabricating fixed damage.
  const pendingCollapse = buildingGrenadeInteraction({
    payload: "smokeFire",
    distance: 0.5,
    wallDp: 3,
    breaches: 1,
    collapseAt: 2,
    sharedWall: true,
    roll: 6
  });
  assert.equal(pendingCollapse.status, "needs-collapse-roll");
  assert.equal(pendingCollapse.damage, 3);
  assert.equal(pendingCollapse.breached, true);
  assert.equal(pendingCollapse.breachesAfter, 2);
  assert.equal(pendingCollapse.vehiclePassable, true);
  assert.equal(pendingCollapse.collapsed, true);
  assert.equal(pendingCollapse.collapseFormula, "3d6");
  assert.equal(pendingCollapse.collapseDamage, null);
  assert.equal(pendingCollapse.collapseRolls, null);
  assert.equal(pendingCollapse.adjacentCollapsed, false);

  // Supplying actual 3d6 collapse dice resolves collapse damage from those dice.
  const inputRolls = [4, 2, 5];
  const resolvedCollapse = buildingGrenadeInteraction({
    payload: "smokeFire",
    distance: 0.5,
    wallDp: 3,
    breaches: 1,
    collapseAt: 2,
    sharedWall: true,
    roll: 6,
    collapseRolls: inputRolls
  });
  assert.equal(resolvedCollapse.status, "resolved");
  assert.equal(resolvedCollapse.collapsed, true);
  assert.equal(resolvedCollapse.collapseFormula, "3d6");
  assert.equal(resolvedCollapse.collapseDamage, 11);
  assert.deepEqual(resolvedCollapse.collapseRolls, [4, 2, 5]);
  assert.notEqual(resolvedCollapse.collapseRolls, inputRolls);

  // Already-collapsed building does not request another collapse roll on a subsequent hit.
  const alreadyCollapsed = buildingGrenadeInteraction({
    payload: "fragmentation",
    distance: 0.25,
    wallDp: 3,
    breaches: 2,
    collapseAt: 2,
    roll: 5
  });
  assert.equal(alreadyCollapsed.status, "resolved");
  assert.equal(alreadyCollapsed.collapsed, true);
  assert.equal(alreadyCollapsed.collapseFormula, null);
  assert.equal(alreadyCollapsed.collapseDamage, 0);

  // Non-structural payloads and out-of-range blasts cannot breach walls.
  const needlesWall = buildingGrenadeInteraction({payload: "needles", distance: 0.25, wallDp: 1, roll: 6});
  assert.equal(needlesWall.damage, 0);
  assert.equal(needlesWall.breached, false);
  assert.equal(needlesWall.roll, null);

  const foamWall = buildingGrenadeInteraction({payload: "foam", distance: 0.25, wallDp: 1});
  assert.equal(foamWall.status, "resolved");
  assert.equal(foamWall.damage, 0);
  assert.equal(foamWall.breached, false);
});

test("destructible scene objects accumulate structural DP damage and lose cover when destroyed", () => {
  assert.deepEqual(
    destructibleObjectGrenadeDamage({payload: "fragmentation", distance: 0.5, dp: 6}),
    {status: "needs-roll", payload: "fragmentation", formula: "1d6"}
  );

  const chipped = destructibleObjectGrenadeDamage({payload: "fragmentation", distance: 0.5, dp: 6, cover: "solid", roll: 4});
  assert.equal(chipped.damage, 4);
  assert.equal(chipped.remainingDp, 2);
  assert.equal(chipped.destroyed, false);
  assert.equal(chipped.coverAfter, "solid");
  assert.equal(chipped.coverLost, false);

  const destroyed = destructibleObjectGrenadeDamage({payload: "smokeFire", distance: 0.25, dp: 2, maxDp: 6, cover: "solid", roll: 5});
  assert.equal(destroyed.damage, 2);
  assert.equal(destroyed.remainingDp, 0);
  assert.equal(destroyed.destroyed, true);
  assert.equal(destroyed.coverBefore, "solid");
  assert.equal(destroyed.coverAfter, "open");
  assert.equal(destroyed.coverLost, true);
  assert.equal(destroyed.fireModifier, 2);

  const alreadyDestroyed = destructibleObjectGrenadeDamage({payload: "fragmentation", distance: 0.25, dp: 0, maxDp: 6, cover: "solid"});
  assert.equal(alreadyDestroyed.status, "resolved");
  assert.equal(alreadyDestroyed.destroyed, true);
  assert.equal(alreadyDestroyed.coverLost, false);
  assert.equal(alreadyDestroyed.roll, null);

  const outOfRange = destructibleObjectGrenadeDamage({payload: "fragmentation", distance: 1, dp: 4, cover: "solid"});
  assert.equal(outOfRange.status, "resolved");
  assert.equal(outOfRange.remainingDp, 4);
  assert.equal(outOfRange.coverAfter, "solid");
});

test("grenade interaction helpers reject malformed inputs even before short-circuits", () => {
  assert.throws(() => foamGrenadeEffect({mode: "invalid"}), RangeError);
  assert.throws(() => foamGrenadeEffect({mode: "offensive", distance: 2, roll: 0}), RangeError);
  assert.throws(() => foamGrenadeEffect({mode: "area", distance: -1}), RangeError);

  assert.throws(() => exposedRiderGrenadeEffect({payload: "fragmentation", riderKind: "pedestrian", distance: 1}), RangeError);
  assert.throws(() => exposedRiderGrenadeEffect({payload: "fragmentation", riderKind: "enclosedIntact", distance: 5, roll: 7}), RangeError);
  assert.throws(() => exposedRiderGrenadeEffect({payload: "flash", riderKind: "cycle", distance: 5, night: "yes"}), RangeError);

  assert.throws(() => buildingGrenadeInteraction({payload: "needles", distance: 5, wallDp: 0}), RangeError);
  assert.throws(() => buildingGrenadeInteraction({payload: "needles", distance: 5, wallDp: 3, roll: 0}), RangeError);
  assert.throws(() => buildingGrenadeInteraction({payload: "needles", distance: 5, wallDp: 3, collapseRolls: [1, 2]}), RangeError);
  assert.throws(() => buildingGrenadeInteraction({payload: "needles", distance: 5, wallDp: 2, collapseRolls: [1, 7]}), RangeError);
  assert.throws(() => buildingGrenadeInteraction({payload: "smokeFire", distance: 0.5, wallDp: 3, breaches: 1, collapseAt: 2, roll: 6, collapseRolls: new Array(3)}), RangeError);
  // eslint-disable-next-line no-sparse-arrays
  assert.throws(() => buildingGrenadeInteraction({payload: "smokeFire", distance: 0.5, wallDp: 3, breaches: 1, collapseAt: 2, roll: 6, collapseRolls: [4, , 5]}), RangeError);

  assert.throws(() => destructibleObjectGrenadeDamage({payload: "fragmentation", distance: 0.5, dp: 5, maxDp: 3}), RangeError);
  assert.throws(() => destructibleObjectGrenadeDamage({payload: "needles", distance: 2, dp: 4, roll: 7}), RangeError);
});

test("blast reach and structural damage share one boundary tolerance", async () => {
  const {withinBlastReach, BLAST_REACH_TOLERANCE, destructibleObjectGrenadeDamage: damage} = await import("../module/rules/grenade-interactions.mjs");
  assert.equal(withinBlastReach(0.5 + BLAST_REACH_TOLERANCE / 2, 0.5), true);
  assert.equal(withinBlastReach(0.5 + BLAST_REACH_TOLERANCE * 2, 0.5), false);
  assert.equal(damage({payload: "fragmentation", distance: 0.5000000000000001, dp: 10, roll: 4}).damage, 4);
  assert.equal(damage({payload: "fragmentation", distance: 0.5001, dp: 10, roll: 4}).damage, 0);
});
