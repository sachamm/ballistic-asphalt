// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CLASSIC_RULESET as classic,DELUXE_RULESET as original} from "../module/rules/ruleset.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {scene,driver,vehicle,token,command,phases,resetGameplay,saved,setRuleset,roadDrawing} from "./support/gameplay-fixture.mjs";

for(const ruleset of [original,classic]) {
  for(const kind of ["radar","wire"])test(ruleset+" advances and resolves "+kind+" guidance under frozen rules",async()=>{
    resetGameplay({ruleset});
    const get=game.settings.get;
    game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")||get(scope,key);
    const pilot=driver("Pilot"),other=driver("Other"),car=vehicle("Launcher",pilot),target=vehicle("Target",other);
    game.actors.push(pilot,other,car,target);
    const source=token(car,400,2100,0),destination=token(target,400,500,0);
    canvas.scene=scene;
    await command("preset",car,{preset:kind+"Missile"});
    const weapon=car.items.at(-1);
    weapon.system.mount="front";
    await command("build",car);
    await command("build",target);
    await command("start");
    setRuleset(ruleset===classic?original:classic);
    const report=await command("attack",car,{person:pilot.id,itemId:weapon.id,tokenUuid:source.uuid,targetUuid:destination.uuid,side:"rear"});
    const distance=ruleset===classic?4:2;
    assert.match(String(report),new RegExp("flies "+distance+" inches"));
    const penalty=ruleset===original&&kind==="wire"?0:-2;
    assert.equal(saved.missiles[0].penalty,penalty);
    assert.equal(String(report).includes("-2 for a target this near"),penalty===-2);
    const start=saved.missiles[0].pose.y;
    await command("next");
    assert.equal(start-saved.missiles[0].pose.y,distance);
    const arrival=String(await phases(16/distance-1));
    assert.match(arrival,/reaches Target/);
    const mods=JSON.parse(arrival.match(/modifiers (\{[^}]*\})/)[1]);
    assert.equal(mods.closeRange,penalty);
    assert.equal(mods.range??0,0);
    assert.equal(saved.missiles.length,0);
  });

  test(ruleset+" expires a flare on its stored phase boundary",async()=>{
    resetGameplay({ruleset});
    const pilot=driver("Pilot"),car=vehicle("Car",pilot);
    game.actors.push(pilot,car);
    token(car,400,400,0);
    canvas.scene=scene;
    await command("start");
    const light=roadDrawing({flags:{"ballistic-asphalt":{flare:{x:4,y:4,radius:20,encounter:saved.id,expiresPhase:12}}}});
    await phases(11);
    assert.ok(scene.drawings.includes(light));
    await command("next");
    assert.ok(!scene.drawings.includes(light));
  });
}

test("Original refuses a moving wire launcher and a short flight never arms",async()=>{
  resetGameplay({ruleset:original});
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")||get(scope,key);
  const pilot=driver("Pilot"),other=driver("Other"),car=vehicle("Launcher",pilot),target=vehicle("Target",other);
  game.actors.push(pilot,other,car,target);
  const source=token(car,400,1000,0),destination=token(target,400,400,0);
  canvas.scene=scene;
  await command("preset",car,{preset:"wireMissile"});
  const weapon=car.items.at(-1);
  weapon.system.mount="front";
  await command("start");
  const fire=()=>command("attack",car,{person:pilot.id,itemId:weapon.id,tokenUuid:source.uuid,targetUuid:destination.uuid,side:"rear"});
  car.system.speed=10;
  await assert.rejects(fire(),/Stop before launching/);
  car.system.speed=0;
  await fire();
  assert.match(String(await phases(3)),/reaches its target before arming\./);
  assert.equal(saved.missiles.length,0);
  assert.equal(target.system.armor.rear.value,20);
});

test("Classic scheduled drops still fire when a climb consumes the phase allowance",async()=>{
  resetGameplay({ruleset:classic});
  const pilot=driver("Pilot"),car=vehicle("Dropper",pilot);
  game.actors.push(pilot,car);
  token(car,400,400,0);
  await command("preset",car,{preset:"oil"});
  const oil=car.items[0];
  oil.system.automatic=true;
  await command("start");
  car.system.speed=10;
  car.system.turnState.heli={climbTurn:saved.id+":1",climbDeductions:[1,0,0,0,0]};
  const ammo=oil.system.ammunition.value;
  await command("next");
  assert.equal(oil.system.ammunition.value,ammo-1);
});

for(const [ruleset,count] of [[original,10],[classic,5]]) {
  test(ruleset+" respects the full turn before burning oil repeats on an occupied field",async()=>{
    resetGameplay({ruleset});
    const pilot=driver("Pilot"),car=vehicle("Parked",pilot);
    game.actors.push(pilot,car);
    token(car,0,400,0);
    canvas.scene=scene;
    await command("start");
    const patch=roadDrawing({x:0,y:400,rotation:0,shape:{width:50,height:100},
      flags:{"ballistic-asphalt":{hazard:{kind:"burningOil",checked:[]}}}});
    const contact=()=>patch.getFlag("ballistic-asphalt","hazard").contacts.find(entry=>entry.uuid===car.uuid);
    await command("next");
    const first=contact().stamp;
    await phases(count-1);
    assert.equal(contact().stamp,first);
    await command("next");
    assert.equal(contact().stamp,first+count);
  });
}
