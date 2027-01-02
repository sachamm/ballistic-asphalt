// SPDX-License-Identifier: GPL-3.0-only
import {publicationSettingKey} from "../module/rules/publications.mjs";
// Service, turn-end and record-sheet tests for Compendium boats and personal watercraft (#28 Track C).
import test, {after, beforeEach} from "node:test";
import assert from "node:assert/strict";
import {BODIES, construction} from "../module/rules/construction.mjs";
import {BOAT_HULLS, WATERCRAFT_FRAMES, BOAT_PRESETS, boatBodyRow, watercraftBodyRow} from "../module/rules/boats.mjs";
import {bodyFacings} from "../module/rules/armor-locations.mjs";
import {LAND_WHEELS_MIN, vehicleUpdateRefusal} from "../module/rules/record-locks.mjs";
import {recordBoatMove} from "../module/services/boats.mjs";
import {resetGameplay, driver, vehicle, command, token, setRuleset, phases, gun, scene} from "./support/gameplay-fixture.mjs";
import {encounter} from "../module/services/gameplay.mjs";

for (const body of Object.keys(BOAT_HULLS)) BODIES[body] = boatBodyRow(body);
for (const body of Object.keys(WATERCRAFT_FRAMES)) BODIES[body] = watercraftBodyRow(body);
after(() => {
  for (const body of [...Object.keys(BOAT_HULLS), ...Object.keys(WATERCRAFT_FRAMES)]) delete BODIES[body];
});

beforeEach(resetGameplay);
beforeEach(()=>{const get=game.settings.get;game.settings.get=(s,k)=>k===publicationSettingKey("compendium-2e-1990")||get(s,k);});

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
  assert.equal(craft.system.turnState.boat.anchor, null);

  // Sea anchor deploy, cut loose consumes it, and redeploy is refused (P2-2).
  pilot.system.lastFired = "";
  const seaDeployed = await command("boatSeaAnchor", craft, {mode: "deploy", person: pilot.id});
  assert.match(seaDeployed, /deploys the sea anchor/);
  assert.equal(craft.system.turnState.boat.seaAnchor.deployed, true);
  pilot.system.lastFired = "";
  const seaCut = await command("boatSeaAnchor", craft, {mode: "cut", person: pilot.id});
  assert.match(seaCut, /cuts the sea anchor loose/);
  assert.equal(craft.system.turnState.boat.seaAnchor, null);
  assert.equal(craft.system.turnState.boat.seaAnchorsLost, 1);
  pilot.system.lastFired = "";
  await assert.rejects(command("boatSeaAnchor", craft, {mode: "deploy", person: pilot.id}), /No remaining working sea anchor/);

  // Grounding check requires explicit waterDepth, grounds hull, enforces 1-hour cooldown on failure,
  // and clears cooldown when freed so a future grounding can be attempted (P2-3).
  await assert.rejects(command("boatGrounding", craft, {operation: "check", bottom: "soft"}), /Provide a water depth/);
  const grounded = await command("boatGrounding", craft, {operation: "check", waterDepth: 0.25, bottom: "soft"});
  assert.match(grounded, /runs aground/);
  assert.equal(craft.system.turnState.boat.aground, true);
  assert.equal(craft.system.speed, 25); // 40 - 15 mph immediate

  const unground1 = await command("boatGrounding", craft, {operation: "unground"});
  assert.match(unground1, /remains aground/);
  await assert.rejects(command("boatGrounding", craft, {operation: "unground"}), /once per hour/);

  // Simulate freed roll (2d6=10) on a fresh grounding after clearing cooldown -> clears ungroundAttemptAt.
  craft.system.turnState.boat.aground = false;
  await command("boatGrounding", craft, {operation: "check", waterDepth: 0.25, bottom: "soft"});
  assert.equal(craft.system.turnState.boat.ungroundAttemptAt, undefined);
  const prevRoll = globalThis.Roll;
  globalThis.Roll = class { constructor(f) { this.formula = f; } async evaluate() { this.total = 12; this.dice = [{results: [{result: 6, active: true}, {result: 6, active: true}]}]; return this; } };
  try {
    const freed = await command("boatGrounding", craft, {operation: "unground"});
    assert.match(freed, /freed from the bottom/);
    assert.equal(craft.system.turnState.boat.aground, false);
    assert.equal(craft.system.turnState.boat.ungroundAttemptAt, undefined);
  } finally { globalThis.Roll = prevRoll; }

  // Crash Table 5 swamping updates floodStage and sinks the boat when reaching total spaces (P2-1).
  craft.system.speed = 25;
  craft.system.turnState.boat.waterSpaces = 18; // speedboat has 17+3=20 total spaces
  craft.system.turnState.crash = {kind: "skid", tireDamage: "2", total: 15};
  const crashMsg = await command("boatCrash", craft, {difficulty: 4});
  assert.equal(craft.system.turnState.crash, null);
  assert.match(crashMsg, /majorSwamping/);
  assert.match(crashMsg, /boat sinks!/);
  assert.equal(craft.system.turnState.boat.engineStoppedSwamped, true);
  assert.equal(craft.system.turnState.boat.waterSpaces, 21);
  assert.equal(craft.system.turnState.boat.floodStage, "sunk");
  assert.equal(craft.system.turnState.boat.sunk, true);
  assert.equal(craft.system.destroyed, true);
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

test("Codex P2 coverage: hydrofoil bonuses, continuing grounding decel, swamped engine block, sea-state modifiers & encounter restart preservation", async () => {
  const {craft} = await makeBoat("Hydro Foil", {
    speed: 50,
    extraDesign: {hydrofoils: true}
  });
  await command("build", craft);
  const baseTop = craft.system.topSpeed;
  const baseHC = craft.system.handlingClass;
  const boatToken = token(craft, 500, 500, 0);
  craft.system.speed = 50;
  await command("start", craft);

  // Turn 1 at 50 mph: hydrofoils lift and apply +20 mph topSpeed and +1 HC on the actor!
  for (let p = 1; p <= 5; p++) {
    await command("skipMovement", craft);
    await command("next", craft);
  }
  assert.equal(craft.system.turnState.boat.foilsRaised, true);
  assert.equal(craft.system.topSpeed, baseTop + 20);
  assert.equal(craft.system.handlingClass, baseHC + 1);

  // Sea state rough adds +D1 to maneuvers (D1 bend becomes D2) and -1 to firing.
  await command("boatSeaState", craft, {seaState: "rough", force: true});
  await command("move", craft, {kind: "bend", angle: 15, distance: 1, tokenUuid: boatToken.uuid});
  assert.equal(craft.system.turnState.maneuver, 2); // D1 bend + D1 rough seas

  // Advance to phase 2 so speed change runs before movement starts, and verify swamped engine blocks acceleration.
  await command("skipMovement", craft);
  await command("next", craft);
  craft.system.turnState.boat.engineStoppedSwamped = true;
  craft.system.speed = 10;
  await assert.rejects(command("speed", craft, {speed: 20}), /stopped from major swamping/);

  // Continuing aground decelerates -30 mph/turn at phase 5.
  craft.system.turnState.boat.engineStoppedSwamped = false;
  craft.system.turnState.boat.aground = true;
  craft.system.speed = 40;
  for (let p = 2; p <= 5; p++) {
    await command("skipMovement", craft);
    await command("next", craft);
  }
  assert.equal(craft.system.speed, 10); // 40 - 30 mph continuing aground
  assert.equal(craft.system.turnState.boat.foilsRaised, false);
  assert.equal(craft.system.topSpeed, baseTop);

  // Ending and restarting an encounter preserves persistent naval state (aground, waterSpaces) while resetting per-turn counters.
  craft.system.turnState.boat.waterSpaces = 4;
  craft.system.turnState.boat.turnForwardInches = 2;
  await command("end", craft);
  await command("start", craft);
  assert.equal(craft.system.turnState.boat.aground, true);
  assert.equal(craft.system.turnState.boat.waterSpaces, 4);
  assert.equal(craft.system.turnState.boat.turnForwardInches, 0);
});

for (const ruleset of ["classic-2014", "deluxe-1985"]) {
  test(ruleset + " with Compendium boats uses 2d6 on Table 5 and the effective sea state", async () => {
    setRuleset(ruleset);
    const {craft} = await makeBoat("Windward", {speed: 40});
    await command("start", craft);
    await command("boatSeaState", craft, {seaState: "majorStorm", force: true});
    craft.system.handling = -6;
    const report = await command("hazard", craft, {difficulty: 6});
    assert.match(report, /Crash Table 5 roll 2d6=6 .*total 13, Major storm.*capsized/);
    assert.equal(craft.system.turnState.boat.capsized, true);
    assert.equal(craft.system.turnState.crash ?? null, null);
  });
}

test("a failed bend saves both the boat movement and swamping", async () => {
  const {craft} = await makeBoat();
  await command("build", craft);
  const counter = token(craft, 500, 500, 0);
  craft.system.speed = 40;
  await command("start", craft);
  craft.system.handling = -6;
  const report = await command("move", craft, {kind: "bend", angle: 15, distance: 1, tokenUuid: counter.uuid});
  assert.match(report, /Crash Table 5.*minorSwamping/);
  assert.equal(craft.system.turnState.boat.turnForwardInches, 1);
  assert.equal(craft.system.turnState.boat.waterSpaces, 1);
  assert.equal(craft.system.speed, 30);
  assert.equal(craft.system.turnState.crash ?? null, null);
});

test("swamping during braking takes speed off the new speed", async () => {
  const {craft} = await makeBoat("Breakwater", {speed: 40});
  await command("start", craft);
  craft.system.handling = -6;
  const report = await command("speed", craft, {speed: 25});
  assert.match(report, /Crash Table 5.*minorSwamping/);
  assert.equal(craft.system.speed, 15);
  assert.equal(craft.system.turnState.crash ?? null, null);
});

test("personal watercraft suffer Table 5 speed loss without taking on water", async () => {
  const {craft} = await makeBoat("Skipper", {body: "watercraftMedium", plant: "boatMini", speed: 40});
  await command("start", craft);
  craft.system.handling = -6;
  const report = await command("hazard", craft, {difficulty: 3});
  assert.match(report, /Crash Table 5.*minorSwamping/);
  assert.equal(craft.system.turnState.boat.waterSpaces, 0);
  assert.equal(craft.system.speed, 30);
  assert.equal(craft.system.turnState.crash ?? null, null);
});

test("a boat cannot queue a controlled skid or resolve an old road crash afloat", async () => {
  const {craft} = await makeBoat();
  const counter = token(craft, 500, 500, 0);
  await command("start", craft);
  for (const kind of ["controlledSkid", "controlledSwerve"]) {
    await assert.rejects(command("move", craft, {kind, angle: 15, distance: 1, skid: 1, tokenUuid: counter.uuid}), /cannot perform a controlled skid/);
  }
  craft.system.turnState.crash = {kind: "skid", tireDamage: "2"};
  await assert.rejects(command("crash", craft, {tokenUuid: counter.uuid}), /road crash cannot be resolved afloat/);
  assert.equal(craft.system.turnState.spent ?? 0, 0);
});

test("an external keel eases the hazard and supplies calm water to Table 5", async () => {
  const {craft} = await makeBoat("Keel", {speed: 40, extraDesign: {externalKeel: true}});
  await command("start", craft);
  await command("boatSeaState", craft, {seaState: "stormy", force: true});
  craft.system.handling = -6;
  const report = await command("hazard", craft, {difficulty: 6});
  assert.match(report, /Crash Table 5.*total 7, Calm seas, D4.*minorSwampingFishtail/);
  assert.equal(craft.system.turnState.crash ?? null, null);
});

test("a severe afloat hazard can destroy the craft without queuing a road crash", async () => {
  const {craft} = await makeBoat("Breaker", {speed: 40});
  await command("start", craft);
  craft.system.handling = -6;
  const report = await command("hazard", craft, {difficulty: 13});
  assert.match(report, /Crash Table 5.*disaster/);
  assert.equal(craft.system.turnState.boat.sunk, true);
  assert.equal(craft.system.destroyed, true);
  assert.equal(craft.system.turnState.crash ?? null, null);
});

test("manual Table 5 uses speed magnitude in reverse and keeps the direction after swamping", async () => {
  const {craft} = await makeBoat();
  await command("start", craft);
  craft.system.speed = -20;
  const report = await command("boatCrash", craft, {difficulty: 3});
  assert.match(report, /Crash Table 5.*total 4,.*minorSwamping/);
  assert.equal(craft.system.speed, -10);
});

test("swamping to a stop saves the braking phase and the new flooding together", async () => {
  const {craft} = await makeBoat("Breakwater", {speed: 40});
  await command("start", craft);
  craft.system.handling = -6;
  const report = await command("speed", craft, {speed: 10});
  assert.match(report, /Crash Table 5.*majorSwamping/);
  assert.equal(craft.system.speed, 0);
  assert.equal(craft.system.turnState.boat.waterSpaces, 3);
  assert.equal(craft.system.turnState.stopStamp, 5);
  assert.equal(craft.system.turnState.crash ?? null, null);
});

test("Deluxe naval control uses the original speed and swamping follows braking", async () => {
  setRuleset("deluxe-1985");
  const {craft} = await makeBoat("Breakwater", {speed: 40});
  await command("start", craft);
  craft.system.handling = -6;
  const report = await command("speed", craft, {speed: 20});
  assert.match(report, /control target 5/);
  assert.match(report, /Crash Table 5.*minorSwamping/);
  assert.equal(craft.system.speed, 10);
});

test("minor swamping at 10 mph starts the stationary turn needed to reverse", async () => {
  const {craft} = await makeBoat();
  await command("build", craft);
  craft.system.speed = 10;
  await command("start", craft);
  assert.match(await command("boatCrash", craft, {difficulty: 3}), /minorSwamping/);
  assert.equal(craft.system.speed, 0);
  await assert.rejects(command("speed", craft, {speed: -5}), /stop|stationary/i);
  await phases(5);
  assert.equal(craft.system.turnState.stoppedTurn, true);
  await command("speed", craft, {speed: -5});
  assert.equal(craft.system.speed, -5);
});

test("a non-braking loss that swamps the boat to a stop records the phase", async () => {
  const {craft} = await makeBoat();
  await command("start", craft);
  craft.system.speed = 30;
  craft.system.handling = -6;
  assert.match(await command("hazard", craft, {difficulty: 6}), /majorSwamping/);
  assert.equal(craft.system.speed, 0);
  assert.equal(craft.system.turnState.stopStamp, 5);
});

for (const [difficulty, penalty] of [[2, -3], [5, -6], [10, null]]) {
  test("a Table 5 loss at D" + difficulty + " enforces its aimed fire restriction", async () => {
    const {pilot, craft} = await makeBoat("Firer", {speed: 40});
    const other = driver("Target pilot"), target = vehicle("Target", other);
    game.actors.push(other, target);
    const weapon = await gun(craft);
    canvas.scene = scene;
    token(craft, 500, 500, 0);
    const counter = token(target, 500, 100, 180);
    await command("start");
    craft.system.handling = -6;
    await command("hazard", craft, {difficulty});
    await command("skipMovement", craft);
    const fire = () => command("attack", craft, {itemId: weapon.id, person: pilot.id, targetUuid: counter.uuid, side: "front"});
    if (penalty === null) await assert.rejects(fire(), /crash prevents aimed fire/);
    else assert.match(await fire(), new RegExp('"other":' + penalty + '(,|})'));
    assert.equal(craft.system.turnState.firePenalty, penalty);
    assert.equal(craft.system.turnState.crash ?? null, null);
  });
}

test("manual Table 5 preserves the stricter firing restriction until turn end", async () => {
  const {craft} = await makeBoat("Firer", {speed: 40});
  await command("start", craft);
  await command("boatCrash", craft, {difficulty: 5});
  assert.equal(craft.system.turnState.firePenalty, -6);
  await command("boatCrash", craft, {difficulty: 3});
  assert.equal(craft.system.turnState.firePenalty, -6);
  await command("boatCrash", craft, {modifier: 10});
  await command("boatCrash", craft, {difficulty: 1});
  assert.equal(craft.system.turnState.firePenalty, null);
  await phases(5);
  assert.equal(craft.system.turnState.firePenalty, 0);
});
