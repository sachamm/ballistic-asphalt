// SPDX-License-Identifier: GPL-3.0-only
// Changing one modification of an installed combustion engine through the paid services (issue #28; Compendium
// 1990 pp. 52-53).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {gasEngineOf} from "../module/rules/gasoline.mjs";
import {engineModChange} from "../module/rules/engine-mod-change.mjs";
import {usesGmQuery} from "../module/services/gameplay.mjs";
beforeEach(resetGameplay);

const allow=on=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?on:get(scope,key);};
// A built car with a 200 cubic inch engine ($5,500) and a tuned exhaust, a 15-gallon tank and a Mechanic +3. The
// fixture's two dice always roll 6: with garage tools that passes a Hard job (8 against 7), with basic tools it fails.
async function gasCar({funds=20000,mods=["headers"]}={}) {
  const p=driver("Mechanic"),a=vehicle("Gas car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.initialized=false;a.system.design.plant="gas200";a.system.design.engineMods=[...mods];
  for(const item of [...a.items])a.items.splice(a.items.indexOf(item),1);
  allow(true);
  await command("fuelTank",a,{tank:"light",gallons:15});await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  return {p,a,garage:{person:p.id,tools:"garage"},basic:{person:p.id,tools:"basic"},left:()=>fundsBalance(a.system.service),mods:()=>[...gasEngineOf(a.items.contents).system.gas.mods]};
}

test("the plan prices one change against the engine and names its job",()=>{
  const plan=options=>engineModChange({engine:"gas200",mods:[],original:[],...options});
  // Half the engine's $5,500 again, and a tenth more because the engine was not built that way.
  assert.deepEqual((({mods,base,surcharge,total,difficulty})=>({mods,base,surcharge,total,difficulty}))(plan({mod:"blueprinting"})),{mods:["blueprinting"],base:2750,surcharge:275,total:3025,difficulty:"hard"});
  // A carburetor makes the engine cheaper: nothing is paid and nothing comes back. A Medium job.
  assert.deepEqual((({base,total,difficulty})=>({base,total,difficulty}))(plan({mod:"carburetor"})),{base:0,total:0,difficulty:"medium"});
  // From the single carburetor to the multi-barrel one: an Easy job, paying the tenth of the price between them.
  const swap=plan({mods:["carburetor"],mod:"multibarrel"});
  assert.equal(swap.replaced,"carburetor");assert.deepEqual(swap.mods,["multibarrel"]);assert.equal(swap.difficulty,"easy");assert.equal(swap.base,550);
  // The other way is a Medium job.
  assert.equal(plan({mods:["multibarrel"],mod:"carburetor"}).difficulty,"medium");
  // Taking the carburetor off restores the injection: the quarter saved is paid.
  assert.equal(plan({mods:["carburetor"],mod:"carburetor",fit:false}).base,1375);
  // Back to the engine as built: no retrofit charge.
  assert.equal(engineModChange({engine:"gas200",mods:[],mod:"headers",original:["headers"]}).surcharge,0);
  assert.equal(engineModChange({engine:"gas200",mods:[],mod:"headers",original:null}).surcharge,110);
  // Refusals.
  assert.throws(()=>plan({mods:["headers"],mod:"headers"}),/already fitted/);
  assert.throws(()=>plan({mod:"headers",fit:false}),/not fitted/);
  assert.throws(()=>plan({mods:["turbo"],mod:"variableTurbo"}),/one turbocharger system/);
  assert.throws(()=>engineModChange({engine:"gas100",mods:[],mod:"supercharger"}),/at least 150 cubic inches/);
  assert.throws(()=>engineModChange({engine:"car3",mods:[],mod:"headers"}),/Only a combustion engine/);
});

test("a modification is fitted in one paid job, and the design, the engine and the funds change together",async()=>{
  const f=await gasCar();
  assert.equal(usesGmQuery("changeEngineMod"),true);
  const before={top:f.a.system.topSpeed,left:f.left()};
  const report=await command("changeEngineMod",f.a,{mod:"blueprinting",...f.garage});
  assert.match(report,/fit hand-balanced build, for \$3025, including \$275 retrofit surcharge/);
  assert.deepEqual(f.mods(),["blueprinting","headers"]);assert.deepEqual([...f.a.system.design.engineMods],["blueprinting","headers"]);
  assert.equal(f.left(),before.left-3025);
  assert.ok(f.a.system.topSpeed>before.top);
  assert.equal(f.a.system.service.log.at(-1).operation,"changeEngineMod");
  // Taking it off again returns the engine to the one it was built as: nothing is paid back and nothing is charged.
  assert.match(await command("changeEngineMod",f.a,{mod:"blueprinting",fit:false,...f.garage}),/take off hand-balanced build, for \$0;/);
  assert.deepEqual(f.mods(),["headers"]);assert.equal(f.left(),before.left-3025);assert.equal(f.a.system.topSpeed,before.top);
  // Fitting it once more is now a return to a changed engine's list, still not the original: the surcharge applies.
  // Taking off the original exhaust and putting it back pays no surcharge the second time.
  await command("changeEngineMod",f.a,{mod:"headers",fit:false,...f.garage});
  assert.match(await command("changeEngineMod",f.a,{mod:"headers",...f.garage}),/for \$1100;/);
});

test("a failed job changes nothing and charges nothing; refusals move no money",async()=>{
  const f=await gasCar();
  const left=f.left();
  // Basic tools fail a Hard job on the fixture's dice.
  assert.match(await command("changeEngineMod",f.a,{mod:"blueprinting",...f.basic}),/failed.*Nothing was charged/);
  assert.deepEqual(f.mods(),["headers"]);assert.equal(f.left(),left);
  await assert.rejects(command("changeEngineMod",f.a,{mod:"headers",...f.garage}),/already fitted/);
  await assert.rejects(command("changeEngineMod",f.a,{mod:"wings",...f.garage}),/engine modification/);
  // A wrecked engine is repaired or replaced first.
  const engine=f.a.items.contents.find(item=>item.system.kind==="plant"),dp=engine.system.durability.value;
  engine.system.durability.value=0;
  await assert.rejects(command("changeEngineMod",f.a,{mod:"blueprinting",...f.garage}),/Repair or replace the engine/);
  engine.system.durability.value=dp;
  // Not enough money.
  f.a.system.service.funds=100;
  await assert.rejects(command("changeEngineMod",f.a,{mod:"blueprinting",...f.garage}),/costs \$3025/);
  f.a.system.service.funds=20000;
  // With the publication hidden nothing is changed.
  allow(false);
  await assert.rejects(command("changeEngineMod",f.a,{mod:"blueprinting",...f.garage}),/publication|allow/i);
  allow(true);
  assert.equal(f.left(),20000);
});

test("an electric vehicle has no engine to modify",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);await command("build",a);allow(true);
  a.system.service={funds:20000,minutes:0,log:[],salvaged:[],replacements:[]};
  await assert.rejects(command("changeEngineMod",a,{mod:"headers",person:p.id,tools:"garage"}),/installed combustion engine/);
});
