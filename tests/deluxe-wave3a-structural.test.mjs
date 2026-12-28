// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CLASSIC_RULESET as classic, DELUXE_RULESET as deluxe} from "../module/rules/ruleset.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {CRITICAL_HITS_SETTING} from "../module/rules/critical-hits.mjs";
import {command, driver, mergePath, RegionDocument, resetGameplay, scene, token} from "./support/gameplay-fixture.mjs";

for (const ruleset of [deluxe, classic]) {
  test(ruleset + " applies personal critical damage to the struck obstacle", async t => {
    resetGameplay({ruleset});
    canvas.scene = scene;
    // Make critical hits available even in Classic so the edition alone determines doubling.
    const get = game.settings.get;
    game.settings.get = (scope, key) =>
      key === CRITICAL_HITS_SETTING || key === publicationSettingKey(deluxe) || get(scope, key);
    const post = new RegionDocument();
    Object.assign(post, {documentName:"Region", name:"Post"});
    Object.assign(post.source, {
      name:post.name, shapes:[{type:"rectangle", x:300, y:800, width:250, height:200}],
      flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle", heightFeet:10, dp:8}}}
    });
    post.update = async patch => {
      for (const [path, value] of Object.entries(patch)) mergePath(post.source, path, value);
      return post;
    };
    scene.regions.push(post);
    const shooter = driver("Firer");
    shooter.system.pedestrian = {pace:"stationary"};
    game.actors.push(shooter);
    token(shooter, 400, 1200, 0);
    await command("setupPersonal", shooter, {preset:"antiVehicleRifle"});
    await command("setBuildingScenario", null, {enabled:true});
    await command("start");

    // Natural 12 to hit, then the fixture's ordinary 3 on the damage die.
    const BaseRoll = globalThis.Roll;
    t.after(() => { globalThis.Roll = BaseRoll; });
    globalThis.Roll = class extends BaseRoll {
      async evaluate() {
        await super.evaluate();
        if (this.formula === "2d6") {
          this.total = 12;
          for (const die of this.dice[0].results) die.result = 6;
        }
        return this;
      }
    };
    const report = await command("personalAttack", shooter, {
      itemId:shooter.items.at(-1).id, modifier:20, targetType:"ground",
      structure:"lamppost", groundX:4.25, groundY:9
    });
    assert.equal(post.source.flags["ballistic-asphalt"].terrain.dp, ruleset === deluxe ? 2 : 5, report);
    assert.equal(report.includes("critical hit, damage doubled"), ruleset === deluxe);
  });
}
