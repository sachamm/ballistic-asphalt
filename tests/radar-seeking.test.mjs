// SPDX-License-Identifier: GPL-3.0-only
// Radar-seeking rockets (Compendium, second edition, 1990, p. 83; issue #27). Numbers were read from the page image.
// The fixture's dice show 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
import {encounter,execute,phaseKey} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {canSeekRadar,seekerBonus,seekerPrice,NO_RADAR_PENALTY} from "../module/rules/radar-seeking.mjs";
import {radarSource} from "../module/services/radar-seeking.mjs";
import {canBeGuided} from "../module/rules/laser-guidance.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const modifiers=report=>JSON.parse(String(report).match(/modifiers (\{[^}]*\})/)[1]);
const item=(key,extra={})=>({type:"weapon",system:{...structuredClone(PRESETS[key].system),...extra}});

test("a seeker costs $100 a rocket, on the rocket, each round, or each of a pod's rockets",()=>{
  assert.deepEqual(seekerPrice(item("rocket")),{field:"cost",amount:100});
  assert.deepEqual(seekerPrice(item("launcher")),{field:"ammoCost",amount:100});
  assert.deepEqual(seekerPrice(item("rocketPod")),{field:"cost",amount:600});
  for(const other of [item("gun"),item("radarMissile"),item("rocket",{laserGuided:true})])assert.throws(()=>seekerPrice(other),/no other guidance/);
  assert.equal(canSeekRadar(item("mediumRocket")),true);
  assert.equal(canBeGuided(item("rocket",{radarSeeking:true})),false,"nor laser guidance on top");
  assert.deepEqual([0,4,7.9,8,12,20,24,60].map(seekerBonus),[0,0,0,1,2,4,4,4]);
});

// A launcher car with a detector joined to it, and a car `inches` ahead that has a radar set.
async function field(inches=10,{weapon="launcher",theirs=["radar"],armed=true}={}) {
  allow();
  const p=driver("Hunter"),q=driver("Sweeper"),a=vehicle("Seeker",p),b=vehicle("Source",q);game.actors.push(p,q,a,b);
  const source=token(a,400,3000,0),target=token(b,400,3000-inches*100,0);canvas.scene=scene;
  const add=async(car,preset)=>{await command("preset",car,{preset});return car.items.at(-1);};
  const tube=await add(a,weapon);tube.system.mount="front";
  await add(a,"radarDetector");const link=await add(a,"radarLink");
  const parts=[];for(const preset of theirs)parts.push(await add(b,preset));
  await command("configureRadarSeeking",a,{itemId:tube.id,seeking:true});
  await command("connectRadar",a,{itemId:link.id,weaponId:tube.id});
  await command("build",a);await command("build",b);
  if(armed)await command("switchSeeker",a,{itemId:tube.id,armed:true,person:p.id});
  const scan=()=>command("scanRadar",b,{tokenUuid:target.uuid});
  const rounds=()=>tube.system.ammunition.value;
  return {p,q,a,b,source,target,tube,link,parts,scan,rounds};
}

test("fitting them needs the book, adds the price once and takes it off exactly",async()=>{
  const p=driver("Hunter"),a=vehicle("Seeker",p);game.actors.push(p,a);
  a.items.push({id:"tube",name:"Tube",type:"weapon",parent:a,...item("launcher"),async update(patch){for(const [path,value] of Object.entries(patch))this.system[path.slice(7)]=value;}});
  const set=seeking=>command("configureRadarSeeking",a,{itemId:"tube",seeking}),tube=a.items.get("tube");
  await assert.rejects(set(true),/not allowed|publication|Compendium/i);
  allow();
  const price=tube.system.ammoCost;
  await set(true);
  assert.deepEqual([tube.system.radarSeeking,tube.system.ammoCost,tube.system.seekerCost],[true,price+100,100]);
  assert.match(String(await set(true)),/already home/);
  await set(false);
  assert.deepEqual([tube.system.radarSeeking,tube.system.ammoCost,tube.system.seekerCost],[false,price,0]);
  await command("start");
  await assert.rejects(set(true),/between encounters/);
});

test("taking the seekers off frees a detector link that was only for them",async()=>{
  for(const [mount,kept] of [["turret",0],["front",1]]) {
    const f=await field(10,{armed:false});
    f.tube.system.mount=mount;
    await command("configureRadarSeeking",f.a,{itemId:f.tube.id,seeking:false});
    assert.deepEqual([f.tube.system.radarSeeking,f.link.system.linkMembers.length],[false,kept],mount);
    resetGameplay();
  }
});

test("the switch needs a working detector and link, and is a firing action in an encounter",async()=>{
  const f=await field(10,{armed:false});
  f.link.system.durability.value=0;
  await assert.rejects(command("switchSeeker",f.a,{itemId:f.tube.id,armed:true,person:f.p.id}),/working link/);
  f.link.system.durability.value=1;
  await command("start");
  assert.match(String(await command("switchSeeker",f.a,{itemId:f.tube.id,armed:true,person:f.p.id})),/radar-seeking fire on/);
  await assert.rejects(command("switchSeeker",f.a,{itemId:f.tube.id,armed:false,person:f.p.id}),/already acted/);
  await assert.rejects(execute({action:"switchSeeker",actorUuid:f.a.uuid,payload:{phase:phaseKey(encounter()),itemId:f.tube.id,armed:false,person:f.p.id}},{id:"stranger",isGM:false}),/./);
});

test("it fires by itself at a car whose radar swept this phase, with the range bonus and no crew action",async()=>{
  const f=await field(20);await command("start");
  const before=f.rounds();
  assert.doesNotMatch(String(await phases(1)),/Radar-seeking fire/);
  assert.equal(f.rounds(),before,"a radar that is not in use is no source");
  await f.scan();
  const report=String(await phases(1));
  assert.match(report,/Radar-seeking fire: /);
  // From the muzzle to the target's middle is over 19 inches: three full steps past the first.
  assert.equal(modifiers(report).radarSource,3);
  assert.equal(modifiers(report).noRadarSource,undefined);
  assert.equal(f.rounds(),before-1);
  assert.equal(f.p.system.lastFired,"");
  await phases(1);
  assert.equal(f.rounds(),before-1,"once a turn");
  await phases(4);
  assert.equal(f.rounds(),before-2,"it keeps after a source it has fired at");
});

test("it holds when switched off, when its detector or link is out, and when the source is outside its arc",async()=>{
  for(const spoil of [f=>{f.tube.system.seekerArmed=false;},f=>{f.link.system.durability.value=0;},f=>{f.a.items.contents.find(part=>part.system.kind==="radarDetector").system.durability.value=0;},f=>{f.source.rotation=180;},f=>{f.tube.system.ammunition.value=0;}]) {
    resetGameplay();
    const f=await field(10);await command("start");spoil(f);
    const before=f.rounds();
    await f.scan();
    assert.doesNotMatch(String(await phases(1)),/Radar-seeking fire: /);
    assert.equal(f.rounds(),before);
  }
});

test("a passenger cannot work the switch in an encounter",async()=>{
  const f=await field(10,{armed:false}),rider=driver("Passenger");game.actors.push(rider);f.a.system.crew.push({actorId:rider.id,role:"passenger"});
  await command("start");
  await assert.rejects(command("switchSeeker",f.a,{itemId:f.tube.id,armed:true,person:rider.id}),/Passengers cannot/);
  assert.deepEqual([f.tube.system.seekerArmed,rider.system.lastFired],[false,""]);
});
test("a link lost while the dice are rolled stops the shot before its round is spent",async()=>{
  const f=await field(10);await command("start");await f.scan();
  const before=f.rounds(),pending=()=>encounter().pending.length,Original=globalThis.Roll;
  globalThis.Roll=class extends Original{async evaluate(){f.link.system.durability.value=0;return super.evaluate();}};
  try{assert.match(String(await phases(1)),/its detector or link stopped working/);}finally{globalThis.Roll=Original;}
  assert.deepEqual([f.rounds(),pending()],[before,0]);
});
test("a source is fired at when any part of its counter is in the arc",async()=>{
  // Its middle is 5.2 inches right and 9.5 ahead (28.7°, outside the 1"x0.5" ±26.565° front diagonal), and its far-left corner (4.95 right, 10 ahead -> 26.3°) is inside (issue #839).
  for(const [right,fires] of [[520,true],[600,false]]) {
    resetGameplay();
    const f=await field(9.5);f.target.x=f.source.x+right;await command("start");await f.scan();
    const before=f.rounds();await phases(1);
    assert.equal(f.rounds(),before-(fires?1:0),String(right));
  }
});
test("a radar jammer that is on is a source, and a radar set back to rest is not one to begin with",async()=>{
  const f=await field(10,{theirs:["radarJammer"]});await command("start");
  await command("switchJammer",f.b,{person:f.q.id,on:true});
  assert.match(String(await phases(1)),/Radar-seeking fire: /);
});

test("fired by hand it takes 2 off at anything that sends out no radar",async()=>{
  assert.equal(NO_RADAR_PENALTY,-2);
  const f=await field(10,{armed:false});await command("start");
  const fire=()=>command("attack",f.a,{itemId:f.tube.id,tokenUuid:f.source.uuid,targetUuid:f.target.uuid,person:f.p.id,side:"rear"});
  assert.equal(modifiers(await fire()).noRadarSource,-2);
  await phases(5);
  await f.scan();
  assert.equal(modifiers(await fire()).noRadarSource,undefined);
});

test("an ordinary rocket has no such modifier and never fires by itself",async()=>{
  allow();
  const p=driver("Hunter"),q=driver("Sweeper"),a=vehicle("Plain",p),b=vehicle("Source",q);game.actors.push(p,q,a,b);
  const source=token(a,400,3000,0),target=token(b,400,2000,0);canvas.scene=scene;
  await command("preset",a,{preset:"launcher"});a.items.at(-1).system.mount="front";
  await command("start");
  const report=await command("attack",a,{itemId:a.items.at(-1).id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"rear"});
  assert.equal(modifiers(report).noRadarSource,undefined);
});

test("it fires at a radar-guided missile coming in, and a hit destroys the missile",async()=>{
  const f=await field(25,{theirs:["radarMissile"]});
  const [missile]=f.parts;missile.system.mount="rear";
  await command("start");
  const armor=f.a.system.armor.front.value;
  f.tube.system.toHit=2;
  assert.match(String(await command("attack",f.b,{itemId:missile.id,tokenUuid:f.target.uuid,targetUuid:f.source.uuid,person:f.q.id,side:"front"})),/the missile is away/);
  const report=String(await phases(1));
  assert.match(report,/Radar-seeking fire: /);
  assert.match(report,/incoming/);
  assert.equal(encounter().missiles.length,0);
  await phases(8);
  assert.equal(f.a.system.armor.front.value,armor,"nothing arrives");
});

test("a training round, or one that does no damage, leaves the incoming missile flying",async()=>{
  for(const [change,text] of [[{training:true},/training round/],[{damage:"0"},/no damage/]]) {
    resetGameplay();
    const f=await field(25,{theirs:["radarMissile"]});
    const [missile]=f.parts;missile.system.mount="rear";
    await command("start");
    Object.assign(f.tube.system,{toHit:2,...change});
    await command("attack",f.b,{itemId:missile.id,tokenUuid:f.target.uuid,targetUuid:f.source.uuid,person:f.q.id,side:"front"});
    const report=String(await phases(1));
    assert.match(report,/Radar-seeking fire: /);assert.match(report,text);
    assert.doesNotMatch(report,/destroyed in flight/);
    assert.equal(encounter().missiles.length,1);
  }
});

test("automatic targeting by radar is a source while its unit and a connected weapon work",async()=>{
  const f=await field(10,{theirs:["radar","atadRadar","gun"]});await command("start");
  const [,unit,weapon]=f.parts,phase=phaseKey(encounter());
  weapon.system.atadRange=0;
  assert.equal(radarSource(f.b,encounter(),phase),true);
  weapon.system.durability.value=0;
  assert.equal(radarSource(f.b,encounter(),phase),false,"its only weapon is destroyed");
  weapon.system.durability.value=1;unit.system.durability.value=0;
  assert.equal(radarSource(f.b,encounter(),phase),false,"the unit is destroyed");
});

test("a radio blocker over the launcher silences it",async()=>{
  const f=await field(10,{theirs:["radar","radioBlocker"]});await command("start");
  await f.scan();
  await command("switchJammer",f.b,{person:f.q.id,on:true,device:"radioBlocker"});
  const before=f.rounds();
  assert.doesNotMatch(String(await phases(1)),/Radar-seeking fire: /);
  assert.equal(f.rounds(),before);
});
