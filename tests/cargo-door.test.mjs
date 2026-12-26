// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {cargoDoorErrors,cargoDoorStatus,cargoDoorView,cargoSideOpen} from "../module/rules/cargo-door.mjs";
import {accessoryDesignKey} from "../module/rules/purchases.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {reopened} from "./support/data-model.mjs";
import {resetGameplay,driver,vehicle,token,command,saved,scene,phases} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const left=PRESETS.cargoDoorLeft,right=PRESETS.cargoDoorRight;
test("each side has its own cargo fitting and service slot on vans and oversized bodies",()=>{
  assert.notEqual(accessoryDesignKey(left),accessoryDesignKey(right));
  for(const key of ["cargoDoorLeft","cargoDoorRight"])assert.deepEqual(equipmentGateFor(key).readyActions,["moveCargoDoor"]);
  for(const body of ["van","bus30","bus40","cabOverEngine","cabLongHood"])assert.deepEqual(cargoDoorErrors([left,right],body),[]);
  assert.ok(construction({body:"midsize",items:[left]}).errors.some(text=>text.includes("cargo doors")));
  assert.deepEqual(cargoDoorErrors([{...left.system,location:"cargo"}],"compact"),[]);
  for(const change of [{quantity:2},{mount:"rear"},{onSidecar:true}])assert.ok(cargoDoorErrors([{...right.system,...change}],"van").length);
  assert.ok(cargoDoorErrors([left,left],"van").length);
});

async function setup({grenade=false}={}) {
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"||get(scope,key);
  const pilot=driver("Pilot"),car=vehicle("Van",pilot);
  Object.assign(car.system.design,{body:"van",plant:"car5"});
  pilot.system.onFoot=false;pilot.system.seatedVehicle=car.uuid;
  game.actors.push(pilot,car);token(car,250,300,0);canvas.scene=scene;
  for(const preset of ["cargoDoorLeft","cargoDoorRight","gun"])await command("preset",car,{preset});
  const [door,other,gun]=car.items;gun.system.mount="left";
  let thrower;
  if(grenade) {
    thrower=driver("Thrower");thrower.system.pedestrian={pace:"stationary"};game.actors.push(thrower);token(thrower,100,300,0);
    await command("setupPersonal",thrower,{preset:"concussionGrenade",impactFuse:true});
  }
  await command("start");
  const move=(open,item=door)=>command("moveCargoDoor",car,{person:pilot.id,itemId:item.id,open});
  const hit=(amount=1,side="left",extra={})=>saved.pending.push({actorUuid:car.uuid,side,amount,weapon:true,travelHeading:0,...extra});
  return {pilot,car,door,other,gun,move,hit,thrower};
}

test("opening and closing take a firing action each and change protection after the following turn's damage",async()=>{
  const {pilot,car,door,other,gun,move,hit}=await setup();
  const state=()=>cargoDoorStatus(door,saved);
  saved.phase=4;
  assert.match(await move(true),/end of turn 2/);assert.equal(pilot.system.lastFired,saved.id+":1");
  await assert.rejects(move(true,other),/already acted/);
  assert.deepEqual((await reopened("component",door.system)).cargoDoorMove,{encounter:saved.id,turn:3,open:true});
  assert.deepEqual(state(),{moving:true,open:false});
  assert.match(cargoDoorView(car.items.contents,"van",saved)[0].status,/Opening.*turn 2/);
  await phases(6);assert.equal(saved.phase,5);await assert.rejects(move(false),/moving/);
  hit();await phases(1);assert.equal(car.system.armor.left.value,19);
  assert.deepEqual(state(),{moving:false,open:true});assert.ok(!car.system.doors?.left);
  await assert.rejects(move(true),/already in/);
  await move(false);assert.deepEqual(state(),{moving:true,open:true});
  await phases(9);hit();assert.match(await phases(1),/armor absorbed 0.*open cargo door/);
  assert.equal(gun.system.durability.value,2);assert.equal(car.system.armor.left.value,19);
  assert.deepEqual(state(),{moving:false,open:false});
  hit();await phases(1);assert.equal(car.system.armor.left.value,18);
});

test("an open cargo door bypasses both layers even with a boarding door open, including on a retry",async()=>{
  const {car,gun,move,hit}=await setup();
  await move(true);await phases(10);
  car.system.doors={left:true};
  const armor=car.system.armor;
  Object.assign(armor.left,{metal:4,metalMax:4});
  hit(2,"left",{burst:true,dice:[6,6]});
  const save=car.update;
  car.update=async function(change,...args){if(change.items?.some(item=>item._id===gun.id))return undefined;return save.call(this,change,...args);};
  await assert.rejects(phases(1),/cancelled/);
  assert.equal(gun.system.durability.value,3);assert.equal(saved.pending.length,1);
  car.update=save;
  assert.match(await phases(1),/armor absorbed 0.*open cargo door/);
  assert.equal(gun.system.durability.value,1);
  assert.equal(car.system.armor.left.value,20);assert.equal(car.system.armor.left.metal,4);
  hit(1,"right");await phases(1);assert.equal(car.system.armor.right.value,19);
  const report=await command("damage",car,{amount:1,side:"left",collision:true});
  assert.match(report,/armor absorbed 0/);assert.equal(gun.system.durability.value,0);
});

test("an opening on the far side lets excess damage out without reducing its plate",async()=>{
  const {car,move}=await setup();await move(true);await phases(10);
  car.system.armor.right.value=0;
  await command("damage",car,{amount:50,side:"right",controlAmount:0});
  assert.equal(car.system.armor.left.value,20);
});

test("a cancelled crew action restores a previously open door, and a fresh encounter starts closed",async()=>{
  const {car,pilot,door,move}=await setup();
  await assert.rejects(move("yes"),/Choose open/);await assert.rejects(move(false),/already in/);
  door.system.durability.value=0;await assert.rejects(move(true),/working/);
  assert.equal(pilot.system.lastFired,"");door.system.durability.value=1;
  await move(true);await phases(10);const prior=structuredClone(door.system.cargoDoorMove);
  const update=pilot.update;pilot.update=async()=>undefined;
  await assert.rejects(move(false),/operation was cancelled/);pilot.update=update;
  assert.deepEqual(door.system.cargoDoorMove,prior);
  for(const face of ["left","leftBack"])assert.equal(cargoSideOpen(car.items.contents,"bus30",face,saved),true);
  for(const face of ["top","rightBack","front"])assert.equal(cargoSideOpen(car.items.contents,"bus30",face,saved),false);
  await command("end");foundry.utils.randomID=()=>"next-duel";await command("start");
  assert.deepEqual(cargoDoorStatus(door,saved),{moving:false,open:false});
});

test("concussion reaches the occupants through the open cargo side despite intact armor points",async()=>{
  const {thrower,move,car}=await setup({grenade:true});await move(true);await phases(10);
  const report=await command("throwGrenade",thrower,{itemId:thrower.items[0].id,x:1.25,y:3.75});
  assert.match(report,/Pilot: effect .*\+3/);assert.equal(car.system.armor.left.value,20);
});

test("vehicle sheet buttons send a specific door, operator and direction",async()=>{
  resetGameplay();
  foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const sheet=new BallisticActorSheet();
  sheet._input=key=>key==="firer"?"operator":"";sheet._command=(action,payload)=>({action,payload});
  for(const open of [true,false]) {
    const click=BallisticActorSheet.DEFAULT_OPTIONS.actions.moveCargoDoor;
    assert.deepEqual(click.call(sheet,null,{dataset:{itemId:"door",open:String(open)}}),
      {action:"moveCargoDoor",payload:{person:"operator",itemId:"door",open}});
  }
});
