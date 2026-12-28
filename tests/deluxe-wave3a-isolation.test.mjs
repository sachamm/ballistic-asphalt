// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CLASSIC_RULESET as classic, DELUXE_RULESET as deluxe} from "../module/rules/ruleset.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {stockDesignChoices} from "../module/data/stock-designs.mjs";
import {registerGameplay} from "../module/services/gameplay.mjs";
import {readEncounter, saveEncounter} from "../module/services/encounter-store.mjs";
import {worldAllowedFamilies, worldPublications} from "../module/services/publications.mjs";
import {applyWorldRuleset, isRulesetConfigured, worldRuleset} from "../module/services/ruleset.mjs";
import {command, driver, hooks, phases, resetGameplay, saved, scene, setRuleset, token, vehicle} from "./support/gameplay-fixture.mjs";

const key = "ballistic-asphalt.ruleset";

function addCar(name) {
  const pilot = driver(name + " pilot"), car = vehicle(name, pilot);
  game.actors.push(pilot, car);
  return car;
}

test("an unconfigured world starts in Deluxe and guards both setting writes and resets during play", async () => {
  resetGameplay({ruleset:undefined, rulesetConfigured:false});
  const settings = new Map();
  game.settings.settings = settings;
  game.settings.register = (scope, name, config) => settings.set(scope + "." + name, config);
  registerGameplay();
  for (const [name, value] of [["ruleset", deluxe], ["rulesetConfigured", false], ["deluxeFireTable", false]]) {
    const entry = settings.get("ballistic-asphalt." + name);
    assert.equal(entry.scope, "world");
    assert.equal(entry.default, value);
  }
  assert.equal(worldRuleset(), deluxe);
  assert.equal(isRulesetConfigured(), false);
  assert.equal(hooks.preCreateSetting({}, {key, value:classic}), true);
  await applyWorldRuleset(classic);
  assert.equal(isRulesetConfigured(), true);
  assert.equal(settings.get("ballistic-asphalt.deluxeFireTable").config, false);
  canvas.scene = scene;
  token(addCar("Car"), 400, 900, 0);
  await command("start");
  const current = {key, value:JSON.stringify(classic)};
  assert.equal(hooks.preCreateSetting({}, current), false);
  assert.equal(hooks.preUpdateSetting(current, {value:JSON.stringify(deluxe)}), false);
  assert.equal(hooks.preUpdateSetting(current, {value:classic}), true);
  assert.equal(hooks.preUpdateSetting({key:"other.ruleset"}, {value:deluxe}), true);
  assert.equal(hooks.preDeleteSetting(current), false);
  await assert.rejects(applyWorldRuleset(deluxe), /encounter is active/);
  assert.equal(worldRuleset(), classic);
  assert.equal(saved.rules.ruleset, classic);
  await command("end");
  assert.equal(hooks.preDeleteSetting(current), true);
  await applyWorldRuleset(deluxe);
  assert.equal(settings.get("ballistic-asphalt.deluxeFireTable").config, true);
});

for (const [ruleset, count, other] of [[deluxe, 10, classic], [classic, 5, deluxe]]) {
  test(ruleset + " retains its clock across two turns and releases it for the next encounter", async () => {
    resetGameplay({ruleset});
    canvas.scene = scene;
    const car = addCar("Car");
    token(car, 400, 900, 0);
    await command("start");
    setRuleset(other); // Simulate a world change outside the guarded settings API.
    for (const turn of [1, 2]) {
      await phases(count - 1);
      assert.deepEqual([saved.turn, saved.phase, saved.rules.ruleset], [turn, count, ruleset]);
      saved.pending.push({actorUuid:car.uuid, weapon:true, side:"front", amount:2, travelHeading:0});
      await command("next");
      assert.equal(car.system.armor.front.value, 20 - 2 * turn);
      assert.deepEqual([saved.turn, saved.phase, saved.pending], [turn + 1, 1, []]);
    }
    await command("end");
    foundry.utils.randomID = () => "second-duel";
    await command("start");
    assert.equal(saved.rules.ruleset, other);
    await phases(other === deluxe ? 10 : 5);
    assert.deepEqual([saved.turn, saved.phase], [2, 1]);
  });
}

test("a stale service write cannot cross an edition change at the same encounter, turn and phase", async () => {
  resetGameplay({ruleset:classic});
  canvas.scene = scene;
  token(addCar("Car"), 400, 900, 0);
  await command("start");
  const stale = readEncounter(), changed = readEncounter();
  changed.rules.ruleset = deluxe;
  await saveEncounter(changed);
  stale.movementStarted = true;
  await assert.rejects(saveEncounter(stale), /moved to another phase/);
  assert.equal(saved.rules.ruleset, deluxe);
  assert.equal(saved.movementStarted, false);
});

test("switching editions isolates stock listings, publication gates and built vehicle stats", async () => {
  resetGameplay({ruleset:classic});
  const get = game.settings.get;
  let compendium = false;
  game.settings.get = (scope, name) => name === publicationSettingKey("compendium-2e-1990") ? compendium : get(scope, name);
  for (const ruleset of [classic, deluxe, classic]) {
    await applyWorldRuleset(ruleset, {encounter:() => saved});
    const allowed = worldPublications();
    assert.deepEqual([...allowed], [ruleset]);
    assert.equal(worldAllowedFamilies().has("helicopter"), ruleset === deluxe);
    assert.equal(worldAllowedFamilies().has("boat"), false);
    const choices = stockDesignChoices({ruleset, allowed});
    const speed = ruleset === deluxe ? 100 : 115;
    assert.ok(choices.find(entry => entry.value === "tarmacPacer").label.includes(speed + " mph"));
    assert.equal(choices.some(entry => entry.value === "depotShuttle"), ruleset === deluxe);
    const car = addCar("Stock " + game.actors.length);
    await assert.rejects(command("stockDesign", car, {design:"meridianFormula"}), /Compendium/);
    await command("stockDesign", car, {design:"tarmacPacer"});
    await command("build", car);
    assert.equal(car.system.topSpeed, speed);
    compendium = true;
    assert.equal(worldAllowedFamilies().has("boat"), true);
    assert.equal(allowed.has("compendium-2e-1990"), false);
    compendium = false;
  }
});
