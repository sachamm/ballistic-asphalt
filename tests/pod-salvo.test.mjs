// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {command,resetGameplay,scene,driver,vehicle,token,saved,observer,owner,documents} from "./support/gameplay-fixture.mjs";
import {execute,phaseKey,encounter} from "../module/services/gameplay.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";

beforeEach(resetGameplay);

async function range({guided=false,sponson=false,turret=false,building=false,guide="targetingLaser",screens=[],walker=false}={}) {
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
  const p=driver("Gunner"),q=driver("Pilot"),r=driver("Rival");
  const a=vehicle("Shooter",p),b=vehicle("First",q),c=vehicle("Second",r);
  game.actors.push(p,q,r,a,b,c);
  const source=token(a,400,1200,0),first=token(b,400,800,180),second=token(c,540,800,180);
  canvas.scene=scene;
  const add=async preset=>{await command("preset",a,{preset});return a.items.at(-1);};
  const pod=await add("variablePod");
  let link,laser;
  if(guided) {
    await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);
    laser=await add(guide);link=await add("weaponLink");
    for(const item of [laser,pod])await command("configureLaserGuidance",a,{itemId:item.id,guided:true});
    await command("configureLink",a,{itemId:link.id,members:[pod.id,laser.id]});
  }
  if(sponson) {
    a.system.design.body="van";
    game.settings.get=(scope,key)=>key===publicationSettingKey("catalog-from-hell-1992")||key===publicationSettingKey("compendium-2e-1990")||get(scope,key);
    const mount=await add("sponson3");
    mount.system.mount=pod.system.mount="left";
    pod.system.sponson=true;
  }
  if(turret){await add("turret3");pod.system.mount="turret";}
  const bystander=walker?driver("Bystander"):null;
  if(bystander) {
    bystander.system.pedestrian={pace:"stationary"};
    game.actors.push(bystander);
    token(bystander,680,850,0);
  }
  const dispensers=[];
  for(const [target,mount="front"] of screens) {
    const car=target==="first"?b:c;
    await command("preset",car,{preset:"laserWeb"});
    const web=car.items.at(-1);
    await command("preset",car,{preset:"smoke"});
    const dispenser=car.items.at(-1);
    dispenser.system.mount=mount;
    await command("configureLaserWeb",car,{itemId:web.id,side:"front",members:[dispenser.id]});
    dispensers.push(dispenser);
  }
  if(building)await command("setBuildingScenario",null,{enabled:true});
  await command("start");
  const payload={itemId:link?.id??pod.id,aimedWeaponId:laser?.id,tokenUuid:source.uuid,person:p.id,targetUuid:first.uuid,side:"front",
    salvo:2,salvoTargets:[{targetUuid:second.uuid,count:2}],modifier:10};
  const fire=(extra={},user=owner)=>execute({action:"attack",actorUuid:a.uuid,payload:{phase:phaseKey(encounter()),...payload,...extra}},user);
  return {a,b,c,p,pod,source,first,second,fire,laser,dispensers,bystander};
}

test("ordered groups spend one feed once and queue each rocket against its own target",async()=>{
  const {pod,p,first,second,b,c,fire}=await range();
  pod.system.magazines=[{id:"spare",ammunition:{value:6,max:30}}];
  pod.system.selectedMagazine="spare";
  const report=await fire({salvoTargets:[{targetUuid:second.uuid,count:3},{targetUuid:first.uuid,count:1}]});
  assert.deepEqual([...report.matchAll(/salvo (-\d)/g)].map(match=>+match[1]),[-1,-2,-3,-4,-5]);
  assert.match(report,/First: .*Second: .*First: /);
  assert.deepEqual(saved.pending.map(hit=>hit.actorUuid),[b,b,c,c,c,b].map(actor=>actor.uuid));
  assert.equal(new Set(saved.pending.map(hit=>hit.queueId)).size,6);
  assert.deepEqual([pod.system.ammunition.value,pod.system.magazines[0].ammunition.value],[30,0]);
  assert.equal(p.system.lastFired,`${saved.id}:1`);
  await assert.rejects(fire(),/already fired/);
  assert.equal(saved.pending.length,6);
});

test("both vehicles are recorded as attacked even if the entire salvo misses",async()=>{
  const {a,b,c,fire}=await range();
  await fire({modifier:-10});
  assert.equal(saved.pending.length,0);
  assert.deepEqual(saved.fight.now.attacks.map(({from,to})=>[from,to]),[[a.uuid,b.uuid],[a.uuid,c.uuid]]);
});

test("malformed counts, unavailable targets, obstruction, ownership and total feed shortage refuse before dice",async()=>{
  const {p,pod,first,second,source,fire}=await range();
  const Base=Roll;
  globalThis.Roll=class extends Base{async evaluate(){assert.fail("unexpected roll");}};
  await assert.rejects(fire({},observer),/owner|permission|own/i);
  for(const count of [0,-1,1.5,5,"1",null])await assert.rejects(fire({salvoTargets:[{targetUuid:second.uuid,count}]}),/Rockets must/);
  for(const targetUuid of [source.uuid,"Scene.scene.Token.GONE"])await assert.rejects(fire({salvoTargets:[{targetUuid,count:1}]}),/visible target/);
  second.hidden=true;await assert.rejects(fire(),/visible target/);second.hidden=false;
  pod.system.magazines=[{id:"short",ammunition:{value:3,max:30}}];pod.system.selectedMagazine="short";
  await assert.rejects(fire(),/Too few rounds/);
  pod.system.selectedMagazine="";
  second.x=first.x;second.y=400;
  await assert.rejects(fire(),/block|in the way|interven/i);
  assert.deepEqual([p.system.lastFired,pod.system.ammunition.value,saved.pending.length],["",30,0]);
});

test("a side turret needs one common firing arc before a salvo can debit its feed",async()=>{
  const {first,second,fire,pod,p}=await range({sponson:true});
  first.x=second.x=300;
  second.y=1600;
  await assert.rejects(fire(),/one firing arc/);
  assert.deepEqual([p.system.lastFired,pod.system.ammunition.value,saved.pending.length],["",30,0]);
  first.x=second.x=0;first.y=1100;second.y=1300;
  await fire();
  assert.equal(pod.system.ammunition.value,26);
});

test("a turret can traverse but cannot split across different arcs",async()=>{
  const {second,first,fire}=await range({turret:true});
  second.x=800;second.y=1200;
  await assert.rejects(fire(),/one firing arc/);
  first.x=800;first.y=1050;
  await fire();
  assert.equal(saved.pending.length,4);
});

test("a later target lost during rolling invalidates the full plan before the crew stamp",async()=>{
  const {p,pod,second,fire}=await range(),Base=Roll;
  globalThis.Roll=class extends Base{async evaluate(){documents.delete(second.uuid);return super.evaluate();}};
  await assert.rejects(fire(),/visible target|changed/);
  assert.deepEqual([p.system.lastFired,pod.system.ammunition.value,saved.pending.length],["",30,0]);
});

test("a miss at the second declared target keeps its place when it reaches the car behind",async()=>{
  const {first,second,fire,pod}=await range({building:true});
  first.x=250;second.x=400;
  const driver3=driver("Third pilot"),third=vehicle("Third",driver3);
  game.actors.push(driver3,third);token(third,400,400,0);
  const report=await fire({carryMiss:true,modifier:0,salvoTargets:[{targetUuid:second.uuid,count:1}]});
  assert.match(report,/carries on to Third: 2d6 6, salvo -2/);
  assert.equal(pod.system.ammunition.value,27);
});

test("the laser aims for each guided rocket with a growing penalty, guidance itself stays unmodified",async()=>{
  const {b,c,fire,pod,laser}=await range({guided:true});
  const report=await fire({modifier:0});
  assert.match(report,/Guiding laser: .*salvo -1/);
  assert.match(report,/salvo -3, total 4 vs 6: miss/);
  assert.equal(report.match(/guided, 2d6 6 vs 4 with no modifiers: hit/g)?.length,2);
  assert.equal(report.match(/no guiding beam/g)?.length,2);
  assert.deepEqual(saved.pending.map(hit=>hit.actorUuid),[b.uuid,b.uuid]);
  assert.equal(pod.system.ammunition.value,26);
  assert.equal(laser.system.lastFired,pod.system.lastFired);
  assert.ok(!saved.pending.some(hit=>hit.actorUuid===c.uuid));
});

test("later laser aim can recover after the initial beam misses and guide rockets to the next car",async()=>{
  const {fire,c,pod}=await range({guided:true}),Base=Roll;
  const dice=[2,2,8,4,8,3];
  globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="2d6")this.total=dice.shift();return this;}};
  await assert.rejects(fire({aimedWeaponId:pod.id}),/guiding laser/);
  const report=await fire();
  assert.deepEqual(dice,[]);
  assert.match(report,/guided, 2d6 4 vs 4 with no modifiers: hit/);
  assert.match(report,/guided, 2d6 3 vs 4 with no modifiers: miss/);
  assert.deepEqual(saved.pending.map(hit=>hit.actorUuid),[c.uuid]);
});

test("the second car screens both its rockets without saving the first car",async()=>{
  const {b,c,pod,fire,dispensers:[smoke]}=await range({guided:true,screens:[["second"]]});
  const rounds=smoke.system.ammunition.value;
  await fire();
  assert.deepEqual(saved.pending.map(hit=>hit.webLight?"light":hit.actorUuid),[b.uuid,b.uuid,"light",c.uuid,"light",c.uuid]);
  const report=await command("next");
  assert.match(report,/screen breaks guidance/);
  assert.equal(smoke.system.ammunition.value,rounds-1);
  assert.equal(b.system.armor.front.value,14);
  assert.equal(c.system.armor.front.value,20);
  assert.equal(pod.system.ammunition.value,26);
});

test("an opening screen stops return sweeps but a clear line to another target survives",async()=>{
  const {b,c,first,second,fire}=await range({guided:true,screens:[["first"]]});
  await fire({salvo:1,salvoTargets:[{targetUuid:second.uuid,count:2},{targetUuid:first.uuid,count:1}]});
  const report=await command("next");
  assert.match(report,/screen breaks guidance/);
  assert.equal(b.system.armor.front.value,20);
  assert.equal(c.system.armor.front.value,14);
});

test("later sweeps from a damaging guide signal both cars without another laser hit or power cost",async()=>{
  const {a,b,c,fire,dispensers}=await range({guided:true,guide:"laser",screens:[["first"],["second"]]});
  const rounds=dispensers.map(item=>item.system.ammunition.value);
  await fire();
  assert.equal(saved.pending.filter(hit=>hit.laser&&!hit.webLight).length,1);
  assert.equal(saved.pending.filter(hit=>hit.webLight).length,3);
  assert.equal(a.system.power.value,248);
  const report=await command("next");
  assert.equal(report.match(/screen breaks guidance/g)?.length,2,report);
  assert.equal(b.system.armor.front.value,11);
  assert.equal(c.system.armor.front.value,20);
  assert.deepEqual(dispensers.map(item=>item.system.ammunition.value),rounds.map(n=>n-1));
});

test("a recovered sweep still signals if its rocket misses and can screen the next lock",async()=>{
  const {b,c,fire,dispensers:[smoke]}=await range({guided:true,screens:[["second"]]}),Base=Roll;
  const dice=[2,2,8,3,8,4];
  globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="2d6")this.total=dice.shift();return this;}};
  try{await fire();}finally{globalThis.Roll=Base;}
  assert.deepEqual(dice,[]);
  assert.deepEqual(saved.pending.map(hit=>hit.webLight?"light":hit.actorUuid),["light","light",c.uuid]);
  assert.match(await command("next"),/screen breaks guidance/);
  assert.ok(smoke.system.lastFired);
  for(const car of [b,c])assert.equal(car.system.armor.front.value,20);
});

test("a screen removes a later rocket's burst along with its impact",async()=>{
  const {fire,bystander}=await range({guided:true,screens:[["second"]],walker:true});
  await fire();
  assert.deepEqual(saved.pending.filter(hit=>hit.personalBurst).map(hit=>hit.actorUuid),[bystander.uuid,bystander.uuid]);
  assert.match(await command("next"),/screen breaks guidance/);
  assert.equal(bystander.system.health.value,3);
});

test("repeated light on a clear line spends the response once and leaves both impacts",async()=>{
  const {fire,c,dispensers:[smoke]}=await range({guided:true,screens:[["second","rear"]]});
  const rounds=smoke.system.ammunition.value;
  await fire();
  const report=await command("next");
  assert.doesNotMatch(report,/GM to check the laser response|screen breaks guidance/);
  assert.equal(smoke.system.ammunition.value,rounds-1);
  assert.equal(c.system.armor.front.value,14);
});

test("missed sweeps leave the later car's web silent",async()=>{
  const {fire,dispensers:[smoke]}=await range({guided:true,screens:[["second"]]});
  const rounds=smoke.system.ammunition.value;
  await fire({modifier:0});
  assert.ok(!saved.pending.some(hit=>hit.webLight));
  await command("next");
  assert.equal(smoke.system.ammunition.value,rounds);
});

test("a cancelled vehicle save queues neither group and leaves the saved crew action used",async()=>{
  const {a,p,pod,fire}=await range(),update=a.update.bind(a);
  a.update=change=>change.items?undefined:update(change);
  await assert.rejects(fire(),/Nothing was fired.*action is used/);
  assert.equal(p.system.lastFired,`${saved.id}:1`);
  await assert.rejects(fire(),/already fired/);
  assert.deepEqual([pod.system.ammunition.value,saved.pending.length],[30,0]);
});

test("a vehicle write rejected after saving does not repeat the debit or lose either group",async()=>{
  const {a,pod,fire}=await range(),update=a.update.bind(a);
  a.update=async change=>{const result=await update(change);if(change.items)throw new Error("late rejection");return result;};
  await fire();
  await assert.rejects(fire(),/already fired/);
  assert.deepEqual([pod.system.ammunition.value,saved.pending.length],[26,4]);
});

test("a partial queue save identifies only the missing target's hits for recovery",async()=>{
  const {b,pod,fire}=await range(),set=game.settings.set;
  game.settings.set=async(scope,key,value)=>{
    if(value?.pending?.length!==4)return set(scope,key,value);
    await set(scope,key,{...value,pending:value.pending.slice(0,2)});
    throw new Error("lost connection");
  };
  await assert.rejects(fire(),error=>{
    const recovery=error.message.split("check the queue for ")[1];
    assert.match(recovery,/3 to Second .*3 to Second /);
    assert.doesNotMatch(recovery,/First/);
    return true;
  });
  await assert.rejects(fire(),/already fired/);
  assert.deepEqual(saved.pending.map(hit=>hit.actorUuid),[b.uuid,b.uuid]);
  assert.equal(pod.system.ammunition.value,26);
});
