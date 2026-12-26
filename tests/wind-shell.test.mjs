// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {windShellDP,windShellHit,windShellOperation} from "../module/rules/wind-shell.mjs";
import {slowAfterShellLoss} from "../module/services/wind-shell.mjs";
import {construction,originalConstruction} from "../module/rules/construction.mjs";
import {streamlinedTopSpeed} from "../module/rules/body-options.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {scene,driver,vehicle,token,command,resetGameplay,saved} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",wheels:2,armorType:"plastic",windShell:true};
const phases=async n=>{while(n--)await command("next");};

function bike(){
  const rider=driver("Rider"),cycle=vehicle("Cycle",rider);
  game.actors.push(rider,cycle);
  cycle.system.design={...design};
  cycle.system.speed=0;
  rider.system.onFoot=false;
  rider.system.seatedVehicle=cycle.uuid;
  for(const face of Object.values(cycle.system.armor))face.max=face.value=0;
  const counter=token(cycle,600,600,0);
  canvas.scene=scene;
  return {rider,cycle,targetUuid:counter.uuid};
}
async function start(options={}){
  const get=game.settings.get;
  game.settings.get=(s,k)=>k===publicationSettingKey("compendium-2e-1990")?true:get(s,k);
  const setup=bike();
  Object.assign(setup.cycle.system.design,options);
  await command("build",setup.cycle);
  await command("start");
  return setup;
}

test("shell has its own price and weight, carries a passenger and stacks with streamlining",()=>{
  const plain=construction({...design,windShell:false,passengers:1}),shell=construction({...design,passengers:1});
  assert.equal(shell.valid,true,shell.errors.join(", "));
  assert.deepEqual([shell.cost-plain.cost,shell.weight-plain.weight,shell.spaces-plain.spaces],[500,50,0]);
  assert.equal(construction({...design,passengers:1,streamlined:true}).topSpeed,streamlinedTopSpeed(shell.topSpeed));
  for(const speed of [57.5,60,-60])assert.equal(construction({...design,speed}).handlingClass,plain.handlingClass+Number(Math.abs(speed)>=60));
});

test("shell lining inherits material and 50 lb limit, sidecars and other bodies refused",()=>{
  const bare=construction(design),full=construction({...design,windShellArmor:10,armorType:"fireproof"});
  assert.equal(full.valid,true);
  assert.deepEqual([full.cost-bare.cost,full.weight-bare.weight],[200,50]);
  assert.equal(construction({...design,windShellArmor:9,armorType:"reflective"}).valid,true);
  for(const windShellArmor of [10,11,-1,2.5])assert.equal(construction({...design,windShellArmor,armorType:"reflective"}).valid,false);
  for(const options of [{windShell:true},{windShellArmor:2}]){
    const draft=construction({body:"midsize",...options});
    assert.equal(draft.valid,false);
    assert.match(draft.errors.join(),/Only a cycle/);
  }
  assert.throws(()=>originalConstruction(design,originalConstruction({...design,windShell:false})),/wind shell/);
  assert.match(construction({...design,sidecar:"lightSidecar"}).errors.join(),/wind shell/);
  assert.throws(()=>originalConstruction({...design,windShellArmor:1},originalConstruction(design)),/wind shell/);
});

test("source disabled blocks the first build",async()=>{
  await assert.rejects(command("build",bike().cycle),/wind shell/);
});

test("four protected faces share shell points, excluding wheels, collisions and end shots",()=>{
  const hit={side:"left",amount:3,weapon:true};
  for(const side of ["top","underbody","left","right"])assert.deepEqual(windShellHit(design,{...hit,side}),{absorbed:2,lost:true,remaining:1});
  for(const extra of [{side:"front"},{side:"rear"},{tire:0},{collision:true},{weapon:false}])assert.equal(windShellHit(design,{...hit,...extra}),null);
  assert.deepEqual(windShellHit(design,{...hit,softOnly:true}),{absorbed:0,lost:false,remaining:0});
  assert.equal(windShellHit({...design,windShellState:{open:true}},hit),null);
  assert.equal(windShellDP({...design,windShellArmor:4,windShellState:{damage:3}}),3);
});

test("a rider shot and a top shot spend the same shell and leave one debris Region",async()=>{
  const {cycle,rider}=await start();
  await command("damage",cycle,{side:"left",weapon:true,rider:rider.id,amount:1});
  assert.equal(rider.system.health.value,3);
  assert.equal(windShellDP(cycle.system.design),1);
  const report=await command("damage",cycle,{side:"top",weapon:true,amount:1});
  assert.match(report,/Debris behind/);
  assert.equal(windShellDP(cycle.system.design),0);
  assert.equal(cycle.system.topSpeed,construction({...design,windShell:false}).topSpeed);
  assert.equal(scene.regions.contents.filter(r=>r.flags["ballistic-asphalt"]?.terrain.kind==="debris").length,1);
});

test("boarding needs an open shell, with independent opening and closing times",async()=>{
  const {rider,cycle,targetUuid}=await start(),payload={targetUuid,side:"left"};
  await assert.rejects(command("disembark",rider,payload),/Open the wind shell/);
  await command("door",rider,{...payload,open:true});
  assert.throws(()=>windShellOperation(cycle.system.design,"jettisonWindShell"),/Finish/);
  await phases(9);
  assert.equal(cycle.system.design.windShellState.motion,"opening");
  await phases(1);
  assert.equal(cycle.system.design.windShellState.open,true);
  await command("door",rider,{...payload,open:false});
  await phases(14);
  assert.equal(cycle.system.design.windShellState.open,true);
  await phases(1);
  assert.equal(cycle.system.design.windShellState.open,false);
});

test("changing riders cannot put an injured driver through a latched shell, even if closed during the change",async()=>{
  const {cycle,rider,targetUuid}=await start(),mate=driver("Pillion");
  mate.system.onFoot=false;
  mate.system.seatedVehicle=cycle.uuid;
  game.actors.push(mate);
  cycle.system.crew.push({actorId:mate.id,role:"passenger"});
  rider.system.health.value=1;
  const change=()=>command("changeDriver",mate,{targetUuid,side:"left"});
  await assert.rejects(change(),/Open the wind shell/);
  await cycle.update({"system.design.windShellState.open":true});
  await change();
  await cycle.update({"system.design.windShellState.open":false});
  assert.match(await command("next"),/wind shell closed before the driver/);
  assert.equal(mate.system.boarding.encounter,undefined);
  assert.equal(rider.system.onFoot,false);
  assert.equal(cycle.system.crew.find(member=>member.role==="driver").actorId,rider.id);
});

test("a new encounter cancels a pending wind shell operation and frees the controls",async()=>{
  const {rider,cycle,targetUuid}=await start();
  await command("door",rider,{targetUuid,side:"left",open:true});
  await command("end");
  await command("start");
  assert.equal(cycle.system.design.windShellState.motion,"");
  assert.equal(rider.system.boarding.encounter,undefined);
  assert.equal(windShellDP(cycle.system.design),2);
});

test("jettison completes only after a full turn and applies a D3 hazard",async()=>{
  const {rider,cycle,targetUuid}=await start();
  await command("jettisonWindShell",rider,{targetUuid,side:"right"});
  await phases(4);
  assert.equal(windShellDP(cycle.system.design),2);
  assert.match(await command("next"),/D3 hazard/);
  assert.equal(windShellDP(cycle.system.design),0);
  assert.equal(scene.regions.contents.length,1);
});

test("underbody mine blasts reach the shell but wheel hits and collisions bypass it",()=>{
  const mine={mine:true,cause:"mine",side:"underbody",amount:4};
  assert.deepEqual(windShellHit(design,mine),{absorbed:2,lost:true,remaining:2});
  for(const other of [{tire:0,wheelDamage:true},{collision:true},{side:"left"},{mine:false}]){
    assert.equal(windShellHit(design,{...mine,...other}),null);
  }
});

for(const [armorType,tireFireproof,lining,ignites] of [
  ["plastic",false,6,true],["plastic",true,6,true],["fireproof",false,6,true],
  ["fireproof",true,6,false],["reflectiveFireproof",true,6,false],
  ["plastic",false,2,true],["plastic",false,1,true]
])
test(`napalm against ${armorType} with ${lining} lining and tire protection ${tireFireproof} records the fire modifier at most once`,async()=>{
  const {cycle}=await start({armorType,tireFireproof,windShellArmor:lining});
  const prior={modifier:1,expires:saved.turn+1};
  cycle.system.turnState.fireEffects=[prior];
  saved.pending.push({actorUuid:cycle.uuid,mine:true,cause:"mine",side:"underbody",amount:4,dice:[4],
    fireModifier:4,burnDuration:3,napalm:true,travelHeading:0});
  const fire={modifier:4,expires:saved.turn+3};
  await command("next");
  assert.equal(windShellDP(cycle.system.design),Math.max(0,lining-2));
  assert.deepEqual(cycle.system.turnState.fireEffects,ignites?[prior,fire]:[prior]);
});

for(const armorType of ["plastic","fireproof"])
test(`a stopped incendiary shot checks ${armorType} armor without requiring fireproof tires`,async()=>{
  const {cycle}=await start({armorType,windShellArmor:3});
  saved.pending.push({actorUuid:cycle.uuid,weapon:true,side:"left",amount:2,fireModifier:1,burnDuration:2,travelHeading:0});
  await command("next");
  assert.deepEqual(cycle.system.turnState.fireEffects??[],armorType==="plastic"?[{modifier:1,expires:saved.turn+2}]:[]);
});

for(const napalm of [false,true])
test(`a remote ${napalm?"napalm ":""}mine spends shell points and still causes a hazard and tire damage`,async()=>{
  const layerDriver=driver("Layer driver"),layer=vehicle("Layer",layerDriver);
  game.actors.push(layerDriver,layer);
  const counter=token(layer,0,400,0);
  canvas.scene=scene;
  await command("build",layer);
  await command("preset",layer,{preset:"remoteMine"});
  if(napalm)layer.items.at(-1).system.fieldLoad="napalm";
  const {cycle,targetUuid}=await start({windShellArmor:6});
  await command("attack",layer,{tokenUuid:counter.uuid,itemId:layer.items.at(-1).id,person:layerDriver.id});
  const field=scene.drawings[0],target=await fromUuid(targetUuid);
  target.x=field.x+field.shape.width/2;
  target.y=field.y+field.shape.height/2;
  saved.turn+=1;
  const tire=cycle.system.tires[0].value,handling=cycle.system.handling;
  await command("detonateMines",layer,{fieldId:field.id,person:layerDriver.id});
  const damage=napalm?3:6;
  assert.ok(saved.pending.some(hit=>hit.actorUuid===cycle.uuid&&hit.mine&&hit.side==="underbody"&&hit.amount===damage));
  await command("next");
  assert.equal(windShellDP(cycle.system.design),8-damage);
  assert.equal(cycle.system.tires[0].value,tire-3);
  assert.equal(cycle.system.handling,handling-(napalm?1:2));
  assert.deepEqual(cycle.system.turnState.fireEffects??[],napalm?[{modifier:4,expires:saved.turn+3}]:[]);
});

test("a reflective lining halves laser damage before spending DP and wears out first",async()=>{
  const {cycle}=await start({armorType:"reflective",windShellArmor:4});
  const hit=amount=>command("damage",cycle,{weapon:true,side:"left",amount,laser:true});
  await hit(6);
  assert.equal(windShellDP(cycle.system.design),3);
  await hit(1);
  assert.equal(windShellDP(cycle.system.design),3);
  await hit(3);
  assert.equal(windShellDP(cycle.system.design),2);
  await hit(1);
  assert.equal(windShellDP(cycle.system.design),1);
});

for(const [armorType,points,attack] of [
  ["reflective",1,{amount:10,laser:true}],
  ["fireproof",2,{amount:8,fireproofLess:2}]
])
test(`only excess damage reaches the rider through ${armorType} lining`,async()=>{
  const {cycle,rider}=await start({armorType,windShellArmor:points});
  saved.pending.push({actorUuid:cycle.uuid,weapon:true,side:"left",rider:rider.id,...attack,travelHeading:0});
  await command("next");
  assert.equal(windShellDP(cycle.system.design),0);
  assert.equal(rider.system.health.value,1);
});

test("incendiary reduction applies once and the bare shell gets no material benefit",async()=>{
  const {cycle}=await start({armorType:"reflectiveFireproof",windShellArmor:2});
  const hit={weapon:true,side:"underbody",amount:8,fireproofLess:2};
  assert.equal(windShellHit({...design,armorType:"fireproof"},hit).remaining,6);
  assert.equal(windShellHit({...design,windShellArmor:2},hit).remaining,4);
  cycle.system.armor.underbody.value=cycle.system.armor.underbody.max=6;
  saved.pending.push({actorUuid:cycle.uuid,...hit,travelHeading:0});
  await command("next");
  assert.equal(windShellDP(cycle.system.design),0);
  assert.equal(cycle.system.armor.underbody.value,4);
});

for(const source of [{weapon:true},{mine:true,cause:"mine",dice:[4]}])
test(`queued ${source.mine?"mine":"weapon"} damage reaches the cycle only after exhausting the shell`,async()=>{
  const {cycle}=await start();
  cycle.system.armor.underbody.value=cycle.system.armor.underbody.max=6;
  saved.pending.push({actorUuid:cycle.uuid,...source,side:"underbody",amount:4,travelHeading:0});
  await command("next");
  assert.equal(cycle.system.armor.underbody.value,4);
  assert.equal(windShellDP(cycle.system.design),0);
  assert.equal(saved.pending.length,0);
});

test("the driver's forward shot is rejected before spending ammunition",async()=>{
  const {rider}=await start();
  const opponent=driver("Other"),target=vehicle("Other bike",opponent);
  game.actors.push(opponent,target);
  const counter=token(target,600,200,180);
  saved.participants.push(target.uuid);
  await rider.createEmbeddedDocuments("Item",[{name:"Pistol",type:"weapon",system:{
    kind:"personalWeapon",personal:true,ge:1,damage:"1d6",toHit:7,maxRange:20,vehicleEffect:"none",
    durability:{value:1,max:1},ammunition:{value:10,max:10}}}]);
  const pistol=rider.items.at(-1);
  const shoot=()=>command("personalAttack",rider,{itemId:pistol.id,targetUuid:counter.uuid,modifier:0});
  await assert.rejects(shoot(),/side arc|arc of fire/);
  assert.equal(pistol.system.ammunition.value,10);
  await counter.update({x:1000,y:600});
  await shoot();
  assert.equal(pistol.system.ammunition.value,9);
});

for(const speed of [20,22.5,-22.5])test(`opening the shell at ${speed} mph checks the threshold on completion`,async()=>{
  const {cycle,rider,targetUuid}=await start();
  await command("door",rider,{targetUuid,side:"left",open:true});
  await phases(9);
  cycle.system.speed=speed;
  await command("skipMovement",cycle);
  const report=await command("next");
  if(speed===20){
    assert.equal(cycle.system.design.windShellState.open,true);
    assert.equal(windShellDP(cycle.system.design),2);
  }else{
    assert.match(report,/D3 hazard/);
    assert.equal(windShellDP(cycle.system.design),0);
  }
});

test("loss limits speed once at the next turn boundary and preserves slower speeds",()=>{
  for(const [speed,target] of [[135,117.5],[-30,-22.5],[80,undefined]]){
    const actor={system:{design:{windShellState:{slowAfter:"race"}},speed,topSpeed:117.5}},update={};
    slowAfterShellLoss(actor,{id:"race"},update);
    assert.equal(update["system.speed"],target);
    assert.equal(update["system.design.windShellState.slowAfter"],"");
  }
});
