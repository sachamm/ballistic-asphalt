// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {driver,vehicle,token,scene,command,resetGameplay,saved,observer,RegionDocument,mergePath,owner,gmNotices} from "./support/gameplay-fixture.mjs";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {bombRoll,bombGroup,liveBomb} from "../module/rules/ramming-bomb.mjs";
import {itemUpdateRefusal} from "../module/rules/record-locks.mjs";

beforeEach(()=>{
  resetGameplay();canvas.scene=scene;
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
});

test("one pool supplies all the distance bands through the outer edge",()=>{
  const one=bombRoll(1,[6,5,4,3]),three=bombRoll(3,Array(12).fill(1));
  assert.deepEqual([0,0.25,0.251,0.5,0.501,1,1.01,2,2.01].map(d=>one(d).amount),[18,18,11,11,6,6,6,6,0]);
  assert.deepEqual([0,0.5,1,2,4,6,6.01].map(d=>three(d).amount),[12,6,3,2,1,1,0]);
  assert.throws(()=>bombRoll(1,[1,1,1]),/complete/);
  assert.throws(()=>bombRoll(1,[1,2,3,7]),/complete/);
});

async function setup({count=1,bumper=false,side="front"}={}) {
  const p=driver("One"),q=driver("Two"),a=vehicle("Rammer",p),b=vehicle("Other",q);
  game.actors.push(p,q,a,b);
  const source=token(a,400,450,side==="rear"?180:0),target=token(b,400,bumper?380:300,bumper?90:0);
  const units=[];
  for(let n=0;n<count;n++) {
    await command("preset",a,{preset:"rammingBomb"});
    units.push(a.items.at(-1));
  }
  const ids=units.map(i=>i.id);
  let trigger;
  if(bumper) {
    await command("preset",a,{preset:"bumperTrigger"});
    trigger=a.items.at(-1);
    await command("connectBumper",a,{itemId:trigger.id,side,members:ids});
  }
  for(const car of [a,b])await command("build",car);
  await command("start");
  const payload={tokenUuid:source.uuid,ids,person:p.id};
  const fire=()=>command("detonateBomb",a,payload);
  return {a,b,p,source,target,fire,payload,units,trigger};
}

test("full damage to carrier and target, one crew action, single use after a repair",async()=>{
  const {a,b,p,fire,units}=await setup({count:2});
  const initial=a.system.armor.front.value;
  assert.ok(itemUpdateRefusal(units[0],{"system.bombSpent":true},owner));
  assert.match(await fire(),/2 BP/);
  assert.deepEqual(saved.pending.map(h=>[h.actorUuid,h.side,h.amount]),[[a.uuid,"front",24],[b.uuid,"rear",12]]);
  assert.ok(p.system.lastFired);
  assert.equal(a.system.armor.front.value,initial);
  assert.ok(units.every(u=>u.system.bombSpent&&u.system.durability.value===0));
  units[0].system.durability.value=2;
  assert.equal(liveBomb(units[0]),false);
  await assert.rejects(fire(),/already acted/);
  await command("next");
  assert.equal(saved.pending.length,0);
  assert.ok(a.system.armor.front.value<initial);
});

test("an airborne blast reaches another aircraft at its height but misses a ground vehicle",async()=>{
  const {a,b,fire}=await setup();
  const other=vehicle("Aircraft",driver("Pilot"));
  game.actors.push(other);
  token(other,510,320,0);
  for(const car of [a,other])car.system.turnState.heli={airborne:true,altitude:10};
  await fire();
  assert.deepEqual(saved.pending.map(h=>h.actorUuid),[a.uuid,other.uuid]);
  assert.ok(!saved.pending.some(h=>h.actorUuid===b.uuid));
});

test("a high airborne blast does not breach a low building",async()=>{
  const {a,fire}=await setup();
  a.system.turnState.heli={airborne:true,altitude:10};
  const region=garage(5,5);
  await fire();
  assert.equal(region.flags["ballistic-asphalt"].terrain.breaches.length,0);
});

for(const [bottom,top,onLevel,expected] of [
  [120,200,true,4], [152,200,true,4], [181,200,true,0], [120,200,false,0]
])test("airborne wall reach "+bottom+" to "+top+" feet on "+(onLevel?"same":"other")+" level",async()=>{
  const {a,fire}=await setup();
  a.system.turnState.heli={airborne:true,altitude:10};
  const region=garage(5,5);
  region.source.elevation={bottom,top};
  region.includedInLevel=()=>onLevel;
  await fire();
  assert.equal(region.flags["ballistic-asphalt"].terrain.breaches.length,expected);
});

test("a blast beside the rear half of a bus strikes the corresponding side armor",async()=>{
  const {b,target,fire}=await setup();
  b.system.design.body="bus30";
  await target.update({height:2,x:450,y:260});
  await fire();
  assert.equal(saved.pending.find(h=>h.actorUuid===b.uuid)?.side,"leftBack");
});

test("a front charge hits the carrier but its body screens the car behind it",async()=>{
  const {a,target,fire}=await setup();
  await target.update({y:560});
  await fire();
  assert.deepEqual(saved.pending.map(h=>[h.actorUuid,h.amount]),[[a.uuid,12]]);
});

test("ownership, stale phase, movement, duplicate selection, cargo and damage are checked before spending",async()=>{
  const {a,p,payload,fire,units}=await setup();
  const unit=units[0];
  await assert.rejects(execute({actorUuid:a.uuid,action:"detonateBomb",payload:{...payload,phase:phaseKey(saved)}},observer),/own/i);
  await assert.rejects(command("detonateBomb",a,{...payload,phase:"old"}),/phase/);
  a.system.speed=50;
  await assert.rejects(fire(),/move/i);
  a.system.speed=0;
  assert.throws(()=>bombGroup(units,[unit.id,unit.id]),/once/);
  unit.system.location="cargo";
  await assert.rejects(fire(),/unused/);
  unit.system.location="equipment";unit.system.durability.value=0;
  await assert.rejects(fire(),/unused/);
  assert.ok(!p.system.lastFired);
  assert.equal(saved.pending.length,0);
});

test("a failed charge update refunds the crew action and queues no hit",async()=>{
  const {a,p,fire,units}=await setup();
  a.updateEmbeddedDocuments=async()=>undefined;
  await assert.rejects(fire(),/cancelled/);
  assert.equal(saved.pending.length,0);
  assert.ok(!p.system.lastFired);
  assert.ok(liveBomb(units[0]));
});

test("a cancelled detonation suppresses unreadable building alerts",async()=>{
  const {a,fire}=await setup();
  const notices=gmNotices();
  garage(5,5).source.shapes=[];
  a.updateEmbeddedDocuments=async()=>undefined;
  await assert.rejects(fire(),/cancelled/);
  assert.ok(!notices.some(line=>line.includes("unreadable building")));
});

for(const field of ["system.bombSpent","system.durability.value"])test("a partial save of only "+field+" is undone",async()=>{
  const {a,p,fire,units}=await setup();
  const write=a.updateEmbeddedDocuments.bind(a);
  a.updateEmbeddedDocuments=(type,[change])=>write(type,[{_id:change._id,[field]:change[field]}]);
  await assert.rejects(fire(),/cancelled/);
  assert.ok(liveBomb(units[0]));
  assert.equal(units[0].system.durability.value,2);
  assert.ok(!p.system.lastFired);
  assert.equal(saved.pending.length,0);
});

for(const destroyed of [true,false])test("recheck "+(destroyed?"carrier":"crew")+" after rolling",async()=>{
  const {a,p,fire,units}=await setup();
  const Roll=globalThis.Roll;
  globalThis.Roll=class extends Roll {
    async evaluate(){
      if(destroyed)a.system.destroyed=true;
      else p.system.lastFired=saved.id+":"+saved.turn;
      return super.evaluate();
    }
  };
  try {
    await assert.rejects(fire(),destroyed?/still in play/:/already acted/);
    assert.ok(liveBomb(units[0]));
    assert.equal(saved.pending.length,0);
  } finally {globalThis.Roll=Roll;}
});

test("a partial group write restores the original charge and crew action",async()=>{
  const {a,p,fire,units}=await setup({count:2});
  units[0].system.durability.value=1;
  const write=a.updateEmbeddedDocuments.bind(a);
  a.updateEmbeddedDocuments=(type,updates)=>write(type,updates.slice(0,1));
  await assert.rejects(fire(),/cancelled/);
  assert.deepEqual(units.map(u=>u.system.durability.value),[1,2]);
  assert.ok(units.every(liveBomb));
  assert.ok(!p.system.lastFired);
  assert.equal(saved.pending.length,0);
});

test("an exposed pedestrian takes the full band while a sheltered pedestrian is skipped",async()=>{
  const {fire}=await setup();
  const walker=driver("Walker"),hidden=driver("Hidden");
  for(const person of [walker,hidden]) {
    game.actors.push(person);
    person.system.onFoot=true;
    token(person,440,400,0);
  }
  hidden.system.pedestrian={cover:"safe"};
  await fire();
  const hits=saved.pending.filter(h=>h.personalBurst);
  assert.deepEqual(hits.map(h=>[h.actorUuid,h.amount]),[[walker.uuid,6]]);
});

test("a spent unit can remain on an installed link but cannot be newly wired",async()=>{
  const {a,fire,units,trigger}=await setup({bumper:true});
  await fire();
  await command("next");
  await command("end");
  await command("build",a);
  await assert.rejects(command("connectBumper",a,{itemId:trigger.id,side:"rear",members:[units[0].id]}),/Rewire/);
  await command("start");
  saved.turn=2;
  await assert.rejects(command("switchBumper",a,{itemId:trigger.id,armed:true}),/No usable connection/);
});

test("a cycle carrying a charge exposes its rider to the closest band",async()=>{
  const {a,p,fire}=await setup();
  a.system.design.body="cycleMedium";
  p.system.seatedVehicle=a.uuid;p.system.onFoot=false;
  await fire();
  assert.deepEqual(saved.pending.filter(h=>h.rider===a.uuid).map(h=>[h.actorUuid,h.amount]),[[p.uuid,12]]);
});

test("a refused bumper spend leaves the bomb intact and resolves the collision",async()=>{
  const {a,b,source,target,units,trigger}=await setup({bumper:true});
  await command("switchBumper",a,{itemId:trigger.id,armed:true});
  a.system.speed=40;b.system.speed=20;a.system.handling=b.system.handling=6;
  const notices=gmNotices(),write=a.updateEmbeddedDocuments.bind(a);
  a.updateEmbeddedDocuments=(type,updates)=>updates.some(change=>change["system.bombSpent"])?undefined:write(type,updates);
  const report=await command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"auto",sideA:"auto",sideB:"auto"});
  assert.match(report,/check the bumper trigger with the GM/);
  assert.ok(notices.some(line=>line.includes("Check the ramming bomb charge")));
  assert.ok(!units[0].system.bombSpent);
  assert.equal(saved.pending.length,0);
});

for(const side of ["front","rear"])test("an armed "+side+" bumper detonates on contact before collision damage",async()=>{
  const {a,b,source,target,units,trigger}=await setup({bumper:true,side});
  assert.ok(itemUpdateRefusal(trigger,{"system.triggerArmed":true},owner));
  await command("switchBumper",a,{itemId:trigger.id,armed:true});
  a.system.speed=side==="rear"?-20:40;b.system.speed=20;a.system.handling=b.system.handling=6;
  const report=await command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"auto",sideA:"auto",sideB:"auto"});
  assert.match(report,/Bumper trigger: .*ramming bomb/);
  assert.equal(units[0].system.bombSpent,true);
  assert.equal(saved.pending.length,0);
});

function garage(dp,collapseAt) {
  const region=new RegionDocument();
  Object.assign(region,{documentName:"Region",name:"Garage"});
  Object.assign(region.source,{name:region.name,shapes:[{type:"rectangle",x:300,y:220,width:250,height:200}],
    flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",wall:"heavy",heightFeet:10,dp,collapseAt,breaches:[]}}}});
  region.update=async patch=>{for(const [path,value] of Object.entries(patch))mergePath(region.source,path,value);return region;};
  scene.regions.push(region);return region;
}

test("an unreadable building is flagged for the GM without cancelling the blast",async()=>{
  const {fire,units}=await setup();
  const notices=gmNotices(),region=garage(5,5);
  region.source.shapes=[];
  await fire();
  assert.equal(units[0].system.bombSpent,true);
  assert.equal(saved.pending.length,2);
  assert.ok(notices.some(message=>message.includes("Garage: unreadable building footprint")));
});

test("a refused breach leaves the building intact and still queues the committed blast",async()=>{
  const {a,fire,units}=await setup();
  const notices=gmNotices(),region=garage(5,5);
  region.update=async()=>undefined;
  const report=await fire();
  assert.equal(units[0].system.bombSpent,true);
  assert.deepEqual(saved.pending.map(h=>h.actorUuid),[a.uuid]);
  assert.equal(region.flags["ballistic-asphalt"].terrain.breaches.length,0);
  assert.ok(notices.some(message=>message.includes("Check 4 wall sections")));
  assert.match(report,/GM checks a building/);
});

test("quarter-inch tests use the intact building for cover, with each successful opening saved",async()=>{
  const {a,b,fire}=await setup();
  const region=garage(5,5);
  const report=await fire();
  assert.match(report,/opened in 4 quarter-inch sections/);
  const cuts=region.flags["ballistic-asphalt"].terrain.breaches;
  assert.equal(cuts.length,4);
  assert.ok(cuts.every(c=>c.width===25&&c.run===2));
  assert.deepEqual(saved.pending.map(h=>h.actorUuid),[a.uuid]);
  assert.ok(!saved.pending.some(h=>h.actorUuid===b.uuid));
});

test("enough openings collapse the building and queue the roof hit for the sheltered car",async()=>{
  const {b,fire}=await setup();
  const region=garage(3,3);
  const report=await fire();
  assert.match(report,/Garage collapsed, 12 of 12/);
  assert.equal(region.flags["ballistic-asphalt"].terrain.kind,"rubble");
  assert.deepEqual(saved.pending.filter(h=>h.actorUuid===b.uuid).map(h=>h.cause),["building collapse"]);
});
