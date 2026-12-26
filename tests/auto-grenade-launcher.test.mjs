// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992) pp. 17-18, 29: automatic grenade launcher (AGL) and
// high-velocity (HV) grenades (both military-flagged).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {
  AUTO_GRENADE_LAUNCHER_CAPACITY,
  AUTO_GRENADE_LAUNCHER_MAX_SALVO,
  AUTO_GRENADE_LAUNCHER_SOURCE,
  GRENADE_LAUNCHER_GRADES,
  consumeGrenadeSalvo,
  grenadeRoundFlight,
  grenadeRoundsCost,
  grenadeRoundsWeight,
  isAutoGrenadeLauncher,
  loadGrenadeFeed,
  parseGrenadeRound,
  validateGrenadeRounds
} from "../module/rules/grenade-launcher.mjs";
import {eligibleTripodPresets} from "../module/rules/personal-tripods.mjs";
import {militaryOf,presetListLabel,publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {vehicleLauncherContext} from "../module/sheets/vehicle-launcher.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";

const BOOK = "catalog-from-hell-1992";
const allow = () => {
  const get = game.settings.get;
  game.settings.get = (scope, key) => key === publicationSettingKey(BOOK) ? true : get(scope, key);
};

beforeEach(resetGameplay);

test("AGL carries verified pp. 17-18 numbers, military flag, large-bore class, and is excluded from tripods", () => {
  const preset = PRESETS.autoGrenadeLauncher, data = preset.system;
  assert.deepEqual(sourceOf(preset), AUTO_GRENADE_LAUNCHER_SOURCE);
  assert.equal(militaryOf(preset), true);
  assert.equal(presetListLabel(preset), "Automatic grenade launcher · Military · Catalog from Hell p. 17");
  assert.equal(isAutoGrenadeLauncher(preset), true);
  assert.deepEqual(
    [preset.type, data.kind, data.toHit, data.cost, data.weight, data.spaces, data.durability, data.ammunition, data.maxRange],
    ["weapon", "grenadeLauncher", 7, 5000, 250, 2, {value: 3, max: 3}, {value: 0, max: AUTO_GRENADE_LAUNCHER_CAPACITY}, 400]
  );
  assert.equal(weaponDeclarationClass(data), "largeBore");
  assert.equal(eligibleTripodPresets().includes("autoGrenadeLauncher"), false);
  assert.equal(GRENADE_LAUNCHER_GRADES.hv.military, true);
  assert.equal(GRENADE_LAUNCHER_GRADES.agl.military, false);
});

test("round grades: AGL (+$20, 5 lb, 400\"), HV (+$50, 8 lb, 20\"-650\", 8\"/phase), and standard GL (4 lb, 60\" in AGL)", () => {
  const aglFrag = parseGrenadeRound("fragmentation:agl");
  assert.deepEqual([aglFrag.type, aglFrag.grade, aglFrag.fuse, aglFrag.cost, aglFrag.weight, aglFrag.token], ["fragmentation", "agl", "timer", 45, 5, "fragmentation:agl"]);
  const hvImpact = parseGrenadeRound("smoke:impact:hv");
  assert.deepEqual([hvImpact.type, hvImpact.grade, hvImpact.fuse, hvImpact.cost, hvImpact.weight, hvImpact.military, hvImpact.token], ["smoke", "hv", "impact", 120, 8, true, "smoke:hv:impact"]);
  const stdGl = parseGrenadeRound("smoke:gl");
  assert.deepEqual([stdGl.type, stdGl.grade, stdGl.cost, stdGl.weight, stdGl.token], ["smoke", "gl", 20, 4, "smoke"]);

  // Standard GL rejects AGL and HV rounds.
  assert.throws(() => validateGrenadeRounds(["fragmentation:agl"], 10), /automatic grenade launcher/i);
  assert.throws(() => validateGrenadeRounds(["fragmentation:hv"], 10), /automatic grenade launcher/i);

  // Loaded weight of 20 AGL rounds = 250 + 100 = 350 lb (matches p. 17).
  const twenty = Array(20).fill("smoke:agl");
  assert.equal(grenadeRoundsWeight(twenty, 20, {auto: true}), 100);
  assert.equal(grenadeRoundsCost(twenty, 20, {auto: true}), 800); // 20 * ($20 + $20)
  const built = construction({body: "van", chassis: "extraHeavy", wheels: 6, plant: "car6", items: [{...structuredClone(PRESETS.autoGrenadeLauncher), system: {...structuredClone(PRESETS.autoGrenadeLauncher.system), ammunition: {value: 20, max: 20}, grenadeRounds: twenty}}]});
  const empty = construction({body: "van", chassis: "extraHeavy", wheels: 6, plant: "car6"});
  assert.equal(built.weight - empty.weight, 350);
  assert.equal(built.cost - empty.cost, 5800);

  // Range and flight phase calculations.
  assert.deepEqual(grenadeRoundFlight("gl", 60, {auto: true}), {flightPhases: 15, minRange: 0, maxRange: 60});
  assert.throws(() => grenadeRoundFlight("gl", 61, {auto: true}), /60 inches/);
  assert.deepEqual(grenadeRoundFlight("agl", 20, {auto: true}), {flightPhases: 5, minRange: 0, maxRange: 400});
  assert.deepEqual(grenadeRoundFlight("agl", 400, {auto: true}), {flightPhases: 100, minRange: 0, maxRange: 400});
  assert.throws(() => grenadeRoundFlight("agl", 401, {auto: true}), /400 inches/);
  assert.throws(() => grenadeRoundFlight("hv", 19.5, {auto: true}), /minimum range of 20 inches/);
  assert.deepEqual(grenadeRoundFlight("hv", 20, {auto: true}), {flightPhases: 3, minRange: 20, maxRange: 650});
  assert.deepEqual(grenadeRoundFlight("hv", 40, {auto: true}), {flightPhases: 5, minRange: 20, maxRange: 650});
  assert.deepEqual(grenadeRoundFlight("hv", 650, {auto: true}), {flightPhases: 82, minRange: 20, maxRange: 650});
  assert.throws(() => grenadeRoundFlight("hv", 651, {auto: true}), /650 inches/);
  // Classic GL preserves 5-phase flight.
  assert.deepEqual(grenadeRoundFlight("gl", 12, {auto: false, maxRange: 1000}), {flightPhases: 5, minRange: 0, maxRange: 1000});
});

test("AGL rotary magazine fires 1-3 rounds in any order; standard GL stays strict FIFO 1 round", () => {
  const glData = {...structuredClone(PRESETS.grenadeLauncher.system), ammunition: {value: 3, max: 10}, grenadeRounds: ["smoke", "fragmentation", "paint"]};
  assert.throws(() => consumeGrenadeSalvo(glData, {salvo: 2}), /Only an automatic grenade launcher/);
  assert.throws(() => consumeGrenadeSalvo(glData, {rounds: ["paint"]}), /strictly in loaded order/);

  const aglData = loadGrenadeFeed(structuredClone(PRESETS.autoGrenadeLauncher.system), {rounds: ["smoke", "fragmentation:hv", "paint:gl", "fragmentation:impact"]});
  assert.deepEqual(aglData.grenadeRounds, ["smoke:agl", "fragmentation:hv", "paint", "fragmentation:agl:impact"]);
  const full = {...structuredClone(PRESETS.autoGrenadeLauncher.system), ammunition: aglData.ammunition, grenadeRounds: aglData.grenadeRounds};

  // Pick 2 non-adjacent rounds out of order!
  const pick = consumeGrenadeSalvo(full, {rounds: ["paint:gl", "fragmentation:hv"]});
  assert.deepEqual(pick.rounds.map(r => r.token), ["paint", "fragmentation:hv"]);
  assert.deepEqual(pick.grenadeRounds, ["smoke:agl", "fragmentation:agl:impact"]);
  assert.equal(pick.ammunition.value, 2);

  // Salvo > 3 is refused.
  assert.throws(() => consumeGrenadeSalvo(full, {salvo: AUTO_GRENADE_LAUNCHER_MAX_SALVO + 1}));
});

test("3-grenade AGL salvo shares ONE 2d6 to-hit roll and scatters each grenade separately", async () => {
  allow();
  const gunner = driver("Gunner"), other = driver("Other");
  const car = vehicle("Car", gunner), mark = vehicle("Target", other);
  game.actors.push(gunner, other, car, mark);
  token(car, 100, 1000, 0);
  token(mark, 100, 1400, 0);
  canvas.scene = scene;
  scene.width = 4000; scene.height = 4000;

  await command("preset", car, {preset: "autoGrenadeLauncher", mount: "front"});
  const agl = car.items.at(-1);
  // Load 3 impact-fused AGL smoke rounds (default grade -> :agl) and 1 HV impact smoke round.
  await command("loadGrenadeLauncher", car, {itemId: agl.id, rounds: ["smoke:impact", "smoke:impact", "smoke:impact", "smoke:hv:impact"]});
  assert.deepEqual(agl.system.grenadeRounds, ["smoke:agl:impact", "smoke:agl:impact", "smoke:agl:impact", "smoke:hv:impact"]);

  // Verify sheet context exposes AGL salvo controls cleanly.
  const view = vehicleLauncherContext({sheetId: "sheet", weapon: agl, items: car.items.contents, system: car.system, state: {active: true, id: "e1", turn: 1, phase: 1}, inEncounter: true});
  assert.equal(view.launcherAuto, true);
  assert.equal(view.launcherMaxSalvo, 3);
  assert.match(view.launcherPayloads, /:hv/);

  await command("start");
  // Token car top-left is (100, 1000) px = (1, 10) in (0.5x1 in), center (1.25, 10.5), front midpoint (1.25, 10.0).
  // Target at (1.25, 6.0) in -> exact range = 4.0 in -> AGL flight = ceil(4 / 4) = 1 phase!
  const fireReport = await command("fireGrenadeLauncher", car, {itemId: agl.id, person: gunner.id, x: 1.25, y: 6, salvo: 3});
  assert.match(fireReport, /3-grenade salvo/);
  assert.match(fireReport, /shared to-hit roll with separate scatter/);
  assert.equal(agl.system.ammunition.value, 1);

  const state = encounter();
  assert.equal(state.grenades.length, 3);
  assert.equal(new Set(state.grenades.map(g => g.salvoId)).size, 1, "all 3 grenades share one salvoId");
  assert.equal(state.grenades.every(g => g.landsAt - g.activatedAt === 1), true, "4\" AGL shot lands in 1 phase");

  // Advance 1 phase so all 3 grenades land; assert a single 2d6 to-hit roll and 3 separate scatter rolls.
  let toHitRolls = 0;
  const scatterFormulas = [];
  const directions = [1, 2, 4]; // right, left, long -> 3 distinct scatter positions
  const distances = [4, 5, 6];
  const BaseRoll = Roll;
  globalThis.Roll = class extends BaseRoll {
    async evaluate() {
      await super.evaluate();
      if (this.formula === "2d6") {
        // 2d6 = 7 with -1 range modifier = 6 vs to-hit 7 (miss by 1 -> 1d6-1 scatter).
        toHitRolls++;
        this.total = 7;
        this.dice = [{results: [{result: 3, active: true}, {result: 4, active: true}]}];
      } else if (this.formula === "1d6") {
        const d = directions.shift() ?? 1;
        this.total = d;
        this.dice = [{results: [{result: d, active: true}]}];
      } else {
        scatterFormulas.push(this.formula);
        const d = distances.shift() ?? 4;
        this.total = d - 1;
        this.dice = [{results: [{result: d, active: true}]}];
      }
      return this;
    }
  };

  await command("next");
  assert.equal(toHitRolls, 1, "only ONE 2d6 to-hit roll is made for the entire 3-grenade salvo");
  assert.deepEqual(scatterFormulas, ["1d6-1", "1d6-1", "1d6-1"]);
  const landed = encounter().grenadeHistory.slice(-3);
  assert.equal(landed.length, 3);
  assert.deepEqual(landed.map(g => g.landingDice), [7, 7, 7]);
  const coords = new Set(landed.map(g => `${g.position.x.toFixed(3)},${g.position.y.toFixed(3)}`));
  assert.equal(coords.size, 3, "each grenade in the salvo scatters separately to its own landing square");
});

test("HV grenade enforces 20\" minimum range and flies at 8\" per phase (3 phases at 20\")", async () => {
  allow();
  const gunner = driver("Gunner"), other = driver("Other");
  const car = vehicle("Car", gunner), mark = vehicle("Target", other);
  game.actors.push(gunner, other, car, mark);
  token(car, 100, 3000, 0);
  token(mark, 100, 3400, 0);
  canvas.scene = scene;
  scene.width = 4000; scene.height = 4000;

  await command("preset", car, {preset: "autoGrenadeLauncher", mount: "front"});
  const agl = car.items.at(-1);
  await command("loadGrenadeLauncher", car, {itemId: agl.id, rounds: ["smoke:hv:impact"]});
  await command("start");

  // Front midpoint is at (1.25, 30.0) in. Target at (1.25, 20.0) is 10" away -> rejected (< 20" min range)!
  await assert.rejects(command("fireGrenadeLauncher", car, {itemId: agl.id, person: gunner.id, x: 1.25, y: 20}), /minimum range of 20 inches/);

  // Target at (1.25, 10.0) is 20" away -> accepted, lands in ceil(20 / 8) = 3 phases!
  const report = await command("fireGrenadeLauncher", car, {itemId: agl.id, person: gunner.id, x: 1.25, y: 10});
  assert.match(report, /landing in 3 phases/);
  const g = encounter().grenades.at(-1);
  assert.equal(g.landsAt - g.activatedAt, 3);
  assert.equal(g.grade, "hv");
});

test("timer-fused AGL shots are refused when the timer would expire before landing, and succeed within the window", async () => {
  allow();
  const gunner = driver("Gunner"), other = driver("Other");
  const car = vehicle("Car", gunner), mark = vehicle("Target", other);
  game.actors.push(gunner, other, car, mark);
  token(car, 100, 15000, 0);
  token(mark, 100, 15400, 0);
  canvas.scene = scene;
  scene.width = 20000; scene.height = 20000;

  await command("preset", car, {preset: "autoGrenadeLauncher", mount: "front"});
  const agl = car.items.at(-1);
  await command("loadGrenadeLauncher", car, {itemId: agl.id, rounds: ["smoke:agl", "smoke:hv"]});
  await command("start");

  // Front midpoint is at (1.25, 150.0) in. Target at (1.25, 30.0) is 120" away (30 phases flight for AGL).
  // A 1-second timer runs out at phase 9 (< 30) -> refused before spending ammo or crew action!
  await assert.rejects(
    command("fireGrenadeLauncher", car, {itemId: agl.id, person: gunner.id, x: 1.25, y: 30, delay: 1}),
    /runs out before smoke:agl reaches/
  );
  assert.equal(agl.system.ammunition.value, 2);
  assert.equal(gunner.system.lastFired, "");

  // Target at (1.25, 130.0) is 20" away (5 phases flight for AGL); 1-second timer detonates at end of turn 2 (phase 9 >= 5) -> succeeds!
  const ok = await command("fireGrenadeLauncher", car, {itemId: agl.id, person: gunner.id, x: 1.25, y: 130, delay: 1});
  assert.match(ok, /landing in 5 phases; 1-second timer/);
  const g = encounter().grenades.at(-1);
  assert.ok(g.detonatesAt >= g.landsAt);
});
