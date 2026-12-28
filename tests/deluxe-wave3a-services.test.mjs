// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {readdir, readFile} from "node:fs/promises";
import {CLASSIC_RULESET as classic, DELUXE_RULESET as deluxe} from "../module/rules/ruleset.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {command, driver, phases, resetGameplay, saved, scene, setRuleset, token, vehicle} from "./support/gameplay-fixture.mjs";

for (const [ruleset, count] of [[deluxe, 10], [classic, 5]]) {
  test(ruleset + " times a crew operation across rollover using the encounter clock", async () => {
    resetGameplay({ruleset});
    const get = game.settings.get;
    game.settings.get = (scope, key) => key === publicationSettingKey("compendium-2e-1990") || get(scope, key);
    const pilot = driver("Pilot"), car = vehicle("Car", pilot);
    game.actors.push(pilot, car);
    canvas.scene = scene;
    token(car, 400, 900, 0);
    await command("preset", car, {preset:"convertibleTop"});
    const top = car.items.at(-1);
    await command("start");
    setRuleset(ruleset === classic ? deluxe : classic);
    await phases(count - 1);
    const move = down => command("moveConvertible", car, {person:pilot.id, down});
    await move(true);
    assert.equal(top.system.topMove.due, 2 * count - 1);
    await phases(count - 1);
    await assert.rejects(move(false), /still moving/);
    await command("next");
    assert.deepEqual([saved.turn, saved.phase], [2, count]);
    await move(false);
    assert.equal(top.system.topMove.due, 3 * count - 1);
  });
}

// Catch common accidental defaults even in service paths the gameplay scenarios do not enter.
// phaseStamp(state) itself is safe because it reads state.rules; a detached turn/phase pair is not.
test("service clock and flight calls avoid hard-coded editions and omitted ruleset arguments", async () => {
  const root = new URL("../module/services/", import.meta.url);
  const forbidden = [
    /\bphase\s*(?:[!=]==?|[<>]=?)\s*(?:5|10)\b/,
    /\bturn\s*-\s*1\s*\)\s*\*\s*(?:5|10)\b/,
    /\b(?:phasesPerTurn|missileSpeed)\s*\(\s*(?:worldRuleset\(\)|CLASSIC_RULESET|DELUXE_RULESET|undefined)?\s*\)/,
    /\b(?:scalePhases|nextPhase|missileSpent|wgmArmed)\s*\(\s*[^,()]+\)/,
    /\bmissileStep\s*\([^,()]+,[^,()]+(?:,[^,()]+)?\)/,
    /\bphaseStamp\s*\(\s*\{[^{}]*\bphase\b[^{}]*\}\s*\)/,
    /\bruleset\s*:\s*(?:["'](?:classic-2014|deluxe-1985)["']|CLASSIC_RULESET\b|DELUXE_RULESET\b)/
  ];
  const violations = [];
  for (const path of await readdir(root, {recursive:true})) {
    if (!path.endsWith(".mjs")) continue;
    const source = (await readFile(new URL(path, root), "utf8")).replace(/^\s*\/\/.*$/gm, "");
    for (const pattern of forbidden) {
      const match = pattern.exec(source);
      if (match) violations.push(path + ": " + match[0]);
    }
  }
  assert.deepEqual(violations, []);
});
