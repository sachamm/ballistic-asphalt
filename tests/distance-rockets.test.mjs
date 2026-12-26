// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,scene,token,phases,saved,observer} from "./support/gameplay-fixture.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {distanceRows} from "../module/rules/distance-rockets.mjs";
import {radarPath} from "../module/services/cloud-lines.mjs";
import {consumeAmmunition,firingRound} from "../module/rules/ammunition.mjs";
import {PRESETS} from "../module/data/equipment.mjs";

beforeEach(()=>{
  resetGameplay();
  const get=game.settings.get;
  game.settings.get=(s,k)=>["publication-catalog-2036-1986","publication-compendium-2e-1990"].includes(k)||get(s,k);
});
async function car(preset) {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(a,p);
  token(a,500,700,0);canvas.scene=scene;
  await command("preset",a,{preset});const w=a.items[0];w.system.mount="front";
  const payload={itemId:w.id,person:p.id,tools:"basic",job:"setRocketRange",feed:"",index:0};
  const set=(range,index=0)=>command("refitGear",a,{...payload,range,index});
  const fire=()=>command("attack",a,{itemId:w.id,person:p.id,targetType:"ground",groundX:5.25,groundY:1});
  return {a,p,w,set,fire,payload};
}

for(const [preset,kind,cost,width] of [["launcherDistanceSmoke","smoke",35,100],["microLauncherDistanceSmoke","smoke",20,50],["launcherDistanceChaff","chaff",30,100],["microLauncherDistanceChaff","chaff",20,50]]) {
  test(preset+" fires one grid-aligned field at each programmed distance",async()=>{
    const {a,w,set,fire,payload}=await car(preset);
    assert.equal(w.system.ammoCost,cost);
    assert.equal(w.system.ammoWeight,width/20);
    assert.equal(distanceRows(w)[0].range,3);
    await assert.rejects(set(0),/distance/i);await assert.rejects(set(11),/distance/i);
    await assert.rejects(execute({action:"refitGear",actorUuid:a.uuid,payload:{...payload,range:1}},observer),/own/);
    await set(2);await set(5,1);
    await command("build",a);await command("start");
    await assert.rejects(set(8),/between encounters/);
    assert.match(await fire(),/at 2 inches/);
    assert.equal(saved.pending.length,0);assert.equal(w.system.ammunition.value,9);
    assert.equal(distanceRows(w)[0].range,5);
    const [d]=scene.drawings;
    assert.equal(d.flags["ballistic-asphalt"].hazard.kind,kind);
    assert.deepEqual([d.x+d.shape.width/2,d.y+d.shape.height/2,d.rotation,d.shape.width,d.shape.height],[525,550,width===50?90:0,width,100]);
    await phases(5);
    assert.equal(scene.drawings.length,kind==="chaff"?0:1);
    assert.match(await fire(),/at 5 inches/);
  });
}
test("built range change is an Easy job on one round",async()=>{
  const {a,w,set}=await car("launcherDistanceChaff");await command("build",a);
  a.system.service={funds:0,minutes:0,log:[],salvaged:[],replacements:[]};
  await set(8,1);assert.equal(distanceRows(w)[1].range,8);
  assert.equal(a.system.service.log.at(-1).cost,0);assert.ok(a.system.service.minutes>0);
});
test("a selected spare magazine fires at its own distance and leaves the primary untouched",async()=>{
  const {a,w,set,fire,payload}=await car("microLauncherDistanceSmoke");
  w.system.magazines=[{id:"spare",ammunition:{value:10,max:10},rounds:[]}];
  w.system.magazineSwitch=true;w.system.selectedMagazine="spare";
  await set(2);await command("refitGear",a,{...payload,feed:"spare",range:6});
  await command("build",a);await command("start");
  assert.match(await fire(),/at 6 inches/);
  assert.equal(w.system.magazines[0].ammunition.value,9);
  assert.equal(w.system.ammunition.value,10);assert.equal(distanceRows(w)[0].range,2);
});
test("paid append preserves existing distances and defaults new rounds to three",async()=>{
  const {a,w,set}=await car("launcherDistanceSmoke");
  await set(6,1);await command("build",a);w.system.ammunition.value=9;
  w.system.burstRanges=w.system.burstRanges.slice(1);
  a.system.service={funds:100,minutes:0,log:[],salvaged:[],replacements:[]};
  await command("loadRounds",a,{itemId:w.id,rounds:["launcherDistanceChaff"],paid:true});
  assert.equal(distanceRows(w)[0].range,6);
  assert.equal(distanceRows(w).at(-1).kind,"chaff");assert.equal(distanceRows(w).at(-1).range,3);
});
test("order is fixed in mixed feeds and independent in a spare magazine",()=>{
  const d=structuredClone(PRESETS.launcher.system);
  d.rounds=["launcherDistanceSmoke","launcherDistanceChaff"];d.burstRanges=[4,9];d.roundSelector=true;
  assert.throws(()=>firingRound(d,"distanceChaff"),/order/);
  assert.equal(firingRound(d).data.burstCloud,"smoke");
  Object.assign(d,consumeAmmunition(d));
  assert.equal(firingRound(d).data.burstCloud,"chaff");assert.deepEqual(d.burstRanges,[9]);
  d.magazines=[{id:"s",ammunition:{value:2,max:10},rounds:["launcherDistanceSmoke"],burstRanges:[2,3]}];
  d.magazineSwitch=true;d.selectedMagazine="s";
  const after=consumeAmmunition(d);
  assert.deepEqual(after.magazines[0].burstRanges,[3]);assert.ok(!("burstRanges" in after));
});
test("a radar path remembers each rocket cloud once, separately from dispenser distance",()=>{
  const zone={data:{kind:"chaff",distanceRocket:true},drawing:{id:"one"},pose:{x:1,y:1,rotation:0},width:1,length:1,levels:[]};
  const path=(x,to,missile)=>radarPath(scene,100,()=>[zone],{}, {x,y:1,z:1},{x:to,y:1,z:1},missile);
  const start=path(0,1);assert.deepEqual(start,{chaff:0,chaffClouds:["one"]});
  assert.deepEqual(path(1,2,start),start);
  assert.deepEqual(path(2,3),{chaff:0,chaffClouds:[]});
});
