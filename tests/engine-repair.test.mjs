// SPDX-License-Identifier: GPL-3.0-only
// Repairing a combustion engine's faults and tanks, and its monthly upkeep (issue #28; Compendium 1990 p. 53,
// Dueltrack 1986 p. 9).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {gasEngineOf,engineFaults,tankState} from "../module/rules/gasoline.mjs";
import {ENGINE_FAULT_NAMES,faultRepair,faultRepairCost,tankRepairCost,engineUpkeep,engineCareView} from "../module/rules/engine-repair.mjs";
import {serviceDifficulty} from "../module/rules/maintenance.mjs";
import {serviceBlocker} from "../module/rules/service-readiness.mjs";
beforeEach(resetGameplay);

const allow=(...ids)=>{const get=game.settings.get;game.settings.get=(scope,key)=>key.startsWith("publication-")?ids.includes(key.slice(12)):get(scope,key);};
const COMPENDIUM="compendium-2e-1990",DUELTRACK="dueltrack-1986";

test("each fault's repair is the table's, and Dueltrack fills the two the Compendium leaves out",()=>{
  assert.deepEqual(faultRepair("wearHour"),{difficulty:"easy",garage:false,share:0,shareDie:0});
  for(const key of ["wearTenMinutes","wearTwoMinutes","wearHalfMinute"])assert.equal(faultRepair(key).difficulty,"medium");
  assert.deepEqual(faultRepair("transmission"),{difficulty:"hard",garage:true,share:0,shareDie:0});
  assert.deepEqual(faultRepair("oil"),{difficulty:"medium",garage:false,share:0.1,shareDie:0});
  assert.throws(()=>faultRepair("breakdown"),/must be replaced/);
  for(const key of ["cooling","fuel"])assert.throws(()=>faultRepair(key),/Dueltrack \(1986\) does/);
  assert.deepEqual(faultRepair("cooling",{dueltrack:true}),{difficulty:"easy",garage:false,share:0.1,shareDie:0});
  assert.deepEqual(faultRepair("fuel",{dueltrack:true}),{difficulty:"medium",garage:false,share:0,shareDie:0.1});
  assert.throws(()=>faultRepair("smoke"),/engine fault/);
  // A $6,600 engine: an oil fault's parts are $660; a fuel fault's are one die x $660, at most $3,960.
  assert.deepEqual(faultRepairCost(faultRepair("oil"),6600),{cost:660,most:660});
  assert.deepEqual(faultRepairCost(faultRepair("fuel",{dueltrack:true}),6600),{cost:null,most:3960});
  assert.deepEqual(faultRepairCost(faultRepair("fuel",{dueltrack:true}),6600,2),{cost:1320,most:3960});
  assert.deepEqual(faultRepairCost(faultRepair("wearHour"),6600),{cost:0,most:0});
  assert.equal(tankRepairCost(250),25);
  assert.equal(engineUpkeep({}),100);assert.equal(engineUpkeep({racing:true,months:3}),1500);assert.throws(()=>engineUpkeep({months:0}));
  assert.deepEqual(Object.keys(ENGINE_FAULT_NAMES).length,9);
});

// A built car with a 200 cubic inch engine and tuned exhaust ($6,600), a 10-gallon armored tank ($250) and a
// Mechanic +3. The fixture's two dice roll 6 and one die rolls 3 unless scripted.
async function gasCar({funds=5000,publications=[COMPENDIUM,DUELTRACK]}={}) {
  const p=driver("Mechanic"),a=vehicle("Gas car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.initialized=false;a.system.design.plant="gas200";a.system.design.engineMods=["headers"];
  for(const item of [...a.items])a.items.splice(a.items.indexOf(item),1);
  allow(COMPENDIUM);
  await command("fuelTank",a,{tank:"armored",gallons:10});await command("build",a);
  allow(...publications);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  const engine=gasEngineOf(a.items.contents),tank=a.items.find(item=>item.system.kind==="fuelTank");
  const job=(operation,extra={},tools="garage")=>command("service",a,{operation,person:p.id,tools,...extra});
  return {p,a,engine,tank,left:()=>fundsBalance(a.system.service),job,fix:(fault,tools)=>job("repairFault",{target:engine.id,fault},tools)};
}
const dice=script=>{const BaseRoll=Roll,queues=Object.fromEntries(Object.entries(script).map(([formula,values])=>[formula,[...values]]));globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();const next=queues[this.formula]?.shift();if(next!==undefined){this.total=next;this.dice=[{results:[{result:next,active:true}]}];}return this;}};};

test("a wear fault is cleared by one successful roll and costs no parts",async()=>{
  const f=await gasCar();f.engine.system.gas.faults=[{key:"wearHour",ran:40},{key:"wearTwoMinutes",ran:3}];
  assert.match(await f.fix("wearHour","basic"),/Engine: minor engine damage: repair succeeded; 6 against 3; 30 minutes recorded\./);
  assert.deepEqual(engineFaults(f.engine),[{key:"wearTwoMinutes",ran:3}]);assert.equal(f.left(),5000);
  const entry=f.a.system.service.log.at(-1);assert.deepEqual({operation:entry.operation,fault:entry.fault,cost:entry.cost,success:entry.success},{operation:"repairFault",fault:"wearHour",cost:0,success:true});
  await assert.rejects(f.fix("wearHour"),/has no minor engine damage to repair/);
});

test("a failed roll costs time and nothing else",async()=>{
  const f=await gasCar();f.engine.system.gas.faults=[{key:"oil",ran:2,slick:false}];dice({"2d6":[2]});
  assert.match(await f.fix("oil","basic"),/oil system fault: repair failed; 2 against 5; 30 minutes recorded\./);
  assert.equal(engineFaults(f.engine).length,1);assert.equal(f.left(),5000);assert.equal(f.a.system.service.minutes,30);
});

test("an oil fault caught in time costs a tenth of the engine's price",async()=>{
  const f=await gasCar();f.engine.system.gas.faults=[{key:"oil",ran:2,slick:false}];
  assert.match(await f.fix("oil"),/repair succeeded.*\$660 paid/);assert.equal(f.left(),4340);assert.deepEqual(engineFaults(f.engine),[]);
  const poor=await gasCar({funds:659});poor.engine.system.gas.faults=[{key:"oil",ran:2,slick:false}];
  await assert.rejects(poor.fix("oil"),/may cost up to \$660/);assert.equal(engineFaults(poor.engine).length,1);
});

test("a transmission fault is garage work, and its repair gives the speed back",async()=>{
  const f=await gasCar(),full={acceleration:f.a.system.acceleration,topSpeed:f.a.system.topSpeed};
  f.engine.system.gas.faults=[{key:"transmission",turns:2}];await command("build",f.a);
  assert.deepEqual({acceleration:f.a.system.acceleration,topSpeed:f.a.system.topSpeed},{acceleration:Math.max(0,full.acceleration-10),topSpeed:full.topSpeed-20});
  await assert.rejects(f.fix("transmission","basic"),/only in a garage/);
  assert.match(await f.fix("transmission"),/transmission fault: repair succeeded; 8 against 7/);
  assert.deepEqual({acceleration:f.a.system.acceleration,topSpeed:f.a.system.topSpeed},full);
});

test("Dueltrack repairs the cooling and fuel faults; a repaired fuel fault lets the engine start",async()=>{
  const f=await gasCar();f.engine.system.gas.faults=[{key:"cooling",ran:4},{key:"fuel",ran:6,stopsAfter:6}];f.engine.system.gas.stalled=true;
  assert.match(await f.fix("cooling"),/cooling fault: repair succeeded.*\$660 paid/);
  // The fuel fault's price is one die x 10%: a 2 makes $1,320. The funds must first cover a 6.
  dice({"1d6":[2]});
  assert.match(await f.fix("fuel"),/fuel system fault: repair succeeded.*\$1320 paid/);
  assert.equal(f.engine.system.gas.stalled,false);assert.deepEqual(engineFaults(f.engine),[]);assert.equal(f.left(),5000-660-1320);
  assert.equal(f.a.system.service.log.at(-1).costDie,2);
  const poor=await gasCar({funds:3959});poor.engine.system.gas.faults=[{key:"fuel",ran:0,stopsAfter:6}];
  await assert.rejects(poor.fix("fuel"),/may cost up to \$3960/);
  // Without Dueltrack the Compendium has no repair for either.
  const plain=await gasCar({publications:[COMPENDIUM]});plain.engine.system.gas.faults=[{key:"cooling",ran:4}];
  await assert.rejects(plain.fix("cooling"),/Compendium gives no repair for cooling fault/);
});

test("refused: a breakdown, a ruined engine and a part that is not the engine",async()=>{
  const f=await gasCar();f.engine.system.gas.faults=[{key:"breakdown",last:null},{key:"wearHour",ran:0}];
  await assert.rejects(f.fix("breakdown"),/must be replaced/);
  await assert.rejects(f.job("repairFault",{target:f.tank.id,fault:"wearHour"}),/installed combustion engine/);
  await assert.rejects(f.fix("smoke"),/engine fault/);
  f.engine.system.gas.ruined=true;await assert.rejects(f.fix("wearHour"),/ruined or destroyed/);
  assert.equal(f.left(),5000);assert.equal(f.a.system.service.minutes,0);
});

test("a save that does not take reports nothing repaired",async()=>{
  const f=await gasCar();f.engine.system.gas.faults=[{key:"wearHour",ran:0}];const update=f.a.update.bind(f.a);
  f.a.update=async()=>null;await assert.rejects(f.fix("wearHour"),/could not be saved|not confirmed|refused/i);f.a.update=update;
  assert.equal(engineFaults(f.engine).length,1);
});

test("a fuel tank is repaired a point at a time for a tenth of its price, and is whole again at full DP",async()=>{
  const f=await gasCar();f.tank.system.durability.value=6;f.tank.system.gas.breached=true;
  assert.equal(serviceDifficulty({action:"repair",kind:"fuelTank",tankRepair:true}),"easy");
  assert.throws(()=>serviceDifficulty({action:"repair",kind:"fuelTank"}),/Dueltrack \(1986\) does/);
  assert.match(await f.job("repair",{target:f.tank.id}),/repair succeeded.*\$25 paid/);
  assert.deepEqual((({dp,breached})=>({dp,breached}))(tankState(f.tank)),{dp:7,breached:true});
  await f.job("repair",{target:f.tank.id});
  assert.deepEqual((({dp,breached})=>({dp,breached}))(tankState(f.tank)),{dp:8,breached:false});assert.equal(f.left(),4950);
  await assert.rejects(f.job("repair",{target:f.tank.id}),/undamaged/);
  // A destroyed tank is replaced, not repaired; and without Dueltrack no tank is repaired.
  f.tank.system.durability.value=0;await assert.rejects(f.job("repair",{target:f.tank.id}),/replacement or jury-rigging/);
  const plain=await gasCar({publications:[COMPENDIUM]});plain.tank.system.durability.value=6;
  await assert.rejects(plain.job("repair",{target:plain.tank.id}),/Compendium gives no repair for a fuel tank/);
  // The sheet's explanation follows the same rule.
  const facts={vehicle:plain.a,user:game.user,active:false,operation:"repair",target:plain.tank.id,tools:"garage",items:plain.a.items.contents,system:plain.a.system,mechanic:plain.p};
  assert.match(serviceBlocker(facts).reason,/Compendium gives no repair for a fuel tank/);
  assert.equal(serviceBlocker({...facts,publications:new Set([DUELTRACK])}),null);
});

test("an engine's own damage is still repaired as a power unit's",async()=>{
  const f=await gasCar();f.engine.system.durability.value=11;
  assert.match(await f.job("repair",{target:f.engine.id}),/repair succeeded; 8 against 7/);assert.equal(f.engine.system.durability.value,12);
});

test("engine upkeep is $100 a month, $500 for a racing vehicle, where Dueltrack is allowed",async()=>{
  const f=await gasCar();
  assert.match(await command("service",f.a,{operation:"upkeep",months:2}),/paid \$200 for engine upkeep, 2 months \(duelling vehicle, \$100 a month\)/);
  assert.equal(f.left(),4800);assert.equal(f.a.system.service.minutes,0);
  f.a.system.design.body="sprint";
  assert.match(await command("service",f.a,{operation:"upkeep"}),/paid \$500 for engine upkeep, 1 month \(racing vehicle/);
  await assert.rejects(command("service",f.a,{operation:"upkeep",months:0.5}),/Months/);
  const poor=await gasCar({funds:99});await assert.rejects(command("service",poor.a,{operation:"upkeep"}),/requires \$100/);
  const plain=await gasCar({publications:[COMPENDIUM]});await assert.rejects(command("service",plain.a,{operation:"upkeep"}),/Dueltrack/);
  const p=driver("Driver"),e=vehicle("Car",p);game.actors.push(p,e);await command("build",e);
  await assert.rejects(command("service",e,{operation:"upkeep"}),/Only a combustion engine has monthly upkeep/);
});

test("the sheet lists an engine's faults with their repair and the upkeep",async()=>{
  const f=await gasCar();f.engine.system.gas.faults=[{key:"transmission",turns:1},{key:"fuel",ran:0,stopsAfter:5},{key:"breakdown",last:null}];
  const view=engineCareView(f.engine,{enginePrice:6600,dueltrack:true});
  assert.deepEqual(view.faults.map(fault=>fault.label),["Transmission fault (Hard job, garage only)","Fuel system fault (Medium job, up to $3960)","Breakdown (A breakdown cannot be repaired: the engine must be replaced.)"]);
  assert.equal(view.upkeep,100);assert.equal(engineCareView(f.engine,{enginePrice:6600}).upkeep,null);assert.equal(engineCareView(null),null);
  f.engine.system.gas.faults=[{key:"oil",ran:2,slick:false}];f.engine.system.gas.ruined=true;assert.match(engineCareView(f.engine,{enginePrice:6600}).faults[0].label,/ruined or destroyed: no repair/);f.engine.system.gas.ruined=false;
  f.engine.system.gas.faults=[{key:"oil"}];assert.match(engineCareView(f.engine,{enginePrice:6600}).error,/cannot be read/);
  const sheet=readFileSync("templates/record-sheet.hbs","utf8");
  for(const name of ["repairEngineFault","engineFaultEngine","payEngineUpkeep","upkeepMonths"])assert.ok(sheet.includes(name),name);
});
