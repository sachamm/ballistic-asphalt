// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {CLASSIC_RULESET as classic,DELUXE_RULESET as original} from "../module/rules/ruleset.mjs";
import {registerGameplay,phaseKey} from "../module/services/gameplay.mjs";
import {command,driver,vehicle,token,gun,scene,resetGameplay,saved,setRuleset,hooks,phases} from "./support/gameplay-fixture.mjs";

async function start(ruleset,{automatic=false,deluxeFireTable=false}={}) {
  resetGameplay({ruleset,deluxeFireTable});
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);
  game.actors.push(pilot,car);
  token(car,400,900,0);
  canvas.scene=scene;
  if(automatic)(await gun(car)).system.automatic=true;
  await command("start");
  return car;
}

test("gameplay registers the Original default and rejects switches during play",async()=>{
  await start(original);
  const settings=new Map();
  game.settings.register=(_,key,config)=>settings.set(key,config);
  registerGameplay();
  assert.equal(settings.get("ruleset").default,original);
  assert.equal(settings.get("deluxeFireTable").default,false);
  assert.equal(hooks.preUpdateSetting({key:"ballistic-asphalt.ruleset",value:original},{value:classic}),false);
});

for(const [ruleset,count] of [[original,10],[classic,5]]) {
  test(ruleset+" keeps its frozen clock and settles a contested queue head once",async()=>{
    const car=await start(ruleset);
    assert.equal(saved.rules.ruleset,ruleset);
    setRuleset(ruleset===original?classic:original);
    await phases(count-1);
    assert.deepEqual([saved.turn,saved.phase],[1,count]);
    saved.pending.push({actorUuid:car.uuid,weapon:true,side:"front",amount:3,travelHeading:0});
    const [first,second]=await Promise.allSettled([command("next"),command("next")]);
    assert.equal(first.status,"fulfilled",first.reason?.stack);
    assert.match(second.reason.message,/phase/i);
    assert.equal(car.system.armor.front.value,17);
    assert.equal(saved.pending.length,0);
    assert.deepEqual([saved.turn,saved.phase],[2,1]);
  });

  test(ruleset+" checks speed before movement in phase two",async()=>{
    const car=await start(ruleset);
    await command("next");
    car.system.speed=10;
    const change=command("speed",car,{speed:5});
    if(ruleset===original)await assert.rejects(change,/Phase 1/);
    else await change;
    assert.equal(car.system.speed,ruleset===original?10:5);
  });

  test(ruleset+" applies its phase allowance and records only Original elections",async()=>{
    const car=await start(ruleset);
    car.system.speed=15;
    if(ruleset===original)await phases(3);
    const key=phaseKey(saved);
    await command("move",car,{kind:"straight",distance:0.5,halfMove:true});
    assert.equal(car.system.turnState.spent,0.5);
    if(ruleset===original) {
      assert.equal(car.system.turnState.halfMovePhase,key);
      assert.equal(car.system.turnState.phaseAllowance,0.5);
      await phases(3);
      await command("move",car,{kind:"straight",distance:1});
      assert.equal(car.system.turnState.spent,1);
    } else {
      assert.equal(car.system.turnState.halfMovePhase,undefined);
      await assert.rejects(command("next"),/movement/i);
    }
  });

  test(ruleset+" selects crash dice and enforces automatic fire restrictions",async t=>{
    const car=await start(ruleset,{automatic:true});
    const weapon=car.items.find(item=>item.type==="weapon");
    car.system.speed=80;
    car.system.handling=-6;
    const rolls=[],originalRoll=globalThis.Roll;
    t.after(()=>{globalThis.Roll=originalRoll;});
    globalThis.Roll=class extends Roll {
      async evaluate(){rolls.push(this.formula);return super.evaluate();}
    };
    await command("hazard",car,{difficulty:6});
    assert.ok(car.system.turnState.crash);
    assert.equal(rolls.includes("2d6"),ruleset===classic);
    assert.equal(car.system.turnState.blocksAutoFire===true,ruleset===original);
    car.system.speed=0;
    const ammo=weapon.system.ammunition.value;
    await phases(count);
    assert.equal(weapon.system.ammunition.value,ammo-(ruleset===classic?1:0));
  });
}

for(const [ruleset,deluxeFireTable] of [[original,false],[original,true],[classic,false]]) {
  test(ruleset+" chooses flat or cumulative ignition, table="+deluxeFireTable,async()=>{
    const car=await start(ruleset,{deluxeFireTable});
    await phases(ruleset===original?9:4);
    saved.pending.push({actorUuid:car.uuid,weapon:true,side:"front",amount:10,flamethrower:true,fireModifier:6,travelHeading:0});
    await command("next");
    // The fixture rolls 3 on each die. A ten-point hit needs 2 or less
    // on the flat check, while a cumulative modifier of six ignites.
    assert.equal(car.system.burning,ruleset===classic||deluxeFireTable);
  });
}

for(const ruleset of [classic,original]) {
  test(ruleset+" builds both default practice vehicles before activating the scene",async t=>{
    resetGameplay({ruleset});
    const cars=[],originalActor=globalThis.Actor;
    globalThis.Actor={...originalActor};
    t.after(()=>{globalThis.Actor=originalActor;});
    Actor.createDocuments=async specs=>specs.map(spec=>{
      const person=driver(spec.name);
      game.actors.push(person);
      return person;
    });
    Actor.create=async ({name,system})=>{
      const car=vehicle(name,game.actors.get(system.crew[0].actorId));
      Object.assign(car.system,system);
      car.getTokenDocument=async data=>({toObject:()=>({...data,fixtureActor:car})});
      game.actors.push(car);
      cars.push(car);
      return car;
    };
    const previous=globalThis.Scene;
    t.after(()=>{globalThis.Scene=previous;});
    globalThis.Scene={create:async()=>scene};
    scene.activate=async()=>{canvas.scene=scene;};
    await command("practice");
    assert.equal(canvas.scene,scene);
    assert.equal(scene.tokens.length,2);
    assert.equal(cars.length,2);
    assert.ok(cars.every(car=>car.system.initialized));
  });
}

test("Original severe braking goes directly to its crash table and keeps the maneuver available",async()=>{
  const car=await start(original);
  car.system.speed=40;
  await command("speed",car,{speed:5});
  assert.equal(car.system.turnState.crash.table,1);
  assert.equal(car.system.turnState.maneuvered,false);
});

test("Original checks the family before a first build writes vehicle data",async()=>{
  resetGameplay({ruleset:original});
  const pilot=driver("Pilot"),car=vehicle("Skimmer",pilot);
  car.system.design.body="hoverStandard";
  game.actors.push(pilot,car);
  await assert.rejects(command("build",car),/vehicle family/);
  assert.equal(car.items.length,0);
  assert.ok(!car.system.initialized);
});

test("Original counts napalm tire damage once toward this turn's flat ignition",async()=>{
  const car=await start(original);
  saved.pending.push(
    {actorUuid:car.uuid,weapon:true,side:"front",amount:19,flamethrower:true,fireModifier:4,travelHeading:0},
    {actorUuid:car.uuid,weapon:true,side:"front",tire:0,amount:6,napalm:true,fireModifier:4,burnDuration:3,travelHeading:0}
  );
  await command("next");
  const effects=car.system.turnState.fireEffects;
  assert.deepEqual(effects.map(effect=>effect.thermalDamage),[19,6]);
  assert.equal(effects[1].thermalTurn,1);
  await phases(9);
  // A die of three succeeds at 25 points and fails at 19.
  assert.equal(car.system.burning,true);
});
