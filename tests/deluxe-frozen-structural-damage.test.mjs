// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CLASSIC_RULESET as classic,DELUXE_RULESET as deluxe} from "../module/rules/ruleset.mjs";
import {command,driver,mergePath,resetGameplay,saved,scene,setRuleset,token} from "./support/gameplay-fixture.mjs";

for(const [ruleset,world,remaining] of [[deluxe,classic,2],[classic,deluxe,5]]) {
  test(`${ruleset} encounter applies structural damage after the world switches to ${world}`,async()=>{
    resetGameplay({ruleset});
    canvas.scene=scene;
    const get=game.settings.get;
    game.settings.get=(scope,key)=>["publication-deluxe-1985","criticalHits"].includes(key)?true:get(scope,key);
    const [post]=await scene.createEmbeddedDocuments("Region",[{
      name:"Lamppost",shapes:[{type:"rectangle",x:300,y:800,width:250,height:200}],
      flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",heightFeet:10,dp:8}}}
    }]);
    post.update=async patch=>{
      for(const [path,value] of Object.entries(patch))mergePath(post.source,path,value);
      return post;
    };
    const shooter=driver("Firer");
    shooter.system.pedestrian={pace:"stationary"};
    game.actors.push(shooter);
    token(shooter,400,1200,0);
    await command("setupPersonal",shooter,{preset:"antiVehicleRifle"});
    await command("setBuildingScenario",null,{enabled:true});
    await command("start");
    assert.equal(saved.rules.ruleset,ruleset);
    setRuleset(world);

    // Force a natural 12 to hit and retain the fixture's damage roll of 3.
    globalThis.Roll=class extends Roll {
      async evaluate(){
        await super.evaluate();
        if(this.formula==="2d6"){
          this.total=12;
          for(const die of this.dice[0].results)die.result=6;
        }
        return this;
      }
    };
    const report=await command("personalAttack",shooter,{
      itemId:shooter.items.at(-1).id,modifier:20,targetType:"ground",structure:"lamppost",groundX:4.25,groundY:9
    });
    assert.equal(post.flags["ballistic-asphalt"].terrain.dp,remaining,report);
  });
}
