// SPDX-License-Identifier: GPL-3.0-only
// Integration tests for boats and personal watercraft in construction, schema, armor, arcs, skills, heights & target sizes (#28 Track C).
import test, {after} from "node:test";
import assert from "node:assert/strict";
import {BODIES, construction, originalConstruction, builtBody, isPlantKey, plantPrice} from "../module/rules/construction.mjs";
import {
  BOATS_OFFERED, BOAT_HULLS, WATERCRAFT_FRAMES, BOAT_PLANTS, BOAT_LOCKED, BOAT_PRESETS,
  boatBodyRow, watercraftBodyRow, boatDesignerChoices, watercraftDesignerChoices
} from "../module/rules/boats.mjs";
import {ARMOR_RECORD_FACINGS, BOAT_DECK_FACINGS, RECORD_FACINGS, bodyFacings, isYachtBody, oppositeFacing, placeLabel} from "../module/rules/armor-locations.mjs";
import {vehicleFamily, counterSize, vehicleSkill, drivingAbility, salvoArcs, vehicleArc, wheelPositions} from "../module/rules/vehicles.mjs";
import {TARGET_SIZES, targetSizeModifier} from "../module/rules/target-size.mjs";
import {bodyHeightFeet, bodyHasHeight} from "../module/rules/vehicle-heights.mjs";
import {SKILLS, VEHICLE_SKILLS, skillSource, characterSkill} from "../module/rules/characters.mjs";
import {reopened} from "./support/data-model.mjs";

const initialBodies = Object.keys(BODIES);
for (const body of Object.keys(BOAT_HULLS)) BODIES[body] = boatBodyRow(body);
for (const body of Object.keys(WATERCRAFT_FRAMES)) BODIES[body] = watercraftBodyRow(body);
after(() => {
  for (const body of [...Object.keys(BOAT_HULLS), ...Object.keys(WATERCRAFT_FRAMES)]) delete BODIES[body];
});

test("boats and personal watercraft stay gated behind BOATS_OFFERED", () => {
  assert.equal(BOATS_OFFERED, false);
  for (const body of [...Object.keys(BOAT_HULLS), ...Object.keys(WATERCRAFT_FRAMES)]) {
    assert.equal(initialBodies.includes(body), false);
    assert.equal(Object.hasOwn(TARGET_SIZES, body), false);
  }
  assert.equal(isPlantKey("boatMedium"), true);
  assert.equal(plantPrice("boatMedium"), 2000);
});

test("armor locations, counter sizes, arcs, heights, skills and target sizes integrate boats and watercraft", () => {
  assert.deepEqual([...BOAT_DECK_FACINGS], ["deck", "deckBack"]);
  assert.deepEqual([...ARMOR_RECORD_FACINGS], [...RECORD_FACINGS, "deck", "deckBack"]);
  assert.equal(isYachtBody("yacht"), true);
  assert.equal(isYachtBody("cruiser"), false);
  assert.deepEqual([...bodyFacings("watercraftLight")], ["front", "rear", "underbody"]);
  assert.equal(bodyFacings("yacht").includes("deckBack"), true);
  assert.equal(oppositeFacing("deck"), "underbody");
  assert.equal(oppositeFacing("deckBack"), "underbodyBack");
  assert.equal(placeLabel("deck", "cruiser"), "deck");
  assert.equal(placeLabel("deck", "yacht"), "front deck");
  assert.equal(placeLabel("deckBack", "yacht"), "back deck");

  assert.equal(vehicleFamily("speedboat"), "boat");
  assert.equal(vehicleFamily("watercraftHeavy"), "watercraft");
  assert.deepEqual(counterSize("yacht"), {width: 0.75, height: 2.5});
  assert.deepEqual(wheelPositions({body: "speedboat"}, 0), []);
  assert.equal(bodyHasHeight("yacht"), true);
  assert.equal(bodyHeightFeet("rowboat"), 3.75);
  assert.equal(bodyHeightFeet("speedboat"), 5.625);
  assert.equal(bodyHeightFeet("cruiser"), 7.5);
  assert.equal(bodyHeightFeet("yacht"), 11.25);

  // Target sizes work even while gated.
  assert.equal(targetSizeModifier({body: "rowboat", firerArc: "front", side: "front"}), -4);
  assert.equal(targetSizeModifier({body: "yacht", firerArc: "rightBack", side: "rightBack"}), 3);
  assert.equal(targetSizeModifier({body: "watercraftMedium", firerArc: "front", side: "front"}), -3);

  // Skills: boats use boatPilot (untrained -2), watercraft use cyclist (untrained -3).
  assert.equal(SKILLS.boatPilot, "Boat pilot");
  assert.deepEqual(skillSource("boatPilot"), {publication: "compendium-2e-1990", page: 40});
  assert.equal(VEHICLE_SKILLS.includes("boatPilot"), true);
  assert.equal(vehicleSkill({body: "cruiser"}), "boatPilot");
  assert.equal(vehicleSkill({body: "watercraftLight"}), "cyclist");
  const untrained = {health: {value: 3}, campaign: {skills: []}};
  assert.equal(characterSkill(untrained, "boatPilot"), -1);
  assert.equal(drivingAbility({body: "cruiser"}, untrained).penalty, 2);
  assert.equal(drivingAbility({body: "watercraftLight"}, untrained).penalty, 3);

  // Arcs: yacht uses split side arcs; personal watercraft only front/rear.
  assert.deepEqual(salvoArcs("turret", "yacht"), ["front", "rear", "left", "leftBack", "right", "rightBack"]);
  assert.equal(vehicleArc({x: 0, y: 0, rotation: 0}, {x: 2, y: 0}, "right", "watercraftLight"), false);
  assert.equal(vehicleArc({x: 0, y: 0, rotation: 0}, {x: 0, y: -2}, "front", "watercraftLight"), true);
});

test("construction() handles boats, personal watercraft, boat plants, presets and build locks", () => {
  const gun = {type: "weapon", system: {kind: "gun", mount: "front", spaces: 1, weight: 150, cost: 1000, ammunition: {max: 20}, ammoCost: 25, ammoWeight: 2.5, quantity: 1}};
  const boat = construction({
    body: "speedboat",
    plant: "boatMedium",
    propellers: 2,
    boatTop: "full",
    boatDeck: true,
    armor: {front: 15, left: 10, right: 10, rear: 10, underbody: 10, top: 5, deck: 5},
    items: [gun, BOAT_PRESETS.bilgePump, BOAT_PRESETS.standardTorpedo]
  });
  assert.equal(boat.valid, true, boat.errors.join("; "));
  assert.equal(boat.wheels, 0);
  assert.equal(boat.handlingClass, 3);
  assert.equal(boat.propellers, 2);
  assert.equal(boat.draft, 0.25);

  // Personal watercraft ignores the 1/3 space per facing limit (p. 68) and forbids side mounts.
  const heavyGun = {type: "weapon", system: {kind: "cannon", mount: "front", spaces: 3, weight: 200, cost: 1000, ammunition: {max: 0}, ammoCost: 0, ammoWeight: 0, quantity: 1}};
  const craft = construction({
    body: "watercraftHeavy",
    plant: "boatMini",
    armor: {front: 10, rear: 5, underbody: 5},
    items: [heavyGun]
  });
  assert.equal(craft.valid, true, craft.errors.join("; "));
  assert.equal(craft.wheels, 0);

  const badCraft = construction({
    body: "watercraftMedium",
    plant: "boatMini",
    items: [{...gun, system: {...gun.system, mount: "left"}}]
  });
  assert.equal(badCraft.valid, false);
  assert(badCraft.errors.some(e => /front or rear/i.test(e)));

  // Land vehicle with a boat plant produces a validation error rather than throwing.
  const badCar = construction({body: "midsize", plant: "boatMedium"});
  assert.equal(badCar.valid, false);
  assert(badCar.errors.some(e => /boat power plant fits only/i.test(e)));

  // Build locks: originalConstruction locks boat hull options.
  const design = {body: "speedboat", chassis: "standard", suspension: "heavy", boatTop: "full", boatDeck: true, jetDrive: true, hydrofoils: false, metalHydrofoils: false, twinHull: false, weightedKeel: false};
  assert.equal(builtBody(design).wheels, 0);
  const locked = originalConstruction(design);
  assert.equal(locked.boatRecorded, true);
  assert.equal(locked.jetDrive, true);
  assert.throws(() => originalConstruction({...design, jetDrive: false}, locked), new RegExp(BOAT_LOCKED.slice(0, 30)));

  // Designer choices helpers.
  const choices = boatDesignerChoices({body: "rowboat", plant: "none"});
  assert.equal(choices.plant.includes("none"), true);
  assert.equal(choices.wheels, 0);
  assert.equal(watercraftDesignerChoices({body: "watercraftLight"}).wheels, 0);

  // Additional coverage: oar-only rowboat, spoiler/oars on watercraft, topless boat top armor,
  // yacht 2-turret vs half-top 1-turret, 1/3 facing space, gas fuel tank, and budget.
  const oarRowboat = construction({body: "rowboat", plant: "none", items: [BOAT_PRESETS.oars]});
  assert.equal(oarRowboat.valid, true, oarRowboat.errors.join("; "));
  assert.equal(oarRowboat.topSpeed, 2.5);

  const badWatercraftGear = construction({
    body: "watercraftMedium",
    plant: "boatMini",
    items: [{type: "component", system: {kind: "spoiler", cost: 0, weight: 0, spaces: 0}}, BOAT_PRESETS.oars]
  });
  assert.equal(badWatercraftGear.valid, false);
  assert(badWatercraftGear.errors.some(e => /cannot mount a spoiler/i.test(e)));
  assert(badWatercraftGear.errors.some(e => /Oars can only be carried/i.test(e)));

  const toplessArmor = construction({body: "speedboat", plant: "boatMedium", boatTop: "none", armor: {top: 5}});
  assert.equal(toplessArmor.valid, false);
  assert(toplessArmor.errors.some(e => /cannot carry armor on top/i.test(e)));

  const t1 = {type: "component", system: {kind: "turret", mount: "turret", capacity: 2, spaces: 2, weight: 100, cost: 500}};
  const t2 = {type: "component", system: {kind: "turret", mount: "turretBack", capacity: 2, spaces: 2, weight: 100, cost: 500}};
  const fullYacht = construction({body: "yacht", plant: "boatLarge", propellers: 2, boatTop: "full", items: [t1, t2]});
  assert.equal(fullYacht.valid, true, fullYacht.errors.join("; "));
  const halfYacht = construction({body: "yacht", plant: "boatLarge", propellers: 2, boatTop: "half", items: [t1, t2]});
  assert.equal(halfYacht.valid, false);
  assert(halfYacht.errors.some(e => /This boat supports at most 1 turret/i.test(e)));

  const overFacing = construction({body: "dinghy", plant: "boatSmall", items: [{...heavyGun, system: {...heavyGun.system, spaces: 4}}]});
  assert.equal(overFacing.valid, false);
  assert(overFacing.errors.some(e => /exceeds one third/i.test(e)));

  const noTank = construction({body: "speedboat", plant: "gas150", budget: 1000});
  assert.equal(noTank.valid, false);
  assert(noTank.errors.some(e => /needs an installed fuel tank/i.test(e)));
  assert(noTank.errors.some(e => /Budget exceeded/i.test(e)));
});

test("VehicleData schema preserves additive boat design fields and deck armor facings on round-trip", async () => {
  const saved = await reopened("vehicle", {
    design: {
      body: "yacht",
      plant: "boatLarge",
      wheels: 0,
      boatTop: "full",
      boatDeck: true,
      propellers: 2,
      jetDrive: false,
      hydrofoils: true,
      metalHydrofoils: false,
      twinHull: false,
      weightedKeel: true,
      oars: 0
    },
    armor: {
      deck: {value: 8, max: 8, metal: 0, metalMax: 0},
      deckBack: {value: 6, max: 6, metal: 0, metalMax: 0}
    },
    originalConstruction: {
      chassis: "standard",
      suspension: "heavy",
      boatRecorded: true,
      boatTop: "full",
      boatDeck: true,
      weightedKeel: true
    }
  });
  assert.equal(saved.design.wheels, 0);
  assert.equal(saved.design.boatTop, "full");
  assert.equal(saved.design.boatDeck, true);
  assert.equal(saved.design.propellers, 2);
  assert.equal(saved.design.hydrofoils, true);
  assert.equal(saved.design.weightedKeel, true);
  assert.equal(saved.armor.deck.value, 8);
  assert.equal(saved.armor.deckBack.max, 6);
  assert.equal(saved.originalConstruction.boatRecorded, true);
});
