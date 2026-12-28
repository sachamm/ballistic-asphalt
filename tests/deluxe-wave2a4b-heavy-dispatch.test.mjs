// SPDX-License-Identifier: GPL-3.0-only
// Behavioral tests for Wave 2A-4b Deluxe 1985 dispatch across helicopters, oversized,
// big rigs, car trailers, truck stop, cycles/trikes, and craft equipment (#861).
import {test} from "node:test";
import assert from "node:assert/strict";
import {CLASSIC_RULESET, DELUXE_RULESET} from "../module/rules/ruleset.mjs";
import {allowedPublications, presetAllowed} from "../module/rules/publications.mjs";
import {INSTALLABLE_PRESETS, PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {
  HELICOPTER_PRESETS,
  grasshopperSpec,
  helicopterClimbDeductions,
  helicopterCrashResult,
  helicopterDesign,
  helicopterDesignerChoices,
  helicopterPerformance,
  helicopterTopSpeed
} from "../module/rules/helicopters.mjs";
import {
  oversizedDesign,
  oversizedTerrain,
  oversizedTopSpeed,
  truckTire
} from "../module/rules/oversized.mjs";
import {
  assaultRampClosePhases,
  emergencyPlateConstruction,
  fifthWheelGuardConstruction,
  semiTrailerDesignerChoices,
  semiTrailerErrors,
  tractorDesignerChoices,
  windjammerConstruction,
  windjammerRetractPhases
} from "../module/rules/big-rigs.mjs";
import {
  hitchConstruction,
  trailerConversionStats
} from "../module/rules/car-trailers.mjs";
import {
  LONG_BUS_LUXURY_SOURCE,
  MINIBUS_LUXURY_SOURCE,
  luxurySeatSources
} from "../module/rules/truck-stop.mjs";
import {
  cycleBladeOutcome,
  cyclePushTarget,
  sidecarConstruction
} from "../module/rules/cycles-trikes.mjs";
import {craftRefusal} from "../module/rules/craft-equipment.mjs";

const C = {ruleset: CLASSIC_RULESET};
const D = {ruleset: DELUXE_RULESET};
const NOT_DELUXE = /not available in Original \(Deluxe 1985\)/;

test("helicopters.mjs dispatches Deluxe top speeds, design rules, climb phases, crash table, choices, and presets", () => {
  // Listed Deluxe top speeds vs Classic formula (enforcing available power lift threshold)
  assert.equal(helicopterTopSpeed(5000, 3000, {plant: "heliMini", ...D}), 180);
  assert.equal(helicopterTopSpeed(5000, 3000, D), 180); // omitted plant infers heliMini from unique 5000 PF
  assert.equal(helicopterTopSpeed(8000, 4000, D), 200); // omitted plant infers heliSmall from unique 8000 PF
  assert.equal(helicopterTopSpeed(8000, 4000, {plant: "heliSmall", ...D}), 200);
  assert.equal(helicopterTopSpeed(5000, 5100, {plant: "heliMini", ...D}), 0);
  assert.equal(helicopterTopSpeed(0, 3000, {plant: "heliMini", ...D}), 0);
  assert.equal(helicopterTopSpeed(2000, 3000, {plant: "heliMini", ...D}), 0);
  assert.throws(() => helicopterTopSpeed(-100, 3000, {plant: "heliMini", ...D}));
  assert.equal(helicopterTopSpeed(6000, 3000, {plant: "hybridPlant", ...D}), Math.floor(((300 * 6000) / 9000) / 2.5) * 2.5);
  assert.equal(helicopterTopSpeed(5000, 3000, {plant: "heliMini", ...C}), Math.floor(((300 * 5000) / 8000) / 2.5) * 2.5);
  assert.deepEqual(helicopterPerformance(5000, 3000, {plant: "heliMini", ...D}), {acceleration: 10, topSpeed: 180});

  // Helicopter design under Classic vs Deluxe
  const deluxeHeli = helicopterDesign({body: "heliSmall", plant: "heliSmall", pontoons: true, ...D});
  assert.equal(deluxeHeli.valid, true, deluxeHeli.errors.join("; "));
  assert.equal(deluxeHeli.topSpeed, 200);
  assert.equal(deluxeHeli.powerUnits, 200);

  const classicCacr = helicopterDesign({body: "heliSmall", plant: "heliSmall", cacr: true, retractableLandingGear: true, ...C});
  assert.equal(classicCacr.valid, true, classicCacr.errors.join("; "));
  assert.equal(helicopterDesign({body: "heliSmall", plant: "heliSmall", cacr: true, ...D}).valid, false);
  assert.equal(helicopterDesign({body: "heliSmall", plant: "heliSmall", extraMainBlades: 1, ...D}).valid, false);
  assert.equal(helicopterDesign({body: "heliSmall", plant: "heliSmall", improvedTail: true, ...D}).valid, false);
  assert.equal(helicopterDesign({body: "heliSmall", plant: "heliSmall", maneuverFoils: 1, ...D}).valid, false);
  assert.equal(helicopterDesign({body: "heliSmall", plant: "heliSmall", retractableLandingGear: true, ...D}).valid, false);
  assert.equal(helicopterDesign({body: "heliSmall", plant: "heliSmall", mainRotorArmor: 2, ...D}).valid, false);
  assert.equal(helicopterDesign({body: "heliSmall", plant: "heliSmall", weaponWingSize: 1, ...D}).valid, false);
  assert.equal(helicopterDesign({body: "heliSmall", plant: "heliSmall", armorType: "radarproof", ...D}).valid, false);
  assert.equal(helicopterDesign({body: "heliSmall", plant: "heliSmall", metal: {front: 2}, ...D}).valid, false);
  assert.equal(helicopterDesign({body: "heliSmall", plant: "heliSmall", equipmentKinds: ["bombRack"], ...D}).valid, false);

  // Climb deductions scale with phasesPerTurn (5 vs 10)
  const classicClimb = helicopterClimbDeductions({schedule: [1, 1, 1, 1, 1], phase: 2, climbInches: 0.5, ...C});
  assert.equal(classicClimb.deductions.length, 5);
  assert.throws(() => helicopterClimbDeductions({schedule: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], phase: 6, climbInches: 0.25, ...C}));
  const deluxeClimb = helicopterClimbDeductions({schedule: Array(10).fill(1), phase: 7, climbInches: 0.5, ...D});
  assert.equal(deluxeClimb.deductions.length, 10);
  assert.equal(deluxeClimb.deductions[6], 1);

  // Crash Table 4: 2d6 Classic vs 1d6 Deluxe
  assert.throws(() => helicopterCrashResult({dice: 1, speed: 60, ...C}));
  const deluxeCrash = helicopterCrashResult({dice: 1, speed: 60, ...D});
  assert.equal(deluxeCrash.kind, "involuntaryVeer");
  assert.equal(deluxeCrash.total, 2); // 1d6(1) + crashMod(60 => +1) = 2 -> involuntaryVeer

  // Designer choices
  const classicChoices = helicopterDesignerChoices({body: "heliSmall", plant: "heliSmall"}, C);
  assert.equal(classicChoices.flag("cacr"), true);
  assert.equal(classicChoices.flag("retractableLandingGear"), true);
  const deluxeChoices = helicopterDesignerChoices({body: "heliSmall", plant: "heliSmall"}, D);
  assert.equal(deluxeChoices.flag("cacr"), false);
  assert.equal(deluxeChoices.flag("stowaway"), false);
  assert.equal(deluxeChoices.flag("pontoons"), true);
  assert.equal(helicopterDesignerChoices({body: "heliOneMan", plant: "heliMini"}, D).flag("stowaway"), true);

  // Presets provenance
  assert.equal(HELICOPTER_PRESETS.deluxeBomb.system.damage, "2d6");
  assert.equal(HELICOPTER_PRESETS.deluxeBomb.system.burst, true);
  assert.equal(HELICOPTER_PRESETS.deluxeBomb.system.burstRadius, 2);
  assert.equal(HELICOPTER_PRESETS.deluxeBomb.flags["ballistic-asphalt"].source.publication, DELUXE_RULESET);
  for (const key of ["bombBay", "skidStretcher", "winch", "vehicularParachute"]) {
    assert.ok(HELICOPTER_PRESETS[key].flags["ballistic-asphalt"].alsoIn.some(s => s.publication === DELUXE_RULESET && s.page === 49), key);
  }
});

test("grasshopperSpec and construction reject any turret on a Deluxe convertible helicopter car", () => {
  // Valid Deluxe midsize grasshopper without turrets
  const validGh = construction({body: "midsize", plant: "heliMini", tire: "resistant", grasshopper: true, ...D});
  assert.equal(validGh.valid, true, validGh.errors.join("; "));
  assert.equal(validGh.grasshopper.allowTurrets, false);
  assert.equal(validGh.grasshopper.groundAcceleration, 5);
  assert.equal(validGh.grasshopper.groundTopSpeed, 180);
  assert.equal(validGh.topSpeed, 180);
  assert.equal(validGh.acceleration, 5);

  // Any turret (ordinary or pop-up) must be rejected in Deluxe
  const withTurret = construction({body: "midsize", plant: "heliMini", tire: "resistant", grasshopper: true, items: [PRESETS.turret1], ...D});
  assert.equal(withTurret.valid, false);
  assert.ok(withTurret.errors.some(e => /cannot mount turrets/i.test(e)), withTurret.errors.join("; "));

  const withPopup = construction({body: "midsize", plant: "heliMini", tire: "resistant", grasshopper: true, items: [PRESETS.popup1], ...D});
  assert.equal(withPopup.valid, false);
  assert.ok(withPopup.errors.some(e => /cannot mount turrets/i.test(e)), withPopup.errors.join("; "));

  // Non-midsize/luxury body rejected in Deluxe, allowed in Classic
  assert.equal(grasshopperSpec({body: "sedan", plant: "heliMini", weight: 3000, ...C}).valid, true);
  assert.equal(grasshopperSpec({body: "sedan", plant: "heliMini", weight: 3000, ...D}).valid, false);
  assert.equal(grasshopperSpec({body: "luxury", plant: "heliSmall", weight: 4000, ...D}).valid, true);
  assert.equal(grasshopperSpec({body: "midsize", plant: "heliMini", weight: 3000, turrets: 1, ...D}).valid, false);
});

test("oversized.mjs dispatches Deluxe top speed, truck tires, design rules, and terrain flags", () => {
  assert.equal(oversizedTopSpeed(16000, 12000, D), 100);
  assert.equal(oversizedTopSpeed(16000, 17000, D), 0);
  assert.equal(oversizedTopSpeed(16000, 12000, C), Math.floor(200 * 16000 / 28000 / 2.5) * 2.5);

  // Truck tires: 6/9/14/18 DP in Deluxe, no options
  assert.deepEqual(
    ["standard", "reinforced", "resistant", "solid"].map(t => truckTire(t, D).dp),
    [6, 9, 14, 18]
  );
  assert.equal(truckTire("solid", D).spikeImmune, true);
  assert.equal(truckTire("standard", D).spikeImmune, false);
  assert.ok(truckTire("standard", {steelbelt: true, ...D}).errors.length > 0);
  assert.ok(truckTire("standard", {fireproof: true, ...D}).errors.length > 0);
  assert.equal(truckTire("standard", {steelbelt: true, ...C}).errors.length, 0);
  assert.equal(truckTire("solid", C).dp, 24);

  // Oversized design under Classic vs Deluxe
  const deluxeBus = oversizedDesign({body: "minibus", plant: "truckSmall", tire: "solid", turrets: 1, ...D});
  assert.equal(deluxeBus.valid, true, deluxeBus.errors.join("; "));
  assert.equal(deluxeBus.topSpeed, 100);
  assert.equal(deluxeBus.powerUnits, 200);
  assert.equal(deluxeBus.rechargeCost, 100);
  assert.equal(deluxeBus.maxTurrets, 1);

  assert.equal(oversizedDesign({body: "minibus", plant: "truckSmall", tire: "solid", turrets: 2, ...D}).valid, false);
  assert.equal(oversizedDesign({body: "bus30", plant: "truckMedium", tire: "solid", turrets: 2, ...D}).valid, true);
  assert.equal(oversizedDesign({body: "minibus", plant: "truckSmall", tire: "plasticCore", ...D}).valid, false);
  assert.equal(oversizedDesign({body: "minibus", plant: "truckGasSmall", tire: "standard", ...D}).valid, false);
  assert.equal(oversizedDesign({body: "minibus", plant: "truckSmall", tire: "standard", armorType: "radarproof", ...D}).valid, false);
  assert.equal(oversizedDesign({body: "minibus", plant: "truckSmall", tire: "plasticCore", ...C}).valid, true);

  // Terrain flags
  assert.deepEqual(oversizedTerrain({body: "minibus", tire: "solid"}, D), {oversized: true, debrisProofTires: true, spikeProofTires: true});
  assert.deepEqual(oversizedTerrain({body: "minibus", tire: "plasticCore"}, D), {oversized: true, debrisProofTires: false, spikeProofTires: false});
  assert.deepEqual(oversizedTerrain({body: "minibus", tire: "plasticCore"}, C), {oversized: true, debrisProofTires: true});
});

test("big-rigs.mjs dispatches Deluxe timing, guards/plates/windjammers, designer choices, and semi bodies", () => {
  assert.equal(assaultRampClosePhases(CLASSIC_RULESET), 5);
  assert.equal(assaultRampClosePhases(DELUXE_RULESET), 10);
  assert.equal(windjammerRetractPhases(CLASSIC_RULESET), 5);
  assert.equal(windjammerRetractPhases(DELUXE_RULESET), 10);

  assert.equal(fifthWheelGuardConstruction({body: "tractorCabover", fifthWheelGuard: 5}, C).errors.length, 0);
  assert.match(fifthWheelGuardConstruction({body: "tractorCabover", fifthWheelGuard: 5}, D).errors[0], NOT_DELUXE);

  assert.equal(emergencyPlateConstruction({body: "semiVan", emergencyPlate: true}, C).errors.length, 0);
  assert.match(emergencyPlateConstruction({body: "semiVan", emergencyPlate: true}, D).errors[0], NOT_DELUXE);

  assert.equal(windjammerConstruction({body: "tractorCabover", windjammer: true}, C).errors.length, 0);
  assert.match(windjammerConstruction({body: "tractorCabover", windjammer: true}, D).errors[0], NOT_DELUXE);

  // Designer choices
  const classicTractor = tractorDesignerChoices({body: "tractorCabover", plant: "truckRegular", tire: "standard"}, C);
  assert.equal(classicTractor.flag("windjammer"), true);
  assert.ok(classicTractor.plant.includes("truckGasLarge"));
  const deluxeTractor = tractorDesignerChoices({body: "tractorCabover", plant: "truckRegular", tire: "standard"}, D);
  assert.equal(deluxeTractor.flag("windjammer"), false);
  assert.ok(!deluxeTractor.plant.includes("truckGasLarge"));
  assert.ok(!deluxeTractor.tire.includes("plasticCore"));

  const classicSemi = semiTrailerDesignerChoices({body: "semiDualFlatbed", tire: "standard"}, C);
  assert.equal(classicSemi.flag("emergencyPlate"), true);
  assert.throws(() => semiTrailerDesignerChoices({body: "semiDualFlatbed", tire: "standard"}, D), /Not a Deluxe 40-foot trailer body/);
  const deluxeSemi = semiTrailerDesignerChoices({body: "semiVan", tire: "standard"}, D);
  assert.equal(deluxeSemi.flag("emergencyPlate"), false);
  assert.equal(deluxeSemi.flag("assaultRamp"), true);

  // Semi trailer errors and full construction reject semiDualFlatbed in Deluxe
  const dualErrors = semiTrailerErrors({body: "semiDualFlatbed", chassis: "standard", suspension: "heavy", tire: "standard", ...D});
  assert.ok(dualErrors.some(e => NOT_DELUXE.test(e)));
  assert.equal(construction({body: "semiDualFlatbed", chassis: "standard", suspension: "heavy", tire: "standard", crew: 0, gunners: 0, ...D}).valid, false);
  assert.equal(construction({body: "semiVan", chassis: "standard", suspension: "heavy", tire: "standard", crew: 0, gunners: 0, ...D}).valid, true);
});

test("car-trailers.mjs dispatches Deluxe reefer math, conversion refusals, and hitch armor refusal", () => {
  const classicReefer = trailerConversionStats("trailer10Van", "reefer", C);
  const deluxeReefer = trailerConversionStats("trailer10Van", "reefer", D);
  assert.equal(classicReefer.errors.length, 0);
  assert.equal(deluxeReefer.errors.length, 0);
  assert.notEqual(classicReefer.cost, deluxeReefer.cost);
  assert.ok(deluxeReefer.load < classicReefer.load); // Deluxe reduces load by floor(10%)

  assert.equal(trailerConversionStats("trailer10Van", "tanker", C).errors.length, 0);
  assert.match(trailerConversionStats("trailer10Van", "tanker", D).errors[0], NOT_DELUXE);
  assert.equal(trailerConversionStats("trailer10Van", "dumper", C).errors.length, 0);
  assert.match(trailerConversionStats("trailer10Van", "dumper", D).errors[0], NOT_DELUXE);

  assert.equal(hitchConstruction({hitch: "light", hitchArmor: 4}, C).errors.length, 0);
  assert.match(hitchConstruction({hitch: "light", hitchArmor: 4}, D).errors[0], NOT_DELUXE);
  assert.equal(hitchConstruction({hitch: "light", hitchRelease: "explosive"}, D).errors.length, 0);
});

test("truck-stop.mjs grants Deluxe luxury bus seating on minibus (p. 38) and 30'/40' buses (p. 46)", () => {
  assert.equal(MINIBUS_LUXURY_SOURCE.page, 38);
  assert.equal(LONG_BUS_LUXURY_SOURCE.page, 46);
  assert.deepEqual(luxurySeatSources("minibus").map(s => [s.publication, s.page ?? null]), [["truck-stop-1983", null], [DELUXE_RULESET, 38]]);
  assert.deepEqual(luxurySeatSources("bus30").map(s => [s.publication, s.page ?? null]), [["truck-stop-1983", null], [DELUXE_RULESET, 46]]);
  assert.deepEqual(luxurySeatSources("bus40").map(s => [s.publication, s.page ?? null]), [["truck-stop-1983", null], [DELUXE_RULESET, 46]]);
  assert.deepEqual(luxurySeatSources("midsize"), []);
});

test("cycles-trikes.mjs dispatches Deluxe no-reverse, 5-face sidecar armor, and cycle blade damage", () => {
  // Cycle push-reverse
  assert.equal(cyclePushTarget(-2.5, C), -2.5);
  assert.throws(() => cyclePushTarget(-2.5, D), /no reverse/i);
  assert.equal(cyclePushTarget(0, D), 0);

  // Sidecar construction: 5 faces only (no top), no metal, no radarproof in Deluxe
  const scBase = {body: "cycleMedium", frame: "lightSidecar", side: "right", suspension: "light"};
  assert.equal(sidecarConstruction({...scBase, armor: {top: 5}, ...C}).errors.length, 0);
  assert.ok(sidecarConstruction({...scBase, armor: {top: 5}, ...D}).errors.length > 0);
  assert.equal(sidecarConstruction({...scBase, armor: {front: 5, rear: 5, left: 5, right: 5, underbody: 5}, ...D}).errors.length, 0);
  assert.ok(sidecarConstruction({...scBase, metal: {front: 2}, ...D}).errors.length > 0);
  assert.ok(sidecarConstruction({...scBase, armorType: "radarproof", ...D}).errors.length > 0);

  // Cycle blades: Classic floor(speed / 20) vs Deluxe <=20 ? 1 : ceil(speed / 10) - 1
  for (const [speed, classicDmg, deluxeDmg] of [[10, 0, 1], [20, 1, 1], [25, 1, 2], [30, 1, 2], [50, 2, 4], [60, 3, 5]]) {
    assert.equal(cycleBladeOutcome({speed, die: 2, ...C}).damage, classicDmg, `classic ${speed}`);
    assert.equal(cycleBladeOutcome({speed, die: 2, ...D}).damage, deluxeDmg, `deluxe ${speed}`);
  }
  assert.equal(cycleBladeOutcome({speed: 60, die: 4, ...D}).hit, false);
  assert.equal(cycleBladeOutcome({speed: 60, ram: true, ...D}).bonusDamage, 2);
});

test("craft-equipment.mjs allows Deluxe helicopter accessories and bombs without Compendium", () => {
  const deluxeOnly = new Set([DELUXE_RULESET]);
  const classicOnly = new Set([CLASSIC_RULESET]);
  const heli = {body: "heliSmall"};

  for (const kind of ["bombBay", "skidStretcher", "winch", "vehicularParachute", "bomb"]) {
    assert.equal(craftRefusal({kind}, heli, deluxeOnly), "", `Deluxe allows ${kind}`);
    assert.match(craftRefusal({kind}, heli, classicOnly), /Compendium/, `Classic requires Compendium for ${kind}`);
  }
  for (const kind of ["bombRack", "clusterBomb", "sam", "amphibiousMod"]) {
    assert.match(craftRefusal({kind}, heli, deluxeOnly), /Compendium/, `Deluxe still refuses ${kind}`);
  }
  assert.match(craftRefusal({kind: "sonar"}, {body: "boatRunabout"}, deluxeOnly), /Compendium/);

  // Publication gating distinguishes Deluxe 2d6 bomb from Compendium 4d6 bomb
  const deluxePubs = allowedPublications({}, D);
  assert.ok(INSTALLABLE_PRESETS.deluxeBomb && INSTALLABLE_PRESETS.bomb);
  assert.equal(presetAllowed(INSTALLABLE_PRESETS.deluxeBomb, deluxePubs), true);
  assert.equal(presetAllowed(INSTALLABLE_PRESETS.bomb, deluxePubs), false);
});
