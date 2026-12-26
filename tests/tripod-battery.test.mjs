// SPDX-License-Identifier: GPL-3.0-only
// Issue #36: a battery for tripod beam weapons (2035 Catalog p. 33), from purchase to a shot on foot.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,token,command,scene,saved} from "./support/gameplay-fixture.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {personalLoad} from "../module/rules/personal-equipment.mjs";
import {presetListLabel,sourceLabel,sourceOf} from "../module/rules/publications.mjs";
import {tripodFireBlocker,tripodChangeBlocker} from "../module/rules/personal-readiness.mjs";
beforeEach(resetGameplay);
resetGameplay();
foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
const {personalEquipmentRows}=await import("../module/sheets/record-sheet.mjs");
const allow=(...ids)=>{const get=game.settings.get;game.settings.get=(scope,key)=>key.startsWith("publication-")?ids.includes(key.slice(12)):get(scope,key);};
const BOOK="catalog-2035-1985";

// An operator on foot with a deployed one-die beam tripod, four inches from a target.
async function fixture({preset="lightLaser",batteries=1}={}) {
  allow(BOOK);
  const p=driver("Operator"),q=driver("Target");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};game.actors.push(p,q);
  token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;
  await command("setupTripod",p,{preset,initialMode:"laidDown"});const weapon=p.items.at(-1),cells=[];
  for(let i=0;i<batteries;i++){await command("setupPersonal",p,{preset:"tripodBattery"});cells.push(p.items.at(-1));}
  return {p,q,weapon,cells,target,
    shoot:(extra={})=>command("fireTripod",p,{itemId:weapon.id,targetUuid:target.uuid,modifier:10,...extra}),
    change:(item,mode)=>command("changeTripod",p,{itemId:item.id,mode}),
    why:()=>tripodFireBlocker({person:p,weapon,items:p.items,state:saved,actors:game.actors})};
}

test("the battery has the printed price, bulk, condition and twelve light shots, under its own book",()=>{
  const preset=PERSONAL_PRESETS.tripodBattery,data=preset.system;
  assert.deepEqual([data.kind,data.cost,data.ge,data.durability,data.power],["tripodBattery",1000,3,{value:2,max:2},{value:12,max:12}]);
  assert.equal(sourceLabel(sourceOf(preset)),"Uncle Albert's 2035 Catalog (1985), p. 33");assert.match(presetListLabel(preset),/ · 2035 Catalog p\. 33$/);
});

test("a world without the 2035 Catalog does not sell it; one with it charges $1,000 through the ledger",async()=>{
  const p=driver("Buyer");game.actors.push(p);p.system.campaign={funds:1500,log:[]};
  await assert.rejects(command("buyPersonal",p,{preset:"tripodBattery"}),/2035 Catalog.*which this world does not allow/);
  assert.equal(p.items.length,0);assert.equal(fundsBalance(p.system.campaign),1500);
  allow(BOOK);assert.match(await command("buyPersonal",p,{preset:"tripodBattery"}),/for \$1000/);
  assert.equal(fundsBalance(p.system.campaign),500);assert.equal(p.items[0].system.kind,"tripodBattery");
});

test("a tripod laser fires on foot from a carried battery, one power unit a shot, and stops when it is flat",async()=>{
  const f=await fixture(),[battery]=f.cells;
  await command("start");assert.equal(f.why(),null);
  assert.match(await f.shoot(),/hit/);
  assert.deepEqual([battery.system.power.value,f.weapon.system.lastFired,f.p.system.lastFired,f.p.system.pedestrian.pace],[11,`${saved.id}:1`,`${saved.id}:1`,"stationary"]);
  f.weapon.system.lastFired=f.p.system.lastFired="";battery.system.power.value=0;
  const why=f.why();await assert.rejects(f.shoot(),error=>error.message===why.reason);
});

test("a heavier beam draws its own power units",async()=>{
  const f=await fixture({preset:"mediumLaser"});await command("start");await f.shoot();
  assert.equal(f.cells[0].system.power.value,10);
  f.weapon.system.lastFired=f.p.system.lastFired="";f.cells[0].system.power.value=1;
  const why=f.why();await assert.rejects(f.shoot(),error=>error.message===why.reason);
});

test("the battery is set down for no bulk and picked up again, and works only within reach",async()=>{
  const f=await fixture(),[battery]=f.cells;
  assert.equal(personalLoad(f.p.items,6),3);
  assert.match(await f.change(battery,"laidDown"),/now deployed/);
  assert.deepEqual([personalLoad(f.p.items,6),battery.system.storagePose.scene],[0,scene.id]);
  await command("start");
  battery.system.storagePose={...battery.system.storagePose,x:battery.system.storagePose.x+3};
  await assert.rejects(f.shoot(),/Stand beside the deployed tripod battery/);
  assert.equal(battery.system.power.value,12);
  battery.system.storagePose={...battery.system.storagePose,x:battery.system.storagePose.x-3};
  await f.shoot();assert.equal(battery.system.power.value,11);
  f.p.system.lastFired="";assert.match(await f.change(battery,"carried"),/now carried; firing action used/);assert.equal(battery.system.ge,3);
  assert.equal(tripodChangeBlocker({person:f.p,item:battery,mode:"carried",items:f.p.items,state:{active:false}}).reason,"This tripod equipment is already in that position.");
});

test("one left elsewhere does not stop a shot while another is in reach; a named one is always the one used",async()=>{
  const f=await fixture({batteries:2}),[far,near]=f.cells;
  await f.change(far,"laidDown");await f.change(near,"laidDown");
  far.system.storagePose={...far.system.storagePose,x:far.system.storagePose.x+3};
  await command("start");
  await assert.rejects(f.shoot({batteryId:far.id}),/Stand beside the deployed tripod battery/);
  await f.shoot();assert.deepEqual([far.system.power.value,near.system.power.value],[12,11]);
});

test("a refused save fires nothing: the weapon, the battery and the action are one update",async()=>{
  const f=await fixture(),[battery]=f.cells;await command("start");
  const update=f.p.update;f.p.update=async()=>{throw new Error("disk full");};
  await assert.rejects(f.shoot(),/the shot from .* could not be saved .*nothing changed/);f.p.update=update;
  assert.deepEqual([battery.system.power.value,Boolean(f.p.system.lastFired),saved.pending.length],[12,false,0]);
});

test("the GM records a recharge, and a deployed battery is picked up before its record is removed",async()=>{
  const f=await fixture(),[battery]=f.cells;battery.system.power.value=3;
  assert.match(await command("recordPersonalCharge",f.p,{itemId:battery.id,note:"five minutes at the garage, $10"}),/recharge recorded/);
  assert.equal(battery.system.power.value,12);
  await f.change(battery,"laidDown");await assert.rejects(command("removePersonal",f.p,{itemId:battery.id}),/Pick up this deployed tripod equipment/);
});

test("the sheet row shows the charge, the position and the one move on offer, and tells two batteries apart",async()=>{
  const f=await fixture({batteries:2}),[one,two]=f.cells;one.system.power.value=5;await f.change(two,"laidDown");
  const rows=personalEquipmentRows(f.p,{id:"s",state:saved,actors:game.actors}),row=id=>rows.find(entry=>entry.id===id);
  assert.equal(row(one.id).resource,"5 / 12 power units · 2 / 2 DP");
  assert.deepEqual([row(one.id).tripodBattery,row(one.id).rechargeable,row(one.id).tripodMoveText,row(two.id).tripodMoveText],[true,true,"Deploy tripod battery","Pick up tripod battery"]);
  assert.notEqual(row(one.id).tripodMoveLabel.replace(/^Deploy/,""),row(two.id).tripodMoveLabel.replace(/^Pick up/,""));
  assert.equal(row(f.weapon.id).tripodBattery,false);
});
