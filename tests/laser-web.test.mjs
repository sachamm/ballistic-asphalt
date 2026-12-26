// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene} from "./support/gameplay-fixture.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {webWeapons,webCovered,bodyLaserHit} from "../module/rules/laser-web.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";

beforeEach(resetGameplay);
const add=async(actor,preset)=>{await command("preset",actor,{preset});return actor.items.at(-1);};
async function pair({source="targetingLaser",response="smoke",side="front",facing="front",guided=true,start=true}={}) {
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"||get(scope,key);
  const p=driver("Pilot"),q=driver("Defender"),a=vehicle("Emitter",p),b=vehicle("Receiver",q);
  game.actors.push(p,q,a,b);
  for(const actor of [a,b])await actor.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:8,max:8}}}]);
  const beam=await add(a,source),web=await add(b,"laserWeb"),weapon=await add(b,response);
  weapon.system.mount=facing;
  const configure=(members,side="front")=>command("configureLaserWeb",b,{itemId:web.id,side,members});
  await configure([weapon.id],side);
  let rocket,link;
  if(guided){
    rocket=await add(a,"mediumRocket");
    link=await add(a,"weaponLink");
    for(const item of [beam,rocket])await command("configureLaserGuidance",a,{itemId:item.id,guided:true});
    await command("configureLink",a,{itemId:link.id,members:[rocket.id,beam.id]});
  }
  const from=token(a,400,1200,0),to=token(b,400,800,180);
  canvas.scene=scene;
  if(start)await command("start");
  const fire=(extra={})=>command("attack",a,{itemId:link?.id??beam.id,tokenUuid:from.uuid,targetUuid:to.uuid,person:p.id,side:"front",modifier:4,...extra,...(link?{aimedWeaponId:beam.id}:{})});
  return {a,b,p,q,beam,web,weapon,rocket,configure,fire};
}

test("the p. 86 sensor is assigned to armor and installed responses between encounters",async()=>{
  const {web,b,weapon,configure}=await pair({start:false});
  assert.deepEqual([web.system.cost,web.system.weight,web.system.spaces],[100,0,0]);
  assert.equal(PRESETS.laserWeb.flags["ballistic-asphalt"].source.page,86);
  assert.deepEqual(equipmentGateFor("laserWeb").readyActions,["configureLaserWeb"]);
  assert.deepEqual(webWeapons(b.system,b.items.contents,"front"),[weapon.id]);
  await assert.rejects(configure([web.id]),/installed response/);
  await assert.rejects(configure(["missing"]),/installed response/);
  await assert.rejects(configure([weapon.id,weapon.id]),/once each/);
  b.system.armor.left.value=0;
  await assert.rejects(configure([weapon.id],"left"),/with armor/);
  b.system.armor.left.metal=1;
  assert.equal(webCovered(b.system,"left"),true);
  await configure([weapon.id],"left");
  assert.deepEqual(webWeapons(b.system,b.items.contents,"front"),[]);
  assert.deepEqual(webWeapons(b.system,b.items.contents,"left"),[weapon.id]);
  await command("start");
  await assert.rejects(configure([]),/between encounters/);
});

test("a screen intercepts the beam before a rocket listed first in the link, without refunding it",async()=>{
  const {b,q,weapon,rocket,fire}=await pair();
  const rounds=weapon.system.ammunition.value,prior=q.system.lastFired;
  await fire();
  assert.equal(rocket.system.ammunition.value,0);
  assert.equal(weapon.system.ammunition.value,rounds);
  assert.equal(encounter().pending[0].webLight,true);
  const report=await command("next");
  assert.match(report,/Laser response:.*smoke/i);
  assert.match(report,/screen breaks guidance/);
  assert.equal(b.system.armor.front.value,20);
  assert.equal(weapon.system.ammunition.value,rounds-1);
  assert.equal(q.system.lastFired,prior);
  assert.equal(encounter().pending.length,0);
});

test("the damaging beam lands before the reply, and smoke off the beam does not save the target",async()=>{
  for(const facing of ["front","rear"]) {
    resetGameplay();
    const {b,fire,weapon}=await pair({source:"laser",facing});
    const rounds=weapon.system.ammunition.value;
    await fire();
    assert.equal(encounter().pending[0].laser,true);
    const [laser,rocket]=encounter().pending;
    const report=await command("next");
    assert.equal(weapon.system.ammunition.value,rounds-1,report);
    assert.equal(b.system.armor.front.value,20-laser.amount-(facing==="front"?0:rocket.amount),report);
  }
});

test("losing the facing destroys the sensor before its weapon can respond",async()=>{
  const {b,web,weapon,fire}=await pair({source:"laser",guided:false});
  b.system.armor.front.value=1;
  const rounds=weapon.system.ammunition.value;
  await fire();await command("next");
  assert.equal(web.system.durability.value,0);
  assert.equal(weapon.system.ammunition.value,rounds);
});

test("a web can fire a fixed gun without using the crew and stamps the weapon",async()=>{
  const {b,q,weapon,fire}=await pair({source:"laser",response:"gun",guided:false});
  const rounds=weapon.system.ammunition.value,prior=q.system.lastFired;
  await fire();
  const report=await command("next");
  assert.equal(weapon.system.ammunition.value,rounds-1,report);
  assert.equal(q.system.lastFired,prior);
  assert.ok(weapon.system.lastFired);
  assert.ok(b.system.armor.front.value<20);
});

test("a computer gunner and a direct connection to its gun produce one response",async()=>{
  const {b,weapon,configure,fire}=await pair({start:false,response:"gun",guided:false});
  const gunner=await add(b,"computerGunner");
  await command("linkComputerGunner",b,{itemId:gunner.id,weaponId:weapon.id});
  await configure([gunner.id]);
  assert.deepEqual(webWeapons(b.system,b.items.contents,"front"),[weapon.id]);
  await configure([gunner.id,weapon.id]);
  assert.deepEqual(webWeapons(b.system,b.items.contents,"front"),[weapon.id]);
  await command("start");
  const rounds=weapon.system.ammunition.value;
  await fire();await command("next");
  assert.equal(weapon.system.ammunition.value,rounds-1);
});

test("a spent weapon, an empty dispenser or a refused placement cannot break guidance",async()=>{
  for(const mode of ["spent","empty","refused"]) {
    resetGameplay();
    const {b,weapon,fire}=await pair();
    if(mode==="spent")weapon.system.lastFired=encounter().id+":"+encounter().turn;
    if(mode==="empty")weapon.system.ammunition.value=0;
    const place=scene.createEmbeddedDocuments;
    if(mode==="refused")scene.createEmbeddedDocuments=async()=>[];
    const rounds=weapon.system.ammunition.value;
    try{
      await fire();
      const report=await command("next");
      assert.doesNotMatch(report,/screen breaks guidance/);
      assert.ok(b.system.armor.front.value<20,mode);
      assert.equal(weapon.system.ammunition.value,rounds-(mode==="refused"?1:0));
    }finally{scene.createEmbeddedDocuments=place;}
  }
});

test("a designator lighting a carrier, turret or searchlight does not signal the armor underneath",async()=>{
  for(const part of ["carrier","trikeRoof","turret","searchlight"]){
    resetGameplay();
    const roof=part==="trikeRoof",side=roof?"top":"front";
    const {b,weapon,fire}=await pair({start:false,side,guided:false});
    if(roof)b.system.design.body="trikeHeavy";
    if(part==="carrier")await command("configureCarrier",b,{size:2,armor:{front:2,rear:0,left:0,right:0,top:0}});
    else await add(b,part==="searchlight"?"searchlight":"turret1");
    await command("start");
    const rounds=weapon.system.ammunition.value;
    const report=await fire({side,targetType:roof?"body":part,modifier:20});
    assert.match(report,/hit/i,part);
    assert.equal(encounter().pending.length,0,part);
    await command("next");
    assert.equal(weapon.system.ammunition.value,rounds,part);
  }
});

test("wrong facing, non-laser hits and external parts do not trigger armor sensors",async()=>{
  for(const flag of ["pod","wheelDamage","sidecar","turret","searchlight","rack","station","carrier","rider","bedBox"])
    assert.equal(bodyLaserHit({laser:true,[flag]:true}),false);
  for(const opts of [{side:"rear"},{source:"gun",guided:false}]) {
    resetGameplay();
    const {b,fire,weapon}=await pair(opts);
    const rounds=weapon.system.ammunition.value;
    await fire();await command("next");
    assert.equal(weapon.system.ammunition.value,rounds);
    assert.ok(b.system.armor.front.value<20);
  }
});
