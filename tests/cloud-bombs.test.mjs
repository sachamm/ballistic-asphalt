// SPDX-License-Identifier: GPL-3.0-only
// The bursting smoke bomb (Compendium, second edition, 1990, p. 79; issue #27). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {CLOUD_BOMB_SOURCE,CLOUD_BOMB_TO_HIT,CLOUD_BOMB_FUSE,CLOUD_BOMB_DAMAGE,CLOUD_BOMB_BURST_RADIUS,isCloudBomb,cloudBombMixes,cloudBombRecord,cloudBombDue} from "../module/rules/cloud-bombs.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,scene,driver,vehicle,token,gun,documents,command} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};

test("the bomb carries its entry's numbers",()=>{
  const preset=PRESETS.cloudBomb,data=preset.system;
  assert.deepEqual(sourceOf(preset),{publication:BOOK,page:79});assert.deepEqual(CLOUD_BOMB_SOURCE,{publication:BOOK,page:79});
  assert.deepEqual([data.toHit,data.durability.max,data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight],[6,1,1000,100,1,1,0,0]);
  assert.deepEqual([data.kind,data.heavyField,data.cloudBomb,data.mount],["smoke",true,true,"rear"]);
  assert.equal(weaponDeclarationClass(data),weaponDeclarationClass(PRESETS.heavySmoke.system));
  const empty=construction({body:"luxury"}),built=construction({body:"luxury",items:[preset]});
  assert.deepEqual([built.cost-empty.cost,built.weight-empty.weight],[1000,100]);
  assert.deepEqual(Object.keys(PRESETS).filter(key=>isCloudBomb(PRESETS[key].system)),["cloudBomb"]);
  assert.deepEqual([CLOUD_BOMB_TO_HIT,CLOUD_BOMB_FUSE,CLOUD_BOMB_DAMAGE,CLOUD_BOMB_BURST_RADIUS],[6,2,"2d6",2]);
});

test("the charge mixes on 6 or more, and the cloud bursts at the end of the second phase after it is laid",()=>{
  assert.deepEqual([5,6,12].map(cloudBombMixes),[false,true,true]);
  const laid={id:"e1",turn:1,phase:4},record=cloudBombRecord(laid);
  assert.deepEqual(record,{cloudBomb:{encounter:"e1",bursts:5}});
  const due=(turn,phase,id="e1")=>cloudBombDue(record,{id,turn,phase});
  assert.deepEqual([due(1,4),due(1,5),due(2,1),due(2,2),due(2,1,"e2")],[false,false,true,true,false]);
  assert.equal(cloudBombDue({kind:"smoke"},{id:"e1",turn:3,phase:1}),false,"plain smoke never bursts");
});

// Car A (x 0-50, y 400-500 px; 100 px an inch) drops the bomb: its cloud is 1 by 2 inches behind it (x -25 to 75,
// y 500 to 700). Car B sits in the cloud, one walker stands in it, one stands 1.5 inches from its centre.
async function laid(mix,prepare=()=>{}) {
  allow();
  const p=driver("Pilot"),q=driver("Other pilot"),inside=driver("Walker in"),near=driver("Walker near"),far=driver("Walker far"),a=vehicle("A",p),b=vehicle("B",q);
  for(const walker of [inside,near,far]){walker.system.pedestrian={pace:"stationary"};walker.system.bodyArmor={value:20,max:20};}
  game.actors.push(p,q,inside,near,far,a,b);
  const t=token(a,0,400,0);token(b,30,620,0);token(inside,-10,520,0);token(near,-140,600,0);token(far,400,600,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"cloudBomb"});const item=a.items.at(-1);
  await prepare({b});
  await command("start");
  const Original=globalThis.Roll;
  globalThis.Roll=class extends Original{async evaluate(){await super.evaluate();if(this.formula==="2d6"&&mix!==undefined){this.total=mix;mix=undefined;}return this;}};
  let report;try{report=String(await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id}));}finally{globalThis.Roll=Original;}
  const armor=actor=>Object.values(actor.system.armor).map(face=>face.value);
  return {a,b,item,report,flag:()=>scene.drawings.at(-1).getFlag("ballistic-asphalt","hazard"),state:()=>({b:armor(b),tires:b.system.tires.map(tire=>tire.value),people:[inside,near,far].map(walker=>walker.system.bodyArmor.value)}),next:async()=>String(await command("next"))};
}

test("in play a bomb whose charge mixes bursts two phases later: two dice in the cloud, one die near it",async()=>{
  const f=await laid(6),before=f.state();
  assert.match(f.report,/2d6 6 vs 6: the charge mixes and the cloud bursts at the end of the second phase from now/);
  assert.equal(f.flag().kind,"smoke");assert.deepEqual(f.flag().cloudBomb,{encounter:encounter().id,bursts:2});
  assert.equal(f.item.system.ammunition.value,0);
  assert.doesNotMatch(await f.next(),/bursts/);assert.doesNotMatch(await f.next(),/bursts/);
  assert.deepEqual(f.state(),before,"nothing yet");
  const report=await f.next();
  assert.match(report,/A smoke cloud bursts/);assert.match(report,/Walker in: in the cloud, 2d6/);assert.match(report,/Walker near: near it, 1d6/);assert.doesNotMatch(report,/Walker far/);
  await f.next();await f.next();
  const after=f.state();
  // Each die shows 3: 6 to each armor facing and each tire of the car in the cloud, 6 and 3 to the walkers.
  assert.deepEqual(after.b,before.b.map(value=>Math.max(0,value-6)));
  assert.deepEqual(after.tires,before.tires.map(value=>Math.max(0,value-6)));
  assert.deepEqual(after.people,[before.people[0]-6,before.people[1]-3,before.people[2]]);
  // The fight's record credits whoever dropped it (issue #590).
  const struck=name=>[...encounter().fight.now.vehicles,...encounter().fight.now.people].find(entry=>entry.name===name).foe?.vehicle??null;
  assert.deepEqual(["B","Walker in","Walker near","Walker far"].map(struck),[f.a.uuid,f.a.uuid,f.a.uuid,null]);
  assert.equal(f.flag().kind,"smoke","the smoke stays");
  for(let i=0;i<5;i++)assert.doesNotMatch(await f.next(),/bursts/,"it bursts once");
  assert.deepEqual(f.state(),after);
});

test("in play a bomb whose charge does not mix is plain smoke",async()=>{
  const f=await laid(5),before=f.state();
  assert.match(f.report,/2d6 5 vs 6: the charge does not mix; the cloud is plain smoke/);
  assert.equal(f.flag().kind,"smoke");assert.equal(f.flag().cloudBomb,undefined);
  for(let i=0;i<6;i++)assert.doesNotMatch(await f.next(),/bursts/);
  assert.deepEqual(f.state(),before);
});

test("in play a car beaten by the burst is the layer's, and one that survives it goes to the hit that lands after",async()=>{
  for(const beaten of [true,false]) {
    resetGameplay();let shooter,weapon,source;
    const f=await laid(6,async({b})=>{
      // With no armor left, the burst reaches the driver.
      if(beaten)for(const face of Object.values(b.system.armor))face.value=0;
      const r=driver("Gunner");shooter=vehicle("C",r);game.actors.push(r,shooter);weapon=await gun(shooter);await command("build",shooter);source=token(shooter,30,1100,0);
    });
    await f.next();await f.next();
    await command("attack",shooter,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:[...documents.values()].find(row=>row.documentName==="Token"&&row.actor===f.b).uuid,targetType:"body",modifier:9});
    assert.equal(encounter().pending.length,1);
    assert.match(await f.next(),/A smoke cloud bursts/);
    const row=encounter().fight.now.vehicles.find(entry=>entry.key===f.b.uuid);
    if(beaten)assert.equal(row.out.by.vehicle,f.a.uuid);else {assert.equal(row.out,null);assert.equal(row.foe.vehicle,shooter.uuid);}
  }
});
