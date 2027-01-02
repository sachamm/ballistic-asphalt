// SPDX-License-Identifier: GPL-3.0-only
// Gameplay service tests for Compendium hovercraft in play (#28 Track C).
import test, {beforeEach, after} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay, setRuleset, vehicle, driver, token, gun, command} from "./support/gameplay-fixture.mjs";
import {execute, encounter, phaseKey} from "../module/services/gameplay.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {BODIES} from "../module/rules/construction.mjs";
import {HOVER_BODIES, hoverBodyRow} from "../module/rules/hovercraft.mjs";
import {hoverManeuverModifier, hoverAccelerationRefusal, hoverSheetStatus} from "../module/services/hovercraft.mjs";

for (const body of Object.keys(HOVER_BODIES)) BODIES[body] = hoverBodyRow(body);
after(() => {
  for (const body of Object.keys(HOVER_BODIES)) delete BODIES[body];
});

let queuedRolls = [];
function queueRolls(...values) { queuedRolls.push(...values); }
function installDeterministicRoll() {
  const OriginalRoll = globalThis.Roll;
  globalThis.Roll = class DeterministicRoll extends OriginalRoll {
    constructor(formula) { super(formula); }
    async evaluate() {
      const next = queuedRolls.length ? queuedRolls.shift() : 3;
      this.total = next;
      this.dice = [{results: [{result: next}]}];
      return this;
    }
  };
}

beforeEach(() => {
  queuedRolls = [];
  resetGameplay();
  installDeterministicRoll();
});

async function makeHovercraft({name = "Skimmer", body = "hoverStandard", thrustFans = 3, verticalStabilizer = false, speed = 40, armor = {front: 15, left: 10, right: 10, rear: 10, top: 10, underbody: 15}, start = true} = {}) {
  const pilot = driver(`${name} Pilot`);
  const craft = vehicle(name, pilot);
  game.actors.push(pilot, craft);
  craft.system.design = {
    ...craft.system.design,
    body,
    plant: body === "hoverCargo" ? "boatHeavyDuty" : "boatSuper",
    thrustFans,
    verticalStabilizer,
    wheels: 0
  };
  for (const [face, pts] of Object.entries(armor)) {
    craft.system.armor[face] = {value: pts, max: pts, metal: 0, metalMax: 0};
  }
  await command("build", craft, {});
  craft.system.speed = speed;
  if (start) await command("start", craft, {});
  return {craft, pilot};
}

test("Deluxe reveal also closes vector thrust for a hovercraft that did not lock", async () => {
  const {craft} = await makeHovercraft({speed: 30, start: false});
  setRuleset("deluxe-1985");
  const get = game.settings.get;
  game.settings.get = (s,k) => k === publicationSettingKey("compendium-2e-1990") || get(s,k);
  await command("start", craft);
  await command("revealSpeeds");
  await assert.rejects(command("hoverVectorAccelerate", craft, {acceleration: 5}), /already been revealed/i);
  assert.equal(craft.system.speed, 30);
});

test("hoverVectorAccelerate updates speed, vector heading, side-thrust hazard and blocks invalid states", async () => {
  const {craft} = await makeHovercraft({speed: 30});
  craft.system.handling = 4;

  // Side-forward thrust at 90° (10 mph): speed roundUp2_5(30 + 5) = 35, ratio 1/3 -> 30° shift, D2 hazard.
  const msg = await command("hoverVectorAccelerate", craft, {acceleration: 10, facing: 90, vectorHeading: 0});
  assert.match(msg, /sideForward thrust.*35 mph.*vector 30°.*D2/i);
  assert.equal(craft.system.speed, 35);
  assert.equal(craft.system.turnState.hover.vectorHeading, 30);
  assert.equal(craft.system.handling, 2);

  // Second thrust in the same turn is refused (as is a standard speed change in the same turn).
  await assert.rejects(command("hoverVectorAccelerate", craft, {acceleration: 5}), /once per turn/i);
  await assert.rejects(command("speed", craft, {speed: 40}), /already changed|once per turn/i);

  // Advance to turn 2 to test power/fuel checks and non-GM heading forge refusal.
  for (let i = 0; i < 5; i++) {
    await command("skipMovement", craft, {});
    await command("next", craft, {});
  }

  // Non-GM owner cannot forge facing or vectorHeading, and zero-acceleration thrust is refused.
  const playerUser = {id: "player1", isGM: false};
  craft.testUserPermission = () => true;
  await assert.rejects(execute({action: "hoverVectorAccelerate", actorUuid: craft.uuid, payload: {phase: phaseKey(encounter()), acceleration: 0}}, playerUser), /positive acceleration/i);
  await assert.rejects(execute({action: "hoverVectorAccelerate", actorUuid: craft.uuid, payload: {phase: phaseKey(encounter()), acceleration: 5, vectorHeading: 180}}, playerUser), /Only the GM may override/i);
  await assert.rejects(execute({action: "hoverRotate", actorUuid: craft.uuid, payload: {phase: phaseKey(encounter()), angle: 30, facing: 180}}, playerUser), /Only the GM may override/i);

  // Reverse vector acceleration fires along facing + 180° (decelerating when aligned with vector).
  const revMsg = await command("hoverVectorAccelerate", craft, {acceleration: 10, reverse: true});
  assert.match(revMsg, /backward thrust/i);
  assert(craft.system.speed < 35);

  // Fresh craft: player rotates 90° with no saved hover state -> initial vector (0°) is preserved, so next thrust is sideForward with D2 hazard!
  await command("end", craft, {});
  const {craft: drifter} = await makeHovercraft({name: "Drifter", speed: 30});
  drifter.testUserPermission = () => true;
  drifter.system.handling = 4;
  await execute({action: "hoverRotate", actorUuid: drifter.uuid, payload: {phase: phaseKey(encounter()), angle: 90}}, playerUser);
  assert.equal(drifter.system.turnState.hover.facing, 90);
  assert.equal(drifter.system.turnState.hover.vectorHeading, 0);
  const sideMsg = await execute({action: "hoverVectorAccelerate", actorUuid: drifter.uuid, payload: {phase: phaseKey(encounter()), acceleration: 10}}, playerUser);
  assert.match(sideMsg, /sideForward thrust.*35 mph.*vector 30°.*D2/i);
  assert.equal(drifter.system.handling, 0); // 4 - 2 (rotate) - 2 (side-thrust D2)

  // Turning ignition off or draining power refuses powered vector thrust.
  for (let i = 0; i < 5; i++) {
    await command("skipMovement", craft, {});
    await command("skipMovement", drifter, {});
    await command("next", craft, {});
  }
  craft.system.ignition = {running: false};
  await assert.rejects(command("hoverVectorAccelerate", craft, {acceleration: 5}), /running operational power unit/i);
  craft.system.ignition = {running: true};
  const savedPower = craft.system.power.value;
  craft.system.power.value = 0;
  await assert.rejects(command("hoverVectorAccelerate", craft, {acceleration: 5}), /running operational power unit/i);
  craft.system.power.value = savedPower;

  // Non-hovercraft vehicle is refused.
  const carPilot = driver("Car Driver");
  const car = vehicle("Sedan", carPilot);
  game.actors.push(carPilot, car);
  await assert.rejects(command("hoverVectorAccelerate", car, {acceleration: 5}), /applies only to hovercraft/i);
});

test("hoverRotate enforces vertical stabilizer 60+ mph speed gate and top armor integrity", async () => {
  const {craft} = await makeHovercraft({verticalStabilizer: true, speed: 50, armor: {top: 10, underbody: 10}});
  craft.system.handling = 4;

  // Below 60 mph: stabilizer inactive -> D2 rotation.
  assert.equal(hoverManeuverModifier(craft), 0);
  const slow = await command("hoverRotate", craft, {angle: 45, facing: 0});
  assert.match(slow, /D2/);
  assert.equal(craft.system.handling, 2);
  assert.equal(craft.system.turnState.hover.facing, 45);

  // At 60+ mph: stabilizer active -> D1 rotation and -1 maneuver modifier.
  craft.system.speed = 60;
  craft.system.handling = 4;
  assert.equal(hoverManeuverModifier(craft), -1);
  const fast = await command("hoverRotate", craft, {angle: -45});
  assert.match(fast, /D1/);
  assert.equal(craft.system.handling, 3);
  assert.equal(craft.system.turnState.hover.facing, 0);

  // Depleting top armor deactivates the vertical stabilizer even before targeting it directly.
  craft.system.armor.top.value = 0;
  assert.equal(hoverManeuverModifier(craft), 0);
  craft.system.armor.top.value = 10;
  assert.equal(hoverManeuverModifier(craft), -1);

  // Destroying stabilizer removes bonus.
  await command("hoverDamagePart", craft, {part: "verticalStabilizer"});
  assert.equal(hoverManeuverModifier(craft), 0);
  const afterLoss = await command("hoverRotate", craft, {angle: 30});
  assert.match(afterLoss, /D2/);

  // Invalid angle 0 or > 90 refused.
  await assert.rejects(command("hoverRotate", craft, {angle: 0}), /non-zero/i);
  await assert.rejects(command("hoverRotate", craft, {angle: 120}), /Rotation angle/i);
});

test("hoverEmergencyBrake drags skirts or shuts off power, damaging skirts/underbody and collapsing plenum", async () => {
  const {craft} = await makeHovercraft({speed: 50, armor: {underbody: 15}});
  craft.system.handling = 4;

  // Trailing skirt drag: -5 mph, D3 hazard, 1d6=4 to rear skirt (20 -> 16 DP).
  queueRolls(4);
  const drag = await command("hoverEmergencyBrake", craft, {mode: "trailing"});
  assert.match(drag, /trailing braking.*-5 mph to 45 mph.*D3/i);
  assert.equal(craft.system.speed, 45);
  assert.equal(craft.system.handling, 1);
  assert.equal(craft.system.turnState.hover.skirts.rear.value, 16);

  // Power shutoff: -30 mph, 2d6=8 to all skirts, 1d6=5 to underbody (15 -> 10), D5 hazard (1d6=6 control passes), plenum collapses, ignition stops.
  queueRolls(8, 5, 6);
  const off = await command("hoverEmergencyBrake", craft, {mode: "powerOff"});
  assert.match(off, /powerOff braking.*-30 mph to 15 mph.*D5.*plenum collapsed/i);
  assert.equal(craft.system.speed, 15);
  assert.equal(craft.system.armor.underbody.value, 10);
  assert.equal(craft.system.turnState.hover.plenumCollapsed, true);
  assert.equal(craft.system.ignition.running, false);
  assert.match(hoverAccelerationRefusal(craft.system), /plenum chamber has collapsed/i);
  await assert.rejects(command("speed", craft, {speed: 25}), /running operational power unit/i);
  craft.system.ignition.running = true;
  await assert.rejects(command("speed", craft, {speed: 25}), /plenum chamber has collapsed/i);

  // Reverse speed sign is preserved on emergency braking, and trailingAndAdjacent always damages all 3 geometric skirts.
  craft.system.speed = -20;
  craft.system.handling = 4;
  const beforeRear = craft.system.turnState.hover.skirts.rear.value;
  const beforeLeft = craft.system.turnState.hover.skirts.left.value;
  const beforeRight = craft.system.turnState.hover.skirts.right.value;
  queueRolls(3);
  await command("hoverEmergencyBrake", craft, {mode: "trailingAndAdjacent", trailingSkirt: "rear", skirts: ["rear"]});
  assert.equal(craft.system.speed, -10);
  assert.equal(craft.system.turnState.hover.skirts.rear.value, Math.max(0, beforeRear - 3));
  assert.equal(craft.system.turnState.hover.skirts.left.value, Math.max(0, beforeLeft - 3));
  assert.equal(craft.system.turnState.hover.skirts.right.value, Math.max(0, beforeRight - 3));

  // Skirt-dragging that strips a second side triggers ground-impact damage (2d6 remaining skirts, 1d6 underbody) and D5 control check.
  await command("end", craft, {});
  const {craft: fragile} = await makeHovercraft({name: "Fragile", speed: 40, armor: {underbody: 15}});
  await command("hoverDamagePart", fragile, {part: "skirt", position: "left", damage: 20}); // 1st side gone
  await command("hoverDamagePart", fragile, {part: "skirt", position: "rear", damage: 18}); // 2 DP left on rear
  const frontBefore = fragile.system.turnState.hover.skirts.front.value;
  // At speed 40 and handling -6, D5 control check needs 4+ on 1d6: roll 1 (fail) then 2d6=5 on Crash Table 6 (total 5 + 2 = 7: rotate90, firePenalty -6).
  queueRolls(4, 7, 5, 1, 5);
  const collapseMsg = await command("hoverEmergencyBrake", fragile, {mode: "trailing", trailingSkirt: "rear"});
  assert.match(collapseMsg, /plenum collapsed!.*ground drop: 7 dmg.*5 dmg to underbody.*Crash Table 6/i);
  assert.equal(fragile.system.turnState.hover.plenumCollapsed, true);
  assert.equal(fragile.system.turnState.hover.skirts.front.value, Math.max(0, frontBefore - 7));
  assert.equal(fragile.system.armor.underbody.value, 10);
  assert.equal(fragile.system.turnState.firePenalty, -6);
});

test("hoverDamagePart handles thrust fan loss, lift fan plenum collapse and oversized vs small skirt loss", async () => {
  const {craft} = await makeHovercraft({thrustFans: 2, speed: 40, armor: {underbody: 15}});
  const startHC = craft.system.handlingClass;

  // Standard hover fanDP = 4. Roll 6 -> 2 dmg (2 left), roll 6 -> 2 dmg (0 left -> fan #1 destroyed, -1 HC).
  await command("hoverDamagePart", craft, {part: "thrustFan", fanIndex: 0, roll: 6});
  assert.equal(craft.system.handlingClass, startHC);
  await command("hoverDamagePart", craft, {part: "thrustFan", fanIndex: 0, roll: 6});
  assert.equal(craft.system.handlingClass, startHC - 1);
  assert.equal(craft.system.turnState.hover.thrustFansAlive, 1);

  // Destroy second thrust fan -> 0 thrust fans alive, blocks acceleration.
  await command("hoverDamagePart", craft, {part: "thrustFan", fanIndex: 1, roll: 6});
  await command("hoverDamagePart", craft, {part: "thrustFan", fanIndex: 1, roll: 6});
  assert.equal(craft.system.turnState.hover.thrustFansAlive, 0);
  assert.match(hoverAccelerationRefusal(craft.system), /All thrust fans are destroyed/i);
  await assert.rejects(command("hoverVectorAccelerate", craft, {acceleration: 5}), /All thrust fans are destroyed/i);

  // Oversized hover: destroying only left skirt leaves leftBack intact (no HC penalty), then destroying leftBack drops HC by 2.
  await command("end", craft, {});
  const {craft: cargo} = await makeHovercraft({name: "CargoHover", body: "hoverCargo", speed: 30, armor: {underbody: 20}, start: true});
  const cargoHC = cargo.system.handlingClass;
  await command("hoverDamagePart", cargo, {part: "skirt", position: "left", damage: 32});
  assert.equal(cargo.system.handlingClass, cargoHC);
  await command("hoverDamagePart", cargo, {part: "skirt", position: "leftBack", damage: 32});
  assert.equal(cargo.system.handlingClass, cargoHC - 2);
  assert.equal(cargo.system.handling, -6);
  assert.equal(cargo.system.turnState.hover.plenumCollapsed, false);

  // Stripping second side (rear) collapses plenum and rolls 2d6 skirt + 1d6 underbody damage + D5 control check (2d6 crash if auto-failed).
  queueRolls(6, 4, 4);
  await command("hoverDamagePart", cargo, {part: "skirt", position: "rear", damage: 32});
  assert.equal(cargo.system.turnState.hover.plenumCollapsed, true);
  assert.equal(cargo.system.armor.underbody.value, 16);
});

test("hovercraft connects counter rotation/vector movement, movementStarted gate, Crash Table 6 firing penalties and single coasting", async () => {
  const {craft} = await makeHovercraft({name: "VectorRunner", speed: 40, start: false});
  const targetDriver = driver("Target Pilot");
  const targetCar = vehicle("Target", targetDriver);
  game.actors.push(targetDriver, targetCar);
  await gun(craft);
  const weapon = craft.items.find(i => i.type === "weapon");
  const craftTok = token(craft, 500, 500, 0);
  const targetTok = token(targetCar, 500, 300, 0);
  await command("start", craft, {});

  // Rotate 90° -> updates actual token rotation to 90° while keeping travel vector at 0° (north).
  craft.system.handling = 4;
  await command("hoverRotate", craft, {angle: 90});
  assert.equal(craftTok.rotation, 90);
  assert.equal(craft.system.turnState.hover.vectorHeading, 0);

  // Moving straight advances 1 full grid unit (100 px) along vectorHeading (0° = negative Y) while keeping counter facing at 90°!
  const startX = craftTok.x, startY = craftTok.y;
  await command("move", craft, {tokenUuid: craftTok.uuid, kind: "straight", distance: 1});
  assert.equal(craftTok.rotation, 90);
  assert(Math.abs(craftTok.x - startX) < 1, `expected north drift along vector 0°, x moved from ${startX} to ${craftTok.x}`);
  assert(Math.abs((startY - craftTok.y) - 100) < 1, `expected 1-inch (100 px) north move along vector, moved ${startY - craftTok.y}`);

  // Movement has started this phase -> hoverVectorAccelerate is refused just like speed!
  await assert.rejects(command("hoverVectorAccelerate", craft, {acceleration: 5}), /before movement starts/i);

  // Advance a phase and test reverse straight move: negative speed moves +100 px south (vectorHeading + 180°) while keeping facing 90°!
  await command("skipMovement", targetCar, {});
  await command("next", craft, {});
  craft.system.speed = -40;
  const revStartY = craftTok.y;
  await command("move", craft, {tokenUuid: craftTok.uuid, kind: "straight", distance: 1});
  assert.equal(craftTok.rotation, 90);
  assert(Math.abs((craftTok.y - revStartY) - 100) < 1, `expected 1-inch (100 px) south reverse move, moved ${craftTok.y - revStartY}`);
  craft.system.speed = 40;

  // Crash Table 6 spinout persists firePenalty: null and blocks aimed weapon fire!
  queueRolls(9);
  await command("hoverCrash", craft, {difficulty: 3});
  assert.equal(craft.system.turnState.firePenalty, null);
  assert.equal(craft.system.turnState.specialAimBlocked, true);
  await assert.rejects(command("attack", craft, {
    tokenUuid: craftTok.uuid, targetUuid: targetTok.uuid, itemId: weapon.id
  }), /prevents aimed fire/i);

  // Unpowered hovercraft loses 5 mph ONCE at turn end (no double coasting with generic engine-out loss).
  craft.system.turnState.hover.spinout = false;
  craft.system.speed = 40;
  craft.system.ignition = {running: false};
  for (let i = 0; i < 5; i++) {
    await command("skipMovement", craft, {});
    await command("skipMovement", targetCar, {});
    await command("next", craft, {});
  }
  assert.equal(craft.system.speed, 35); // NOT 30!

  // Reverse with NO stored vector: rotate 90° then move straight -> still moves backward (+100 px south, NOT doubly flipped north!).
  await command("end", craft, {});
  craft.system.speed = 0;
  const {craft: backer} = await makeHovercraft({name: "Backer", speed: -20, start: false});
  const backTok = token(backer, 1000, 500, 0);
  await command("start", backer, {});
  backer.system.handling = 4;
  await command("hoverRotate", backer, {angle: 90});
  assert.equal(backer.system.turnState.hover.vectorHeading, 0);
  const backStartY = backTok.y;
  await command("move", backer, {tokenUuid: backTok.uuid, kind: "straight", distance: 1});
  assert.equal(backTok.rotation, 90);
  assert(Math.abs((backTok.y - backStartY) - 100) < 1, `expected reverse move +100 px south, got ${backTok.y - backStartY}`);
});

test("hoverCrash, phase-5 turn end deceleration, encounter restart persistence and sheet status work end-to-end", async () => {
  const {craft} = await makeHovercraft({speed: 40});

  // Crash Table 6: 2d6=9 at 40 mph (mod 0) -> spinout (-5 mph/turn, handling -6, blocks acceleration).
  queueRolls(9);
  const crashMsg = await command("hoverCrash", craft, {difficulty: 3});
  assert.match(crashMsg, /spinout/i);
  assert.equal(craft.system.turnState.hover.spinout, true);
  assert.equal(craft.system.handling, -6);
  await assert.rejects(command("speed", craft, {speed: 50}), /spinning out/i);

  const advanceTurn = async () => {
    for (let i = 0; i < 5; i++) {
      await command("skipMovement", craft, {});
      await command("next", craft, {});
    }
  };

  // Advance through phases 1..5 to trigger phase-5 hoverEndTurn (-5 mph spinout decel: 40 -> 35).
  await advanceTurn();
  assert.equal(craft.system.speed, 35);
  assert.equal(craft.system.turnState.hover.spinout, true);

  // Drop speed to 5 and advance a full turn -> stops at 0 and clears spinout.
  craft.system.speed = 5;
  await advanceTurn();
  assert.equal(craft.system.speed, 0);
  assert.equal(craft.system.turnState.hover.spinout, false);

  // Natural coasting: speed 25 without thrust loses 5 mph at turn end; using vector thrust or standard speed prevents coasting.
  craft.system.speed = 25;
  await advanceTurn();
  assert.equal(craft.system.speed, 20);
  await command("hoverVectorAccelerate", craft, {acceleration: 5, facing: 0, vectorHeading: 0});
  assert.equal(craft.system.speed, 25);
  await advanceTurn();
  assert.equal(craft.system.speed, 25);
  await command("speed", craft, {speed: 30});
  await advanceTurn();
  assert.equal(craft.system.speed, 30);

  // Destroy a thrust fan (-1 HC) and lift fan -> plenum collapses; confirm -30 mph/turn skid (once, not -35) and restart persistence.
  const hcBefore = craft.system.handlingClass;
  await command("hoverDamagePart", craft, {part: "thrustFan", fanIndex: 0, roll: 6});
  await command("hoverDamagePart", craft, {part: "thrustFan", fanIndex: 0, roll: 6});
  assert.equal(craft.system.handlingClass, hcBefore - 1);
  queueRolls(7, 3, 6); // 2d6 skirt, 1d6 underbody, 1d6 control check (at speed 30, handling -6 -> auto-fail/2d6)
  await command("hoverDamagePart", craft, {part: "liftFan", roll: 6});
  await command("hoverDamagePart", craft, {part: "liftFan", roll: 6});
  assert.equal(craft.system.turnState.hover.plenumCollapsed, true);
  craft.system.speed = 50;
  craft.system.ignition = {running: false};
  await advanceTurn();
  assert.equal(craft.system.speed, 20); // -30 mph collapsed plenum ground skid (not -35 with engine-out)
  await command("end", craft, {});
  await command("start", craft, {});
  assert.equal(craft.system.handlingClass, hcBefore - 1);
  assert.equal(craft.system.turnState.hover.plenumCollapsed, true);
  assert.equal(craft.system.turnState.hover.liftFanAlive, false);
  assert.equal(craft.system.turnState.hover.thrustUsedTurn, undefined);

  // All thrust fans lost (plenum intact) decelerates -5 mph/turn while hovering.
  await command("end", craft, {});
  const {craft: noFans} = await makeHovercraft({name: "Drifter2", thrustFans: 2, speed: 30});
  await command("hoverDamagePart", noFans, {part: "thrustFan", fanIndex: 0, roll: 6});
  await command("hoverDamagePart", noFans, {part: "thrustFan", fanIndex: 0, roll: 6});
  await command("hoverDamagePart", noFans, {part: "thrustFan", fanIndex: 1, roll: 6});
  await command("hoverDamagePart", noFans, {part: "thrustFan", fanIndex: 1, roll: 6});
  assert.equal(noFans.system.turnState.hover.thrustFansAlive, 0);
  for (let i = 0; i < 5; i++) {
    await command("skipMovement", craft, {});
    await command("skipMovement", noFans, {});
    await command("next", noFans, {});
  }
  assert.equal(noFans.system.speed, 25);

  // Sheet status summary.
  const status = hoverSheetStatus(craft.system);
  assert.equal(status.plenumCollapsed, true);
  assert.equal(status.liftFanAlive, false);
  assert.equal(status.rearTurretBlocked, true);
  assert.equal(hoverSheetStatus({design: {body: "midsize"}}), null);
});
