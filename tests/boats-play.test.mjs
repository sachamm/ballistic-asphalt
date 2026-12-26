// SPDX-License-Identifier: GPL-3.0-only
// Service, turn-end and record-sheet tests for Compendium boats and personal watercraft (#28 Track C).
import test, {after, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {BODIES, construction} from "../module/rules/construction.mjs";
import {BOAT_HULLS, WATERCRAFT_FRAMES, BOAT_PRESETS, boatBodyRow, watercraftBodyRow} from "../module/rules/boats.mjs";
import {bodyFacings} from "../module/rules/armor-locations.mjs";
import {LAND_WHEELS_MIN, vehicleUpdateRefusal} from "../module/rules/record-locks.mjs";
import {resetGameplay, driver, vehicle, command} from "./support/gameplay-fixture.mjs";
import {encounter} from "../module/services/gameplay.mjs";

for (const body of Object.keys(BOAT_HULLS)) BODIES[body] = boatBodyRow(body);
for (const body of Object.keys(WATERCRAFT_FRAMES)) BODIES[body] = watercraftBodyRow(body);
after(() => {
  for (const body of [...Object.keys(BOAT_HULLS), ...Object.keys(WATERCRAFT_FRAMES)]) delete BODIES[body];
});

beforeEach(resetGameplay);

async function makeBoat(name = "Harbor Runner", {body = "speedboat", plant = "boatMedium", speed = 20, extraDesign = {}, items = []} = {}) {
  const pilot = driver(`${name} Pilot`);
  const craft = vehicle(name, pilot);
  game.actors.push(pilot, craft);
  craft.system.design = {
    ...craft.system.design,
    body,
    plant,
    wheels: 0,
    propellers: 2,
    boatTop: "full",
    boatDeck: body === "cruiser" || body === "yacht",
    ...extraDesign
  };
  craft.system.speed = speed;
  for (const face of ["front", "left", "right", "rear", "underbody", "top"]) {
    craft.system.armor[face] = {value: 10, max: 10, metal: 0, metalMax: 0};
  }
  if (items.length) await craft.createEmbeddedDocuments("Item", items.map(preset => structuredClone(preset)));
  return {pilot, craft};
}

test("PR #696 P3 cleanups: stable bodyFacings, body-aware plant default, cargo equipmentKinds, land wheels guard", () => {
  assert.equal(bodyFacings("speedboat"), bodyFacings("speedboat"));
  assert.equal(bodyFacings("yacht"), bodyFacings("yacht"));

  // Default plant picks boatMedium for boats and boatMini for watercraft when omitted.
  const defaultBoat = construction({body: "speedboat"});
  assert.equal(defaultBoat.valid, true, defaultBoat.errors.join("; "));
  const defaultCraft = construction({body: "watercraftMedium"});
  assert.equal(defaultCraft.valid, true, defaultCraft.errors.join("; "));

  // Stowed overdrive in cargo does not trigger refused fitted equipment on a boat.
  const stowedOverdrive = construction({
    body: "speedboat",
    plant: "boatMedium",
    items: [{type: "component", system: {kind: "overdrive", location: "cargo", cost: 400, weight: 0, spaces: 0}}]
  });
  assert.equal(stowedOverdrive.valid, true, stowedOverdrive.errors.join("; "));

  // Land vehicles stay fail-closed when design.wheels < 2, while water bodies allow 0 wheels.
  const car = {type: "vehicle", system: {design: {body: "midsize", wheels: 4}, initialized: false}};
  assert.equal(vehicleUpdateRefusal(car, {"system.design.wheels": 0}, {isGM: true}), LAND_WHEELS_MIN);
  const boat = {type: "vehicle", system: {design: {body: "speedboat", wheels: 0}, initialized: false}};
  assert.equal(vehicleUpdateRefusal(boat, {"system.design.wheels": 0}, {isGM: true}), null);
});

test("boat bilge pump, anchor, sea anchor, sea state, grounding and Crash Table 5 commands persist state", async () => {
  const {pilot, craft} = await makeBoat("Wave Cutter", {
    speed: 40,
    extraDesign: {hydrofoils: true, weightedKeel: true},
    items: [BOAT_PRESETS.bilgePump, BOAT_PRESETS.seaAnchor]
  });
  await command("start", craft);
  const state = encounter();
  assert.equal(state.active, true);

  // Sea state transitions enforce one step at a time unless forced.
  const choppy = await command("boatSeaState", craft, {seaState: "choppy"});
  assert.match(choppy, /Choppy seas/);
  await assert.rejects(command("boatSeaState", craft, {seaState: "majorStorm"}), /one step at a time/);
  const forced = await command("boatSeaState", craft, {seaState: "rough", force: false});
  assert.match(forced, /Rough seas/);

  // Bilge pump spends firing action to switch on, and switches off cleanly.
  const pumpOn = await command("boatBilgePump", craft, {enabled: true, person: pilot.id});
  assert.match(pumpOn, /switches on 1 bilge pump/);
  assert.equal(craft.system.turnState.boat.bilgePumpOn, true);
  assert.equal(pilot.system.lastFired, `${state.id}:${state.turn}`);
  // Second firing action same turn is refused.
  await assert.rejects(command("boatSeaAnchor", craft, {mode: "deploy", person: pilot.id}), /already used this turn's firing action/);
  const pumpOff = await command("boatBilgePump", craft, {enabled: false});
  assert.match(pumpOff, /switched off/);
  assert.equal(craft.system.turnState.boat.bilgePumpOn, false);

  // Drop & retrieve standard anchor.
  const dropped = await command("boatAnchor", craft, {mode: "drop", waterDepth: 1});
  assert.match(dropped, /anchor dropped/);
  assert.equal(craft.system.turnState.boat.anchor.deployed, true);
  const retrieved = await command("boatAnchor", craft, {mode: "retrieve"});
  assert.match(retrieved, /anchor retrieved/);
  assert.equal(craft.system.turnState.boat.anchor, null);

  // Grounding check & ungrounding attempt.
  const grounded = await command("boatGrounding", craft, {operation: "check", waterDepth: 0.25, bottom: "soft"});
  assert.match(grounded, /runs aground/);
  assert.equal(craft.system.turnState.boat.aground, true);
  assert.equal(craft.system.speed, 25); // 40 - 15 mph immediate

  // Crash Table 5 resolution (fixture rolls 3 on every d6 -> 2d6=6).
  const crashMsg = await command("boatCrash", craft, {difficulty: 4});
  assert.match(crashMsg, /Crash Table 5/);
});

test("phase-5 turn end advances hydrofoils, breached hull flooding, bilge pumping and anchor deceleration", async () => {
  const {craft} = await makeBoat("Flood Test", {
    speed: 40,
    extraDesign: {hydrofoils: true},
    items: [BOAT_PRESETS.bilgePump]
  });
  await command("build", craft);
  craft.system.speed = 40;
  await command("start", craft);
  // Breach underbody armor (max 10, value 0) and turn bilge pump on.
  craft.system.armor.underbody.value = 0;
  craft.system.turnState.boat = {bilgePumpOn: true, waterSpaces: 0, foilsRaised: false, anchor: {deployed: true, depth: 0.5, descended: 0, bottomed: false}};

  // Skip movement and advance through phase 5.
  for (let p = 1; p <= 5; p++) {
    await command("skipMovement", craft);
    await command("next", craft);
  }

  // At 40 mph hydrofoils auto-lift (preventing flooding while raised!) and anchor reaches 0.5" bottom and slows by 15 mph -> 25 mph!
  assert.equal(craft.system.turnState.boat.foilsRaised, true);
  assert.equal(craft.system.turnState.boat.waterSpaces ?? 0, 0);
  assert.equal(craft.system.speed, 25);

  // Next turn at 25 mph (< 35 mph): hydrofoils settle, underbody breach takes 1 space (die=3 <= 4), bilge pump (die=3 <= 4) pumps 1 space -> net 0 water!
  for (let p = 1; p <= 5; p++) {
    await command("skipMovement", craft);
    await command("next", craft);
  }
  assert.equal(craft.system.turnState.boat.foilsRaised, false);
  assert.equal(craft.system.turnState.boat.waterSpaces, 0);
});
