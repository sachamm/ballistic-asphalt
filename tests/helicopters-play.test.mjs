// SPDX-License-Identifier: GPL-3.0-only
// Gameplay service tests for Compendium helicopters and grasshoppers in play (#28 Track C).
import test, {beforeEach, after} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay, vehicle, driver, token, gun, command} from "./support/gameplay-fixture.mjs";
import {execute, encounter, phaseKey} from "../module/services/gameplay.mjs";
import {BODIES} from "../module/rules/construction.mjs";
import {BOAT_HULLS, boatBodyRow} from "../module/rules/boats.mjs";
import {HELICOPTER_BODIES, HELICOPTER_PRESETS, helicopterBodyRow} from "../module/rules/helicopters.mjs";
import {
  heliHandlingBonus, heliManeuverModifier, heliHazardReduction,
  heliEffectiveTopSpeed, heliBombBayOpen, helicopterSheetStatus
} from "../module/services/helicopters.mjs";

const added = [];
for (const body of Object.keys(HELICOPTER_BODIES)) {
  if (!Object.hasOwn(BODIES, body)) { BODIES[body] = helicopterBodyRow(body); added.push(body); }
}
if (!Object.hasOwn(BODIES, "speedboat")) { BODIES.speedboat = boatBodyRow("speedboat"); added.push("speedboat"); }
after(() => {
  for (const body of added) delete BODIES[body];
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

async function advanceTurn(...actors) {
  for (let i = 0; i < 5; i++) {
    for (const actor of actors) await command("skipMovement", actor, {});
    await command("next", actors[0], {});
  }
}

async function makeHelicopter({
  name = "Kestrel",
  body = "heliSmall",
  plant = "heliSmall",
  pilotSkill = 0,
  cacr = false,
  improvedTail = false,
  maneuverFoils = 0,
  pontoons = false,
  retractableLandingGear = false,
  items = [],
  armor = {front: 15, left: 10, right: 10, rear: 10, top: 10, underbody: 15},
  start = true
} = {}) {
  const pilot = driver(`${name} Pilot`);
  if (pilotSkill >= 0) {
    pilot.system.campaign = {
      ...(pilot.system.campaign ?? {}),
      skills: [{key: "helicopterPilot", level: pilotSkill}]
    };
  }
  const craft = vehicle(name, pilot);
  game.actors.push(pilot, craft);
  craft.system.design = {
    ...craft.system.design,
    body,
    plant,
    wheels: retractableLandingGear ? 3 : 0,
    cacr,
    improvedTail,
    maneuverFoils,
    pontoons,
    retractableLandingGear
  };
  for (const [face, pts] of Object.entries(armor)) {
    craft.system.armor[face] = {value: pts, max: pts, metal: 0, metalMax: 0};
  }
  if (items.length) await craft.createEmbeddedDocuments("Item", items);
  await command("build", craft, {});
  craft.system.speed = 0;
  if (start) await command("start", craft, {});
  return {craft, pilot};
}

test("untrained pilot is refused from helicopter takeoff and flight speed changes (pp. 27, 41)", async () => {
  const {craft} = await makeHelicopter({pilotSkill: -1});
  await assert.rejects(command("heliTakeoff", craft, {}), /Helicopter Pilot skill/i);
  await assert.rejects(command("speed", craft, {speed: 10}), /Helicopter Pilot skill/i);
});

test("takeoff sequence progresses through warm-up and liftoff for helicopters and unfold for grasshoppers (pp. 26, 74)", async () => {
  const {craft} = await makeHelicopter({pilotSkill: 1});
  // Grounded helicopter cannot change speed before liftoff.
  await assert.rejects(command("speed", craft, {speed: 10}), /must complete takeoff/i);

  const startMsg = await command("heliTakeoff", craft, {});
  assert.match(startMsg, /3 turns warm-up/i);
  assert.equal(craft.system.turnState.heli.flightPhase, "warmingUp");
  assert.equal(craft.system.turnState.heli.warmupTurnsLeft, 3);

  // Advance 3 turns of warm-up -> transitions to liftoff.
  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.warmupTurnsLeft, 2);
  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.warmupTurnsLeft, 1);
  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.flightPhase, "liftoff");
  assert.equal(craft.system.turnState.heli.warmedUp, true);

  // 4th turn end -> airborne at 0.25" altitude and acceleration speed (10 mph).
  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.airborne, true);
  assert.equal(craft.system.turnState.heli.altitude, 0.25);
  assert.equal(craft.system.turnState.heli.dustingActive, true);
  assert.equal(craft.system.speed, 10);

  // Grasshopper adds 1 full turn to unfold rotors before 3-turn warm-up (p. 74).
  const pilot2 = driver("Hopper Pilot");
  pilot2.system.campaign = {skills: [{key: "helicopterPilot", level: 0}]};
  const hopper = vehicle("Hopper", pilot2);
  game.actors.push(pilot2, hopper);
  hopper.system.design = {...hopper.system.design, body: "midsize", chassis: "heavy", plant: "heliMini", grasshopper: true, wheels: 4};
  for (const face of ["front", "rear", "left", "right", "top", "underbody"]) {
    hopper.system.armor[face] = {value: 5, max: 5, metal: 0, metalMax: 0};
  }
  await command("end", hopper, {});
  await command("build", hopper, {});
  await command("start", hopper, {});

  const hopMsg = await command("heliTakeoff", hopper, {});
  assert.match(hopMsg, /1 turn unfold/i);
  assert.equal(hopper.system.turnState.heli.flightPhase, "unfolding");
  await advanceTurn(craft, hopper);
  assert.equal(hopper.system.turnState.heli.flightPhase, "warmingUp");
  assert.equal(hopper.system.turnState.heli.warmupTurnsLeft, 3);
});

test("heliAltitude enforces climb, descent, dive, pullout, landing, movementStarted and speed caps (pp. 26-27)", async () => {
  const {craft} = await makeHelicopter({pilotSkill: 1});
  // Put helicopter airborne at 2" altitude, 40 mph.
  await craft.update({
    "system.speed": 40,
    "system.handling": 4,
    "system.turnState.heli": {
      airborne: true, altitude: 2, diveSpeed: 0, flightPhase: "airborne", warmedUp: true,
      mainRotorDP: 5, mainRotorMaxDP: 5, tailRotorDP: 3, tailRotorMaxDP: 3,
      rotorsDamaged: false, rotorsFailed: false, tailRotorLost: false,
      skidDPs: [8, 8], pontoonDPs: [0, 0], onWater: false, pontoonSinkTurnsLeft: null,
      gearState: "none", gearTurnsLeft: 0, bombBayState: "closed", bombBayTurnsLeft: 0,
      winchCableDP: 10, dustingActive: false
    }
  });

  // Reverse > 20 mph and decel > 15 mph refused in speed command.
  await assert.rejects(command("speed", craft, {speed: -25}), /faster than 20 mph/i);
  await assert.rejects(command("speed", craft, {speed: 20}), /more than 15 mph/i);

  // Climb 0.5" at 40 mph (4" forward -> 3" left), once per turn.
  const climbMsg = await command("heliAltitude", craft, {mode: "climb", amount: 0.5});
  assert.match(climbMsg, /climbs 0\.5" to altitude 2\.5"/i);
  assert.equal(craft.system.turnState.heli.altitude, 2.5);
  await assert.rejects(command("heliAltitude", craft, {mode: "descend", amount: 0.25}), /already been performed this turn/i);

  // Next turn: dive 1" -> +10 mph to 50 mph, altitude 1.5", diveSpeed 10, D1 check (roll 6 passes).
  await advanceTurn(craft);
  queueRolls(6);
  const diveMsg = await command("heliAltitude", craft, {mode: "dive", amount: 1});
  assert.match(diveMsg, /dives 1" to altitude 1\.5".*speed 50 mph.*dive rate 10 mph/i);
  assert.equal(craft.system.speed, 50);
  assert.equal(craft.system.turnState.heli.diveSpeed, 10);

  // Next turn: pullout 0.5" -> -5 mph dive rate (10 -> 5), speed 45, drops 0.5" to 1".
  await advanceTurn(craft);
  const pullMsg = await command("heliAltitude", craft, {mode: "pullout", amount: 0.5});
  assert.match(pullMsg, /pulls out of dive.*altitude 1".*speed 45 mph.*dive rate 5 mph/i);
  assert.equal(craft.system.turnState.heli.diveSpeed, 5);
  assert.equal(craft.system.speed, 45);

  // Next turn: complete pullout -> level flight.
  await advanceTurn(craft);
  const pull2 = await command("heliAltitude", craft, {mode: "pullout", amount: 0.5});
  assert.match(pull2, /level flight restored/i);
  assert.equal(craft.system.turnState.heli.diveSpeed, 0);

  // Landing refused while above 0.5" or > 10 mph, then succeeds at 0.5" and 10 mph.
  await advanceTurn(craft);
  await assert.rejects(command("heliAltitude", craft, {mode: "land"}), /Descend to 1\/2"|Slow to 10 mph/i);
  await craft.update({"system.speed": 10, "system.turnState.heli.altitude": 0.5});
  await assert.rejects(command("heliAltitude", craft, {mode: "land", onWater: true}), /requires pontoons/i);
  const landMsg = await command("heliAltitude", craft, {mode: "land"});
  assert.match(landMsg, /lands/i);
  assert.equal(craft.system.turnState.heli.airborne, false);
  assert.equal(craft.system.turnState.heli.altitude, 0);
  assert.equal(craft.system.speed, 0);
});

test("heliSystemToggle runs firing-action transitions for retractable landing gear (+10 mph, wheel protection) and bomb bay (no bottom armor)", async () => {
  const {craft, pilot} = await makeHelicopter({
    pilotSkill: 1,
    retractableLandingGear: true,
    items: [HELICOPTER_PRESETS.bombBay]
  });
  const baseTop = craft.system.topSpeed;
  await craft.update({
    "system.speed": 40,
    "system.turnState.heli": {
      airborne: true, altitude: 2, diveSpeed: 0, flightPhase: "airborne", warmedUp: true,
      mainRotorDP: 5, mainRotorMaxDP: 5, tailRotorDP: 3, tailRotorMaxDP: 3,
      rotorsDamaged: false, rotorsFailed: false, tailRotorLost: false,
      skidDPs: [0, 0], pontoonDPs: [0, 0], onWater: false, pontoonSinkTurnsLeft: null,
      gearState: "extended", gearTurnsLeft: 0, bombBayState: "closed", bombBayTurnsLeft: 0,
      winchCableDP: 10, dustingActive: false
    }
  });

  // Retracting landing gear uses pilot's firing action and completes at turn end.
  const gearMsg = await command("heliSystemToggle", craft, {system: "landingGear", action: "retract"});
  assert.match(gearMsg, /begins retracting landing gear/i);
  assert.equal(craft.system.turnState.heli.gearState, "retracting");
  // Same pilot cannot also open bomb bay in the same turn (already used firing action).
  await assert.rejects(command("heliSystemToggle", craft, {system: "bombBay", action: "open"}), /already used this turn's firing action/i);

  // Turn end completes retraction -> +10 mph top speed, wheels shielded from targeting!
  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.gearState, "retracted");
  assert.equal(craft.system.topSpeed, baseTop + 10);
  assert.equal(heliEffectiveTopSpeed(craft.system, baseTop), baseTop + 10);
  await assert.rejects(command("heliDamagePart", craft, {part: "landingGearWheel", index: 0, damage: 3}), /protected under underbody armor/i);

  // Open bomb bay next turn -> ready at turn end -> heliBombBayOpen becomes true.
  const bayMsg = await command("heliSystemToggle", craft, {system: "bombBay", action: "open", person: pilot.id});
  assert.match(bayMsg, /bomb bay doors to open/i);
  assert.equal(heliBombBayOpen(craft.system), false);
  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.bombBayState, "open");
  assert.equal(heliBombBayOpen(craft.system), true);
});

test("heliDamagePart, heliCrash, CACR blades, pontoon sinking and autorotation work accurately (pp. 11-12, 27, 73)", async () => {
  const {craft} = await makeHelicopter({
    pilotSkill: 1,
    pontoons: true,
    items: [HELICOPTER_PRESETS.winch]
  });
  await craft.update({
    "system.speed": 40,
    "system.handling": 3,
    "system.turnState.heli": {
      airborne: true, altitude: 6, diveSpeed: 0, flightPhase: "airborne", warmedUp: true,
      mainRotorDP: 5, mainRotorMaxDP: 5, tailRotorDP: 3, tailRotorMaxDP: 3,
      rotorsDamaged: false, rotorsFailed: false, tailRotorLost: false,
      skidDPs: [8, 8], pontoonDPs: [7, 7], onWater: false, pontoonSinkTurnsLeft: null,
      gearState: "none", gearTurnsLeft: 0, bombBayState: "closed", bombBayTurnsLeft: 0,
      winchCableDP: 10, dustingActive: false
    }
  });

  // Non-GM cannot invoke GM adjudication actions.
  const player = {id: "p1", isGM: false};
  await assert.rejects(execute({action: "heliDamagePart", actorUuid: craft.uuid, part: "mainRotor", roll: 6}, player), /GM/i);
  await assert.rejects(execute({action: "heliCrash", actorUuid: craft.uuid}, player), /GM/i);

  // Rotor hit roll 6 -> 2 dmg (5 -> 3 DP); roll 3 -> 1 dmg (3 -> 2 DP).
  const hit6 = await command("heliDamagePart", craft, {part: "mainRotor", roll: 6});
  assert.match(hit6, /1d6=6 -> 2 dmg; 3\/5 DP left/i);
  const hit3 = await command("heliDamagePart", craft, {part: "mainRotor", roll: 3});
  assert.match(hit3, /1d6=3 -> 1 dmg; 2\/5 DP left/i);

  // Winch cable damage (10 -> 4).
  const cable = await command("heliDamagePart", craft, {part: "winchCable", damage: 6});
  assert.match(cable, /4 DP left/i);

  // Tail rotor destroyed (3 -> 0 via 2 + 1) triggers D4 hazard & tailRotorLost (at 40 mph, handling -2 -> -6 -> control roll required).
  await command("heliDamagePart", craft, {part: "tailRotor", roll: 6});
  await craft.update({"system.handling": -2});
  queueRolls(6);
  const tailOut = await command("heliDamagePart", craft, {part: "tailRotor", roll: 3});
  assert.match(tailOut, /stabilizing rotor destroyed/i);
  assert.equal(craft.system.turnState.heli.tailRotorLost, true);
  assert.equal(queuedRolls.length, 0);

  // Crash Table 4 divingVeer (2d6=11 at 40 mph, D3) drops altitude 1.5", sets diveSpeed 10, fires Rotor Failure check -> 2d6=8 -> damaged!
  queueRolls(11, 5); // 11 -> divingVeer; 5 + 4(rotorDamaged) = 9 -> rotors damaged
  const crashMsg = await command("heliCrash", craft, {difficulty: 3, skill: 0});
  assert.match(crashMsg, /divingVeer/i);
  assert.match(crashMsg, /rotors damaged/i);
  assert.equal(craft.system.turnState.heli.altitude, 4.5);
  assert.equal(craft.system.turnState.heli.diveSpeed, 10);
  assert.equal(craft.system.turnState.heli.rotorsDamaged, true);
  assert.equal(craft.system.turnState.firePenalty, null);
  assert.equal(Boolean(craft.system.turnState.specialAimBlocked), false);

  // Engine-out autorotation at turn end: slows by EXACTLY 5 mph (not 10 mph!) and drops 0.5" altitude + Crash Table 4 + damaged rotor check!
  await craft.update({"system.ignition.running": false, "system.speed": 30, "system.turnState.heli.diveSpeed": 0});
  queueRolls(2, 2); // Crash Table 4 roll=2 (involuntaryDrift, -0.25" alt), Rotor Failure roll=2 + 4 = 6 (ok)
  await advanceTurn(craft);
  assert.equal(craft.system.speed, 25); // 30 - 5 = 25 (no double coasting!)
  assert.equal(craft.system.turnState.heli.altitude, 3.75); // 4.5 - 0.5 (autorotation) - 0.25 (involuntaryDrift)

  // Main rotor hits 0 -> rotorsFailed + free-fall impact speed!
  const fatal = await command("heliDamagePart", craft, {part: "mainRotor", roll: 6});
  assert.match(fatal, /main rotor destroyed.*free fall.*impact speed 20 mph/i);
  assert.equal(craft.system.turnState.heli.rotorsFailed, true);

  // Pontoon destroyed while landed on water starts 3-turn sink countdown (p. 73).
  await craft.update({
    "system.ignition.running": true,
    "system.speed": 0,
    "system.turnState.heli.airborne": false,
    "system.turnState.heli.altitude": 0,
    "system.turnState.heli.flightPhase": "parked",
    "system.turnState.heli.onWater": true,
    "system.turnState.heli.rotorsFailed": false,
    "system.turnState.heli.mainRotorDP": 5
  });
  const ponMsg = await command("heliDamagePart", craft, {part: "pontoon", index: 0, damage: 7});
  assert.match(ponMsg, /3 turns to take off before sinking/i);
  assert.equal(craft.system.turnState.heli.pontoonSinkTurnsLeft, 3);
  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.pontoonSinkTurnsLeft, 2);
  await advanceTurn(craft);
  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.pontoonSinkTurnsLeft, 0);
  await assert.rejects(command("heliTakeoff", craft, {}), /sunk too far/i);
});

test("CACR dual-blade loss, improved tail hazard absorption, maneuver foils and encounter-restart persistence work", async () => {
  const {craft} = await makeHelicopter({
    pilotSkill: 1,
    cacr: true,
    improvedTail: true,
    maneuverFoils: 2
  });
  await craft.update({
    "system.speed": 70,
    "system.handling": 3,
    "system.turnState.heli": {
      airborne: true, altitude: 3, diveSpeed: 0, flightPhase: "airborne", warmedUp: true,
      mainRotorDP: 2, mainRotorMaxDP: 5, tailRotorDP: 2, tailRotorMaxDP: 5,
      rotorsDamaged: false, rotorsFailed: false, tailRotorLost: false,
      skidDPs: [8, 8], pontoonDPs: [0, 0], onWater: false, pontoonSinkTurnsLeft: null,
      gearState: "none", gearTurnsLeft: 0, bombBayState: "closed", bombBayTurnsLeft: 0,
      winchCableDP: 10, dustingActive: false, altitudeChangedTurn: "old"
    }
  });

  // Maneuver foils at 70 mph (> 60): +1 HC, -D1 maneuver; improved tail at >= 60 mph with intact rear armor: -1 hazard.
  assert.equal(heliHandlingBonus(craft.system), 1);
  assert.equal(heliManeuverModifier(craft), -1);
  assert.equal(heliHazardReduction(craft), 1);
  const hMsg = await command("hazard", craft, {difficulty: 1});
  assert.match(hMsg, /improved tail assembly absorbs the D1 hazard/i);

  // Sheet status summary works cleanly.
  const status = helicopterSheetStatus(craft.system);
  assert.equal(status.airborne, true);
  assert.equal(status.altitude, 3);

  // CACR: first blade destroyed -> acts as lost stabilizing rotor; second blade destroyed -> rotors fail!
  queueRolls(6); // control check for D4 -> reduced to D3 by improved tail
  const firstBlade = await command("heliDamagePart", craft, {part: "mainRotor", roll: 6});
  assert.match(firstBlade, /coaxial rotor blade destroyed.*lost stabilizing rotor/i);
  assert.equal(craft.system.turnState.heli.tailRotorLost, true);
  assert.equal(craft.system.turnState.heli.rotorsFailed, false);
  const secondBlade = await command("heliDamagePart", craft, {part: "mainRotor", roll: 6});
  assert.match(secondBlade, /main rotor destroyed.*free fall/i);
  assert.equal(craft.system.turnState.heli.rotorsFailed, true);

  // Restart encounter preserves persistent helicopter state while clearing per-turn altitudeChangedTurn.
  await command("end", craft, {});
  await command("start", craft, {});
  assert.equal(craft.system.turnState.heli.altitude, 3);
  assert.equal(craft.system.turnState.heli.tailRotorLost, true);
  assert.equal(craft.system.turnState.heli.rotorsFailed, true);
  assert.equal(craft.system.turnState.heli.altitudeChangedTurn, undefined);
  assert.equal(encounter().active, true);
});

test("pre-review P2 fixes: grasshopper single coasting, reverse-flight sign, pilot-out descent, warm-up cooldown, improved-tail dive, faulted gear speed", async () => {
  // 1. Airborne grasshopper loses EXACTLY 5 mph (not 10 mph!) on engine-out autorotation.
  const pilot = driver("Air Hopper Pilot");
  pilot.system.campaign = {skills: [{key: "helicopterPilot", level: 0}]};
  const hopper = vehicle("AirHopper", pilot);
  game.actors.push(pilot, hopper);
  hopper.system.design = {...hopper.system.design, body: "midsize", chassis: "heavy", plant: "heliMini", grasshopper: true, wheels: 4};
  for (const face of ["front", "rear", "left", "right", "top", "underbody"]) {
    hopper.system.armor[face] = {value: 5, max: 5, metal: 0, metalMax: 0};
  }
  await command("build", hopper, {});
  await command("start", hopper, {});
  await hopper.update({
    "system.speed": 30,
    "system.ignition.running": false,
    "system.turnState.heli": {
      airborne: true, altitude: 4, diveSpeed: 0, flightPhase: "airborne", warmedUp: true,
      mainRotorDP: 5, mainRotorMaxDP: 5, tailRotorDP: 3, tailRotorMaxDP: 3,
      rotorsDamaged: false, rotorsFailed: false, tailRotorLost: false,
      skidDPs: [0, 0], pontoonDPs: [0, 0], onWater: false, pontoonSinkTurnsLeft: null,
      gearState: "none", gearTurnsLeft: 0, bombBayState: "closed", bombBayTurnsLeft: 0,
      winchCableDP: 10, dustingActive: false
    }
  });
  queueRolls(2); // Crash Table 4 involuntaryDrift (-0.25" alt)
  await advanceTurn(hopper);
  assert.equal(hopper.system.speed, 25); // 30 - 5, NOT 20!
  assert.equal(hopper.system.turnState.heli.altitude, 3.25); // 4 - 0.5 - 0.25

  // 2. Reverse-flight engine-out autorotation preserves negative sign (-15 mph -> -10 mph, NOT +10 mph!).
  await hopper.update({"system.speed": -15});
  queueRolls(2);
  await advanceTurn(hopper);
  assert.equal(hopper.system.speed, -10);

  // 3. Incapacitated pilot (driverOut) while engine running still slows and drops altitude uncontrolled.
  await hopper.update({"system.ignition.running": true, "system.speed": 25});
  await pilot.update({"system.health.value": 0});
  queueRolls(2);
  await advanceTurn(hopper);
  assert.equal(hopper.system.speed, 20);
  await pilot.update({"system.health.value": 3});

  // 4. Landing + turning ignition off clears warmedUp so next takeoff runs full 3-turn warm-up again.
  await command("end", hopper, {});
  const {craft} = await makeHelicopter({
    name: "TailDive",
    pilotSkill: 1,
    improvedTail: true,
    retractableLandingGear: true
  });
  await craft.update({
    "system.speed": 60,
    "system.handling": -3, // at 70 mph after 1" dive, handling -3 - D1 = -4 -> control roll required!
    "system.turnState.heli": {
      airborne: true, altitude: 4, diveSpeed: 0, flightPhase: "airborne", warmedUp: true,
      mainRotorDP: 5, mainRotorMaxDP: 5, tailRotorDP: 3, tailRotorMaxDP: 3,
      rotorsDamaged: false, rotorsFailed: false, tailRotorLost: false,
      skidDPs: [0, 0], pontoonDPs: [0, 0], onWater: false, pontoonSinkTurnsLeft: null,
      gearState: "extended", gearTurnsLeft: 0, bombBayState: "closed", bombBayTurnsLeft: 0,
      winchCableDP: 10, dustingActive: false
    }
  });

  // 5. Dive at >= 60 mph with improvedTail MUST still roll the D1 maneuver check (improved tail is hazard-only!).
  queueRolls(6);
  const diveMsg = await command("heliAltitude", craft, {mode: "dive", amount: 1});
  assert.match(diveMsg, /control 1d6=6/i);
  assert.equal(queuedRolls.length, 0);

  // 6. Landing then shutting off ignition clears warmedUp at turn end -> next takeoff requires 3-turn warm-up.
  await advanceTurn(craft, hopper);
  await craft.update({"system.speed": 5, "system.turnState.heli.altitude": 0.5, "system.turnState.heli.diveSpeed": 0});
  await command("heliAltitude", craft, {mode: "land"});
  assert.equal(craft.system.turnState.heli.airborne, false);
  await craft.update({"system.ignition.running": false});
  await advanceTurn(craft, hopper);
  assert.equal(craft.system.turnState.heli.warmedUp, false);
  await craft.update({"system.ignition.running": true});
  const secondTakeoff = await command("heliTakeoff", craft, {});
  assert.match(secondTakeoff, /3 turns warm-up/i);

  // 7. Sinking pontoon helicopter starting cold takeoff on water cannot escape when 3-turn countdown expires!
  await command("end", craft, {});
  const {craft: seaplane} = await makeHelicopter({name: "SinkingHeli", pilotSkill: 1, pontoons: true});
  await seaplane.update({
    "system.turnState.heli": {
      airborne: false, altitude: 0, diveSpeed: 0, flightPhase: "parked", warmedUp: false,
      unfoldTurnsLeft: 0, warmupTurnsLeft: 0,
      mainRotorDP: 5, mainRotorMaxDP: 5, tailRotorDP: 3, tailRotorMaxDP: 3,
      rotorsDamaged: false, rotorsFailed: false, tailRotorLost: false,
      skidDPs: [8, 8], pontoonDPs: [7, 7], onWater: true, pontoonSinkTurnsLeft: null,
      gearState: "none", gearTurnsLeft: 0, bombBayState: "closed", bombBayTurnsLeft: 0,
      winchCableDP: 10, dustingActive: false
    }
  });
  await command("heliDamagePart", seaplane, {part: "pontoon", index: 0, damage: 7});
  assert.equal(seaplane.system.turnState.heli.pontoonSinkTurnsLeft, 3);
  await command("heliTakeoff", seaplane, {});
  assert.equal(seaplane.system.turnState.heli.flightPhase, "warmingUp");
  await advanceTurn(seaplane, craft, hopper); // countdown 2
  await advanceTurn(seaplane, craft, hopper); // countdown 1
  await advanceTurn(seaplane, craft, hopper); // countdown 0 -> aborts warm-up!
  assert.equal(seaplane.system.turnState.heli.pontoonSinkTurnsLeft, 0);
  assert.equal(seaplane.system.turnState.heli.flightPhase, "parked");
  assert.equal(seaplane.system.turnState.heli.airborne, false);
  await advanceTurn(seaplane, craft, hopper); // turn 4: remains sunk/parked, never lifts off!
  assert.equal(seaplane.system.turnState.heli.airborne, false);

  // 8. Warmed-up helicopter on water with 1 turn left on pontoon sink countdown CAN still lift off on that final turn!
  await seaplane.update({
    "system.turnState.heli.warmedUp": true,
    "system.turnState.heli.onWater": true,
    "system.turnState.heli.pontoonSinkTurnsLeft": 1,
    "system.turnState.heli.flightPhase": "parked",
    "system.turnState.heli.airborne": false
  });
  await command("heliTakeoff", seaplane, {});
  assert.equal(seaplane.system.turnState.heli.flightPhase, "liftoff");
  await advanceTurn(seaplane, craft, hopper);
  assert.equal(seaplane.system.turnState.heli.airborne, true);
  assert.equal(seaplane.system.turnState.heli.onWater, false);
  assert.equal(seaplane.system.turnState.heli.pontoonSinkTurnsLeft, null);
});

test("Codex P2 fixes: climb horizontal deduction, >10 mph decel Crash Table 4, airborne hazard Crash Table 4, grasshopper air stats, boat grasshopper no flooding, controller enforcement", async () => {
  // 1. Flight controls reject a trained passenger/gunner when an untrained pilot sits at the controls.
  const untrainedPilot = driver("Untrained Pilot");
  const trainedPassenger = driver("Trained Passenger");
  trainedPassenger.system.campaign = {skills: [{key: "helicopterPilot", level: 2}]};
  const craft = vehicle("ControlCheck", untrainedPilot);
  craft.system.crew.push({actorId: trainedPassenger.id, role: "passenger"});
  game.actors.push(untrainedPilot, trainedPassenger, craft);
  craft.system.design = {...craft.system.design, body: "heliSmall", plant: "heliSmall", wheels: 0};
  for (const face of ["front", "rear", "left", "right", "top", "underbody"]) {
    craft.system.armor[face] = {value: 10, max: 10, metal: 0, metalMax: 0};
  }
  await command("build", craft, {});
  await command("start", craft, {});
  await assert.rejects(
    command("heliTakeoff", craft, {person: trainedPassenger.id}),
    /Only the active pilot at the controls/i
  );

  // Give the actual pilot skill and make craft airborne with a scene token so move & hazard run end-to-end.
  untrainedPilot.system.campaign = {skills: [{key: "helicopterPilot", level: 1}]};
  const tok = token(craft, 500, 500, 0);
  await craft.update({
    "system.speed": 40,
    "system.handling": 6,
    "system.turnState.heli": {
      airborne: true, altitude: 2, diveSpeed: 0, flightPhase: "airborne", warmedUp: true,
      mainRotorDP: 5, mainRotorMaxDP: 5, tailRotorDP: 3, tailRotorMaxDP: 3,
      rotorsDamaged: false, rotorsFailed: false, tailRotorLost: false,
      skidDPs: [8, 8], pontoonDPs: [0, 0], onWater: false, pontoonSinkTurnsLeft: null,
      gearState: "none", gearTurnsLeft: 0, bombBayState: "closed", bombBayTurnsLeft: 0,
      winchCableDP: 10, dustingActive: false
    }
  });

  // 2. Climb 0.5" at 40 mph (schedule [1, 1, 1, 1, 0]) deducts 1" from phase 1 so moving in phase 1 is refused!
  const climbMsg = await command("heliAltitude", craft, {mode: "climb", amount: 0.5});
  assert.match(climbMsg, /climbs 0\.5" to altitude 2\.5"/i);
  assert.deepEqual(craft.system.turnState.heli.climbDeductions, [1, 0, 0, 0, 0]);
  await assert.rejects(
    command("move", craft, {kind: "straight", distance: 1, tokenUuid: tok.uuid, phase: phaseKey(encounter())}),
    /remaining|allowance|movement/i
  );

  // 3. Decelerating > 10 mph (40 -> 25 = 15 mph) forces Crash Table 4 even with handling 6!
  queueRolls(5); // Crash Table 4 roll=5 at 25 mph -> involuntaryVeer (-0.5" alt)
  const decelMsg = await command("speed", craft, {speed: 25, phase: phaseKey(encounter())});
  assert.match(decelMsg, /helicopter deceleration over 10 mph \(Crash Table 4\)/i);
  assert.match(decelMsg, /involuntaryVeer/i);
  assert.equal(craft.system.turnState.heli.altitude, 2); // 2.5 - 0.5

  // 4. Airborne hazard failure routes through Crash Table 4 (NOT ground Crash Table 2 fishtail)!
  await craft.update({"system.speed": 40, "system.handling": -3});
  queueRolls(1, 5); // control 1d6=1 fails, Crash Table 4 2d6=5 -> involuntaryVeer (-0.5" alt)
  const hazMsg = await command("hazard", craft, {difficulty: 3, phase: phaseKey(encounter())});
  assert.match(hazMsg, /Crash Table 4.*involuntaryVeer/i);
  assert.equal(craft.system.turnState.crash ?? null, null); // NO ground crash record written!
  assert.equal(craft.system.turnState.heli.altitude, 1.5);

  // 5. Grasshopper switches to air performance on liftoff and restores ground performance on landing.
  await command("end", craft, {});
  const hopPilot = driver("Hopper Flyer");
  hopPilot.system.campaign = {skills: [{key: "helicopterPilot", level: 1}]};
  const hopper = vehicle("SwitchHopper", hopPilot);
  game.actors.push(hopPilot, hopper);
  hopper.system.design = {...hopper.system.design, body: "midsize", chassis: "heavy", plant: "heliMini", grasshopper: true, wheels: 4};
  for (const face of ["front", "rear", "left", "right", "top", "underbody"]) {
    hopper.system.armor[face] = {value: 5, max: 5, metal: 0, metalMax: 0};
  }
  await command("build", hopper, {});
  const groundAccel = hopper.system.acceleration;
  const groundTop = hopper.system.topSpeed;
  token(hopper, 700, 500, 0);
  await command("start", hopper, {});
  await hopper.update({
    "system.turnState.heli": {
      airborne: false, altitude: 0, diveSpeed: 0, flightPhase: "liftoff", warmedUp: true,
      unfoldTurnsLeft: 0, warmupTurnsLeft: 0,
      mainRotorDP: 5, mainRotorMaxDP: 5, tailRotorDP: 3, tailRotorMaxDP: 3,
      rotorsDamaged: false, rotorsFailed: false, tailRotorLost: false,
      skidDPs: [0, 0], pontoonDPs: [0, 0], onWater: false, pontoonSinkTurnsLeft: null,
      gearState: "none", gearTurnsLeft: 0, bombBayState: "closed", bombBayTurnsLeft: 0,
      winchCableDP: 10, dustingActive: false
    }
  });
  await advanceTurn(craft, hopper);
  assert.equal(hopper.system.turnState.heli.airborne, true);
  assert.equal(hopper.system.handlingClass, 2); // air HC 2
  assert.notEqual(hopper.system.topSpeed, groundTop); // air top speed, not ground
  assert(hopper.system.acceleration <= 10 && hopper.system.acceleration < groundAccel);
  // Landing restores ground performance!
  await command("heliAltitude", hopper, {mode: "land"});
  assert.equal(hopper.system.turnState.heli.airborne, false);
  assert.equal(hopper.system.acceleration, groundAccel);
  assert.equal(hopper.system.topSpeed, groundTop);

  // 6. Airborne boat grasshopper with breached underbody takes NO hull flooding water while flying!
  await command("end", hopper, {});
  const boatPilot = driver("Flying Boat Pilot");
  boatPilot.system.campaign = {skills: [{key: "helicopterPilot", level: 1}]};
  const flyBoat = vehicle("SkySkiff", boatPilot);
  game.actors.push(boatPilot, flyBoat);
  flyBoat.system.design = {...flyBoat.system.design, body: "speedboat", plant: "heliSmall", grasshopper: true, wheels: 0};
  for (const face of ["front", "rear", "left", "right", "underbody"]) {
    flyBoat.system.armor[face] = {value: 5, max: 5, metal: 0, metalMax: 0};
  }
  flyBoat.system.armor.top = {value: 0, max: 0, metal: 0, metalMax: 0};
  await command("build", flyBoat, {});
  token(flyBoat, 900, 500, 0);
  await command("start", flyBoat, {});
  await flyBoat.update({
    "system.speed": 30,
    "system.armor.underbody.value": 0, // breached underbody!
    "system.turnState.heli": {
      airborne: true, altitude: 3, diveSpeed: 0, flightPhase: "airborne", warmedUp: true,
      mainRotorDP: 5, mainRotorMaxDP: 5, tailRotorDP: 3, tailRotorMaxDP: 3,
      rotorsDamaged: false, rotorsFailed: false, tailRotorLost: false,
      skidDPs: [0, 0], pontoonDPs: [0, 0], onWater: false, pontoonSinkTurnsLeft: null,
      gearState: "none", gearTurnsLeft: 0, bombBayState: "closed", bombBayTurnsLeft: 0,
      winchCableDP: 10, dustingActive: false
    }
  });
  await advanceTurn(craft, hopper, flyBoat);
  assert.equal(flyBoat.system.turnState.boat?.waterSpaces ?? 0, 0);

  // 7. Ground impact via Crash Table 4 divingVeer zeroes speed and diveSpeed (no soft-lock!) and restores grasshopper ground stats.
  await craft.update({
    "system.speed": 40,
    "system.handling": -3,
    "system.turnState.heli.airborne": true,
    "system.turnState.heli.altitude": 1,
    "system.turnState.heli.diveSpeed": 0,
    "system.turnState.heli.flightPhase": "airborne"
  });
  queueRolls(1, 11, 2); // control fail, Crash Table 4 divingVeer (-1.5" alt -> hits ground!), Rotor Failure ok
  await command("hazard", craft, {difficulty: 3, phase: phaseKey(encounter())});
  assert.equal(craft.system.turnState.heli.airborne, false);
  assert.equal(craft.system.turnState.heli.altitude, 0);
  assert.equal(craft.system.turnState.heli.diveSpeed, 0);
  assert.equal(craft.system.speed, 0);

  // 8. Speed change in Phase 1 after climbing recomputes climbDeductions (and refuses lowering speed below committed climb).
  await craft.update({
    "system.speed": 5,
    "system.handling": 4,
    "system.turnState.heli.airborne": true,
    "system.turnState.heli.altitude": 2,
    "system.turnState.heli.flightPhase": "airborne",
    "system.turnState.heli.altitudeChangedTurn": null,
    "system.turnState.heli.climbTurn": null,
    "system.turnState.heli.climbInches": 0,
    "system.turnState.heli.climbDeductions": null,
    "system.turnState.speedChangedTurn": null
  });
  await command("heliAltitude", craft, {mode: "climb", amount: 0.25}); // 5 mph [0,0,0.5,0,0] -> deducts [0,0,0.5,0,0]
  assert.equal(craft.system.turnState.heli.climbDeductions.reduce((a, b) => a + b, 0), 0.5);
  await assert.rejects(command("speed", craft, {speed: 0, phase: phaseKey(encounter())}), /Insufficient remaining forward movement/i);
  await command("speed", craft, {speed: 10, phase: phaseKey(encounter())}); // 10 mph [1,0,0,0,0] -> recomputed [0.5,0,0,0,0]!
  assert.deepEqual(craft.system.turnState.heli.climbDeductions, [0.5, 0, 0, 0, 0]);

  // 8b. Once a climb's forward deduction was already paid in an earlier phase, changing speed in a later phase does NOT re-charge or refuse!
  await advanceTurn(craft, hopper, flyBoat);
  await craft.update({
    "system.speed": 20,
    "system.handling": 4,
    "system.turnState.heli.airborne": true,
    "system.turnState.heli.altitude": 2,
    "system.turnState.heli.flightPhase": "airborne",
    "system.turnState.heli.altitudeChangedTurn": null,
    "system.turnState.speedChangedTurn": null
  });
  await command("heliAltitude", craft, {mode: "climb", amount: 0.5}); // 20 mph [1,0,1,0,0] -> deducts 1" in Phase 1 ([1,0,0,0,0])
  assert.deepEqual(craft.system.turnState.heli.climbDeductions, [1, 0, 0, 0, 0]);
  // Advance past Phase 1 into Phase 2 (1" already paid in Phase 1): slowing to 10 mph succeeds without double-charging!
  for (const a of [craft, hopper, flyBoat]) await command("skipMovement", a, {});
  await command("next", craft, {});
  await command("speed", craft, {speed: 10, phase: phaseKey(encounter())});
  assert.equal(craft.system.speed, 10);
  assert.deepEqual(craft.system.turnState.heli.climbDeductions, [1, 0, 0, 0, 0]);

  // 9. Grasshopper in unfolding/warmingUp/liftoff cannot change ground speed!
  await hopper.update({
    "system.speed": 0,
    "system.turnState.heli.airborne": false,
    "system.turnState.heli.flightPhase": "warmingUp",
    "system.turnState.speedChangedTurn": null
  });
  await assert.rejects(command("speed", hopper, {speed: 15, phase: phaseKey(encounter())}), /takeoff sequence cannot change ground speed/i);

  // 10. Quarter-inch dive (0.25") keeps persisted speed on the 2.5 mph grid (40 -> 42.5 mph, NOT 43 mph!).
  await craft.update({
    "system.speed": 40,
    "system.handling": 4,
    "system.turnState.heli.airborne": true,
    "system.turnState.heli.altitude": 3,
    "system.turnState.heli.diveSpeed": 0,
    "system.turnState.heli.flightPhase": "airborne",
    "system.turnState.heli.altitudeChangedTurn": null
  });
  const qDive = await command("heliAltitude", craft, {mode: "dive", amount: 0.25});
  assert.match(qDive, /speed 42\.5 mph/i);
  assert.equal(craft.system.speed, 42.5);
  assert.equal(craft.system.turnState.heli.diveSpeed, 2.5);

  // 11. Airborne hazard persists and accumulates phase firing penalty (`turnState.hazard`) even when control succeeds!
  await craft.update({"system.speed": 40, "system.handling": 4});
  await command("hazard", craft, {difficulty: 2, phase: phaseKey(encounter())});
  assert.equal(craft.system.turnState.hazard?.phase, phaseKey(encounter()));
  assert.equal(craft.system.turnState.hazard?.difficulty, 2);
  await command("hazard", craft, {difficulty: 1, phase: phaseKey(encounter())});
  assert.equal(craft.system.turnState.hazard?.difficulty, 3); // accumulates 2 + 1 in same phase!

  // 12. Airborne maneuver failure routes through Crash Table 4 (never ground Crash Table 1 skid) and skips ground spikes!
  await craft.update({
    "system.speed": 40,
    "system.handling": -3,
    "system.turnState.heli.altitude": 3,
    "system.turnState.heli.climbTurn": null,
    "system.turnState.heli.climbInches": 0,
    "system.turnState.heli.climbDeductions": null,
    "system.turnState.spent": 0
  });
  queueRolls(1, 5); // control fail on D1 bend, Crash Table 4 -> involuntaryVeer (-0.5" alt)
  const moveMsg = await command("move", craft, {kind: "bend", angle: 30, distance: 1, tokenUuid: tok.uuid, phase: phaseKey(encounter())});
  assert.match(moveMsg, /Crash Table 4.*involuntaryVeer/i);
  assert.equal(craft.system.turnState.crash ?? null, null);
  assert.equal(craft.system.turnState.heli.altitude, 2.5);

  // 13. Grounding a grasshopper whose handling > ground HC caps handling cleanly without read-back mismatch or raising post-crash handling!
  await hopper.update({
    "system.design.suspension": "light", // ground HC 1
    "system.speed": 40,
    "system.handling": 4, // pre-crash > ground HC 1!
    "system.turnState.heli.airborne": true,
    "system.turnState.heli.altitude": 0.5,
    "system.turnState.heli.flightPhase": "airborne"
  });
  // Direct heliCrash grounding (involuntaryVeer -0.5" -> altitude 0) caps handling 4 -> 1 and passes confirmedWrite!
  queueRolls(5);
  await command("heliCrash", hopper, {difficulty: 3, skill: 0});
  assert.equal(hopper.system.turnState.heli.airborne, false);
  assert.equal(hopper.system.speed, 0);
  assert.equal(hopper.system.handling, 1);

  // Hazard failing and grounding while pre-crash handling (3) > ground HC (1) and post-hazard handling (-1) < ground HC (1) keeps -1 (does NOT raise to 1)!
  await hopper.update({
    "system.speed": 40,
    "system.handling": 3,
    "system.turnState.heli.airborne": true,
    "system.turnState.heli.altitude": 0.5,
    "system.turnState.heli.flightPhase": "airborne"
  });
  queueRolls(1, 5); // D4 hazard lowers handling 3 -> -1 (at 40 mph: let's use D8 so roll fails; actually handling 3 - D8 = -5 -> control roll fails on 1)
  await command("hazard", hopper, {difficulty: 8, phase: phaseKey(encounter())});
  assert.equal(hopper.system.turnState.heli.airborne, false);
  assert.equal(hopper.system.speed, 0);
  assert.equal(hopper.system.handling, -5); // preserved post-crash -5, never raised to ground HC 1!
});

test("Codex round-3 P2 fixes: powered-flight height metadata, airborne maneuver limits, retracted-gear tire targeting, and crash fire block expiry", async () => {
  const pilot = driver("Pilot");
  pilot.system.campaign = {skills: [{key: "helicopterPilot", level: 1}]};
  const craft = vehicle("AirborneHeli", pilot);
  const carDriver = driver("Car Driver");
  const car = vehicle("Ground Target", carDriver);
  game.actors.push(pilot, craft, carDriver, car);
  craft.system.design = {...craft.system.design, body: "heliSmall", plant: "heliSmall", wheels: 3, retractableLandingGear: true};
  for (const face of ["front", "rear", "left", "right", "top", "underbody"]) {
    craft.system.armor[face] = {value: 10, max: 10, metal: 0, metalMax: 0};
  }
  const heliMg = await gun(craft);
  const carMg = await gun(car);
  await command("build", craft, {});
  await command("build", car, {});
  const tok = token(craft, 500, 500, 0);
  const carTok = token(car, 500, 450, 0); // 0.5" north of craft at (500, 500)
  await command("start", craft, {participants: [craft.uuid, car.uuid]});

  // 14. Powered flight supplies altitude height metadata: helicopter at 3" flies over a ground vehicle without throwing!
  await craft.update({
    "system.speed": 40,
    "system.handling": 2,
    "system.turnState.heli": {
      airborne: true, altitude: 3, diveSpeed: 0, flightPhase: "airborne", warmedUp: true,
      mainRotorDP: 5, mainRotorMaxDP: 5, tailRotorDP: 3, tailRotorMaxDP: 3,
      rotorsDamaged: false, rotorsFailed: false, tailRotorLost: false,
      skidDPs: [0, 0], pontoonDPs: [0, 0], onWater: false, pontoonSinkTurnsLeft: null,
      gearState: "retracted", gearTurnsLeft: 0, bombBayState: "closed", bombBayTurnsLeft: 0,
      winchCableDP: 10, dustingActive: false
    },
    "system.turnState.phase": phaseKey(encounter()),
    "system.turnState.spent": 0
  });
  await car.update({"system.speed": 0});
  const flyOver = await command("move", craft, {kind: "straight", distance: 1, tokenUuid: tok.uuid, phase: phaseKey(encounter())});
  assert.match(flyOver, /moved 1 inches/i);

  // 15. Airborne maneuver restrictions reject maneuvers > D3 unmodified and disallowed ground maneuvers before saving!
  await craft.update({"system.turnState.spent": 0, "system.turnState.maneuvered": false});
  await assert.rejects(
    command("move", craft, {kind: "bend", angle: 75, distance: 1, tokenUuid: tok.uuid, phase: phaseKey(encounter())}),
    /harder than D3/i
  );
  await assert.rejects(
    command("move", craft, {kind: "controlledSkid", angle: 15, skid: 0.25, distance: 1, tokenUuid: tok.uuid, phase: phaseKey(encounter())}),
    /cannot perform controlledSkid/i
  );
  await assert.rejects(
    command("move", craft, {kind: "bootlegger", angle: 90, distance: 1, tokenUuid: tok.uuid, phase: phaseKey(encounter())}),
    /cannot perform bootlegger/i
  );

  // 16. Retracted landing gear protects wheels from ordinary weapon attacks with targetType: "tire"!
  await carTok.update({x: 500, y: 700, rotation: 0}); // facing north toward craft
  await tok.update({x: 500, y: 500, rotation: 180}); // facing south toward carTok
  await craft.update({"system.turnState.spent": 1});
  await assert.rejects(
    command("attack", car, {itemId: carMg.id, targetUuid: tok.uuid, targetType: "tire", tire: 0, phase: phaseKey(encounter())}),
    /retracted.*cannot be targeted/i
  );

  // 17. Crash Table 4 firing block (firePenalty = null) blocks aimed fire on the crash turn and expires cleanly at turn boundary!
  queueRolls(11, 2); // divingVeer -> firePenalty = null; rotor check ok
  await command("heliCrash", craft, {difficulty: 3, skill: 0});
  assert.equal(craft.system.turnState.firePenalty, null);
  assert.equal(Boolean(craft.system.turnState.specialAimBlocked), false);
  await assert.rejects(
    command("attack", craft, {itemId: heliMg.id, targetUuid: carTok.uuid, targetType: "body", phase: phaseKey(encounter())}),
    /crash prevents aimed fire/i
  );
  await advanceTurn(craft, car);
  assert.equal(craft.system.speed > 0, true);
  assert.equal(craft.system.turnState.firePenalty, 0);
  await command("skipMovement", craft, {});
  queueRolls(12, 4); // aimed fire succeeds on the next turn without stopping!
  const firedAfterTurn = await command("attack", craft, {itemId: heliMg.id, targetUuid: carTok.uuid, targetType: "body", phase: phaseKey(encounter())});
  assert.match(firedAfterTurn, new RegExp(heliMg.name, "i"));
});
