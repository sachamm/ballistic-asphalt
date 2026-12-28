// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CLASSIC_RULESET as classic, DELUXE_RULESET as deluxe} from "../module/rules/ruleset.mjs";
import {command, resetGameplay, saved} from "./support/gameplay-fixture.mjs";

for (const [world, stored, length] of [
  [deluxe, undefined, 10], [classic, undefined, 5], [undefined, undefined, 10],
  [classic, deluxe, 10], [deluxe, classic, 5], [classic, "", 5], [deluxe, null, 10]
]) {
  test(`gameplay rollover with world ${world} and saved edition ${JSON.stringify(stored)}`, async () => {
    resetGameplay({ruleset:world});
    if (stored === undefined && saved.rules) delete saved.rules.ruleset;
    else if (saved.rules) saved.rules.ruleset = stored;
    const original = structuredClone(saved.rules);
    Object.assign(saved, {active:true, id:"old", turn:2, phase:length - 1,
      collapseTraps:{due:2 * length, later:2 * length + 1}});
    await command("next");
    assert.deepEqual([saved.turn, saved.phase], [2, length]);
    assert.deepEqual(saved.collapseTraps, {due:2 * length, later:2 * length + 1});
    await command("next");
    assert.deepEqual([saved.turn, saved.phase], [3, 1]);
    assert.deepEqual(saved.collapseTraps, {later:2 * length + 1});
    assert.deepEqual(saved.rules, original);
  });
}

test("a missing profile uses the Classic world without creating metadata", async () => {
  resetGameplay({ruleset:classic});
  delete saved.rules;
  Object.assign(saved, {active:true, id:"old", turn:2, phase:5});
  saved.collapseTraps = {due:10, later:11};
  await command("next");
  assert.deepEqual([saved.turn, saved.phase], [3, 1]);
  assert.deepEqual(saved.collapseTraps, {later:11});
  assert.equal(Object.hasOwn(saved, "rules"), false);
});

test("legacy clock selection leaves malformed profiles for validation", async () => {
  resetGameplay({ruleset:deluxe});
  saved.active = true;
  delete saved.rules.ruleset;
  saved.rules.toJSON = "unsupported";
  await assert.rejects(command("next"), /Unknown rules metadata/);
  saved.rules = null;
  await assert.rejects(command("next"), /Invalid saved encounter profile/);
});

test("unknown editions stop gameplay before any save", async () => {
  for (const world of [classic, "unknown"]) {
    resetGameplay({ruleset:world});
    saved.active = true;
    if (world === classic) saved.rules.ruleset = "unknown";
    else delete saved.rules.ruleset;
    const before = structuredClone(saved);
    await assert.rejects(async () => command("next"), /Unknown ruleset/);
    assert.deepEqual(saved, before);
  }
});
