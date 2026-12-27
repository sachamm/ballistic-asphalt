// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,scene,driver,vehicle,token,command,saved} from "./support/gameplay-fixture.mjs";
import {bombImpact,bombEffects,bombLoad,BOMB_RACK} from "../module/rules/aerial-ordnance.mjs";
import {construction} from "../module/rules/construction.mjs";
import {HELICOPTER_PRESETS as kit} from "../module/rules/helicopters.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
beforeEach(()=>{
  resetGameplay();canvas.scene=scene;
  const get=game.settings.get;
  game.settings.get=(s,k)=>k==="publication-compendium-2e-1990"||get(s,k);
});
async function setup(kind,gear=[]) {
  const pilot=driver("Pilot"),craft=vehicle("Helicopter",pilot),q=driver("Driver"),car=vehicle("Car",q);
  Object.assign(craft.system.design,{body:"heliSmall",plant:"heliSmall",wheels:0});
  game.actors.push(craft,car,pilot,q);
  const sam=kind==="sam",source=sam?car:craft,target=sam?craft:car;
  token(source,400,500,0);
  const mark=token(target,400,sam?0:500,180);
  await source.createEmbeddedDocuments("Item",structuredClone([kit[kind],...gear]));
  const weapon=source.items.at(-gear.length-1);
  await command("start");
  craft.system.turnState.heli={airborne:true,altitude:2,bombBayState:"closed"};
  const fire=(modifier=10)=>command("attack",source,{itemId:weapon.id,person:(sam?q:pilot).id,targetType:"body",targetUuid:mark.uuid,modifier});
  return {craft,car,weapon,pilot,mark,fire};
}
test("rack units free inside space but still cost money and add weight",()=>{
  const stats=items=>construction({body:"heliSmall",plant:"heliSmall",items});
  const base=stats([kit.bomb]),rack=stats([kit.bomb,BOMB_RACK]);
  assert.equal(base.valid,true,base.errors.join());
  assert.equal(rack.valid,true,rack.errors.join());
  assert.deepEqual([rack.usedSpaces-base.usedSpaces,rack.cost-base.cost,rack.weight-base.weight],[-1,100,50]);
  assert.match(stats([kit.bomb,kit.clusterBomb,BOMB_RACK]).errors.join(),/too few/);
  assert.match(bombLoad("heliSmall",[BOMB_RACK,{kind:"turret"}]).errors.join(),/turret/);
  for(const [body,n] of Object.entries({heliOneMan:1,heliSmall:2,heliStandard:3,heliTransport:4})) {
    assert.deepEqual(bombLoad(body,Array(n).fill(BOMB_RACK)).errors,[]);
    assert.ok(bombLoad(body,Array(n+1).fill(BOMB_RACK)).errors.length);
  }
});
test("an internal bomb waits for the bay and queues 4d6 against the roof",async()=>{
  const {craft,car,weapon,pilot,fire}=await setup("bomb",[kit.bombBay]);
  await assert.rejects(fire(),/bomb bay/);
  assert.equal(weapon.system.ammunition.value,1);
  craft.system.turnState.heli.bombBayState="open";
  assert.match(await fire(),/direct 12/);
  assert.equal(weapon.system.ammunition.value,0);
  assert.equal(pilot.system.lastFired,saved.id+":1");
  assert.deepEqual(saved.pending.map(h=>[h.actorUuid,h.side,h.amount]),[[car.uuid,"top",12]]);
});
test("a rack can release through a closed bay and a cluster adds its inner burst",async()=>{
  const {fire}=await setup("clusterBomb",[kit.bombBay,BOMB_RACK]);
  await fire();
  assert.deepEqual(saved.pending.map(h=>h.amount),[6,6]);
});
test("a parked or off-target drop is rejected before spending ammunition",async()=>{
  const {craft,mark,fire,weapon}=await setup("bomb");
  craft.system.turnState.heli.airborne=false;
  await assert.rejects(fire(),/flight/);
  craft.system.turnState.heli.airborne=true;
  mark.x+=100;
  await assert.rejects(fire(),/below/);
  assert.equal(weapon.system.ammunition.value,1);
});
test("ground release uses the current position and refuses a wrecked rack",async()=>{
  const {craft,weapon,pilot}=await setup("bomb",[BOMB_RACK]);
  const rack=craft.items.at(-1);
  const drop=()=>command("attack",craft,{itemId:weapon.id,person:pilot.id,targetType:"ground",groundX:30,groundY:30,modifier:10});
  rack.system.durability.value=0;
  await assert.rejects(drop(),/Repair/);
  assert.equal(weapon.system.ammunition.value,1);
  rack.system.durability.value=1;
  assert.match(await drop(),/Impact/);
  assert.equal(weapon.system.ammunition.value,0);
});

test("a direct pedestrian drop queues personal damage",async()=>{
  const {craft,car,pilot,mark,weapon}=await setup("bomb");
  const walker=driver("Walker");game.actors.push(walker);
  const counter=token(walker,mark.x,mark.y,0);
  saved.participants.push(walker.uuid);
  await command("finishPedestrianMove",walker);
  mark.x+=300;
  await command("attack",craft,{itemId:weapon.id,person:pilot.id,targetType:"pedestrian",targetUuid:counter.uuid,modifier:10});
  assert.equal(saved.pending[0].actorUuid,walker.uuid);
  assert.equal(saved.pending[0].amount,12);
  assert.ok(!saved.pending.some(h=>h.actorUuid===car.uuid));
});

test("a high miss scatters on the release heading, away from the car",async()=>{
  const {craft,fire}=await setup("bomb");
  craft.system.turnState.heli.altitude=12;
  assert.match(await fire(-10),/Scatter.*No contact/);
  assert.equal(saved.pending.length,0);
  const origin={x:5,y:5,rotation:90},offset={along:1,alongSquares:8};
  assert.equal(bombImpact(origin,0.5,offset).x,5.5);
  assert.equal(bombImpact(origin,6,offset).x,7);
});
test("inner three inches include vehicles, next two include only people",()=>{
  const t=(x,pedestrian)=>({pose:{x:x+0.25,y:0,rotation:0},width:0.5,length:1,pedestrian});
  const effects=bombEffects("clusterBomb",{x:0,y:0},[t(3,false),t(3.01,false),t(5,true),t(5.01,true)]);
  assert.deepEqual(effects.map(e=>e.formula),["2d6","1d6"]);
});
for(const [airborne,threshold] of [[true,6],[false,11]])test("missile threshold "+threshold+" against "+(airborne?"flying":"landed")+" helicopter",async()=>{
  const {craft,fire}=await setup("sam");
  craft.system.turnState.heli={airborne,altitude:airborne?2:0};
  assert.match(await fire(0),new RegExp("vs "+threshold+"\\b"));
});

for(const [night,blind,penalty] of [[true,false,3],[false,true,10]])test("bomb aim accounts for "+(night?"darkness":"blindness"),async()=>{
  const {pilot,fire}=await setup("bomb");
  saved.nightCombat=night;
  if(blind)pilot.system.personalEffects={blind:5};
  const report=await fire(10);
  assert.equal(Number(report.match(/(-?\d+) vs /)[1]),18-penalty);
});
// At night the penalty is 3, and working radar takes one off.
const PLANT={name:"Plant",type:"component",system:{kind:"plant",location:"plant",durability:{value:8,max:8}}};
const fit=(actor,...kinds)=>actor.createEmbeddedDocuments("Item",[PLANT,...kinds.map(kind=>PRESETS[kind])].map(item=>structuredClone(item)));
for(const [name,relief,prepare] of [
  ["an open target",1,()=>{}],
  ["a radio blocker on the target",0,async car=>{await fit(car,"radioBlocker");car.system.turnState.radioBlocker={encounter:saved.id,on:true};}],
  ["radar-proof armor not yet found",0,car=>{car.system.design.armorType="radarproof";}],
  ["a radar coat on the roof",0,car=>fit(car,"radarCoatTop")],
  ["a radar coat on the front only",1,car=>fit(car,"radarCoatFront")]
])test("a night bomber's radar against "+name,async()=>{
  const {craft,car,fire}=await setup("bomb");
  await fit(craft,"radar");
  saved.nightCombat=true;
  await prepare(car);
  assert.equal(Number((await fire(10)).match(/(-?\d+) vs /)[1]),18-3+relief);
});
test("a cluster bomb bursts only once per linked actor in addition to direct damage",async()=>{
  const {car,fire}=await setup("clusterBomb");
  token(car,420,500,0);
  await fire();
  assert.deepEqual(saved.pending.map(h=>h.actorUuid),[car.uuid,car.uuid]);
});
test("direct cluster damage retains burst classification for metal armor",async()=>{
  const {fire}=await setup("clusterBomb");
  await fire();
  assert.equal(saved.pending[0].burst,true);
  assert.ok(!saved.pending[0].personalBurst);
});
for(const [body,dy,side] of [["bus30",25,"topBack"],["bus30",-25,"top"],["cabLongHood",-10,"topBack"],["cabLongHood",-30,"top"]])
  test(body+" drop at offset "+dy+" hits "+side,async()=>{
    const {car,mark,fire}=await setup("bomb");
    Object.assign(car.system.design,{body,bed:"box"});
    mark.y+=dy;
    await fire();
    assert.equal(saved.pending[0].side,side);
  });
