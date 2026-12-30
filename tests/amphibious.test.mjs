// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {afloat,hullSpeed,amphibiousHost,sailingBody,waterPerformance,waterSpeed} from "../module/rules/amphibious.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {boatBendPose,BOAT_PRESETS} from "../module/rules/boats.mjs";
import {HELICOPTER_PRESETS} from "../module/rules/helicopters.mjs";
import {auditEquipmentPresets} from "../module/rules/equipment-gating.mjs";
import {INSTALLABLE_PRESETS,searchEquipment} from "../module/data/equipment.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {designFor} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,command,phases,token,scene} from "./support/gameplay-fixture.mjs";

const compendium="compendium-2e-1990",update="catalog-2039-1989";
let car,pilot;
beforeEach(()=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(s,k)=>k===publicationSettingKey(compendium)||get(s,k);
  pilot=driver("River");
  pilot.system.campaign={skills:[{key:"boatPilot",level:0}]};
  car=vehicle("Marsh",pilot);
  game.actors.push(pilot,car);
  Object.assign(car.system.design,{body:"van",plant:"car6",chassis:"extraHeavy",wheels:6});
  for(const face of Object.values(car.system.armor))face.max=face.value=5;
});
const fit=preset=>command("preset",car,{preset});

test("catalogue gates the full list at search and command time",async()=>{
  const audit=auditEquipmentPresets();
  assert.equal(audit.ok,true,audit.errors.join(" "));
  const keys=[...Object.keys(BOAT_PRESETS),...Object.keys(HELICOPTER_PRESETS),"underwaterLaser","diverSled"];
  const offered=(body,...sources)=>searchEquipment("","",{allowed:new Set(sources),design:{body}}).map(row=>row.value);
  for(const key of keys) {
    assert.ok(INSTALLABLE_PRESETS[key]);
    assert.ok(!offered("van","classic-2014").includes(key));
  }
  assert.ok(!offered("dinghy",update).includes("torpedoDecoy"));
  assert.ok(offered("dinghy",update,compendium).includes("torpedoDecoy"));
  assert.ok(offered("dinghy",compendium).includes("oars"));
  assert.ok(!offered("speedboat",compendium).includes("oars"));
  assert.ok(offered("heliStandard",compendium).includes("bombRack"));
  assert.ok(offered("van",compendium).includes("sam"));
  await assert.rejects(fit("bombRack"),/helicopter/);
  await assert.rejects(fit("torpedoDecoy"),/does not allow/);
  await assert.rejects(fit("sonar"),/boat/);
  await assert.rejects(fit("standardTorpedo"),/boat/);
  assert.equal(car.items.length,0);
});

test("old personal watercraft fittings retain mass and spaces without authorizing another install",async()=>{
  Object.assign(car.system.design,{body:"watercraftHeavy",plant:"boatMini",wheels:0});
  await command("build",car);
  const before=designFor(car);
  await car.createEmbeddedDocuments("Item",[structuredClone(BOAT_PRESETS.sonar)]);
  const after=designFor(car);
  assert.equal(after.valid,true,after.errors.join(" "));
  assert.equal(after.weight,before.weight+BOAT_PRESETS.sonar.system.weight);
  assert.equal(after.usedSpaces,before.usedSpaces+BOAT_PRESETS.sonar.system.spaces);
  const proposal=designFor(car,[...car.items.map(item=>item.toObject()),BOAT_PRESETS.sonar]);
  assert.ok(proposal.errors.includes("Fit marine equipment on a boat."));
  await command("start",car);
  await assert.rejects(command("boatBilgePump",car),/watercraft/i);
});

test("one full turn changes performance, preserves the chassis and returns to road handling",async()=>{
  assert.ok(amphibiousHost("trikeHeavy")&&!amphibiousHost("cycleHeavy")&&!amphibiousHost("yacht"));
  await fit("amphibiousConversion");
  await command("build",car);
  const land=designFor(car),water=waterPerformance(land);
  token(car,100,100,0);canvas.scene=scene;
  await command("start");
  await command("changeHull",car);
  await assert.rejects(command("changeHull",car),/already/);
  await phases(4);
  assert.equal(afloat(car.system),false);
  await phases(1);
  assert.equal(sailingBody(car.system),"dinghy");
  assert.equal(car.system.design.body,"van");
  assert.deepEqual([car.system.handlingClass,car.system.acceleration,car.system.topSpeed],[1,water.acceleration,water.topSpeed]);
  await command("changeHull",car);
  await phases(5);
  assert.equal(sailingBody(car.system),"van");
  assert.deepEqual([car.system.handlingClass,car.system.acceleration,car.system.topSpeed],[land.handlingClass,land.acceleration,land.topSpeed]);
});

test("a converted hovercraft uses dinghy controls until it retracts",async()=>{
  Object.assign(car.system.design,{body:"hoverStandard",plant:"boatSuper",wheels:0,thrustFans:3});
  await fit("amphibiousConversion");
  await command("build",car);
  await command("start",car);
  const before=car.system.handlingClass;
  await command("changeHull",car);
  await phases(5);
  assert.equal(car.system.handlingClass,1);
  await assert.rejects(command("hoverRotate",car,{angle:15}),/Retract/);
  await command("changeHull",car);
  await phases(5);
  assert.equal(sailingBody(car.system),"hoverStandard");
  assert.equal(car.system.handlingClass,before);
});

test("a hull destroyed in the water releases the vehicle for shore service",async()=>{
  await fit("amphibiousConversion");
  const item=car.items.at(-1);
  await command("build",car);
  await command("start",car);
  await command("changeHull",car);
  await phases(5);
  assert.equal(afloat(car.system),true);
  item.system.durability.value=0;
  await phases(1);
  assert.equal(afloat(car.system),false);
  assert.equal(car.system.topSpeed,designFor(car).topSpeed);
  assert.equal(hullSpeed(100,52.5,true),52.5);
  assert.equal(hullSpeed(-20,80,true),-5);
  assert.equal(hullSpeed(15,80,false),15);
});

test("a vehicle left on the water can be recovered outside an encounter",async()=>{
  await fit("amphibiousConversion");
  await command("build",car);
  car.system.amphibious={water:true,pending:"old",due:123};
  await command("changeHull",car);
  assert.equal(afloat(car.system),false);
  assert.equal(car.system.amphibious.pending,null);
});

test("lost hull cancels conversion and cargo never enables it",async()=>{
  await fit("amphibiousConversion");
  const item=car.items.at(-1);
  await command("build",car);
  await command("start",car);
  item.system.location="cargo";
  await assert.rejects(command("changeHull",car),/working amphibious/);
  item.system.location="equipment";
  await command("changeHull",car);
  item.system.durability.value=0;
  await phases(5);
  assert.equal(afloat(car.system),false);
  assert.equal(car.system.amphibious.pending,null);
});

test("campaign installations use the host and the fixed bomb position before taking funds",async()=>{
  Object.assign(car.system.design,{body:"heliStandard",plant:"heliStandard",wheels:0});
  pilot.system.mechanic=3;
  car.system.service={fundsBase:50000,ledgerVersion:1,ledger:{},minutes:0,log:[],salvaged:[]};
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=12;this.dice=[{results:[{result:6,active:true},{result:6,active:true}]}];return this;}};
  await command("build",car);
  const args={person:pilot.id,tools:"basic"};
  await assert.rejects(command("purchaseAccessory",car,{...args,preset:"amphibiousConversion"}),/cars, trikes/);
  assert.equal(car.system.service.log.length,0);
  await command("purchaseAccessory",car,{...args,preset:"bombRack"});
  await command("purchaseWeapon",car,{...args,preset:"bomb",mount:"front"});
  assert.ok(car.items.some(i=>i.system.kind==="bombRack"));
  assert.equal(car.items.find(i=>i.system.kind==="bomb").system.mount,"underbody");
});

test("dinghy propulsion, reverse, braking, maneuver restriction and stern pivot",()=>{
  const stats={power:1500,weight:3000};
  assert.equal(waterPerformance(stats).topSpeed,80);
  assert.equal(waterPerformance({...stats,engine:{}}).topSpeed,52.5);
  const limits={speed:0,acceleration:10,topSpeed:80,stoppedTurn:true};
  assert.throws(()=>waterSpeed({...limits,target:-5}),/Acceleration/);
  assert.throws(()=>waterSpeed({...limits,speed:-5,target:-7.5}),/powered/);
  assert.throws(()=>waterSpeed({...limits,speed:20,target:5}),/deceleration/);
  const geometry={pose:{x:3,y:4,rotation:0},width:0.5,length:1,scale:100};
  const snapshot={speed:10,phase:1,stamp:0,body:"dinghy",geometry,local:{spent:0},conditions:{}};
  assert.throws(()=>planVehicleMove(snapshot,{kind:"swerve",angle:15,distance:1}),/Boats/);
  const bend={kind:"bend",angle:15,distance:1};
  assert.deepEqual(planVehicleMove(snapshot,bend).preview,boatBendPose(geometry.pose,bend));
});

test("losing active suspension leaves deployed hull handling unchanged",async()=>{
  await fit("amphibiousConversion");await fit("activeSuspension");
  const suspension=car.items.at(-1);
  await command("build",car);await command("start",car);
  await command("changeHull",car);await phases(5);
  assert.equal(car.system.handlingClass,1);
  const handling=car.system.handling;
  suspension.system.durability.value=0;
  await command("speed",car,{speed:0});
  assert.deepEqual([car.system.handlingClass,car.system.handling],[1,handling]);
  assert.equal(car.system.activeSuspension,false);
});

test("a deployed conversion takes a Boat Pilot check and swamps without a road crash",async()=>{
  await fit("amphibiousConversion");
  await command("build",car);
  await command("start",car);
  await command("changeHull",car);
  await phases(5);
  pilot.system.campaign.skills[0].level=2;
  car.system.speed=40;
  car.system.handling=-6;
  const tires=structuredClone(car.system.tires);
  const report=await command("hazard",car,{difficulty:4});
  assert.match(report,/Crash Table 5.*total 5.*minorSwamping/);
  assert.equal(car.system.turnState.boat.waterSpaces,1);
  assert.equal(car.system.speed,30);
  assert.equal(car.system.turnState.crash??null,null);
  assert.deepEqual(car.system.tires,tires);
});

test("an amphibious vehicle on wheels still takes a road crash",async()=>{
  await fit("amphibiousConversion");
  await command("build",car);
  await command("start",car);
  car.system.speed=40;
  car.system.handling=-6;
  const report=await command("hazard",car,{difficulty:4});
  assert.match(report,/next movement/);
  assert.doesNotMatch(report,/Crash Table 5/);
  assert.equal(car.system.turnState.crash.kind,"fishtail");
  assert.equal(car.system.turnState.boat?.waterSpaces??0,0);
});

test("forced wheel-loss crash uses Table 5 while the hull is deployed",async()=>{
  await fit("amphibiousConversion");
  await command("build",car);
  await command("start",car);
  await command("changeHull",car);
  await phases(5);
  await command("wheel",car,{tire:0});
  car.system.speed=40;
  const report=await command("wheel",car,{tire:1});
  assert.match(report,/Crash Table 5.*majorSwamping/);
  assert.equal(car.system.turnState.boat.engineStoppedSwamped,true);
  assert.equal(car.system.turnState.crash??null,null);
});
