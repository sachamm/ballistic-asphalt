// SPDX-License-Identifier: GPL-3.0-only
// Service, turn-end and record-sheet tests for Compendium boats and personal watercraft (#28 Track C).
import test, {after, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {BODIES, construction} from "../module/rules/construction.mjs";
import {BOAT_HULLS, WATERCRAFT_FRAMES, BOAT_PRESETS, boatBodyRow, watercraftBodyRow} from "../module/rules/boats.mjs";
import {bodyFacings} from "../module/rules/armor-locations.mjs";
import {LAND_WHEELS_MIN, vehicleUpdateRefusal} from "../module/rules/record-locks.mjs";
import {recordBoatMove} from "../module/services/boats.mjs";
import {resetGameplay, driver, vehicle, command, token} from "./support/gameplay-fixture.mjs";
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

  // Land vehicles stay fail-closed when design.wheels < 2, including when switching body from a 0-wheel boat.
  const car = {type: "vehicle", system: {design: {body: "midsize", wheels: 4}, initialized: false}};
  assert.equal(vehicleUpdateRefusal(car, {"system.design.wheels": 0}, {isGM: true}), LAND_WHEELS_MIN);
  const boat = {type: "vehicle", system: {design: {body: "speedboat", wheels: 0}, initialized: false}};
  assert.equal(vehicleUpdateRefusal(boat, {"system.design.wheels": 0}, {isGM: true}), null);
  assert.equal(vehicleUpdateRefusal(boat, {"system.design.body": "midsize"}, {isGM: true}), LAND_WHEELS_MIN);
});

test("boat bilge pump, anchor, sea anchor, sea state, grounding/cooldown and Crash Table 5 commands persist state", async () => {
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
  const forced = await command("boatSeaState", craft, {seaState: "majorStorm", force: true});
  assert.match(forced, /Major storm/);

  // Bilge pump spends firing action to switch on, and switches off even if pumps are later destroyed.
  const pumpOn = await command("boatBilgePump", craft, {enabled: true, person: pilot.id});
  assert.match(pumpOn, /switches on 1 bilge pump/);
  assert.equal(craft.system.turnState.boat.bilgePumpOn, true);
  assert.equal(pilot.system.lastFired, `${state.id}:${state.turn}`);
  await assert.rejects(command("boatSeaAnchor", craft, {mode: "deploy", person: pilot.id}), /already used this turn's firing action/);
  const pumpOff = await command("boatBilgePump", craft, {enabled: false});
  assert.match(pumpOff, /switched off/);
  assert.equal(craft.system.turnState.boat.bilgePumpOn, false);

  // Drop, reject duplicate drop, and retrieve standard anchor.
  const dropped = await command("boatAnchor", craft, {mode: "drop", waterDepth: 1});
  assert.match(dropped, /anchor dropped/);
  await assert.rejects(command("boatAnchor", craft, {mode: "drop", waterDepth: 1}), /already deployed/);
  const retrieved = await command("boatAnchor", craft, {mode: "retrieve"});
  assert.match(retrieved, /anchor retrieved/);
  assert.equal(craft.system.turnState.boat, Object.assign(craft.system.turnState.boat, {anchor: null}));

  // Grounding check requires explicit waterDepth, grounds hull, and ungrounding enforces 1-hour cooldown (P2-1).
  await assert.rejects(command("boatGrounding", craft, {operation: "check", bottom: "soft"}), /Provide a water depth/);
  const grounded = await command("boatGrounding", craft, {operation: "check", waterDepth: 0.25, bottom: "soft"});
  assert.match(grounded, /runs aground/);
  assert.equal(craft.system.turnState.boat.aground, true);
  assert.equal(craft.system.speed, 25); // 40 - 15 mph immediate

  const unground1 = await command("boatGrounding", craft, {operation: "unground"});
  assert.match(unground1, /remains aground/);
  await assert.rejects(command("boatGrounding", craft, {operation: "unground"}), /once per hour/);

  // Crash Table 5 resolution (majorStorm speedboat +4, fixture 2d6=6, speed 25 -> mod -1, diff 4 -> +1, keel -1 -> total 9 majorSwamping).
  const crashMsg = await command("boatCrash", craft, {difficulty: 4});
  assert.match(crashMsg, /majorSwamping/);
  assert.equal(craft.system.turnState.boat.engineStoppedSwamped, true);
  assert.equal(craft.system.turnState.boat.waterSpaces, 3);
});

test("phase-5 turn end evaluates hydrofoils after deceleration (P2-2) and floods front-breached moving boats (P2-3)", async () => {
  const {craft} = await makeBoat("Flood Test", {
    speed: 40,
    extraDesign: {hydrofoils: true},
    items: [BOAT_PRESETS.bilgePump]
  });
  await command("build", craft);
  const boatToken = token(craft, 500, 500, 0);
  craft.system.speed = 50;
  await command("start", craft);
  // Breach underbody and front armor; leave bilge pump off first to verify hydrofoils raised at 50 mph prevent flooding.
  craft.system.armor.underbody.value = 0;
  craft.system.armor.front.value = 0;
  craft.system.turnState.boat = {bilgePumpOn: false, waterSpaces: 0, foilsRaised: false};

  // Turn 1 at 50 mph: hydrofoils lift (50 >= 35 mph) so NO water enters even with underbody/front breaches.
  for (let p = 1; p <= 5; p++) {
    await command("skipMovement", craft);
    await command("next", craft);
  }
  assert.equal(craft.system.turnState.boat.foilsRaised, true);
  assert.equal(craft.system.turnState.boat.waterSpaces ?? 0, 0);

  // Turn 2: slow to 40 mph and drop anchor (depth 0.5") so anchor bottoms and cuts speed to 25 mph at turn end.
  // Per P2-2, hydrofoils MUST settle BEFORE flooding runs because final turn-end speed is 25 < 35 mph!
  craft.system.speed = 40;
  await command("boatAnchor", craft, {mode: "drop", waterDepth: 0.5});
  for (let p = 1; p <= 5; p++) {
    await command("skipMovement", craft);
    await command("next", craft);
  }
  assert.equal(craft.system.speed, 25);
  assert.equal(craft.system.turnState.boat.foilsRaised, false);
  // Underbody breach took 1 space (fixture 1d6=3 <= 4) because foils settled before flooding!
  assert.equal(craft.system.turnState.boat.waterSpaces, 1);

  // Turn 3 (P2-3): retrieve anchor, move forward 1" on phase 1 with breached front armor -> front breach adds +1 space (and underbody +1 -> total 3)!
  await command("boatAnchor", craft, {mode: "retrieve"});
  await command("move", craft, {kind: "straight", distance: 1, tokenUuid: boatToken.uuid});
  assert.equal(craft.system.turnState.boat.turnForwardInches, 1);
  for (let p = 1; p <= 5; p++) {
    if (p > 1 || craft.system.turnState.spent < craft.system.turnState.allowance) await command("skipMovement", craft);
    await command("next", craft);
  }
  assert.equal(craft.system.turnState.boat.waterSpaces, 3); // 1 prior + 1 underbody + 1 front (1" forward)
  assert.equal(craft.system.turnState.boat.turnForwardInches, 0);

  // Verify recordBoatMove accumulates reverse & left/right maneuvers accurately.
  const moved = recordBoatMove(recordBoatMove({}, {kind: "bend", distance: 1, angle: -30}), {kind: "drift", distance: 1, drift: 0.25, reverse: true});
  assert.equal(moved.turnForwardInches, 1);
  assert.equal(moved.turnReverseInches, 1);
  assert.equal(moved.turnLeftManeuvers, 1);
  assert.equal(moved.turnRightManeuvers, 1);
});
