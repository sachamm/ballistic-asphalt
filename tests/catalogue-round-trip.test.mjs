// SPDX-License-Identifier: GPL-3.0-only
// Issue #38: every catalogue entry keeps its checked numbers through design, installation, crew assignment, a save
// and reopening, and campaign service; and an Item already on a vehicle keeps its own values when the catalogue
// changes. The numbers are tests/fixtures/catalogue-values.mjs, not the catalogue's own.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {INSTALLABLE_PRESETS} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {PUBLICATIONS,publicationSettingKey,withdrawalOf} from "../module/rules/publications.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {VEHICLE_ENTRIES,PERSONAL_ENTRIES} from "./fixtures/catalogue-values.mjs";
import {reopened} from "./support/data-model.mjs";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";

const rows=entries=>entries.flatMap(({publication,page,rows})=>Object.entries(rows).map(([key,values])=>({key,publication,page,values})));
const source=preset=>preset.flags["ballistic-asphalt"].source;

// A clean world with every publication allowed and every service roll a success.
function world() {
  resetGameplay();
  const settings=game.settings.get;
  game.settings.get=(scope,key)=>Object.keys(PUBLICATIONS).some(id=>key===publicationSettingKey(id))||settings(scope,key);
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=12;this.dice=[{results:[{result:6,active:true},{result:6,active:true}]}];return this;}};
}
beforeEach(world);

const CYCLE_ONLY=["jettisonJoining","cycleBlades","stealthCycle"];
// The rack needs a pickup. The convertible cannot use a van and needs a smaller plant to leave room for the gunner.
const PICKUP_HOST=["cargoRack","convertibleTop"];
// The tank gun needs an oversized vehicle, and these coats a body whose sides have a back half.
const ON_THE_BUS=["radarCoatLeftBack","radarCoatRightBack","radarCoatTopBack","radarCoatUnderbodyBack","turret4","popup4","universalTurret4","universalPopup4","gunnerTurret4","gunnerPopup4","deluxeTankGun"];
const DELUXE_UNIVERSAL_CUPOLAS=["universalGunnerTurret3","universalGunnerTurret4","universalGunnerPopup3","universalGunnerPopup4"];
const plain=points=>({value:points,max:points,metal:0,metalMax:0});
// The vehicle the entries go on: an extra-heavy six-wheeled van with 5 points of plastic armor a side, or a heavy
// cycle with a heavy sidecar for what only a cycle carries. A heavy-duty transmission refuses the largest plant,
// and two of the largest are too heavy for the chassis.
function host(key) {
  const pilot=driver("Pilot"),gunner=driver("Gunner"),cycle=CYCLE_ONLY.includes(key),car=vehicle("Host",pilot);
  pilot.system.mechanic=3;game.actors.push(pilot,gunner,car);
  car.system.design=cycle
    ?{body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle4",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"light",sidecarArmorType:"plastic"}
    :{body:PICKUP_HOST.includes(key)?"pickup":"van",chassis:"extraHeavy",suspension:"heavy",plant:["heavyTransmission","convertibleTop","secondPlantCar6","cargoPlantCar6"].includes(key)?"car5":"car6",tire:"resistant",armorType:"plastic",wheels:6,budget:0};
  // A cycle plant is the second one of a trike.
  if(key.startsWith("secondPlantCycle"))Object.assign(car.system.design,{body:"trikeXL",plant:"cycle3",wheels:3,tire:"standard"});
  const boat=["torpedoDecoy","bilgePump","depthFinder","lifeRaft","oars","seaAnchor","sonar","miniTorpedo","standardTorpedo","heavyTorpedo","underwaterLaser"].includes(key);
  if(boat)Object.assign(car.system.design,{body:key==="oars"?"dinghy":"speedboat",plant:key==="oars"?"boatSmall":"boatMedium",wheels:0,propellers:1});
  if(["bomb","deluxeBomb","clusterBomb","bombRack","bombBay","skidStretcher","winch","vehicularParachute"].includes(key))
    Object.assign(car.system.design,{body:"heliStandard",plant:"heliStandard",wheels:0});
  for(const face of Object.keys(car.system.armor))car.system.armor[face]=plain(cycle&&!["front","rear"].includes(face)?0:key==="ringMount"&&face==="top"?0:5);
  if(boat)car.system.armor.top=plain(0);
  if(key==="sponson4"||key.startsWith("tankGun")||ON_THE_BUS.includes(key)) {
    Object.assign(car.system.design,{body:"bus40",chassis:"standard",plant:"truckRegular",wheels:10,tire:"standard"});
    for(const face of ["leftBack","rightBack","topBack","underbodyBack"])car.system.armor[face]=plain(5);
  }
  car.system.service={fundsBase:100000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
  return {pilot,gunner,car,cycle};
}
// Entries priced or weighed from the vehicle: [cost, weight] on that van. Its body costs $1,000 and its chassis as
// much again; armor is $30 and 14 lb a point; it has six wheels.
const ON_THE_VAN={
  ramplate:[225,35],            // Half as much again as 5 points of front armor in price, half their weight (Classic p. 57)
  decoyRamplate:[150,70],bumperSpikesFront:[150,70],bumperSpikesRear:[150,70], // five points
  bodyBlades:[90,42],           // three points
  // A radar coat is ten points in price and one in weight (Compendium 1990 p. 87).
  ...Object.fromEntries(["Front","Rear","Left","Right","Top","Underbody"].map(side=>["radarCoat"+side,[300,14]])),
  ...Object.fromEntries(["LeftBack","RightBack","TopBack","UnderbodyBack"].map(side=>["radarCoat"+side,[400,18]])),
  rollCage:[900,420],           // $150 and 5 points of weight for each of six sides
  spoiler:[750,140],airdam:[750,140], // 25 points in price, 10 in weight
  wheelguard:[50,20],           // 5 points at $10 and 4 lb
  decoyWheelguard:[2,1],
  heavyShocks:[2400,30],        // $400 and 5 lb a tire
  heavyBrakes:[600,0],overdrive:[600,0], // $100 a wheel
  heavyTransmission:[2000,300], // body and chassis price
  tireChains:[150,30],          // $25 and 5 lb a tire
  lightTireChains:[120,0]       // $20 a tire
};
// A launcher is sold empty: its grenades are chosen and paid for one by one.
// A power plant in the cargo area takes none of the body's own spaces.
const loaded=(key,[cost,weight,spaces,,,,shots=0,shotCost=0,shotWeight=0])=>key.startsWith("cargoPlant")?[cost,weight,0]
  :ON_THE_VAN[key]?[...ON_THE_VAN[key],spaces]
  :key==="grenadeLauncher"||key==="autoGrenadeLauncher"?[cost,weight,spaces]:[cost+shots*shotCost,weight+shots*shotWeight,spaces];
const totals=car=>{const stats=designFor(car);return {cost:stats.cost,weight:stats.weight,usedSpaces:stats.usedSpaces,errors:stats.errors};};
// Construction rounds price and weight to whole numbers, but not spaces.
const near=(actual,expected,label)=>actual.forEach((value,i)=>assert.ok(Math.abs(value-expected[i])<=(i<2?0.5:0)+1e-9,`${label}: ${actual} is not ${expected}`));

async function install(car,key) {
  // A withdrawn entry cannot be bought; a copy saved before it was withdrawn must still keep its numbers.
  if(withdrawalOf(INSTALLABLE_PRESETS[key]))await car.createEmbeddedDocuments("Item",[structuredClone(INSTALLABLE_PRESETS[key])]);
  else await command("preset",car,{preset:key});
  const item=car.items.at(-1);
  if(key==="wheelguard")await command("configureWheelguard",car,{itemId:item.id,corner:"front-left",plastic:5,metal:0});
  if(key==="decoyWheelguard")await command("configureWheelguard",car,{itemId:item.id,corner:"front-left",plastic:1,metal:0});
  return item;
}
// Stores the vehicle and everything on it and opens it again, through the real data models.
async function reopen(car) {
  car.system=await reopened("vehicle",car.system);
  for(const item of car.items)item.system=await reopened(item.type,item.system);
}
const serve=(car,pilot,operation,target)=>command("service",car,{operation,target,person:pilot.id,tools:"garage",tire:0});
// The parts with more than one damage point that no repair chart row covers.
const NO_REPAIR=["bodyFreezer","bilgePump","lifeRaft","sonar","skidStretcher","vehicularParachute","amphibiousConversion","radioBomb","rammingBomb","crewSeal","portableShopCase","armoredSearchlight","soundSystem","towBar","cargoRack","armoredCooler","armoredSmallCooler","smallSafe","largeSafe","ammoBox","deluxeStealth","deluxeRocketPlatform"];
// A field the catalogue leaves out is saved as nothing: zero, or an empty magazine.
const numbers=system=>({cost:system.cost??0,weight:system.weight??0,spaces:system.spaces??0,durability:{...system.durability},toHit:system.toHit??0,damage:system.damage??"",ammunition:{...system.ammunition??{value:0,max:0}},ammoCost:system.ammoCost??0,ammoWeight:system.ammoWeight??0});

test("the catalogue holds exactly the checked entries, with the checked numbers and pages",()=>{
  for(const [entries,presets,read] of [
    [VEHICLE_ENTRIES,Object.fromEntries(Object.entries(INSTALLABLE_PRESETS).filter(([,p])=>!p.system.personal)),data=>[data.cost??0,data.weight??0,data.spaces??0,data.durability.max]],
    [PERSONAL_ENTRIES,PERSONAL_PRESETS,data=>[data.cost??0,data.ge??0,data.durability.max]]
  ]) {
    const checked=rows(entries);
    assert.deepEqual(checked.map(entry=>entry.key).sort(),Object.keys(presets).sort());
    for(const {key,publication,page,values} of checked) {
      const preset=presets[key],data=preset.system,weapon=[data.toHit??0,data.damage??"",data.ammunition?.max??0,data.ammoCost??0];
      if(entries===VEHICLE_ENTRIES)weapon.push(data.ammoWeight??0);
      assert.deepEqual(source(preset),{publication,page},key);
      assert.deepEqual([...read(data),...(preset.type==="weapon"?weapon:[])],values,key);
    }
  }
});

test("an armor sensor keeps its facing and selected response across a save",async()=>{
  const {car}=host("laserWeb");
  const sensor=await install(car,"laserWeb"),gun=await install(car,"gun");
  await command("configureLaserWeb",car,{itemId:sensor.id,side:"right",members:[gun.id]});
  await command("build",car);
  await reopen(car);
  assert.equal(sensor.system.mount,"right");
  assert.deepEqual([...sensor.system.linkMembers],[gun.id]);
});

test("a sensor retains the requested turret position across a build and save",async()=>{
  const {pilot,car}=host("laserWeb");
  const turret=await install(car,"popup1"),sensor=await install(car,"laserWeb");
  const deployments=[{itemId:turret.id,raised:false}];
  await command("configureLaserWeb",car,{itemId:sensor.id,side:"front",members:[],deployments});
  await command("build",car);
  await reopen(car);
  assert.deepEqual(sensor.system.webDeployments,deployments);
  await serve(car,pilot,"salvage",sensor.id);
  await serve(car,pilot,"installPart","stock:"+car.system.service.salvaged.at(-1).inventoryId);
  const replacement=car.items.find(item=>item.system.kind==="laserWeb");
  assert.deepEqual(replacement.system.webDeployments,[]);
});

test("a sensor stays attached to the same wheelguard across a build and save",async()=>{
  const {car}=host("laserWeb");
  const guard=await install(car,"wheelguard"),sensor=await install(car,"laserWeb"),gun=await install(car,"gun");
  await command("configureLaserWeb",car,{itemId:sensor.id,side:"external:"+guard.id,members:[gun.id]});
  await command("build",car);
  await reopen(car);
  assert.equal(sensor.system.mount,"external:"+guard.id);
  assert.deepEqual([...sensor.system.linkMembers],[gun.id]);
});

test("a built vehicle keeps its overspeed run and scheduled plant explosion when reopened",async()=>{
  const {car}=host("gun");
  await install(car,"gun");
  await command("build",car);
  const plant=car.items.contents.find(item=>item.system.kind==="plant");
  const overwork={encounter:"track",speed:125,checked:3,slowed:0};
  const plantBlast={encounter:"track",turn:4,plant:plant.id};
  car.system.turnState={overwork:{...overwork},plantBlast:{...plantBlast}};
  plant.system.durability.value=0;
  await reopen(car);
  assert.deepEqual(car.system.turnState.overwork,overwork);
  assert.deepEqual(car.system.turnState.plantBlast,plantBlast);
  assert.equal(car.items.get(plantBlast.plant).system.durability.value,0);
});

test("the jammer keeps its unfinished minute across a vehicle save and reopen",async()=>{
  const {car}=host("radarJammer");
  await install(car,"radarJammer");
  await command("build",car);
  const meter={encounter:"arena",through:413,phases:299};
  car.system.turnState={jammer:{encounter:"arena",on:true},jammerUse:{...meter}};
  await reopen(car);
  assert.deepEqual(car.system.turnState.jammerUse,meter);
  assert.equal(car.system.turnState.jammer.on,true);
  assert.ok(car.items.contents.some(item=>item.system.kind==="radarJammer"&&item.system.requiresPlant));
});

test("every vehicle entry keeps its cost, weight and spaces through design, crew, build, saving, reopening and service",async()=>{
  let repaired=0,refitted=0;
  for(const {key,values} of rows(VEHICLE_ENTRIES)) {
    // An actuator needs its pair of guards; the next test takes it through the same steps.
    // Universal cupolas are Deluxe-1985-only and tested under the Deluxe ruleset.
    if(key==="guardActuator"||DELUXE_UNIVERSAL_CUPOLAS.includes(key))continue;
    world();
    const {pilot,gunner,car,cycle}=host(key);
    const bumperGun=key==="bumperTrigger"?await install(car,"gun"):null;
    const charge=key==="antiTheft"?await install(car,"smokeDischarger"):null;
    if(key==="airBottle")await install(car,"crewSeal");
    const bare=totals(car),item=await install(car,key);
    if(bumperGun)await command("connectBumper",car,{itemId:item.id,side:"right",members:[bumperGun.id]});
    if(charge) {
      await command("configureAntiTheft",car,{itemId:item.id,members:[charge.id]});
      await command("switchAntiTheft",car,{itemId:item.id,armed:true});
    }
    const designed=totals(car);
    near([designed.cost-bare.cost,designed.weight-bare.weight,designed.usedSpaces-bare.usedSpaces],loaded(key,values),key);
    // The gunner adds 150 lb and two spaces, and nothing to the price; a cycle takes a rider behind its driver.
    await command("crew",car,{person:gunner.id,role:cycle?"passenger":"gunner"});
    const crewed=totals(car);
    // A gunner's turret seats its gunner, so two of the spaces are the turret's own.
    const seats=cycle||["gunnerTurret3","gunnerPopup3","gunnerTurret4","gunnerPopup4"].includes(key)?0:2;
    assert.deepEqual([crewed.cost-designed.cost,crewed.weight-designed.weight,crewed.usedSpaces-designed.usedSpaces,crewed.errors],[0,150,seats,[]],key);
    await command("build",car);
    assert.deepEqual(totals(car),crewed,`${key} built`);
    const installed=numbers(item.system);
    await reopen(car);
    assert.deepEqual(totals(car),crewed,`${key} reopened`);
    if(bumperGun)assert.deepEqual([car.items.get(item.id).system.mount,car.items.get(item.id).system.linkMembers],["right",[bumperGun.id]]);
    assert.deepEqual(numbers(item.system),installed,`${key} Item reopened`);
    if(charge) {
      assert.deepEqual(item.system.linkMembers,[charge.id]);
      assert.equal(item.system.antiTheftArmed,true);
      await command("switchAntiTheft",car,{itemId:item.id,armed:false});
    }
    const dp=values[3];
    if(dp>1&&!NO_REPAIR.includes(key)) {
      item.system.durability.value=dp-1;await serve(car,pilot,"repair",item.id);repaired++;
      assert.deepEqual([item.system.durability,totals(car)],[{value:dp,max:dp},crewed],`${key} repaired`);
    } else if(dp>1) {
      item.system.durability.value=dp-1;await assert.rejects(serve(car,pilot,"repair",item.id),/no supported repair procedure/,key);item.system.durability.value=dp;
    }
    // A roll frame is part of the body: it comes out only as scrap.
    if(key==="rollCage")continue;
    if(key==="electricLaserBattery")item.system.power.value=37;
    await serve(car,pilot,"salvage",item.id);
    await serve(car,pilot,"installPart",`stock:${car.system.service.salvaged.at(-1).inventoryId}`);refitted++;
    if(key==="electricLaserBattery")assert.equal(car.items.at(-1).system.power.value,37);
    await reopen(car);
    if(charge) {
      const unit=car.items.at(-1);
      assert.equal(unit.system.antiTheftArmed,false);
      assert.deepEqual(unit.system.linkMembers,[]);
      await command("configureAntiTheft",car,{itemId:unit.id,members:[charge.id]});
    }
    assert.deepEqual(totals(car),crewed,`${key} taken off and refitted`);
    assert.deepEqual(numbers(car.items.at(-1).system),installed,`${key} Item refitted`);
  }
  assert.deepEqual([repaired,refitted],[281,540]);
});

test("a retractable guard pair keeps its numbers through the same steps",async()=>{
  const {pilot,car}=host("guardActuator"),bare=totals(car),guards=[];
  for(const corner of ["front-left","front-right"]) {
    await command("preset",car,{preset:"wheelguard"});guards.push(car.items.at(-1));
    await command("configureWheelguard",car,{itemId:guards.at(-1).id,corner,plastic:5,metal:0});
  }
  await command("preset",car,{preset:"guardActuator"});const actuator=car.items.at(-1);
  await command("configureGuardPair",car,{itemId:actuator.id,members:guards.map(guard=>guard.id),raised:true});
  const designed=totals(car);
  // Two guards at $50 and 20 lb and the $250, 50 lb, one-space actuator (Classic p. 58).
  assert.deepEqual([designed.cost-bare.cost,designed.weight-bare.weight,designed.usedSpaces-bare.usedSpaces,designed.errors],[350,90,1,[]]);
  await command("build",car);await reopen(car);
  assert.deepEqual(totals(car),designed);
  await serve(car,pilot,"salvage",actuator.id);
  await serve(car,pilot,"installPart",`stock:${car.system.service.salvaged.at(-1).inventoryId}`);
  assert.deepEqual([totals(car).cost,totals(car).weight,totals(car).usedSpaces],[designed.cost,designed.weight,designed.usedSpaces]);
});

test("an Item saved with other values than today's catalogue keeps them",async()=>{
  // As if the catalogue's price and weight were corrected after these were installed.
  for(const key of ["gun","laser","extinguisher","turret2","radar","longRadar","compactTelevision"]) {
    world();
    const {pilot,car}=host(key),item=await install(car,key),preset=INSTALLABLE_PRESETS[key].system;
    Object.assign(item.system,{cost:preset.cost+111,weight:preset.weight+7,requiresPlant:false});
    await command("build",car);await reopen(car);
    const before=totals(car),kept=numbers(item.system);
    assert.deepEqual([item.system.cost,item.system.weight,item.system.requiresPlant],[preset.cost+111,preset.weight+7,false],key);
    await command("build",car);
    if(kept.durability.max>1){item.system.durability.value--;await serve(car,pilot,"repair",item.id);}
    await serve(car,pilot,"salvage",item.id);
    await serve(car,pilot,"installPart",`stock:${car.system.service.salvaged.at(-1).inventoryId}`);
    assert.deepEqual([numbers(car.items.at(-1).system),totals(car)],[kept,before],key);
  }
});
