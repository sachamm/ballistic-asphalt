// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction,sizeConvertible} from "../module/rules/construction.mjs";
import {convertibleErrors,convertibleStatus} from "../module/rules/convertible-top.mjs";
import {accessoryPlan,partPurchaseQuote} from "../module/rules/purchases.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {reopened} from "./support/data-model.mjs";
import {resetGameplay,driver,vehicle,gun,token,command,saved,scene,phases} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const top=PRESETS.convertibleTop;

test("space scales with body size except on pickups and the retrofit replaces the generic surcharge",()=>{
  assert.deepEqual(equipmentGateFor("convertibleTop").readyActions,["moveConvertible","passive"]);
  for(const [body,expected] of [["compact",2],["midsize",3],["luxury",4],["pickup",2]]) {
    const design={body},base=construction(design),fitted=construction({body,items:[top]});
    assert.equal(fitted.usedSpaces-base.usedSpaces,expected);
    assert.equal(sizeConvertible(top,design).system.spaces,expected);
    assert.deepEqual([fitted.weight-base.weight,fitted.cost-base.cost],[50,1500]);
  }
  const design={body:"midsize",plant:"car3"};
  assert.equal(partPurchaseQuote(top,{design,originalAccessories:accessoryPlan([])}).total,2500);
  assert.equal(partPurchaseQuote(top,{design,originalAccessories:accessoryPlan([top])}).total,1500);
});

test("only one installation, plastic roof up to 20 and no competing roof gear",()=>{
  for(const body of ["van","wagon","camper","cycleMedium","bus30","bus40"])assert.ok(convertibleErrors([top],{body}).length);
  for(const body of ["midsize","pickup","trikeMedium","subcompact"])assert.deepEqual(convertibleErrors([top],{body,top:20}),[]);
  for(const extra of [top,PRESETS.sunroof,PRESETS.solarPanel,PRESETS.earthStation,PRESETS.rocketPlatform1,
    {kind:"turret"},{kind:"carTopCarrier"},{kind:"projectile",mount:"top"}])
    assert.ok(convertibleErrors([extra,top],{body:"pickup"}).length);
  assert.deepEqual(convertibleErrors([top,{...PRESETS.sunroof.system,location:"cargo"}],{body:"pickup"}),[]);
  for(const change of [{quantity:2},{onSidecar:true}])assert.ok(convertibleErrors([{...top.system,...change}],{body:"midsize"}).length);
  for(const design of [{armor:{top:21}},{metal:{top:1}}])
    assert.ok(construction({...design,items:[top]}).errors.some(error=>error.includes("20 points")));
});

async function setup({launcher=false,tripod=false}={}) {
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"||get(scope,key);
  const pilot=driver("Pilot"),rider=driver("Passenger"),car=vehicle("Car",pilot),enemy=driver("Other"),other=vehicle("Opponent",enemy);
  car.system.crew.push({actorId:rider.id,role:"passenger"});
  for(const p of [pilot,rider,enemy])Object.assign(p.system,{onFoot:false,seatedVehicle:p===enemy?other.uuid:car.uuid});
  game.actors.push(pilot,rider,car,enemy,other);
  const a=token(car,200,400,0),b=token(other,200,0,180);canvas.scene=scene;
  await command("preset",car,{preset:"convertibleTop"});
  for(const p of [pilot,rider]) {
    await command("setupPersonal",p,{preset:launcher?"grenadeLauncher":"lightPistol"});
    if(launcher)await command("loadPersonalGrenadeLauncher",p,{itemId:p.items[0].id,rounds:["paint:impact"]});
  }
  const sniper=driver("Sniper");
  sniper.system.pedestrian={pace:"stationary"};game.actors.push(sniper);token(sniper,600,400,270);
  if(tripod)await command("setupTripod",sniper,{preset:"gun",initialMode:"laidDown"});
  else await command("setupPersonal",sniper,{preset:"lightPistol"});
  const weapon=await gun(other);
  await command("start");
  const move=(down,p=pilot)=>command("moveConvertible",car,{down,person:p.id});
  const aim=crewPosition=>command("attack",other,{itemId:weapon.id,person:enemy.id,tokenUuid:b.uuid,targetUuid:a.uuid,targetType:"convertible",crewPosition,modifier:20});
  const fire=p=>launcher?command("firePersonalGrenadeLauncher",p,{itemId:p.items[0].id,x:2.25,y:2.5}):
    command("personalAttack",p,{itemId:p.items[0].id,targetUuid:b.uuid,targetType:"body",modifier:20});
  const lower=async()=>{await move(true);await phases(5);};
  return {pilot,rider,car,a,b,sniper,cover:car.items[0],move,aim,fire,lower};
}

test("five complete phases each way with one firing action, rollback, and a fresh encounter reset",async()=>{
  const {pilot,car,cover,move,aim}=await setup();
  const status=()=>convertibleStatus(car.items.contents,saved);
  assert.equal(cover.system.spaces,3);
  saved.phase=4;saved.movementStarted=true;
  await assert.rejects(move(true),/before movement/);saved.movementStarted=false;
  await assert.rejects(move("yes"),/raise or lower/);
  await assert.rejects(move(false),/already/);
  pilot.system.lastFired=saved.id+":1";await assert.rejects(move(true),/already acted/);pilot.system.lastFired="";
  await move(true);
  assert.deepEqual((await reopened("component",cover.system)).topMove,{encounter:saved.id,down:true,due:8});
  assert.equal(pilot.system.lastFired,saved.id+":1");
  await phases(4);
  assert.deepEqual(status(),{down:false,moving:true,remaining:1});
  await assert.rejects(move(false),/moving/);
  await assert.rejects(aim(2),/top down/);
  await phases(1);assert.deepEqual(status(),{down:true,moving:false});
  const update=pilot.update;pilot.update=async()=>undefined;
  await assert.rejects(move(false),/operation was cancelled/);pilot.update=update;
  assert.deepEqual(status(),{down:true,moving:false});
  assert.equal(convertibleStatus(car.items.contents,{...saved,id:"next"}).down,false);
  await move(false);await phases(4);
  assert.deepEqual(status(),{down:true,moving:true,remaining:1});
  await phases(1);assert.deepEqual(status(),{down:false,moving:false});
});

test("the armor stays on the body but a named occupant takes a direct attack at −5",async()=>{
  const {lower,car,aim,rider}=await setup();
  await lower();
  await command("damage",car,{amount:2,side:"top",controlAmount:0});
  assert.equal(car.system.armor.top.value,18);
  for(const pos of [0,3,1.5,undefined])await assert.rejects(aim(pos),/crew position/);
  assert.match(await aim(2),/location.*-5/);
  assert.equal(saved.pending.at(-1).actorUuid,rider.uuid);
  await phases(1);
  assert.ok(rider.system.health.value<3);assert.equal(car.system.armor.top.value,18);
});

for(const tripod of [false,true])test(`a ${tripod?"tripod":"hand weapon"} hits the selected driver without damaging the vehicle`,async()=>{
  const {lower,sniper,a,pilot}=await setup({tripod});
  await lower();
  const shot=await command(tripod?"fireTripod":"personalAttack",sniper,
    {itemId:sniper.items[0].id,targetUuid:a.uuid,targetType:"convertible",crewPosition:1,modifier:20});
  assert.match(shot,/location.*-5/);
  assert.deepEqual(saved.pending.map(hit=>hit.actorUuid),[pilot.uuid]);
});

test("the sheet sends a direction, acting crew member and numeric target position",async()=>{
  foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const sheet=new BallisticActorSheet(),actions=BallisticActorSheet.DEFAULT_OPTIONS.actions;
  game.user.targets={first:()=>({document:{uuid:"Token.Car"}})};
  sheet._input=key=>({firer:"pilot",personalTarget:"convertible",targetCrewPosition:2})[key]??0;
  sheet._checked=()=>false;
  sheet._command=(action,payload)=>({action,payload});
  assert.deepEqual(actions.moveConvertible.call(sheet,null,{dataset:{down:"true"}}),{action:"moveConvertible",payload:{person:"pilot",down:true}});
  const {payload}=actions.personalAttack.call(sheet,null,{dataset:{itemId:"gun"}});
  assert.deepEqual([payload.targetType,payload.crewPosition],["convertible",2]);
});

for(const launcher of [false,true])test(`lowering opens the forward arc to a passenger but excludes the driver (${launcher?"launcher":"pistol"})`,async()=>{
  const {lower,pilot,rider,fire,b}=await setup({launcher});
  await assert.rejects(fire(rider),/arc/);
  await lower();
  await assert.rejects(fire(pilot),/cannot fire forward/);
  assert.match(await fire(rider),launcher?/launched paint/:/2d6/);
  if(!launcher) {
    await b.update({y:800});
    assert.match(await fire(pilot),/2d6/);
  }
});
