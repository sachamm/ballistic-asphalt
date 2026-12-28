// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {footSpeed,footAllowance} from "../module/services/pedestrians.mjs";
import {personalLoad} from "../module/rules/personal-equipment.mjs";
import {rupture,TANK_PHASES} from "../module/rules/aquatic-gear.mjs";
import {advanceWaterGear,aquaticPanel,waterGear} from "../module/services/aquatic-gear.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {resetGameplay,setRuleset,scene,driver,vehicle,gun,token,command,phases,saved,owner,RegionDocument} from "./support/gameplay-fixture.mjs";

import {CLASSIC_RULESET,DELUXE_RULESET} from "../module/rules/ruleset.mjs";
let person;
beforeEach(()=>setup());
function setup(options){
  resetGameplay(options);
  person=driver("Swimmer");game.actors.push(person);
  const get=game.settings.get;
  game.settings.get=(s,k)=>k===publicationSettingKey("catalog-2039-1989")||get(s,k);
}
const gear=(job,extra={})=>command("waterGear",person,{job,...extra});
const position=mode=>gear("immersion",{mode});
const pass=(seconds,weather="calm")=>gear("time",{seconds,weather});
async function fit(preset) {
  await command("setupPersonal",person,{preset});
  const unit=person.items.at(-1),itemId=unit.id;
  if(preset==="armoredDivingGear")await command("wearPersonalArmor",person,{itemId});
  else await gear("wear",{itemId,mode:"worn"});
  return unit;
}

test("the jacket carries its bulk, prompts hourly for nonswimmers, and uses Swimming at base level",async()=>{
  const unit=await fit("lifeJacket");
  assert.equal(personalLoad(person.items.contents),2);
  await position("surface");
  await assert.rejects(command("removePersonal",person,{itemId:unit.id}),/worn water/);
  assert.match(await pass(3599),/no check/);
  assert.match(await pass(1),/1 hourly/);
  person.system.campaign={skills:[{key:"swimming",level:0}]};
  assert.match(await pass(3600),/no check/);
  assert.match(aquaticPanel(person,{}).protection,/No drowning/);
  assert.match(await pass(59,"hurricane"),/no check/);
  const rolls=[];
  const report=await advanceWaterGear(person,{seaState:"majorStorm"},formula=>{rolls.push(formula);return {total:2};},5);
  assert.deepEqual(rolls,["2d6"]);
  assert.match(report[0],/Drowning/);
  assert.equal(person.system.waterExposure.drowning,true);
  await assert.rejects(waterGear(person,{job:"immersion",mode:"dry"},{},owner,{}),/resolve drowning/);
  await position("surface");assert.equal(person.system.waterExposure.drowning,false);
});

test("an encounter storm checks at 300 phases and boarding ends a dive without spending air",async()=>{
  await fit("lifeJacket");const tank=await fit("divingGear");
  person.system.campaign={skills:[{key:"swimming",level:0}]};
  await position("surface");
  const state={active:true,id:"storm",turn:1,phase:1,seaState:"majorStorm"};
  assert.deepEqual(await advanceWaterGear(person,state,null,299),[]);
  assert.match((await advanceWaterGear(person,{...state,phase:2},()=>({total:4})))[0],/Safe/);
  await position("diving");
  person.system.onFoot=false;
  await advanceWaterGear(person,{...state,phase:3});
  assert.equal(tank.system.airPhases,TANK_PHASES);
  assert.equal(person.system.waterExposure.mode,"dry");
});
test("a leaking tank loses air each phase aboard a participating vehicle",async()=>{
  const tank=await fit("divingGear"),car=vehicle("Transport",person);
  tank.system.leaking=true;tank.system.airPhases=50;
  person.system.onFoot=false;person.system.seatedVehicle=car.uuid;
  game.actors.push(car);token(car,400,400,0);canvas.scene=scene;
  await command("start");
  assert.ok(saved.participants.includes(car.uuid)&&!saved.participants.includes(person.uuid));
  await phases(2);assert.equal(tank.system.airPhases,48);
});
for(const preset of ["divingGear","armoredDivingGear"])test("Deluxe four-hour setup and refill: "+preset,async()=>{
  setup({ruleset:DELUXE_RULESET});
  const tank=await fit(preset);
  assert.equal(tank.system.airPhases,144000);
  assert.equal(aquaticPanel(person,{}).rows[0].seconds,14400);
  await position("diving");await pass(14399);
  assert.equal(tank.system.airPhases,10);
  assert.match(await pass(1),/no tank air/);
  await position("dry");await gear("refill",{itemId:tank.id});
  assert.equal(tank.system.airPhases,144000);
});

for(const [previous,current,rate] of [[CLASSIC_RULESET,DELUXE_RULESET,10],[DELUXE_RULESET,CLASSIC_RULESET,5]]) {
  test("partly used "+previous+" air retains its duration in "+current,async()=>{
    setup({ruleset:previous});
    const tank=await fit("divingGear");
    await position("diving");await pass(3600);
    const balance=tank.system.airPhases;
    setRuleset(current);
    assert.equal(aquaticPanel(person,saved).rows[0].seconds,10800);
    assert.equal(tank.system.airPhases,balance);
    assert.equal(rupture(tank.system,2,1,{ruleset:current}).airPhases,10*tank.system.airPhasesPerSecond);
    await pass(10799);
    assert.equal(aquaticPanel(person,saved).rows[0].seconds,1);
    assert.match(await pass(1),/no tank air/);
    await position("dry");await gear("refill",{itemId:tank.id});
    assert.equal(tank.system.airPhasesPerSecond,rate);
    assert.equal(aquaticPanel(person,saved).rows[0].seconds,14400);
  });

  test("after ending "+previous+", tank setup, elapsed time and refill use "+current,async()=>{
    setup({ruleset:previous});
    token(person,0,0,0);canvas.scene=scene;
    await command("start");await command("end");
    setRuleset(current);
    assert.equal(saved.rules.ruleset,previous);
    const tank=await fit("divingGear");
    assert.equal(tank.system.airPhases,14400*rate);
    assert.equal(aquaticPanel(person,saved).rows[0].seconds,14400);
    await position("diving");await pass(14399);
    assert.equal(tank.system.airPhases,rate);
    assert.match(await pass(1),/no tank air/);
    await position("dry");await gear("refill",{itemId:tank.id});
    assert.equal(tank.system.airPhases,14400*rate);

    await command("start");
    setRuleset(previous);
    // An untagged legacy tank still follows the frozen encounter edition.
    delete tank.system.airPhasesPerSecond;
    assert.equal(aquaticPanel(person,saved).rows[0].seconds,14400);
    assert.equal(tank.system.airPhases,14400*rate);
  });
}

test("four-hour tank clock pauses at the surface and exhaustion leaves a diver submerged",async()=>{
  const tank=await fit("divingGear");
  assert.equal(personalLoad(person.items.contents),3);
  assert.equal(tank.system.airPhases,TANK_PHASES);
  await position("diving");await pass(14399);await position("surface");await pass(100);
  assert.equal(tank.system.airPhases,5);
  await position("diving");
  assert.match(await pass(1),/no tank air/);
  assert.equal(person.system.waterExposure.mode,"diving");
  assert.doesNotMatch(await pass(1),/no tank air/);
  await assert.rejects(gear("refill",{itemId:tank.id}),/ashore/);
  await position("dry");
  await assert.rejects(position("diving"),/with air/);
  await assert.rejects(waterGear(person,{job:"refill",itemId:tank.id},{},owner,{}),/GM|Own/);
  await gear("refill",{itemId:tank.id});
  assert.equal(tank.system.airPhases,TANK_PHASES);
});

test("armored gear shares one armor record, one tank and one 3 GE load",async()=>{
  const tank=await fit("armoredDivingGear");
  assert.equal(person.system.bodyArmorType,"standard");
  assert.equal(personalLoad(person.items.contents),3);
  await assert.rejects(fit("divingGear"),/Only one/);
  await position("diving");
  await assert.rejects(command("wearPersonalArmor",person,{}),/ashore/);
  token(person,0,400,0);canvas.scene=scene;
  await command("start");
  await command("finishPedestrianMove",person);
  saved.pending.push({actorUuid:person.uuid,weapon:true,amount:2,travelHeading:0});
  const Roll=globalThis.Roll;
  globalThis.Roll=class {async evaluate(){return {total:1,dice:[{results:[{result:1,active:true}]}]};}};
  try{assert.match(await phases(1),/Leak/);}finally{globalThis.Roll=Roll;}
  assert.equal(person.system.bodyArmor.value,1);
  assert.equal(tank.system.durability.value,1);
  assert.equal(tank.system.airPhases,49);
  assert.equal(tank.system.leaking,true);
  await position("dry");await command("finishPedestrianMove",person);await phases(1);
  assert.equal(tank.system.airPhases,48);
});

test("only a 1 ruptures a tank and a second hit cannot restore air",async()=>{
  assert.equal(rupture({airPhases:500},2,2),null);
  assert.equal(rupture({airPhases:500},3,1).airPhases,100/3);
  assert.equal(rupture({airPhases:7},2,1).airPhases,7);
  const tank=await fit("divingGear");
  await position("diving");
  const state={active:true,id:"test",turn:1,phase:2};
  await advanceWaterGear(person,state);await advanceWaterGear(person,state);
  assert.equal(tank.system.airPhases,TANK_PHASES-1);
});

test("included fins give the same deep-water step without buying separate fins",async()=>{
  await fit("divingGear");
  token(person,150,200,0);canvas.scene=scene;
  const region=new RegionDocument();
  region.name="Pool";region.documentName="Region";region.uuid="Scene.scene.Region."+region.id;
  Object.assign(region.source,{name:"Pool",shapes:[{type:"rectangle",x:200,y:0,width:400,height:600,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"water",depthFeet:6}}}});
  scene.regions.push(region);
  await command("start");
  assert.match(await command("movePedestrian",person,{dx:1,dy:0}),/swimming at 7\.5 mph/);
});

test("even a stopped sled needs the dry load check to walk ashore",async()=>{
  const get=game.settings.get;
  game.settings.get=(s,k)=>k===publicationSettingKey("catalog-from-hell-1992")||get(s,k);
  await fit("diverSled");await position("surface");
  token(person,185,200,0);canvas.scene=scene;
  const region=new RegionDocument();
  region.name="Beach";region.documentName="Region";region.uuid="Scene.scene.Region."+region.id;
  Object.assign(region.source,{name:"Beach",shapes:[{type:"rectangle",x:200,y:0,width:400,height:600,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"water",depthFeet:2}}}});
  scene.regions.push(region);
  await command("start");
  await assert.rejects(command("movePedestrian",person,{dx:-1,dy:0}),/dry position/);
  await position("dry");
  assert.equal(personalLoad(person.items.contents),6);
  await command("movePedestrian",person,{dx:-1,dy:0});
});

test("sled storage enforces three GE through the equipment command",async()=>{
  const get=game.settings.get;
  game.settings.get=(s,k)=>k===publicationSettingKey("catalog-from-hell-1992")||get(s,k);
  await fit("diverSled");await position("surface");
  const sled=person.items.at(-1);
  const move=(item,packId=sled.id)=>command("movePersonalStorage",person,{itemId:item.id,packId});
  await command("setupPersonal",person,{preset:"rifle"});
  const rifle=person.items.at(-1);
  await move(rifle);
  await person.createEmbeddedDocuments("Item",["Clip","Spare"].map(name=>({type:"component",name,system:{personal:true,kind:"personalClip",ge:1}})));
  const [clip,spare]=person.items.slice(-2);
  await move(clip);
  await assert.rejects(move(spare),/3 GE/);
  assert.equal(rifle.system.storedIn,sled.id);
  assert.match(await move(clip,""),/retrieved from the sled/);
  await move(spare);
});

test("a prone crawler keeps crawl priority even with sled throttle",async()=>{
  const get=game.settings.get;
  game.settings.get=(s,k)=>k===publicationSettingKey("catalog-from-hell-1992")||get(s,k);
  await fit("diverSled");await position("surface");
  for(const speed of [5,10,15])await gear("throttle",{speed});
  person.system.pedestrian={pace:"crawl",prone:true};
  assert.equal(footSpeed(person),5);
  assert.deepEqual([1,2,3,4,5].map(phase=>footAllowance(person,{id:"pool",turn:1,phase})),[0,0.25,0,0.25,0]);
});

test("phase completion waits for the sled movement to be spent or declined",async()=>{
  const get=game.settings.get;
  game.settings.get=(s,k)=>k===publicationSettingKey("catalog-from-hell-1992")||get(s,k);
  await fit("diverSled");await position("surface");
  for(const speed of [5,10,15])await gear("throttle",{speed});
  const captain=driver("Pilot"),boat=vehicle("Boat",captain);
  Object.assign(boat.system.design,{body:"speedboat",plant:"boatMedium",wheels:0});
  boat.system.speed=10;
  game.actors.push(captain,boat);token(boat,800,900,0);
  token(person,250,200,0);canvas.scene=scene;
  const region=new RegionDocument();
  region.name="Pool";region.documentName="Region";region.uuid="Scene.scene.Region."+region.id;
  Object.assign(region.source,{name:"Pool",shapes:[{type:"rectangle",x:200,y:0,width:400,height:600,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"water",depthFeet:6}}}});
  scene.regions.push(region);
  await command("start");
  await assert.rejects(command("move",boat,{kind:"straight",distance:1}),/Swimmer has movement to resolve first/i);
  assert.match(await command("movePedestrian",person,{dx:1,dy:0}),/Towed/);
  boat.system.speed=0;
  await assert.rejects(command("next"),/movement|move/i);
  await command("finishPedestrianMove",person);
  assert.equal(person.system.pedestrian.spent,0.5);
  const step=()=>command("movePedestrian",person,{dx:1,dy:0});
  await assert.rejects(step(),/No quarter-inch step remains this phase\. Water: Pool/);
  await command("next");
  assert.equal(saved.phase,2);
  person.system.pedestrian={...person.system.pedestrian,pace:"crawl",prone:true};
  await step();
  await command("next");
  await assert.rejects(step(),/No quarter-inch step remains this phase\. Water: Pool/);
});

test("diver sled is Catalog-only, carries gear and limits the throttle by depth",async()=>{
  await assert.rejects(command("setupPersonal",person,{preset:"diverSled"}),/does not allow/);
  const get=game.settings.get;
  game.settings.get=(s,k)=>k===publicationSettingKey("catalog-from-hell-1992")||get(s,k);
  await command("setupPersonal",person,{preset:"diverSled"});
  assert.equal(personalLoad(person.items.contents),6);
  const sled=person.items.at(-1);
  await gear("wear",{itemId:sled.id,mode:"worn"});
  assert.equal(personalLoad(person.items.contents),6);
  await position("surface");
  assert.equal(personalLoad(person.items.contents),2);
  await person.createEmbeddedDocuments("Item",[{type:"component",name:"Clip",system:{personal:true,kind:"personalClip",ge:1,storedIn:sled.id}}]);
  await assert.rejects(position("dry"),/Empty the sled/);
  await person.deleteEmbeddedDocuments("Item",[person.items.at(-1).id]);
  await position("dry");
  assert.equal(personalLoad(person.items.contents),6);
  await person.deleteEmbeddedDocuments("Item",[sled.id]);
  await fit("divingGear");
  await assert.rejects(command("setupPersonal",person,{preset:"diverSled",initialMode:"worn"}),/carrying limit/);
  await position("surface");
  await command("setupPersonal",person,{preset:"diverSled",initialMode:"worn"});
  const deployed=person.items.at(-1);
  const throttle=speed=>gear("throttle",{speed});
  await assert.rejects(throttle(10),/speed/);
  for(const n of [5,10,15])await throttle(n);
  await assert.rejects(throttle(20),/speed/);
  await position("diving");
  for(const n of [20,25,30])await throttle(n);
  await assert.rejects(position("surface"),/Slow/);
  await assert.rejects(throttle(15),/speed/);
  await throttle(20);await throttle(10);
  await position("surface");
  assert.equal(aquaticPanel(person,{}).speed,10);
  token(person,100,100,0);canvas.scene=scene;
  await command("start");await throttle(15);await position("diving");
  await assert.rejects(throttle(20),/already set/);
  const cargo=ge=>({system:{kind:"personalClip",personal:true,ge,storedIn:deployed.id}});
  assert.equal(personalLoad([...person.items.contents,cargo(3)]),5);
  assert.throws(()=>personalLoad([...person.items.contents,cargo(4)]),/3 GE/);
  person.system.waterExposure.sledSpeed=20;
  deployed.system.durability.value=0;
  await position("surface");
  assert.equal(person.system.waterExposure.sledSpeed,0);
  assert.equal(person.system.waterExposure.sledTurn,"");
  await person.deleteEmbeddedDocuments("Item",[deployed.id]);
  await position("dry");
  assert.equal(person.system.waterExposure.mode,"dry");
});

async function towing() {
  const get=game.settings.get;
  game.settings.get=(s,k)=>k===publicationSettingKey("catalog-from-hell-1992")||get(s,k);
  const sled=await fit("diverSled");
  await position("surface");await gear("throttle",{speed:5});
  return sled;
}
test("boarding stows a deployed sled and clears the throttle",async()=>{
  const sled=await towing();
  person.system.onFoot=false;person.system.waterExposure.sledTurn="prior";
  await advanceWaterGear(person,{});
  const {mode,sledSpeed,sledTurn}=person.system.waterExposure;
  assert.deepEqual([mode,sled.system.ge,sledSpeed,sledTurn],["dry",6,0,""]);
});
test("boarding cannot bypass sled cargo or dry load limits",async()=>{
  const sled=await towing();
  await person.createEmbeddedDocuments("Item",[{type:"component",name:"Clip",system:{personal:true,kind:"personalClip",ge:1,storedIn:sled.id}}]);
  person.system.onFoot=false;
  await assert.rejects(advanceWaterGear(person,{}),/Empty the sled/);
  person.items.at(-1).system.storedIn="";
  await assert.rejects(advanceWaterGear(person,{}),/Make room/);
  assert.deepEqual([person.system.waterExposure.mode,sled.system.ge],["surface",2]);
});
for(const mounted of [false,true])test((mounted?"vehicle":"hand")+" fire uses broadside sled speed",async()=>{
  await towing();
  const p=driver("Firer"),source=mounted?vehicle("Car",p):p;
  p.system.pedestrian={pace:"stationary"};
  game.actors.push(p);if(mounted)game.actors.push(source);
  token(source,-400,0,90);const target=token(person,0,0,0);canvas.scene=scene;
  if(mounted)await gun(source);
  else await command("setupPersonal",p,{preset:"rifle"});
  await command("start");
  Object.assign(person.system.waterExposure,{mode:"diving",sledSpeed:30});
  Object.assign(person.system.pedestrian,{pace:"run",speed:12.5});
  await command("finishPedestrianMove",person);
  assert.equal(footSpeed(person),30);
  const report=await command(mounted?"attack":"personalAttack",source,{person:p.id,itemId:source.items[0].id,targetUuid:target.uuid,modifier:10});
  assert.match(report,/"speed":-1/);
});
