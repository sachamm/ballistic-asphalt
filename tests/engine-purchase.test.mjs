// SPDX-License-Identifier: GPL-3.0-only
// Buying and replacing combustion engines, fuel tanks and beam batteries through the paid services (issue #28;
// Compendium 1990 pp. 52-53 and 83; retrofit charge and jobs as for any part, Classic pp. 41 and 52).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {gasEngineOf,tankState} from "../module/rules/gasoline.mjs";
import {partPurchaseQuote,purchasedPlantPart,installedPlantCharge,originalEnginePlan} from "../module/rules/purchases.mjs";
import {plantPurchaseRequest,enginePartRequest,engineModList} from "../module/services/purchases.mjs";
import {usesGmQuery} from "../module/services/gameplay.mjs";
import {inventorySaleQuote,saleVehicle} from "../module/rules/inventory-sale.mjs";
beforeEach(resetGameplay);

const allow=on=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?on:get(scope,key);};
// A built car with a 200 cubic inch engine (tuned exhaust), a 15-gallon light tank and a Mechanic +3. The fixture's
// two dice always roll 6: with garage tools that passes Hard (8 against 7) and with basic tools it fails Hard.
async function gasCar({funds=20000}={}) {
  const p=driver("Mechanic"),a=vehicle("Gas car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.initialized=false;a.system.design.plant="gas200";a.system.design.engineMods=["headers"];
  for(const item of [...a.items])a.items.splice(a.items.indexOf(item),1);
  allow(true);
  await command("fuelTank",a,{tank:"light",gallons:15});await command("build",a);
  a.system.service={funds,minutes:0,log:[],salvaged:[],replacements:[]};
  const garage={person:p.id,tools:"garage"};
  return {p,a,garage,basic:{person:p.id,tools:"basic"},left:()=>fundsBalance(a.system.service),
    engineOut:async()=>command("service",a,{operation:"salvage",target:gasEngineOf(a.items.contents).id,...garage})};
}
const stocked=(a,kind)=>(a.system.service.salvaged??[]).filter(entry=>entry.system.kind===kind);

test("an engine part is priced from its engine and modifications",()=>{
  const design={body:"midsize",plant:"gas200",engineMods:["headers"]};
  const part=purchasedPlantPart(design,"gas200",["headers"]);
  assert.deepEqual(part.system.gas,{engine:"gas200",mods:["headers"]});assert.equal(part.system.durability.max,12);assert.equal(part.name,"Engine (200 cu in)");
  // $5,500 and a fifth more for the tuned exhaust; the original design's engine pays no retrofit charge.
  const originalAccessories=originalEnginePlan({recorded:true,sidecarKeys:true,slots:[]},design,"gas200"),facts={design,installed:[],originalPlant:"gas200",originalAccessories};
  assert.deepEqual(originalAccessories.slots,[{key:JSON.stringify(["plant","gas200","headers"]),count:1}]);
  // A plan that already names a plant, an electric design, and a design whose engine is no longer the original are left alone.
  assert.equal(originalEnginePlan(originalAccessories,design,"gas200"),originalAccessories);
  assert.equal(originalEnginePlan({slots:[]},{plant:"car3"},"car3").slots.length,0);assert.equal(originalEnginePlan({slots:[]},design,"gas300").slots.length,0);
  const same=partPurchaseQuote(part,facts);
  assert.deepEqual({base:same.base,surcharge:same.surcharge,total:same.total,difficulty:same.installDifficulty},{base:6600,surcharge:0,total:6600,difficulty:"hard"});
  // Other modifications, or another engine, vary from the original design.
  assert.deepEqual((({base,surcharge})=>({base,surcharge}))(partPurchaseQuote(purchasedPlantPart(design,"gas200",[]),facts)),{base:5500,surcharge:550});
  assert.equal(partPurchaseQuote(purchasedPlantPart(design,"gas250",[]),facts).total,7150);
  // With no engine in the plan, none is taken for the original: the design's modifications are not trusted.
  assert.equal(partPurchaseQuote(part,{design,installed:[],originalPlant:"gas200"}).surcharge,660);
  // A combustion engine holds no charge of its own.
  assert.equal(installedPlantCharge(part,100),null);
  assert.throws(()=>purchasedPlantPart(design,"gas100",["supercharger"]),/at least 150 cubic inches/);
  assert.deepEqual(engineModList("headers, turbo"),["headers","turbo"]);assert.deepEqual(engineModList(undefined,["headers"]),["headers"]);assert.deepEqual(engineModList([]),[]);
  assert.throws(()=>engineModList("rocket"),/engine modification/);
});

test("a like-for-like engine replacement keeps the modifications and leaves the beam battery's charge alone",async()=>{
  const f=await gasCar();
  await command("purchaseEnginePart",f.a,{part:"beamBattery",...f.garage});
  f.a.system.power.value=30;
  await f.engineOut();assert.equal(gasEngineOf(f.a.items.contents),null);
  assert.equal(usesGmQuery("purchasePlant"),true);
  const before=f.left(),report=await command("purchasePlant",f.a,f.garage);
  assert.match(report,/Purchased Engine \(200 cu in\): \$6600, including \$0 retrofit surcharge\./);assert.doesNotMatch(report,/fully charged/);
  assert.equal(before-f.left(),6600);
  const engine=gasEngineOf(f.a.items.contents);
  assert.deepEqual(engine.system.gas,{engine:"gas200",mods:["headers"]});assert.deepEqual(engine.system.durability,{value:12,max:12});assert.equal(engine.system.plant,undefined);
  assert.deepEqual(f.a.system.design.engineMods,["headers"]);assert.equal(f.a.system.design.plant,"gas200");
  assert.deepEqual({value:f.a.system.power.value,max:f.a.system.power.max},{value:30,max:100});
  assert.match(await command("build",f.a),/Recalculated/);
});

test("another engine with other modifications changes the design and the performance",async()=>{
  const f=await gasCar();await f.engineOut();
  const slow=f.a.system.topSpeed,report=await command("purchasePlant",f.a,{...f.garage,plant:"gas300",mods:["turbo","blueprinting"]});
  // $7,800, half as much again for the hand-balanced build, $1,000 and $1 a factor for the 1,000 added by the turbocharger; a tenth as the retrofit charge.
  assert.match(report,/Purchased Engine \(300 cu in\): \$15070, including \$1370 retrofit surcharge\./);
  const engine=gasEngineOf(f.a.items.contents);
  assert.deepEqual(engine.system.gas,{engine:"gas300",mods:["turbo","blueprinting"]});
  assert.equal(f.a.system.design.plant,"gas300");assert.equal(f.a.system.installedPlant,"gas300");assert.equal(f.a.system.originalPlant,"gas200");
  assert.deepEqual([...f.a.system.design.engineMods].sort(),["blueprinting","turbo"]);
  assert.ok(f.a.system.topSpeed>slow);
  assert.match(await command("build",f.a),/Recalculated/);
  // The first engine stays the original one: buying it back pays no retrofit charge, and the new one still does.
  await f.engineOut();
  assert.equal(plantPurchaseRequest(f.a,{plant:"gas200",mods:["headers"]}).quote.surcharge,0);
  assert.equal(plantPurchaseRequest(f.a,{plant:"gas300",mods:["turbo","blueprinting"]}).quote.surcharge,1370);
});

test("the same size with other modifications never becomes the original engine",async()=>{
  const f=await gasCar();await f.engineOut();
  assert.match(await command("purchasePlant",f.a,{...f.garage,mods:["blueprinting"]}),/Purchased Engine \(200 cu in\): \$9075, including \$825 retrofit surcharge\./);
  assert.deepEqual(f.a.system.design.engineMods,["blueprinting"]);
  await f.engineOut();
  assert.equal(plantPurchaseRequest(f.a,{mods:["blueprinting"]}).quote.surcharge,825);
  assert.equal(plantPurchaseRequest(f.a,{mods:["headers"]}).quote.surcharge,0);
});

test("an engine moved in from another vehicle before any purchase does not become the original",async()=>{
  for(const [engine,mods,installed,back] of [["gas200",["blueprinting"],825,0],["gas300",[],780,0]]) {
    resetGameplay();
    const f=await gasCar();await f.engineOut();
    // Another vehicle's taken-out engine, arriving as unpaid stock with its own modifications.
    const other=purchasedPlantPart(f.a.system.design,engine,mods);delete other.arrivesCharged;delete other.system.plant;
    f.a.system.service.salvaged.push({...other,inventoryId:"moved-engine"});
    assert.match(await command("service",f.a,{operation:"installPart",target:"stock:moved-engine",...f.garage}),/succeeded/);
    assert.deepEqual(f.a.system.design.engineMods,mods);assert.equal(f.a.system.design.plant,engine);assert.equal(f.a.system.originalPlant,"gas200");
    assert.ok(f.a.system.originalAccessories.slots.some(slot=>slot.key===JSON.stringify(["plant","gas200","headers"])),"the original engine is recorded with the installation");
    await f.engineOut();
    assert.equal(plantPurchaseRequest(f.a,{plant:engine,mods}).quote.surcharge,installed);
    assert.equal(plantPurchaseRequest(f.a,{plant:"gas200",mods:["headers"]}).quote.surcharge,back);
  }
});

test("an engine too heavy for the vehicle is refused before any money moves",async()=>{
  const f=await gasCar();await f.engineOut();const before=f.left();
  await assert.rejects(command("purchasePlant",f.a,{...f.garage,plant:"gas700",mods:["supercharger"]}),/space|load|weight|power/i);
  assert.equal(f.left(),before);assert.equal(stocked(f.a,"plant").filter(entry=>entry.arrivesCharged===true).length,0);
});

test("a smaller engine without the old one's modifications passes the design check",async()=>{
  const f=await gasCar();await f.engineOut();
  // The design still lists the tuned exhaust; the new engine is checked with its own modifications (none).
  assert.match(await command("purchasePlant",f.a,{...f.garage,plant:"gas150",mods:[]}),/Purchased Engine \(150 cu in\): \$4400, including \$400 retrofit surcharge\..*succeeded/);
  assert.deepEqual(f.a.system.design.engineMods,[]);
});

test("a failed installation leaves the paid engine in stock, and the taken-out engine can go back in",async()=>{
  const f=await gasCar();await f.engineOut();
  const report=await command("purchasePlant",f.a,f.basic);
  assert.match(report,/installPart failed/);assert.equal(gasEngineOf(f.a.items.contents),null);
  await assert.rejects(command("purchasePlant",f.a,f.garage),/already waiting in the parts inventory/);
  const old=stocked(f.a,"plant").find(entry=>entry.arrivesCharged!==true);
  assert.match(await command("service",f.a,{operation:"installPart",target:`stock:${old.inventoryId}`,...f.garage}),/succeeded/);
  assert.deepEqual(gasEngineOf(f.a.items.contents).system.gas.mods,["headers"]);assert.deepEqual(f.a.system.design.engineMods,["headers"]);
});

test("a taken-out engine sells by its own price",async()=>{
  const f=await gasCar();await f.engineOut();
  const [old]=stocked(f.a,"plant");
  // Undamaged, so half its price (Classic p. 52).
  assert.deepEqual((({listPrice,price})=>({listPrice,price}))(inventorySaleQuote(old,saleVehicle(f.a))),{listPrice:6600,price:3300});
});

test("a fuel tank is bought empty and a beam battery charged",async()=>{
  const f=await gasCar();
  assert.equal(usesGmQuery("purchaseEnginePart"),true);
  // A 10-gallon armored tank is $250, and a tenth more because the design had no such tank.
  let before=f.left(),report=await command("purchaseEnginePart",f.a,{part:"fuelTank",tank:"armored",gallons:10,...f.garage});
  assert.match(report,/Purchased Armored fuel tank, 10 gal: \$275, including \$25 retrofit surcharge\./);assert.match(report,/succeeded/);assert.equal(before-f.left(),275);
  const tank=f.a.items.contents.at(-1);
  assert.deepEqual(tankState(tank),{type:"armored",gallons:10,dp:8,breached:false,fuel:0});
  assert.match(await command("service",f.a,{operation:"refuel"}),/bought 10 gallons of fuel for \$400; 25 of 25 gallons aboard/);
  before=f.left();report=await command("purchaseEnginePart",f.a,{part:"beamBattery",...f.garage});
  assert.match(report,/Purchased Laser battery: \$550, including \$50 retrofit surcharge\./);assert.equal(before-f.left(),550);
  assert.deepEqual({value:f.a.system.power.value,max:f.a.system.power.max},{value:100,max:100});
  assert.match(await command("build",f.a),/Recalculated/);assert.equal(f.a.system.power.max,100);
  // Taking the battery out takes its capacity with it; putting it back does not recharge it.
  const battery=f.a.items.find(item=>item.system.kind==="laserBattery");
  await command("service",f.a,{operation:"salvage",target:battery.id,...f.garage});
  assert.deepEqual({value:f.a.system.power.value,max:f.a.system.power.max},{value:0,max:0});
  const [stored]=stocked(f.a,"laserBattery");
  await command("service",f.a,{operation:"installPart",target:`stock:${stored.inventoryId}`,...f.garage});
  assert.deepEqual({value:f.a.system.power.value,max:f.a.system.power.max},{value:0,max:100});
});

test("a tank that refills the original fitting pays no retrofit charge",async()=>{
  const f=await gasCar();
  await command("purchaseEnginePart",f.a,{part:"fuelTank",tank:"light",gallons:5,...f.garage});
  const original=f.a.items.find(item=>item.system.kind==="fuelTank"&&item.system.gas.gallons===15);
  await command("service",f.a,{operation:"salvage",target:original.id,...f.garage});
  assert.equal(enginePartRequest(f.a,{part:"fuelTank",tank:"light",gallons:15}).quote.surcharge,0);
  assert.equal(enginePartRequest(f.a,{part:"fuelTank",tank:"light",gallons:16}).quote.surcharge,3.2);
});

test("refused: what the paid services will not sell",async()=>{
  const f=await gasCar();
  await assert.rejects(command("purchasePlant",f.a,f.garage),/Salvage the installed power unit before buying/);
  await assert.rejects(command("purchaseEnginePart",f.a,{part:"fuelTank",tank:"vast",gallons:10,...f.garage}),/fuel tank/);
  await assert.rejects(command("purchaseEnginePart",f.a,{part:"fuelTank",tank:"light",gallons:2.5,...f.garage}),/Tank capacity/);
  await assert.rejects(command("purchaseEnginePart",f.a,{part:"wings",...f.garage}),/engine part/);
  // A tank too large for the body is refused before any money moves.
  const before=f.left();
  await assert.rejects(command("purchaseEnginePart",f.a,{part:"fuelTank",tank:"light",gallons:400,...f.garage}),/space|Space|load|weight/i);assert.equal(f.left(),before);
  // With the publication hidden nothing new is sold, though the car still works.
  allow(false);
  await assert.rejects(command("purchaseEnginePart",f.a,{part:"beamBattery",...f.garage}),/publication|allow/i);
  await f.engineOut();await assert.rejects(command("purchasePlant",f.a,f.garage),/publication|allow/i);
  allow(true);
  await assert.rejects(command("purchasePlant",f.a,{...f.garage,plant:"gas100",mods:["supercharger"]}),/at least 150 cubic inches/);
  // An electric unit may still replace the engine.
  assert.equal(plantPurchaseRequest(f.a,{plant:"car3"}).part.system.plant,"car3");
});

test("an electric vehicle is changed to a combustion engine by fitting its tank, then the engine",async()=>{
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);await command("build",a);allow(true);
  a.system.service={funds:20000,minutes:0,log:[],salvaged:[],replacements:[]};
  const garage={person:p.id,tools:"garage"};
  // A beam battery and a boost bottle work only beside an engine.
  for(const part of ["beamBattery","boostBottle"])await assert.rejects(command("purchaseEnginePart",a,{part,...garage}),/only to a combustion-engined vehicle/);
  await command("service",a,{operation:"salvage",target:a.items.find(item=>item.system.kind==="plant").id,...garage});
  // No engine before its tank, and no money moves.
  await assert.rejects(command("purchasePlant",a,{...garage,plant:"gas200"}),/Fit a fuel tank first/);
  assert.equal(fundsBalance(a.system.service),20000);
  // The tank: $30 and a tenth more, as a part the original design did not have.
  assert.match(await command("purchaseEnginePart",a,{part:"fuelTank",tank:"light",gallons:15,...garage}),/\$33, including \$3 retrofit surcharge/);
  assert.equal(a.system.design.plant,"car3");
  // The engine: $5,500 and a tenth more. The design now names it.
  assert.match(await command("purchasePlant",a,{...garage,plant:"gas200"}),/\$6050, including \$550 retrofit surcharge/);
  assert.equal(a.system.design.plant,"gas200");assert.equal(gasEngineOf(a.items.contents).system.gas.engine,"gas200");
  assert.equal(fundsBalance(a.system.service),20000-33-6050);
  // It runs once fuel is aboard, and no longer holds an electric plant's power units.
  assert.match(await command("service",a,{operation:"refuel",gallons:10,...garage}),/10 of 15 gallons aboard/);
  assert.equal(a.system.power.max,0);assert.equal(a.system.power.value,0);
  // The tank may also go in while the electric plant is still fitted.
  const c=vehicle("Third car",p);game.actors.push(c);await command("build",c);
  c.system.service={funds:20000,minutes:0,log:[],salvaged:[],replacements:[]};
  await command("purchaseEnginePart",c,{part:"fuelTank",tank:"light",gallons:15,...garage});
  await command("service",c,{operation:"salvage",target:c.items.find(item=>item.system.kind==="plant").id,...garage});
  await command("purchasePlant",c,{...garage,plant:"gas200"});
  assert.equal(c.system.design.plant,"gas200");assert.equal(c.system.power.max,0);
  // A tank packed as cargo does not count as fitted.
  const b=vehicle("Other car",p);game.actors.push(b);await command("build",b);
  b.system.service={funds:20000,minutes:0,log:[],salvaged:[],replacements:[]};
  await command("service",b,{operation:"salvage",target:b.items.find(item=>item.system.kind==="plant").id,...garage});
  await b.createEmbeddedDocuments("Item",[{name:"Packed tank",type:"component",system:{kind:"fuelTank",location:"cargo",gas:{tank:"light",gallons:5,fuel:0},weight:0,cost:0,spaces:0,quantity:1,durability:{value:2,max:2}}}]);
  await assert.rejects(command("purchasePlant",b,{...garage,plant:"gas200"}),/Fit a fuel tank first/);
});
