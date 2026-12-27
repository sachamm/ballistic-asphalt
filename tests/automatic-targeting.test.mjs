// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 87 and 89: automatic targeting and the friend-or-foe identifier (#27 step
// 10). Numbers were read from the page images. The fixture's dice always show 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,gun,command,phases,resetGameplay,owner,roadDrawing,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";
import {atadRegionPoint,atadSolidField} from "../module/rules/automatic-targeting.mjs";
import {SPENT_MINE_FLAG} from "../module/rules/hazards.mjs";
import {execute,encounter} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {ATAD,ATAD_SOURCE,IFF_SOURCE,atadUnit,atadWeapon,atadConnected,atadRange,atadSensors,atadCost,atadEntered,atadSeen,atadSees,iffCode,iffFriend,iffPassword} from "../module/rules/automatic-targeting.mjs";
import {ATAD_AFTER_BUILD} from "../module/services/automatic-targeting.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {construction} from "../module/rules/construction.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const part=(id,system)=>({id,type:"component",system:{location:"equipment",durability:{value:1,max:1},...system}});
const weapon=(id,extra={})=>({id,type:"weapon",system:{...structuredClone(PRESETS.gun.system),location:"equipment",mount:"front",atadRange:-1,...extra}});

test("the unit and the identifier as printed",()=>{
  assert.deepEqual([ATAD_SOURCE,IFF_SOURCE],[{publication:BOOK,page:87},{publication:BOOK,page:89}]);
  assert.deepEqual(ATAD,{cost:4000,sensor:1000,maxRange:10});
  const row=key=>{const {kind,sensor,cost,weight,spaces}=PRESETS[key].system;return [kind,sensor,cost,weight,spaces,PRESETS[key].flags["ballistic-asphalt"].source.page];};
  assert.deepEqual(row("atadLaser"),["atad","laser",4000,0,0,87]);
  assert.deepEqual(row("atadRadar"),["atad","radar",4000,0,0,87]);
  assert.deepEqual(row("iff"),["iff",undefined,200,0,0,89]);
  assert.deepEqual(equipmentGateFor("atadLaser").readyActions,["automaticTargeting"]);
  assert.deepEqual(equipmentGateFor("iff").readyActions,["setIffCode"]);
});

test("a sensor is paid for each connected weapon, or once for a working link's connected weapons",()=>{
  const unit=part("u",{kind:"atad",sensor:"laser"}),a=weapon("a",{atadRange:5}),b=weapon("b",{atadRange:0}),c=weapon("c");
  assert.deepEqual([atadConnected(a),atadConnected(b),atadConnected(c)],[true,true,false]);
  assert.deepEqual([atadSensors([unit,a,b,c]),atadCost([unit,a,b,c])],[2,6000]);
  const link=part("l",{kind:"weaponLink",linkMembers:["a","b"]});
  assert.deepEqual([atadSensors([unit,a,b,c,link]),atadCost([unit,a,b,c,link])],[1,5000]);
  link.system.durability.value=0;
  assert.equal(atadSensors([unit,a,b,c,link]),2);
  assert.equal(atadCost([unit,c]),4000);
  assert.equal(atadWeapon(weapon("m",{missileGuidance:"radar"})),false);
  assert.equal(atadWeapon(weapon("p",{personal:true})),false);
  assert.equal(atadUnit([part("u",{kind:"atad",durability:{value:0,max:1}})]),null);
  assert.deepEqual([atadRange(0),atadRange(10),atadRange(2.5)],[0,10,2.5]);
  assert.throws(()=>atadRange(10.5),/Critical range/);assert.throws(()=>atadRange(-1),/Critical range/);assert.throws(()=>atadRange(undefined),/Critical range/);
});

test("the weapon fires on what has come inside, nearest first, and not on what was there when it first looked",()=>{
  const inside=[{uuid:"far",range:8},{uuid:"near",range:2},{uuid:"old",range:1}];
  assert.deepEqual(atadEntered(undefined,inside),[]);
  assert.deepEqual(atadEntered(["old"],inside).map(entry=>entry.uuid),["near","far"]);
  assert.deepEqual(atadEntered(["old","near","far"],inside),[]);
  assert.deepEqual([atadSees("laser",0),atadSees("laser",0.5),atadSees("radar",3)],[true,false,true]);
  // What it saw at another range does not count: a range set back to an old value starts again.
  assert.deepEqual([atadSeen({range:6,uuids:["a"]},6),atadSeen({range:8,uuids:["a"]},6),atadSeen(undefined,6)],[["a"],undefined,undefined]);
  // Construction prices the sensors from the weapons and links as they are.
  const price=items=>construction({body:"luxury",items}).cost-construction({body:"luxury",items:items.map(item=>item.system.kind==="atad"?{...item,system:{...item.system,location:"cargo"}}:item)}).cost;
  const unit={type:"component",id:"u",system:{...structuredClone(PRESETS.atadLaser.system),location:"equipment"}},gunAt=(id,range)=>({type:"weapon",id,system:{...structuredClone(PRESETS.gun.system),location:"equipment",mount:"front",atadRange:range}});
  assert.deepEqual([price([unit,gunAt("a",-1)]),price([unit,gunAt("a",5)]),price([unit,gunAt("a",5),gunAt("b",0)])],[0,1000,2000]);
  // Two units fitted: the sensors are paid for once.
  assert.equal(construction({body:"luxury",items:[unit,{...unit,id:"v"},gunAt("a",5)]}).cost-construction({body:"luxury",items:[unit,{...unit,id:"v"},gunAt("a",-1)]}).cost,1000);
  assert.equal(price([unit,gunAt("a",5),gunAt("b",0),{type:"component",id:"l",system:{...structuredClone(PRESETS.weaponLink.system),location:"equipment",linkMembers:["a","b"]}}]),1000);
});

test("the identifier knows a vehicle that holds the same password",()=>{
  const iff=code=>[part("i",{kind:"iff",passcode:code})];
  assert.equal(iffFriend(iff("amber"),iff("amber")),true);
  assert.equal(iffFriend(iff("amber"),iff("green")),false);
  assert.equal(iffFriend(iff("amber"),[]),false);
  assert.equal(iffFriend(iff(""),iff("")),false,"no password recognizes nobody");
  assert.equal(iffFriend(iff("amber"),[part("i",{kind:"iff",passcode:"amber",durability:{value:0,max:1}})]),false);
  assert.equal(iffCode([part("i",{kind:"iff",passcode:" amber ",location:"cargo"})]),"");
  assert.equal(iffPassword("  amber "),"amber");
  assert.throws(()=>iffPassword("x".repeat(41)),/40 characters/);assert.throws(()=>iffPassword(7),/password/);
});

// A watching vehicle facing up the scene and another `inches` ahead of it. The watcher has a gun and a unit.
async function field(inches,{sensor="atadLaser",own=[],theirs=[]}={}) {
  allow();
  const p=driver("Watcher"),q=driver("Intruder"),a=vehicle("Guard",p),b=vehicle("Runner",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a),source=token(a,400,3000,0),target=token(b,400,3000-inches*100,0);canvas.scene=scene;
  for(const preset of [sensor,...own])await command("preset",a,{preset});
  for(const preset of theirs)await command("preset",b,{preset});
  const find=(actor,kind)=>actor.items.contents.find(item=>item.system.kind===kind);
  return {p,q,a,b,weapon,source,target,unit:find(a,"atad"),find,place:distance=>{target.y=3000-distance*100;}};
}

test("an automatic sensor remembers entries while the weapon is concealed",async()=>{
  const f=await field(20);
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:5});
  await command("configureWeaponCover",f.a,{itemId:f.weapon.id,fitted:true});
  await command("start");
  f.place(4);
  await phases(1);
  await command("moveWeaponCover",f.a,{itemId:f.weapon.id,person:f.p.id,closed:false});
  await phases(6);
  assert.equal(f.weapon.system.ammunition.value,20);
  f.place(20);
  await phases(1);
  f.place(4);
  await phases(1);
  assert.equal(f.weapon.system.ammunition.value,19);
});

const ID="ballistic-asphalt";
function solid(kind,distance,extra={}) {
  const region=new RegionDocument();
  region.name="Road "+kind;region.documentName="Region";region.uuid=`Scene.scene.Region.${region.id}`;
  const shape={type:"rectangle",x:400,y:3025-distance*100,width:50,height:50,rotation:0,anchorX:0,anchorY:0,gridBased:false,hole:false};
  Object.assign(region.source,{name:region.name,shapes:[shape],flags:{[ID]:{terrain:{kind,...extra}}}});
  region.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(region.source,path,value);return region;};
  region.unsetFlag=async(scope,key)=>{delete region.source.flags[scope][key];return region;};
  scene.regions.push(region);return region;
}
const dropped=(kind,distance,extra={})=>roadDrawing({x:400,y:3025-distance*100,rotation:0,shape:{type:"r",width:50,height:50},flags:{[ID]:{hazard:{kind,created:1,checked:[],...extra}}}});
async function watchObjects({before=()=>{},sensor,weapon}={}) {
  const f=await field(20,{sensor});
  if(weapon)Object.assign(f.weapon.system,structuredClone(PRESETS[weapon].system),{mount:"front"});
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:6});
  await command("build",f.a);await command("build",f.b);
  before(f);await command("start");
  return {...f,rounds:f.weapon.system.ammunition.value,seen:()=>encounter().atad[`${f.a.uuid}|${f.weapon.id}`].uuids};
}

test("automatic targeting distinguishes solid counters from small objects, holes and clouds (#594)",()=>{
  const points=[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];
  for(const kind of ["debris","obstacle","rubble","fixedObstacle","crashBarrier","bunker"])assert.deepEqual(atadRegionPoint({kind,points}),{x:0.5,y:0.5});
  for(const data of [{kind:"ditch"},{kind:"obstacle",immovable:true},{kind:"fixedObstacle",wall:"heavy"},{kind:"water"}])assert.equal(atadRegionPoint({...data,points}),null);
  for(const kind of ["grenade","oil","smoke","paint","ice","chaff"])assert.equal(atadSolidField({data:{kind},length:2,width:2}),false);
  assert.equal(atadSolidField({data:{kind:"mine"},length:0.05,width:0.05}),false);
});

test("an existing counter is remembered, and driving into range of another draws fire once (#594)",async()=>{
  let old;
  const f=await watchObjects({before:()=>{old=solid("obstacle",3);solid("debris",8);}});
  assert.deepEqual(f.seen(),[old.uuid]);
  assert.doesNotMatch(String(await phases(1)),/Automatic targeting/);
  f.source.y-=250;
  const report=String(await phases(1));
  assert.match(report,/Automatic targeting: Guard, Test gun → Road debris/);
  assert.match(report,/"location":0/);
  assert.doesNotMatch(String(await phases(1)),/Automatic targeting/);
  assert.equal(f.weapon.system.ammunition.value,f.rounds-1);
});

test("a moved obstacle competes with vehicles and dropped counters by distance (#594)",async()=>{
  let crate;
  const f=await watchObjects({before:()=>{crate=solid("obstacle",-2);}});
  assert.deepEqual(f.seen(),[]);
  Object.assign(f.weapon.system,{lastTarget:crate.uuid,sustained:2});
  crate.source.shapes[0].y=2825;f.place(5);dropped("mine",4);
  const report=String(await phases(1));
  assert.match(report,/Automatic targeting: Guard, Test gun → Road obstacle/);
  assert.deepEqual([f.weapon.system.lastTarget,f.weapon.system.sustained],["",0]);
  assert.equal(f.seen().length,3);
  assert.equal(f.weapon.system.ammunition.value,f.rounds-1);
});

for(const [kind,load,name] of [["mine","","mines"],["improvedMine","","improved mines"],["spikes","","spikes"],["spikes","plate","spike plate"]])test(`a newly laid ${name} counter triggers radar targeting (#594)`,async()=>{
  const f=await watchObjects({sensor:"atadRadar"}),field=dropped(kind,4,{load});
  const report=String(await phases(1));
  assert.ok(report.includes("Automatic targeting: Guard, Test gun → "+name+":"),report);
  assert.deepEqual(f.seen(),[`Scene.scene.Drawing.${field.id}`]);
  assert.equal(f.weapon.system.ammunition.value,f.rounds-1);
  assert.equal(scene.drawings.length,1,"a hit does not lay another field");
});

test("excluded fields and a grenade marker never enter the sensor history (#594)",async()=>{
  const f=await watchObjects();
  dropped("oil",2);dropped("smoke",4);
  const spent=dropped("mine",2);spent.flags[ID][SPENT_MINE_FLAG]=true;
  dropped("spikes",3).levels=["anotherLevel"];
  dropped("mine",4).hidden=true;
  solid("obstacle",3).hidden=true;
  solid("debris",3).includedInLevel=()=>false;
  roadDrawing({x:400,y:2800,shape:{width:50,height:50},flags:{[ID]:{grenade:{}}}});
  assert.doesNotMatch(String(await phases(1)),/Automatic targeting/);
  assert.deepEqual(f.seen(),[]);assert.equal(f.weapon.system.ammunition.value,f.rounds);
});

test("a hidden mine still triggers on contact although it cannot draw fire (#594)",async()=>{
  const f=await watchObjects({before:()=>{dropped("mine",1.25).hidden=true;}});
  assert.deepEqual(f.seen(),[]);
  f.a.system.speed=10;
  const report=await command("move",f.a,{tokenUuid:f.source.uuid,kind:"straight",distance:1});
  assert.match(report,/mines: direct contact; .*detonated/);
  assert.equal(scene.drawings.length,0);
});

test("an obstacle hidden behind smoke cannot draw laser-directed fire (#594)",async()=>{
  const f=await watchObjects();dropped("smoke",2);solid("debris",4);
  assert.match(String(await phases(1)),/laser sensor does not see through the cloud/);
  assert.equal(f.weapon.system.ammunition.value,f.rounds);
});

test("automatic flare rounds target the object directly and the laser sensor still needs a clear line (#594)",async()=>{
  const f=await watchObjects({weapon:"launcherFlare"});
  dropped("smoke",2);solid("crashBarrier",4);
  assert.match(String(await phases(1)),/laser sensor does not see through the cloud/);
  assert.equal(f.weapon.system.ammunition.value,f.rounds);
  solid("bunker",1);
  assert.match(String(await phases(1)),/Road bunker: 2d6/);
  assert.equal(f.weapon.system.ammunition.value,f.rounds-1);
  assert.ok(!scene.drawings.some(drawing=>drawing.flags?.[ID]?.flare));
});

test("a spike projector lays its field at the entering solid counter (#594)",async()=>{
  const f=await watchObjects({weapon:"spikeProjector"});
  f.weapon.system.toHit=6;
  solid("crashBarrier",3);
  const report=String(await phases(1));
  assert.match(report,/Automatic targeting: .*spike counter placed/);
  assert.equal(f.weapon.system.ammunition.value,f.rounds-1);
  assert.equal(scene.drawings.length,1);
  const field=scene.drawings[0];
  assert.equal(field.flags[ID].hazard.kind,"spikes");
  assert.deepEqual([field.x,field.y],[400,2725]);
});

test("a direct shot saves a legacy fixed obstacle's DP without requiring a height (#594, #589)",async()=>{
  const f=await watchObjects(),block=solid("fixedObstacle",3,{dp:7});
  assert.match(String(await phases(1)),/Road fixedObstacle: DP 7 to 4/);
  assert.deepEqual(block.flags[ID].terrain,{kind:"fixedObstacle",dp:4});
  assert.equal(f.weapon.system.ammunition.value,f.rounds-1);
});

test("a fixed obstacle reduced to zero loses its terrain tag (#594)",async()=>{
  await watchObjects();const block=solid("fixedObstacle",3,{dp:3});
  assert.match(String(await phases(1)),/Road fixedObstacle destroyed/);
  assert.equal(block.flags[ID].terrain,undefined);
});

test("a laser-guided rocket fired automatically at an object still needs a beam (#594)",async()=>{
  const f=await watchObjects({weapon:"rocket"});f.weapon.system.laserGuided=true;
  const block=solid("fixedObstacle",3,{dp:7});
  assert.match(String(await phases(1)),/no guiding beam on the target: miss/);
  assert.equal(block.flags[ID].terrain.dp,7);
  assert.equal(f.weapon.system.ammunition.value,f.rounds-1);
});

test("a solid target is hit by a rocket as a direct target and the burst reaches nearby pedestrians (#594)",async()=>{
  let walker;
  const f=await watchObjects({weapon:"rocket",before:()=>{
    walker=driver("Walker");walker.system.pedestrian={pace:"stationary"};game.actors.push(walker);token(walker,475,2700,0);
  }});
  solid("debris",3);f.weapon.system.toHit=6;
  const report=String(await phases(1));
  assert.match(report,/Road debris: .*hit.*Walker: burst/);
  assert.equal(walker.system.health.value,0);
  assert.equal(f.weapon.system.ammunition.value,f.rounds-1);
});

test("beacon mines take damage from direct fire and disperse (#594)",async()=>{
  const f=await watchObjects();f.weapon.system.damage="2d6";
  dropped("mine",3,{load:"beacon"});
  assert.match(String(await phases(1)),/beacon field is dispersed/);
  assert.equal(scene.drawings.length,0);
});

test("a cancelled terrain write is reported and never refunds the fired round (#594)",async()=>{
  const f=await watchObjects(),block=solid("fixedObstacle",3,{dp:7});
  block.update=async()=>null;
  assert.match(String(await phases(1)),/could not confirm 3 damage/);
  assert.equal(block.flags[ID].terrain.dp,7);
  assert.equal(f.weapon.system.ammunition.value,f.rounds-1);
});

test("a changed object during the attack roll invalidates the shot before spending (#594)",async()=>{
  const f=await watchObjects(),field=dropped("mine",3);
  const Base=Roll;
  globalThis.Roll=class extends Base {async evaluate(){await super.evaluate();field.y-=50;return this;}};
  try{assert.match(String(await phases(1)),/changed while its dice were rolled/);}
  finally{globalThis.Roll=Base;}
  assert.equal(f.weapon.system.ammunition.value,f.rounds);
});

test("connecting a weapon costs $1,000 on the unit, a new distance costs nothing, and the owner cannot do it after the build",async()=>{
  const f=await field(20);
  await assert.rejects(command("connectAtad",f.a,{itemId:f.unit.id,connected:true,range:5}),/installed vehicle weapon/);
  await assert.rejects(command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:11}),/Critical range/);
  assert.match(String(await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:5})),/watching 5 inches \(\$1000 for each weapon or linked set\)\. The unit now costs \$5000/);
  assert.deepEqual([f.weapon.system.atadRange,f.unit.system.cost,atadCost(f.a.items.contents)],[5,4000,5000]);
  assert.match(String(await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:5})),/already watching 5/);
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:8});
  assert.deepEqual([f.weapon.system.atadRange,atadCost(f.a.items.contents)],[8,5000]);
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:false});
  assert.deepEqual([f.weapon.system.atadRange,atadCost(f.a.items.contents)],[-1,4000]);
  await command("build",f.a);
  await assert.rejects(execute({action:"connectAtad",actorUuid:f.a.uuid,payload:{itemId:f.weapon.id,connected:true,range:5}},owner),error=>error.message===ATAD_AFTER_BUILD);
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:5});
  // A new distance is free, so the owner may set it.
  await execute({action:"connectAtad",actorUuid:f.a.uuid,payload:{itemId:f.weapon.id,connected:true,range:6}},owner);
  assert.equal(f.weapon.system.atadRange,6);
});

test("in play the weapon fires by itself, at skill 0, when a vehicle comes inside its critical range, and once a turn",async()=>{
  const f=await field(20);
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:6});
  await command("build",f.a);await command("build",f.b);
  f.p.system.gunnery=3;
  await command("start");
  const rounds=f.weapon.system.ammunition.value;
  // The sensor looked as the encounter started: a vehicle that comes in during the very first phase is fired on.
  assert.deepEqual(encounter().atad[`${f.a.uuid}|${f.weapon.id}`],{range:6,uuids:[]});
  f.place(5);
  const report=String(await phases(1));
  assert.match(report,/Automatic targeting: Guard, Test gun → Runner/);
  assert.match(report,/"skill":0,"computer":0/);
  assert.equal(f.weapon.system.ammunition.value,rounds-1);
  assert.ok(!f.p.system.lastFired,"nobody's firing action is used");
  // It stays inside: it has not come in again.
  assert.doesNotMatch(String(await phases(1)),/Automatic targeting/);
  // Out and back in the same turn: the weapon has fired this turn.
  f.place(20);await phases(1);
  f.place(5);
  assert.match(String(await phases(1)),/automatic targeting holds; the weapon has fired this turn/);
  assert.equal(f.weapon.system.ammunition.value,rounds-1);
  // Next turn, out and in again: it fires.
  f.place(20);await phases(1);
  f.place(4);
  assert.match(String(await phases(1)),/Automatic targeting: Guard, Test gun → Runner/);
  assert.equal(f.weapon.system.ammunition.value,rounds-2);
});

test("in play a vehicle already inside when the sensor first looks is not fired on, nor one outside the arc",async()=>{
  const f=await field(4);
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:6});
  await command("build",f.a);await command("build",f.b);
  await command("start");
  const rounds=f.weapon.system.ammunition.value;
  assert.doesNotMatch(String(await phases(2)),/Automatic targeting/);
  // Behind the watcher, inside the distance but out of a front weapon's arc.
  f.target.y=3000+400;
  assert.doesNotMatch(String(await phases(1)),/Automatic targeting/);
  assert.equal(f.weapon.system.ammunition.value,rounds);
});

test("in play the identifier holds fire on a vehicle with the same password, and a new critical range is a firing action",async()=>{
  const f=await field(20,{own:["iff"],theirs:["iff"]});
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:6});
  assert.match(String(await command("setIffCode",f.a,{itemId:f.find(f.a,"iff").id,code:"amber"})),/password set/);
  await command("setIffCode",f.b,{itemId:f.find(f.b,"iff").id,code:"amber"});
  await assert.rejects(command("setIffCode",f.a,{itemId:f.weapon.id,code:"x"}),/friend-or-foe identifier/);
  await command("build",f.a);await command("build",f.b);
  await command("start");
  await assert.rejects(command("setIffCode",f.a,{itemId:f.find(f.a,"iff").id,code:"green"}),/between encounters/);
  await assert.rejects(command("connectAtad",f.a,{itemId:f.weapon.id,connected:false}),/between encounters/);
  const rounds=f.weapon.system.ammunition.value;
  await phases(1);
  f.place(5);
  assert.match(String(await phases(1)),/Runner answers the friend-or-foe identifier; not fired on/);
  assert.equal(f.weapon.system.ammunition.value,rounds);
  // A new distance: a firing action, and the sensor starts again from what is there now.
  await assert.rejects(command("setAtadRange",f.a,{itemId:f.weapon.id,person:f.p.id,range:6}),/already watches 6/);
  assert.match(String(await command("setAtadRange",f.a,{itemId:f.weapon.id,person:f.p.id,range:8})),/sets Test gun to watch 8 inches \(firing action\)/);
  assert.equal(f.weapon.system.atadRange,8);
  await assert.rejects(command("setAtadRange",f.a,{itemId:f.weapon.id,person:f.p.id,range:9}),/already used/);
  assert.doesNotMatch(String(await phases(1)),/Automatic targeting|identifier/);
});

test("a detector distinguishes a tracking lock from missile guidance and ignores a laser sensor",async()=>{
  for(const sensor of ["atadRadar","atadLaser"]){
    resetGameplay();
    const f=await field(20,{sensor,theirs:["radarDetector"]});
    await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:6});
    await command("build",f.a);await command("build",f.b);
    await command("start");
    await phases(1);
    f.place(5);
    const report=String(await phases(1));
    if(sensor==="atadRadar")assert.match(report,/Runner's radar detector sounds: tracking radar, 4\.5 inches away, bearing 180 degrees/);
    else assert.doesNotMatch(report,/radar detector sounds/);
  }
});

test("a jamming receiver stays silent even when automatic targeting gets through",async()=>{
  const f=await field(20,{sensor:"atadRadar",theirs:["radarJammer","radarDetector"]});
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:6});
  await command("build",f.a);await command("build",f.b);
  await command("start");
  await command("switchJammer",f.b,{person:f.q.id,on:true});
  await phases(1);
  f.place(5);
  const Base=globalThis.Roll,rounds=f.weapon.system.ammunition.value;
  globalThis.Roll=class extends Base {async evaluate(){await super.evaluate();this.total=5;return this;}};
  try{assert.doesNotMatch(String(await phases(1)),/radar detector sounds/);}
  finally{globalThis.Roll=Base;}
  assert.equal(f.weapon.system.ammunition.value,rounds-1);
});

test("in play a radar sensor is hidden from by a working jammer, and does nothing while its own vehicle jams",async()=>{
  const f=await field(20,{sensor:"atadRadar",theirs:["radarJammer"]});
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:6});
  await command("build",f.a);await command("build",f.b);
  await command("start");
  await command("switchJammer",f.b,{person:f.q.id,on:true});
  const rounds=f.weapon.system.ammunition.value;
  await phases(1);
  f.place(5);
  // The fixture's die shows 3: hidden.
  assert.match(String(await phases(1)),/Runner's radar jammer \(1d6 3\) hides it from automatic targeting/);
  assert.equal(f.weapon.system.ammunition.value,rounds);
  assert.deepEqual(encounter().atad[`${f.a.uuid}|${f.weapon.id}`],{range:6,uuids:[f.target.uuid]});
});

test("in play a radar sensor does nothing while its own vehicle's jammer is on",async()=>{
  const f=await field(20,{sensor:"atadRadar",own:["radarJammer"]});
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:6});
  await command("build",f.a);await command("build",f.b);
  await command("start");
  await phases(1);
  await command("switchJammer",f.a,{person:f.p.id,on:true});
  const rounds=f.weapon.system.ammunition.value;
  f.place(5);
  assert.doesNotMatch(String(await phases(1)),/Automatic targeting/);
  assert.equal(f.weapon.system.ammunition.value,rounds);
});

test("in play a range set back to an old value does not fire on what is already inside",async()=>{
  const f=await field(20);
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:6});
  await command("build",f.a);await command("build",f.b);
  await command("start");
  await phases(1);
  const rounds=f.weapon.system.ammunition.value;
  await command("setAtadRange",f.a,{itemId:f.weapon.id,person:f.p.id,range:3});
  f.place(5);
  await phases(5);
  await command("setAtadRange",f.a,{itemId:f.weapon.id,person:f.p.id,range:6});
  assert.doesNotMatch(String(await phases(2)),/Automatic targeting/);
  assert.equal(f.weapon.system.ammunition.value,rounds);
});

test("in play a computer gunner does not fire on a vehicle that answers the identifier",async()=>{
  const f=await field(5,{own:["iff","computerGunner"],theirs:["iff"]});
  const gunner=f.find(f.a,"computerGunner");
  // A computer gunner cannot use automatic targeting: one weapon is not on both.
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:5});
  await assert.rejects(command("linkComputerGunner",f.a,{itemId:gunner.id,weaponId:f.weapon.id}),/cannot use automatic targeting/);
  await command("connectAtad",f.a,{itemId:f.weapon.id,connected:false});
  await command("linkComputerGunner",f.a,{itemId:gunner.id,weaponId:f.weapon.id});
  await assert.rejects(command("connectAtad",f.a,{itemId:f.weapon.id,connected:true,range:5}),/Free the weapon from its computer gunner/);
  await command("setIffCode",f.a,{itemId:f.find(f.a,"iff").id,code:"amber"});
  await command("setIffCode",f.b,{itemId:f.find(f.b,"iff").id,code:"amber"});
  await command("build",f.a);await command("build",f.b);
  await command("start");
  await command("orderComputerGunner",f.a,{itemId:gunner.id,person:f.p.id,targetUuid:f.target.uuid});
  const rounds=f.weapon.system.ammunition.value;
  await assert.rejects(command("computerGunnerFire",f.a,{itemId:gunner.id}),/answers the friend-or-foe identifier with the right password/);
  f.find(f.b,"iff").system.passcode="green";
  assert.match(String(await command("computerGunnerFire",f.a,{itemId:gunner.id})),/^Computer gunner fires\./);
  assert.equal(f.weapon.system.ammunition.value,rounds-1);
});
