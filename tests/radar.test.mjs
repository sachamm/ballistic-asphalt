// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,command,phases,resetGameplay,RegionDocument,owner} from "./support/gameplay-fixture.mjs";
import {encounter,execute,phaseKey,usesGmQuery,requestGmQueryReport} from "../module/services/gameplay.mjs";
import {radarBlip,radarBlocked,radarResponses,radarMiles} from "../module/rules/radar.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";

beforeEach(()=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
  canvas.scene=scene;
});
const preset=async(car,key)=>{await command("preset",car,{preset:key});return car.items.at(-1);};
async function pair(inches=10){
  const p=driver("Pilot"),q=driver("Other"),a=vehicle("Guard",p),b=vehicle("Secret",q);
  game.actors.push(p,q,a,b);
  const source=token(a,400,3000,0),target=token(b,400,3000-inches*100,0);
  const scan=()=>command("scanRadar",a,{tokenUuid:source.uuid});
  const build=async()=>{await command("build",a);await command("build",b);};
  return {p,q,a,b,source,target,scan,build};
}
test("blips have no identity, use slant range and include both exact mile limits",()=>{
  const from={x:0,y:0,z:0};
  for(const miles of [3,15]){
    const range=miles*352,to={x:range,y:0,z:0,name:"Hidden"};
    assert.deepEqual(radarBlip(from,to,miles,[]),{range,bearing:90});
    assert.equal(radarBlip(from,{...to,z:15},miles,[]),null);
    assert.equal(radarBlip(from,{...to,x:range+.01},miles,[]),null);
  }
});
test("a rising line crosses a hill only where their heights overlap",()=>{
  const from={x:0,y:0,z:0},to={x:10,y:0,z:100};
  const region={kind:"fixedObstacle",points:[{x:4,y:-1},{x:6,y:-1},{x:6,y:1},{x:4,y:1}]};
  const blocked=(bottom,top)=>radarBlocked(from,to,[{region,range:{bottom,top}}]);
  assert.equal(blocked(0,39),false);
  assert.equal(blocked(45,55),true);
  assert.equal(blocked(61,100),false);
  assert.equal(radarBlocked(to,from,[{region,range:{bottom:40,top:60}}]),true);
});
test("a private, anonymous sweep uses the best live set in the dark and ignores pedestrians",async()=>{
  const {a,b,build,scan,target,source}=await pair();
  await preset(a,"radar");const long=await preset(a,"longRadar");
  await build();
  target.y=source.y-4000*100;
  target.hidden=true;
  assert.equal(radarMiles(a.items.contents),15);
  const report=await scan();
  assert.match(report,/15 mi.*4000 inches.*0 degrees/);
  assert.doesNotMatch(report,/Secret|Other|Token|Actor/);
  const playerScan=()=>execute({action:"scanRadar",actorUuid:a.uuid,payload:{tokenUuid:source.uuid,phase:phaseKey(encounter())}},owner);
  assert.match(await playerScan(),/No blips/);
  target.level="elsewhere";
  assert.match(await scan(),/No blips/);
  target.level=source.level;
  long.system.durability.value=0;
  assert.match(await scan(),/3 mi.*No blips/);
  target.y=source.y-1000;
  await command("setNightCombat",null,{enabled:true});
  await command("start");
  assert.match(await playerScan(),/10 inches/);
  a.items.find(item=>item.system.kind==="plant").system.durability.value=0;
  await assert.rejects(scan(),/power supply/);
  assert.equal(usesGmQuery("scanRadar"),true);
});
test("a powered jammer blocks the enemy sweep on 1-4 and blanks the sender's own set",async()=>{
  const {a,b,p,q,build,scan}=await pair();
  await preset(a,"radar");
  for(const car of [a,b])await preset(car,"radarJammer");
  await build();await command("start");
  await command("switchJammer",b,{person:q.id,on:true});
  assert.match(await scan(),/No blips/);
  const Base=globalThis.Roll;
  globalThis.Roll=class extends Base {async evaluate(){await super.evaluate();this.total=5;return this;}};
  try{
    await assert.rejects(scan(),/next phase/);
    await phases(1);
    assert.match(await scan(),/10 inches/);
    assert.deepEqual(encounter().radarSweeps.scanners,[a.uuid]);
  }finally{globalThis.Roll=Base;}
  await command("switchJammer",a,{person:p.id,on:true});
  await assert.rejects(scan(),/own jammer/);
});
test("a solid elevated Region screens only the intersecting line",async()=>{
  const {a,build,scan,source,target}=await pair();
  await preset(a,"longRadar");await build();
  const hill=new RegionDocument();
  Object.assign(hill.source,{name:"Ridge",shapes:[{type:"rectangle",x:300,y:2400,width:300,height:100,rotation:0}],
    elevation:{bottom:30,top:70},flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:20,heightFeet:40}}}});
  scene.regions.push(hill);
  assert.match(await scan(),/10 inches/);
  source.elevation=target.elevation=40;
  assert.match(await scan(),/No blips/);
  const terrain=hill.source.flags["ballistic-asphalt"].terrain;
  terrain.wall="low";
  assert.match(await scan(),/10 inches/);
  terrain.wall="heavy";
  assert.match(await scan(),/No blips/);
  source.elevation=target.elevation=80;
  assert.match(await scan(),/10 inches/);
});
async function armed(){
  const f=await pair(4),{a,b,build,p,source,target}=f;
  const missile=await preset(a,"radarMissile");missile.system.mount="front";
  const link=await preset(b,"radarLink"),chaff=await preset(b,"chaff");
  const connect=(weaponId=chaff.id,itemId=link.id)=>command("connectRadar",b,{itemId,weaponId});
  const fire=()=>command("attack",a,{itemId:missile.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"rear"});
  return {...f,link,chaff,missile,connect,fire};
}
test("one paid detector link per response weapon, configured between encounters",async()=>{
  const {b,build,connect,link,chaff}=await armed();
  assert.deepEqual(equipmentGateFor("radarLink").readyActions,["connectRadar"]);
  assert.equal(link.system.cost,50);
  await assert.rejects(connect(),/working radar detector/);
  const detector=await preset(b,"radarDetector"),second=await preset(b,"radarLink");
  await assert.rejects(connect(link.id),/without aiming/);
  link.system.durability.value=0;await assert.rejects(connect(),/Repair/);link.system.durability.value=1;
  await connect();
  await assert.rejects(connect(chaff.id,second.id),/already/);
  await connect("");assert.deepEqual(link.system.linkMembers,[]);
  await connect();await build();await command("start");
  await assert.rejects(connect(""),/between encounters/);
  const responses=()=>radarResponses(b.system,b.items.contents);
  assert.deepEqual(responses(),[chaff.id]);
  for(const item of [link,chaff,detector,b.items.find(item=>item.system.kind==="plant")]){
    const value=item.system.durability.value;
    item.system.durability.value=0;assert.deepEqual(responses(),[]);item.system.durability.value=value;
  }
});
test("a homing lock triggers chaff before the missile arrives without taking a crew action",async()=>{
  const {b,q,build,connect,fire,chaff}=await armed();
  await preset(b,"radarDetector");await connect();await build();await command("start");
  const prior=q.system.lastFired;
  const report=String(await fire());
  assert.match(report,/homing radar.*Radar response: .*placed chaff field/);
  assert.equal(encounter().missiles.length,1);
  assert.equal(q.system.lastFired,prior);
  assert.equal(chaff.system.ammunition.value,9);
  assert.match(String(await phases(1)),/chaff/);
});

test("the report goes only to the requester and a sight wall cuts the return",async()=>{
  const {a,source,build,scan}=await pair();
  await preset(a,"radar");await build();
  token(driver("Pedestrian"),400,2600,0);
  const chat=globalThis.ChatMessage;
  globalThis.ChatMessage={create:async data=>data};
  try {
    const card=await requestGmQueryReport("scanRadar",a.uuid,{tokenUuid:source.uuid});
    assert.deepEqual(card.whisper,[game.user.id]);
    assert.match(card.content,/10 inches/);
    assert.doesNotMatch(card.content,/4 inches|Secret|Pedestrian/);
    const previous=globalThis.ui;
    globalThis.ui={notifications:{error:()=>{}}};
    try{
      const failure=await requestGmQueryReport("scanRadar",a.uuid,{tokenUuid:"missing"});
      assert.deepEqual(failure.whisper,[game.user.id]);
      assert.match(failure.content,/ba-error/);
    }finally{globalThis.ui=previous;}
  }finally{globalThis.ChatMessage=chat;}
  CONFIG.Canvas.polygonBackends.sight.testCollision=()=>true;
  assert.match(await scan(),/No blips/);
});

test("the first tracking lock lays chaff before the roll and a second lock cannot re-fire it",async()=>{
  const {a,b,build,target}=await pair(20);
  await preset(a,"atadRadar");
  for(let i=0;i<2;i++){
    const gun=await preset(a,"gun");gun.system.mount="front";
    await command("connectAtad",a,{itemId:gun.id,connected:true,range:6});
  }
  await preset(b,"radarDetector");
  const link=await preset(b,"radarLink"),chaff=await preset(b,"chaff");
  await command("connectRadar",b,{itemId:link.id,weaponId:chaff.id});
  await build();await command("start");await phases(1);
  target.y=2500;
  const report=String(await phases(1));
  assert.match(report,/tracking radar.*Radar response: .*placed chaff field.*Automatic targeting: .*chaff/);
  assert.equal((report.match(/tracking radar/g)??[]).length,2);
  assert.equal(chaff.system.ammunition.value,9);
});

test("a successful jam leaves the response weapon unfired",async()=>{
  const {b,q,build,connect,fire,chaff}=await armed();
  await preset(b,"radarDetector");await preset(b,"radarJammer");
  await connect();await build();await command("start");
  await command("switchJammer",b,{person:q.id,on:true});
  assert.doesNotMatch(String(await fire()),/Radar response/);
  assert.equal(chaff.system.ammunition.value,10);
  assert.equal(encounter().missiles?.length??0,0);
});

test("a fixed gun can answer a homing lock down its own line",async()=>{
  const {b,build,connect,fire,chaff}=await armed();
  await preset(b,"radarDetector");
  const gun=await preset(b,"gun");gun.system.mount="rear";
  await connect(gun.id);await build();await command("start");
  const prior=gun.system.ammunition.value;
  assert.match(String(await fire()),/Radar response: .*Guard/);
  assert.equal(gun.system.ammunition.value,prior-1);
  assert.equal(chaff.system.ammunition.value,10);
});

test("the publication setting gates new detector wiring and sweeps",async()=>{
  const {a,b,connect,scan,link,build}=await armed();
  await preset(b,"radarDetector");await preset(a,"radar");await build();
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?false:get(scope,key);
  await assert.rejects(connect(),/Compendium/);
  await assert.rejects(scan(),/Compendium/);
  assert.deepEqual(link.system.linkMembers,[]);
});

test("a combustion engine can run the detector and its link without a separate beam battery",async()=>{
  const {b,build,connect,fire,chaff}=await armed();
  await preset(b,"radarDetector");await connect();await build();await command("start");
  const plant=b.items.find(item=>item.system.kind==="plant");
  plant.system.gas={engine:"gas200"};
  assert.ok(!b.items.some(item=>item.system.kind==="laserBattery"));
  assert.match(String(await fire()),/homing radar.*Radar response: .*placed chaff field/);
  assert.equal(chaff.system.ammunition.value,9);
});

test("a destroyed electric plant silences the warning even before detector damage is recorded",async()=>{
  const {b,build,connect,fire,chaff}=await armed();
  await preset(b,"radarDetector");await connect();await build();await command("start");
  b.items.find(item=>item.system.kind==="plant").system.durability.value=0;
  const report=String(await fire());
  assert.match(report,/missile is away/);
  assert.doesNotMatch(report,/radar detector sounds|Radar response/);
  assert.equal(chaff.system.ammunition.value,10);
});

test("a sweep belongs to one vehicle and does not spend the crew action",async()=>{
  const {a,b,p,build,scan,target}=await pair();
  for(const car of [a,b])await preset(car,"radar");
  await build();await command("start");
  const prior=p.system.lastFired;
  await scan();
  assert.equal(p.system.lastFired,prior);
  assert.match(await command("scanRadar",b,{tokenUuid:target.uuid}),/10 inches/);
  assert.deepEqual(encounter().radarSweeps.scanners,[a.uuid,b.uuid]);
  await assert.rejects(scan(),/next phase/);
  await phases(1);
  await scan();
  assert.deepEqual(encounter().radarSweeps.scanners,[a.uuid]);
});
