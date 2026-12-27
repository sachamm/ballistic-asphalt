// SPDX-License-Identifier: GPL-3.0-only
import {publicationSettingKey} from "../module/rules/publications.mjs";
// Gameplay service tests for Compendium helicopters and grasshoppers in play (#28 Track C).
import test, {beforeEach, after} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay, vehicle, driver, token, gun, command} from "./support/gameplay-fixture.mjs";
import {execute, encounter, phaseKey, designFor} from "../module/services/gameplay.mjs";
import {BODIES} from "../module/rules/construction.mjs";
import {boatBodyRow, BOAT_PRESETS} from "../module/rules/boats.mjs";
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
after(() => { for (const body of added) delete BODIES[body]; });

let queuedRolls = [];
const queueRolls = (...values) => queuedRolls.push(...values);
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

beforeEach(() => { queuedRolls = []; resetGameplay(); installDeterministicRoll(); });
beforeEach(()=>{const get=game.settings.get;game.settings.get=(s,k)=>k===publicationSettingKey("compendium-2e-1990")||get(s,k);});

async function advanceTurn(...actors) {
  for (let i = 0; i < 5; i++) {
    for (const actor of actors) await command("skipMovement", actor, {});
    await command("next", actors[0], {});
  }
}

const heliState = (overrides = {}) => ({
  airborne: true, altitude: 2, diveSpeed: 0, flightPhase: "airborne", warmedUp: true,
  mainRotorDP: 5, mainRotorMaxDP: 5, tailRotorDP: 3, tailRotorMaxDP: 3,
  rotorsDamaged: false, rotorsFailed: false, tailRotorLost: false,
  skidDPs: [8, 8], pontoonDPs: [0, 0], onWater: false, pontoonSinkTurnsLeft: null,
  gearState: "none", gearTurnsLeft: 0, bombBayState: "closed", bombBayTurnsLeft: 0,
  winchCableDP: 10, dustingActive: false, ...overrides
});

async function makeHelicopter({
  name = "Kestrel", body = "heliSmall", plant = "heliSmall", pilotSkill = 0,
  cacr = false, improvedTail = false, maneuverFoils = 0, pontoons = false,
  retractableLandingGear = false, items = [],
  armor = {front: 15, left: 10, right: 10, rear: 10, top: 10, underbody: 15}, start = true
} = {}) {
  const pilot = driver(`${name} Pilot`);
  if (pilotSkill >= 0) pilot.system.campaign = {skills: [{key: "helicopterPilot", level: pilotSkill}]};
  const craft = vehicle(name, pilot);
  game.actors.push(pilot, craft);
  craft.system.design = {
    ...craft.system.design, body, plant, wheels: retractableLandingGear ? 3 : 0,
    cacr, improvedTail, maneuverFoils, pontoons, retractableLandingGear
  };
  for (const [face, pts] of Object.entries(armor)) craft.system.armor[face] = {value: pts, max: pts, metal: 0, metalMax: 0};
  if (items.length) await craft.createEmbeddedDocuments("Item", items);
  await command("build", craft, {});
  craft.system.speed = 0;
  if (start) await command("start", craft, {});
  return {craft, pilot};
}

async function makeHopper(name, {body = "midsize", chassis = "heavy", plant = "heliMini", wheels = 4, pilotSkill = 1, topArmor = 5} = {}) {
  const pilot = driver(`${name} Pilot`);
  pilot.system.campaign = {skills: [{key: "helicopterPilot", level: pilotSkill}]};
  const hopper = vehicle(name, pilot);
  game.actors.push(pilot, hopper);
  hopper.system.design = {...hopper.system.design, body, ...(chassis ? {chassis} : {}), plant, grasshopper: true, wheels};
  for (const face of ["front", "rear", "left", "right", "underbody"]) hopper.system.armor[face] = {value: 5, max: 5, metal: 0, metalMax: 0};
  hopper.system.armor.top = {value: topArmor, max: topArmor, metal: 0, metalMax: 0};
  await command("build", hopper, {});
  return {hopper, pilot};
}

async function flyingAmphibian() {
  const {hopper} = await makeHopper("River");
  await hopper.createEmbeddedDocuments("Item", [structuredClone(BOAT_PRESETS.amphibiousConversion)]);
  const hull = hopper.items.at(-1);
  await command("start", hopper);
  await hopper.update({"system.turnState.heli": heliState({altitude:0.25}), "system.speed":0,
    "system.amphibious":{water:true,pending:null,due:null}});
  return {hopper,hull};
}

test("water landing checks the working conversion even before the next phase",async()=>{
  const {hopper,hull}=await flyingAmphibian();
  const land=()=>command("heliAltitude",hopper,{mode:"land",onWater:true});
  hull.system.location="cargo";
  await assert.rejects(land(),/requires pontoons/);
  hull.system.location="equipment";
  await land();
  assert.equal(hopper.system.turnState.heli.onWater,true);
  assert.equal(hopper.system.amphibious.water,true);
});

test("a grasshopper with a destroyed hull regains land performance at touchdown",async()=>{
  const {hopper,hull}=await flyingAmphibian();
  hull.system.durability.value=0;
  await assert.rejects(command("heliAltitude",hopper,{mode:"land",onWater:true}),/requires pontoons/);
  await command("heliAltitude",hopper,{mode:"land"});
  assert.equal(hopper.system.amphibious.water,false);
  assert.equal(hopper.system.topSpeed,designFor(hopper).topSpeed);
});

test("a lost hull clears in the air without changing flight performance",async()=>{
  const {hopper,hull}=await flyingAmphibian();
  hull.system.durability.value=0;
  const speed=hopper.system.topSpeed;
  await command("next",hopper);
  assert.equal(hopper.system.amphibious.water,false);
  assert.equal(hopper.system.turnState.heli.airborne,true);
  assert.equal(hopper.system.topSpeed,speed);
});

test("untrained pilot is refused from helicopter takeoff and flight speed changes (pp. 27, 41)", async () => {
  const {craft} = await makeHelicopter({pilotSkill: -1});
  await assert.rejects(command("heliTakeoff", craft, {}), /Helicopter Pilot skill/i);
  await assert.rejects(command("speed", craft, {speed: 10}), /Helicopter Pilot skill/i);
});

test("takeoff sequence progresses through warm-up and liftoff for helicopters and unfold for grasshoppers (pp. 26, 74)", async () => {
  const {craft} = await makeHelicopter({pilotSkill: 1});
  await assert.rejects(command("speed", craft, {speed: 10}), /must complete takeoff/i);

  const startMsg = await command("heliTakeoff", craft, {});
  assert.match(startMsg, /3 turns warm-up/i);
  assert.equal(craft.system.turnState.heli.flightPhase, "warmingUp");
  assert.equal(craft.system.turnState.heli.warmupTurnsLeft, 3);

  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.warmupTurnsLeft, 2);
  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.warmupTurnsLeft, 1);
  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.flightPhase, "liftoff");
  assert.equal(craft.system.turnState.heli.warmedUp, true);

  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.airborne, true);
  assert.equal(craft.system.turnState.heli.altitude, 0.25);
  assert.equal(craft.system.turnState.heli.dustingActive, true);
  assert.equal(craft.system.speed, 10);

  await command("end", craft, {});
  const {hopper} = await makeHopper("Hopper", {pilotSkill: 0});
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
  await craft.update({"system.speed": 40, "system.handling": 4, "system.turnState.heli": heliState()});

  await assert.rejects(command("speed", craft, {speed: -25}), /faster than 20 mph/i);
  await assert.rejects(command("speed", craft, {speed: 20}), /more than 15 mph/i);

  const climbMsg = await command("heliAltitude", craft, {mode: "climb", amount: 0.5});
  assert.match(climbMsg, /climbs 0\.5" to altitude 2\.5"/i);
  assert.equal(craft.system.turnState.heli.altitude, 2.5);
  await assert.rejects(command("heliAltitude", craft, {mode: "descend", amount: 0.25}), /already been performed this turn/i);

  await advanceTurn(craft);
  queueRolls(6);
  const diveMsg = await command("heliAltitude", craft, {mode: "dive", amount: 1});
  assert.match(diveMsg, /dives 1" to altitude 1\.5".*speed 50 mph.*dive rate 10 mph/i);
  assert.equal(craft.system.speed, 50);
  assert.equal(craft.system.turnState.heli.diveSpeed, 10);

  await advanceTurn(craft);
  const pullMsg = await command("heliAltitude", craft, {mode: "pullout", amount: 0.5});
  assert.match(pullMsg, /pulls out of dive.*altitude 1".*speed 45 mph.*dive rate 5 mph/i);
  assert.equal(craft.system.turnState.heli.diveSpeed, 5);
  assert.equal(craft.system.speed, 45);

  await advanceTurn(craft);
  const pull2 = await command("heliAltitude", craft, {mode: "pullout", amount: 0.5});
  assert.match(pull2, /level flight restored/i);
  assert.equal(craft.system.turnState.heli.diveSpeed, 0);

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
  const {craft, pilot} = await makeHelicopter({pilotSkill: 1, retractableLandingGear: true, items: [HELICOPTER_PRESETS.bombBay]});
  const baseTop = craft.system.topSpeed;
  await craft.update({"system.speed": 40, "system.turnState.heli": heliState({skidDPs: [0, 0], gearState: "extended"})});

  const gearMsg = await command("heliSystemToggle", craft, {system: "landingGear", action: "retract"});
  assert.match(gearMsg, /begins retracting landing gear/i);
  assert.equal(craft.system.turnState.heli.gearState, "retracting");
  await assert.rejects(command("heliSystemToggle", craft, {system: "bombBay", action: "open"}), /already used this turn's firing action/i);

  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.gearState, "retracted");
  assert.equal(craft.system.topSpeed, baseTop + 10);
  assert.equal(heliEffectiveTopSpeed(craft.system, baseTop), baseTop + 10);
  await assert.rejects(command("heliDamagePart", craft, {part: "landingGearWheel", index: 0, damage: 3}), /protected under underbody armor/i);

  const bayMsg = await command("heliSystemToggle", craft, {system: "bombBay", action: "open", person: pilot.id});
  assert.match(bayMsg, /bomb bay doors to open/i);
  assert.equal(heliBombBayOpen(craft.system), false);
  await advanceTurn(craft);
  assert.equal(craft.system.turnState.heli.bombBayState, "open");
  assert.equal(heliBombBayOpen(craft.system), true);
  const before = craft.system.armor.underbody.value;
  const hit = await command("damage", craft, {side: "underbody", amount: 1});
  assert.match(hit, /armor absorbed 0; 1 penetrated; open bomb bay/);
  assert.doesNotMatch(hit, /lifted body shell/);
  assert.equal(craft.system.armor.underbody.value, before);
});

test("heliDamagePart, heliCrash, CACR blades, pontoon sinking and autorotation work accurately (pp. 11-12, 27, 73)", async () => {
  const {craft} = await makeHelicopter({pilotSkill: 1, pontoons: true, items: [HELICOPTER_PRESETS.winch]});
  await craft.update({"system.speed": 40, "system.handling": 3, "system.turnState.heli": heliState({altitude: 6, pontoonDPs: [7, 7]})});

  const player = {id: "p1", isGM: false};
  await assert.rejects(execute({action: "heliDamagePart", actorUuid: craft.uuid, part: "mainRotor", roll: 6}, player), /GM/i);
  await assert.rejects(execute({action: "heliCrash", actorUuid: craft.uuid}, player), /GM/i);

  assert.match(await command("heliDamagePart", craft, {part: "mainRotor", roll: 6}), /1d6=6 -> 2 dmg; 3\/5 DP left/i);
  assert.match(await command("heliDamagePart", craft, {part: "mainRotor", roll: 3}), /1d6=3 -> 1 dmg; 2\/5 DP left/i);
  assert.match(await command("heliDamagePart", craft, {part: "winchCable", damage: 6}), /4 DP left/i);

  await command("heliDamagePart", craft, {part: "tailRotor", roll: 6});
  await craft.update({"system.handling": -2});
  queueRolls(6);
  const tailOut = await command("heliDamagePart", craft, {part: "tailRotor", roll: 3});
  assert.match(tailOut, /stabilizing rotor destroyed/i);
  assert.equal(craft.system.turnState.heli.tailRotorLost, true);
  assert.equal(queuedRolls.length, 0);

  queueRolls(11, 5);
  const crashMsg = await command("heliCrash", craft, {difficulty: 3, skill: 0});
  assert.match(crashMsg, /divingVeer/i);
  assert.match(crashMsg, /rotors damaged/i);
  assert.equal(craft.system.turnState.heli.altitude, 4.5);
  assert.equal(craft.system.turnState.heli.diveSpeed, 10);
  assert.equal(craft.system.turnState.heli.rotorsDamaged, true);
  assert.equal(craft.system.turnState.firePenalty, null);
  assert.equal(Boolean(craft.system.turnState.specialAimBlocked), false);

  await craft.update({"system.ignition.running": false, "system.speed": 30, "system.turnState.heli.diveSpeed": 0});
  queueRolls(2, 2);
  await advanceTurn(craft);
  assert.equal(craft.system.speed, 25);
  assert.equal(craft.system.turnState.heli.altitude, 3.75);

  const fatal = await command("heliDamagePart", craft, {part: "mainRotor", roll: 6});
  assert.match(fatal, /main rotor destroyed.*free fall.*impact speed 20 mph/i);
  assert.equal(craft.system.turnState.heli.rotorsFailed, true);

  await craft.update({
    "system.ignition.running": true, "system.speed": 0,
    "system.turnState.heli.airborne": false, "system.turnState.heli.altitude": 0,
    "system.turnState.heli.flightPhase": "parked", "system.turnState.heli.onWater": true,
    "system.turnState.heli.rotorsFailed": false, "system.turnState.heli.mainRotorDP": 5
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
  const {craft} = await makeHelicopter({pilotSkill: 1, cacr: true, improvedTail: true, maneuverFoils: 2});
  await craft.update({
    "system.speed": 70, "system.handling": 3,
    "system.turnState.heli": heliState({altitude: 3, mainRotorDP: 2, tailRotorDP: 2, tailRotorMaxDP: 5, altitudeChangedTurn: "old"})
  });

  assert.equal(heliHandlingBonus(craft.system), 1);
  assert.equal(heliManeuverModifier(craft), -1);
  assert.equal(heliHazardReduction(craft), 1);
  assert.match(await command("hazard", craft, {difficulty: 1}), /improved tail assembly absorbs the D1 hazard/i);

  const status = helicopterSheetStatus(craft.system);
  assert.equal(status.airborne, true);
  assert.equal(status.altitude, 3);

  queueRolls(6);
  assert.match(await command("heliDamagePart", craft, {part: "mainRotor", roll: 6}), /coaxial rotor blade destroyed.*lost stabilizing rotor/i);
  assert.equal(craft.system.turnState.heli.tailRotorLost, true);
  assert.equal(craft.system.turnState.heli.rotorsFailed, false);
  assert.match(await command("heliDamagePart", craft, {part: "mainRotor", roll: 6}), /main rotor destroyed.*free fall/i);
  assert.equal(craft.system.turnState.heli.rotorsFailed, true);

  await command("end", craft, {});
  await command("start", craft, {});
  assert.equal(craft.system.turnState.heli.altitude, 3);
  assert.equal(craft.system.turnState.heli.tailRotorLost, true);
  assert.equal(craft.system.turnState.heli.rotorsFailed, true);
  assert.equal(craft.system.turnState.heli.altitudeChangedTurn, undefined);
  assert.equal(encounter().active, true);
});

test("pre-review P2 fixes: grasshopper single coasting, reverse-flight sign, pilot-out descent, warm-up cooldown, improved-tail dive, faulted gear speed", async () => {
  const {hopper, pilot} = await makeHopper("AirHopper", {pilotSkill: 0});
  await command("start", hopper, {});
  await hopper.update({"system.speed": 30, "system.ignition.running": false, "system.turnState.heli": heliState({altitude: 4, skidDPs: [0, 0]})});
  queueRolls(2);
  await advanceTurn(hopper);
  assert.equal(hopper.system.speed, 25);
  assert.equal(hopper.system.turnState.heli.altitude, 3.25);

  await hopper.update({"system.speed": -15});
  queueRolls(2);
  await advanceTurn(hopper);
  assert.equal(hopper.system.speed, -10);

  await hopper.update({"system.ignition.running": true, "system.speed": 25});
  await pilot.update({"system.health.value": 0});
  queueRolls(2);
  await advanceTurn(hopper);
  assert.equal(hopper.system.speed, 20);
  await pilot.update({"system.health.value": 3});

  await command("end", hopper, {});
  const {craft} = await makeHelicopter({name: "TailDive", pilotSkill: 1, improvedTail: true, retractableLandingGear: true});
  await craft.update({"system.speed": 60, "system.handling": -3, "system.turnState.heli": heliState({altitude: 4, skidDPs: [0, 0], gearState: "extended"})});

  queueRolls(6);
  assert.match(await command("heliAltitude", craft, {mode: "dive", amount: 1}), /control 1d6=6/i);
  assert.equal(queuedRolls.length, 0);

  await advanceTurn(craft, hopper);
  await craft.update({"system.speed": 5, "system.turnState.heli.altitude": 0.5, "system.turnState.heli.diveSpeed": 0});
  await command("heliAltitude", craft, {mode: "land"});
  assert.equal(craft.system.turnState.heli.airborne, false);
  await craft.update({"system.ignition.running": false});
  await advanceTurn(craft, hopper);
  assert.equal(craft.system.turnState.heli.warmedUp, false);
  await craft.update({"system.ignition.running": true});
  assert.match(await command("heliTakeoff", craft, {}), /3 turns warm-up/i);

  await command("end", craft, {});
  const {craft: seaplane} = await makeHelicopter({name: "SinkingHeli", pilotSkill: 1, pontoons: true});
  await seaplane.update({"system.turnState.heli": heliState({airborne: false, altitude: 0, flightPhase: "parked", warmedUp: false, unfoldTurnsLeft: 0, warmupTurnsLeft: 0, pontoonDPs: [7, 7], onWater: true})});
  await command("heliDamagePart", seaplane, {part: "pontoon", index: 0, damage: 7});
  assert.equal(seaplane.system.turnState.heli.pontoonSinkTurnsLeft, 3);
  await command("heliTakeoff", seaplane, {});
  assert.equal(seaplane.system.turnState.heli.flightPhase, "warmingUp");
  await advanceTurn(seaplane, craft, hopper);
  await advanceTurn(seaplane, craft, hopper);
  await advanceTurn(seaplane, craft, hopper);
  assert.equal(seaplane.system.turnState.heli.pontoonSinkTurnsLeft, 0);
  assert.equal(seaplane.system.turnState.heli.flightPhase, "parked");
  assert.equal(seaplane.system.turnState.heli.airborne, false);
  await advanceTurn(seaplane, craft, hopper);
  assert.equal(seaplane.system.turnState.heli.airborne, false);

  await seaplane.update({
    "system.turnState.heli.warmedUp": true, "system.turnState.heli.onWater": true,
    "system.turnState.heli.pontoonSinkTurnsLeft": 1, "system.turnState.heli.flightPhase": "parked", "system.turnState.heli.airborne": false
  });
  await command("heliTakeoff", seaplane, {});
  assert.equal(seaplane.system.turnState.heli.flightPhase, "liftoff");
  await advanceTurn(seaplane, craft, hopper);
  assert.equal(seaplane.system.turnState.heli.airborne, true);
  assert.equal(seaplane.system.turnState.heli.onWater, false);
  assert.equal(seaplane.system.turnState.heli.pontoonSinkTurnsLeft, null);
});

test("Codex P2 fixes: climb horizontal deduction, >10 mph decel Crash Table 4, airborne hazard Crash Table 4, grasshopper air stats, boat grasshopper no flooding, controller enforcement", async () => {
  const {craft, pilot: untrainedPilot} = await makeHelicopter({name: "ControlCheck", pilotSkill: -1, armor: {front: 10, rear: 10, left: 10, right: 10, top: 10, underbody: 10}});
  const trainedPassenger = driver("Trained Passenger");
  trainedPassenger.system.campaign = {skills: [{key: "helicopterPilot", level: 2}]};
  craft.system.crew.push({actorId: trainedPassenger.id, role: "passenger"});
  game.actors.push(trainedPassenger);
  await assert.rejects(command("heliTakeoff", craft, {person: trainedPassenger.id}), /Only the active pilot at the controls/i);

  untrainedPilot.system.campaign = {skills: [{key: "helicopterPilot", level: 1}]};
  const tok = token(craft, 500, 500, 0);
  await craft.update({"system.speed": 40, "system.handling": 6, "system.turnState.heli": heliState()});

  assert.match(await command("heliAltitude", craft, {mode: "climb", amount: 0.5}), /climbs 0\.5" to altitude 2\.5"/i);
  assert.deepEqual(craft.system.turnState.heli.climbDeductions, [1, 0, 0, 0, 0]);
  await assert.rejects(command("move", craft, {kind: "straight", distance: 1, tokenUuid: tok.uuid, phase: phaseKey(encounter())}), /remaining|allowance|movement/i);

  queueRolls(5);
  const decelMsg = await command("speed", craft, {speed: 25, phase: phaseKey(encounter())});
  assert.match(decelMsg, /helicopter deceleration over 10 mph \(Crash Table 4\)/i);
  assert.match(decelMsg, /involuntaryVeer/i);
  assert.equal(craft.system.turnState.heli.altitude, 2);

  await craft.update({"system.speed": 40, "system.handling": -3});
  queueRolls(1, 5);
  const hazMsg = await command("hazard", craft, {difficulty: 3, phase: phaseKey(encounter())});
  assert.match(hazMsg, /Crash Table 4.*involuntaryVeer/i);
  assert.equal(craft.system.turnState.crash ?? null, null);
  assert.equal(craft.system.turnState.heli.altitude, 1.5);

  await command("end", craft, {});
  const {hopper} = await makeHopper("SwitchHopper");
  const groundAccel = hopper.system.acceleration, groundTop = hopper.system.topSpeed;
  token(hopper, 700, 500, 0);
  await command("start", hopper, {});
  await hopper.update({"system.turnState.heli": heliState({airborne: false, altitude: 0, flightPhase: "liftoff", unfoldTurnsLeft: 0, warmupTurnsLeft: 0, skidDPs: [0, 0]})});
  await advanceTurn(craft, hopper);
  assert.equal(hopper.system.turnState.heli.airborne, true);
  assert.equal(hopper.system.handlingClass, 2);
  assert.notEqual(hopper.system.topSpeed, groundTop);
  assert(hopper.system.acceleration <= 10 && hopper.system.acceleration < groundAccel);
  await command("heliAltitude", hopper, {mode: "land"});
  assert.equal(hopper.system.turnState.heli.airborne, false);
  assert.equal(hopper.system.acceleration, groundAccel);
  assert.equal(hopper.system.topSpeed, groundTop);

  await command("end", hopper, {});
  const {hopper: flyBoat} = await makeHopper("SkySkiff", {body: "speedboat", chassis: null, plant: "heliSmall", wheels: 0, topArmor: 0});
  token(flyBoat, 900, 500, 0);
  await command("start", flyBoat, {});
  await flyBoat.update({"system.speed": 30, "system.armor.underbody.value": 0, "system.turnState.heli": heliState({altitude: 3, skidDPs: [0, 0]})});
  await advanceTurn(craft, hopper, flyBoat);
  assert.equal(flyBoat.system.turnState.boat?.waterSpaces ?? 0, 0);

  await craft.update({"system.speed": 40, "system.handling": -3, "system.turnState.heli.airborne": true, "system.turnState.heli.altitude": 1, "system.turnState.heli.diveSpeed": 0, "system.turnState.heli.flightPhase": "airborne"});
  queueRolls(1, 11, 2);
  await command("hazard", craft, {difficulty: 3, phase: phaseKey(encounter())});
  assert.equal(craft.system.turnState.heli.airborne, false);
  assert.equal(craft.system.turnState.heli.altitude, 0);
  assert.equal(craft.system.turnState.heli.diveSpeed, 0);
  assert.equal(craft.system.speed, 0);

  await craft.update({
    "system.speed": 5, "system.handling": 4, "system.turnState.heli.airborne": true,
    "system.turnState.heli.altitude": 2, "system.turnState.heli.flightPhase": "airborne",
    "system.turnState.heli.altitudeChangedTurn": null, "system.turnState.heli.climbTurn": null,
    "system.turnState.heli.climbInches": 0, "system.turnState.heli.climbDeductions": null, "system.turnState.speedChangedTurn": null
  });
  await command("heliAltitude", craft, {mode: "climb", amount: 0.25});
  assert.equal(craft.system.turnState.heli.climbDeductions.reduce((a, b) => a + b, 0), 0.5);
  await assert.rejects(command("speed", craft, {speed: 0, phase: phaseKey(encounter())}), /Insufficient remaining forward movement/i);
  await command("speed", craft, {speed: 10, phase: phaseKey(encounter())});
  assert.deepEqual(craft.system.turnState.heli.climbDeductions, [0.5, 0, 0, 0, 0]);

  await advanceTurn(craft, hopper, flyBoat);
  await craft.update({"system.speed": 20, "system.handling": 4, "system.turnState.heli.airborne": true, "system.turnState.heli.altitude": 2, "system.turnState.heli.flightPhase": "airborne", "system.turnState.heli.altitudeChangedTurn": null, "system.turnState.speedChangedTurn": null});
  await command("heliAltitude", craft, {mode: "climb", amount: 0.5});
  assert.deepEqual(craft.system.turnState.heli.climbDeductions, [1, 0, 0, 0, 0]);
  for (const a of [craft, hopper, flyBoat]) await command("skipMovement", a, {});
  await command("next", craft, {});
  await command("speed", craft, {speed: 10, phase: phaseKey(encounter())});
  assert.equal(craft.system.speed, 10);
  assert.deepEqual(craft.system.turnState.heli.climbDeductions, [1, 0, 0, 0, 0]);

  await hopper.update({"system.speed": 0, "system.turnState.heli.airborne": false, "system.turnState.heli.flightPhase": "warmingUp", "system.turnState.speedChangedTurn": null});
  await assert.rejects(command("speed", hopper, {speed: 15, phase: phaseKey(encounter())}), /takeoff sequence cannot change ground speed/i);

  await craft.update({"system.speed": 40, "system.handling": 4, "system.turnState.heli.airborne": true, "system.turnState.heli.altitude": 3, "system.turnState.heli.diveSpeed": 0, "system.turnState.heli.flightPhase": "airborne", "system.turnState.heli.altitudeChangedTurn": null});
  const qDive = await command("heliAltitude", craft, {mode: "dive", amount: 0.25});
  assert.match(qDive, /speed 42\.5 mph/i);
  assert.equal(craft.system.speed, 42.5);
  assert.equal(craft.system.turnState.heli.diveSpeed, 2.5);

  await craft.update({"system.speed": 40, "system.handling": 4});
  await command("hazard", craft, {difficulty: 2, phase: phaseKey(encounter())});
  assert.equal(craft.system.turnState.hazard?.phase, phaseKey(encounter()));
  assert.equal(craft.system.turnState.hazard?.difficulty, 2);
  await command("hazard", craft, {difficulty: 1, phase: phaseKey(encounter())});
  assert.equal(craft.system.turnState.hazard?.difficulty, 3);

  await craft.update({"system.speed": 40, "system.handling": -3, "system.turnState.heli.altitude": 3, "system.turnState.heli.climbTurn": null, "system.turnState.heli.climbInches": 0, "system.turnState.heli.climbDeductions": null, "system.turnState.spent": 0});
  queueRolls(1, 5);
  const moveMsg = await command("move", craft, {kind: "bend", angle: 30, distance: 1, tokenUuid: tok.uuid, phase: phaseKey(encounter())});
  assert.match(moveMsg, /Crash Table 4.*involuntaryVeer/i);
  assert.equal(craft.system.turnState.crash ?? null, null);
  assert.equal(craft.system.turnState.heli.altitude, 2.5);

  await hopper.update({"system.design.suspension": "light", "system.speed": 40, "system.handling": 4, "system.turnState.heli.airborne": true, "system.turnState.heli.altitude": 0.5, "system.turnState.heli.flightPhase": "airborne"});
  queueRolls(5);
  await command("heliCrash", hopper, {difficulty: 3, skill: 0});
  assert.equal(hopper.system.turnState.heli.airborne, false);
  assert.equal(hopper.system.speed, 0);
  assert.equal(hopper.system.handling, 1);

  await hopper.update({"system.speed": 40, "system.handling": 3, "system.turnState.heli.airborne": true, "system.turnState.heli.altitude": 0.5, "system.turnState.heli.flightPhase": "airborne"});
  queueRolls(1, 5);
  await command("hazard", hopper, {difficulty: 8, phase: phaseKey(encounter())});
  assert.equal(hopper.system.turnState.heli.airborne, false);
  assert.equal(hopper.system.speed, 0);
  assert.equal(hopper.system.handling, -5);
});

test("Codex round-3 P2 fixes: powered-flight height metadata, airborne maneuver limits, retracted-gear tire targeting, and crash fire block expiry", async () => {
  const {craft} = await makeHelicopter({name: "AirborneHeli", pilotSkill: 1, retractableLandingGear: true, armor: {front: 10, rear: 10, left: 10, right: 10, top: 10, underbody: 10}, start: false});
  const carDriver = driver("Car Driver");
  const car = vehicle("Ground Target", carDriver);
  game.actors.push(carDriver, car);
  await gun(craft); const heliMg = craft.items.at(-1);
  const carMg = await gun(car);
  await command("build", craft, {});
  await command("build", car, {});
  const tok = token(craft, 500, 500, 0), carTok = token(car, 500, 450, 0);
  await command("start", craft, {participants: [craft.uuid, car.uuid]});

  await craft.update({"system.speed": 40, "system.handling": 2, "system.turnState.heli": heliState({altitude: 3, skidDPs: [0, 0], gearState: "retracted"}), "system.turnState.phase": phaseKey(encounter()), "system.turnState.spent": 0});
  await car.update({"system.speed": 0});
  assert.match(await command("move", craft, {kind: "straight", distance: 1, tokenUuid: tok.uuid, phase: phaseKey(encounter())}), /moved 1 inches/i);

  await craft.update({"system.turnState.spent": 0, "system.turnState.maneuvered": false});
  await assert.rejects(command("move", craft, {kind: "bend", angle: 75, distance: 1, tokenUuid: tok.uuid, phase: phaseKey(encounter())}), /harder than D3/i);
  await assert.rejects(command("move", craft, {kind: "controlledSkid", angle: 15, skid: 0.25, distance: 1, tokenUuid: tok.uuid, phase: phaseKey(encounter())}), /cannot perform controlledSkid/i);
  await assert.rejects(command("move", craft, {kind: "bootlegger", angle: 90, distance: 1, tokenUuid: tok.uuid, phase: phaseKey(encounter())}), /cannot perform bootlegger/i);

  await carTok.update({x: 500, y: 900, rotation: 0});
  await tok.update({x: 500, y: 500, rotation: 180});
  await craft.update({"system.turnState.spent": 1});
  await assert.rejects(command("attack", car, {itemId: carMg.id, targetUuid: tok.uuid, targetType: "tire", tire: 0, phase: phaseKey(encounter())}), /retracted.*cannot be targeted/i);

  // Persisted flight altitude feeds weapon targeting height: steep upward shot from 0.5" away at 3" (45 ft) aloft is refused!
  await carTok.update({x: 500, y: 550, rotation: 0});
  await assert.rejects(command("attack", car, {itemId: carMg.id, targetUuid: tok.uuid, targetType: "body", phase: phaseKey(encounter())}), /cannot be aimed that high|elevation|steep/i);
  await carTok.update({x: 500, y: 900, rotation: 0});

  queueRolls(11, 2);
  await command("heliCrash", craft, {difficulty: 3, skill: 0});
  assert.equal(craft.system.turnState.firePenalty, null);
  assert.equal(Boolean(craft.system.turnState.specialAimBlocked), false);
  await assert.rejects(command("attack", craft, {itemId: heliMg.id, targetUuid: carTok.uuid, targetType: "body", phase: phaseKey(encounter())}), /crash prevents aimed fire/i);
  await advanceTurn(craft, car);
  assert.equal(craft.system.speed > 0, true);
  assert.equal(craft.system.turnState.firePenalty, 0);
  await command("skipMovement", craft, {});
  queueRolls(12, 4);
  assert.match(await command("attack", craft, {itemId: heliMg.id, targetUuid: carTok.uuid, targetType: "body", phase: phaseKey(encounter())}), new RegExp(heliMg.name, "i"));

  // Airborne helicopter rotation (pivot) succeeds at 10 mph (D2), consumes the full phase allowance even with distance 0, and is refused > 20 mph!
  await advanceTurn(craft, car);
  await craft.update({"system.speed": 10, "system.handling": 4, "system.turnState.spent": 0, "system.turnState.maneuvered": false});
  const rotMsg = await command("move", craft, {kind: "pivot", angle: 90, distance: 0, tokenUuid: tok.uuid, phase: phaseKey(encounter())});
  assert.match(rotMsg, /D2 airborne maneuver/i);
  assert.equal(craft.system.turnState.spent, 1);
  await assert.rejects(command("move", craft, {kind: "straight", distance: 0.25, tokenUuid: tok.uuid, phase: phaseKey(encounter())}), /insufficient movement remaining/i);
  await craft.update({"system.speed": 25, "system.turnState.spent": 0, "system.turnState.maneuvered": false});
  await assert.rejects(command("move", craft, {kind: "pivot", angle: 90, distance: 0.5, tokenUuid: tok.uuid, phase: phaseKey(encounter())}), /only rotate at 20 mph or less/i);

  // Airborne grasshopper with two destroyed wheels can still change speed and steer, then regains wheel-disabled block on touchdown!
  await command("end", craft, {});
  const {hopper} = await makeHopper("WheelLossHopper");
  const hopTok = token(hopper, 300, 300, 0);
  await command("start", hopper, {participants: [hopper.uuid]});
  await hopper.update({
    "system.speed": 40, "system.handling": 4,
    "system.tires": [
      {label: "FL", corner: "front-left", value: 0, max: 9, wheelLost: true},
      {label: "FR", corner: "front-right", value: 0, max: 9, wheelLost: true},
      {label: "RL", corner: "rear-left", value: 9, max: 9, missing: false},
      {label: "RR", corner: "rear-right", value: 9, max: 9, missing: false}
    ],
    "system.turnState.heli": heliState({altitude: 2, skidDPs: [0, 0]}),
    "system.turnState.phase": phaseKey(encounter()), "system.turnState.spent": 0
  });
  await command("speed", hopper, {speed: 30, phase: phaseKey(encounter())});
  assert.equal(hopper.system.speed, 30);
  assert.match(await command("move", hopper, {kind: "bend", angle: 15, distance: 1, tokenUuid: hopTok.uuid, phase: phaseKey(encounter())}), /D1 airborne maneuver/i);
  await command("skipMovement", craft, {});
  await command("next", hopper, {});
  await hopper.update({"system.turnState.heli.airborne": false, "system.turnState.heli.altitude": 0, "system.turnState.speedChangedTurn": null});
  await assert.rejects(command("speed", hopper, {speed: 20, phase: phaseKey(encounter())}), /Missing wheels prevent/i);
});
