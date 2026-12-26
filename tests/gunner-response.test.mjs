// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,gun,command,resetGameplay,owner,gmNotices} from "./support/gameplay-fixture.mjs";
import {execute,encounter} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {incomingFire,respondingGunners} from "../module/rules/gunner-response.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";

beforeEach(()=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
});
const program={route:"Straight to the water tower",cruise:35,turning:10,passing:40,positionFix:true};
async function preset(car,preset) {
  await command("preset",car,{preset});
  return car.items.at(-1);
}
async function equip(car,weapon) {
  for(const key of ["autopilot","navigationUnit","mapCard","radar"])await preset(car,key);
  const gunner=await preset(car,"computerGunner"),link=await preset(car,"gunnerResponse");
  await command("linkComputerGunner",car,{itemId:gunner.id,weaponId:weapon.id});
  const connect=gunnerId=>command("connectGunnerResponse",car,{itemId:link.id,gunnerId});
  await connect(gunner.id);
  return {gunner,link,connect};
}
async function road({start=true,both=false,friends=false}={}) {
  const p=driver("One"),q=driver("Two"),a=vehicle("Attacker",p),b=vehicle("Defender",q);
  game.actors.push(p,a,q,b);
  const source=token(a,400,1200,0),target=token(b,400,800,180);
  canvas.scene=scene;
  const first=await gun(a),reply=await gun(b),response=await equip(b,reply);
  if(both){await gun(a);await equip(a,a.items.at(-1));}
  if(friends)for(const car of [a,b])(await preset(car,"iff")).system.passcode="road";
  if(start) {
    for(const car of [a,b])await command("build",car);
    await command("programAutopilot",b,program);
    if(both)await command("programAutopilot",a,program);
    await command("start");
  }
  const attack=()=>command("attack",a,{person:p.id,itemId:first.id,tokenUuid:source.uuid,targetUuid:target.uuid,targetType:"body"});
  return {a,b,p,q,source,target,first,reply,attack,...response};
}

test("the $500 link names one armed computer, can be disconnected and never adds to the gunner price",async()=>{
  const {b,gunner,link,connect,reply}=await road({start:false});
  assert.deepEqual(equipmentGateFor("gunnerResponse").readyActions,["connectGunnerResponse"]);
  assert.equal(PRESETS.gunnerResponse.system.cost,500);
  assert.equal(gunner.system.cost,6050);
  assert.deepEqual(link.system.linkMembers,[gunner.id]);
  assert.deepEqual(respondingGunners(b.items.contents),[gunner]);
  await assert.rejects(connect(reply.id),/computer gunner/);
  const spare=await preset(b,"gunnerResponse");
  await assert.rejects(command("connectGunnerResponse",b,{itemId:spare.id,gunnerId:gunner.id}),/already has/);
  await connect("");
  assert.deepEqual(link.system.linkMembers,[]);
  link.update=async()=>undefined;
  await assert.rejects(connect(gunner.id),/not confirmed/);
  await assert.rejects(execute({action:"connectGunnerResponse",actorUuid:b.uuid,payload:{itemId:link.id,gunnerId:gunner.id}},{...owner,id:"observer"}),/own/i);
});

test("a committed miss still draws one immediate shot and leaves the crew action and standing order alone",async()=>{
  const {a,b,q,attack,first,reply,gunner,source,connect}=await road();
  first.system.toHit=12;
  await command("orderComputerGunner",b,{itemId:gunner.id,person:q.id,targetUuid:source.uuid});
  const previous=structuredClone(b.system.turnState.gunnerOrders);
  await assert.rejects(connect(""),/between encounters/);
  const report=String(await attack());
  assert.match(report,/Defender return fire/);
  assert.equal(first.system.ammunition.value,19);
  assert.equal(reply.system.ammunition.value,19);
  assert.equal(q.system.lastFired,"");
  assert.deepEqual(b.system.turnState.gunnerOrders,previous);
  assert.ok(encounter().pending.every(hit=>hit.actorUuid===a.uuid));
  await assert.rejects(command("computerGunnerFire",b,{itemId:gunner.id}),/have fired/);
});

test("a pair of armed autopilots does not trade recursive replies, and both hits enter the phase queue",async()=>{
  const {a,b,attack,first,reply}=await road({both:true});
  first.system.toHit=reply.system.toHit=2;
  const report=String(await attack());
  assert.equal(report.match(/return fire/g)?.length,1,report);
  assert.deepEqual(encounter().pending.map(hit=>hit.actorUuid),[b.uuid,a.uuid]);
  assert.equal(a.items.contents.filter(item=>item.type==="weapon")[1].system.ammunition.value,20);
  assert.ok(!b.system.turnState.gunnerOrders);
});

for(const [why,change] of [
  ["a disconnected controller",f=>f.b.system.autopilot.engaged=false],
  ["a destroyed link",f=>f.link.system.durability.value=0],
  ["a stowed link",f=>f.link.system.location="cargo"],
  ["a failed navigator",f=>f.b.items.contents.find(item=>item.system.kind==="navigationUnit").system.durability.value=0],
  ["a destroyed gunner",f=>f.gunner.system.durability.value=0],
  ["a weapon outside its arc",f=>f.reply.system.mount="rear"],
  ["a matching friend identifier",()=>{}]
])test(why+" prevents return fire without cancelling the incoming shot",async()=>{
  const f=await road({friends:why.includes("friend")});
  change(f);
  assert.doesNotMatch(String(await f.attack()),/return fire/);
  assert.equal(f.first.system.ammunition.value,19);
  assert.equal(f.reply.system.ammunition.value,20);
});

test("a guided missile draws fire on launch, before it reaches the defender",async()=>{
  const {a,b,p,source,target,reply}=await road({start:false});
  const weapon=await preset(a,"radarMissile");
  weapon.system.mount="front";
  for(const car of [a,b])await command("build",car);
  await command("programAutopilot",b,program);
  await command("start");
  const report=String(await command("attack",a,{person:p.id,itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,targetType:"body"}));
  assert.match(report,/the missile is away/);
  assert.equal(encounter().missiles.length,1);
  assert.match(report,/Defender return fire/);
  assert.equal(reply.system.ammunition.value,19);
});

test("a rejected attack cannot trigger an answer or consume a defender's shot",async()=>{
  const {first,reply,attack}=await road();
  first.system.ammunition.value=0;
  await assert.rejects(attack(),/empty/);
  assert.equal(reply.system.ammunition.value,20);
});

test("split lines count each targeted counter once and ignore ground, self and a missile already in flight",()=>{
  const source={uuid:"a",actor:{uuid:"one",type:"vehicle"}},target={uuid:"b",actor:{uuid:"two",type:"vehicle"}},other={uuid:"c",actor:{uuid:"three",type:"vehicle"}};
  const shot={source,target,type:"aimed"};
  assert.deepEqual(incomingFire([{shot:{salvoShots:[{shot},{shot:{...shot,target:other}}]}},{shot}]).map(pair=>pair.defender.uuid),["b","c"]);
  for(const patch of [{source:{actor:{type:"driver"}}},{ground:true},{target:source},{missile:{id:"flight"}},{type:"drop"}])
    assert.deepEqual(incomingFire([{shot:{...shot,...patch}}]),[]);
});

test("a cancelled incoming expenditure does not trigger a reply",async()=>{
  const {a,first,reply,attack}=await road();
  const update=a.update;
  a.update=async function(patch,...args){
    if(patch.items)return undefined;
    return update.call(this,patch,...args);
  };
  await assert.rejects(attack(),/cancelled/);
  assert.equal(first.system.ammunition.value,20);
  assert.equal(reply.system.ammunition.value,20);
});

test("losing the response link during the return roll saves only the original attack",async()=>{
  const {first,reply,attack,link}=await road();
  const Dice=globalThis.Roll;
  globalThis.Roll=class extends Dice{async evaluate(){
    await super.evaluate();
    if(first.system.ammunition.value===19)link.system.durability.value=0;
    return this;
  }};
  const notices=gmNotices();
  try{
    assert.doesNotMatch(String(await attack()),/return fire|connection or its firing conditions changed/);
    assert.match(JSON.stringify(notices),/connection or its firing conditions changed/);
  }
  finally{globalThis.Roll=Dice;}
  assert.equal(first.system.ammunition.value,19);
  assert.equal(reply.system.ammunition.value,20);
});

test("a cancelled response keeps the original attack and reports the refusal only to the GM",async()=>{
  const {b,first,reply,attack}=await road();
  const notices=gmNotices(),warn=console.warn,update=b.update;
  b.update=async function(patch,...args){
    if(patch.items)throw new Error("private test reason");
    return update.call(this,patch,...args);
  };
  console.warn=()=>{};
  try{assert.doesNotMatch(String(await attack()),/private test reason/);}
  finally{console.warn=warn;}
  assert.ok(notices.length);
  assert.equal(first.system.ammunition.value,19);
  assert.equal(reply.system.ammunition.value,20);
});
